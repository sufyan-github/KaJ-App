import { Module } from "@nestjs/common";

import { PrismaModule } from "../../infra/prisma/prisma.module";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { AdminInsightsController } from "./admin-insights.controller";
import { JourneyService } from "./journey.service";
import { ShortageService } from "./shortage.service";
import { StopsService } from "./stops.service";

@Module({
  controllers: [AdminInsightsController],
  imports: [AdminAuthModule, PrismaModule],
  providers: [JourneyService, ShortageService, StopsService],
})
export class AdminInsightsModule {}
