import { Inject, Injectable } from "@nestjs/common";
import {
  HomemadeOrderStatus,
  HomemadePaymentKind,
  HomemadePaymentStatus,
  Prisma,
} from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDay, dhakaDayStart } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { maskContactDetails } from "../chat/chat-safety";
import { NotificationsService } from "../notifications/notifications.service";
import { UserBlocksService } from "../safety/user-blocks.service";
import { VERIFIED_LEVELS } from "../safety/women-only";
import { visibleDisplayName } from "../users/public-profile.projection";
import {
  CreateHomemadeOrderDto,
  HomemadeAgreeDto,
  HomemadeCloseDto,
  HomemadeOfferDto,
  HomemadeOrdersQueryDto,
  HomemadeProblemDto,
  HomemadeReviewDto,
  SubmitHomemadePaymentDto,
} from "./dto/homemade.dto";
import { HomemadeProductsService, ON_OFFER } from "./homemade-products.service";
import { homemadeErrors } from "./homemade.errors";
import {
  HomemadePaymentsService,
  serializePayment,
} from "./homemade-payments.service";
import {
  advanceAfterCancel,
  AGREED_ORDERS,
  asDate,
  asDay,
  checkAnswers,
  DAY_MS,
  isComingDay,
  kindQuestions,
  OPEN_ORDERS,
  OrderAction,
  orderActions,
  OrderSide,
  SILENT_BUYER_DAYS,
} from "./homemade.rules";

const PAGE = 20;
const DAILY_LIMIT = 10;
const FURTHEST_DAY = 180;

const person = {
  select: {
    id: true,
    profile: {
      select: { display_name: true, show_full_name: true, trust_level: true },
    },
  },
} as const;
const photoSelect = {
  orderBy: { sort_order: "asc" },
  select: {
    document_id: true,
    document: { select: { storage_key: true, deleted_at: true } },
  },
} as const;
const orderInclude = {
  buyer: person,
  seller: {
    select: {
      ...person.select,
      homemade_shop: {
        select: {
          advance_percent: true,
          contact_number: true,
          bkash_number: true,
        },
      },
    },
  },
  payments: { orderBy: { created_at: "asc" } },
  photos: photoSelect,
  product: {
    select: {
      deleted_at: true,
      kind: { select: { icon: true } },
      location: { select: { id: true, name_bn: true, name_en: true } },
      photos: { ...photoSelect, take: 1 },
    },
  },
} satisfies Prisma.HomemadeOrderInclude;

type OrderRow = Prisma.HomemadeOrderGetPayload<{
  include: typeof orderInclude;
}>;
type OrderChange = Prisma.HomemadeOrderUncheckedUpdateManyInput;

/**
 * Orders for home-made products. The buyer asks, the seller answers with a
 * price and a day (which opens their chat), the buyer agrees; then it is
 * made, ready and received. Unless the seller asks an advance (and an
 * administrator has turned that on), the buyer pays the seller directly.
 */
