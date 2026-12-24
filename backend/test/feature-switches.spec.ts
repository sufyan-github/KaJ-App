import { validateConfigValue } from "../src/modules/admin-ops/config-rules";
import { activeNotice } from "../src/modules/feature-switches/app-notice";
import {
  FEATURE_SWITCHES,
  featureSwitch,
  isSwitchOn,
} from "../src/modules/feature-switches/feature-switches";
import { globalFeeRule } from "../src/modules/payments/fee-resolver";

const row = (is_enabled: boolean, rollout_percent: number) => ({
  is_enabled,
  rollout_percent,
});

describe("feature switches", () => {
  const learn = featureSwitch("learn_module_enabled")!;
  const chat = featureSwitch("chat_enabled")!;

  it("has one entry per key and none for flags nothing reads", () => {
    const keys = FEATURE_SWITCHES.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain("payments_enabled");
    expect(keys).not.toContain("referral_enabled");
  });

  it("falls back to the default without a row", () => {
    expect(isSwitchOn(chat, null, "a")).toBe(true);
    expect(isSwitchOn(featureSwitch("checkin_enabled")!, null)).toBe(false);
  });

  it("gives a stable share of people a partial rollout", () => {
    const people = Array.from({ length: 2_000 }, (_, index) => `user-${index}`);
    const at = (percent: number) =>
      people.filter((id) => isSwitchOn(learn, row(true, percent), id));
    expect(at(30)).toEqual(at(30));
    expect(at(30).length).toBeGreaterThan(500);
    expect(at(30).length).toBeLessThan(700);
    // Raising the percentage never takes it away from someone.
    expect(at(60)).toEqual(expect.arrayContaining(at(30)));
  });

  it("never half-enables a switch two people share", () => {
    expect(isSwitchOn(chat, row(true, 99), "a")).toBe(false);
    expect(isSwitchOn(chat, row(true, 100), "a")).toBe(true);
    expect(isSwitchOn(chat, row(false, 100), "a")).toBe(false);
  });
});

describe("home notice", () => {
  const now = new Date("2026-12-24T00:00:00Z");
  const value = {
    enabled: true,
    titleBn: "ছুটি",
    titleEn: "",
    bodyBn: "বন্ধ",
    bodyEn: "",
    endsAt: null as string | null,
  };

  it("shows only while it is on and has not ended", () => {
    expect(activeNotice(value, now)).toMatchObject({ titleEn: "ছুটি" });
    expect(activeNotice({ ...value, enabled: false }, now)).toBeNull();
    expect(
      activeNotice({ ...value, endsAt: "2026-12-23T00:00:00Z" }, now),
    ).toBeNull();
    expect(activeNotice(null, now)).toBeNull();
  });

  it("needs a title while on, and refuses long or unknown text", () => {
    expect(validateConfigValue("app.notice", value)).toEqual([]);
    for (const bad of [
      { ...value, titleBn: " " },
      { ...value, titleBn: "x".repeat(61) },
      { ...value, endsAt: "soon" },
      { ...value, link: "https://example.com" },
    ])
      expect(validateConfigValue("app.notice", bad)).not.toEqual([]);
  });
});

describe("settings match what the API applies", () => {
  it("refuses check-in values the attendance service would ignore", () => {
    const value = {
      geofenceRadiusM: 300,
      checkinWindowMinutes: 60,
      maxAccuracyM: 100,
      maxOfflineSyncMinutes: 15,
      maxClockSkewSeconds: 120,
      consentVersion: "location-checkin-v1",
    };
    expect(validateConfigValue("attendance.settings", value)).toEqual([]);
    expect(
      validateConfigValue("attendance.settings", {
        ...value,
        checkinWindowMinutes: 0,
      }),
    ).not.toEqual([]);
  });

  it("reads the global fee from the setting", () => {
    expect(
      globalFeeRule(
        { feeBps: 600, minFeePoisha: 500, maxFeePoisha: null, payer: "split" },
        800,
      ),
    ).toEqual({
      feeBps: 600,
      minFeePoisha: 500n,
      maxFeePoisha: null,
      payer: "split",
      scopeKey: "GLOBAL:*",
    });
    expect(globalFeeRule(undefined, 800).feeBps).toBe(800);
  });
});
