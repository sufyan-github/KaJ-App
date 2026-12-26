import { Injectable } from "@nestjs/common";

import { RedisService } from "../../infra/redis/redis.service";
import {
  AuthRateLimitRequest,
  AuthRateLimitResult,
  AuthRateLimiter,
} from "./auth-rate-limiter";

const CONSUME_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
return { count, ttl }
`;

// Leaves an expired window alone: a negative count would allow extra uses.
const REFUND_SCRIPT = `
local count = tonumber(redis.call("GET", KEYS[1]) or "0")
if count > 0 then
  redis.call("DECR", KEYS[1])
end
return 1
`;

@Injectable()
export class RedisAuthRateLimiter implements AuthRateLimiter {
  constructor(private readonly redis: RedisService) {}

  async consume(input: AuthRateLimitRequest): Promise<AuthRateLimitResult> {
    const result = (await this.redis
      .getClient()
      .eval(
        CONSUME_SCRIPT,
        1,
        `kaj:auth:${input.scope}:${input.key}`,
        input.windowSeconds,
      )) as [number, number];
    const [count, ttl] = result;
    return {
      allowed: count <= input.limit,
      retryAfterSeconds: Math.max(ttl, 1),
    };
  }

  async refund(
    input: Pick<AuthRateLimitRequest, "key" | "scope">,
  ): Promise<void> {
    await this.redis
      .getClient()
      .eval(REFUND_SCRIPT, 1, `kaj:auth:${input.scope}:${input.key}`);
  }
}
