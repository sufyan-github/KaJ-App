import { z } from "zod";

const environmentSchema = z
  .object({
    API_BASE_URL: z.url().default("http://localhost:3000"),
    // P4 AI Opportunity Intelligence. Off by default; with it on but no
    // ANTHROPIC_API_KEY the API still boots and AI routes answer 503
    // AI_DISABLED. The key is a secret: set it only in the host's env.
    AI_ENABLED: z.enum(["true", "false"]).default("false"),
    ANTHROPIC_API_KEY: z.string().trim().default(""),
    AI_MODEL: z.string().trim().min(1).default("claude-sonnet-5-5"),
    AI_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(5_000)
      .max(300_000)
      .default(60_000),
    AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
    AI_DAILY_LIMIT_IDEA_ANALYSIS: z.coerce
      .number()
      .int()
      .min(0)
      .max(100)
      .default(3),
    AI_DAILY_LIMIT_SUGGESTIONS: z.coerce
      .number()
      .int()
      .min(0)
      .max(100)
      .default(10),
    AI_DAILY_LIMIT_GROWTH_TIPS: z.coerce
      .number()
      .int()
      .min(0)
      .max(100)
      .default(5),
    // Cost backstop: model calls per Asia/Dhaka day across all users.
    AI_GLOBAL_DAILY_LIMIT: z.coerce.number().int().min(0).default(2_000),
    ADMIN_SESSION_SECRET: z.string().default(""),
    ADMIN_TOTP_ENCRYPTION_KEY: z.string().default(""),
    // "gateway": through the PHP gateway. "direct": this API calls BDApps itself,
    // so BDApps must allow-list this server's outbound IP addresses.
    BDAPPS_CONNECTION: z.enum(["gateway", "direct"]).default("gateway"),
    BDAPPS_API_BASE: z.url().default("https://developer.bdapps.com"),
    BDAPPS_APP_ID: z.string().trim().default(""),
    BDAPPS_PASSWORD: z.string().default(""),
    BDAPPS_APP_HASH: z.string().trim().default(""),
    BDAPPS_APP_CODE: z.string().trim().min(1).default("app.kaaj.mobile"),
    BDAPPS_SMS_SOURCE_ADDRESS: z.string().trim().default(""),
    BDAPPS_NOTIFICATION_THROTTLE_SECONDS: z.coerce
      .number()
      .int()
      .min(0)
      .max(3_600)
      .default(10),
    BDAPPS_GATEWAY_URL: z.union([z.literal(""), z.url()]).default(""),
    BDAPPS_INTERNAL_API_KEY: z.string().default(""),
    BDAPPS_PLAN_CODE: z.string().trim().min(1).default("bdapps-daily"),
    BDAPPS_SHORT_CODE: z
      .string()
      .regex(/^\d{3,8}$/)
      .default("21213"),
    BDAPPS_SMS_KEYWORD: z.string().trim().min(1).max(40).default("STOP kaaj"),
    DATABASE_URL: z
      .string()
      .min(1)
      .default("postgresql://kaj:kaj_local_only@localhost:5432/kaj"),
    DEFAULT_LOCALE: z.enum(["bn", "en"]).default("bn"),
    DEFAULT_TIMEZONE: z.literal("Asia/Dhaka").default("Asia/Dhaka"),
    FCM_SERVICE_ACCOUNT_JSON_PATH: z.string().default(""),
    JWT_ACCESS_SECRET: z.string().default(""),
    JWT_ACCESS_TTL: z.string().min(1).default("15m"),
    JWT_REFRESH_SECRET: z.string().default(""),
    JWT_REFRESH_TTL: z.string().min(1).default("30d"),
    // Required: every production safeguard (long secrets, no console SMS,
    // no fixed OTP, no Swagger) is keyed on it, so a deploy that forgot it
    // used to run silently with development fallbacks.
    NODE_ENV: z.enum(["development", "test", "production"], {
      error: (issue) =>
        issue.input === undefined || issue.input === ""
          ? "must be set explicitly to development, test or production"
          : "must be development, test or production",
    }),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    OTP_FIXED_CODE: z
      .union([z.literal(""), z.string().regex(/^\d{6}$/)])
      .default(""),
    OTP_HASH_SECRET: z.string().default(""),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .nonnegative()
      .default(60),
    OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    PAYMENT_PROVIDER: z.literal("manual").default("manual"),
    PLATFORM_FEE_DEFAULT_BPS: z.coerce
      .number()
      .int()
      .min(0)
      .max(10_000)
      .default(800),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    // Number of reverse proxies in front of the API (Render: confirm the hop
    // count). 0 keeps Express's default and uses the socket address.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    // The website people know, e.g. https://example.com. Work card QR codes
    // point to <this>/card/<code>, so it must forward /card/ to the API. When
    // unset they point to the API itself.
    PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }).optional(),
    // "false" on every instance except one when the API runs on several.
    RUN_SCHEDULERS: z.enum(["true", "false"]).default("true"),
    REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
    // "true" when more than one API instance serves the chat socket: socket.io
    // then shares rooms and messages through Redis (REDIS_URL).
    SOCKET_REDIS_ADAPTER: z.enum(["true", "false"]).default("false"),
    S3_BUCKET: z.string().default("kaj-local"),
    S3_ENDPOINT: z.string().default("http://localhost:9000"),
    S3_KEY: z.string().default("kaj_minio"),
    S3_REGION: z.string().default("ap-south-1"),
    S3_SECRET: z.string().default("kaj_minio_local_only"),
    SENTRY_DSN: z.string().default(""),
    SMS_PROVIDER: z.enum(["console", "disabled", "bdapps"]).default("console"),
    OPERATOR_PROVIDER: z.enum(["pending", "bdapps"]).default("pending"),
    STORAGE_PROVIDER: z.literal("s3").default("s3"),
    PUSH_PROVIDER: z.literal("disabled").default("disabled"),
  })
  .superRefine((environment, context) => {
    const usesBdapps =
      environment.SMS_PROVIDER === "bdapps" ||
      environment.OPERATOR_PROVIDER === "bdapps";

    const direct = environment.BDAPPS_CONNECTION === "direct";

    if (usesBdapps && direct) {
      for (const key of [
        "BDAPPS_APP_ID",
        "BDAPPS_PASSWORD",
        "BDAPPS_APP_HASH",
      ] as const) {
        if (environment[key] === "") {
          context.addIssue({
            code: "custom",
            message: "is required when BDAPPS_CONNECTION is direct",
            path: [key],
          });
        }
      }
    } else if (usesBdapps) {
      if (environment.BDAPPS_GATEWAY_URL === "") {
        context.addIssue({
          code: "custom",
          message: "is required when a bdapps provider is enabled",
          path: ["BDAPPS_GATEWAY_URL"],
        });
      }
      if (environment.BDAPPS_INTERNAL_API_KEY.length < 32) {
        context.addIssue({
          code: "custom",
          message: "must contain at least 32 characters when bdapps is enabled",
          path: ["BDAPPS_INTERNAL_API_KEY"],
        });
      }
    }

    // Development fallback secrets are publicly derivable, so they are only
    // acceptable on a developer's own machine or in tests. Any other
    // non-production deployment (staging, previews) must set real secrets.
    const localOnly =
      environment.NODE_ENV === "test" || isLocalUrl(environment.API_BASE_URL);
    if (environment.NODE_ENV !== "production") {
      if (localOnly) return;
      for (const key of SESSION_SECRET_KEYS) {
        if (environment[key].length < 32) {
          context.addIssue({
            code: "custom",
            message:
              "must contain at least 32 characters outside local development",
            path: [key],
          });
        }
      }
      return;
    }

    for (const key of [
      "JWT_ACCESS_SECRET",
      "JWT_REFRESH_SECRET",
      "OTP_HASH_SECRET",
      "ADMIN_SESSION_SECRET",
      "ADMIN_TOTP_ENCRYPTION_KEY",
    ] as const) {
      if (environment[key].length < 32) {
        context.addIssue({
          code: "custom",
          message: "must contain at least 32 characters in production",
          path: [key],
        });
      }
    }
    if (environment.SMS_PROVIDER === "console") {
      context.addIssue({
        code: "custom",
        message: "console SMS is not allowed in production",
        path: ["SMS_PROVIDER"],
      });
    }
    const bdappsUrl = direct ? "BDAPPS_API_BASE" : "BDAPPS_GATEWAY_URL";
    if (usesBdapps && !environment[bdappsUrl].startsWith("https://")) {
      context.addIssue({
        code: "custom",
        message: "must use HTTPS in production",
        path: [bdappsUrl],
      });
    }
    if (environment.OTP_FIXED_CODE !== "") {
      context.addIssue({
        code: "custom",
        message: "fixed OTP is not allowed in production",
        path: ["OTP_FIXED_CODE"],
      });
    }
  });

export type Environment = z.infer<typeof environmentSchema>;

const SESSION_SECRET_KEYS = [
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "OTP_HASH_SECRET",
  "ADMIN_SESSION_SECRET",
  "ADMIN_TOTP_ENCRYPTION_KEY",
] as const;

function isLocalUrl(value: string) {
  try {
    const host = new URL(value).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

export function validateEnvironment(
  input: Record<string, unknown>,
): Environment {
  const result = environmentSchema.safeParse({
    ...input,
    // An empty value is as unset as a missing one.
    NODE_ENV: input.NODE_ENV === "" ? undefined : input.NODE_ENV,
  });

  if (!result.success) {
    const issues = result.error.issues
      .map(
        (issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`,
      )
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  return result.data;
}
