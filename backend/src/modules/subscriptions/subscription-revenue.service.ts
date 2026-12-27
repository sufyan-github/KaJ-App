import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDay, dhakaDayStart } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { SubscriptionStatementDto } from "./dto/subscriptions.dto";

const CHART_DAYS = 30;

/**
 * What subscriptions bring in. Two sums, never mixed: KAAJ's own count (days
 * the operator said a subscription was running × that day's price) and what
 * staff copied from the operator's report, which is the real money.
 */
@Injectable()
export class SubscriptionRevenueService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async summary() {
    const now = this.clock.now();
    const today = new Date(dhakaDay(now));
    const monthStart = new Date(`${dhakaDay(now).slice(0, 7)}-01`);
    const chartFrom = new Date(today.getTime() - (CHART_DAYS - 1) * 86_400_000);
    const weekAgo = dhakaDayStart(now, 6);
    const weekStart = new Date(dhakaDay(weekAgo));
    const days = this.prisma.subscriptionChargeDay;
    const [
      total,
      month,
      todaySum,
      payers,
      chart,
      states,
      stopped,
      started,
      statements,
      real,
      target,
    ] = await Promise.all([
      days.aggregate({
        _count: true,
        _min: { day: true },
        _sum: { amount_poisha: true },
      }),
      days.aggregate({
        _sum: { amount_poisha: true },
        where: { day: { gte: monthStart } },
      }),
      days.aggregate({
        _count: true,
        _sum: { amount_poisha: true },
        where: { day: today },
      }),
      this.prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(DISTINCT "user_id")::int AS "count" FROM "subscription_charge_days"`,
      days.groupBy({
        _count: true,
        _sum: { amount_poisha: true },
        by: ["day"],
        orderBy: { day: "asc" },
        where: { day: { gte: chartFrom } },
      }),
      this.prisma.userOperatorIdentity.groupBy({
        _count: true,
        by: ["provider_status"],
        where: { provider_status: { in: ["REGISTERED", "CHARGE_PENDING"] } },
      }),
      // Who left and has not come back.
      this.prisma.userOperatorIdentity.count({
        where: {
          provider_status: "UNREGISTERED",
          user: {
            subscriptions: { some: { cancelled_at: { gte: weekAgo } } },
          },
        },
      }),
      this.prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS "count" FROM (
          SELECT "user_id" FROM "subscription_charge_days"
          GROUP BY "user_id" HAVING MIN("day") >= ${weekStart}::date
        ) first`,
      this.prisma.subscriptionStatement.findMany({
        orderBy: [{ from_day: "desc" }, { id: "desc" }],
        take: 24,
      }),
      this.prisma.subscriptionStatement.aggregate({
        _max: { to_day: true },
        _sum: { amount_poisha: true },
      }),
      this.prisma.configSetting.findUnique({
        where: { key: "subscription.target" },
      }),
    ]);
    const state = (key: string) =>
      states.find((item) => item.provider_status === key)?._count ?? 0;
    const byDay = new Map(chart.map((item) => [isoDay(item.day), item]));
    return {
      activeNow: state("REGISTERED"),
      waitingForBalance: state("CHARGE_PENDING"),
      payersEver: payers[0]?.count ?? 0,
      startedThisWeek: started[0]?.count ?? 0,
      stoppedThisWeek: stopped,
      countedSince: total._min.day ? isoDay(total._min.day) : null,
      todayPoisha: money(todaySum._sum.amount_poisha),
      todayPeople: todaySum._count,
      monthPoisha: money(month._sum.amount_poisha),
      totalPoisha: money(total._sum.amount_poisha),
      targetMonthPoisha: String(monthlyTarget(target?.value_json) * 100),
      reportedPoisha: money(real._sum.amount_poisha),
      reportedUntil: real._max.to_day ? isoDay(real._max.to_day) : null,
      days: Array.from({ length: CHART_DAYS }, (_, index) => {
        const day = isoDay(new Date(chartFrom.getTime() + index * 86_400_000));
        const found = byDay.get(day);
        return {
          day,
          people: found?._count ?? 0,
          poisha: money(found?._sum.amount_poisha),
        };
      }),
      statements: statements.map((item) => ({
        id: item.id,
        fromDay: isoDay(item.from_day),
        toDay: isoDay(item.to_day),
        amountPoisha: item.amount_poisha.toString(),
        note: item.note,
      })),
    };
  }

  async addStatement(
    input: SubscriptionStatementDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const from = realDay(input.fromDay, "fromDay");
    const to = realDay(input.toDay, "toDay");
    if (from > to || to > new Date(dhakaDay(this.clock.now())))
      throw new BadRequestException({
        code: "STATEMENT_DAYS_INVALID",
        field: "toDay",
        message: "The last day must be after the first and not in the future.",
        messageKey: "error.admin.statement_days_invalid",
      });
    const id = await this.prisma.$transaction(
      async (transaction) => {
        // Counting one day twice would make the total wrong without a trace.
        const overlapping = await transaction.subscriptionStatement.count({
          where: { from_day: { lte: to }, to_day: { gte: from } },
        });
        if (overlapping)
          throw new ConflictException({
            code: "STATEMENT_OVERLAPS",
            field: "fromDay",
            message: "Some of these days are already in another report.",
            messageKey: "error.admin.statement_overlaps",
          });
        const saved = await transaction.subscriptionStatement.create({
          data: {
            amount_poisha: BigInt(input.amountPoisha),
            created_by: actor.userId,
            from_day: from,
            note: input.note?.trim() || null,
            to_day: to,
          },
        });
        await transaction.auditLog.create({
          data: audit(actor, context, "ADMIN_STATEMENT_ADDED", saved.id, null, {
            amountPoisha: input.amountPoisha,
            fromDay: input.fromDay,
            toDay: input.toDay,
          }),
        });
        return saved.id;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return { id };
  }

  async removeStatement(
    id: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const found = await this.prisma.subscriptionStatement.findUnique({
      where: { id },
    });
    if (!found) throw new NotFoundException();
    await this.prisma.$transaction([
      this.prisma.subscriptionStatement.delete({ where: { id } }),
      this.prisma.auditLog.create({
        data: audit(
          actor,
          context,
          "ADMIN_STATEMENT_REMOVED",
          id,
          {
            amountPoisha: found.amount_poisha.toString(),
            fromDay: isoDay(found.from_day),
            toDay: isoDay(found.to_day),
          },
          null,
        ),
      }),
    ]);
    return { id };
  }
}

const isoDay = (day: Date) => day.toISOString().slice(0, 10);
const money = (value: bigint | null | undefined) => (value ?? 0n).toString();

function monthlyTarget(value: unknown): number {
  const taka = (value as { monthlyTaka?: unknown } | null)?.monthlyTaka;
  return typeof taka === "number" && taka > 0 ? Math.round(taka) : 0;
}

/** 31 February has the right shape and is still no day. */
function realDay(value: string, field: string): Date {
  const day = new Date(value);
  if (Number.isNaN(day.getTime()) || isoDay(day) !== value)
    throw new BadRequestException({
      code: "STATEMENT_DAYS_INVALID",
      field,
      message: "This is not a date.",
      messageKey: "error.admin.statement_days_invalid",
    });
  return day;
}

function audit(
  actor: AdminActor,
  context: AdminRequestContext,
  action: string,
  entityId: string,
  before: Prisma.InputJsonObject | null,
  after: Prisma.InputJsonObject | null,
): Prisma.AuditLogUncheckedCreateInput {
  return {
    action,
    actor_user_id: actor.userId,
    after_json: after ?? Prisma.JsonNull,
    before_json: before ?? Prisma.JsonNull,
    entity: "SUBSCRIPTION_STATEMENT",
    entity_id: entityId,
    ip: context.ip,
    ua: context.ua,
  };
}
