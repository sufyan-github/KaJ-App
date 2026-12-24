import { Module } from "@nestjs/common";

import { WorkDiaryController } from "./work-diary.controller";
import { WorkDiaryService } from "./work-diary.service";

@Module({
  controllers: [WorkDiaryController],
  providers: [WorkDiaryService],
})
export class WorkDiaryModule {}
