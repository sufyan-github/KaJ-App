import { HttpStatus } from "@nestjs/common";

import { APP_NOTICE_KEY } from "../feature-switches/app-notice";
import { KajHttpException } from "../../common/errors/kaj-http.exception";

/**
 * R1 (A8): each config key has a shape; a value that does not fit is refused
 * before it is saved, previewed or restored. Problems are returned as
 * "field: rule" strings. A key without rules cannot be changed.
 */
type Rule = (value: unknown) => string | null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const integer =
  (min: number, max: number): Rule =>
  (value) =>
    Number.isInteger(value) &&
    (value as number) >= min &&
    (value as number) <= max
      ? null
      : `a whole number from ${min} to ${max}`;
const number =
  (min: number, max: number): Rule =>
  (value) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
      ? null
      : `a number from ${min} to ${max}`;
const oneOf =
  (...allowed: string[]): Rule =>
  (value) =>
    typeof value === "string" && allowed.includes(value)
      ? null
      : `one of ${allowed.join(", ")}`;
const text: Rule = (value) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 200
    ? null
    : "a non-empty text";
const nullable =
  (rule: Rule): Rule =>
  (value) =>
    value === null ? null : rule(value);
const optional =
  (rule: Rule): Rule =>
  (value) =>
    value === undefined ? null : rule(value);
/** May be empty. */
const shortText =
  (max: number): Rule =>
  (value) =>
    typeof value === "string" && value.length <= max
      ? null
      : `a text of up to ${max} characters`;
const textList: Rule = (value) =>
  Array.isArray(value) && value.every((item) => text(item) === null)
    ? null
    : "a list of texts";

const POISHA_MAX = 100_000_000_00;

function object(
  value: unknown,
  fields: Record<string, Rule>,
  prefix = "",
): string[] {
  if (!isRecord(value)) return [`${prefix || "value"}: an object`];
  const problems: string[] = [];
  for (const key of Object.keys(value))
    if (!(key in fields)) problems.push(`${prefix}${key}: not a known field`);
  for (const [key, rule] of Object.entries(fields)) {
    const problem = rule(value[key]);
    if (problem) problems.push(`${prefix}${key}: ${problem}`);
  }
  return problems;
}

const RULES: Record<string, (value: unknown) => string[]> = {
  "platform.fees": (value) => {
    const problems = object(value, {
      feeBps: integer(0, 10_000),
      minFeePoisha: integer(0, POISHA_MAX),
      maxFeePoisha: nullable(integer(0, POISHA_MAX)),
      payer: oneOf("worker", "customer", "split"),
      currency: oneOf("BDT"),
    });
    if (
      !problems.length &&
      isRecord(value) &&
      value.maxFeePoisha !== null &&
      (value.maxFeePoisha as number) < (value.minFeePoisha as number)
    )
      problems.push("maxFeePoisha: at least minFeePoisha");
    return problems;
  },
  "matching.weights": (value) => {
    const weight = number(0, 1);
    const problems = object(value, {
      skill: weight,
      location: weight,
      availability: weight,
      budget: weight,
      experience: weight,
      rating: weight,
      reliability: weight,
    });
    if (
      !problems.length &&
      isRecord(value) &&
      Object.values(value).every((item) => item === 0)
    )
      problems.push("value: at least one weight above 0");
    return problems;
  },
  "cancellation.policy": (value) => {
    const problems = object(value, {
      tiers: (tiers) =>
        Array.isArray(tiers) && tiers.length > 0 && tiers.length <= 10
          ? null
          : "a list of 1 to 10 tiers",
      emergencyReasonCodes: textList,
      emergencyBehaviour: text,
      strikesBeforeSuspension: integer(1, 20),
      strikeWindowDays: integer(1, 365),
    });
    if (isRecord(value) && Array.isArray(value.tiers)) {
      value.tiers.forEach((tier, index) =>
        problems.push(
          ...object(
            tier,
            {
              minHoursBefore: number(0, 24 * 30),
              customerPenalty: text,
              workerPenalty: text,
              refund: text,
            },
            `tiers[${index}].`,
          ),
        ),
      );
      if (
        value.tiers.length &&
        !value.tiers.some((tier) => isRecord(tier) && tier.minHoursBefore === 0)
      )
        problems.push("tiers: one tier with minHoursBefore 0");
    }
    return problems;
  },
  "assignment.settings": (value) =>
    object(value, {
      confirmWindowMinutes: integer(1, 7 * 24 * 60),
      autoConfirmHours: integer(1, 30 * 24),
    }),
  // The same limits AttendanceService applies: a value outside them used to
  // be saved here and then silently replaced by the default there.
  "attendance.settings": (value) =>
    object(value, {
      geofenceRadiusM: integer(20, 5_000),
      checkinWindowMinutes: integer(5, 240),
      maxAccuracyM: integer(5, 1_000),
      maxOfflineSyncMinutes: integer(0, 120),
      maxClockSkewSeconds: integer(0, 600),
      consentVersion: text,
      areaGeofenceRadiusM: optional(integer(100, 10_000)),
    }),
  // 0: no target.
  "subscription.target": (value) =>
    object(value, { monthlyTaka: integer(0, 100_000_000) }),
  "homemade.payment": (value) =>
    object(value, {
      bkashNumber: (item) =>
        typeof item === "string" && /^(?:01[3-9]\d{8})?$/u.test(item)
          ? null
          : "a bKash number such as 01XXXXXXXXX, or empty",
      maxAdvancePercent: integer(0, 100),
      sendFeeTaka: integer(0, 500),
    }),
  [APP_NOTICE_KEY]: (value) => {
    const problems = object(value, {
      enabled: (item) => (typeof item === "boolean" ? null : "true or false"),
      titleBn: shortText(60),
      titleEn: shortText(60),
      bodyBn: shortText(240),
      bodyEn: shortText(240),
      endsAt: nullable((item) =>
        typeof item === "string" && !Number.isNaN(Date.parse(item))
          ? null
          : "a date and time",
      ),
    });
    if (
      !problems.length &&
      isRecord(value) &&
      value.enabled &&
      !(value.titleBn as string).trim()
    )
      problems.push("titleBn: needed while the notice is on");
    return problems;
  },
};

export function validateConfigValue(key: string, value: unknown): string[] {
  const rules = RULES[key];
  if (!rules) return [`${key}: this setting has no rules and can't be changed`];
  return rules(value);
}

/** 400 CONFIG_INVALID with one detail per problem. */
export function assertValidConfig(key: string, value: unknown): void {
  const problems = validateConfigValue(key, value);
  if (!problems.length) return;
  throw new KajHttpException(
    {
      action: null,
      code: "CONFIG_INVALID",
      details: problems.map((problem) => {
        const [field, rule] = problem.split(": ");
        return { field: field!, rules: [rule ?? problem] };
      }),
      field: "value",
      message: `The value doesn't fit ${key}: ${problems.join("; ")}.`,
      messageKey: "error.admin.config_invalid",
      retryable: false,
    },
    HttpStatus.BAD_REQUEST,
  );
}
