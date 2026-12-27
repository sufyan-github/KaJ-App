import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { AppUseInterceptor } from "./app-use.interceptor";
import { ChargeDayRunner } from "./charge-day.runner";
import { IdleChargeRunner } from "./idle-charge.runner";
import { IdleChargeService } from "./idle-charge.service";
import { SubscriptionGuard } from "./subscription.guard";
import { SubscriptionRevenueService } from "./subscription-revenue.service";
import { SubscriptionsAdminController } from "./subscriptions-admin.controller";
import { SubscriptionsController } from "./subscriptions.controller";
import { SubscriptionsService } from "./subscriptions.service";

@Module({
  controllers: [SubscriptionsController, SubscriptionsAdminController],
  imports: [AdminAuthModule],
  providers: [
    ChargeDayRunner,
    IdleChargeRunner,
    IdleChargeService,
    SubscriptionGuard,
    SubscriptionRevenueService,
    SubscriptionsService,
    { provide: APP_INTERCEPTOR, useClass: AppUseInterceptor },
  ],
  exports: [SubscriptionGuard, SubscriptionsService],
})
export class SubscriptionsModule {}
