import {
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";
import { Transform } from "class-transformer";

/** Tk 10,00,000: far above one day's work, low enough to catch a typo. */
const MAX_POISHA = 100_000_000;
const MINUTES_PER_DAY = 1440;

export class WorkDiaryMonthQueryDto {
  /** `2026-12`; the current month in Dhaka when left out. */
  @IsOptional()
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  month?: string;
}

export class SaveWorkDiaryEntryDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  workDate!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @Length(1, 80)
  title!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_POISHA)
  amountPoisha!: number;

  /** What has been paid so far, advance included. */
  @IsInt()
  @Min(0)
  @Max(MAX_POISHA)
  receivedPoisha!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POISHA)
  expensePoisha?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MINUTES_PER_DAY)
  minutesWorked?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MINUTES_PER_DAY)
  overtimeMinutes?: number;
}
