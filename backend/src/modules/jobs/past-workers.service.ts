import { Inject, Injectable } from "@nestjs/common";
import {
  AssignmentStatus,
  PaymentModel,
  PhotoVisibility,
  RoleMode,
  TrustLevel,
} from "@prisma/client";

import { PrismaService } from "../../infra/prisma/prisma.service";
import { STORAGE_PORT, StoragePort } from "../../infra/storage/storage.port";
import { ACTIVE_ACCOUNT } from "../safety/account-cascade";
import { UserBlocksService } from "../safety/user-blocks.service";
import { WORK_ONLY } from "./opportunity";

const MAX_WORKERS = 10;

/**
 * Workers who finished a job for this person, each with their latest job, so
 * the app can fill in a repeat booking. Only people who can be booked now:
 * the booking route would refuse the others (assertWorkerEligible).
 */
@Injectable()
export class PastWorkersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: UserBlocksService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  async forCustomer(userId: string) {
    const hidden = await this.blocks.hiddenFrom(userId);
    const rows = await this.prisma.assignment.findMany({
      where: {
        status: AssignmentStatus.COMPLETED,
        worker_user_id: { notIn: [userId, ...hidden] },
        worker: {
          ...ACTIVE_ACCOUNT,
          reverification_required: false,
          role_modes: { has: RoleMode.WORKER },
          profile: {
            trust_level: { notIn: [TrustLevel.NONE, TrustLevel.PHONE] },
          },
        },
        job: {
          ...WORK_ONLY,
          poster_user_id: userId,
          // A business books through its own posts.
          business_profile_id: null,
          category: { is_active: true },
          location: { is_active: true },
        },
      },
      select: {
        id: true,
        worker_user_id: true,
        agreed_price_poisha: true,
        agreed_starts_at: true,
        agreed_ends_at: true,
        worker: {
          select: {
            profile: {
              select: {
                display_name: true,
                photo_key: true,
                photo_visibility: true,
              },
            },
          },
        },
        job: {
          select: {
            title: true,
            payment_model: true,
            completed_at: true,
            category: { select: { id: true, icon: true } },
            location: { select: { id: true, name_bn: true, name_en: true } },
            skills: { select: { skill_id: true }, take: 1 },
          },
        },
      },
      orderBy: [{ job: { completed_at: "desc" } }, { id: "desc" }],
      distinct: ["worker_user_id"],
      take: MAX_WORKERS,
    });
    return {
      items: await Promise.all(
        rows.map(async ({ job, worker, ...row }) => ({
          workerId: row.worker_user_id,
          // They worked together, so the full name shows (R1).
          displayName: worker.profile?.display_name.trim() || "কর্মী",
          photoUrl: await this.photo(worker.profile),
          lastJob: {
            assignmentId: row.id,
            title: job.title,
            categoryId: job.category.id,
            categoryIcon: job.category.icon,
            skillId: job.skills[0]?.skill_id ?? null,
            location: {
              id: job.location.id,
              nameBn: job.location.name_bn,
              nameEn: job.location.name_en,
            },
            // A booking has one fixed price; a rate per hour or day is not it.
            pricePoisha:
              job.payment_model === PaymentModel.FIXED ||
              job.payment_model === PaymentModel.NEGOTIABLE
                ? row.agreed_price_poisha.toString()
                : null,
            durationMinutes: minutesBetween(
              row.agreed_starts_at,
              row.agreed_ends_at,
            ),
            completedAt: job.completed_at?.toISOString() ?? null,
          },
        })),
      ),
    };
  }

  private async photo(
    profile: {
      photo_key: string | null;
      photo_visibility: PhotoVisibility | null;
    } | null,
  ) {
    if (
      !profile?.photo_key ||
      profile.photo_visibility === PhotoVisibility.NOBODY
    )
      return null;
    const { downloadUrl } = await this.storage.createDownloadUrl({
      key: profile.photo_key,
      expiresInSeconds: 5 * 60,
    });
    return downloadUrl;
  }
}

function minutesBetween(start: Date | null, end: Date | null): number | null {
  if (!start || !end) return null;
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  return minutes > 0 ? minutes : null;
}
