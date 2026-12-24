import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AccessTokenClaims } from "../auth/auth-token.service";
import { TodayJobsService } from "./today-jobs.service";

/** The worker's home: what is open near them today. */
@ApiTags("jobs")
@Controller("me/today-jobs")
export class TodayJobsController {
  constructor(private readonly today: TodayJobsService) {}

  @Get()
  @Policy(Policies.authenticated())
  get(@CurrentUser() claims: AccessTokenClaims) {
    return this.today.forWorker(claims.sub);
  }
}
