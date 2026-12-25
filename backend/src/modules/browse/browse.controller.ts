import { Controller, Get, Header, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request } from "express";

import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { BrowseLimiter } from "./browse-limiter";
import { BrowseJobsQueryDto } from "./browse-query.dto";
import { BrowseService } from "./browse.service";

const CACHE = "public, max-age=60";

/** Reading without an account. Doing anything needs a sign-up. */
@ApiTags("browse")
@Controller("browse")
export class BrowseController {
  constructor(
    private readonly browse: BrowseService,
    private readonly limiter: BrowseLimiter,
  ) {}

  @Get("jobs")
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async jobs(@Query() query: BrowseJobsQueryDto, @Req() request: Request) {
    await this.limiter.consume(request);
    return this.browse.jobs(query);
  }

  @Get("courses")
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async courses(@Req() request: Request) {
    await this.limiter.consume(request);
    return this.browse.courses();
  }
}
