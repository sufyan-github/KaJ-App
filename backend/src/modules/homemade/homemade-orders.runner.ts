import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";

import { schedulersEnabled } from "../../common/scheduling/schedulers-enabled";
import { HomemadeOrdersService } from "./homemade-orders.service";

const EVERY_MS = 60 * 60_000;

@Injectable()
export class HomemadeOrdersRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HomemadeOrdersRunner.name);
  private running = false;
  private timer?: NodeJS.Timeout;

  constructor(private readonly orders: HomemadeOrdersService) {}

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
      const result = await this.orders.closeSilent();
      if (result.closed || result.reminded)
        this.logger.log({ event: "homemade_silent_orders", ...result });
    } catch (error) {
      this.logger.error(
        error instanceof Error ? error.message : "Home-made order run failed",
      );
    } finally {
      this.running = false;
    }
  }
}
