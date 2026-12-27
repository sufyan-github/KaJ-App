import { Type } from "class-transformer";
import { IsIn, IsOptional } from "class-validator";

/** 0 = since the beginning. */
export const PERIODS = [7, 30, 0] as const;
export const SIDES = ["worker", "customer"] as const;
export const JOURNEY_STEPS = [
  "tried",
  "chosen",
  "confirmed",
  "finished",
] as const;
export type Side = (typeof SIDES)[number];
export type JourneyStep = (typeof JOURNEY_STEPS)[number];

export class PeriodQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsIn(PERIODS)
  days: number = 30;
}

export class StoppedPeopleQueryDto extends PeriodQueryDto {
  @IsIn(SIDES)
  side!: Side;

  /** The step they did not take; "identity": chosen, but the NID is missing. */
  @IsIn([...JOURNEY_STEPS, "answered", "identity"])
  step!: JourneyStep | "answered" | "identity";
}

export class ShortageQueryDto {
  @IsOptional()
  @IsIn(["work", "area"])
  by: "work" | "area" = "work";
}
