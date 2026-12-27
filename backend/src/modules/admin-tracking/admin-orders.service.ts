import { Injectable } from "@nestjs/common";
import { HomemadeOrderStatus, Prisma } from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { OrderQueryDto } from "./dto/admin-tracking.dto";
import {
  found,
  money,
  person,
  personOf,
  seesSubscriptionMoney as seesMoney,
} from "./tracking-shared";

const S = HomemadeOrderStatus;
/** The buyer reported a problem, and nobody has decided yet. */
const PROBLEM: Prisma.HomemadeOrderWhereInput = {
  problem_at: { not: null },
  status: S.READY,
};
const STATES: Record<
  Exclude<OrderQueryDto["state"], "all">,
  Prisma.HomemadeOrderWhereInput
> = {
  problem: PROBLEM,
  open: {
    status: { in: [S.REQUESTED, S.OFFERED, S.AGREED, S.CONFIRMED, S.READY] },
  },
  done: { status: S.RECEIVED },
  cancelled: { status: { in: [S.DECLINED, S.CANCELLED] } },
};
const MOST_PROBLEMS = 20;
const people = { buyer: person, seller: person } as const;
type Row = Prisma.HomemadeOrderGetPayload<{ include: typeof people }>;

/** Home-made orders of every state. Money is settled in Order payments. */
@Injectable()
export class AdminOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: OrderQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const named = (search: string) => ({
      profile: {
        display_name: { contains: search, mode: "insensitive" as const },
      },
    });
    const number = Number(query.search?.replace(/^#/u, ""));
    const matches: Prisma.HomemadeOrderWhereInput[] = query.search
      ? [
          {
            OR: [
              {
                product_title: { contains: query.search, mode: "insensitive" },
              },
              { buyer: named(query.search) },
              { seller: named(query.search) },
              ...(Number.isInteger(number) && number > 0 && number < 2 ** 31
                ? [{ number }]
                : []),
            ],
          },
        ]
      : [];
    const isAll = query.state === "all";
    const where: Prisma.HomemadeOrderWhereInput = {
      AND: [...matches, ...(isAll ? [] : [STATES[query.state as "open"]])],
    };
    // Among all orders the problems stand first, on the first page.
    const [first, rows, total, problems] = await Promise.all([
      isAll && !query.cursor
        ? this.prisma.homemadeOrder.findMany({
            where: { AND: [...matches, PROBLEM] },
            include: people,
            orderBy: { problem_at: "asc" },
            take: MOST_PROBLEMS,
          })
        : [],
      this.prisma.homemadeOrder.findMany({
        where,
        include: people,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        ...pageArgs(query),
      }),
      this.prisma.homemadeOrder.count({ where }),
      this.prisma.homemadeOrder.count({ where: PROBLEM }),
    ]);
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_HOMEMADE_ORDERS_VIEWED",
        "HOMEMADE_ORDER",
        null,
        null,
        { search: query.search ?? null, state: query.state },
      ),
    });
    const page = pageResult(rows, query.limit);
    const shown = new Set(first.map((row) => row.id));
    return {
      total,
      problems,
      nextCursor: page.nextCursor,
      items: [...first, ...page.items.filter((row) => !shown.has(row.id))].map(
        summary,
      ),
    };
  }

  async page(id: string, actor: AdminActor, context: AdminRequestContext) {
    const row = found(
      await this.prisma.homemadeOrder.findUnique({
        where: { id },
        include: { ...people, payments: { orderBy: { created_at: "asc" } } },
      }),
    );
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_HOMEMADE_ORDER_VIEWED",
        "HOMEMADE_ORDER",
        id,
        null,
        null,
      ),
    });
    return {
      ...summary(row),
      unit: row.unit,
      wishes: row.wishes,
      fulfilment: row.fulfilment,
      offerNote: row.offer_note,
      problemNote: row.problem_note,
      closeReason: row.close_reason,
      closedBy:
        row.closed_by_user_id === row.buyer_user_id
          ? "BUYER"
          : row.closed_by_user_id === row.seller_user_id
            ? "SELLER"
            : null,
      review: row.review,
      isReviewHidden: row.review_hidden_at !== null,
      steps: (
        [
          ["REQUESTED", row.created_at],
          ["OFFERED", row.offered_at],
          ["CONFIRMED", row.confirmed_at],
          ["STARTED", row.started_at],
          ["READY", row.ready_at],
          ["HANDED_OVER", row.handed_over_at],
          ["PROBLEM", row.problem_at],
          ["RECEIVED", row.received_at],
          [row.status === S.DECLINED ? "DECLINED" : "CANCELLED", closed(row)],
        ] as Array<[string, Date | null]>
      )
        .filter(([, at]) => at)
        .sort(([, a], [, b]) => a!.getTime() - b!.getTime())
        .map(([key, at]) => ({ key, at })),
      /** Null when this role does not handle money. */
      payments: seesMoney(actor)
        ? row.payments.map((item) => ({
            id: item.id,
            kind: item.kind,
            status: item.status,
            amountPoisha: money(item.amount_poisha),
            createdAt: item.created_at,
          }))
        : null,
    };
  }
}

const closed = (row: Row) =>
  row.status === S.DECLINED || row.status === S.CANCELLED
    ? row.closed_at
    : null;

const summary = (row: Row) => ({
  id: row.id,
  number: row.number,
  title: row.product_title,
  quantity: row.quantity,
  buyer: personOf(row.buyer),
  seller: personOf(row.seller),
  status: row.status,
  hasProblem: row.status === S.READY && row.problem_at !== null,
  totalPoisha: money(row.offer_total_poisha),
  advancePoisha: money(row.advance_poisha),
  neededBy: row.needed_by.toISOString().slice(0, 10),
  rating: row.rating,
  createdAt: row.created_at,
});
