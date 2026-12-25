import { Type } from "class-transformer";
import { JobType, PaymentModel, WorkArrangement } from "@prisma/client";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsIn,
  IsBoolean,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

import { CursorQueryDto } from "../../../common/api/cursor-query.dto";
import { RoundTo } from "../../../common/validation/round-to.decorator";

const MONEY_PATTERN = /^\d{1,15}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class JobScheduleDto {
  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @Matches(TIME_PATTERN)
  startTime!: string;

  @Matches(TIME_PATTERN)
  endTime!: string;
}

export class RecurrenceRuleDto {
  @IsIn(["DAILY", "WEEKLY"])
  frequency!: "DAILY" | "WEEKLY";

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  daysOfWeek?: number[];

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate!: string;

  @Matches(TIME_PATTERN)
  startTime!: string;

  @Matches(TIME_PATTERN)
  endTime!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  until?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  count?: number;

  @IsIn(["Asia/Dhaka"])
  timezone!: "Asia/Dhaka";
}

export class CreateJobDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  description!: string;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsUUID()
  subcategoryId?: string;

  /** P3.7: how the work is done (default ON_SITE). */
  @IsOptional()
  @IsEnum(WorkArrangement)
  workArrangement?: WorkArrangement;

  /** P3.7: the hours can be arranged around the worker. */
  @IsOptional()
  @IsBoolean()
  flexibleHours?: boolean;

  /** P2.3: post as a business you are an OWNER or MANAGER of. */
  @IsOptional()
  @IsUUID()
  businessProfileId?: string;

  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID(undefined, { each: true })
  skillIds!: string[];

  @IsEnum(JobType)
  jobType!: JobType;

  @IsEnum(PaymentModel)
  paymentModel!: PaymentModel;

  @IsOptional()
  @Matches(MONEY_PATTERN)
  budgetMinPoisha?: string;

  @IsOptional()
  @Matches(MONEY_PATTERN)
  budgetMaxPoisha?: string;

  @IsUUID()
  locationId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  areaLabel?: string;

  // Work-site pin for attendance geofencing. Send both or neither; when absent
  // the poster's saved profile location is used.
  @IsOptional()
  @RoundTo(6)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @RoundTo(6)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  /** Work without a slot: when it must be finished (see open-work.ts). */
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  /** Part-time work: the first day. */
  @IsOptional()
  @IsDateString()
  beginsAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  daysPerWeek?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  hoursPerDay?: number;

  /** University students can do it beside their studies. */
  @IsOptional()
  @IsBoolean()
  studentFriendly?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  workersRequired?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(62)
  @ValidateNested({ each: true })
  @Type(() => JobScheduleDto)
  schedules?: JobScheduleDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => RecurrenceRuleDto)
  recurrenceRule?: RecurrenceRuleDto;
}

export class UpdateJobSeriesDto {
  @ValidateNested()
  @Type(() => RecurrenceRuleDto)
  recurrenceRule!: RecurrenceRuleDto;
}

export class CancelOccurrenceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason!: string;
}

export class JobFeedQueryDto extends CursorQueryDto {
  @IsOptional()
  @IsIn(["all", "for-me"])
  scope?: "all" | "for-me";

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  skillId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsIn(["true", "false"])
  availableOnly?: "true" | "false";

  /** P3.7: one or more of ON_SITE, HOME_BASED, REMOTE, HYBRID (comma-separated). */
  @IsOptional()
  @Matches(
    /^(ON_SITE|HOME_BASED|REMOTE|HYBRID)(,(ON_SITE|HOME_BASED|REMOTE|HYBRID))*$/,
  )
  workArrangement?: string;

  @IsOptional()
  @IsIn(["true", "false"])
  flexibleHours?: "true" | "false";

  @IsOptional()
  @IsEnum(JobType)
  jobType?: JobType;

  @IsOptional()
  @IsIn(["true"])
  studentFriendly?: "true";

  /** P3.7: use my preferred arrangements and flexible-hours choice. */
  @IsOptional()
  @IsIn(["true", "false"])
  matchMyPreferences?: "true" | "false";

  /** W13: words to find in the title or description (2–100 characters). */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q?: string;
}

export class ApplyToJobDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;

  @IsOptional()
  @Matches(MONEY_PATTERN)
  proposedPricePoisha?: string;

  /** Required for work with a time slot; ignored for work without one. */
  @IsOptional()
  @IsDateString()
  proposedStartsAt?: string;

  @IsOptional()
  @IsDateString()
  proposedEndsAt?: string;
}

export class AcceptApplicationDto {
  @IsOptional()
  @Matches(MONEY_PATTERN)
  agreedPricePoisha?: string;
}

export class CreateBookingRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  description!: string;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsUUID()
  skillId?: string;

  @IsUUID()
  locationId!: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;

  @Matches(MONEY_PATTERN)
  offeredPricePoisha!: string;

  // Work-site pin for attendance geofencing. Send both or neither; when absent
  // the poster's saved profile location is used.
  @IsOptional()
  @RoundTo(6)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @RoundTo(6)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  /** "Book again": a finished job of this worker for the same customer. */
  @IsOptional()
  @IsUUID()
  repeatOfAssignmentId?: string;
}

export class CancelAssignmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  reasonCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsBoolean()
  confirmed?: boolean;
}
