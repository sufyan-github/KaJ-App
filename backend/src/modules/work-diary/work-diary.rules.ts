const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** The calendar day in Bangladesh, `2026-12-24`. */
export function dhakaDay(at: Date): string {
  return new Date(at.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

export function previousMonth(month: string): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
}

/**
 * A month as calendar days (for `work_date`) and as instants (for cash
 * recorded in the app, which is a timestamp). `to` is not included.
 */
export function monthRange(month: string) {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const from = new Date(Date.UTC(year, number - 1, 1));
  const to = new Date(Date.UTC(year, number, 1));
  return {
    days: { gte: from, lt: to },
    instants: {
      gte: new Date(from.getTime() - DHAKA_OFFSET_MS),
      lt: new Date(to.getTime() - DHAKA_OFFSET_MS),
    },
  };
}

/** A real date, not after tomorrow: the phone's clock may run ahead. */
export function isWritableDay(day: string, now: Date): boolean {
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(day))
    return false;
  return day <= dhakaDay(new Date(now.getTime() + 86_400_000));
}

export interface DiaryAmounts {
  workDate: string;
  amount: bigint;
  received: bigint;
  expense: bigint;
  minutes: number;
  overtime: number;
}

export function diaryTotals(items: readonly DiaryAmounts[]) {
  const sum = (pick: (item: DiaryAmounts) => bigint) =>
    items.reduce((total, item) => total + pick(item), 0n);
  const amount = sum((item) => item.amount);
  const received = sum((item) => item.received);
  const expense = sum((item) => item.expense);
  return {
    days: new Set(items.map((item) => item.workDate)).size,
    amountPoisha: amount.toString(),
    receivedPoisha: received.toString(),
    duePoisha: (amount - received).toString(),
    expensePoisha: expense.toString(),
    netPoisha: (amount - expense).toString(),
    minutesWorked: items.reduce((total, item) => total + item.minutes, 0),
    overtimeMinutes: items.reduce((total, item) => total + item.overtime, 0),
  };
}
