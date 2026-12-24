import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";

import { AuthenticatedRequest } from "../../common/guards/jwt.guard";
import { IdleChargeService } from "./idle-charge.service";

/**
 * Any signed-in request counts as using the app. Awaited, so the first screen
 * after a long break already knows about the break.
 */
@Injectable()
export class AppUseInterceptor implements NestInterceptor {
  constructor(private readonly idle: IdleChargeService) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() === "http") {
      const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
      if (request.auth) await this.idle.recordUse(request.auth.sub);
    }
    return next.handle();
  }
}
