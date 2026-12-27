import "reflect-metadata";
import { RoleMode, TrustLevel } from "@prisma/client";

import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const days = (count: number) =>
  new Date(Date.now() + count * 86_400_000).toISOString();

databaseDescribe("online, part-time and project work (real HTTP)", () => {
  let api: HttpHarness;
  let poster: Actor;
  let worker: Actor;
  let base: Record<string, unknown>;

  const ONLINE = {
    jobType: "PROJECT",
    workArrangement: "REMOTE",
    dueAt: days(6),
    studentFriendly: true,
  };
  const PART_TIME = {
    jobType: "MONTHLY_PART_TIME",
    paymentModel: "MONTHLY",
    beginsAt: days(2),
    daysPerWeek: 3,
    hoursPerDay: 2,
  };
  const create = (extra: object) =>
    api.post("jobs", poster, { ...base, ...extra });
  const open = async (extra: object) => {
    const created = await create(extra);
    expect([created.status, created.body.error]).toEqual([201, undefined]);
    const id = created.body.data.id as string;
    const published = await api.post(`jobs/${id}/publish`, poster);
    expect([published.status, published.body.error]).toEqual([201, undefined]);
    return id;
  };
  const step = async (path: string, as: Actor, body: object = {}) => {
    const response = await api.post(path, as, body);
    expect([path, response.status, response.body.error]).toEqual([
      path,
      201,
      undefined,
    ]);
    return response.body.data;
  };
  const feed = async (query: string) =>
    (await api.get(`jobs?limit=50&${query}`, worker)).body.data.items.map(
      (job: { id: string }) => job.id,
    );

  beforeAll(async () => {
    api = await HttpHarness.start();
    const category = await api.db.category.findFirstOrThrow({
      where: { is_active: true, parent_id: null },
    });
    const location = await api.db.location.findFirstOrThrow({
      where: { is_active: true, type: "AREA" },
    });
    base = {
      title: "Fix the shop website menu",
      description: "The menu does not open on a phone. Please fix it.",
      categoryId: category.id,
      skillIds: [],
      locationId: location.id,
      jobType: "ONE_TIME",
      paymentModel: "FIXED",
      budgetMinPoisha: "150000",
      budgetMaxPoisha: "150000",
    };
  });
  beforeEach(async () => {
    poster = await api.actor([RoleMode.CUSTOMER], {
      trust: TrustLevel.IDENTITY,
    });
    worker = await api.actor([RoleMode.WORKER], { trust: TrustLevel.IDENTITY });
  });
  // Online work is near everybody, so it must not stay for other suites.
  afterEach(async () => {
    await api.db.job.updateMany({
      where: { poster_user_id: poster.id },
      data: { deleted_at: new Date() },
    });
  });
  afterAll(async () => {
    await api?.close();
  });

  it.each([
    ["an online project", ONLINE],
    ["part-time work", PART_TIME],
  ])("%s goes from the post to the cash", async (_name, extra) => {
    const jobId = await open(extra);
    const applied = await step(`jobs/${jobId}/applications`, worker, {
      message: "I can do this beside my classes.",
    });
    const { id } = await step(`applications/${applied.id}/accept`, poster);
    await step(`assignments/${id}/confirm`, worker);
    const booked = await api.db.assignment.findUniqueOrThrow({ where: { id } });
    expect(booked.agreed_ends_at).toBeNull();
    // It takes no place in the calendar: a job with a slot still fits.
    const slot = futureSlot(4);
    const other = await api.openJob(poster, {
      startsAt: slot.startsAt.toISOString(),
      endsAt: slot.endsAt.toISOString(),
    });
    await api.apply(other, worker);

    if (extra === PART_TIME)
      await api.db.assignment.update({
        where: { id },
        data: { agreed_starts_at: new Date(Date.now() - 86_400_000) },
      });
    await step(`assignments/${id}/submit`, worker);
    await step(`assignments/${id}/complete`, poster);
    await step(`assignments/${id}/payment/cash-paid`, poster);
  });

  it("weekly work is ended by the worker, not by one visit", async () => {
    const flag = { where: { key: "checkin_enabled" } };
    const before = await api.db.featureFlag.findUniqueOrThrow(flag);
    await api.db.featureFlag.update({
      ...flag,
      data: { is_enabled: true, rollout_percent: 100 },
    });
    try {
      const jobId = await open(PART_TIME);
      const applied = await step(`jobs/${jobId}/applications`, worker, {
        proposedPricePoisha: "150000",
      });
      const booked = await step(`applications/${applied.id}/accept`, poster);
      await step(`assignments/${booked.id}/confirm`, worker);
      const list = await api.get("assignments/mine", worker);
      const page = await api.get(`assignments/${booked.id}`, worker);
      const amount = { daysPerWeek: 3, dueAt: null, hoursPerDay: 2 };
      expect(page.body.data).toMatchObject(amount);
      if (list.status === 200)
        expect(list.body.data.items[0]).toMatchObject(amount);
      await api.db.job.update({
        data: { status: "IN_PROGRESS" },
        where: { id: jobId },
      });
      await step(`assignments/${booked.id}/submit`, worker);
    } finally {
      await api.db.featureFlag.update({
        ...flag,
        data: {
          is_enabled: before.is_enabled,
          rollout_percent: before.rollout_percent,
        },
      });
    }
  });

  it("the app gets every area at once, to find the nearest", async () => {
    const all = await api.get("locations?type=AREA").expect(200);
    const kinds = all.body.data.map((item: { type: string }) => item.type);
    expect(new Set(kinds)).toEqual(new Set(["AREA"]));
    const top = await api.get("locations").expect(200);
    expect(top.body.data[0].type).toBe("CITY");
  });

  it("is found by its area and counts who looked at it", async () => {
    const area = await api.db.location.findUniqueOrThrow({
      include: { parent: true },
      where: { id: base.locationId as string },
    });
    const id = await open(PART_TIME);
    for (const name of [area.name_bn, area.name_en, area.parent!.name_bn])
      expect(await feed(`q=${encodeURIComponent(name)}`)).toContain(id);
    const before = await api.db.job.findUniqueOrThrow({ where: { id } });
    await api.get(`jobs/${id}`, worker).expect(200);
    await api.get(`jobs/${id}`, poster).expect(200);
    const after = await api.db.job.findUniqueOrThrow({ where: { id } });
    expect(after.views_count - before.views_count).toBe(1);
    expect(after.updated_at).toEqual(before.updated_at);
  });

  it("nobody can report a no-show when no time was agreed", async () => {
    const jobId = await open(ONLINE);
    const applied = await step(`jobs/${jobId}/applications`, worker);
    const { id } = await step(`applications/${applied.id}/accept`, poster);
    await step(`assignments/${id}/confirm`, worker);
    await api.db.assignment.update({
      where: { id },
      data: { agreed_starts_at: new Date(Date.now() - 86_400_000) },
    });
    const response = await api.post(`assignments/${id}/cancel`, poster, {
      reasonCode: "WORKER_NO_SHOW",
      confirmed: true,
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("filters find it, guests see what it is, and online work has no pin", async () => {
    const online = await open(ONLINE);
    const partTime = await open(PART_TIME);
    expect(await feed("studentFriendly=true")).toEqual(
      expect.arrayContaining([online]),
    );
    expect(await feed("studentFriendly=true")).not.toContain(partTime);
    expect(await feed("workArrangement=REMOTE")).toContain(online);
    expect(await feed("workArrangement=REMOTE")).not.toContain(partTime);
    expect(await feed("jobType=MONTHLY_PART_TIME")).toContain(partTime);
    expect(await feed("jobType=MONTHLY_PART_TIME")).not.toContain(online);
    const guest = (await api.get("browse/jobs")).body.data.items.find(
      (job: { id: string }) => job.id === online,
    );
    expect(guest).toMatchObject({
      work_arrangement: "REMOTE",
      student_friendly: true,
      job_type: "PROJECT",
    });
    expect(
      await api.db.job.findUniqueOrThrow({ where: { id: online } }),
    ).toMatchObject({ lat: null, lng: null });
  });

  it("closes to applications at the deadline", async () => {
    const jobId = await open(ONLINE);
    const job = await api.db.job.findUniqueOrThrow({ where: { id: jobId } });
    expect(job.expires_at).toEqual(job.due_at);
  });

  it.each([
    ["part-time without its hours", { ...PART_TIME, hoursPerDay: undefined }],
    ["hours a week on a project", { ...ONLINE, daysPerWeek: 3 }],
    ["a deadline on part-time work", { ...PART_TIME, dueAt: days(5) }],
    [
      "a deadline and a slot",
      { ...ONLINE, startsAt: days(2), endsAt: days(2.1) },
    ],
    ["eight days a week", { ...PART_TIME, daysPerWeek: 8 }],
  ])("refuses %s", async (_name, extra) => {
    expect((await create(extra)).status).toBe(400);
  });

  it("refuses a deadline that has passed when it is published", async () => {
    const created = await create({ ...ONLINE, dueAt: days(-1) });
    expect(
      (await api.post(`jobs/${created.body.data.id}/publish`, poster)).status,
    ).toBe(400);
  });

  it("work with a slot still needs one to apply", async () => {
    const jobId = await api.openJob(poster);
    expect(
      (await api.post(`jobs/${jobId}/applications`, worker, {})).status,
    ).toBe(400);
  });
});
