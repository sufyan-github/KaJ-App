import {
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AccessTokenClaims } from "../auth/auth-token.service";
import { JobsService } from "./jobs.service";
import { MyWorkService } from "./my-work.service";

const Side = { worker: "worker", customer: "customer" } as const;

/** The cards on the home screen, and the taps on them that ask nothing. */
@ApiTags("jobs")
@Controller()
export class MyWorkController {
  constructor(
    private readonly work: MyWorkService,
    private readonly jobs: JobsService,
  ) {}

  @Get("me/work")
  @Policy(Policies.authenticated())
  list(
    @CurrentUser() claims: AccessTokenClaims,
    @Query("side", new ParseEnumPipe(Side)) side: "worker" | "customer",
  ) {
    return this.work.list(claims.sub, side);
  }

  @Post("applications/:id/withdraw")
  @Policy(Policies.authenticated())
  withdraw(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.jobs.withdrawApplication(claims.sub, id);
  }

  @Post("assignments/:id/resume")
  @Policy(Policies.authenticated())
  resume(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.jobs.resumeWork(claims.sub, id);
  }

  @Post("assignments/:id/release")
  @Policy(Policies.authenticated())
  release(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.jobs.releaseAssignment(claims.sub, id);
  }
}
