import { Module } from "@nestjs/common";

import { AvailabilityModule } from "../availability/availability.module";
import { MatchingModule } from "../matching/matching.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ChatModule } from "../chat/chat.module";
import { AssignmentLifecycleRunner } from "./assignment-lifecycle.runner";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";
import { MyWorkController } from "./my-work.controller";
import { MyWorkService } from "./my-work.service";
import { PastWorkersController } from "./past-workers.controller";
import { PastWorkersService } from "./past-workers.service";
import { TodayJobsController } from "./today-jobs.controller";
import { TodayJobsService } from "./today-jobs.service";
import { RecurrenceRunner } from "./recurrence/recurrence.runner";
import { RecurrenceService } from "./recurrence/recurrence.service";
import { PaymentsModule } from "../payments/payments.module";
import { JobAlertsModule } from "../job-alerts/job-alerts.module";

@Module({
  imports: [
    AvailabilityModule,
    ChatModule,
    JobAlertsModule,
    MatchingModule,
    NotificationsModule,
    PaymentsModule,
  ],
  controllers: [
    JobsController,
    MyWorkController,
    PastWorkersController,
    TodayJobsController,
  ],
  providers: [
    JobsService,
    MyWorkService,
    PastWorkersService,
    TodayJobsService,
    AssignmentLifecycleRunner,
    RecurrenceService,
    RecurrenceRunner,
  ],
  exports: [JobsService],
})
export class JobsModule {}
