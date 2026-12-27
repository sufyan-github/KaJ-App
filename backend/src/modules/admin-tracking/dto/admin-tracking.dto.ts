import { IsBoolean, IsIn, IsOptional } from "class-validator";

import {
  DecisionReasonDto,
  PageQueryDto,
} from "../../admin-ops/dto/admin-ops.dto";

export const BOOKING_STATES = [
  "all",
  "waiting",
  "confirmed",
  "refused",
  "done",
] as const;
export const ORDER_STATES = [
  "all",
  "problem",
  "open",
  "done",
  "cancelled",
] as const;
export const REVIEW_STATES = ["all", "low", "hidden"] as const;
/** Reviews of jobs and sessions, or of home-made orders. */
export const REVIEW_SOURCES = ["work", "homemade"] as const;

export class BookingQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(BOOKING_STATES)
  state: (typeof BOOKING_STATES)[number] = "all";
}

export class OrderQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(ORDER_STATES)
  state: (typeof ORDER_STATES)[number] = "all";
}

export class ReviewQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(REVIEW_STATES)
  state: (typeof REVIEW_STATES)[number] = "all";

  @IsOptional()
  @IsIn(REVIEW_SOURCES)
  source: (typeof REVIEW_SOURCES)[number] = "work";
}

export class ReviewVisibilityDto extends DecisionReasonDto {
  @IsBoolean()
  visible!: boolean;

  @IsIn(REVIEW_SOURCES)
  source!: (typeof REVIEW_SOURCES)[number];
}
