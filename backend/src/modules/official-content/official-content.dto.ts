import { IsString, IsUUID, MaxLength, MinLength } from "class-validator";

import { CreateBusinessDto } from "../business/dto/business.dto";
import { CreateGroupDto } from "../community/dto/community.dto";
import { CreateSessionDto } from "../experts/dto/session.dto";
import { CreateJobDto } from "../jobs/dto/jobs.dto";
import { CreateLearningOpportunityDto } from "../learning/dto/learning.dto";

// The same fields and limits people have in the app, plus the audit reason.

export class OfficialJobDto extends CreateJobDto {
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}

export class OfficialLearningDto extends CreateLearningOpportunityDto {
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}

export class OfficialBusinessDto extends CreateBusinessDto {
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}

export class OfficialGroupDto extends CreateGroupDto {
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}

export class OfficialSessionDto extends CreateSessionDto {
  /** A group of the KAAJ team: the app shows events inside their group. */
  @IsUUID()
  groupId!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;
}
