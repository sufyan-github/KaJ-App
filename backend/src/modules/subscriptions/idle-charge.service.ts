import { Inject, Injectable, Logger } from "@nestjs/common";

import { CLOCK, Clock } from "../../common/time/clock";
import {
  OPERATOR_PORT,
  OperatorPort,
} from "../../infra/operator/operator.port";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AUTO_STOP_DAYS,
  AWAY_NOTICE_DAYS,
  SubscriptionsService,
} from "./subscriptions.service";

const DAY_MS = 86_400_000;
/** One write per account in this time; far finer than the 7 and 30 days. */
const RECORD_EVERY_MS = 10 * 60_000;
const REMEMBERED_ACCOUNTS = 20_000;
/** The operator is probably down: leave the rest for the next run. */
const FAILURES_BEFORE_PAUSE = 5;

interface DueCharge {
  user_id: string;
  last_used_at: Date;
  deleted: boolean;
  stop_attempts: number;
}

/**
 * Nobody should pay every day for an app they forgot. Records when an account
 * uses the app; stops the operator charge after 30 days without use, and at
 * once for a deleted account, which can no longer stop it itself.
 */
@Injectable()
export class IdleChargeService {
  private readonly logger = new Logger(IdleChargeService.name);
  private readonly recorded = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
    @Inject(OPERATOR_PORT) private readonly operator: OperatorPort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Never fails the request it belongs to. */
  async recordUse(userId: string): Promise<void> {
    const now = this.clock.now();
    const last = this.recorded.get(userId);
    if (last !== undefined && now.getTime() - last < RECORD_EVERY_MS) return;
    try {
      await this.prisma.$executeRaw`
        INSERT INTO "subscription_activity" AS a ("user_id", "last_open_at")
        VALUES (${userId}::uuid, ${now}::timestamp)
        ON CONFLICT ("user_id") DO UPDATE SET
          "away_days" = CASE
            WHEN EXCLUDED."last_open_at" - a."last_open_at" >= make_interval(days => ${AWAY_NOTICE_DAYS}::int)
            THEN EXTRACT(DAY FROM EXCLUDED."last_open_at" - a."last_open_at")::int
            ELSE a."away_days" END,
          "last_open_at" = GREATEST(a."last_open_at", EXCLUDED."last_open_at"),
          "stop_attempts" = 0,
          "next_stop_at" = NULL`;
      if (this.recorded.size >= REMEMBERED_ACCOUNTS) this.recorded.clear();
      this.recorded.set(userId, now.getTime());
    } catch (error) {
      this.logger.error({
        event: "app_use_not_recorded",
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  async stopDue(limit = 50): Promise<{ stopped: number; failed: number }> {
    const result = { stopped: 0, failed: 0 };
    if (!this.operator.managesRemoteBilling) return result;
    // An account that has made no request yet counts from when it was made.
    await this.prisma.$executeRaw`
      INSERT INTO "subscription_activity" ("user_id", "last_open_at")
      SELECT u."id", u."created_at" FROM "users" u
      JOIN "user_operator_identities" i ON i."user_id" = u."id"
      WHERE i."provider_status" IN ('REGISTERED', 'CHARGE_PENDING')
      ON CONFLICT ("user_id") DO NOTHING`;
    let failuresInARow = 0;
    for (let index = 0; index < limit; index += 1) {
      const due = await this.claimNext();
      if (!due) break;
      try {
        await this.subscriptions.stopUnusedCharge(due.user_id, {
          reason: due.deleted ? "account-deleted" : "not-opened",
          awayDays: Math.floor(
            (this.clock.now().getTime() - due.last_used_at.getTime()) / DAY_MS,
          ),
          lastUsedAt: due.last_used_at,
          attempts: due.stop_attempts,
        });
        result.stopped += 1;
        failuresInARow = 0;
      } catch {
        // Still being charged: claimNext already set the next try.
        result.failed += 1;
        failuresInARow += 1;
        this.logger.warn({
          attempts: due.stop_attempts,
          event: "idle_charge_not_stopped",
          userId: due.user_id,
        });
        if (failuresInARow >= FAILURES_BEFORE_PAUSE) break;
      }
    }
    return result;
  }

  /**
   * Takes one account right before its carrier call, so that someone who
   * opened the app a moment ago is no longer picked. The wait until the next
   * try (1, 2, 4 … at most 24 hours) is saved first: a crash or a second
   * instance cannot ask twice in a row, and it never gives up.
   *
   * The latest of these counts as the last use: a recorded use, a password
   * login, making the account, and the current subscription's start (someone
   * may have just subscribed by SMS).
   */
  private async claimNext(): Promise<DueCharge | null> {
    const now = this.clock.now();
    const rows = await this.prisma.$queryRaw<DueCharge[]>`
      WITH "due" AS (
        SELECT a."user_id", u."deleted_at" IS NOT NULL AS "deleted",
          GREATEST(a."last_open_at", u."last_active_at", u."created_at", i."verified_at") AS "last_used_at"
        FROM "subscription_activity" a
        JOIN "users" u ON u."id" = a."user_id"
        JOIN "user_operator_identities" i ON i."user_id" = a."user_id"
        WHERE i."provider_status" IN ('REGISTERED', 'CHARGE_PENDING')
          AND u."phone_e164" IS NOT NULL
          AND (a."next_stop_at" IS NULL OR a."next_stop_at" <= ${now}::timestamp)
          AND (u."deleted_at" IS NOT NULL
            OR GREATEST(a."last_open_at", u."last_active_at", u."created_at", i."verified_at")
              <= ${now}::timestamp - make_interval(days => ${AUTO_STOP_DAYS}::int))
        ORDER BY a."next_stop_at" NULLS FIRST, a."last_open_at"
        LIMIT 1
        FOR UPDATE OF a SKIP LOCKED
      )
      UPDATE "subscription_activity" a SET
        "stop_attempts" = a."stop_attempts" + 1,
        "next_stop_at" = ${now}::timestamp
          + make_interval(hours => LEAST(24, power(2, LEAST(a."stop_attempts", 5)))::int)
      FROM "due"
      WHERE a."user_id" = "due"."user_id"
      RETURNING a."user_id", "due"."last_used_at", "due"."deleted", a."stop_attempts"`;
    return rows[0] ?? null;
  }
}
