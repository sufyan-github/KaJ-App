import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request } from "express";

import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { BrowseLimiter } from "../browse/browse-limiter";
import { FeatureSwitches } from "../feature-switches/feature-switches";
import { FeatureSwitchesService } from "../feature-switches/feature-switches.service";
import { HomemadeListQueryDto } from "./dto/homemade.dto";
import { homemadeErrors } from "./homemade.errors";
import { HomemadeProductsService } from "./homemade-products.service";

const CACHE = "public, max-age=60";

/** Home-made products for someone without an account. */
@ApiTags("browse")
@Controller("browse/homemade")
export class HomemadeBrowseController {
  constructor(
    private readonly products: HomemadeProductsService,
    private readonly switches: FeatureSwitchesService,
    private readonly limiter: BrowseLimiter,
  ) {}

  @Get("kinds")
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async kinds(@Req() request: Request) {
    await this.limiter.consume(request);
    if (!(await this.isOn())) return { items: [] };
    return this.products.kinds();
  }

  @Get()
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async list(@Query() query: HomemadeListQueryDto, @Req() request: Request) {
    await this.limiter.consume(request);
    if (!(await this.isOn())) return { items: [], nextCursor: null };
    return this.products.list(null, query);
  }

  @Get(":id")
  @Policy(Policies.public())
  @Header("Cache-Control", CACHE)
  async get(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ) {
    await this.limiter.consume(request);
    if (!(await this.isOn())) throw homemadeErrors.notFound();
    return this.products.get(null, id);
  }

  private isOn() {
    return this.switches.isOn(FeatureSwitches.homemade);
  }
}
