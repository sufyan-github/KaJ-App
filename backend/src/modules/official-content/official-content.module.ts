import { Module } from "@nestjs/common";

import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { BusinessModule } from "../business/business.module";
import { CommunityModule } from "../community/community.module";
import { ExpertsModule } from "../experts/experts.module";
import { JobsModule } from "../jobs/jobs.module";
import { LearningModule } from "../learning/learning.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { OfficialContentAdminController } from "./official-content-admin.controller";
import { OfficialContentService } from "./official-content.service";

@Module({
  imports: [
    AdminAuthModule,
    BusinessModule,
    CommunityModule,
    ExpertsModule,
    JobsModule,
    LearningModule,
    NotificationsModule,
  ],
  controllers: [OfficialContentAdminController],
  providers: [OfficialContentService],
})
export class OfficialContentModule {}
