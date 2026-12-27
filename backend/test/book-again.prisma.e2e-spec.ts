import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  JobStatus,
  LocationType,
  PaymentModel,
  PhotoVisibility,
  RoleMode,
  TrustLevel,
} from "@prisma/client";

import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("book again (real HTTP)", () => {
  let api: HttpHarness;
  let customer: Actor;
  let worker: Actor;
  let last: { jobId: string; assignmentId: string };

  const past = async (as = customer) =>
    (await api.get("me/past-workers", as).expect(200)).body.data.items;
  const book = async (extra: Record<string, unknown> = {}, days = 9) => {
    const { startsAt, endsAt } = futureSlot(days);
    const job = await api.db.job.findUniqueOrThrow({
      where: { id: last.jobId },
    });
    return api.post(`workers/${worker.id}/booking-requests`, customer, {
      title: job.title,
      description: "The same work again, at a new time.",
      categoryId: job.category_id,
      locationId: job.location_id,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      offeredPricePoisha: "15000",
      repeatOfAssignmentId: last.assignmentId,
      ...extra,
    });
  };
  const bookedJob = async (response: { body: { data: { jobId: string } } }) =>
    api.db.job.findUniqueOrThrow({ where: { id: response.body.data.jobId } });

  beforeAll(async () => {
    api = await HttpHarness.start();
  });
  beforeEach(async () => {
    customer = await api.actor([RoleMode.CUSTOMER]);
    worker = await api.actor([RoleMode.WORKER], {
      displayName: "Karim Mia",
    });
    last = await api.completedAssignment(customer, worker);
  });
  afterAll(async () => {
    await api?.close();
  });

  it("lists a worker once, with the latest finished job to repeat", async () => {
    const newest = await api.completedAssignment(customer, worker);
    const items = await past();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      workerId: worker.id,
      displayName: "Karim Mia",
      photoUrl: null,
      lastJob: {
        assignmentId: newest.assignmentId,
        title: "Synthetic test job",
        pricePoisha: "15000",
        durationMinutes: 60,
      },
    });
    // Nobody else sees them.
    expect(await past(await api.actor([RoleMode.CUSTOMER]))).toEqual([]);
    await api.get("me/past-workers", worker).expect(403);
  });

  it("shows no price for hourly work and respects a hidden photo", async () => {
    await api.db.job.update({
      where: { id: last.jobId },
      data: { payment_model: PaymentModel.HOURLY },
    });
    await api.db.profile.update({
      where: { user_id: worker.id },
      data: {
        photo_key: "profiles/test.jpg",
        photo_visibility: PhotoVisibility.NOBODY,
      },
    });
    const [item] = await past();
    expect(item.photoUrl).toBeNull();
    expect(item.lastJob.pricePoisha).toBeNull();
  });

  it("leaves out workers who cannot be booked now", async () => {
    await api.db.profile.update({
      where: { user_id: worker.id },
      data: { trust_level: TrustLevel.PHONE },
    });
    expect(await past()).toEqual([]);
    await api.db.profile.update({
      where: { user_id: worker.id },
      data: { trust_level: TrustLevel.IDENTITY },
    });
    expect(await past()).toHaveLength(1);
    await api.db.userBlock.create({
      data: { blocker_user_id: worker.id, blocked_user_id: customer.id },
    });
    expect(await past()).toEqual([]);
  });

  it("does not list unfinished or cancelled work", async () => {
    const other = await api.actor([RoleMode.CUSTOMER]);
    const jobId = await api.openJob(other);
    const applicationId = await api.apply(jobId, worker);
    await api.post(`applications/${applicationId}/accept`, other).expect(201);
    expect(await past(other)).toEqual([]);
    await api.db.job.update({
      where: { id: jobId },
      data: { status: JobStatus.CANCELLED_BY_CUSTOMER },
    });
    expect(await past(other)).toEqual([]);
  });

  it("uses last time's place, and never a wrong pin in another area", async () => {
    await api.db.job.update({
      where: { id: last.jobId },
      data: { lat: 24.3612, lng: 88.6101 },
    });
    await api.db.profile.update({
      where: { user_id: customer.id },
      data: { lat: 24.4, lng: 88.7 },
    });
    const same = await book();
    expect(same.status).toBe(201);
    const sameJob = await bookedJob(same);
    expect([Number(sameJob.lat), Number(sameJob.lng)]).toEqual([
      24.3612, 88.6101,
    ]);

    const elsewhere = await api.db.location.create({
      data: {
        type: LocationType.AREA,
        name_en: `Elsewhere ${randomUUID()}`,
        name_bn: "অন্য এলাকা",
      },
    });
    const moved = await book({ locationId: elsewhere.id }, 10);
    expect(moved.status).toBe(201);
    expect((await bookedJob(moved)).lat).toBeNull();
  });

  it("accepts only a finished job of these two people", async () => {
    const stranger = await api.actor([RoleMode.CUSTOMER]);
    const theirs = await api.completedAssignment(stranger, worker);
    const refused = await book({ repeatOfAssignmentId: theirs.assignmentId });
    expect(refused.status).toBe(404);
  });

  it("tells the worker that a past customer is calling", async () => {
    const booked = await book();
    const id = booked.body.data.id as string;
    const inbox = (await api.get("notifications?limit=20", worker).expect(200))
      .body.data.items;
    const note = inbox.find(
      (item: { type: string }) => item.type === "BOOKING_REQUESTED",
    );
    expect(note).toMatchObject({
      titleBn: expect.stringContaining("আপনাকে আবার একটা কাজে ডাকছেন"),
      titleEn: expect.stringContaining("is asking you to work again"),
    });
    expect(note.bodyBn).toContain("Synthetic test job");

    const detail = async () =>
      (await api.get(`assignments/${id}`, worker).expect(200)).body.data;
    expect((await detail()).isRepeatCustomer).toBe(true);
    const list = (await api.get("assignments", worker).expect(200)).body.data
      .items;
    expect(
      list
        .filter((item: { isRepeatCustomer: boolean }) => item.isRepeatCustomer)
        .map((item: { id: string }) => item.id),
    ).toEqual([id]);
    await api.post(`assignments/${id}/confirm`, worker).expect(201);
    expect((await detail()).isRepeatCustomer).toBe(false);
  });

  it("keeps the ordinary text for a first booking", async () => {
    const fresh = await api.actor([RoleMode.CUSTOMER]);
    const job = await api.db.job.findUniqueOrThrow({
      where: { id: last.jobId },
    });
    const slot = futureSlot(11);
    await api
      .post(`workers/${worker.id}/booking-requests`, fresh, {
        title: job.title,
        description: "A first booking by somebody new.",
        categoryId: job.category_id,
        locationId: job.location_id,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        offeredPricePoisha: "15000",
      })
      .expect(201);
    const [note] = (await api.get("notifications?limit=1", worker).expect(200))
      .body.data.items;
    expect(note.titleBn).toContain("আপনাকে একটা কাজে ডাকছেন");
  });
});
