/** The cancellation tiers as plain numbers, for the form (and back). */
export type StoredTier = {
  minHoursBefore: number;
  customerPenalty: string;
  workerPenalty: string;
  refund: string;
};

export type TierForm = {
  hours: string;
  customerFee: string;
  workerPoints: string;
  workerStrike: boolean;
  refund: string;
};

const digits = (pattern: RegExp, value: string) =>
  value.match(pattern)?.[1] ?? "0";

export function tierToForm(tier: StoredTier): TierForm {
  return {
    hours: String(tier.minHoursBefore),
    customerFee: digits(/fee_(\d+)pct/u, tier.customerPenalty),
    workerPoints: digits(/reliability_-(\d+)/u, tier.workerPenalty),
    workerStrike: tier.workerPenalty.includes("strike"),
    refund:
      tier.refund === "full" ? "100" : digits(/partial_(\d+)/u, tier.refund),
  };
}

export function formToTier(form: TierForm, before: StoredTier): StoredTier {
  const fee = Number(form.customerFee);
  const points = Number(form.workerPoints);
  const refund = Number(form.refund);
  return {
    minHoursBefore: Number(form.hours),
    customerPenalty: fee
      ? `fee_${fee}pct`
      : // A warning without a fee is kept as it was.
        before.customerPenalty === "warning"
        ? "warning"
        : "none",
    workerPenalty:
      [
        ...(points ? [`reliability_-${points}`] : []),
        ...(form.workerStrike ? ["strike"] : []),
      ].join(",") || "none",
    refund:
      refund === 100 ? "full" : refund === 0 ? "none" : `partial_${refund}`,
  };
}
