import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { APP_NOTICE_KEY, activeNotice } from "./app-notice";

/** The home notice an administrator writes in the console. */
@ApiTags("app")
@Controller("app")
export class AppNoticeController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get("notice")
  @Policy(Policies.public())
  async notice() {
    const setting = await this.prisma.configSetting.findUnique({
      where: { key: APP_NOTICE_KEY },
      select: { value_json: true },
    });
    return { notice: activeNotice(setting?.value_json, this.clock.now()) };
  }
}
