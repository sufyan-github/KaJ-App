import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { AuthenticatedRequest } from "../../common/guards/jwt.guard";
import { FeatureSwitchKey } from "./feature-switches";
import { FeatureSwitchesService } from "./feature-switches.service";

const FEATURE_SWITCH = "kaj.feature.switch";

/**
 * Refuses the route while an administrator has the switch off. Put it on what
 * starts something new; leaving, cancelling and reading what a person already
 * has stay open, so nobody is locked into a commitment.
 */
export const RequiresFeature = (key: FeatureSwitchKey) =>
  SetMetadata(FEATURE_SWITCH, key);

@Injectable()
export class FeatureSwitchGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly switches: FeatureSwitchesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const key = this.reflector.getAllAndOverride<FeatureSwitchKey>(
      FEATURE_SWITCH,
      [context.getHandler(), context.getClass()],
    );
    if (!key) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    await this.switches.assertOn(key, request.auth?.sub);
    return true;
  }
}
