import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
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
import { context } from "../learning/learning-admin.controller";
import {
  HomemadePaymentsQueryDto,
  HomemadeRejectDto,
  HomemadeSentDto,
  HomemadeSettleDto,
  HomemadeVerifyDto,
} from "./dto/homemade-admin.dto";
import { HomemadePaymentsAdminService } from "./homemade-payments-admin.service";

/** Advances for home-made orders: money, so administrators and finance only. */
@Controller("admin")
@UseGuards(AdminSessionGuard)
export class HomemadePaymentsAdminController {
  constructor(private readonly payments: HomemadePaymentsAdminService) {}

  @Get("homemade-payments")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  list(@Query() query: HomemadePaymentsQueryDto) {
    return this.payments.list(query);
  }

  @Post("homemade-payments/:id/verify")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  @HttpCode(200)
  verify(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeVerifyDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.payments.verify(id, body.trxId, actor, context(request));
  }

  @Post("homemade-payments/:id/reject")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  @HttpCode(200)
  reject(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeRejectDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.payments.reject(
      id,
      body.trxId,
      body.reason,
      actor,
      context(request),
    );
  }

  @Post("homemade-payments/:id/sent")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  @HttpCode(200)
  sent(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeSentDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.payments.sent(id, body, actor, context(request));
  }

  @Post("homemade-payments/:id/redirect")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  @HttpCode(200)
  redirect(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeSettleDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.payments.redirect(id, body, actor, context(request));
  }

  @Get("homemade-orders/problems")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  problems() {
    return this.payments.problems();
  }

  @Post("homemade-orders/:id/decide")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.FINANCE)
  @HttpCode(200)
  decide(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeSettleDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.payments.decide(id, body, actor, context(request));
  }
}
