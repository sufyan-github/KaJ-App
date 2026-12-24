export const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** The calendar day in Bangladesh, `2026-12-24`. */
export function dhakaDay(at: Date): string {
  return new Date(at.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant a Bangladesh day begins, `daysAgo` days before `at`. */
export function dhakaDayStart(at: Date, daysAgo = 0): Date {
  const midnight = new Date(`${dhakaDay(at)}T00:00:00Z`).getTime();
  return new Date(midnight - DHAKA_OFFSET_MS - daysAgo * 86_400_000);
}
