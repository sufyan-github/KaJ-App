import { Module } from "@nestjs/common";

import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { ModerationAdminController } from "./moderation-admin.controller";
import { ModerationController } from "./moderation.controller";
import { ModerationService } from "./moderation.service";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [AdminAuthModule, NotificationsModule],
  controllers: [ModerationController, ModerationAdminController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
