import { createHash, createHmac } from "node:crypto";

import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { compare, hash } from "bcryptjs";
import { OtpPurpose, RiskIdentityKind } from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import {
  SMS_PORT,
  SmsPort,
  SmsVerificationResult,
} from "../../infra/sms/sms.port";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import {
  accessTokenInvalidError,
  accountUnavailableError,
  deviceNotFoundError,
  invalidPhoneError,
  otpAlreadyUsedError,
  otpAttemptsExceededError,
  otpExpiredError,
  otpInvalidError,
  otpNotFoundError,
  otpRateLimitError,
  refreshInvalidError,
  refreshReuseError,
  unsupportedOperatorError,
  accountUsesPasswordError,
} from "./auth.errors";
import { AUTH_RATE_LIMITER, AuthRateLimiter } from "./auth-rate-limiter";
import {
  AUTH_REPOSITORY,
  AuthRepository,
  AuthSession,
  UpsertDeviceInput,
} from "./auth.repository";
import { AccessTokenClaims, AuthTokenService } from "./auth-token.service";
import { OTP_CODE_GENERATOR, OtpCodeGenerator } from "./otp-code.generator";
import { isRobiOrAirtelPhone, normalizeBangladeshPhone } from "./phone";

const OTP_BCRYPT_ROUNDS = 10;
const OTP_WINDOW_SECONDS = 3_600;
const OTP_PHONE_LIMIT = 5;
const OTP_IP_LIMIT = 20;

