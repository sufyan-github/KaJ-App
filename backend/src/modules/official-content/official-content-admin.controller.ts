import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AdminRole } from "@prisma/client";
import { Request } from "express";

import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AdminRoles, CurrentAdmin } from "../admin-auth/admin-auth.decorators";
import { AdminSessionGuard } from "../admin-auth/admin-session.guard";
import { AdminActor } from "../admin-auth/admin-auth.types";
import { decisionReason } from "../admin-ops/decision-reason";
import { DecisionReasonDto } from "../admin-ops/dto/admin-ops.dto";
import { context } from "../learning/learning-admin.controller";
import {
  OfficialBusinessDto,
  OfficialGroupDto,
  OfficialJobDto,
  OfficialLearningDto,
  OfficialSessionDto,
} from "./official-content.dto";
import { OfficialContentService } from "./official-content.service";

/** What staff add in the KAAJ team's name, and who gets it. */
@Controller("admin")
@UseGuards(AdminSessionGuard)
export class OfficialContentAdminController {
  constructor(private readonly content: OfficialContentService) {}

  @Post("jobs")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  job(
    @Body() body: OfficialJobDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.createJob(body, actor, context(request));
  }

  @Post("learning-opportunities")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  learning(
    @Body() body: OfficialLearningDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.createLearning(body, actor, context(request));
  }

  @Post("businesses")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  business(
    @Body() body: OfficialBusinessDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.createBusiness(body, actor, context(request));
  }

  @Post("community/groups")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  group(
    @Body() body: OfficialGroupDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.createGroup(body, actor, context(request));
  }

  @Post("sessions")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  session(
    @Body() body: OfficialSessionDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.createSession(body, actor, context(request));
  }

  @Post("applications/:id/approve")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  approve(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: DecisionReasonDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.decideApplication(
      id,
      true,
      decisionReason(true, body.reason),
      actor,
      context(request),
    );
  }

  @Post("applications/:id/decline")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  decline(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: DecisionReasonDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.content.decideApplication(
      id,
      false,
      decisionReason(false, body.reason),
      actor,
      context(request),
    );
  }
}
