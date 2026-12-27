import { randomUUID } from "node:crypto";
import {
  AdminRole,
  RoleMode,
  SubscriptionStatus,
  TrustLevel,
  VerificationStatus,
} from "@prisma/client";

import { dhakaDay } from "../src/common/time/dhaka";
import { AdminActor } from "../src/modules/admin-auth/admin-auth.types";
import { AdminInboxService } from "../src/modules/admin-ops/admin-inbox.service";
import { AdminOpsService } from "../src/modules/admin-ops/admin-ops.service";
import { SubscriptionRevenueService } from "../src/modules/subscriptions/subscription-revenue.service";
import { SubscriptionsService } from "../src/modules/subscriptions/subscriptions.service";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("the admin's daily work", () => {
  let api: HttpHarness;
  let ops: AdminOpsService;
  let inbox: AdminInboxService;
  let revenue: SubscriptionRevenueService;
  let adminId: string;
  const context = { ip: "127.0.0.1", ua: "daily-test" };
  const staff = (role: AdminRole = AdminRole.ADMIN): AdminActor =>
    ({
      email: "admin@kaj.test",
      role,
      sessionId: randomUUID(),
      userId: adminId,
    }) as AdminActor;

  beforeAll(async () => {
    api = await HttpHarness.start();
    ops = api.app.get(AdminOpsService);
    inbox = api.app.get(AdminInboxService);
    revenue = api.app.get(SubscriptionRevenueService);
    adminId = (await api.actor([RoleMode.CUSTOMER])).id;
  });

  afterEach(() => setSwitch(false));
  afterAll(async () => {
    await api?.close();
  });

  const setSwitch = (on: boolean) =>
    api.db.featureFlag.update({
      data: { is_enabled: on },
      where: { key: "job_approval_enabled" },
    });
  const paper = async (user: Actor) =>
    (
      await api.db.document.create({
        data: {
          is_sensitive: true,
          kind: "VERIFICATION_DOCUMENT",
          mime: "image/jpeg",
          size_bytes: 2000,
          storage_key: `private/documents/${user.id}/${randomUUID()}.jpg`,
          user_id: user.id,
        },
      })
    ).id;
  const sendIdentity = async (user: Actor) => {
    const ids = {
      nidDocumentId: await paper(user),
      selfieDocumentId: await paper(user),
    };
    const sent = await api
      .post("verification-requests", user, {
        gender: "FEMALE",
        kind: "IDENTITY",
        ...ids,
      })
      .expect(201);
    return { id: sent.body.data.id as string, ...ids };
  };
  const count = async (key: string, role?: AdminRole) =>
    (await inbox.inbox(staff(role))).queues.find((item) => item.key === key)
      ?.count;

  describe("decisions", () => {
    it("takes a yes without words, and a no only with a reason", async () => {
      const person = await api.actor([RoleMode.WORKER], {
        trust: TrustLevel.PHONE,
      });
      const first = await sendIdentity(person);
      for (const reason of [undefined, "", "  x "])
        await expect(
          ops.decideVerification(
            first.id,
            { reason, status: VerificationStatus.REJECTED },
            staff(),
            context,
          ),
        ).rejects.toMatchObject({
          response: { code: "REFUSAL_REASON_REQUIRED" },
        });
      await ops.decideVerification(
        first.id,
        { reason: "ছবি ঝাপসা", status: VerificationStatus.REJECTED },
        staff(),
        context,
      );
      const mine = await api.get("verification-requests/mine", person);
      expect(mine.body.data.items[0].rejectionReason).toBe("ছবি ঝাপসা");

      const second = await sendIdentity(person);
      await ops.decideVerification(
        second.id,
        { status: VerificationStatus.APPROVED },
        staff(),
        context,
      );
      const record = await api.db.auditLog.findFirstOrThrow({
        orderBy: { created_at: "desc" },
        where: { action: "ADMIN_VERIFICATION_DECIDED", entity_id: second.id },
      });
      expect(record.after_json).toMatchObject({ reason: "Approved" });
    });

    it("tells the NID from the selfie", async () => {
      const person = await api.actor([RoleMode.WORKER], {
        trust: TrustLevel.PHONE,
      });
      const sent = await sendIdentity(person);
      const list = await ops.verifications(
        { limit: 100 } as never,
        staff(),
        context,
      );
      const sides = Object.fromEntries(
        list.items
          .find((item) => item.id === sent.id)!
          .documents.map((item) => [item.id, item.side]),
      );
      expect(sides).toEqual({
        [sent.nidDocumentId]: "NID",
        [sent.selfieDocumentId]: "SELFIE",
      });
    });
  });

  describe("every new post waiting for staff", () => {
    const draft = async (poster: Actor) => {
      const slot = futureSlot(6);
      const category = await api.db.category.findFirstOrThrow({
        where: {
          is_active: true,
          parent_id: null,
          requires_manual_approval: false,
          requires_poster_identity: false,
        },
      });
      const place = await api.db.location.findFirstOrThrow({
        where: { is_active: true, type: "AREA" },
      });
      return (
        await api
          .post("jobs", poster, {
            budgetMaxPoisha: "20000",
            budgetMinPoisha: "10000",
            categoryId: category.id,
            description: "A job used only by the daily work test.",
            endsAt: slot.endsAt.toISOString(),
            jobType: "ONE_TIME",
            locationId: place.id,
            paymentModel: "FIXED",
            skillIds: [],
            startsAt: slot.startsAt.toISOString(),
            title: "Daily work job",
          })
          .expect(201)
      ).body.data.id as string;
    };
    const statusOf = async (id: string) =>
      (await api.db.job.findUniqueOrThrow({ where: { id } })).status;

    it("publishes at once with the switch off, as before", async () => {
      const poster = await api.actor([RoleMode.CUSTOMER]);
      const id = await draft(poster);
      await api.post(`jobs/${id}/publish`, poster).expect(201);
      expect(await statusOf(id)).toBe("APPLICATIONS_OPEN");
    });

    it("holds the post until one click, with the switch on", async () => {
      await setSwitch(true);
      const poster = await api.actor([RoleMode.CUSTOMER]);
      const before = (await count("jobs"))!;
      const id = await draft(poster);
      await api.post(`jobs/${id}/publish`, poster).expect(201);
      expect(await statusOf(id)).toBe("DRAFT");
      expect(await count("jobs")).toBe(before + 1);
      const recent = (await inbox.inbox(staff())).recent;
      expect(recent).toContainEqual(
        expect.objectContaining({ id, type: "JOB_WAITING" }),
      );

      await ops.decideJobApproval(id, { approve: true }, staff(), context);
      expect(await statusOf(id)).toBe("APPLICATIONS_OPEN");
      expect(await count("jobs")).toBe(before);
    });
  });

  describe("what waits", () => {
    it("counts by queue and shows a role only what it may open", async () => {
      const before = (await count("identity"))!;
      const person = await api.actor([RoleMode.WORKER], {
        trust: TrustLevel.PHONE,
      });
      await sendIdentity(person);
      expect(await count("identity")).toBe(before + 1);
      expect(await count("identity", AdminRole.FINANCE)).toBeUndefined();
      expect(await count("orderPayments", AdminRole.SUPPORT)).toBeUndefined();
      const finance = await inbox.inbox(staff(AdminRole.FINANCE));
      expect(
        finance.recent.filter((item) =>
          /^VERIFICATION|REPORT/u.test(item.type),
        ),
      ).toEqual([]);
    });

    it("never lists a draft nobody sent", async () => {
      const poster = await api.actor([RoleMode.CUSTOMER]);
      const id = await api.openJob(poster);
      await api.db.job.update({
        data: { status: "DRAFT" },
        where: { id },
      });
      const { recent } = await inbox.inbox(staff());
      expect(recent.map((item) => item.id)).not.toContain(id);
    });
  });

  describe("money from subscriptions", () => {
    const subscriber = async () => {
      const user = await api.actor([RoleMode.WORKER]);
      const plan = await api.db.subscriptionPlan.findFirstOrThrow({
        where: { code: "bdapps-daily" },
      });
      const operator = await api.db.mobileOperator.findFirstOrThrow();
      await api.db.userOperatorIdentity.create({
        data: { operator_id: operator.id, user_id: user.id },
      });
      await api.db.subscription.create({
        data: {
          expires_at: new Date(Date.now() + 86_400_000),
          plan_id: plan.id,
          starts_at: new Date(Date.now() - 60_000),
          status: SubscriptionStatus.ACTIVE,
          user_id: user.id,
        },
      });
      return { price: plan.price_poisha, user };
    };
    const carrier = (userId: string, status: "REGISTERED" | "CHARGE_PENDING") =>
      api.app.get(SubscriptionsService).applyCarrierStatus(userId, {
        operatorCode: "ROBI",
        source: "status",
        status,
      });

    it("counts one day once, and none while the charge is pending", async () => {
      const before = await revenue.summary();
      const { price, user } = await subscriber();
      await carrier(user.id, "CHARGE_PENDING");
      const pending = await revenue.summary();
      expect(pending.totalPoisha).toBe(before.totalPoisha);
      expect(pending.waitingForBalance).toBe(before.waitingForBalance + 1);

      await carrier(user.id, "REGISTERED");
      await carrier(user.id, "REGISTERED");
      const after = await revenue.summary();
      expect(BigInt(after.totalPoisha)).toBe(
        BigInt(before.totalPoisha) + price,
      );
      expect(BigInt(after.monthPoisha)).toBe(
        BigInt(before.monthPoisha) + price,
      );
      expect(after).toMatchObject({
        activeNow: before.activeNow + 1,
        payersEver: before.payersEver + 1,
        startedThisWeek: before.startedThisWeek + 1,
        todayPeople: before.todayPeople + 1,
      });
      expect(after.days).toHaveLength(30);
      expect(after.days.at(-1)).toMatchObject({
        day: dhakaDay(new Date()),
        people: after.todayPeople,
      });
    });

    it("keeps the operator's own figures apart and never counts a day twice", async () => {
      const add = (fromDay: string, toDay: string, amountPoisha = "100000") =>
        revenue.addStatement(
          { amountPoisha, fromDay, toDay },
          staff(),
          context,
        );
      const before = await revenue.summary();
      const { id } = await add("2024-01-01", "2024-01-31");
      const after = await revenue.summary();
      expect(BigInt(after.reportedPoisha)).toBe(
        BigInt(before.reportedPoisha) + 100000n,
      );
      expect(after.totalPoisha).toBe(before.totalPoisha);
      await expect(add("2024-01-31", "2024-02-10")).rejects.toMatchObject({
        response: { code: "STATEMENT_OVERLAPS" },
      });
      for (const [from, to] of [
        ["2024-03-10", "2024-03-01"],
        ["2024-02-31", "2024-03-01"],
        ["2024-03-01", "2999-01-01"],
      ] as const)
        await expect(add(from, to)).rejects.toMatchObject({
          response: { code: "STATEMENT_DAYS_INVALID" },
        });
      await revenue.removeStatement(id, staff(), context);
      expect((await revenue.summary()).reportedPoisha).toBe(
        before.reportedPoisha,
      );
    });
  });
});