function localRiskHashSecret(): string {
  return createHash("sha256")
    .update("kaj:otp-risk-hash:local-development-only")
    .digest("hex");
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly maxOtpAttempts: number;
  private readonly otpCooldownSeconds: number;
  private readonly otpTtlSeconds: number;

  constructor(
    @Inject(AUTH_REPOSITORY) private readonly repository: AuthRepository,
    @Inject(AUTH_RATE_LIMITER) private readonly rateLimiter: AuthRateLimiter,
    @Inject(SMS_PORT) private readonly sms: SmsPort,
    @Inject(OTP_CODE_GENERATOR)
    private readonly otpCodeGenerator: OtpCodeGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly config: ConfigService,
    private readonly tokens: AuthTokenService,
    @Optional() private readonly subscriptions?: SubscriptionsService,
  ) {
    this.maxOtpAttempts = config.get<number>("OTP_MAX_ATTEMPTS", 5);
    this.otpCooldownSeconds = config.get<number>(
      "OTP_RESEND_COOLDOWN_SECONDS",
      60,
    );
    this.otpTtlSeconds = config.get<number>("OTP_TTL_SECONDS", 300);
  }

  async requestOtp(
    phone: string,
    ipAddress: string,
    purpose: OtpPurpose = "LOGIN",
  ): Promise<{ challengeId: string; expiresIn: number }> {
    const phoneE164 = normalizeBangladeshPhone(phone);
    if (!phoneE164) throw invalidPhoneError();
    if (!isRobiOrAirtelPhone(phoneE164)) throw unsupportedOperatorError();

    await this.consumeOtpIpLimit(ipAddress);
    // One code per account: it starts a paid subscription, so it is for
    // signing up. After that the person signs in with their password.
    // Being sent there is not an attempt, so it uses up nothing.
    if (
      purpose === "LOGIN" &&
      (await this.repository.signsInWithPassword(phoneE164))
    ) {
      throw accountUsesPasswordError();
    }
    await this.consumeOtpPhoneLimits(phoneE164);

    const code = this.otpCodeGenerator.generate();
    const codeHash = await hash(code, OTP_BCRYPT_ROUNDS);
    const expiresAt = new Date(
      this.clock.now().getTime() + this.otpTtlSeconds * 1_000,
    );
    const challenge = await this.repository.createOtpChallenge({
      purpose,
      codeHash,
      expiresAt,
      phoneE164,
    });
    try {
      await this.sms.sendOtp({
        challengeId: challenge.id,
        code,
        expiresInSeconds: this.otpTtlSeconds,
        phoneE164,
        renewSubscription: purpose === "ACCOUNT_RECOVERY",
      });
    } catch (error) {
      // No code went out: the short pause stays, the hourly count does not.
      await this.rateLimiter.refund({
        key: this.rateLimitKey(phoneE164),
        scope: "otp-phone",
      });
      throw error;
    }
    return { challengeId: challenge.id, expiresIn: this.otpTtlSeconds };
  }

  async verifyOtp(
    challengeId: string,
    code: string,
    deviceId: string,
    ipAddress = "unknown",
  ): Promise<TokenPair & { isNewUser: boolean }> {
    const challenge = await this.repository.findOtpChallenge(challengeId);
    if (!challenge) throw otpNotFoundError();
    if (challenge.purpose && challenge.purpose !== "LOGIN")
      throw otpNotFoundError();
    if (challenge.consumedAt) throw otpAlreadyUsedError();
    if (challenge.expiresAt.getTime() <= this.clock.now().getTime()) {
      throw otpExpiredError();
    }
    if (challenge.attempts >= this.maxOtpAttempts) {
      throw otpAttemptsExceededError();
    }

    const verification: SmsVerificationResult = this.sms.verifyOtp
      ? await this.sms.verifyOtp({
          challengeId: challenge.id,
          code,
          phoneE164: challenge.phoneE164,
        })
      : { valid: await compare(code, challenge.codeHash) };
    if (!verification.valid) {
      if (verification.failure === "expired") throw otpExpiredError();
      if (verification.failure === "attempts_exceeded") {
        await this.repository.incrementOtpAttempts(
          challenge.id,
          this.maxOtpAttempts,
        );
        throw otpAttemptsExceededError();
      }
      const counted = await this.repository.incrementOtpAttempts(
        challenge.id,
        this.maxOtpAttempts,
      );
      if (!counted) throw otpAttemptsExceededError();
      throw otpInvalidError();
    }

    const refresh = this.tokens.createRefreshToken(deviceId);
    const session = await this.repository.consumeChallengeAndCreateSession({
      challengeId: challenge.id,
      expectedAttempts: challenge.attempts,
      now: this.clock.now(),
      phoneE164: challenge.phoneE164,
      refreshToken: refresh.record,
      riskObservations: this.riskObservationsFor(
        challenge.phoneE164,
        deviceId,
        ipAddress,
      ),
    });
    if (!session) throw otpAlreadyUsedError();
    if (session.user.status !== "ACTIVE") {
      await this.repository.revokeRefreshFamily(
        refresh.record.familyId,
        this.clock.now(),
      );
      throw accountUnavailableError();
    }
    await this.applyCarrierVerification(
      session.user.id,
      challenge.phoneE164,
      verification,
    );

    return {
      accessToken: await this.tokens.createAccessToken(session.user, deviceId),
      isNewUser: session.isNewUser,
      refreshToken: refresh.token,
    };
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const current = await this.repository.findRefreshTokenByHash(
      this.tokens.hashRefreshToken(refreshToken),
    );
    if (!current) throw refreshInvalidError();
    if (current.revokedAt) {
      await this.repository.revokeRefreshFamily(
        current.familyId,
        this.clock.now(),
      );
      throw refreshReuseError();
    }
    if (
      current.expiresAt.getTime() <= this.clock.now().getTime() ||
      current.user.status !== "ACTIVE"
    ) {
      await this.repository.revokeRefreshFamily(
        current.familyId,
        this.clock.now(),
      );
      throw refreshInvalidError();
    }

    const next = this.tokens.createRefreshToken(
      current.deviceId,
      current.familyId,
    );
    const rotated = await this.repository.rotateRefreshToken({
      currentTokenId: current.id,
      nextToken: next.record,
      now: this.clock.now(),
    });
    if (!rotated) {
      await this.repository.revokeRefreshFamily(
        current.familyId,
        this.clock.now(),
      );
      throw refreshReuseError();
    }

    return {
      accessToken: await this.tokens.createAccessToken(
        current.user,
        current.deviceId,
      ),
      refreshToken: next.token,
    };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.repository.revokeRefreshTokenByHash(
      this.tokens.hashRefreshToken(refreshToken),
      this.clock.now(),
    );
  }

  async logoutAll(refreshToken: string): Promise<void> {
    const current = await this.repository.findRefreshTokenByHash(
      this.tokens.hashRefreshToken(refreshToken),
    );
    if (!current) return;
    await this.repository.revokeAllUserSessions(
      current.user.id,
      this.clock.now(),
    );
  }

  async getSession(claims: AccessTokenClaims): Promise<AuthSession> {
    const session = await this.repository.findSession(claims.sub);
    if (!session || session.user.status !== "ACTIVE") {
      throw accessTokenInvalidError();
    }
    return session;
  }

  async registerDevice(
    claims: AccessTokenClaims,
    input: Omit<UpsertDeviceInput, "deviceId" | "userId">,
  ): Promise<{ id: string }> {
    await this.repository.upsertDevice({
      ...input,
      deviceId: claims.deviceId,
      userId: claims.sub,
    });
    return { id: claims.deviceId };
  }

  async deleteDevice(
    claims: AccessTokenClaims,
    deviceId: string,
  ): Promise<void> {
    if (!(await this.repository.deleteDevice(deviceId, claims.sub))) {
      throw deviceNotFoundError();
    }
  }

  /**
   * Realtime entitlement after a carrier OTP: store the carrier subscriber id and
   * grant access. Best-effort: a failure here must never fail authentication.
   */
  async applyCarrierVerification(
    userId: string,
    phoneE164: string,
    verification: SmsVerificationResult,
  ): Promise<void> {
    if (!verification.carrier || !this.subscriptions) return;
    try {
      await this.subscriptions.onCarrierVerified(
        userId,
        phoneE164,
        verification.carrier,
      );
    } catch {
      this.logger.warn({ event: "bdapps_carrier_sync_failed", userId });
    }
  }

  private rateLimitKey(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }

  riskObservationsFor(phone: string, deviceId: string, ipAddress: string) {
    return [
      {
        kind: RiskIdentityKind.DEVICE,
        valueHash: this.riskHash("device", deviceId),
      },
      {
        kind: RiskIdentityKind.PHONE,
        valueHash: this.riskHash("phone", phone),
      },
      ...(ipAddress === "unknown"
        ? []
        : [
            {
              kind: RiskIdentityKind.IP,
              valueHash: this.riskHash("ip", ipAddress),
            },
          ]),
    ];
  }

  private riskHash(kind: string, value: string): string {
    const secret =
      this.config.get<string>("OTP_HASH_SECRET") || localRiskHashSecret();
    return createHmac("sha256", secret)
      .update(`${kind}:${value}`)
      .digest("hex");
  }

  /**
   * The per-number, per-IP and resend-cooldown limits of an OTP request.
   * Public so that flows answering for unknown numbers (password recovery)
   * apply exactly the same limits and can't be told apart by a 429.
   */
  async consumeOtpRequestLimits(phoneE164: string, ipAddress: string) {
    await this.consumeOtpIpLimit(ipAddress);
    await this.consumeOtpPhoneLimits(phoneE164);
  }

  private async consumeOtpIpLimit(ipAddress: string): Promise<void> {
    await this.enforceRateLimit(
      "otp-ip",
      this.rateLimitKey(ipAddress),
      OTP_IP_LIMIT,
      OTP_WINDOW_SECONDS,
    );
  }

  private async consumeOtpPhoneLimits(phoneE164: string): Promise<void> {
    // The pause first: asking again too soon must not use up the hour.
    if (this.otpCooldownSeconds > 0) {
      await this.enforceRateLimit(
        "otp-cooldown",
        this.rateLimitKey(phoneE164),
        1,
        this.otpCooldownSeconds,
      );
    }
    await this.enforceRateLimit(
      "otp-phone",
      this.rateLimitKey(phoneE164),
      OTP_PHONE_LIMIT,
      OTP_WINDOW_SECONDS,
    );
  }

  private async enforceRateLimit(
    scope: "otp-cooldown" | "otp-ip" | "otp-phone",
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<void> {
    const result = await this.rateLimiter.consume({
      key,
      limit,
      scope,
      windowSeconds,
    });
    if (!result.allowed) throw otpRateLimitError(result.retryAfterSeconds);
  }
}
