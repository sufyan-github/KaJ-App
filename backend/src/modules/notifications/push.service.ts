import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { Injectable, Logger } from "@nestjs/common";

import { PrismaService } from "../../infra/prisma/prisma.service";

const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TIMEOUT_MS = 10_000;

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Strings only: what the app needs to open the right page. */
  data: Record<string, string>;
}

/**
 * Notices on the phone while the app is closed, through Firebase Cloud
 * Messaging. Off until FCM_SERVICE_ACCOUNT_JSON_PATH names the key file; a
 * failure here never fails what the notice is about.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly account = readAccount(
    process.env.FCM_SERVICE_ACCOUNT_JSON_PATH,
    this.logger,
  );
  private access?: { token: string; until: number };

  constructor(private readonly prisma: PrismaService) {}

  get isOn(): boolean {
    return this.account !== null;
  }

  /** To every phone this person is signed in on. */
  async send(
    userId: string,
    write: (language: string) => PushMessage,
  ): Promise<number> {
    if (!this.account) return 0;
    try {
      const [devices, profile] = await Promise.all([
        this.prisma.userDevice.findMany({
          where: {
            user_id: userId,
            fcm_token: { not: null },
            // Signed out there: that phone may be somebody else's now.
            refresh_tokens: {
              some: { revoked_at: null, expires_at: { gt: new Date() } },
            },
          },
          select: { id: true, fcm_token: true },
          orderBy: { last_seen_at: "desc" },
          take: 5,
        }),
        this.prisma.profile.findUnique({
          where: { user_id: userId },
          select: { locale: true },
        }),
      ]);
      if (devices.length === 0) return 0;
      const message = write(profile?.locale ?? "bn");
      const token = await this.accessToken(this.account);
      const sent = await Promise.all(
        devices.map((device) =>
          this.post(token, device.id, device.fcm_token!, message),
        ),
      );
      return sent.filter(Boolean).length;
    } catch (error) {
      this.logger.warn(
        `Push failed: ${error instanceof Error ? error.message : "unknown"}`,
      );
      return 0;
    }
  }

  private async post(
    access: string,
    deviceId: string,
    token: string,
    message: PushMessage,
  ): Promise<boolean> {
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${this.account!.project_id}/messages:send`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${access}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: message.title, body: message.body },
            data: message.data,
            android: {
              priority: "HIGH",
              // News of a booking is of no use days later.
              ttl: "86400s",
              notification: { channel_id: "kaaj_news", sound: "default" },
            },
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (response.ok) return true;
    const answer = await response.text();
    if (response.status === 404 || answer.includes("UNREGISTERED")) {
      // The app was removed from that phone.
      await this.prisma.userDevice.updateMany({
        where: { id: deviceId, fcm_token: token },
        data: { fcm_token: null },
      });
    } else {
      this.logger.warn(`Push refused with ${response.status}.`);
    }
    return false;
  }

  private async accessToken(account: ServiceAccount): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.access && this.access.until > now + 60) return this.access.token;
    const part = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({
      iss: account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = createSign("RSA-SHA256")
      .update(unsigned)
      .sign(account.private_key, "base64url");
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${unsigned}.${signature}`,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`sign-in answered ${response.status}`);
    const answer = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.access = {
      token: answer.access_token,
      until: now + answer.expires_in,
    };
    return answer.access_token;
  }
}

function readAccount(
  path: string | undefined,
  logger: Logger,
): ServiceAccount | null {
  if (!path) return null;
  try {
    const account = JSON.parse(
      readFileSync(path, "utf8"),
    ) as Partial<ServiceAccount>;
    if (account.project_id && account.client_email && account.private_key)
      return account as ServiceAccount;
  } catch {
    // Said below, without the content of the file.
  }
  logger.error("FCM_SERVICE_ACCOUNT_JSON_PATH is not a readable key file.");
  return null;
}
