import { DHAKA_OFFSET_MS } from "../../common/time/dhaka";

const MINUTE = 60_000;
const DAY = 24 * 60;
const MORNING = 8 * 60;
const NIGHT = 22 * 60;

const minuteOfDay = (at: number) =>
  Math.floor((at + DHAKA_OFFSET_MS) / MINUTE) % DAY;

/** From ten at night until eight in the morning nobody is hurried. */
export function isNight(at: Date): boolean {
  const minute = minuteOfDay(at.getTime());
  return minute < MORNING || minute >= NIGHT;
}

/**
 * The time somebody has to answer: `minutes` of daytime, so a request sent
 * late in the evening is answered the next morning, and never later than
 * the work itself begins.
 */
export function replyDeadline(
  from: Date,
  minutes: number,
  startsAt?: Date | null,
): Date {
  let at = from.getTime();
  let left = minutes;
  while (left > 0) {
    const minute = minuteOfDay(at);
    if (minute < MORNING || minute >= NIGHT) {
      at += ((MORNING - minute + DAY) % DAY) * MINUTE;
      continue;
    }
    const step = Math.min(left, NIGHT - minute);
    at += step * MINUTE;
    left -= step;
  }
  return startsAt && startsAt.getTime() < at ? startsAt : new Date(at);
}
