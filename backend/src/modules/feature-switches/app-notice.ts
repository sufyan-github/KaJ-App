export const APP_NOTICE_KEY = "app.notice";

export interface AppNotice {
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  endsAt: string | null;
}

/** The saved notice if it is on and has not ended, else null. */
export function activeNotice(value: unknown, now: Date): AppNotice | null {
  if (typeof value !== "object" || value === null) return null;
  const saved = value as Record<string, unknown>;
  if (saved.enabled !== true) return null;
  const text = (key: string) =>
    typeof saved[key] === "string" ? (saved[key] as string).trim() : "";
  const endsAt = typeof saved.endsAt === "string" ? saved.endsAt : null;
  if (endsAt && !(new Date(endsAt).getTime() > now.getTime())) return null;
  if (!text("titleBn")) return null;
  return {
    titleBn: text("titleBn"),
    titleEn: text("titleEn") || text("titleBn"),
    bodyBn: text("bodyBn"),
    bodyEn: text("bodyEn") || text("bodyBn"),
    endsAt,
  };
}
