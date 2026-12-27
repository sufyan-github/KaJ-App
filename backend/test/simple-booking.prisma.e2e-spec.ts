import "reflect-metadata";
import { RoleMode } from "@prisma/client";

import { CLOCK } from "../src/common/time/clock";
import { JobsService } from "../src/modules/jobs/jobs.service";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const HOUR = 3_600_000;

/** Booking in as few taps as possible, and what each side sees meanwhile. */
databaseDescribe("the simple booking flow (real HTTP)", () => {
  let api: HttpHarness;
  let poster: Actor;
  let worker: Actor;
  let other: Actor;
  let place: { categoryId: string; locationId: string };
  let shift = 0;
  const clock = { now: () => new Date(Date.now() + shift) };

  const cards = async (as: Actor, side: string) =>
    (await api.get(`me/work?side=${side}`, as).expect(200)).body.data.items;
  const states = async (as: Actor, side: string) =>
    (await cards(as, side)).map((item: { state: string }) => item.state);
  const news = async (as: Actor) =>
    (await api.get("notifications", as).expect(200)).body.data.items.map(
      (item: { type: string; titleBn: string }) => [item.type, item.titleBn],
    );
  const ask = async (days = 5) => {
    const slot = futureSlot(days);
    const response = await api
      .post(`workers/${worker.id}/booking-requests`, poster, {
        title: "Kitchen tap",
        description: "The tap drips, please bring your tools.",
        ...place,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        offeredPricePoisha: "150000",
      })
      .expect(201);
    return response.body.data as { id: string; jobId: string };
  };
  /** The agreed time comes. */
  const begin = (id: string) =>
    api.db.assignment.update({
      where: { id },
      data: {
        confirmed_at: new Date(Date.now() - 5 * HOUR),
        agreed_starts_at: new Date(Date.now() - 2 * HOUR),
        agreed_ends_at: new Date(Date.now() - HOUR),
      },
    });

  beforeAll(async () => {
    api = await HttpHarness.start((builder) =>
      builder.overrideProvider(CLOCK).useValue(clock),
    );
    place = {
      categoryId: (
        await api.db.category.findFirstOrThrow({
          where: { is_active: true, parent_id: null },
        })
      ).id,
      locationId: (
        await api.db.location.findFirstOrThrow({
          where: { type: "AREA", is_active: true },
        })
      ).id,
    };
  });
  beforeEach(async () => {
    shift = 0;
    poster = await api.actor([RoleMode.CUSTOMER], {
      displayName: "Mst. Rahima Khatun",
    });
    worker = await api.actor([RoleMode.WORKER], {
      displayName: "Kamal Hossain",
    });
    other = await api.actor([RoleMode.WORKER], { displayName: "Tanvir Hasan" });
  });
  afterAll(async () => {
    await api?.close();
  });

  it("books the chosen worker at once and lets the others go", async () => {
    const jobId = await api.openJob(poster);
    expect(await states(poster, "customer")).toEqual(["OPEN"]);
    const mine = await api.apply(jobId, worker);
    await api.apply(jobId, other);
    expect(await states(worker, "worker")).toEqual(["WAITING"]);
    expect((await cards(poster, "customer"))[0]).toMatchObject({
      state: "CHOOSE",
      applicants: 2,
      needsYou: true,
    });
    expect((await news(poster)).map((item: string[]) => item[1])).toContain(
      "Kamal আপনার কাজটা করতে চান",
    );

    const booked = await api.post(`applications/${mine}/accept`, poster);
    expect(booked.body.data.status).toBe("CONFIRMED");
    expect((await cards(poster, "customer"))[0]).toMatchObject({
      state: "BOOKED",
      workerHasSeen: false,
      canRelease: true,
      other: { callName: "Kamal", displayName: "Kamal H." },
    });
    expect((await cards(worker, "worker"))[0]).toMatchObject({
      state: "BOOKED",
      canRelease: true,
      other: { callName: "Rahima" },
    });
    expect((await cards(poster, "customer"))[0]).toMatchObject({
      workerHasSeen: true,
      canRelease: false,
    });
    expect(await news(worker)).toEqual([
      ["APPLICATION_ACCEPTED", "কাজটা আপনি পেয়েছেন"],
    ]);
    expect(await states(other, "worker")).toEqual(["NOT_CHOSEN"]);
    expect(await news(other)).toEqual([
      ["APPLICATION_NOT_CHOSEN", "এই কাজটা অন্য একজন পেয়েছেন"],
    ]);
    // An older app still asks the worker to confirm.
    const id = booked.body.data.id;
    const again = await api.post(`assignments/${id}/confirm`, worker);
    expect([again.status, again.body.data.status]).toEqual([201, "CONFIRMED"]);
  });

  it("closes without the worker's tap and records the money", async () => {
    const jobId = await api.openJob(poster);
    const accepted = await api.post(
      `applications/${await api.apply(jobId, worker)}/accept`,
      poster,
    );
    const id = accepted.body.data.id as string;
    await api.post(`assignments/${id}/complete`, poster).expect(409);
    await begin(id);
    expect(await states(worker, "worker")).toEqual(["WORKING"]);
    expect(await states(poster, "customer")).toEqual(["WORKING"]);
    await api.post(`assignments/${id}/complete`, poster).expect(201);
    expect(await states(worker, "worker")).toEqual(["UNPAID"]);
    expect(await states(poster, "customer")).toEqual(["UNPAID"]);
    const paid = await api.post(`assignments/${id}/payment/cash-paid`, poster);
    expect([paid.status, paid.body.error]).toEqual([201, undefined]);
    expect(await states(worker, "worker")).toEqual(["PAID"]);
    expect((await news(worker))[0]![1]).toMatch(
      /^Rahima জানিয়েছেন, আপনাকে .+ টাকা দিয়েছেন$/,
    );
  });

  it("lets the worker finish even with check-in switched on", async () => {
    const jobId = await api.openJob(poster);
    const accepted = await api.post(
      `applications/${await api.apply(jobId, worker)}/accept`,
      poster,
    );
    const id = accepted.body.data.id as string;
    await begin(id);
    const flag = { is_enabled: true, rollout_percent: 100 };
    const before = await api.db.featureFlag.findUnique({
      where: { key: "checkin_enabled" },
    });
    await api.db.featureFlag.upsert({
      where: { key: "checkin_enabled" },
      update: flag,
      create: { key: "checkin_enabled", ...flag },
    });
    try {
      await api.post(`assignments/${id}/submit`, worker).expect(201);
    } finally {
      await api.db.featureFlag.update({
        where: { key: "checkin_enabled" },
        data: before
          ? {
              is_enabled: before.is_enabled,
              rollout_percent: before.rollout_percent,
            }
          : { is_enabled: false },
      });
    }
    expect(await states(worker, "worker")).toEqual(["SENT"]);
    expect(await states(poster, "customer")).toEqual(["FINISH"]);
  });

  it("takes an application back and gives it again", async () => {
    const jobId = await api.openJob(poster);
    const id = await api.apply(jobId, worker);
    await api.post(`applications/${id}/withdraw`, other).expect(404);
    await api.post(`applications/${id}/withdraw`, worker).expect(201);
    expect(await states(worker, "worker")).toEqual([]);
    expect(await states(poster, "customer")).toEqual(["OPEN"]);
    expect(
      (await api.get(`jobs/${jobId}/applications`, poster)).body.data.items,
    ).toEqual([]);
    await api.post(`applications/${id}/accept`, poster).expect(409);
    expect(await api.apply(jobId, worker)).toBe(id);
    expect(await states(poster, "customer")).toEqual(["CHOOSE"]);
  });

  it("gives the job back for free soon after, and not later", async () => {
    const jobId = await api.openJob(poster);
    const mine = await api.apply(jobId, worker);
    await api.apply(jobId, other);
    const { body } = await api.post(`applications/${mine}/accept`, poster);
    const id = body.data.id as string;
    const bookedAt = (hoursAgo: number) =>
      api.db.assignment.update({
        where: { id },
        data: { confirmed_at: new Date(Date.now() - hoursAgo * HOUR) },
      });
    await bookedAt(3);
    const late = await api.post(`assignments/${id}/release`, worker);
    expect([late.status, late.body.error?.code]).toEqual([
      409,
      "RELEASE_NOT_FREE",
    ]);
    await bookedAt(1);
    await api.post(`assignments/${id}/release`, other).expect(404);
    await api.post(`assignments/${id}/release`, worker).expect(201);
    // The other one can be chosen again; the first one is out.
    expect((await cards(poster, "customer"))[0]).toMatchObject({
      state: "CHOOSE",
      applicants: 1,
    });
    expect(await states(other, "worker")).toEqual(["WAITING"]);
    expect(await states(worker, "worker")).toEqual([]);
    expect((await news(poster))[0]![1]).toBe("Kamal কাজটা করতে পারছেন না");
  });

  it("lets the customer take another while the worker has not seen it", async () => {
    const jobId = await api.openJob(poster);
    const mine = await api.apply(jobId, worker);
    const theirs = await api.apply(jobId, other);
    const { body } = await api.post(`applications/${mine}/accept`, poster);
    await api.post(`assignments/${body.data.id}/release`, poster).expect(201);
    await api.post(`applications/${theirs}/accept`, poster).expect(201);
    expect(await states(other, "worker")).toEqual(["BOOKED"]);
    expect((await news(worker))[0]![1]).toBe(
      "Rahima এই কাজে অন্য কাউকে নিচ্ছেন",
    );
  });

  it("frees the worker's other applications for the same time", async () => {
    const first = await api.openJob(poster);
    const second = await api.openJob(poster);
    const chosen = await api.apply(first, worker);
    const same = await api.apply(second, worker);
    await api.post(`applications/${chosen}/accept`, poster).expect(201);
    const row = await api.db.application.findUniqueOrThrow({
      where: { id: same },
    });
    const times = await api.db.job.findMany({
      where: { id: { in: [first, second] } },
      select: { starts_at: true },
    });
    expect(times[0]!.starts_at).toEqual(times[1]!.starts_at);
    expect(row.status).toBe("WITHDRAWN");
  });

  it("asks one worker, whose yes is enough", async () => {
    const { id, jobId } = await ask();
    expect((await cards(worker, "worker"))[0]).toMatchObject({
      state: "ASKED",
      pricePoisha: "150000",
      replyBy: expect.any(String),
    });
    expect(await states(poster, "customer")).toEqual(["ASKING"]);
    expect(await news(worker)).toEqual([
      ["BOOKING_REQUESTED", "Rahima আপনাকে একটা কাজে ডাকছেন"],
    ]);
    // Nobody else sees it or gets it.
    await api.get(`jobs/${jobId}`, other).expect(404);
    await api.post(`assignments/${id}/confirm`, worker).expect(201);
    expect(await states(worker, "worker")).toEqual(["BOOKED"]);
    expect((await news(poster))[0]![1]).toBe("Kamal রাজি হয়েছেন, কাজটা করবেন");
  });

  it("takes a request back while nobody has answered", async () => {
    const { id } = await ask();
    await api.post(`assignments/${id}/release`, poster).expect(201);
    expect(await states(poster, "customer")).toEqual([]);
    expect(await states(worker, "worker")).toEqual([]);
    expect((await news(worker))[0]![1]).toBe("Rahima কাজটা বাতিল করেছেন");
    await api.post(`assignments/${id}/confirm`, worker).expect(409);
  });

  it('undoes a "done" tapped by mistake', async () => {
    const { id } = await ask();
    await api.post(`assignments/${id}/confirm`, worker).expect(201);
    await begin(id);
    await api.post(`assignments/${id}/resume`, worker).expect(409);
    await api.post(`assignments/${id}/submit`, worker).expect(201);
    await api.post(`assignments/${id}/resume`, poster).expect(404);
    await api.post(`assignments/${id}/resume`, worker).expect(201);
    expect(await states(worker, "worker")).toEqual(["WORKING"]);
    expect(await states(poster, "customer")).toEqual(["WORKING"]);
    await api.post(`assignments/${id}/submit`, worker).expect(201);
    await api.post(`assignments/${id}/complete`, poster).expect(201);
  });

  it("keeps a refused request private, for the customer to go on with", async () => {
    const { id, jobId } = await ask();
    await api.post(`assignments/${id}/decline`, worker).expect(201);
    expect((await cards(poster, "customer"))[0]).toMatchObject({
      state: "NO_ANSWER",
      saidNo: true,
      endsAt: expect.any(String),
      description: "The tap drips, please bring your tools.",
      other: { callName: "Kamal" },
    });
    const feed = (await api.get("jobs?limit=50", other)).body.data.items;
    expect(feed.some((job: { id: string }) => job.id === jobId)).toBe(false);
    await api.get(`jobs/${jobId}`, other).expect(404);
    await api
      .post(`jobs/${jobId}/applications`, other, {
        proposedPricePoisha: "1000",
      })
      .expect(404);
    await api.post(`jobs/${jobId}/close`, poster).expect(201);
    expect(await states(poster, "customer")).toEqual([]);
  });

  it("reminds, and tells the customer when no answer came", async () => {
    const { id } = await ask();
    const jobs = api.app.get(JobsService);
    // Noon in Bangladesh, half an hour before the time is up.
    const noon = new Date();
    noon.setUTCHours(6, 0, 0, 0);
    shift = noon.getTime() - Date.now();
    await api.db.assignment.update({
      where: { id },
      data: {
        created_at: new Date(noon.getTime() - 90 * 60_000),
        confirmation_deadline_at: new Date(noon.getTime() + 30 * 60_000),
      },
    });
    await jobs.reconcileDueAssignments();
    await jobs.reconcileDueAssignments();
    expect(await news(worker)).toEqual([
      ["BOOKING_REQUESTED", "Rahima আপনার উত্তরের অপেক্ষায় আছেন"],
      ["BOOKING_REQUESTED", "Rahima আপনাকে একটা কাজে ডাকছেন"],
    ]);
    shift += HOUR;
    await jobs.reconcileDueAssignments();
    expect((await cards(poster, "customer"))[0]).toMatchObject({
      state: "NO_ANSWER",
      saidNo: false,
    });
    expect((await news(poster))[0]![1]).toBe("Kamal এখনো উত্তর দেননি");
  });

  it("tells both on the day", async () => {
    const { id } = await ask();
    await api.post(`assignments/${id}/confirm`, worker).expect(201);
    const noon = new Date();
    noon.setUTCHours(6, 0, 0, 0);
    shift = noon.getTime() - Date.now();
    await api.db.assignment.update({
      where: { id },
      data: {
        confirmed_at: new Date(noon.getTime() - 10 * HOUR),
        agreed_starts_at: new Date(noon.getTime() + 2 * HOUR),
        agreed_ends_at: new Date(noon.getTime() + 3 * HOUR),
      },
    });
    const jobs = api.app.get(JobsService);
    await jobs.reconcileDueAssignments();
    await jobs.reconcileDueAssignments();
    const today = (items: string[][]) =>
      items.filter(([type]) => type === "JOB_REMINDER_24H").map((i) => i[1]);
    expect(today(await news(worker))).toEqual(["আজ দুপুর ২টায় আপনার কাজ আছে"]);
    expect(today(await news(poster))).toEqual(["আজ দুপুর ২টায় আপনার কাজ"]);
  });

  it("answers only for a known side", async () => {
    await api.get("me/work", worker).expect(400);
    await api.get("me/work?side=admin", worker).expect(400);
  });
});
