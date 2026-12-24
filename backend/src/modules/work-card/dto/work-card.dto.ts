import { IsBoolean, IsOptional } from "class-validator";

export class UpdateWorkCardDto {
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  showPhoto?: boolean;
}
