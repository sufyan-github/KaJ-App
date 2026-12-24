import { createHash } from "node:crypto";
import { Controller, Get, Header, Inject, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request } from "express";

import { RateLimitException } from "../../common/errors/rate-limit.exception";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AUTH_RATE_LIMITER, AuthRateLimiter } from "../auth/auth-rate-limiter";
import { BrowseJobsQueryDto } from "./browse-query.dto";
import { BrowseService } from "./browse.service";

/** Generous: many people share one address on a mobile network. */
const REQUESTS_PER_IP = 300;
const CACHE = "public, max-age=60";

/** Reading without an account. Doing anything needs a sign-up. */
@ApiTags("browse")
@Controller("browse")
export class BrowseController {
  constructor(
    private readonly browse: BrowseService,
    @Inject(AUTH_RATE_LIMITER) private readonly limiter: AuthRateLimiter,
  ) {}

  @Get("jobs")
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async jobs(@Query() query: BrowseJobsQueryDto, @Req() request: Request) {
    await this.limit(request);
    return this.browse.jobs(query);
  }

  @Get("courses")
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async courses(@Req() request: Request) {
    await this.limit(request);
    return this.browse.courses();
  }

  private async limit(request: Request) {
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const result = await this.limiter.consume({
      key: createHash("sha256").update(ip).digest("hex"),
      limit: REQUESTS_PER_IP,
      scope: "browse-ip",
      windowSeconds: 60,
    });
    if (!result.allowed)
      throw new RateLimitException(
        {
          action: null,
          code: "RATE_LIMITED",
          details: [],
          field: null,
          message: "Too many requests. Try again later.",
          messageKey: "error.common.rate_limited",
          retryable: true,
        },
        result.retryAfterSeconds,
      );
  }
}
