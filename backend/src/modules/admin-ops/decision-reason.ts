import { BadRequestException } from "@nestjs/common";

const SHORTEST = 3;

/** What the records keep for a decision: a refusal must say why. */
export function decisionReason(approved: boolean, reason?: string): string {
  const text = reason?.trim() ?? "";
  if (approved) return text || "Approved";
  if (text.length < SHORTEST)
    throw new BadRequestException({
      code: "REFUSAL_REASON_REQUIRED",
      field: "reason",
      message: "Say why: the person reads this reason.",
      messageKey: "error.admin.refusal_reason_required",
    });
  return text;
}
