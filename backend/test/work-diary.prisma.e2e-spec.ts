import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { RoleMode, UserStatus } from "@prisma/client";

import { dhakaDay } from "../src/modules/work-diary/work-diary.rules";
import { AccountPurgeService } from "../src/modules/users/account-purge.service";
import { Actor, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("work diary (real HTTP)", () => {
  let api: HttpHarness;
  let worker: Actor;
  let other: Actor;
  const today = dhakaDay(new Date());
  const month = today.slice(0, 7);

  const entry = (extra: Record<string, unknown> = {}) => ({
    workDate: today,
    title: "ফ্যান মেরামত",
    amountPoisha: 100_000,
    receivedPoisha: 40_000,
    expensePoisha: 5_000,
    minutesWorked: 120,
    overtimeMinutes: 30,
    ...extra,
  });
  const read = async (as: Actor, query = "") =>
    (await api.get(`me/work-diary${query}`, as).expect(200)).body.data;
  const gate = (on: boolean) =>
    api.db.featureFlag.upsert({
      where: { key: "subscriptions_enabled" },
      create: {
        key: "subscriptions_enabled",
        is_enabled: on,
        rollout_percent: 100,
      },
      update: { is_enabled: on, rollout_percent: 100 },
    });

  beforeAll(async () => {
    api = await HttpHarness.start();
  });
  beforeEach(async () => {
    worker = await api.actor([RoleMode.WORKER]);
    other = await api.actor([RoleMode.WORKER]);
  });
  afterAll(async () => {
    await gate(false);
    await api?.close();
  });

  it("keeps one entry when a phone sends it twice, then updates it", async () => {
    const id = randomUUID();
    await api.put(`me/work-diary/${id}`, worker, entry()).expect(200);
    await api.put(`me/work-diary/${id}`, worker, entry()).expect(200);
    let diary = await read(worker);
    expect(diary.items).toHaveLength(1);
    expect(diary.items[0]).toMatchObject({
      id,
      source: "SELF",
      workDate: today,
      duePoisha: "60000",
    });
    expect(diary.totals).toMatchObject({
      days: 1,
      amountPoisha: "100000",
      duePoisha: "60000",
      expensePoisha: "5000",
      netPoisha: "95000",
      minutesWorked: 120,
      overtimeMinutes: 30,
    });

    await api
      .put(`me/work-diary/${id}`, worker, entry({ receivedPoisha: 100_000 }))
      .expect(200);
    diary = await read(worker);
    expect(diary.totals.duePoisha).toBe("0");
    expect(diary.outstandingPoisha).toBe("0");
  });

  it("keeps a diary to its owner", async () => {
    const id = randomUUID();
    await api.put(`me/work-diary/${id}`, worker, entry()).expect(200);
    expect((await read(other)).items).toEqual([]);
    await api
      .put(`me/work-diary/${id}`, other, entry({ title: "changed" }))
      .expect(404);
    await api.delete(`me/work-diary/${id}`, other).expect(204);
    const mine = await read(worker);
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0].title).toBe("ফ্যান মেরামত");
    await api.get("me/work-diary").expect(401);
  });

  it("refuses more received than earned, future days and empty titles", async () => {
    const put = (extra: Record<string, unknown>) =>
      api.put(`me/work-diary/${randomUUID()}`, worker, entry(extra));
    await put({ receivedPoisha: 100_001 }).expect(400);
    await put({ workDate: "2099-01-01" }).expect(400);
    await put({ workDate: "2026-02-30" }).expect(400);
    await put({ title: "   " }).expect(400);
    await put({ amountPoisha: 0 }).expect(400);
    await api.get("me/work-diary?month=2026-13", worker).expect(400);
    expect((await read(worker)).items).toEqual([]);
  });

  it("compares with the month before and carries old debts", async () => {
    await api
      .put(
        `me/work-diary/${randomUUID()}`,
        worker,
        entry({ workDate: "2026-01-31" }),
      )
      .expect(200);
    const february = await read(worker, "?month=2026-02");
    expect(february.items).toEqual([]);
    expect(february.previousMonth).toEqual({
      month: "2026-01",
      amountPoisha: "100000",
    });
    expect(february.outstandingPoisha).toBe("60000");
  });

  it("writing needs a subscription; reading and deleting never do", async () => {
    const id = randomUUID();
    await api.put(`me/work-diary/${id}`, worker, entry()).expect(200);
    await gate(true);
    try {
      const refused = await api
        .put(`me/work-diary/${randomUUID()}`, worker, entry())
        .expect(403);
      expect(refused.body.error.code).toBe("SUBSCRIPTION_REQUIRED");
      expect((await read(worker)).items).toHaveLength(1);
      await api.delete(`me/work-diary/${id}`, worker).expect(204);
      expect((await read(worker)).items).toEqual([]);
    } finally {
      await gate(false);
    }
  });

  it("shows work the customer paid for in KAAJ as confirmed, read-only", async () => {
    const poster = await api.actor([RoleMode.CUSTOMER]);
    const { assignmentId } = await api.completedAssignment(poster, worker);
    expect((await read(worker)).items).toEqual([]);
    await api
      .post(`assignments/${assignmentId}/payment/cash-paid`, poster)
      .expect(201);
    const diary = await read(worker, `?month=${month}`);
    expect(diary.items).toHaveLength(1);
    expect(diary.items[0]).toMatchObject({
      source: "KAAJ",
      assignmentId,
      amountPoisha: "15000",
      duePoisha: "0",
    });
    expect((await read(poster)).items).toEqual([]);
  });

  it("goes when the account is purged", async () => {
    await api.put(`me/work-diary/${randomUUID()}`, worker, entry()).expect(200);
    await api.db.user.update({
      where: { id: worker.id },
      data: {
        status: UserStatus.PENDING_DELETION,
        deleted_at: new Date("2020-01-01T00:00:00Z"),
      },
    });
    await api.app.get(AccountPurgeService).purgeDue();
    expect(
      await api.db.workDiaryEntry.count({ where: { user_id: worker.id } }),
    ).toBe(0);
  });
});
