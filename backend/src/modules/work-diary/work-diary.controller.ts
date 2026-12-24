import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { UserRateLimit } from "../../common/rate-limit/user-rate-limit";
import { AccessTokenClaims } from "../auth/auth-token.service";
import {
  SubscriptionFeature,
  SubscriptionFeatures,
} from "../subscriptions/subscription-feature";
import {
  SaveWorkDiaryEntryDto,
  WorkDiaryMonthQueryDto,
} from "./dto/work-diary.dto";
import { WorkDiaryService } from "./work-diary.service";

/**
 * Only the owner ever sees a diary: there is no admin or public route.
 * Reading and deleting stay open without a subscription, so nobody has to
 * keep paying to reach their own records.
 */
@ApiTags("work-diary")
@Controller("me/work-diary")
export class WorkDiaryController {
  constructor(private readonly diary: WorkDiaryService) {}

  @Get()
  @Policy(Policies.authenticated())
  month(
    @CurrentUser() claims: AccessTokenClaims,
    @Query() query: WorkDiaryMonthQueryDto,
  ) {
    return this.diary.month(claims.sub, query.month);
  }

  @Put(":id")
  @UserRateLimit("work-diary-write")
  @Policy(Policies.authenticated())
  @SubscriptionFeature(SubscriptionFeatures.workDiary)
  save(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveWorkDiaryEntryDto,
  ) {
    return this.diary.save(claims.sub, id, body);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Policy(Policies.authenticated())
  async remove(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.diary.remove(claims.sub, id);
  }
}
