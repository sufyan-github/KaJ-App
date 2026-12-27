import { Inject, Injectable } from "@nestjs/common";
import { SubscriptionStatus } from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDayStart } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { STOP_REASONS } from "../subscriptions/dto/subscriptions.dto";

const DAY_MS = 86_400_000;
const NEWEST = 50;

/** How a subscription ended, from what the records say about it. */
const HOW: Record<string, string> = {
  "subscription.auto-stopped": "UNUSED",
  "subscription.cancelled": "IN_APP",
  "subscription.operator-cancelled": "IN_APP",
  "subscription.operator-deactivated": "OPERATOR",
  "subscription.status.updated": "STAFF",
};
const HOW_SHOWN = ["IN_APP", "OPERATOR", "UNUSED"];
const AFTER = [
  { key: "FIRST_DAY", upTo: 1 },
  { key: "WEEK", upTo: 7 },
  { key: "MONTH", upTo: 30 },
  { key: "LATER", upTo: Infinity },
];

/**
 * People whose daily charge ended and who have not come back. Resetting a
 * password ends one subscription and starts another: that is not leaving.
 */
@Injectable()
export class StopsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async summary(days: number) {
    const from = days ? dhakaDayStart(this.clock.now(), days - 1) : new Date(0);
    const ended = await this.prisma.subscription.findMany({
      where: {
        cancelled_at: { gte: from },
        starts_at: { not: null },
        status: SubscriptionStatus.CANCELLED,
        user: {
          subscriptions: { none: { status: SubscriptionStatus.ACTIVE } },
        },
      },
      // A person once, by the last time they left.
      distinct: ["user_id"],
      orderBy: [{ user_id: "asc" }, { cancelled_at: "desc" }],
      select: {
        id: true,
        cancelled_at: true,
        stop_reason: true,
        user_id: true,
        user: {
          select: {
            active_role: true,
            deleted_at: true,
            profile: { select: { display_name: true } },
          },
        },
      },
    });
    const userIds = ended.map((item) => item.user_id);
    const [records, firsts] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: {
          action: { in: Object.keys(HOW) },
          entity_id: { in: ended.map((item) => item.id) },
        },
        orderBy: { created_at: "asc" },
        select: { action: true, entity_id: true },
      }),
      this.prisma.subscription.groupBy({
        by: ["user_id"],
        where: { starts_at: { not: null }, user_id: { in: userIds } },
        _min: { starts_at: true },
      }),
    ]);
    const how = new Map(
      records.map((item) => [item.entity_id, HOW[item.action]!]),
    );
    const since = new Map(
      firsts.map((item) => [item.user_id, item._min.starts_at!]),
    );
    const people = ended
      .map((item) => ({
        id: item.user_id,
        name: item.user.profile?.display_name ?? "",
        role: item.user.active_role,
        hasDeletedAccount: item.user.deleted_at !== null,
        how: how.get(item.id) ?? "UNKNOWN",
        reason: item.stop_reason,
        days: Math.max(
          0,
          (item.cancelled_at!.getTime() - since.get(item.user_id)!.getTime()) /
            DAY_MS,
        ),
        stoppedAt: item.cancelled_at!,
      }))
      .sort((a, b) => b.stoppedAt.getTime() - a.stoppedAt.getTime());
    const count = (test: (item: (typeof people)[number]) => boolean) =>
      people.filter(test).length;
    const others = [...new Set(people.map((item) => item.how))].filter(
      (key) => !HOW_SHOWN.includes(key),
    );
    return {
      days,
      total: people.length,
      how: [...HOW_SHOWN, ...others].map((key) => ({
        key,
        count: count((item) => item.how === key),
      })),
      after: AFTER.map(({ key, upTo }, index) => ({
        key,
        count: count(
          (item) =>
            item.days <= upTo &&
            (index === 0 || item.days > AFTER[index - 1]!.upTo),
        ),
      })),
      why: STOP_REASONS.map((key) => ({
        key,
        count: count((item) => item.reason === key),
      })),
      answered: count((item) => item.reason !== null),
      people: people
        .slice(0, NEWEST)
        .map((item) => ({ ...item, days: Math.floor(item.days) })),
    };
  }
}