@Injectable()
export class HomemadeOrdersService {
  private readonly blocks: UserBlocksService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly products: HomemadeProductsService,
    private readonly payments: HomemadePaymentsService,
    private readonly notifications: NotificationsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.blocks = new UserBlocksService(prisma);
  }

  async create(
    buyerId: string,
    productId: string,
    input: CreateHomemadeOrderDto,
  ) {
    const now = this.clock.now();
    const product = await this.prisma.homemadeProduct.findFirst({
      where: { id: productId, ...ON_OFFER },
      include: {
        kind: { select: { questions: true } },
        seller: {
          select: {
            id: true,
            homemade_shop: true,
            profile: {
              select: {
                display_name: true,
                show_full_name: true,
                trust_level: true,
                gender: true,
              },
            },
          },
        },
      },
    });
    if (!product) throw homemadeErrors.notFound();
    await this.blocks.assertNotBlocked(buyerId, product.seller_user_id);
    switch (await this.products.ordering(buyerId, product)) {
      case "OWN":
        throw homemadeErrors.ownProduct();
      case "PAUSED":
        throw homemadeErrors.shopPaused();
      case "WOMEN_ONLY":
        throw homemadeErrors.womenOnly();
      case "IDENTITY_REQUIRED":
        throw homemadeErrors.identityNeeded();
    }
    if (!isComingDay(input.neededBy, now, FURTHEST_DAY))
      throw homemadeErrors.invalid(
        "neededBy",
        "Choose a day from today on, within six months.",
      );
    if (
      input.fulfilment === "DELIVERY"
        ? !product.can_deliver
        : !product.can_pickup
    )
      throw homemadeErrors.invalid(
        "fulfilment",
        "The seller does not offer this.",
      );
    const given = Object.fromEntries(
      Object.entries(input.answers ?? {}).map(([id, value]) => [
        id,
        typeof value === "string" ? value.slice(0, 200) : "",
      ]),
    );
    const checked = checkAnswers(kindQuestions(product.kind.questions), given);
    if ("invalid" in checked)
      throw homemadeErrors.answerNeeded(checked.invalid);
    const photoIds = input.photoIds ?? [];
    await this.products.assertPhotos(buyerId, photoIds, null);
    if (
      (await this.prisma.homemadeOrder.count({
        where: {
          buyer_user_id: buyerId,
          created_at: { gte: dhakaDayStart(now) },
        },
      })) >= DAILY_LIMIT
    )
      throw homemadeErrors.tooManyOrders();
    const order = await this.prisma.homemadeOrder.create({
      data: {
        product_id: product.id,
        buyer_user_id: buyerId,
        seller_user_id: product.seller_user_id,
        product_title: product.title,
        unit: product.unit,
        unit_price_poisha: product.price_poisha,
        quantity: input.quantity,
        needed_by: asDate(input.neededBy),
        wishes: input.wishes || null,
        answers: checked.answers as unknown as Prisma.InputJsonValue,
        fulfilment: input.fulfilment,
        photos: {
          create: photoIds.map((document_id, sort_order) => ({
            document_id,
            sort_order,
          })),
        },
      },
      select: { id: true },
    });
    await this.tell(product.seller_user_id, order.id, "HOMEMADE_ORDER_NEW", {
      title: "নতুন অর্ডার এসেছে",
      body: `${product.title}, ${input.quantity} ${product.unit}। দাম আর দিন জানিয়ে দিন।`,
    });
    return this.get(buyerId, order.id);
  }

  async list(userId: string, query: HomemadeOrdersQueryDto) {
    const limit = query.limit ?? PAGE;
    const side: OrderSide = query.side === "selling" ? "SELLER" : "BUYER";
    const rows = await this.prisma.homemadeOrder.findMany({
      where: {
        ...(side === "SELLER"
          ? { seller_user_id: userId }
          : { buyer_user_id: userId }),
        ...(query.open ? { status: { in: OPEN_ORDERS } } : {}),
      },
      include: orderInclude,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      ...pageArgs({ limit, cursor: query.cursor }),
    });
    const page = pageResult(rows, limit);
    return {
      items: await Promise.all(
        page.items.map((row) => this.serialize(row, side)),
      ),
      nextCursor: page.nextCursor,
    };
  }

  async get(userId: string, id: string) {
    const row = await this.participant(userId, id);
    return this.serialize(row, sideOf(row, userId));
  }

  /** The seller's price and day. The first one opens the chat. */
  async offer(userId: string, id: string, input: HomemadeOfferDto) {
    const row = await this.allowed(userId, id, "OFFER");
    const now = this.clock.now();
    if (!isComingDay(input.readyBy, now, FURTHEST_DAY))
      throw homemadeErrors.invalid(
        "readyBy",
        "Choose a day from today on, within six months.",
      );
    await this.move(row, (transaction) =>
      this.withChat(transaction, row, {
        status: HomemadeOrderStatus.OFFERED,
        offer_total_poisha: BigInt(input.totalPoisha),
        offer_ready_by: asDate(input.readyBy),
        offer_note: input.note || null,
        offered_at: now,
      }),
    );
    await this.tell(row.buyer_user_id, id, "HOMEMADE_ORDER_OFFERED", {
      title: "বিক্রেতা রাজি, দাম দেখুন",
      body: `${row.product_title}: মোট ৳${taka(input.totalPoisha)}। ঠিক থাকলে রাজি চাপুন।`,
    });
    return this.get(userId, id);
  }

  async agree(userId: string, id: string, input: HomemadeAgreeDto) {
    const row = await this.allowed(userId, id, "AGREE");
    if (
      row.offer_total_poisha?.toString() !== input.totalPoisha ||
      asDay(row.offer_ready_by) !== input.readyBy
    )
      throw homemadeErrors.offerChanged();
    const now = this.clock.now();
    const due = await this.payments.advanceFor(
      row.offer_total_poisha,
      row.seller.homemade_shop?.advance_percent ?? 0,
    );
    // The offer is part of the condition: a change made meanwhile wins.
    await this.move(
      row,
      async () =>
        due
          ? {
              status: HomemadeOrderStatus.AGREED,
              advance_poisha: due.advance,
              send_fee_poisha: due.fee,
            }
          : { status: HomemadeOrderStatus.CONFIRMED, confirmed_at: now },
      {
        offer_total_poisha: row.offer_total_poisha,
        offer_ready_by: row.offer_ready_by,
      },
    );
    if (due)
      await this.tell(row.seller_user_id, id, "HOMEMADE_ORDER_AGREED", {
        title: "ক্রেতা রাজি, অগ্রিম আসছে",
        body: `${row.product_title}: অগ্রিম KAAJ-এ জমা হলে জানাব। তার আগে বানানো শুরু করবেন না।`,
      });
    else await this.tellConfirmed(row);
    return this.get(userId, id);
  }

  /** The buyer's transaction id for the advance or the rest. */
  async pay(
    userId: string,
    id: string,
    kind: HomemadePaymentKind,
    input: SubmitHomemadePaymentDto,
  ) {
    const row = await this.allowed(
      userId,
      id,
      kind === HomemadePaymentKind.ADVANCE ? "PAY_ADVANCE" : "PAY_REST",
    );
    await this.payments.submit(row, kind, input);
    return this.get(userId, id);
  }

  async start(userId: string, id: string) {
    const row = await this.allowed(userId, id, "START");
    const now = this.clock.now();
    await this.move(row, async () => ({ started_at: now }), {
      started_at: null,
    });
    await this.tell(row.buyer_user_id, id, "HOMEMADE_ORDER_STARTED", {
      title: "বানানো শুরু হয়েছে",
      body: `${row.product_title}। এখন বাতিল করলে অগ্রিম বিক্রেতা পাবেন।`,
    });
    return this.get(userId, id);
  }

  async decline(userId: string, id: string, input: HomemadeCloseDto) {
    const row = await this.allowed(userId, id, "DECLINE");
    await this.close(row, userId, HomemadeOrderStatus.DECLINED, input.reason);
    await this.tell(row.buyer_user_id, id, "HOMEMADE_ORDER_DECLINED", {
      title: "এবার হচ্ছে না",
      body: `${row.product_title}: বিক্রেতা এই অর্ডারটা নিতে পারছেন না। একই রকম অন্য পণ্য দেখুন।`,
    });
    return this.get(userId, id);
  }

  async cancel(userId: string, id: string, input: HomemadeCloseDto) {
    const row = await this.allowed(userId, id, "CANCEL");
    const advance = this.advanceIfCancelled(row, sideOf(row, userId));
    await this.close(
      row,
      userId,
      HomemadeOrderStatus.CANCELLED,
      input.reason,
      advance,
    );
    await this.tell(otherOf(row, userId), id, "HOMEMADE_ORDER_CANCELLED", {
      title: "অর্ডার বাতিল হয়েছে",
      body: `${row.product_title}, ${row.quantity} ${row.unit}। কারণ দেখতে খুলুন।`,
    });
    return this.get(userId, id);
  }

  async ready(userId: string, id: string) {
    const row = await this.allowed(userId, id, "READY");
    const now = this.clock.now();
    await this.move(row, async () => ({
      status: HomemadeOrderStatus.READY,
      ready_at: now,
    }));
    await this.tell(row.buyer_user_id, id, "HOMEMADE_ORDER_READY", {
      title: "আপনার জিনিস তৈরি",
      body: `${row.product_title}। হাতে পেয়ে মিলিয়ে নিন, তারপর টাকা দিন।`,
    });
    return this.get(userId, id);
  }

  async received(userId: string, id: string) {
    const row = await this.allowed(userId, id, "RECEIVED");
    await this.finish(row);
    await this.tellReceived(row);
    return this.get(userId, id);
  }

  /**
   * The seller says the buyer has it. The buyer is asked; three days without
   * an answer close the order (see closeSilent).
   */
  async handOver(userId: string, id: string) {
    const row = await this.allowed(userId, id, "HAND_OVER");
    const now = this.clock.now();
    await this.move(row, async () => ({ handed_over_at: now }), {
      handed_over_at: null,
    });
    await this.tellHandedOver(row, "পণ্য হাতে পেয়েছেন?");
    return this.get(userId, id);
  }

  /** The buyer objects: nothing closes by itself until it is settled. */
  async problem(userId: string, id: string, input: HomemadeProblemDto) {
    const row = await this.allowed(userId, id, "PROBLEM");
    const now = this.clock.now();
    await this.move(
      row,
      async () => ({ problem_at: now, problem_note: input.note }),
      { problem_at: null },
    );
    await this.tell(row.seller_user_id, id, "HOMEMADE_ORDER_PROBLEM", {
      title: "ক্রেতা সমস্যার কথা জানিয়েছেন",
      body: `${row.product_title}: চ্যাটে কথা বলে মিটিয়ে নিন। না মিটলে KAAJ টিম দেখবে।`,
    });
    return this.get(userId, id);
  }

  /**
   * Handed-over orders whose buyer says nothing: a reminder after one and
   * after two days, and after three the order is closed as received.
   */
  async closeSilent(): Promise<{ closed: number; reminded: number }> {
    const now = this.clock.now();
    const waiting = await this.prisma.homemadeOrder.findMany({
      where: {
        status: HomemadeOrderStatus.READY,
        problem_at: null,
        handed_over_at: { lte: new Date(now.getTime() - DAY_MS) },
      },
      include: orderInclude,
      orderBy: { handed_over_at: "asc" },
      take: 200,
    });
    let closed = 0;
    let reminded = 0;
    for (const row of waiting) {
      const days = Math.floor(
        (now.getTime() - row.handed_over_at!.getTime()) / DAY_MS,
      );
      if (days >= SILENT_BUYER_DAYS) {
        const reported = await this.prisma.report.count({
          where: {
            target_type: "HOMEMADE_ORDER",
            target_id: row.id,
            reporter_user_id: row.buyer_user_id,
            status: { in: ["OPEN", "UNDER_REVIEW"] },
          },
        });
        if (reported) continue;
        try {
          await this.finish(row);
        } catch {
          // The buyer answered at this very moment.
          continue;
        }
        closed += 1;
        await this.tell(row.buyer_user_id, row.id, "HOMEMADE_ORDER_CLOSED", {
          title: "অর্ডার শেষ হয়েছে",
          body: `${row.product_title}: ৩ দিন কিছু না জানানোয় অর্ডারটা শেষ ধরা হয়েছে।`,
        });
        await this.tellReceived(row);
        continue;
      }
      if (days <= row.reminders) continue;
      const marked = await this.prisma.homemadeOrder.updateMany({
        where: { id: row.id, reminders: row.reminders },
        data: { reminders: days },
      });
      if (!marked.count) continue;
      reminded += 1;
      await this.tellHandedOver(row, "এখনো জানাননি, পণ্য পেয়েছেন?");
    }
    return { closed, reminded };
  }

  /** Staff decide an order the two could not settle. */
  async decide(id: string, to: "BUYER" | "SELLER", reason: string) {
    const row = await this.prisma.homemadeOrder.findFirst({
      where: { id, status: { in: ["CONFIRMED", "READY"] } },
      include: orderInclude,
    });
    if (!row) throw homemadeErrors.notFound();
    if (to === "SELLER") await this.finish(row);
    else
      await this.close(
        row,
        null,
        HomemadeOrderStatus.CANCELLED,
        reason,
        "BUYER",
      );
    for (const userId of [row.buyer_user_id, row.seller_user_id])
      await this.tell(userId, id, "HOMEMADE_ORDER_DECIDED", {
        title: "KAAJ টিম অর্ডারটা মিটিয়ে দিয়েছে",
        body: `${row.product_title}: ${to === "SELLER" ? "অর্ডার শেষ ধরা হয়েছে।" : "অর্ডার বাতিল করা হয়েছে।"} বিস্তারিত দেখতে খুলুন।`,
      });
    return { id, to };
  }

  /** The advance has arrived: called with the payment, in one transaction. */
  async confirmPaid(transaction: Prisma.TransactionClient, id: string) {
    const changed = await transaction.homemadeOrder.updateMany({
      where: { id, status: HomemadeOrderStatus.AGREED },
      data: {
        status: HomemadeOrderStatus.CONFIRMED,
        confirmed_at: this.clock.now(),
      },
    });
    return changed.count === 1;
  }

  async tellPaid(id: string) {
    const row = await this.prisma.homemadeOrder.findUniqueOrThrow({
      where: { id },
      include: orderInclude,
    });
    await this.tellConfirmed(row);
    await this.tell(row.buyer_user_id, id, "HOMEMADE_PAYMENT_VERIFIED", {
      title: "অর্ডার কনফার্ম",
      body: `${row.product_title}: অগ্রিম KAAJ পেয়েছে। এবার বানানো শুরু হবে।`,
    });
  }

  async review(userId: string, id: string, input: HomemadeReviewDto) {
    const row = await this.allowed(userId, id, "REVIEW");
    const now = this.clock.now();
    const saved = await this.prisma.homemadeOrder.updateMany({
      where: { id, reviewed_at: null },
      data: {
        rating: input.rating,
        review: input.review || null,
        reviewed_at: now,
      },
    });
    if (!saved.count) throw homemadeErrors.notAllowedNow(row.status);
    await this.tell(row.seller_user_id, id, "HOMEMADE_ORDER_REVIEWED", {
      title: "নতুন রিভিউ",
      body: `${row.product_title}: ক্রেতা ${input.rating} তারকা দিয়েছেন।`,
    });
    return this.get(userId, id);
  }

  /** Received: the money goes into the seller's own diary, once. */
  private async finish(row: OrderRow) {
    const now = this.clock.now();
    await this.move(row, async (transaction) => {
      await transaction.workDiaryEntry.createMany({
        data: [
          {
            id: row.id,
            user_id: row.seller_user_id,
            work_date: asDate(dhakaDay(now)),
            title: `${row.product_title}, ${row.quantity} ${row.unit}`.slice(
              0,
              120,
            ),
            amount_poisha: row.offer_total_poisha!,
            received_poisha: row.offer_total_poisha!,
          },
        ],
        skipDuplicates: true,
      });
      await this.payments.settle(transaction, row.id, {
        advance: "SELLER",
        rest: "SELLER",
      });
      return {
        status: HomemadeOrderStatus.RECEIVED,
        received_at: now,
        closed_at: now,
      };
    });
  }

  private close(
    row: OrderRow,
    userId: string | null,
    status: HomemadeOrderStatus,
    reason: string | undefined,
    advance: "BUYER" | "SELLER" = "BUYER",
  ) {
    return this.move(row, async (transaction) => {
      await this.payments.settle(transaction, row.id, {
        advance,
        rest: "BUYER",
      });
      return {
        status,
        closed_at: this.clock.now(),
        closed_by_user_id: userId,
        close_reason: reason || null,
      };
    });
  }

  private advanceIfCancelled(row: OrderRow, by: OrderSide) {
    return advanceAfterCancel({
      by,
      started: row.started_at !== null,
      isReady: row.status === HomemadeOrderStatus.READY,
      readyBy: asDay(row.offer_ready_by),
      today: dhakaDay(this.clock.now()),
    });
  }

  private tellConfirmed(row: OrderRow) {
    return this.tell(row.seller_user_id, row.id, "HOMEMADE_ORDER_CONFIRMED", {
      title: "অর্ডার কনফার্ম",
      body: `${row.product_title}, ${row.quantity} ${row.unit}। এবার বানানো শুরু করুন।`,
    });
  }

  private tellReceived(row: OrderRow) {
    return this.tell(row.seller_user_id, row.id, "HOMEMADE_ORDER_RECEIVED", {
      title: "ক্রেতা পণ্য পেয়েছেন",
      body: `${row.product_title}: ৳${taka(row.offer_total_poisha!.toString())} আপনার কাজের খাতায় যোগ হয়েছে।`,
    });
  }

  private tellHandedOver(row: OrderRow, title: string) {
    return this.tell(row.buyer_user_id, row.id, "HOMEMADE_ORDER_HANDED_OVER", {
      title,
      body: `${row.product_title}: বিক্রেতা জানিয়েছেন দিয়ে দিয়েছেন। পেলে "পেয়েছি" চাপুন, না পেলে সমস্যা জানান।`,
    });
  }

  /** Changes the order only if nobody moved it since it was read. */
  private async move(
    row: OrderRow,
    change: (transaction: Prisma.TransactionClient) => Promise<OrderChange>,
    unchanged: Prisma.HomemadeOrderWhereInput = {},
  ) {
    await this.prisma.$transaction(async (transaction) => {
      // Taking the row first makes two taps wait for each other.
      const taken = await transaction.homemadeOrder.updateMany({
        where: { id: row.id, status: row.status, ...unchanged },
        data: { updated_at: this.clock.now() },
      });
      if (!taken.count) throw homemadeErrors.notAllowedNow(row.status);
      await transaction.homemadeOrder.updateMany({
        where: { id: row.id },
        data: await change(transaction),
      });
    });
  }

  private async withChat(
    transaction: Prisma.TransactionClient,
    row: OrderRow,
    change: OrderChange,
  ): Promise<OrderChange> {
    if (row.conversation_id) return change;
    const conversation = await transaction.conversation.create({
      data: {
        scope_key: `homemade:${row.id}`,
        participants: {
          create: [
            { user_id: row.buyer_user_id },
            { user_id: row.seller_user_id },
          ],
        },
      },
      select: { id: true },
    });
    return { ...change, conversation_id: conversation.id };
  }

  private async participant(userId: string, id: string) {
    const row = await this.prisma.homemadeOrder.findFirst({
      where: {
        id,
        OR: [{ buyer_user_id: userId }, { seller_user_id: userId }],
      },
      include: orderInclude,
    });
    if (!row) throw homemadeErrors.notFound();
    return row;
  }

  private async allowed(userId: string, id: string, action: OrderAction) {
    const row = await this.participant(userId, id);
    const paying = (await this.payments.active()) !== null;
    if (!orderActions(state(row, paying), sideOf(row, userId)).includes(action))
      throw homemadeErrors.notAllowedNow(row.status);
    // Getting out of an order stays possible; going on with it does not.
    if (action === "OFFER" || action === "AGREE")
      await this.blocks.assertNotBlocked(row.buyer_user_id, row.seller_user_id);
    return row;
  }

  private async serialize(row: OrderRow, side: OrderSide) {
    const isBuyer = side === "BUYER";
    const other = isBuyer ? row.seller : row.buyer;
    const config = await this.payments.active();
    const actions = orderActions(state(row, config !== null), side);
    const isPaying =
      actions.includes("PAY_ADVANCE") || actions.includes("PAY_REST");
    const shop = row.seller.homemade_shop;
    // The buyer hears of the advance before saying yes to the price.
    const asked =
      row.status === HomemadeOrderStatus.OFFERED
        ? await this.payments.advanceFor(
            row.offer_total_poisha ?? 0n,
            shop?.advance_percent ?? 0,
          )
        : null;
    const advance = asked?.advance ?? row.advance_poisha ?? 0n;
    const agreed = AGREED_ORDERS.includes(row.status);
    // Until the seller answers, a number typed into the wishes stays hidden.
    const text = (value: string | null) =>
      value && side === "SELLER" && !row.conversation_id
        ? maskContactDetails(value)
        : value;
    const answers = Array.isArray(row.answers)
      ? (row.answers as Array<Record<string, string>>)
      : [];
    return {
      id: row.id,
      number: row.number,
      side,
      status: row.status,
      actions,
      product: {
        id: row.product_id,
        title: row.product_title,
        icon: row.product.kind.icon,
        area: {
          id: row.product.location.id,
          nameBn: row.product.location.name_bn,
          nameEn: row.product.location.name_en,
        },
        photoUrl:
          (await this.products.photoUrls(row.product.photos))[0]?.url ?? null,
      },
      person: {
        id: other.id,
        name: visibleDisplayName(other.profile?.display_name ?? "", {
          showFullName: other.profile?.show_full_name ?? false,
          hired: agreed,
        }),
        isVerified:
          !!other.profile &&
          VERIFIED_LEVELS.includes(other.profile.trust_level),
      },
      quantity: row.quantity,
      unit: row.unit,
      unitPricePoisha: row.unit_price_poisha.toString(),
      neededBy: asDay(row.needed_by),
      wishes: text(row.wishes),
      answers: answers.map((answer) => ({
        labelBn: answer.labelBn ?? "",
        labelEn: answer.labelEn ?? "",
        value: text(answer.value ?? "") ?? "",
      })),
      photos: await this.products.photoUrls(row.photos),
      fulfilment: row.fulfilment,
      offer: row.offer_total_poisha
        ? {
            totalPoisha: row.offer_total_poisha.toString(),
            readyBy: asDay(row.offer_ready_by),
            note: row.offer_note,
          }
        : null,
      advance: advance
        ? {
            amountPoisha: advance.toString(),
            feePoisha: (asked?.fee ?? row.send_fee_poisha ?? 0n).toString(),
          }
        : null,
      restPoisha: ((row.offer_total_poisha ?? 0n) - advance).toString(),
      // Said before the button is pressed: who gets the advance then.
      ifCancelled:
        actions.includes("CANCEL") &&
        row.payments.some((item) => item.active_key !== null)
          ? this.advanceIfCancelled(row, side)
          : null,
      payments: row.payments.map((item) => serializePayment(item, isBuyer)),
      // KAAJ's own number, and said to be KAAJ's.
      payTo:
        isBuyer && isPaying && config
          ? { bkashNumber: config.bkashNumber, reference: `KJ${row.number}` }
          : null,
      sellerPay:
        isBuyer && row.status === HomemadeOrderStatus.READY && shop
          ? {
              contactNumber: shop.contact_number,
              bkashNumber: shop.bkash_number,
            }
          : null,
      startedAt: row.started_at?.toISOString() ?? null,
      handedOverAt: row.handed_over_at?.toISOString() ?? null,
      closesAt:
        row.handed_over_at && !row.problem_at && row.status === "READY"
          ? new Date(
              row.handed_over_at.getTime() + SILENT_BUYER_DAYS * DAY_MS,
            ).toISOString()
          : null,
      problem: row.problem_at ? { note: row.problem_note } : null,
      conversationId: row.conversation_id,
      closed:
        row.status === "CANCELLED" || row.status === "DECLINED"
          ? {
              by:
                row.closed_by_user_id === null
                  ? "KAAJ"
                  : row.closed_by_user_id === other.id
                    ? "THEM"
                    : "ME",
              reason: row.close_reason,
            }
          : null,
      review:
        row.rating === null || (row.review_hidden_at && side === "SELLER")
          ? null
          : { rating: row.rating, text: row.review },
      createdAt: row.created_at.toISOString(),
      confirmedAt: row.confirmed_at?.toISOString() ?? null,
      readyAt: row.ready_at?.toISOString() ?? null,
      receivedAt: row.received_at?.toISOString() ?? null,
    };
  }

  private async tell(
    userId: string,
    orderId: string,
    type: string,
    message: { title: string; body: string },
  ) {
    await this.notifications.create({
      userId,
      type,
      ...message,
      payload: { route: `/homemade/orders/${orderId}`, orderId },
    });
  }
}

const state = (row: OrderRow, isPaying: boolean) => ({
  canPay: isPaying,
  status: row.status,
  reviewed: row.reviewed_at !== null,
  hasAdvance: row.advance_poisha !== null,
  started: row.started_at !== null,
  handedOver: row.handed_over_at !== null,
  hasProblem: row.problem_at !== null,
  // Only the rest of an order that began with an advance goes through KAAJ,
  // and only until staff have seen it.
  canPayRest:
    isPaying &&
    row.advance_poisha !== null &&
    !row.payments.some(
      (item) =>
        item.kind === HomemadePaymentKind.REST &&
        item.status !== HomemadePaymentStatus.SUBMITTED &&
        item.status !== HomemadePaymentStatus.REJECTED,
    ),
});
const sideOf = (row: OrderRow, userId: string): OrderSide =>
  row.seller_user_id === userId ? "SELLER" : "BUYER";
const otherOf = (row: OrderRow, userId: string) =>
  row.seller_user_id === userId ? row.buyer_user_id : row.seller_user_id;

/** `380000` poisha as `৩,৮০০`. */
function taka(poisha: string): string {
  return (Number(poisha) / 100).toLocaleString("bn-BD", {
    maximumFractionDigits: 2,
  });
}
