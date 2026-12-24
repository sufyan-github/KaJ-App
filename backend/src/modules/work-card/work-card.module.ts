import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { TrainingModule } from "../training/training.module";
import { WorkCardPageController } from "./work-card-page.controller";
import { WorkCardController } from "./work-card.controller";
import { WorkCardService } from "./work-card.service";

@Module({
  imports: [AuthModule, TrainingModule],
  controllers: [WorkCardController, WorkCardPageController],
  providers: [WorkCardService],
})
export class WorkCardModule {}
