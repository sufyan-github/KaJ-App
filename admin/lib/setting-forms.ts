/**
 * The settings the console edits, field by field. `scale` turns the stored
 * number into the shown one (feeBps 800 → 8 %). The ranges mirror
 * backend/src/modules/admin-ops/config-rules.ts, which has the last word.
 */
export type SettingField = {
  key: string;
  label: string;
  unit: string;
  scale: number;
  min: number;
  max: number;
  step: number;
  optional?: boolean;
  /** Text of this shape instead of a number; `unit` is an example of it. */
  text?: RegExp;
};

export type SettingForm = {
  key: string;
  name: string;
  note: string;
  /** Money and safety: the operator ticks that they understand. */
  risky: boolean;
  fields: readonly SettingField[];
};

const field = (
  key: string,
  label: string,
  unit: string,
  min: number,
  max: number,
  extra: Partial<SettingField> = {},
): SettingField => ({
  key,
  label,
  unit,
  min,
  max,
  scale: 1,
  step: 1,
  ...extra,
});
const weight = (key: string, label: string) =>
  field(key, label, "%", 0, 100, { scale: 100, step: 0.1 });

export const SETTING_FORMS: readonly SettingForm[] = [
  {
    key: "platform.fees",
    name: "Platform fee",
    note: "Applies to new contracts. Existing contracts do not change.",
    risky: true,
    fields: [
      field("feeBps", "Fee", "%", 0, 100, { scale: 0.01, step: 0.01 }),
      field("minFeePoisha", "Lowest fee", "BDT", 0, 100_000_000, {
        scale: 0.01,
        step: 0.01,
      }),
      field("maxFeePoisha", "Highest fee", "BDT", 0, 100_000_000, {
        scale: 0.01,
        step: 0.01,
        optional: true,
      }),
    ],
  },
  {
    key: "cancellation.policy",
    name: "Cancellation rules",
    note: "Applies to the next cancellation.",
    risky: true,
    fields: [
      field(
        "strikesBeforeSuspension",
        "Strikes before suspension",
        "times",
        1,
        20,
      ),
      field("strikeWindowDays", "Strikes are counted for", "days", 1, 365),
    ],
  },
  {
    key: "assignment.settings",
    name: "Hiring time limits",
    note: "Applies to new assignments.",
    risky: false,
    fields: [
      field(
        "confirmWindowMinutes",
        "Time for the worker to confirm",
        "min",
        1,
        10_080,
      ),
      field(
        "autoConfirmHours",
        "Finished work confirms itself after",
        "hours",
        1,
        720,
      ),
    ],
  },
  {
    key: "attendance.settings",
    name: "Check-in rules",
    note: "Applies at once while location check-in is on.",
    risky: false,
    fields: [
      field("geofenceRadiusM", "Distance from the work place", "m", 20, 5_000),
      field("checkinWindowMinutes", "Earliest check-in", "min", 5, 240),
      field("maxAccuracyM", "Weakest accepted GPS accuracy", "m", 5, 1_000),
      field(
        "maxOfflineSyncMinutes",
        "Offline check-in is accepted for",
        "min",
        0,
        120,
      ),
      field(
        "maxClockSkewSeconds",
        "Allowed phone clock difference",
        "sec",
        0,
        600,
      ),
    ],
  },
  {
    key: "subscription.target",
    name: "Subscription target",
    note: "The dashboard shows how much of it is reached. 0 means no target.",
    risky: false,
    fields: [field("monthlyTaka", "Money per month", "BDT", 0, 100_000_000)],
  },
  {
    key: "homemade.payment",
    name: "Advance for home-made orders",
    note: "Used only while its switch is on. Buyers see this number as KAAJ's own. Without a number no advance is asked.",
    risky: true,
    fields: [
      field("bkashNumber", "KAAJ's bKash number", "01XXXXXXXXX", 0, 0, {
        text: /^01[3-9]\d{8}$/u,
        optional: true,
      }),
      field("maxAdvancePercent", "Highest advance", "%", 0, 100),
      field(
        "sendFeeTaka",
        "Cost of sending the money on, paid by the buyer",
        "BDT",
        0,
        500,
      ),
    ],
  },
  {
    key: "matching.weights",
    name: "Worker matching",
    note: "Applies from the next search. A larger number counts more.",
    risky: false,
    fields: [
      weight("skill", "Skill"),
      weight("location", "Area"),
      weight("availability", "Availability"),
      weight("budget", "Budget"),
      weight("experience", "Experience"),
      weight("rating", "Rating"),
      weight("reliability", "Reliability"),
    ],
  },
];

/** 0.1 + 0.2 style noise never reaches the form or the API. */
const clean = (value: number) => Number(value.toFixed(6));

export function toFormValue(item: SettingField, stored: unknown): string {
  if (item.text) return typeof stored === "string" ? stored : "";
  return typeof stored === "number" ? String(clean(stored * item.scale)) : "";
}

export function fromFormValue(item: SettingField, shown: string) {
  if (item.text) return shown.trim();
  if (item.optional && shown.trim() === "") return null;
  return clean(Number(shown) / item.scale);
}

/** Whether the typed value may be saved. */
export function fieldIsValid(item: SettingField, shown: string): boolean {
  if (shown.trim() === "") return item.optional === true;
  if (item.text) return item.text.test(shown.trim());
  const value = Number(shown);
  if (!Number.isFinite(value) || value < item.min || value > item.max)
    return false;
  // Stored values are whole numbers, except the matching weights.
  return item.scale === 100 || Number.isInteger(clean(value / item.scale));
}
