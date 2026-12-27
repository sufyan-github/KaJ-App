import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";

import { schedulersEnabled } from "../../common/scheduling/schedulers-enabled";
import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDayStart } from "../../common/time/dhaka";
import {
  OPERATOR_PORT,
  OperatorPort,
} from "../../infra/operator/operator.port";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { SubscriptionsService } from "./subscriptions.service";

const EVERY_MS = 15 * 60_000;
const PER_RUN = 40;
const RETRY_AFTER_MS = 60 * 60_000;
/** The operator is probably down: leave the rest for the next run. */
const FAILURES_BEFORE_PAUSE = 5;

/**
 * The operator never tells KAAJ about the daily charge. Someone who does not
 * open the app would be missing from the count, so each running subscription
 * is asked about once a day; the answer records the day.
 */
@Injectable()
export class ChargeDayRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChargeDayRunner.name);
  private readonly notBefore = new Map<string, number>();
  private running = false;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
    @Inject(OPERATOR_PORT) private readonly operator: OperatorPort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit() {
    if (!schedulersEnabled()) return;
    this.timer = setInterval(() => void this.run(), EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async run(): Promise<{ checked: number; failed: number }> {
    const result = { checked: 0, failed: 0 };
    if (this.running || !this.operator.managesRemoteBilling) return result;
    this.running = true;
    try {
      const now = this.clock.now().getTime();
      for (const [id, at] of this.notBefore)
        if (at <= now) this.notBefore.delete(id);
      const due = await this.prisma.userOperatorIdentity.findMany({
        where: {
          provider_status: { in: ["REGISTERED", "CHARGE_PENDING"] },
          operator_id: { not: null },
          user_id: { notIn: [...this.notBefore.keys()] },
          OR: [
            { last_checked_at: null },
            { last_checked_at: { lt: dhakaDayStart(this.clock.now()) } },
          ],
        },
        orderBy: { last_checked_at: { sort: "asc", nulls: "first" } },
        select: { user_id: true },
        take: PER_RUN,
      });
      let failuresInARow = 0;
      for (const { user_id } of due) {
        if (await this.subscriptions.checkOperatorNow(user_id)) {
          result.checked += 1;
          failuresInARow = 0;
          continue;
        }
        result.failed += 1;
        failuresInARow += 1;
        this.notBefore.set(user_id, now + RETRY_AFTER_MS);
        if (failuresInARow >= FAILURES_BEFORE_PAUSE) break;
      }
      if (result.checked || result.failed)
        this.logger.log({ event: "charge_days_checked", ...result });
    } catch (error) {
      this.logger.error(
        error instanceof Error ? error.message : "Charge day check failed",
      );
    } finally {
      this.running = false;
    }
    return result;
  }
}
