import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { AdminRole, Gender, RoleMode, TrustLevel } from "@prisma/client";
import type { Response } from "supertest";

import { STORAGE_PORT } from "../src/infra/storage/storage.port";
import { HomemadeOrdersService } from "../src/modules/homemade/homemade-orders.service";
import { adminSession } from "./support/admin-session";
import { Actor, HttpHarness } from "./support/http-harness";
import { MemoryStorage } from "./support/memory-storage";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const REASON = "Testing the home-made part.";
const DAY = 86_400_000;
const inDays = (days: number) =>
  new Date(Date.now() + 6 * 3_600_000 + days * DAY).toISOString().slice(0, 10);

databaseDescribe("home-made products and orders (real HTTP)", () => {
  let api: HttpHarness;
  let admin: Actor;
  let seller: Actor;
  let buyer: Actor;
  let kindId: string;
  let areaId: string;
  let productId: string;

  const ok = async (call: PromiseLike<Response>) => {
    const response = await call;
    if (response.status >= 300)
      throw new Error(`${response.status}: ${JSON.stringify(response.body)}`);
    return response.body.data;
  };
  const refusal = async (call: PromiseLike<Response>) => {
    const { status, body } = await call;
    return `${status} ${body.error?.code}`;
  };
  const photo = async (owner: Actor) =>
    (
      await api.db.document.create({
        data: {
          user_id: owner.id,
          kind: "HOMEMADE_PHOTO",
          storage_key: `private/documents/${randomUUID()}.webp`,
          mime: "image/webp",
          size_bytes: 1000,
          is_sensitive: false,
        },
      })
    ).id;
  const product = async (owner: Actor, extra: object = {}) => ({
    kindId,
    title: "Hand-stitched quilt",
    description: "Two layers. Call 01712345678 for more.",
    pricePoisha: "180000",
    unit: "পিস",
    daysNeeded: 5,
    monthlyCapacity: 4,
    canPickup: true,
    canDeliver: false,
    photoIds: [await photo(owner)],
    ...extra,
  });
  const wanted = (extra: object = {}) => ({
    quantity: 2,
    neededBy: inDays(20),
    wishes: "Red and green. My number is 01812345678",
    answers: { size: "বড়" },
    fulfilment: "PICKUP",
    ...extra,
  });
  const order = (as: Actor, extra: object = {}, id = productId) =>
    api.post(`homemade/products/${id}/orders`, as, wanted(extra));
  const step = (as: Actor, id: string, name: string, body: object = {}) =>
    api.post(`homemade/orders/${id}/${name}`, as, body);
  const offer = { totalPoisha: "380000", readyBy: inDays(18) };
  /** An order both have agreed to. */
  const agreed = async () => {
    const { id } = await ok(order(buyer));
    await ok(step(seller, id, "offer", offer));
    await ok(step(buyer, id, "agree", offer));
    return id as string;
  };

  beforeAll(async () => {
    api = await HttpHarness.start((builder) =>
      builder.overrideProvider(STORAGE_PORT).useValue(new MemoryStorage()),
    );
    admin = await adminSession(api, AdminRole.ADMIN);
    kindId = (
      await api.db.homemadeKind.findUniqueOrThrow({
        where: { slug: "sewing" },
      })
    ).id;
    areaId = (
      await api.db.location.findFirstOrThrow({
        where: { is_active: true, type: "AREA" },
      })
    ).id;
    seller = await api.actor([RoleMode.WORKER], {
      displayName: "Rahima Begum",
      profile: { primary_location_id: areaId, gender: Gender.FEMALE },
    });
    buyer = await api.actor([RoleMode.CUSTOMER], {
      displayName: "Salma Akter",
      trust: TrustLevel.PHONE,
      profile: { primary_location_id: areaId },
    });
    productId = (
      await ok(api.post("homemade/products", seller, await product(seller)))
    ).id;
  });

  afterEach(async () => {
    // Ten orders a day is the limit; each test starts with a clean day.
    await api.db.workDiaryEntry.deleteMany({ where: { user_id: seller.id } });
    await api.db.homemadeOrder.deleteMany({
      where: { seller_user_id: seller.id },
    });
    await api.db.homemadeShop.deleteMany({ where: { user_id: seller.id } });
  });

  afterAll(async () => {
    await api?.close();
  });

  it("shows a product to guests and buyers without the seller's number", async () => {
    const guest = await ok(api.get("browse/homemade"));
    const card = guest.items.find(
      (item: { id: string }) => item.id === productId,
    );
    expect(card).toMatchObject({
      title: "Hand-stitched quilt",
      pricePoisha: "180000",
      unit: "পিস",
      leftThisMonth: 4,
      area: { id: areaId },
      seller: { name: "Rahima B.", isVerified: true, rating: null },
    });
    expect(card.photos).toHaveLength(1);
    const detail = await ok(api.get(`browse/homemade/${productId}`));
    expect(detail.description).not.toContain("01712345678");
    expect(detail.ordering).toBeNull();
    expect(detail.questions[0].id).toBe("size");

    const seen = await ok(api.get(`homemade/products/${productId}`, buyer));
    expect(seen).toMatchObject({ ordering: "OPEN", isMine: false });
    expect(JSON.stringify([guest, detail, seen])).not.toContain(seller.id);
    const near = await ok(api.get("homemade/nearby", buyer));
    expect(near.items[0].id).toBe(productId);
    // The shop's own things are not suggested to its owner.
    const own = await ok(api.get("homemade/nearby", seller));
    expect(own.items.map((item: { id: string }) => item.id)).not.toContain(
      productId,
    );
  });

  it("goes from the wish to the review, and into the seller's diary", async () => {
    const wish = await photo(buyer);
    const asked = await ok(order(buyer, { photoIds: [wish] }));
    expect(asked).toMatchObject({
      status: "REQUESTED",
      side: "BUYER",
      actions: ["CANCEL"],
      conversationId: null,
      answers: [{ value: "বড়" }],
    });
    expect(asked.photos).toHaveLength(1);

    // The buyer's number stays hidden until the seller answers.
    const incoming = await ok(api.get(`homemade/orders/${asked.id}`, seller));
    expect(incoming.wishes).not.toContain("01812345678");
    expect(incoming.person.name).toBe("Salma A.");
    expect(await refusal(step(buyer, asked.id, "agree", offer))).toBe(
      "409 HOMEMADE_ORDER_CHANGED",
    );

    const offered = await ok(
      step(seller, asked.id, "offer", { ...offer, note: "A bit more cloth" }),
    );
    expect(offered.conversationId).toBeTruthy();
    // Both can write in the chat the answer opened.
    for (const person of [buyer, seller])
      await ok(
        api.post(`conversations/${offered.conversationId}/messages`, person, {
          type: "TEXT",
          body: "Hello",
          clientNonce: randomUUID(),
        }),
      );

    // An offer changed after the buyer looked is not agreed to by accident.
    await ok(
      step(seller, asked.id, "offer", { ...offer, totalPoisha: "390000" }),
    );
    expect(await refusal(step(buyer, asked.id, "agree", offer))).toBe(
      "409 HOMEMADE_OFFER_CHANGED",
    );
    await ok(
      step(buyer, asked.id, "agree", { ...offer, totalPoisha: "390000" }),
    );
    expect(
      (await ok(api.get(`homemade/products/${productId}`, buyer)))
        .leftThisMonth,
    ).toBe(2);

    await ok(step(seller, asked.id, "ready"));
    expect(await refusal(step(buyer, asked.id, "hand-over"))).toBe(
      "409 HOMEMADE_ORDER_CHANGED",
    );
    await ok(step(buyer, asked.id, "received"));
    const diary = await api.db.workDiaryEntry.findUniqueOrThrow({
      where: { id: asked.id },
    });
    expect(diary).toMatchObject({
      user_id: seller.id,
      amount_poisha: 390000n,
      received_poisha: 390000n,
    });
    const shop = await ok(api.get("homemade/shop", seller));
    expect(shop).toMatchObject({
      earnedThisMonthPoisha: "390000",
      finishedOrders: 1,
      inProgress: 0,
    });

    await ok(step(buyer, asked.id, "review", { rating: 5, review: "Lovely" }));
    expect(await refusal(step(buyer, asked.id, "review", { rating: 1 }))).toBe(
      "409 HOMEMADE_ORDER_CHANGED",
    );
    const after = await ok(api.get(`browse/homemade/${productId}`));
    expect(after.seller.rating).toEqual({ average: "5.0", count: 1 });
    expect(after.reviews[0]).toMatchObject({ rating: 5, text: "Lovely" });

    const told = async (person: Actor) =>
      (
        await api.db.notification.findMany({
          where: { user_id: person.id, type: { startsWith: "HOMEMADE_" } },
          select: { type: true },
        })
      ).map((item) => item.type.replace("HOMEMADE_ORDER_", ""));
    expect(new Set(await told(seller))).toEqual(
      new Set(["NEW", "CONFIRMED", "RECEIVED", "REVIEWED"]),
    );
    expect(new Set(await told(buyer))).toEqual(new Set(["OFFERED", "READY"]));
  });

  it("two taps at once move an order only once", async () => {
    const id = await agreed();
    const both = await Promise.all([
      step(buyer, id, "received"),
      step(buyer, id, "received"),
    ]);
    expect(both.map((item) => item.status).sort()).toEqual([200, 409]);
    expect(
      await api.db.workDiaryEntry.count({ where: { user_id: seller.id } }),
    ).toBe(1);
  });

  /** As if the seller had handed it over that many days ago. */
  const handedOver = async (id: string, days: number) => {
    await api.db.homemadeOrder.update({
      where: { id },
      data: { handed_over_at: new Date(Date.now() - days * DAY - 1000) },
    });
    return api.app.get(HomemadeOrdersService).closeSilent();
  };
  const statusOf = async (id: string) =>
    (await ok(api.get(`homemade/orders/${id}`, buyer))).status;

  it("a silent buyer is reminded twice, then the order closes itself", async () => {
    const id = await agreed();
    await ok(step(seller, id, "ready"));
    const given = await ok(step(seller, id, "hand-over"));
    expect(given.actions).toEqual([]);
    expect(given.closesAt).toBeTruthy();
    expect(await handedOver(id, 0)).toEqual({ closed: 0, reminded: 0 });
    expect(await handedOver(id, 1)).toEqual({ closed: 0, reminded: 1 });
    expect(await handedOver(id, 1)).toEqual({ closed: 0, reminded: 0 });
    expect(await handedOver(id, 2)).toEqual({ closed: 0, reminded: 1 });
    expect(await statusOf(id)).toBe("READY");
    expect(await handedOver(id, 3)).toEqual({ closed: 1, reminded: 0 });
    expect(await statusOf(id)).toBe("RECEIVED");
  });

  it("a reported problem stops the clock until staff decide", async () => {
    const id = await agreed();
    await ok(step(seller, id, "ready"));
    await ok(step(seller, id, "hand-over"));
    await ok(step(buyer, id, "problem", { note: "It never came to me" }));
    expect(await handedOver(id, 5)).toEqual({ closed: 0, reminded: 0 });
    const open = await ok(api.get("admin/homemade-orders/problems", admin));
    expect(
      open.items.find((item: { id: string }) => item.id === id),
    ).toMatchObject({ note: "It never came to me", sellerId: seller.id });
    await ok(
      api.post(`admin/homemade-orders/${id}/decide`, admin, {
        to: "BUYER",
        reason: REASON,
      }),
    );
    expect(await statusOf(id)).toBe("CANCELLED");
  });

  describe("with an advance", () => {
    let trx = 0;
    const PAY_TO = "01700000000";
    const PAYS_FROM = "01800000001";
    const PAYOUT = "01900000002";
    const settings = (value: object) =>
      api.db.configSetting.update({
        where: { key: "homemade.payment" },
        data: { value_json: value },
      });
    const turn = (is_enabled: boolean) =>
      api.db.featureFlag.update({
        where: { key: "homemade_advance_enabled" },
        data: { is_enabled },
      });
    const payout = (extra: object = {}) =>
      api.put("homemade/shop/payout", seller, {
        advancePercent: 10,
        contactNumber: PAYOUT,
        bkashNumber: PAYOUT,
        ...extra,
      });
    const money = (id = `TRX${process.pid}${1000 + trx++}`) => ({
      trxId: id,
      senderNumber: PAYS_FROM,
    });
    const listed = async (state: string, orderId: string) =>
      (
        await ok(
          api.get(`admin/homemade-payments?state=${state}&limit=50`, admin),
        )
      ).items.filter((item: { orderId: string }) => item.orderId === orderId);
    const act = (id: string, name: string, body: object) =>
      api.post(`admin/homemade-payments/${id}/${name}`, admin, body);
    /** Paid and checked, so the seller can begin. */
    const confirmed = async () => {
      const id = await agreed();
      const body = money();
      await ok(step(buyer, id, "pay-advance", body));
      const [payment] = await listed("CHECK", id);
      await ok(act(payment.id, "verify", { trxId: body.trxId }));
      return { id, paymentId: payment.id as string };
    };

    beforeEach(async () => {
      await settings({
        bkashNumber: PAY_TO,
        maxAdvancePercent: 10,
        sendFeeTaka: 5,
      });
      await turn(true);
      await ok(payout());
    });
    afterEach(async () => {
      await turn(false);
      await api.db.homemadePayment.deleteMany({
        where: { order: { seller_user_id: seller.id } },
      });
    });

    it("is off until an administrator turns it on and sets a number", async () => {
      await turn(false);
      expect(await statusOf(await agreed())).toBe("CONFIRMED");
      const shop = await ok(api.get("homemade/shop", seller));
      expect(shop.payout.mostPercent).toBe(0);
      await turn(true);
      await settings({
        bkashNumber: "",
        maxAdvancePercent: 10,
        sendFeeTaka: 5,
      });
      expect(await statusOf(await agreed())).toBe("CONFIRMED");
    });

    it("the seller sets a share within the limit, and where the money goes", async () => {
      expect(await refusal(payout({ advancePercent: 11 }))).toBe(
        "400 HOMEMADE_ADVANCE_TOO_HIGH",
      );
      expect(await refusal(payout({ bkashNumber: null }))).toBe(
        "409 HOMEMADE_PAYOUT_NUMBER_REQUIRED",
      );
      expect(await refusal(payout({ bkashNumber: "12345" }))).toBe(
        "400 VALIDATION_FAILED",
      );
      const saved = await ok(
        payout({ bkashNumber: null, bankDetails: "Bank" }),
      );
      expect(saved.payout).toMatchObject({
        advancePercent: 10,
        mostPercent: 10,
      });
    });

    it("the buyer hears of the advance before agreeing", async () => {
      const { id } = await ok(order(buyer));
      await ok(step(seller, id, "offer", offer));
      expect(await ok(api.get(`homemade/orders/${id}`, buyer))).toMatchObject({
        status: "OFFERED",
        advance: { amountPoisha: "38000", feePoisha: "500" },
        restPoisha: "342000",
        payTo: null,
        ifCancelled: null,
      });
    });

    it("goes from the advance to the money the seller gets", async () => {
      const id = await agreed();
      const waiting = await ok(api.get(`homemade/orders/${id}`, buyer));
      expect(waiting).toMatchObject({
        status: "AGREED",
        actions: ["PAY_ADVANCE", "CANCEL"],
        advance: { amountPoisha: "38000", feePoisha: "500" },
        restPoisha: "342000",
        payTo: { bkashNumber: PAY_TO },
        sellerPay: null,
      });
      expect(JSON.stringify(waiting)).not.toContain(PAYOUT);
      expect(await refusal(step(seller, id, "ready"))).toBe(
        "409 HOMEMADE_ORDER_CHANGED",
      );

      const wrong = money();
      const right = money();
      await ok(step(buyer, id, "pay-advance", wrong));
      await ok(step(buyer, id, "pay-advance", right));
      const forSeller = await ok(api.get(`homemade/orders/${id}`, seller));
      expect(forSeller.payments).toHaveLength(1);
      expect(JSON.stringify(forSeller)).not.toContain(right.trxId);
      expect(JSON.stringify(forSeller)).not.toContain(PAYS_FROM);

      const [payment] = await listed("CHECK", id);
      expect(payment).toMatchObject({ paidPoisha: "38500", isRepeated: false });
      // Staff had the page open since before the buyer corrected it.
      expect(
        await refusal(act(payment.id, "verify", { trxId: wrong.trxId })),
      ).toBe("409 HOMEMADE_PAYMENT_CHANGED");
      const taps = await Promise.all([
        act(payment.id, "verify", { trxId: right.trxId }),
        act(payment.id, "verify", { trxId: right.trxId }),
      ]);
      expect(taps.map((item) => item.status).sort()).toEqual([200, 409]);
      expect(await statusOf(id)).toBe("CONFIRMED");

      await ok(step(seller, id, "start"));
      await ok(step(seller, id, "ready"));
      const ready = await ok(api.get(`homemade/orders/${id}`, buyer));
      expect(ready.sellerPay.bkashNumber).toBe(PAYOUT);
      expect(await listed("SEND", id)).toEqual([]);
      await ok(step(buyer, id, "received"));

      const shop = await ok(api.get("homemade/shop", seller));
      expect(shop.money.heldPoisha).toBe("38000");
      const [due] = await listed("SEND", id);
      expect(due.sendTo).toMatchObject({ side: "SELLER", bkashNumber: PAYOUT });
      expect(
        await refusal(
          act(due.id, "sent", { to: "BUYER", reference: "SENT0001" }),
        ),
      ).toBe("409 HOMEMADE_PAYMENT_CHANGED");
      await ok(act(due.id, "sent", { to: "SELLER", reference: "SENT0001" }));
      expect(
        await refusal(
          act(due.id, "sent", { to: "SELLER", reference: "SENT0002" }),
        ),
      ).toBe("409 HOMEMADE_PAYMENT_CHANGED");
      const paid = await ok(api.get("homemade/shop", seller));
      expect(paid.money).toMatchObject({
        heldPoisha: "0",
        items: [{ status: "PAID_OUT", sentReference: "SENT0001" }],
      });
      expect(
        await api.db.auditLog.count({
          where: {
            entity_id: due.id,
            action: { startsWith: "ADMIN_HOMEMADE_PAYMENT_" },
          },
        }),
      ).toBe(2);
    });

    it("one bKash payment backs one order; a refused one can be sent again", async () => {
      const first = await agreed();
      const second = await agreed();
      const body = money();
      await ok(step(buyer, first, "pay-advance", body));
      expect(await refusal(step(buyer, second, "pay-advance", body))).toBe(
        "409 HOMEMADE_TRX_USED",
      );
      const [payment] = await listed("CHECK", first);
      await ok(
        act(payment.id, "reject", { trxId: body.trxId, reason: REASON }),
      );
      expect(await statusOf(first)).toBe("AGREED");
      await ok(step(buyer, second, "pay-advance", body));
      // Seen before, so staff are warned.
      expect((await listed("CHECK", second))[0].isRepeated).toBe(true);
      await ok(step(buyer, first, "pay-advance", money()));
    });

    it("who gets the advance depends on who leaves, and when", async () => {
      const before = await confirmed();
      await ok(step(buyer, before.id, "cancel"));
      expect((await listed("SEND", before.id))[0].sendTo).toMatchObject({
        side: "BUYER",
        bkashNumber: PAYS_FROM,
      });
      const after = await confirmed();
      const now = () => ok(api.get(`homemade/orders/${after.id}`, buyer));
      expect((await now()).ifCancelled).toBe("BUYER");
      await ok(step(seller, after.id, "start"));
      expect((await now()).ifCancelled).toBe("SELLER");
      await ok(step(buyer, after.id, "cancel"));
      const [kept] = await listed("SEND", after.id);
      expect(kept.sendTo.side).toBe("SELLER");
      // Staff can turn it round, with a reason.
      await ok(act(kept.id, "redirect", { to: "BUYER", reason: REASON }));
      expect((await listed("SEND", after.id))[0].sendTo.side).toBe("BUYER");
      const left = await confirmed();
      await ok(step(seller, left.id, "start"));
      await ok(step(seller, left.id, "cancel"));
      expect((await listed("SEND", left.id))[0].sendTo.side).toBe("BUYER");
    });

    it("money checked after the order was cancelled goes back", async () => {
      const id = await agreed();
      const body = money();
      await ok(step(buyer, id, "pay-advance", body));
      await ok(step(seller, id, "cancel"));
      const [payment] = await listed("CHECK", id);
      expect(
        (await ok(act(payment.id, "verify", { trxId: body.trxId }))).status,
      ).toBe("REFUND_DUE");
      expect(await statusOf(id)).toBe("CANCELLED");
    });

    it("the rest can be paid through KAAJ too", async () => {
      const { id } = await confirmed();
      await ok(step(seller, id, "ready"));
      const body = money();
      await ok(step(buyer, id, "pay-rest", body));
      await ok(step(buyer, id, "received"));
      const [payment] = await listed("CHECK", id);
      expect(payment).toMatchObject({ kind: "REST", amountPoisha: "342000" });
      await ok(act(payment.id, "verify", { trxId: body.trxId }));
      expect(await listed("SEND", id)).toHaveLength(2);
    });

    it("money already taken still moves after the switch goes off", async () => {
      const { id } = await confirmed();
      await turn(false);
      await ok(step(seller, id, "ready"));
      await ok(step(buyer, id, "received"));
      const [due] = await listed("SEND", id);
      await ok(act(due.id, "sent", { to: "SELLER", reference: "SENT0009" }));
    });

    it("only administrators and finance see payments", async () => {
      const support = await adminSession(api, AdminRole.SUPPORT);
      expect(
        (await api.get("admin/homemade-payments?state=CHECK", support)).status,
      ).toBe(403);
      const finance = await adminSession(api, AdminRole.FINANCE);
      await ok(api.get("admin/homemade-payments?state=CHECK", finance));
    });
  });

  it("either side can leave, with the reason shown to the other", async () => {
    const first = (await ok(order(buyer))).id;
    await ok(step(seller, first, "decline", { reason: "No cloth now" }));
    expect(
      (await ok(api.get(`homemade/orders/${first}`, buyer))).closed,
    ).toEqual({ by: "THEM", reason: "No cloth now" });
    const second = await agreed();
    await ok(step(buyer, second, "cancel", { reason: "Changed my mind" }));
    expect(await refusal(step(seller, second, "ready"))).toBe(
      "409 HOMEMADE_ORDER_CHANGED",
    );
    // Someone else sees nothing of it.
    const stranger = await api.actor([RoleMode.CUSTOMER]);
    expect(await refusal(api.get(`homemade/orders/${second}`, stranger))).toBe(
      "404 NOT_FOUND",
    );
  });

  it("refuses what cannot be ordered", async () => {
    expect(await refusal(order(seller))).toBe("409 OWN_PRODUCT");
    expect(await refusal(order(buyer, { answers: {} }))).toBe(
      "400 HOMEMADE_ANSWER_REQUIRED",
    );
    expect(await refusal(order(buyer, { fulfilment: "DELIVERY" }))).toBe(
      "400 VALIDATION_FAILED",
    );
    expect(await refusal(order(buyer, { neededBy: inDays(-1) }))).toBe(
      "400 VALIDATION_FAILED",
    );
    // A photo of someone else's.
    expect(
      await refusal(order(buyer, { photoIds: [await photo(seller)] })),
    ).toBe("400 HOMEMADE_PHOTO_UNAVAILABLE");
    await ok(
      api.put("homemade/shop", seller, {
        womenBuyersOnly: false,
        pausedUntil: inDays(2),
      }),
    );
    expect(await refusal(order(buyer))).toBe("409 SHOP_PAUSED");
    await ok(
      api.put("homemade/shop", seller, {
        womenBuyersOnly: false,
        pausedUntil: null,
      }),
    );
    for (let i = 0; i < 10; i++) await ok(order(buyer));
    expect(await refusal(order(buyer))).toBe("429 HOMEMADE_ORDER_LIMIT");
  });

  it("a shop for women buyers takes orders from verified women only", async () => {
    await ok(api.put("homemade/shop", seller, { womenBuyersOnly: true }));
    const person = (gender: Gender | null, trust: TrustLevel) =>
      api.actor([RoleMode.CUSTOMER], { trust, profile: { gender } });
    const woman = await person(Gender.FEMALE, TrustLevel.IDENTITY);
    const unchecked = await person(Gender.FEMALE, TrustLevel.PHONE);
    const unsaid = await person(null, TrustLevel.PHONE);
    const man = await person(Gender.MALE, TrustLevel.IDENTITY);
    const ordering = async (as: Actor) =>
      (await ok(api.get(`homemade/products/${productId}`, as))).ordering;
    expect(await ordering(woman)).toBe("OPEN");
    expect(await ordering(unchecked)).toBe("IDENTITY_REQUIRED");
    expect(await ordering(unsaid)).toBe("IDENTITY_REQUIRED");
    expect(await ordering(man)).toBe("WOMEN_ONLY");
    await ok(order(woman));
    expect(await refusal(order(unchecked))).toBe("409 BUYER_IDENTITY_REQUIRED");
    expect(await refusal(order(man))).toBe("403 WOMEN_BUYERS_ONLY");
  });

  it("a block, a closed account and the switch are respected", async () => {
    const id = (await ok(order(buyer))).id;
    await api.db.userBlock.create({
      data: { blocker_user_id: seller.id, blocked_user_id: buyer.id },
    });
    expect(
      await refusal(api.get(`homemade/products/${productId}`, buyer)),
    ).toBe("404 NOT_FOUND");
    expect(await refusal(order(buyer))).toBe("403 USER_BLOCKED");
    expect(await refusal(step(seller, id, "offer", offer))).toBe(
      "403 USER_BLOCKED",
    );
    await ok(step(buyer, id, "cancel"));
    await api.db.userBlock.deleteMany({
      where: { blocker_user_id: seller.id },
    });

    await api.db.featureFlag.update({
      where: { key: "homemade_enabled" },
      data: { is_enabled: false },
    });
    expect((await ok(api.get("browse/homemade"))).items).toEqual([]);
    expect(await refusal(order(buyer))).toBe("403 FEATURE_DISABLED");
    await api.db.featureFlag.update({
      where: { key: "homemade_enabled" },
      data: { is_enabled: true },
    });

    const leaving = await api.actor([RoleMode.CUSTOMER]);
    const open = (await ok(order(leaving))).id;
    await ok(api.delete("me", leaving));
    expect(await ok(api.get(`homemade/orders/${open}`, seller))).toMatchObject({
      status: "CANCELLED",
      closed: { by: "KAAJ" },
    });
  });

  it("the seller changes and removes a product; a sent order stays", async () => {
    const mine = await ok(
      api.post("homemade/products", seller, await product(seller)),
    );
    const change = await product(seller, {
      photoIds: [mine.photos[0].id, await photo(seller)],
      title: "Baby quilt",
      isActive: false,
    });
    const changed = await ok(
      api.put(`homemade/products/${mine.id}`, seller, change),
    );
    expect(changed).toMatchObject({ title: "Baby quilt" });
    expect(changed.photos).toHaveLength(2);
    expect(await refusal(api.get(`homemade/products/${mine.id}`, buyer))).toBe(
      "404 NOT_FOUND",
    );
    expect(
      await refusal(api.put(`homemade/products/${mine.id}`, buyer, change)),
    ).toBe("404 NOT_FOUND");
    await ok(
      api.put(`homemade/products/${mine.id}`, seller, {
        ...change,
        isActive: true,
      }),
    );
    const id = (await ok(order(buyer, {}, mine.id))).id;
    await ok(api.delete(`homemade/products/${mine.id}`, seller));
    expect(
      (await ok(api.get(`homemade/orders/${id}`, buyer))).product.title,
    ).toBe("Baby quilt");
    expect(
      await refusal(
        api.post(
          "homemade/products",
          seller,
          await product(seller, { unit: "টন" }),
        ),
      ),
    ).toBe("400 VALIDATION_FAILED");
  });

  it("an administrator sets kinds and questions, and can hide a product", async () => {
    const slug = `test-${randomUUID().slice(0, 8)}`;
    const body = {
      reason: REASON,
      slug,
      nameEn: "Candles",
      nameBn: "মোমবাতি",
      icon: "gift",
      units: ["পিস"],
      questions: [
        {
          id: "scent",
          labelBn: "কোন ঘ্রাণ?",
          labelEn: "",
          type: "CHOICE",
          options: ["গোলাপ", "লেবু"],
          required: true,
        },
      ],
      isActive: true,
    };
    const kind = await ok(api.post("admin/homemade-kinds", admin, body));
    const shown = async () =>
      (await ok(api.get("browse/homemade/kinds"))).items as {
        id: string;
        questions: { labelEn: string }[];
      }[];
    expect((await shown()).at(-1)).toMatchObject({
      id: kind.id,
      questions: [{ labelEn: "কোন ঘ্রাণ?" }],
    });
    expect(await refusal(api.post("admin/homemade-kinds", admin, body))).toBe(
      "409 HOMEMADE_KIND_SLUG_TAKEN",
    );
    const all = (await ok(api.get("admin/homemade-kinds", admin))).items.map(
      (item: { id: string }) => item.id,
    );
    const ids = [kind.id, ...all.filter((id: string) => id !== kind.id)];
    await ok(
      api.put("admin/homemade-kinds/order", admin, { ids, reason: REASON }),
    );
    expect((await shown())[0]!.id).toBe(kind.id);
    await ok(
      api.put(`admin/homemade-kinds/${kind.id}`, admin, {
        ...body,
        isActive: false,
      }),
    );
    expect((await shown()).map((item) => item.id)).not.toContain(kind.id);

    await ok(
      api.post("reports", buyer, {
        targetType: "HOMEMADE_PRODUCT",
        targetId: productId,
        reasonCode: "SCAM",
        description: "The pictures are not theirs.",
      }),
    );
    const hide = (hidden: boolean) =>
      ok(
        api.post(
          `admin/content/HOMEMADE_PRODUCT/${productId}/${hidden ? "hide" : "restore"}`,
          admin,
          { reason: REASON },
        ),
      );
    await hide(true);
    expect(await refusal(api.get(`browse/homemade/${productId}`))).toBe(
      "404 NOT_FOUND",
    );
    const mine = (await ok(api.get("homemade/shop", seller))).products.find(
      (item: { id: string }) => item.id === productId,
    );
    expect(mine).toMatchObject({ isHidden: true, hiddenReason: REASON });
    const listed = await ok(
      api.get("admin/homemade-products?status=HIDDEN", admin),
    );
    expect(listed.items[0]).toMatchObject({
      id: productId,
      sellerName: "Rahima Begum",
    });
    await hide(false);
    expect(await refusal(api.get("admin/homemade-kinds", buyer))).toMatch(
      /^40[13]/,
    );
  });
});
