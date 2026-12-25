import { Inject, Injectable } from "@nestjs/common";
import { HomemadeOrderStatus, Prisma } from "@prisma/client";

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
  HomemadeReviewDto,
} from "./dto/homemade.dto";
import { HomemadeProductsService, ON_OFFER } from "./homemade-products.service";
import { homemadeErrors } from "./homemade.errors";
import {
  AGREED_ORDERS,
  asDate,
  asDay,
  checkAnswers,
  isComingDay,
  kindQuestions,
  OPEN_ORDERS,
  OrderAction,
  orderActions,
  OrderSide,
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
  seller: person,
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
 * made, ready and received. KAAJ takes no part in the money here: the buyer
 * pays the seller on receiving it.
 */
@Injectable()
export class HomemadeOrdersService {
  private readonly blocks: UserBlocksService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly products: HomemadeProductsService,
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
    // The offer is part of the condition: a change made meanwhile wins.
    await this.move(
      row,
      async () => ({
        status: HomemadeOrderStatus.CONFIRMED,
        confirmed_at: now,
      }),
      {
        offer_total_poisha: row.offer_total_poisha,
        offer_ready_by: row.offer_ready_by,
      },
    );
    await this.tell(row.seller_user_id, id, "HOMEMADE_ORDER_CONFIRMED", {
      title: "অর্ডার পাকা",
      body: `${row.product_title}, ${row.quantity} ${row.unit}। এবার বানানো শুরু করুন।`,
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
    await this.close(row, userId, HomemadeOrderStatus.CANCELLED, input.reason);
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
    await this.tell(row.seller_user_id, id, "HOMEMADE_ORDER_RECEIVED", {
      title: "ক্রেতা পণ্য পেয়েছেন",
      body: `${row.product_title}: ৳${taka(row.offer_total_poisha!.toString())} আপনার কাজের খাতায় যোগ হয়েছে।`,
    });
    return this.get(userId, id);
  }

  /** For a buyer who took it and says nothing for three days. */
  async handedOver(userId: string, id: string) {
    const row = await this.allowed(userId, id, "HANDED_OVER");
    await this.finish(row);
    await this.tell(row.buyer_user_id, id, "HOMEMADE_ORDER_HANDED_OVER", {
      title: "অর্ডার শেষ হয়েছে",
      body: `${row.product_title}: বিক্রেতা জানিয়েছেন, আপনি পেয়ে গেছেন। না পেলে রিপোর্ট করুন।`,
    });
    return this.get(userId, id);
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
      return {
        status: HomemadeOrderStatus.RECEIVED,
        received_at: now,
        closed_at: now,
      };
    });
  }

  private close(
    row: OrderRow,
    userId: string,
    status: HomemadeOrderStatus,
    reason: string | undefined,
  ) {
    return this.move(row, async () => ({
      status,
      closed_at: this.clock.now(),
      closed_by_user_id: userId,
      close_reason: reason || null,
    }));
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
    if (
      !orderActions(state(row), sideOf(row, userId), this.clock.now()).includes(
        action,
      )
    )
      throw homemadeErrors.notAllowedNow(row.status);
    // Getting out of an order stays possible; going on with it does not.
    if (action === "OFFER" || action === "AGREE")
      await this.blocks.assertNotBlocked(row.buyer_user_id, row.seller_user_id);
    return row;
  }

  private async serialize(row: OrderRow, side: OrderSide) {
    const other = side === "BUYER" ? row.seller : row.buyer;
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
      actions: orderActions(state(row), side, this.clock.now()),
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
        row.rating === null ? null : { rating: row.rating, text: row.review },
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

const state = (row: OrderRow) => ({
  status: row.status,
  readyAt: row.ready_at,
  reviewed: row.reviewed_at !== null,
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
