import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RoleMode } from "@prisma/client";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AccessTokenClaims } from "../auth/auth-token.service";
import { PastWorkersService } from "./past-workers.service";

/** The customer's home: workers who finished a job for them. */
@ApiTags("jobs")
@Controller("me/past-workers")
export class PastWorkersController {
  constructor(private readonly past: PastWorkersService) {}

  @Get()
  @Roles(RoleMode.CUSTOMER, RoleMode.BUSINESS)
  @Policy(Policies.authenticated())
  get(@CurrentUser() claims: AccessTokenClaims) {
    return this.past.forCustomer(claims.sub);
  }
}
