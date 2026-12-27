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
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { AdminBookingsService } from "./admin-bookings.service";
import { AdminJobPageService } from "./admin-job-page.service";
import { AdminOrdersService } from "./admin-orders.service";
import { AdminReportedChatService } from "./admin-reported-chat.service";
import { AdminReviewsService } from "./admin-reviews.service";
import { AdminUserPageService } from "./admin-user-page.service";
import {
  BookingQueryDto,
  OrderQueryDto,
  ReviewQueryDto,
  ReviewVisibilityDto,
} from "./dto/admin-tracking.dto";

const { ADMIN, FINANCE, MODERATOR, SUPPORT } = AdminRole;

/**
 * Following a job, a person, a booking or an order from start to end. All of
 * it is for looking, but for hiding a review.
 */
@Controller("admin")
@UseGuards(AdminSessionGuard)
export class AdminTrackingController {
  constructor(
    private readonly jobs: AdminJobPageService,
    private readonly users: AdminUserPageService,
    private readonly booked: AdminBookingsService,
    private readonly orders: AdminOrdersService,
    private readonly reviewed: AdminReviewsService,
    private readonly chats: AdminReportedChatService,
  ) {}

  @Get("jobs/:id")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  job(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.jobs.page(id, actor, context(request));
  }

  @Get("users/:id")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  user(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.users.page(id, actor, context(request));
  }

  @Get("bookings")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  bookings(
    @Query() query: BookingQueryDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.booked.list(query, actor, context(request));
  }

  @Get("homemade-orders")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  homemadeOrders(
    @Query() query: OrderQueryDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.orders.list(query, actor, context(request));
  }

  // Not "homemade-orders/:id": "homemade-orders/problems" is another route.
  @Get("homemade-orders/:id/page")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT, FINANCE)
  homemadeOrder(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.orders.page(id, actor, context(request));
  }

  @Get("reviews")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR, SUPPORT)
  reviews(
    @Query() query: ReviewQueryDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.reviewed.list(query, actor, context(request));
  }

  @Post("reviews/:id/visibility")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR)
  @HttpCode(200)
  reviewVisibility(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: ReviewVisibilityDto,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.reviewed.setVisibility(id, body, actor, context(request));
  }

  // Private words: only for the two roles that decide on a report.
  @Get("reports/:id/chat")
  @Policy(Policies.public())
  @AdminRoles(ADMIN, MODERATOR)
  chat(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentAdmin() actor: AdminActor,
    @Req() request: Request,
  ) {
    return this.chats.read(id, actor, context(request));
  }
}

function context(request: Request): AdminRequestContext {
  return {
    ip: request.ip || request.socket.remoteAddress || null,
    ua: request.headers["user-agent"] ?? null,
  };
}
