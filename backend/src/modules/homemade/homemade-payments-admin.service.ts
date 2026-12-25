import { Inject, Injectable } from "@nestjs/common";
import {
  HomemadeOrderStatus,
  HomemadePaymentKind,
  HomemadePaymentStatus,
  Prisma,
} from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  HomemadePaymentsQueryDto,
  HomemadeSentDto,
  HomemadeSettleDto,
} from "./dto/homemade-admin.dto";
import { homemadeErrors } from "./homemade.errors";
import { HomemadeOrdersService } from "./homemade-orders.service";
import { owedTo } from "./homemade-payments.service";

const PAGE = 30;
const S = HomemadePaymentStatus;
const STATES: Record<
  HomemadePaymentsQueryDto["state"],
  HomemadePaymentStatus[]
> = {
  CHECK: [S.SUBMITTED],
  SEND: [S.PAYOUT_DUE, S.REFUND_DUE],
  DONE: [S.VERIFIED, S.PAID_OUT, S.REFUNDED, S.REJECTED],
};

const person = {
  select: { id: true, profile: { select: { display_name: true } } },
} satisfies Prisma.UserDefaultArgs;

const include = {
  order: {
    include: {
      buyer: person,
      seller: {
        select: {
          ...person.select,
          homemade_shop: {
            select: {
              contact_number: true,
              bkash_number: true,
              bank_details: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.HomemadePaymentInclude;

type PaymentRow = Prisma.HomemadePaymentGetPayload<{ include: typeof include }>;

const nameOf = (user: { profile: { display_name: string | null } | null }) =>
  user.profile?.display_name ?? "";

/**
 * Staff match what buyers sent against KAAJ's bKash statement, and record what
 * they sent on. No money moves here: every step is written to the audit log.
 */
@Injectable()
export class HomemadePaymentsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: HomemadeOrdersService,
    private readonly notifications: NotificationsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(query: HomemadePaymentsQueryDto) {
    const limit = query.limit ?? PAGE;
    const isDone = query.state === "DONE";
    const [rows, check, send, problems] = await Promise.all([
      this.prisma.homemadePayment.findMany({
        where: { status: { in: STATES[query.state] } },
        include,
        // The one waiting longest first; what is done, newest first.
        orderBy: isDone
          ? [{ created_at: "desc" }, { id: "desc" }]
          : [{ created_at: "asc" }, { id: "asc" }],
        ...pageArgs({ limit, cursor: query.cursor }),
      }),
      this.prisma.homemadePayment.count({
        where: { status: { in: STATES.CHECK } },
      }),
      this.prisma.homemadePayment.count({
        where: { status: { in: STATES.SEND } },
      }),
      this.prisma.homemadeOrder.count({ where: OPEN_PROBLEM }),
    ]);
    const page = pageResult(rows, limit);
    // An id refused before, or used for another order, is worth a second look.
    const repeated = new Map(
      (
        await this.prisma.homemadePayment.groupBy({
          by: ["trx_id"],
          where: { trx_id: { in: page.items.map((row) => row.trx_id) } },
          _count: { _all: true },
        })
      ).map((item) => [item.trx_id, item._count._all]),
    );
    return {
      items: page.items.map((row) =>
        this.serialize(row, (repeated.get(row.trx_id) ?? 1) > 1),
      ),
      nextCursor: page.nextCursor,
      counts: { check, send, problems },
    };
  }

  /** The money is in KAAJ's account. */
  async verify(
    id: string,
    trxId: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const payment = await this.locked(transaction, id);
      const { order } = payment;
      const status =
        order.status === HomemadeOrderStatus.RECEIVED
          ? S.PAYOUT_DUE
          : order.status === HomemadeOrderStatus.CANCELLED ||
              order.status === HomemadeOrderStatus.DECLINED
            ? S.REFUND_DUE
            : S.VERIFIED;
      const changed = await transaction.homemadePayment.updateMany({
        // The buyer may have corrected the id while staff looked at the old one.
        where: { id, status: S.SUBMITTED, trx_id: trxId },
        data: {
          status,
          verified_at: this.clock.now(),
          verified_by_id: actor.userId,
        },
      });
      if (!changed.count) throw homemadeErrors.paymentMoved(payment.status);
      const confirmed =
        payment.kind === HomemadePaymentKind.ADVANCE &&
        (await this.orders.confirmPaid(transaction, order.id));
      await this.log(transaction, actor, context, "VERIFIED", payment, {
        status,
        trxId,
      });
      return { status, confirmed, orderId: order.id };
    });
    if (result.confirmed) await this.orders.tellPaid(result.orderId);
    return { id, status: result.status };
  }

  /** No such money came: the buyer can send another id. */
  async reject(
    id: string,
    trxId: string,
    reason: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const payment = await this.prisma.$transaction(async (transaction) => {
      const row = await this.locked(transaction, id);
      const changed = await transaction.homemadePayment.updateMany({
        where: { id, status: S.SUBMITTED, trx_id: trxId },
        data: {
          status: S.REJECTED,
          reject_reason: reason,
          active_key: null,
          active_trx_id: null,
          verified_at: this.clock.now(),
          verified_by_id: actor.userId,
        },
      });
      if (!changed.count) throw homemadeErrors.paymentMoved(row.status);
      await this.log(transaction, actor, context, "REJECTED", row, {
        trxId,
        reason,
      });
      return row;
    });
    await this.tell(
      payment,
      payment.order.buyer.id,
      "HOMEMADE_PAYMENT_REJECTED",
      {
        title: "পেমেন্ট মেলেনি",
        body: `${payment.order.product_title}: ${reason}। TrxID দেখে আবার দিন।`,
      },
    );
    return { id, status: S.REJECTED };
  }

  /** Staff sent the money from KAAJ's account; this records it. */
  async sent(
    id: string,
    input: HomemadeSentDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const status = input.to === "SELLER" ? S.PAID_OUT : S.REFUNDED;
    const payment = await this.prisma.$transaction(async (transaction) => {
      const row = await this.locked(transaction, id);
      const changed = await transaction.homemadePayment.updateMany({
        where: { id, status: owedTo(input.to) },
        data: {
          status,
          sent_trx_id: input.reference,
          sent_at: this.clock.now(),
          sent_by_id: actor.userId,
        },
      });
      if (!changed.count) throw homemadeErrors.paymentMoved(row.status);
      await this.log(transaction, actor, context, "SENT", row, {
        status,
        reference: input.reference,
      });
      return row;
    });
    const isSeller = input.to === "SELLER";
    await this.tell(
      payment,
      isSeller ? payment.order.seller.id : payment.order.buyer.id,
      "HOMEMADE_PAYMENT_SENT",
      {
        title: isSeller ? "টাকা পাঠানো হয়েছে" : "টাকা ফেরত দেওয়া হয়েছে",
        body: `${payment.order.product_title}: ৳${payment.amount_poisha / 100n} পাঠিয়েছি। রেফারেন্স ${input.reference}`,
      },
    );
    return { id, status };
  }

  /** Money still to be sent goes to the other side, with the reason. */
  async redirect(
    id: string,
    input: HomemadeSettleDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const status = owedTo(input.to);
    await this.prisma.$transaction(async (transaction) => {
      const row = await this.locked(transaction, id);
      const changed = await transaction.homemadePayment.updateMany({
        where: {
          id,
          status: owedTo(input.to === "SELLER" ? "BUYER" : "SELLER"),
        },
        data: { status },
      });
      if (!changed.count) throw homemadeErrors.paymentMoved(row.status);
      await this.log(transaction, actor, context, "REDIRECTED", row, {
        status,
        reason: input.reason,
      });
    });
    return { id, status };
  }

  /** Orders whose buyer reported a problem after the hand-over. */
  async problems() {
    const rows = await this.prisma.homemadeOrder.findMany({
      where: OPEN_PROBLEM,
      include: { buyer: person, seller: person },
      orderBy: { problem_at: "asc" },
      take: 100,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        number: row.number,
        title: row.product_title,
        totalPoisha: (row.offer_total_poisha ?? 0n).toString(),
        advancePoisha: (row.advance_poisha ?? 0n).toString(),
        note: row.problem_note,
        buyerId: row.buyer.id,
        buyerName: nameOf(row.buyer),
        sellerId: row.seller.id,
        sellerName: nameOf(row.seller),
        problemAt: row.problem_at!.toISOString(),
      })),
    };
  }

  async decide(
    orderId: string,
    input: HomemadeSettleDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const result = await this.orders.decide(orderId, input.to, input.reason);
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_HOMEMADE_ORDER_DECIDED",
        "HOMEMADE_ORDER",
        orderId,
        null,
        { to: input.to, reason: input.reason },
      ),
    });
    return result;
  }

  /** Takes the order first, as every change of an order does. */
  private async locked(transaction: Prisma.TransactionClient, id: string) {
    await transaction.$queryRaw`
      SELECT o.id FROM homemade_orders o
      JOIN homemade_payments p ON p.order_id = o.id
      WHERE p.id = ${id}::uuid FOR UPDATE OF o`;
    const row = await transaction.homemadePayment.findUnique({
      where: { id },
      include,
    });
    if (!row) throw homemadeErrors.notFound();
    return row;
  }

  private serialize(row: PaymentRow, isRepeated: boolean) {
    const { order } = row;
    const shop = order.seller.homemade_shop;
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      orderId: order.id,
      orderNumber: order.number,
      orderStatus: order.status,
      title: order.product_title,
      amountPoisha: row.amount_poisha.toString(),
      paidPoisha: (row.amount_poisha + row.fee_poisha).toString(),
      trxId: row.trx_id,
      isRepeated,
      senderNumber: row.sender_number,
      buyerId: order.buyer.id,
      buyerName: nameOf(order.buyer),
      sellerId: order.seller.id,
      sellerName: nameOf(order.seller),
      // Where it goes next, only while it is to be sent.
      sendTo:
        row.status === S.PAYOUT_DUE
          ? {
              side: "SELLER",
              bkashNumber: shop?.bkash_number ?? null,
              bankDetails: shop?.bank_details ?? null,
              contactNumber: shop?.contact_number ?? null,
            }
          : row.status === S.REFUND_DUE
            ? {
                side: "BUYER",
                bkashNumber: row.sender_number,
                bankDetails: null,
                contactNumber: null,
              }
            : null,
      rejectReason: row.reject_reason,
      sentReference: row.sent_trx_id,
      sentAt: row.sent_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
    };
  }

  private tell(
    payment: PaymentRow,
    userId: string,
    type: string,
    message: { title: string; body: string },
  ) {
    return this.notifications.create({
      userId,
      type,
      ...message,
      payload: {
        route: `/homemade/orders/${payment.order_id}`,
        orderId: payment.order_id,
      },
    });
  }

  private async log(
    transaction: Prisma.TransactionClient,
    actor: AdminActor,
    context: AdminRequestContext,
    action: string,
    before: PaymentRow,
    after: Prisma.InputJsonValue,
  ) {
    await transaction.auditLog.create({
      data: audit(
        actor,
        context,
        `ADMIN_HOMEMADE_PAYMENT_${action}`,
        "HOMEMADE_PAYMENT",
        before.id,
        {
          status: before.status,
          amountPoisha: before.amount_poisha.toString(),
        },
        after,
      ),
    });
  }
}

const OPEN_PROBLEM = {
  status: HomemadeOrderStatus.READY,
  problem_at: { not: null },
} satisfies Prisma.HomemadeOrderWhereInput;
