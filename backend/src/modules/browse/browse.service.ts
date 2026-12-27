import { Inject, Injectable } from "@nestjs/common";
import { JobStatus, Prisma } from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { FeatureSwitches } from "../feature-switches/feature-switches";
import { FeatureSwitchesService } from "../feature-switches/feature-switches.service";
import { WORK_ONLY } from "../jobs/opportunity";
import { ACTIVE_ACCOUNT } from "../safety/account-cascade";
import { BrowseJobsQueryDto } from "./browse-query.dto";
import { guestJob, guestJobSelect } from "./browse.projection";

const PAGE = 20;

/** What KAAJ shows before anyone signs up. */
@Injectable()
export class BrowseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly switches: FeatureSwitchesService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async jobs(query: BrowseJobsQueryDto) {
    const now = this.clock.now();
    const limit = query.limit ?? PAGE;
    const where = {
      ...WORK_ONLY,
      status: JobStatus.APPLICATIONS_OPEN,
      invite_only: false,
      deleted_at: null,
      poster: ACTIVE_ACCOUNT,
      category_id: query.categoryId,
      AND: [
        { OR: [{ expires_at: null }, { expires_at: { gt: now } }] },
        { OR: [{ starts_at: null }, { starts_at: { gt: now } }] },
      ],
    } satisfies Prisma.JobWhereInput;
    const [openCount, rows] = await Promise.all([
      this.prisma.job.count({ where }),
      this.prisma.job.findMany({
        where,
        select: guestJobSelect,
        orderBy: [{ published_at: "desc" }, { id: "desc" }],
        ...pageArgs({ limit, cursor: query.cursor }),
      }),
    ]);
    const { items, nextCursor } = pageResult(rows, limit);
    return { openCount, items: items.map(guestJob), nextCursor };
  }

  async courses() {
    if (!(await this.switches.isOn(FeatureSwitches.learn)))
      return { items: [] };
    return {
      items: await this.prisma.trainingCourse.findMany({
        where: { is_published: true },
        select: {
          id: true,
          title_bn: true,
          title_en: true,
          summary_bn: true,
          summary_en: true,
          minutes: true,
        },
        orderBy: [{ sort_order: "asc" }, { slug: "asc" }],
      }),
    };
  }
}
