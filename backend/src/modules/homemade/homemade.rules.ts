import { HomemadeOrderStatus } from "@prisma/client";

import { DHAKA_OFFSET_MS, dhakaDay } from "../../common/time/dhaka";

export type OrderSide = "BUYER" | "SELLER";
export type OrderAction =
  | "OFFER"
  | "AGREE"
  | "DECLINE"
  | "CANCEL"
  | "READY"
  | "RECEIVED"
  | "HANDED_OVER"
  | "REVIEW";

/** Orders still going on. */
export const OPEN_ORDERS: HomemadeOrderStatus[] = [
  HomemadeOrderStatus.REQUESTED,
  HomemadeOrderStatus.OFFERED,
  HomemadeOrderStatus.CONFIRMED,
  HomemadeOrderStatus.READY,
];

/** Orders both sides said yes to. */
export const AGREED_ORDERS: HomemadeOrderStatus[] = [
  HomemadeOrderStatus.CONFIRMED,
  HomemadeOrderStatus.READY,
  HomemadeOrderStatus.RECEIVED,
];

/** A silent buyer cannot keep an order open: after this the seller may close it. */
export const SILENT_BUYER_DAYS = 3;
const DAY_MS = 86_400_000;

export interface OrderState {
  status: HomemadeOrderStatus;
  readyAt: Date | null;
  reviewed: boolean;
}

/** What this side may do with an order now. */
export function orderActions(
  order: OrderState,
  side: OrderSide,
  now: Date,
): OrderAction[] {
  const seller = side === "SELLER";
  switch (order.status) {
    case "REQUESTED":
      return seller ? ["OFFER", "DECLINE"] : ["CANCEL"];
    case "OFFERED":
      // The seller can still change the offer the buyer has not agreed to.
      return seller ? ["OFFER", "CANCEL"] : ["AGREE", "CANCEL"];
    case "CONFIRMED":
      return seller ? ["READY", "CANCEL"] : ["RECEIVED", "CANCEL"];
    case "READY":
      if (!seller) return ["RECEIVED", "CANCEL"];
      return order.readyAt &&
        now.getTime() - order.readyAt.getTime() >= SILENT_BUYER_DAYS * DAY_MS
        ? ["HANDED_OVER", "CANCEL"]
        : ["CANCEL"];
    case "RECEIVED":
      return !seller && !order.reviewed ? ["REVIEW"] : [];
    default:
      return [];
  }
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
