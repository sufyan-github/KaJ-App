import { Module } from "@nestjs/common";

import { PrismaModule } from "../../infra/prisma/prisma.module";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { AdminBookingsService } from "./admin-bookings.service";
import { AdminJobPageService } from "./admin-job-page.service";
import { AdminOrdersService } from "./admin-orders.service";
import { AdminReportedChatService } from "./admin-reported-chat.service";
import { AdminReviewsService } from "./admin-reviews.service";
import { AdminTrackingController } from "./admin-tracking.controller";
import { AdminUserPageService } from "./admin-user-page.service";

/** The staff's pages for following what happens in KAAJ. */
@Module({
  controllers: [AdminTrackingController],
  imports: [AdminAuthModule, NotificationsModule, PrismaModule, ReviewsModule],
  providers: [
    AdminBookingsService,
    AdminJobPageService,
    AdminOrdersService,
    AdminReportedChatService,
    AdminReviewsService,
    AdminUserPageService,
  ],
})
export class AdminTrackingModule {}
