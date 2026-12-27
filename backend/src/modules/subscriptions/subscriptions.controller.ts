import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  RawBodyRequest,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request, Response } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AccessTokenClaims } from "../auth/auth-token.service";
import { BdappsNotificationReceiver } from "../../infra/bdapps/bdapps-notification.receiver";
import { isBdappsSubscriberId } from "../../infra/bdapps/bdapps-subscriber";
import { BdappsWebhookVerifier } from "../../infra/bdapps/bdapps-webhook.verifier";
import { RequestSubscriptionDto, StopReasonDto } from "./dto/subscriptions.dto";
import { SubscriptionsService } from "./subscriptions.service";
import { Idempotent } from "../../common/idempotency/idempotency";

@ApiTags("subscriptions")
@Controller("subscriptions")
export class SubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly bdappsWebhook: BdappsWebhookVerifier,
    private readonly bdappsNotifications: BdappsNotificationReceiver,
  ) {}

  @Post("bdapps/webhook")
  @Policy(Policies.public())
  async handleBdappsWebhook(
    @Req() request: RawBodyRequest<Request>,
    @Body() body: Record<string, unknown>,
  ) {
    await this.bdappsWebhook.verify(request.headers, request.rawBody);
    const { subscriberId, status, providerEventId } = body;
    const frequency = optionalString(body.frequency, 32);
    const providerTimeStamp = optionalString(body.providerTimeStamp, 32);
    if (
      !isBdappsSubscriberId(subscriberId) ||
      (status !== "REGISTERED" &&
        status !== "UNSUBSCRIBED" &&
        status !== "CHARGE_PENDING") ||
      (providerEventId !== null &&
        providerEventId !== undefined &&
        (typeof providerEventId !== "string" ||
          providerEventId.length > 128)) ||
      frequency === false ||
      providerTimeStamp === false
    ) {
      throw new BadRequestException("Invalid verified webhook payload.");
    }
    return this.subscriptions.applyBdappsWebhook({
      frequency,
      providerEventId:
        typeof providerEventId === "string" ? providerEventId : null,
      providerTimeStamp,
      status,
      subscriberId,
    });
  }

  /**
   * BDApps' "Subscription notification URL" when BDAPPS_CONNECTION=direct.
   * Written straight to the response: BDApps expects its own JSON shape, not
   * our envelope, and a 200 whenever the notification was authentic.
   */
  @Post("bdapps/notification")
  @Policy(Policies.public())
  async handleBdappsNotification(
    @Body() body: Record<string, unknown>,
    @Res() response: Response,
  ): Promise<void> {
    const event = await this.bdappsNotifications.receive(body ?? {});
    if (event) await this.subscriptions.applyBdappsWebhook(event);
    response.status(200).json({
      statusCode: "S1000",
      statusDetail: "Request was successfully processed",
    });
  }

  @Get("me")
  @Policy(Policies.authenticated())
  mine(@CurrentUser() claims: AccessTokenClaims) {
    return this.subscriptions.mine(claims.sub);
  }

  @Get("history")
  @Policy(Policies.authenticated())
  history(@CurrentUser() claims: AccessTokenClaims) {
    return this.subscriptions.history(claims.sub);
  }

  @Post("request")
  @Idempotent("subscription-request")
  @Policy(Policies.authenticated())
  request(
    @CurrentUser() claims: AccessTokenClaims,
    @Body() body: RequestSubscriptionDto,
  ) {
    return this.subscriptions.request(claims.sub, body);
  }

  @Post("cancel")
  @Policy(Policies.authenticated())
  cancel(@CurrentUser() claims: AccessTokenClaims) {
    return this.subscriptions.cancel(claims.sub);
  }

  /** Asked after the charge has stopped, and only for who wants to say. */
  @Post("stop-reason")
  @HttpCode(200)
  @Policy(Policies.authenticated())
  stopReason(
    @CurrentUser() claims: AccessTokenClaims,
    @Body() body: StopReasonDto,
  ) {
    return this.subscriptions.recordStopReason(claims.sub, body.reason);
  }

  @Post("charge-notice/seen")
  @Policy(Policies.authenticated())
  chargeNoticeSeen(@CurrentUser() claims: AccessTokenClaims) {
    return this.subscriptions.chargeNoticeSeen(claims.sub);
  }
}

/** null when absent, the string when valid, false when malformed. */
function optionalString(
  value: unknown,
  maxLength: number,
): string | null | false {
  if (value === undefined || value === null) return null;
  return typeof value === "string" && value.length <= maxLength ? value : false;
}
