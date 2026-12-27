import { randomUUID } from "node:crypto";
import { AdminRole, RoleMode } from "@prisma/client";

import { AdminActor } from "../src/modules/admin-auth/admin-auth.types";
import { AdminBookingsService } from "../src/modules/admin-tracking/admin-bookings.service";
import { AdminJobPageService } from "../src/modules/admin-tracking/admin-job-page.service";
import { AdminOrdersService } from "../src/modules/admin-tracking/admin-orders.service";
import { AdminReportedChatService } from "../src/modules/admin-tracking/admin-reported-chat.service";
import { AdminReviewsService } from "../src/modules/admin-tracking/admin-reviews.service";
import { AdminUserPageService } from "../src/modules/admin-tracking/admin-user-page.service";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("the admin follows what happens", () => {
  let api: HttpHarness;
  let adminId: string;
  let customer: Actor;
  let worker: Actor;
  let done: { jobId: string; applicationId: string; assignmentId: string };
  const context = { ip: "127.0.0.1", ua: "tracking-test" };
  const staff = (role: AdminRole = AdminRole.ADMIN) =>
    ({
      email: "admin@kaj.test",
      role,
      sessionId: randomUUID(),
      userId: adminId,
    }) as AdminActor;
  const looked = (action: string, id: string) =>
    api.db.auditLog.count({ where: { action, entity_id: id } });

  beforeAll(async () => {
    api = await HttpHarness.start();
    adminId = (await api.actor([RoleMode.CUSTOMER])).id;
    customer = await api.actor([RoleMode.CUSTOMER], {
      displayName: "Rahima Tracking",
    });
    worker = await api.actor([RoleMode.WORKER], {
      displayName: "Kamal Tracking",
    });
    done = await api.completedAssignment(customer, worker);
  });
  afterAll(async () => {
    await api?.close();
  });

  it("shows one job from the post to the end", async () => {
    const jobs = api.app.get(AdminJobPageService);
    const page = await jobs.page(done.jobId, staff(), context);
    expect(page.poster).toEqual({ id: customer.id, name: "Rahima Tracking" });
    expect(page.applications).toMatchObject([
      { pricePoisha: "15000", worker: { name: "Kamal Tracking" } },
    ]);
    expect(page.assignments).toMatchObject([{ status: "COMPLETED" }]);
    const steps = page.history.map((step) => step.status);
    expect(steps[0]).toBe("DRAFT");
    expect(steps).toContain("CONFIRMED");
    expect(steps.at(-1)).toBe(page.status);
    expect(page.reports).toEqual([]);
    expect(await looked("ADMIN_JOB_PAGE_VIEWED", done.jobId)).toBe(1);
    // Finance does not handle reports, so it is not told of them.
    const forFinance = await jobs.page(
      done.jobId,
      staff(AdminRole.FINANCE),
      context,
    );
    expect(forFinance.reports).toBeNull();
    await expect(
      jobs.page(randomUUID(), staff(), context),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("shows one person, each role only its own part", async () => {
    const users = api.app.get(AdminUserPageService);
    await api.db.subscriptionChargeDay.createMany({
      data: ["2026-12-01", "2026-12-02"].map((day) => ({
        amount_poisha: 278n,
        day: new Date(day),
        user_id: worker.id,
      })),
    });
    const page = await users.page(worker.id, staff(), context);
    expect(page).toMatchObject({
      counts: { applications: 1, bookings: 0, worked: 1 },
      name: "Kamal Tracking",
      subscription: {
        lastPaidDay: "2026-12-02",
        paidDays: 2,
        paidPoisha: "556",
      },
      worked: [{ jobId: done.jobId, other: { name: "Rahima Tracking" } }],
    });
    expect(page.verifications).toEqual([]);
    const forSupport = await users.page(
      worker.id,
      staff(AdminRole.SUPPORT),
      context,
    );
    expect(forSupport.subscription).toBeNull();
    expect(forSupport.reports).toEqual([]);
    const forFinance = await users.page(
      worker.id,
      staff(AdminRole.FINANCE),
      context,
    );
    expect(forFinance.subscription).not.toBeNull();
    expect(forFinance.reports).toBeNull();
    expect(forFinance.verifications).toBeNull();
    expect(await looked("ADMIN_USER_PAGE_VIEWED", worker.id)).toBe(3);
  });

  it("lists direct bookings, and tells a no from no answer", async () => {
    const bookings = api.app.get(AdminBookingsService);
    const category = await api.db.category.findFirstOrThrow({
      where: { is_active: true, parent_id: null },
    });
    const location = await api.db.location.findFirstOrThrow({
      where: { is_active: true },
    });
    const book = async (days: number) => {
      const slot = futureSlot(days);
      const sent = await api
        .post(`workers/${worker.id}/booking-requests`, customer, {
          categoryId: category.id,
          description: "Fix the water pump at home, please.",
          endsAt: slot.endsAt.toISOString(),
          locationId: location.id,
          offeredPricePoisha: "80000",
          startsAt: slot.startsAt.toISOString(),
          title: `Pump ${days}`,
        })
        .expect(201);
      return sent.body.data.id as string;
    };
    const first = await book(8);
    const second = await book(9);
    const list = (state: "all" | "waiting" | "refused", search?: string) =>
      bookings.list({ limit: 50, search, state }, staff(), context);
    const mine = (page: Awaited<ReturnType<typeof list>>) =>
      page.items.filter((item) => item.worker.id === worker.id);
    const waiting = await list("waiting");
    // The one asked first stands first; ordinary jobs are not here.
    expect(mine(waiting).map((item) => item.id)).toEqual([first, second]);
    expect(mine(waiting)[0]).toMatchObject({
      customer: { name: "Rahima Tracking" },
      pricePoisha: "80000",
      title: "Pump 8",
    });
    await api.db.assignment.update({
      data: {
        cancel_reason: "Confirmation window expired",
        status: "DECLINED",
      },
      where: { id: first },
    });
    await api.db.assignment.update({
      data: { cancel_reason: "Not free that day", status: "DECLINED" },
      where: { id: second },
    });
    const refused = mine(await list("refused"));
    expect(refused.map((item) => [item.id, item.noReply])).toEqual([
      [second, false],
      [first, true],
    ]);
    expect(mine(await list("all", "rahima track"))).toHaveLength(2);
    expect(mine(await list("all", "nobody here"))).toHaveLength(0);
  });

  describe("home-made orders", () => {
    let productId: string;
    const order = (extra: object) =>
      api.db.homemadeOrder.create({
        data: {
          buyer_user_id: customer.id,
          fulfilment: "PICKUP",
          needed_by: new Date("2027-01-03"),
          product_id: productId,
          product_title: "Nakshi kantha",
          quantity: 1,
          seller_user_id: worker.id,
          unit: "piece",
          unit_price_poisha: 250000n,
          ...extra,
        },
      });

    beforeAll(async () => {
      const kind = await api.db.homemadeKind.findFirstOrThrow();
      const location = await api.db.location.findFirstOrThrow();
      productId = (
        await api.db.homemadeProduct.create({
          data: {
            days_needed: 5,
            kind_id: kind.id,
            location_id: location.id,
            price_poisha: 250000n,
            seller_user_id: worker.id,
            title: "Nakshi kantha",
            unit: "piece",
          },
        })
      ).id;
    });

    it("puts a reported problem first, once", async () => {
      const orders = api.app.get(AdminOrdersService);
      const problem = await order({
        problem_at: new Date(Date.now() + 60_000),
        problem_note: "Torn on one side",
        status: "READY",
      });
      const newer = await order({ status: "REQUESTED" });
      const all = await orders.list(
        { limit: 50, state: "all" },
        staff(),
        context,
      );
      expect(all.items[0]).toMatchObject({ hasProblem: true, id: problem.id });
      expect(all.items.filter((item) => item.id === problem.id)).toHaveLength(
        1,
      );
      expect(all.items.map((item) => item.id)).toContain(newer.id);
      expect(all.problems).toBeGreaterThanOrEqual(1);
      const byNumber = await orders.list(
        { limit: 50, search: `#${newer.number}`, state: "all" },
        staff(),
        context,
      );
      expect(byNumber.items.map((item) => item.id)).toEqual([newer.id]);
      const page = await orders.page(problem.id, staff(), context);
      expect(page.steps.map((step) => step.key)).toEqual([
        "REQUESTED",
        "PROBLEM",
      ]);
      expect(page.problemNote).toBe("Torn on one side");
      expect(page.payments).toEqual([]);
      const forSupport = await orders.page(
        problem.id,
        staff(AdminRole.SUPPORT),
        context,
      );
      expect(forSupport.payments).toBeNull();
    });

    it("hides a review of an order from the shop, and its stars", async () => {
      const reviews = api.app.get(AdminReviewsService);
      await order({
        rating: 5,
        review: "Lovely",
        reviewed_at: new Date(),
        status: "RECEIVED",
      });
      const bad = await order({
        rating: 1,
        review: "Swear words",
        reviewed_at: new Date(),
        status: "RECEIVED",
      });
      const shown = async () =>
        (await api.get(`homemade/products/${productId}`, customer).expect(200))
          .body.data;
      expect((await shown()).reviews).toHaveLength(2);
      await reviews.setVisibility(
        bad.id,
        { reason: "মিথ্যা কথা", source: "homemade", visible: false },
        staff(),
        context,
      );
      const after = await shown();
      expect(after.reviews.map((item: { text: string }) => item.text)).toEqual([
        "Lovely",
      ]);
      const seller = await api
        .get(`homemade/orders/${bad.id}`, worker)
        .expect(200);
      expect(seller.body.data.review).toBeNull();
      const buyer = await api
        .get(`homemade/orders/${bad.id}`, customer)
        .expect(200);
      expect(buyer.body.data.review.text).toBe("Swear words");
      const hidden = await reviews.list(
        { limit: 50, source: "homemade", state: "hidden" },
        staff(),
        context,
      );
      expect(hidden.items.map((item) => item.id)).toContain(bad.id);
    });
  });

  it("hides a job review, tells its writer why, and leaves the other alone", async () => {
    const reviews = api.app.get(AdminReviewsService);
    await api
      .post(`assignments/${done.assignmentId}/reviews`, customer, {
        comment: "Bad words here",
        rating: 1,
      })
      .expect(201);
    await api
      .post(`assignments/${done.assignmentId}/reviews`, worker, {
        comment: "Paid on time",
        rating: 5,
      })
      .expect(201);
    const row = await api.db.review.findFirstOrThrow({
      where: { reviewer_user_id: customer.id },
    });
    const hide = (reason?: string) =>
      reviews.setVisibility(
        row.id,
        { reason, source: "work", visible: false },
        staff(),
        context,
      );
    const stars = async () =>
      (
        await api.db.workerProfile.findUniqueOrThrow({
          where: { user_id: worker.id },
        })
      ).rating_count;
    const seen = (as: Actor) =>
      api
        .get(`assignments/${done.assignmentId}/reviews`, as)
        .expect(200)
        .then((response) => response.body.data);
    expect(await stars()).toBe(1);
    await expect(hide()).rejects.toMatchObject({
      response: { code: "REFUSAL_REASON_REQUIRED" },
    });
    await hide("গালি আছে");
    await hide("গালি আছে");
    expect(await stars()).toBe(0);
    // The worker no longer sees it; what the worker wrote still stands.
    expect((await seen(worker)).receivedReview).toBeNull();
    const writer = await seen(customer);
    expect(writer).toMatchObject({
      canReview: false,
      myReview: { comment: "Bad words here" },
      receivedReview: { comment: "Paid on time" },
      revealed: true,
    });
    const told = await api.db.notification.findMany({
      where: { type: "REVIEW_HIDDEN", user_id: customer.id },
    });
    // Hidden twice in a row, told once.
    expect(
      told.filter((item) => item.body_key === "কারণ: গালি আছে"),
    ).toHaveLength(1);
    await reviews.setVisibility(
      row.id,
      { source: "work", visible: true },
      staff(),
      context,
    );
    expect(await stars()).toBe(1);
    expect((await seen(worker)).receivedReview.comment).toBe("Bad words here");
  });

  it("opens a chat only through a report, up to the report", async () => {
    const chats = api.app.get(AdminReportedChatService);
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
    const conversation = await api.db.conversation.create({
      data: {
        participants: {
          create: [{ user_id: customer.id }, { user_id: worker.id }],
        },
        scope_key: `tracking:${randomUUID()}`,
      },
    });
    const say = (body: string, minutes: number, extra: object = {}) =>
      api.db.message.create({
        data: {
          body,
          conversation_id: conversation.id,
          created_at: at(minutes),
          sender_user_id: worker.id,
          type: "TEXT",
          ...extra,
        },
      });
    for (let index = 0; index < 31; index++)
      await say(`Line ${index}`, index - 100);
    await say("Taken back", -5, { deleted_at: at(-4) });
    const report = await api.db.report.create({
      data: {
        reason_code: "SCAM",
        reporter_user_id: customer.id,
        subject_user_id: worker.id,
        target_id: conversation.id,
        target_type: "CONVERSATION",
      },
    });
    await say("After the report", 5);
    const read = await chats.read(report.id, staff(), context);
    expect(read.items).toHaveLength(30);
    expect(read.items[0]!.body).toBe("Line 2");
    expect(read.items.at(-1)).toMatchObject({
      body: null,
      isDeleted: true,
      isReporter: false,
    });
    expect(await looked("ADMIN_REPORTED_CHAT_VIEWED", report.id)).toBe(1);

    // One message reported, and taken back afterwards: still there to judge.
    const bad = await say("Send 500 taka first", -2, {
      deleted_at: at(3),
    });
    const single = await api.db.report.create({
      data: {
        reason_code: "SCAM",
        reporter_user_id: customer.id,
        subject_user_id: worker.id,
        target_id: bad.id,
        target_type: "MESSAGE",
      },
    });
    expect(
      (await chats.read(single.id, staff(), context)).items.at(-1),
    ).toMatchObject({
      body: "Send 500 taka first",
      isDeleted: false,
      isReported: true,
    });

    const other = await api.db.report.create({
      data: {
        reason_code: "SCAM",
        reporter_user_id: customer.id,
        subject_user_id: worker.id,
        target_id: worker.id,
        target_type: "USER",
      },
    });
    await expect(chats.read(other.id, staff(), context)).rejects.toMatchObject({
      response: { code: "REPORT_HAS_NO_CHAT" },
    });
  });
});
