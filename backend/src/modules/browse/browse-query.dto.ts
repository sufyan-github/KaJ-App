import { IsOptional, IsUUID, Max } from "class-validator";

import { CursorQueryDto } from "../../common/api/cursor-query.dto";

export class BrowseJobsQueryDto extends CursorQueryDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Max(30)
  declare limit?: number;
}
