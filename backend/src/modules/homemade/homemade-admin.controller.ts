import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
  AdminHomemadeQueryDto,
  HomemadeKindDto,
  HomemadeKindOrderDto,
  HomemadeVisibilityDto,
} from "./dto/homemade-admin.dto";
import { HomemadeAdminService } from "./homemade-admin.service";

/** Admin console routes for home-made products (admin session + TOTP). */
@Controller("admin")
@UseGuards(AdminSessionGuard)
export class HomemadeAdminController {
  constructor(private readonly admin: HomemadeAdminService) {}

  @Get("homemade-kinds")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.SUPPORT)
  kinds() {
    return this.admin.kinds();
  }

  @Post("homemade-kinds")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN)
  createKind(
    @Body() body: HomemadeKindDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.admin.saveKind(null, body, actor, context(request));
  }

  // Before "homemade-kinds/:id", which would take "order" for an id.
  @Put("homemade-kinds/order")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN)
  orderKinds(
    @Body() body: HomemadeKindOrderDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.admin.orderKinds(body, actor, context(request));
  }

  @Put("homemade-kinds/:id")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN)
  updateKind(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeKindDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.admin.saveKind(id, body, actor, context(request));
  }

  @Get("homemade-products")
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.SUPPORT)
  products(@Query() query: AdminHomemadeQueryDto) {
    return this.admin.products(query);
  }

  @Post("homemade-products/:id/visibility")
  @HttpCode(200)
  @Policy(Policies.public())
  @AdminRoles(AdminRole.ADMIN, AdminRole.MODERATOR)
  setHidden(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeVisibilityDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.admin.setHidden(id, body, actor, context(request));
  }
}
