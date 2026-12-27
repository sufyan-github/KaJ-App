import { createHash } from "node:crypto";

/**
 * Every switch an administrator can use, and nothing else: a flag row without
 * an entry here is read by no code, so the admin API neither lists nor
 * changes it.
 */
export interface FeatureSwitchDefinition {
  key: string;
  group: "MONEY" | "WORK" | "COMMUNICATION" | "MODULES";
  /** What applies when the row is missing. */
  defaultOn: boolean;
  /**
   * Whether a percentage of people can get it. Off for features two people
   * use together (check-in, chat): half a conversation cannot work.
   */
  supportsRollout: boolean;
  /** Affects money, safety or everyone: the API asks for `confirm: true`. */
  needsConfirmation: boolean;
}

export const FeatureSwitches = {
  subscriptions: "subscriptions_enabled",
  planEntitlements: "module_entitlements_enabled",
  checkin: "checkin_enabled",
  recurringJobs: "recurring_jobs_enabled",
  featuredJobs: "featured_jobs_enabled",
  jobApproval: "job_approval_enabled",
  chat: "chat_enabled",
  disputes: "disputes_enabled",
  business: "business_module_enabled",
  learn: "learn_module_enabled",
  community: "community_module_enabled",
  ai: "ai_features_enabled",
  homemade: "homemade_enabled",
  homemadeAdvance: "homemade_advance_enabled",
} as const;

export type FeatureSwitchKey =
  (typeof FeatureSwitches)[keyof typeof FeatureSwitches];

const define = (
  key: FeatureSwitchKey,
  group: FeatureSwitchDefinition["group"],
  options: Partial<
    Pick<
      FeatureSwitchDefinition,
      "defaultOn" | "supportsRollout" | "needsConfirmation"
    >
  > = {},
): FeatureSwitchDefinition => ({
  key,
  group,
  defaultOn: false,
  supportsRollout: false,
  needsConfirmation: false,
  ...options,
});

export const FEATURE_SWITCHES: readonly FeatureSwitchDefinition[] = [
  define(FeatureSwitches.subscriptions, "MONEY", { needsConfirmation: true }),
  define(FeatureSwitches.planEntitlements, "MONEY", {
    needsConfirmation: true,
  }),
  // KAAJ takes the buyer's advance and passes it on.
  define(FeatureSwitches.homemadeAdvance, "MONEY", { needsConfirmation: true }),
  define(FeatureSwitches.checkin, "WORK", { needsConfirmation: true }),
  define(FeatureSwitches.recurringJobs, "WORK"),
  define(FeatureSwitches.featuredJobs, "WORK", { defaultOn: true }),
  // Every new post waits for staff, not only those of sensitive categories.
  define(FeatureSwitches.jobApproval, "WORK", { needsConfirmation: true }),
  define(FeatureSwitches.chat, "COMMUNICATION", {
    defaultOn: true,
    needsConfirmation: true,
  }),
  define(FeatureSwitches.disputes, "COMMUNICATION", {
    defaultOn: true,
    needsConfirmation: true,
  }),
  define(FeatureSwitches.business, "MODULES", {
    defaultOn: true,
    supportsRollout: true,
  }),
  define(FeatureSwitches.learn, "MODULES", {
    defaultOn: true,
    supportsRollout: true,
  }),
  define(FeatureSwitches.community, "MODULES", {
    defaultOn: true,
    supportsRollout: true,
  }),
  define(FeatureSwitches.ai, "MODULES", {
    defaultOn: true,
    supportsRollout: true,
  }),
  // Two people use it together, so it is on for all or for none.
  define(FeatureSwitches.homemade, "MODULES", { defaultOn: true }),
];

export const featureSwitch = (key: string) =>
  FEATURE_SWITCHES.find((item) => item.key === key);

/** 0–99, always the same for one person and one switch. */
export function rolloutBucket(key: string, userId: string): number {
  return (
    createHash("sha256").update(`${key}:${userId}`).digest().readUInt32BE(0) %
    100
  );
}

export interface FeatureFlagRow {
  is_enabled: boolean;
  rollout_percent: number;
}

/** Whether the switch is on for this person (or for everyone, without one). */
export function isSwitchOn(
  definition: FeatureSwitchDefinition,
  row: FeatureFlagRow | null | undefined,
  userId?: string,
): boolean {
  if (!row) return definition.defaultOn;
  if (!row.is_enabled) return false;
  if (row.rollout_percent >= 100) return true;
  if (!definition.supportsRollout || !userId) return false;
  return rolloutBucket(definition.key, userId) < row.rollout_percent;
}
