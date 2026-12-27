import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { AdminRole } from "@prisma/client";
import { Request } from "express";

import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AdminRoles, CurrentAdmin } from "../admin-auth/admin-auth.decorators";
import { AdminSessionGuard } from "../admin-auth/admin-session.guard";
import { AdminActor } from "../admin-auth/admin-auth.types";
import {
  PeriodQueryDto,
  ShortageQueryDto,
  StoppedPeopleQueryDto,
} from "./dto/admin-insights.dto";
import { JourneyService } from "./journey.service";
import { ShortageService } from "./shortage.service";
import { StopsService } from "./stops.service";

const { ADMIN, FINANCE, MODERATOR, SUPPORT } = AdminRole;

/** What to do next: where people stop, where workers are missing, who leaves. */
@Controller("admin/insights")
@UseGuards(AdminSessionGuard)
export class AdminInsightsController {
  constructor(
    private readonly journeys: JourneyService,
    private readonly shortages: ShortageService,
    private readonly stopped: StopsService,
  ) {}

  @Get("journey")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  journey(@Query() query: PeriodQueryDto) {
    return this.journeys.summary(query.days);
  }

  @Get("journey/people")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT)
  people(
    @Query() query: StoppedPeopleQueryDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.journeys.stopped(query, actor, {
      ip: request.ip || request.socket.remoteAddress || null,
      ua: request.headers["user-agent"] ?? null,
    });
  }

  @Get("shortage")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  shortage(@Query() query: ShortageQueryDto) {
    return this.shortages.summary(query.by);
  }

  @Get("stops")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, FINANCE)
  stops(@Query() query: PeriodQueryDto) {
    return this.stopped.summary(query.days);
  }
}
