import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

import { CursorQueryDto } from "../../../common/api/cursor-query.dto";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;
const trimEach = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? value.map((item: unknown) =>
        typeof item === "string" ? item.trim() : item,
      )
    : value;

export class HomemadeReasonDto {
  /** The typed operational reason, kept in the audit row. */
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}

export class HomemadeQuestionDto {
  /** Kept when a question is edited, so answers stay with it. */
  @Matches(/^[a-z0-9-]{1,40}$/u)
  id!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  labelBn!: string;

  @Transform(trim)
  @IsString()
  @MaxLength(80)
  labelEn!: string;

  @IsIn(["TEXT", "CHOICE"])
  type!: "TEXT" | "CHOICE";

  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(40, { each: true })
  options!: string[];

  @IsBoolean()
  required!: boolean;
}

export class HomemadeKindDto extends HomemadeReasonDto {
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
  @MaxLength(60)
  slug!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nameEn!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nameBn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string | null;

  @Transform(trimEach)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(20, { each: true })
  units!: string[];

  @IsArray()
  @ArrayMaxSize(6)
  @ArrayUnique((item: HomemadeQuestionDto) => item.id)
  @ValidateNested({ each: true })
  @Type(() => HomemadeQuestionDto)
  questions!: HomemadeQuestionDto[];

  @IsBoolean()
  isActive!: boolean;
}

export class HomemadeKindOrderDto extends HomemadeReasonDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

export class HomemadePaymentsQueryDto extends CursorQueryDto {
  /** CHECK: did the money come? SEND: to pay out or back. DONE: the rest. */
  @IsIn(["CHECK", "SEND", "DONE"])
  state!: "CHECK" | "SEND" | "DONE";
}

/** The id staff looked at: the buyer may have corrected it meanwhile. */
export class HomemadeVerifyDto {
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  trxId!: string;
}

export class HomemadeRejectDto extends HomemadeReasonDto {
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  trxId!: string;
}

export class HomemadeSentDto {
  @IsIn(["BUYER", "SELLER"])
  to!: "BUYER" | "SELLER";

  /** Of the transfer KAAJ made: a bKash id or a bank reference. */
  @Transform(trim)
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  reference!: string;
}

export class HomemadeSettleDto extends HomemadeReasonDto {
  @IsIn(["BUYER", "SELLER"])
  to!: "BUYER" | "SELLER";
}

export class AdminHomemadeQueryDto extends CursorQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  q?: string;

  @IsOptional()
  @IsIn(["VISIBLE", "HIDDEN"])
  status?: "VISIBLE" | "HIDDEN";
}
