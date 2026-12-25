import { Module } from "@nestjs/common";

import { PrismaModule } from "../../infra/prisma/prisma.module";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { CatalogModule } from "../catalog/catalog.module";
import { JobsModule } from "../jobs/jobs.module";
import { PaymentsModule } from "../payments/payments.module";
import { AdminOpsController } from "./admin-ops.controller";
import { AdminOpsService } from "./admin-ops.service";
import { CampaignRunner } from "./campaign.runner";

@Module({
  controllers: [AdminOpsController],
  imports: [
    AdminAuthModule,
    CatalogModule,
    JobsModule,
    PaymentsModule,
    PrismaModule,
  ],
  providers: [AdminOpsService, CampaignRunner],
})
export class AdminOpsModule {}
