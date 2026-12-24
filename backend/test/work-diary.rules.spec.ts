import { dhakaDay } from "../src/common/time/dhaka";
import {
  diaryTotals,
  isWritableDay,
  monthRange,
  previousMonth,
} from "../src/modules/work-diary/work-diary.rules";

describe("work diary rules", () => {
  it("uses the day in Bangladesh, not in UTC", () => {
    expect(dhakaDay(new Date("2026-12-31T17:59:59Z"))).toBe("2026-12-31");
    expect(dhakaDay(new Date("2026-12-31T18:00:00Z"))).toBe("2027-01-01");
  });

  it("steps back over a year end", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2026-12")).toBe("2026-11");
  });

  it("covers a whole month, as days and as Dhaka instants", () => {
    const { days, instants } = monthRange("2026-12");
    expect(days.gte.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(days.lt.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(instants.gte.toISOString()).toBe("2026-11-30T18:00:00.000Z");
    expect(instants.lt.toISOString()).toBe("2026-12-31T18:00:00.000Z");
  });

  it("refuses days that don't exist or are still to come", () => {
    const now = new Date("2026-12-24T10:00:00Z");
    expect(isWritableDay("2026-12-24", now)).toBe(true);
    expect(isWritableDay("2026-12-25", now)).toBe(true);
    expect(isWritableDay("2026-12-26", now)).toBe(false);
    expect(isWritableDay("2026-02-30", now)).toBe(false);
  });

  it("adds up a month and counts a day once", () => {
    const item = (workDate: string, amount: bigint, received: bigint) => ({
      workDate,
      amount,
      received,
      expense: 5_000n,
      minutes: 60,
      overtime: 30,
    });
    expect(
      diaryTotals([
        item("2026-12-01", 40_000n, 40_000n),
        item("2026-12-01", 60_000n, 10_000n),
        item("2026-12-02", 100_000n, 100_000n),
      ]),
    ).toEqual({
      days: 2,
      amountPoisha: "200000",
      receivedPoisha: "150000",
      duePoisha: "50000",
      expensePoisha: "15000",
      netPoisha: "185000",
      minutesWorked: 180,
      overtimeMinutes: 90,
    });
  });
});
