import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from "class-validator";
import { HomemadeFulfilment } from "@prisma/client";

import { CursorQueryDto } from "../../../common/api/cursor-query.dto";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;
/** Whole poisha as text, 1 taka to 10 lakh taka. */
const POISHA = /^[1-9]\d{2,8}$/u;
const DAY = /^\d{4}-\d{2}-\d{2}$/u;

export class HomemadeListQueryDto extends CursorQueryDto {
  @IsOptional()
  @IsUUID()
  kindId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  q?: string;
}

export class HomemadeOrdersQueryDto extends CursorQueryDto {
  @IsIn(["buying", "selling"])
  side!: "buying" | "selling";

  @IsOptional()
  @IsIn(["true"])
  open?: "true";
}

export class CreateHomemadeProductDto {
  @IsUUID()
  kindId!: string;

  /** The seller's own area when left out. */
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  title!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @Matches(POISHA)
  pricePoisha!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  unit!: string;

  @IsInt()
  @Min(1)
  @Max(90)
  daysNeeded!: number;

  @IsOptional()
  @ValidateIf((body: CreateHomemadeProductDto) => body.monthlyCapacity !== null)
  @IsInt()
  @Min(1)
  @Max(10_000)
  monthlyCapacity?: number | null;

  @IsBoolean()
  canPickup!: boolean;

  @IsBoolean()
  canDeliver!: boolean;

  /** Uploaded as HOMEMADE_PHOTO, in the order to show them. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  photoIds!: string[];
}

/** The whole product again, plus whether it is on offer. */
export class UpdateHomemadeProductDto extends CreateHomemadeProductDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SaveHomemadeShopDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  about?: string;

  @IsBoolean()
  womenBuyersOnly!: boolean;

  /** The last day without new orders; null takes orders again. */
  @IsOptional()
  @ValidateIf((body: SaveHomemadeShopDto) => body.pausedUntil !== null)
  @Matches(DAY)
  pausedUntil?: string | null;
}

export class CreateHomemadeOrderDto {
  @IsInt()
  @Min(1)
  @Max(10_000)
  quantity!: number;

  @Matches(DAY)
  neededBy!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  wishes?: string;

  /** Question id to answer; checked against the kind's questions. */
  @IsOptional()
  @IsObject()
  answers?: Record<string, unknown>;

  @IsIn(Object.values(HomemadeFulfilment))
  fulfilment!: HomemadeFulfilment;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  photoIds?: string[];
}

export class HomemadeOfferDto {
  @Matches(/^[1-9]\d{2,10}$/u)
  totalPoisha!: string;

  @Matches(DAY)
  readyBy!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** What the buyer saw when agreeing, so a changed offer is not agreed to. */
export class HomemadeAgreeDto {
  @Matches(/^[1-9]\d{2,10}$/u)
  totalPoisha!: string;

  @Matches(DAY)
  readyBy!: string;
}

export class HomemadeCloseDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class HomemadeReviewDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  review?: string;
}
