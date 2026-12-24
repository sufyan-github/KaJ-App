import { Body, Controller, Get, Patch, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RoleMode } from "@prisma/client";
import { Request } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { UserRateLimit } from "../../common/rate-limit/user-rate-limit";
import { AccessTokenClaims } from "../auth/auth-token.service";
import { UpdateWorkCardDto } from "./dto/work-card.dto";
import { WorkCardService } from "./work-card.service";

/** The worker's own card: what it says, and whether others can open it. */
@ApiTags("work-card")
@Controller("me/work-card")
export class WorkCardController {
  constructor(private readonly cards: WorkCardService) {}

  @Get()
  @Roles(RoleMode.WORKER)
  @Policy(Policies.authenticated())
  get(@CurrentUser() claims: AccessTokenClaims, @Req() request: Request) {
    return this.cards.mine(claims.sub, origin(request));
  }

  @Patch()
  @Roles(RoleMode.WORKER)
  @UserRateLimit("work-card-change")
  @Policy(Policies.authenticated())
  update(
    @CurrentUser() claims: AccessTokenClaims,
    @Body() body: UpdateWorkCardDto,
    @Req() request: Request,
  ) {
    return this.cards.update(claims.sub, body, origin(request));
  }
}

const origin = (request: Request) =>
  `${request.protocol}://${request.get("host") ?? ""}`;
