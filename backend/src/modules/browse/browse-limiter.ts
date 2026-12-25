import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { Request } from "express";

import { RateLimitException } from "../../common/errors/rate-limit.exception";
import { AUTH_RATE_LIMITER, AuthRateLimiter } from "../auth/auth-rate-limiter";

/** Generous: many people share one address on a mobile network. */
const REQUESTS_PER_IP = 300;

/** One allowance for everything a guest can read. */
@Injectable()
export class BrowseLimiter {
  constructor(
    @Inject(AUTH_RATE_LIMITER) private readonly limiter: AuthRateLimiter,
  ) {}

  async consume(request: Request) {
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
