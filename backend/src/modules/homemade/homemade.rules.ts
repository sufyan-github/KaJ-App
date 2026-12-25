import { HomemadeOrderStatus } from "@prisma/client";

import { DHAKA_OFFSET_MS, dhakaDay } from "../../common/time/dhaka";

export type OrderSide = "BUYER" | "SELLER";
export type OrderAction =
  | "OFFER"
  | "AGREE"
  | "DECLINE"
  | "CANCEL"
  | "PAY_ADVANCE"
  | "PAY_REST"
  | "START"
  | "READY"
  | "HAND_OVER"
  | "RECEIVED"
  | "PROBLEM"
  | "REVIEW";

/** Orders still going on. */
export const OPEN_ORDERS: HomemadeOrderStatus[] = [
  HomemadeOrderStatus.REQUESTED,
  HomemadeOrderStatus.OFFERED,
  HomemadeOrderStatus.AGREED,
  HomemadeOrderStatus.CONFIRMED,
  HomemadeOrderStatus.READY,
];

/** Orders the seller is to make, or has made. */
export const AGREED_ORDERS: HomemadeOrderStatus[] = [
  HomemadeOrderStatus.CONFIRMED,
  HomemadeOrderStatus.READY,
  HomemadeOrderStatus.RECEIVED,
];

/** After this without a word from the buyer, a handed-over order closes. */
export const SILENT_BUYER_DAYS = 3;
export const DAY_MS = 86_400_000;

export interface OrderState {
  status: HomemadeOrderStatus;
  reviewed: boolean;
  hasAdvance: boolean;
  started: boolean;
  handedOver: boolean;
  hasProblem: boolean;
  /** KAAJ is taking payments now. */
  canPay: boolean;
  /** Advances are on and the rest of the price is still to be paid to KAAJ. */
  canPayRest: boolean;
}

/** What this side may do with an order now. */
export function orderActions(
  order: OrderState,
  side: OrderSide,
): OrderAction[] {
  const seller = side === "SELLER";
  const rest: OrderAction[] = !seller && order.canPayRest ? ["PAY_REST"] : [];
  switch (order.status) {
    case "REQUESTED":
      return seller ? ["OFFER", "DECLINE"] : ["CANCEL"];
    case "OFFERED":
      // The seller can still change the offer the buyer has not agreed to.
      return seller ? ["OFFER", "CANCEL"] : ["AGREE", "CANCEL"];
    case "AGREED":
      return seller || !order.canPay ? ["CANCEL"] : ["PAY_ADVANCE", "CANCEL"];
    case "CONFIRMED":
      if (!seller) return ["RECEIVED", ...rest, "CANCEL"];
      return order.hasAdvance && !order.started
        ? ["START", "READY", "CANCEL"]
        : ["READY", "CANCEL"];
    case "READY":
      // Once it changed hands, neither side can simply walk away.
      if (order.hasProblem) return seller ? [] : ["RECEIVED"];
      if (order.handedOver)
        return seller ? [] : ["RECEIVED", ...rest, "PROBLEM"];
      return seller ? ["HAND_OVER", "CANCEL"] : ["RECEIVED", ...rest, "CANCEL"];
    case "RECEIVED":
      return !seller && !order.reviewed ? ["REVIEW"] : [];
    default:
      return [];
  }
}

/** A share of the price in whole taka, rounded down; 0 means no advance. */
export function advanceOf(total: bigint, percent: number): bigint {
  if (percent <= 0) return 0n;
  return ((total * BigInt(percent)) / 10_000n) * 100n;
}

/**
 * Whose the advance is when an order ends early. The seller keeps it only
 * when the buyer leaves after the work began and the seller was not late.
 */
export function advanceAfterCancel(input: {
  by: OrderSide | null;
  started: boolean;
  isReady: boolean;
  readyBy: string | null;
  today: string;
}): "BUYER" | "SELLER" {
  const late =
    !input.isReady && input.readyBy !== null && input.today > input.readyBy;
  return input.by === "BUYER" && (input.started || input.isReady) && !late
    ? "SELLER"
    : "BUYER";
}

export const PAYMENT_CONFIG_KEY = "homemade.payment";

export interface PaymentConfig {
  /** KAAJ's own number, shown to buyers as KAAJ's. */
  bkashNumber: string;
  maxAdvancePercent: number;
  sendFeeTaka: number;
}

export function paymentConfig(value: unknown): PaymentConfig {
  const saved = (
    typeof value === "object" && value !== null ? value : {}
  ) as Record<string, unknown>;
  const whole = (key: string, fallback: number) =>
    Number.isInteger(saved[key]) && (saved[key] as number) >= 0
      ? (saved[key] as number)
      : fallback;
  return {
    bkashNumber: typeof saved.bkashNumber === "string" ? saved.bkashNumber : "",
    maxAdvancePercent: Math.min(whole("maxAdvancePercent", 10), 100),
    sendFeeTaka: whole("sendFeeTaka", 0),
  };
}

export type KindQuestion = {
  id: string;
  labelBn: string;
  labelEn: string;
  type: "TEXT" | "CHOICE";
  options: string[];
  required: boolean;
};

export type OrderAnswer = {
  labelBn: string;
  labelEn: string;
  value: string;
};

/** The questions stored with a kind; anything malformed is left out. */
export function kindQuestions(value: unknown): KindQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): KindQuestion[] => {
    if (typeof item !== "object" || item === null) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.labelBn !== "string")
      return [];
    const options = Array.isArray(row.options)
      ? row.options.filter(
          (option): option is string => typeof option === "string",
        )
      : [];
    return [
      {
        id: row.id,
        labelBn: row.labelBn,
        labelEn:
          typeof row.labelEn === "string" && row.labelEn
            ? row.labelEn
            : row.labelBn,
        type: row.type === "CHOICE" && options.length ? "CHOICE" : "TEXT",
        options,
        required: row.required === true,
      },
    ];
  });
}

/**
 * The answers as they are kept with the order, with the question's words, so
 * a later change of the questions does not change an old order. Returns the
 * id of the first question that is unanswered or answered wrongly.
 */
export function checkAnswers(
  questions: readonly KindQuestion[],
  given: Readonly<Record<string, string>>,
): { answers: OrderAnswer[] } | { invalid: string } {
  const answers: OrderAnswer[] = [];
  for (const question of questions) {
    const value = (given[question.id] ?? "").trim();
    if (!value) {
      if (question.required) return { invalid: question.id };
      continue;
    }
    if (question.type === "CHOICE" && !question.options.includes(value))
      return { invalid: question.id };
    answers.push({
      labelBn: question.labelBn,
      labelEn: question.labelEn,
      value,
    });
  }
  return { answers };
}

/** The instants this Bangladesh month begins and ends. */
export function dhakaMonth(now: Date): { gte: Date; lt: Date } {
  const [year, month] = dhakaDay(now).split("-").map(Number) as [
    number,
    number,
  ];
  return {
    gte: new Date(Date.UTC(year, month - 1, 1) - DHAKA_OFFSET_MS),
    lt: new Date(Date.UTC(year, month, 1) - DHAKA_OFFSET_MS),
  };
}

/** `2027-01-20` as a real day from today on, at most `days` ahead. */
export function isComingDay(day: string, now: Date, days: number): boolean {
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(day))
    return false;
  return (
    day >= dhakaDay(now) &&
    day <= dhakaDay(new Date(now.getTime() + days * DAY_MS))
  );
}

export const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
export const asDay = (date: Date | null) =>
  date?.toISOString().slice(0, 10) ?? null;
