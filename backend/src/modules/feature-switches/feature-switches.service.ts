import { HttpStatus, Injectable } from "@nestjs/common";

import { KajHttpException } from "../../common/errors/kaj-http.exception";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { aiErrors } from "../ai/ai.errors";
import {
  FeatureSwitches,
  FeatureSwitchKey,
  featureSwitch,
  isSwitchOn,
} from "./feature-switches";

/** 403 FEATURE_DISABLED: an administrator switched this part of KAAJ off. */
export const featureDisabledError = (key: FeatureSwitchKey) =>
  key === FeatureSwitches.ai
    ? aiErrors.disabled()
    : new KajHttpException(
        {
          action: null,
          code: "FEATURE_DISABLED",
          details: [{ feature: key }],
          field: null,
          message: "This feature is turned off right now.",
          messageKey: "error.feature.disabled",
          retryable: false,
        },
        HttpStatus.FORBIDDEN,
      );

@Injectable()
export class FeatureSwitchesService {
  constructor(private readonly prisma: PrismaService) {}

  async isOn(key: FeatureSwitchKey, userId?: string): Promise<boolean> {
    const row = await this.prisma.featureFlag.findUnique({
      where: { key },
      select: { is_enabled: true, rollout_percent: true },
    });
    return isSwitchOn(featureSwitch(key)!, row, userId);
  }

  async assertOn(key: FeatureSwitchKey, userId?: string): Promise<void> {
    if (!(await this.isOn(key, userId))) throw featureDisabledError(key);
  }
}
