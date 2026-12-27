import { randomUUID } from "node:crypto";
import { AdminRole, RoleMode, TrustLevel } from "@prisma/client";

import { AdminActor } from "../src/modules/admin-auth/admin-auth.types";
import {
  JourneyStep,
  Side,
} from "../src/modules/admin-insights/dto/admin-insights.dto";
import { JourneyService } from "../src/modules/admin-insights/journey.service";
import {
  shortageLevel,
  ShortageService,
} from "../src/modules/admin-insights/shortage.service";
import { StopsService } from "../src/modules/admin-insights/stops.service";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const DAY = 86_400_000;

describe("how badly workers are missing", () => {
  it.each([
    [{ posts: 0, silent: 0, workers: 0 }, "NO_POSTS"],
    [{ posts: 3, silent: 0, workers: 0 }, "NEEDED"],
    [{ posts: 9, silent: 7, workers: 1 }, "NEEDED"],
    [{ posts: 11, silent: 3, workers: 8 }, "SOME"],
    [{ posts: 18, silent: 1, workers: 16 }, "FINE"],
  ])("%j is %s", (row, level) => {
    expect(shortageLevel(row)).toBe(level);
  });
});

databaseDescribe("what the admin learns from the numbers", () => {
  let api: HttpHarness;
  let adminId: string;
  const context = { ip: null, ua: null };
  const staff = () =>
    ({
      email: "admin@kaj.test",
      role: AdminRole.ADMIN,
      sessionId: randomUUID(),
      userId: adminId,
    }) as AdminActor;
  const worker = (trust: TrustLevel = TrustLevel.IDENTITY) =>
    api.actor([RoleMode.WORKER], { trust });
  const customer = () => api.actor([RoleMode.CUSTOMER]);

  beforeAll(async () => {
    api = await HttpHarness.start();
    adminId = (
      await api.db.user.create({
        data: { email: "a@kaj.test", is_admin: true },
      })
    ).id;
  });
  afterAll(async () => {
    await api?.close();
  });

  it("counts how far each person came, and lists who stopped where", async () => {
    const journey = api.app.get(JourneyService);
    const read = async (days = 30) => {
      const data = await journey.summary(days);
      const flat = (side: Side) =>
        data[side].steps.map((step) => step.count) as number[];
      return { customer: flat("customer"), data, worker: flat("worker") };
    };
    const stoppedAt = async (
      side: Side,
      step: JourneyStep | "answered" | "identity",
    ) =>
      (
        await journey.stopped({ days: 30, side, step }, staff(), context)
      ).items.map((item) => item.id);
    const before = await read();

    const idle = await worker();
    const applied = await worker();
    const finished = await worker();
    const noNid = await worker(TrustLevel.PHONE);
    const [c1, c2] = [await customer(), await customer()];
    const quiet = await customer();
    await api.completedAssignment(c1, finished);
    const jobId = await api.openJob(c2);
    await api.apply(jobId, applied);
    const accepted = await api.apply(jobId, noNid);
    // Chosen, but the NID is still missing: they cannot confirm.
    const job = await api.db.job.findUniqueOrThrow({ where: { id: jobId } });
    await api.db.assignment.create({
      data: {
        agreed_price_poisha: 15000n,
        agreed_starts_at: job.starts_at,
        application_id: accepted,
        job_id: jobId,
        worker_user_id: noNid.id,
      },
    });
    const old = await worker();
    await api.db.user.update({
      data: { created_at: new Date(Date.now() - 60 * DAY) },
      where: { id: old.id },
    });

    const after = await read();
    const more = (side: Side) =>
      after[side].map((count, index) => count - before[side][index]!);
    // joined, tried, chosen, confirmed, finished
    expect(more("worker")).toEqual([4, 3, 2, 1, 1]);
    // joined, posted, answered, confirmed, finished
    expect(more("customer")).toEqual([3, 2, 2, 1, 1]);
    expect(after.data.worker.waitsForNid - before.data.worker.waitsForNid).toBe(
      1,
    );
    expect((await read(0)).worker[0]! - after.worker[0]!).toBe(1);
    // The administrator is nobody's customer.
    expect(await stoppedAt("customer", "tried")).not.toContain(adminId);

    const never = await stoppedAt("worker", "tried");
    expect(never).toContain(idle.id);
    expect(never).not.toContain(applied.id);
    expect(await stoppedAt("worker", "chosen")).toContain(applied.id);
    expect(await stoppedAt("worker", "identity")).toEqual(
      expect.arrayContaining([noNid.id]),
    );
    expect(await stoppedAt("customer", "tried")).toContain(quiet.id);
    expect(await stoppedAt("customer", "confirmed")).toContain(c2.id);
    // A step of the other side is nobody's.
    expect(await stoppedAt("customer", "chosen")).toEqual([]);
  });

  it("finds the kinds of work and the areas without enough workers", async () => {
    const shortage = api.app.get(ShortageService);
    const category = await api.db.category.create({
      data: {
        name_bn: "এসি সার্ভিস",
        name_en: "AC",
        slug: `ac-${randomUUID()}`,
      },
    });
    const skill = await api.db.skill.create({
      data: {
        category_id: category.id,
        name_bn: "এসি",
        name_en: "AC",
        slug: `ac-${randomUUID()}`,
      },
    });
    const thana = await api.db.location.create({
      data: { name_bn: "থানা", name_en: `T ${randomUUID()}`, type: "THANA" },
    });
    const area = await api.db.location.create({
      data: {
        name_bn: "এলাকা",
        name_en: `A ${randomUUID()}`,
        parent_id: thana.id,
        type: "AREA",
      },
    });
    const owner = await customer();
    const post = async (daysAgo: number, title: string, named = true) => {
      const id = await api.openJob(owner, {
        categoryId: category.id,
        locationId: area.id,
        skillIds: named ? [skill.id] : [],
        title,
      });
      await api.db.job.update({
        data: { published_at: new Date(Date.now() - daysAgo * DAY) },
        where: { id },
      });
      return id;
    };
    const waiting = await post(3, "Fill the AC gas");
    const answered = await post(3, "Clean the AC now");
    await post(0, "Posted a moment ago");
    await post(2, "Something in the kitchen", false);
    const skilled = await worker();
    await api.db.userSkill.create({
      data: { skill_id: skill.id, user_id: skilled.id },
    });
    await api.db.profile.update({
      data: { primary_location_id: thana.id },
      where: { user_id: skilled.id },
    });
    await api.apply(answered, skilled);

    const byWork = await shortage.summary("work");
    expect(byWork.items.find((item) => item.id === skill.id)).toMatchObject({
      isWhole: false,
      level: "SOME",
      posts: 3,
      silent: 1,
      workers: 1,
    });
    // The post that named no exact work.
    expect(byWork.items.find((item) => item.id === category.id)).toMatchObject({
      isWhole: true,
      level: "NEEDED",
      posts: 1,
      silent: 1,
      workers: 1,
    });
    expect(byWork.open.map((item) => item.id)).toContain(waiting);
    expect(byWork.open.map((item) => item.id)).not.toContain(answered);
    // Somebody who covers the thana covers the area inside it.
    const byArea = await shortage.summary("area");
    expect(byArea.items.find((item) => item.id === area.id)).toMatchObject({
      posts: 4,
      silent: 2,
      workers: 1,
    });
  });

  it("keeps why somebody stopped, and counts only who stayed away", async () => {
    const stops = api.app.get(StopsService);
    const plan = await api.db.subscriptionPlan.findFirstOrThrow();
    const before = await stops.summary(30);
    const subscribe = (
      person: Actor,
      startedDaysAgo: number,
      endedDaysAgo: number | null,
    ) =>
      api.db.subscription.create({
        data: {
          cancelled_at:
            endedDaysAgo === null
              ? null
              : new Date(Date.now() - endedDaysAgo * DAY),
          plan_id: plan.id,
          starts_at: new Date(Date.now() - startedDaysAgo * DAY),
          status: endedDaysAgo === null ? "ACTIVE" : "CANCELLED",
          user_id: person.id,
        },
      });
    const record = (entityId: string, action: string) =>
      api.db.auditLog.create({
        data: { action, entity: "subscription", entity_id: entityId },
      });
    const [left, away, back] = [
      await worker(),
      await customer(),
      await worker(),
    ];
    const mine = await subscribe(left, 3, 0);
    await record(mine.id, "subscription.operator-cancelled");
    const unused = await subscribe(away, 60, 5);
    await record(unused.id, "subscription.auto-stopped");
    // A new password: one subscription ends, the next begins.
    await subscribe(back, 9, 2);
    await subscribe(back, 2, null);

    const say = (person: Actor, reason: string) =>
      api.post("subscriptions/stop-reason", person, { reason });
    expect((await say(left, "TOO_COSTLY").expect(200)).body.data).toEqual({
      recorded: true,
    });
    await say(left, "BECAUSE").expect(400);
    // Too long ago, or never stopped: nothing to keep it with.
    expect((await say(away, "OTHER").expect(200)).body.data.recorded).toBe(
      false,
    );
    expect((await say(back, "OTHER").expect(200)).body.data.recorded).toBe(
      false,
    );
    await api.post("subscriptions/stop-reason", undefined, {}).expect(401);

    const after = await stops.summary(30);
    const more = (part: "after" | "how" | "why", key: string) =>
      (after[part].find((item) => item.key === key)?.count ?? 0) -
      (before[part].find((item) => item.key === key)?.count ?? 0);
    expect(after.total - before.total).toBe(2);
    expect(more("how", "IN_APP")).toBe(1);
    expect(more("how", "UNUSED")).toBe(1);
    expect(more("after", "WEEK")).toBe(1);
    expect(more("after", "LATER")).toBe(1);
    expect(more("why", "TOO_COSTLY")).toBe(1);
    expect(after.answered - before.answered).toBe(1);
    expect(after.people.map((item) => item.id)).not.toContain(back.id);
    expect(after.people.find((item) => item.id === left.id)).toMatchObject({
      days: 3,
      how: "IN_APP",
      reason: "TOO_COSTLY",
    });
  });
});
