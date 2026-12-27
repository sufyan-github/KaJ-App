import { Inject, Injectable } from "@nestjs/common";
import { JobStatus, Prisma, WorkArrangement } from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDayStart } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { distanceMetres } from "../attendance/geofence";
import { AvailabilityService } from "../availability/availability.service";
import { ACTIVE_ACCOUNT } from "../safety/account-cascade";
import { UserBlocksService } from "../safety/user-blocks.service";
import { jobInclude, serializeJob } from "./jobs.service";
import { WORK_ONLY } from "./opportunity";

/** Areas whose centres are this close count as near, like the own area. */
const NEAR_KM = 3;
const NEAR_ITEMS = 3;
const FARTHER_ITEMS = 2;
/** Newest open jobs looked at; a city area has far fewer that fit. */
const MAX_JOBS = 200;

const include = {
  ...jobInclude,
  category: { select: { ...jobInclude.category.select, icon: true } },
  location: { select: { ...jobInclude.location.select, lat: true, lng: true } },
} satisfies Prisma.JobInclude;

type Centre = { lat: Prisma.Decimal | null; lng: Prisma.Decimal | null };

@Injectable()
export class TodayJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly blocks: UserBlocksService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async forWorker(userId: string) {
    const now = this.clock.now();
    const [profile, skills, hidden] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { user_id: userId },
        select: {
          primary_location: { select: { id: true, lat: true, lng: true } },
        },
      }),
      this.prisma.userSkill.findMany({
        where: { user_id: userId },
        select: { skill_id: true, skill: { select: { category_id: true } } },
      }),
      this.blocks.hiddenFrom(userId),
    ]);
    const area = profile?.primary_location ?? null;
    const jobs = await this.prisma.job.findMany({
      where: {
        ...WORK_ONLY,
        status: JobStatus.APPLICATIONS_OPEN,
        invite_only: false,
        deleted_at: null,
        poster_user_id: { notIn: [userId, ...hidden] },
        poster: ACTIVE_ACCOUNT,
        applications: { none: { worker_user_id: userId } },
        AND: [
          { OR: [{ expires_at: null }, { expires_at: { gt: now } }] },
          { OR: [{ starts_at: null }, { starts_at: { gt: now } }] },
          ...(skills.length > 0 ? [fitsSkills(skills)] : []),
        ],
      },
      include,
      orderBy: [{ published_at: "desc" }, { id: "desc" }],
      take: MAX_JOBS,
    });

    // "New" is anything since yesterday began: a job posted last evening is
    // still news this morning.
    const newSince = dhakaDayStart(now, 1);
    const placed = jobs.map((job) => ({
      job,
      isNew: job.published_at !== null && job.published_at >= newSince,
      distanceKm:
        // Online work is as near as any.
        job.work_arrangement === WorkArrangement.REMOTE ||
        (area && job.location_id === area.id)
          ? 0
          : kilometresBetween(area, job.location),
    }));
    const isNear = (km: number | null) => km !== null && km <= NEAR_KM;
    const near = placed.filter((item) => isNear(item.distanceKm));
    const farther = placed
      .filter((item) => !isNear(item.distanceKm))
      // Unknown distances last; equal ones keep newest first.
      .sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || 0,
      );

    const item = async ({
      job,
      isNew,
      distanceKm,
    }: (typeof placed)[number]) => ({
      ...serializeJob(job),
      isNew,
      distanceKm,
      fitsSkill: skills.length > 0,
      fitsTime:
        job.starts_at && job.ends_at
          ? (
              await this.availability.evaluate(
                userId,
                { startsAt: job.starts_at, endsAt: job.ends_at },
                1,
              )
            ).isAvailable
          : null,
    });
    return {
      hasArea: area !== null,
      near: {
        openCount: near.length,
        newCount: near.filter(({ isNew }) => isNew).length,
        items: await Promise.all(near.slice(0, NEAR_ITEMS).map(item)),
      },
      farther: {
        openCount: farther.length,
        items: await Promise.all(farther.slice(0, FARTHER_ITEMS).map(item)),
      },
    };
  }
}

/** Asks for one of the person's skills, or names none in their line of work. */
function fitsSkills(
  skills: readonly { skill_id: string; skill: { category_id: string } }[],
): Prisma.JobWhereInput {
  return {
    OR: [
      {
        skills: {
          some: { skill_id: { in: skills.map((item) => item.skill_id) } },
        },
      },
      {
        skills: { none: {} },
        category_id: {
          in: [...new Set(skills.map((item) => item.skill.category_id))],
        },
      },
    ],
  };
}

/**
 * Between the centres of two areas, to 0.1 km. Never from the job's own pin:
 * a distance from that would give the customer's address away.
 */
function kilometresBetween(
  from: Centre | null,
  to: Centre | null,
): number | null {
  if (!from?.lat || !from.lng || !to?.lat || !to.lng) return null;
  const metres = distanceMetres(
    { lat: Number(from.lat), lng: Number(from.lng) },
    { lat: Number(to.lat), lng: Number(to.lng) },
  );
  return Math.round(metres / 100) / 10;
}
