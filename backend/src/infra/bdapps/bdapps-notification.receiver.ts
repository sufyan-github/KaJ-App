import { createHash, timingSafeEqual } from "node:crypto";

import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { RedisService } from "../redis/redis.service";
import { BdappsGatewayClient } from "./bdapps-gateway.client";
import { normalizeCarrierStatus } from "./bdapps-status";
import { isBdappsSubscriberId } from "./bdapps-subscriber";

const DEDUPE_SECONDS = 7 * 86_400;
const UNPROVEN_PER_MINUTE = 60;

export interface BdappsNotificationEvent {
  frequency: string | null;
  providerEventId: string;
  providerTimeStamp: string | null;
  status: "REGISTERED" | "UNSUBSCRIBED" | "CHARGE_PENDING";
  subscriberId: string;
}

/**
 * Receives BDApps subscription notifications without the PHP gateway
 * (BDAPPS_CONNECTION=direct). BDApps does not sign them, it only echoes the
 * application id and password, so the posted status is never trusted: the
 * carrier is asked again before anything changes.
 */
@Injectable()
export class BdappsNotificationReceiver {
  private readonly logger = new Logger(BdappsNotificationReceiver.name);
  private readonly appId: string;
  private readonly enabled: boolean;
  private readonly password: string;
  private readonly throttleSeconds: number;

  constructor(
    config: ConfigService,
    private readonly redis: RedisService,
    private readonly bdapps: BdappsGatewayClient,
  ) {
    this.enabled = config.get<string>("BDAPPS_CONNECTION") === "direct";
    this.appId = config.get<string>("BDAPPS_APP_ID", "");
    this.password = config.get<string>("BDAPPS_PASSWORD", "");
    this.throttleSeconds = config.get<number>(
      "BDAPPS_NOTIFICATION_THROTTLE_SECONDS",
      10,
    );
  }

  /** The confirmed event, or null when there is nothing to apply. */
  async receive(
    body: Record<string, unknown>,
  ): Promise<BdappsNotificationEvent | null> {
    if (!this.enabled || !this.appId || !this.password) {
      throw new NotFoundException();
    }
    const hasPassword = body.password !== undefined && body.password !== null;
    if (
      !same(body.applicationId, this.appId) ||
      (hasPassword && !same(body.password, this.password))
    ) {
      this.logger.warn({ event: "bdapps_notification_rejected" });
      throw new ForbiddenException();
    }
    const { subscriberId } = body;
    if (!isBdappsSubscriberId(subscriberId)) return null;

    const client = this.redis.getClient();
    // The application id is no secret, so calls without the password may not
    // make us flood the carrier with status queries.
    if (!hasPassword) {
      const key = `kaj:bdapps:notify:unproven:${Math.floor(Date.now() / 60_000)}`;
      const count = await client.incr(key);
      if (count === 1) await client.expire(key, 120);
      if (count > UNPROVEN_PER_MINUTE) return null;
    }

    const postedStatus = text(body.status, 40) ?? "";
    const providerTimeStamp = text(body.timeStamp, 32);
    const eventId = digest(
      `${subscriberId}|${postedStatus.toUpperCase()}|${providerTimeStamp ?? ""}`,
    );
    const claimed = await client.set(
      `kaj:bdapps:notify:event:${eventId}`,
      "1",
      "EX",
      DEDUPE_SECONDS,
      "NX",
    );
    if (claimed !== "OK") return null;
    if (this.throttleSeconds > 0) {
      const free = await client.set(
        `kaj:bdapps:notify:subscriber:${digest(subscriberId)}`,
        "1",
        "EX",
        this.throttleSeconds,
        "NX",
      );
      if (free !== "OK") return null;
    }

    const live = await this.bdapps
      .post("status.php", { subscriberId })
      .catch(() => null);
    const status =
      live?.statusCode === "S1000"
        ? normalizeCarrierStatus(live.subscriptionStatus)
        : null;
    if (!status) {
      // The app's own status polling catches up later.
      this.logger.warn({ event: "bdapps_notification_unconfirmed" });
      return null;
    }
    return {
      frequency: text(body.frequency, 32),
      providerEventId: `bdapps-${eventId}`,
      providerTimeStamp,
      status: status === "UNREGISTERED" ? "UNSUBSCRIBED" : status,
      subscriberId,
    };
  }
}

function text(value: unknown, max: number): string | null {
  return (typeof value === "string" || typeof value === "number") &&
    value !== ""
    ? String(value).slice(0, max)
    : null;
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

function same(value: unknown, expected: string): boolean {
  if (typeof value !== "string") return false;
  const hashOf = (input: string) => createHash("sha256").update(input).digest();
  return timingSafeEqual(hashOf(value), hashOf(expected));
}
