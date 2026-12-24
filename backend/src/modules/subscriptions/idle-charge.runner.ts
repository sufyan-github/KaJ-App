import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";

import { schedulersEnabled } from "../../common/scheduling/schedulers-enabled";
import { IdleChargeService } from "./idle-charge.service";

const EVERY_MS = 15 * 60_000;

@Injectable()
export class IdleChargeRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IdleChargeRunner.name);
  private running = false;
  private timer?: NodeJS.Timeout;

  constructor(private readonly idle: IdleChargeService) {}

  onModuleInit() {
    if (!schedulersEnabled()) return;
    void this.run();
    this.timer = setInterval(() => void this.run(), EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.idle.stopDue();
      if (result.stopped || result.failed)
        this.logger.log({ event: "idle_charges_stopped", ...result });
    } catch (error) {
      this.logger.error(
        error instanceof Error ? error.message : "Idle charge run failed",
      );
    } finally {
      this.running = false;
    }
  }
}
