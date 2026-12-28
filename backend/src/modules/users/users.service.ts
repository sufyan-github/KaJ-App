import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Prisma, RoleMode, TrustLevel } from "@prisma/client";

import { PrismaService } from "../../infra/prisma/prisma.service";
import { CursorQueryDto } from "../../common/api/cursor-query.dto";
import { activateRoleMode } from "./role-modes";
import { ensureOwnedBusiness } from "../business/business-bootstrap";
import {
  cancelHomemadeOrders,
  cancelHostedSessions,
} from "../safety/account-cascade";
import { mentorErrors } from "../mentors/mentor.errors";
import { UpdatePrivacyDto } from "./dto/update-privacy.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { UpdateWorkerProfileDto } from "./dto/update-worker-profile.dto";
import { WorkerSkillInputDto } from "./dto/update-worker-skills.dto";
import { validateWorkerSkillIds } from "./worker-skills.rules";
import { AuthTokenService } from "../auth/auth-token.service";
import { EngagementService } from "../safety/engagement.service";
import { UserBlocksService } from "../safety/user-blocks.service";
import { genderLocked } from "../safety/women-only";
import { hasTrust } from "../verification/trust-level";
import { visibleDisplayName } from "./public-profile.projection";
import { NotificationsService } from "../notifications/notifications.service";

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens?: AuthTokenService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async activateRole(userId: string, role: RoleMode, deviceId?: string) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.user.findUnique({
        where: { id: userId },
        select: {
          default_locale: true,
          profile: {
            select: { display_name: true, primary_location_id: true },
          },
          role_modes: true,
        },
      });
      if (!current) throw new NotFoundException();
      // MENTOR comes only from an approved mentor application; once granted
      // it can be the active mode like any other.
      if (role === RoleMode.MENTOR && !current.role_modes.includes(role))
        throw mentorErrors.approvalRequired();

      const roles = activateRoleMode(current.role_modes, role);
      await transaction.user.update({
        where: { id: userId },
        data: { active_role: role, role_modes: roles },
      });
      await transaction.profile.upsert({
        where: { user_id: userId },
        update: {},
        create: {
          user_id: userId,
          display_name: "",
          locale: current.default_locale,
          trust_level: "PHONE",
        },
      });
      if (role === RoleMode.WORKER) {
        await transaction.workerProfile.upsert({
          where: { user_id: userId },
          update: {},
          create: { user_id: userId },
        });
      }
      // P2.1: the business capability starts with a (private) business
      // profile to fill in, not a customer profile.
      const businessProfileId =
        role === RoleMode.BUSINESS
          ? await ensureOwnedBusiness(transaction, userId, {
              name: current.profile?.display_name ?? "",
              locationId: current.profile?.primary_location_id ?? null,
            })
          : null;
      if (role === RoleMode.CUSTOMER) {
        await transaction.customerProfile.upsert({
          where: { user_id: userId },
          update: {},
          create: { user_id: userId },
        });
      }

      return {
        activeRole: role,
        roles,
        home:
          role === RoleMode.WORKER
            ? "worker"
            : role === RoleMode.MENTOR
              ? "mentor"
              : "customer",
        onboardingRequired: !(current.profile?.display_name ?? "").trim(),
        ...(businessProfileId ? { businessProfileId } : {}),
      };
    });
    if (!this.tokens || !deviceId) return result;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone_e164: true,
        status: true,
        role_modes: true,
        active_role: true,
        is_admin: true,
        mobile_auth_version: true,
      },
    });
    if (!user?.phone_e164) throw new NotFoundException();
    const accessToken = await this.tokens.createAccessToken(
      {
        id: user.id,
        phoneE164: user.phone_e164,
        status: user.status,
        roles: user.role_modes,
        activeRole: user.active_role,
        isAdmin: user.is_admin,
        // Without this the token defaults to version 0 and is rejected for
        // anyone who has ever reset their password or signed out everywhere.
        mobileAuthVersion: user.mobile_auth_version,
      },
      deviceId,
    );
    return { ...result, accessToken };
  }

  async requestAccountDeletion(userId: string) {
    const [activePostedJobs, activeAssignments, openDisputes] =
      await Promise.all([
        this.prisma.job.count({
          where: {
            poster_user_id: userId,
            // DB-1: removed jobs and drafts don't count as active work.
            deleted_at: null,
            status: {
              notIn: [
                "DRAFT",
                "COMPLETED",
                "PAYMENT_RELEASED",
                "PAYMENT_RECORDED",
                "REVIEWED",
                "EXPIRED",
                "CANCELLED_BY_CUSTOMER",
                "CANCELLED_BY_WORKER",
              ],
            },
          },
        }),
        this.prisma.assignment.count({
          where: {
            status: { in: ["PENDING_CONFIRMATION", "CONFIRMED"] },
            OR: [
              { worker_user_id: userId },
              { job: { poster_user_id: userId } },
            ],
          },
        }),
        this.prisma.dispute.count({
          where: {
            status: { in: ["OPEN", "EVIDENCE", "UNDER_REVIEW"] },
            OR: [
              { assignment: { worker_user_id: userId } },
              { job: { poster_user_id: userId } },
            ],
          },
        }),
      ]);
    if (activePostedJobs > 0 || activeAssignments > 0 || openDisputes > 0) {
      throw new BadRequestException(
        "Resolve active work and disputes before deleting the account.",
      );
    }

    const requestedAt = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { status: "PENDING_DELETION", deleted_at: requestedAt },
      }),
      this.prisma.refreshToken.updateMany({
        where: { user_id: userId, revoked_at: null },
        data: { revoked_at: requestedAt },
      }),
      this.prisma.userDevice.updateMany({
        where: { user_id: userId },
        data: { fcm_token: null },
      }),
    ]);
    // DB-3: sessions they host that have not happened yet are cancelled.
    await cancelHostedSessions(
      this.prisma,
      userId,
      "The host is no longer available.",
      this.notifications,
    );
    await cancelHomemadeOrders(
      this.prisma,
      userId,
      "Account closed.",
      this.notifications,
    );
    return {
      status: "PENDING_DELETION",
      requestedAt: requestedAt.toISOString(),
    };
  }

  /**
   * Everything the app needs to restore a signed-in user's state on a new
   * install: profile, area, roles, worker details and skills.
   */
  async getOwnProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
      select: {
        id: true,
        role_modes: true,
        active_role: true,
        profile: {
          include: {
            primary_location: {
              select: {
                id: true,
                parent_id: true,
                type: true,
                name_en: true,
                name_bn: true,
              },
            },
          },
        },
        worker_profile: true,
      },
    });
    if (!user) throw new NotFoundException();
    const profile = user.profile;
    const worker = user.worker_profile;
    return {
      userId: user.id,
      roles: user.role_modes,
      activeRole: user.active_role,
      profile: profile
        ? {
            id: profile.id,
            displayName: profile.display_name,
            bio: profile.bio,
            gender: profile.gender,
            birthYear: profile.birth_year,
            primaryLocationId: profile.primary_location_id,
            primaryLocation: profile.primary_location
              ? {
                  id: profile.primary_location.id,
                  parentId: profile.primary_location.parent_id,
                  type: profile.primary_location.type,
                  nameEn: profile.primary_location.name_en,
                  nameBn: profile.primary_location.name_bn,
                }
              : null,
            trustLevel: profile.trust_level,
          }
        : null,
      worker: worker
        ? {
            headline: worker.headline,
            experienceYears: worker.experience_years,
            hourlyRatePoisha: worker.hourly_rate_poisha?.toString() ?? null,
            dailyRatePoisha: worker.daily_rate_poisha?.toString() ?? null,
            monthlyRatePoisha: worker.monthly_rate_poisha?.toString() ?? null,
            serviceRadiusKm: worker.service_radius_km?.toString() ?? null,
            isAvailableNow: worker.is_available_now,
          }
        : null,
      skills: await this.loadWorkerSkills(userId),
    };
  }

  async updateProfile(userId: string, input: UpdateProfileDto) {
    // W16: a profile's area is an active area or thana, never the whole
    // city (the app's picker offers a thana for people who prefer not to be
    // more precise, but never the city alone).
    if (input.primaryLocationId) {
      const place = await this.prisma.location.count({
        where: {
          id: input.primaryLocationId,
          type: { in: ["AREA", "THANA"] },
          is_active: true,
        },
      });
      if (!place)
        throw new BadRequestException({
          code: "VALIDATION_FAILED",
          message: "Choose your area or thana, not the whole city.",
          messageKey: "error.validation.failed",
          field: "primaryLocationId",
        });
    }
    // API-9: after identity verification the gender is the verified one.
    if (input.gender !== undefined) {
      const current = await this.prisma.profile.findUnique({
        where: { user_id: userId },
        select: { gender: true, trust_level: true },
      });
      // R7 B1: locked after identity approval, also from empty (the gender
      // comes with the identity request; support corrects it).
      if (
        current &&
        current.gender !== input.gender &&
        hasTrust(current.trust_level, TrustLevel.IDENTITY)
      )
        throw genderLocked();
    }
    const profile = await this.prisma.profile.upsert({
      where: { user_id: userId },
      update: {
        display_name: input.displayName.trim(),
        bio: input.bio?.trim(),
        gender: input.gender,
        birth_year: input.birthYear,
        primary_location_id: input.primaryLocationId,
        lat: input.latitude,
        lng: input.longitude,
      },
      create: {
        user_id: userId,
        display_name: input.displayName.trim(),
        bio: input.bio?.trim(),
        gender: input.gender,
        birth_year: input.birthYear,
        primary_location_id: input.primaryLocationId,
        lat: input.latitude,
        lng: input.longitude,
        trust_level: "PHONE",
      },
    });
    return {
      id: profile.id,
      displayName: profile.display_name,
      bio: profile.bio,
      gender: profile.gender,
      birthYear: profile.birth_year,
      primaryLocationId: profile.primary_location_id,
      latitude: profile.lat?.toString() ?? null,
      longitude: profile.lng?.toString() ?? null,
      trustLevel: profile.trust_level,
    };
  }

  async getPrivacy(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { user_id: userId },
      select: privacySelect,
    });
    if (!profile) throw new NotFoundException();
    return serializePrivacy(profile);
  }

  async updatePrivacy(userId: string, input: UpdatePrivacyDto) {
    const profile = await this.prisma.profile
      .update({
        where: { user_id: userId },
        data: {
          photo_visibility: input.photoVisibility,
          show_full_name: input.showFullName,
          hide_precise_area: input.hidePreciseArea,
          allow_messages_from: input.allowMessagesFrom,
          discoverable: input.discoverable,
        },
        select: privacySelect,
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2025"
        )
          throw new NotFoundException();
        throw error;
      });
    return serializePrivacy(profile);
  }

  async getWorkerSkills(userId: string) {
    return this.loadWorkerSkills(userId);
  }

  async updateWorkerSkills(userId: string, inputs: WorkerSkillInputDto[]) {
    try {
      validateWorkerSkillIds(inputs.map((input) => input.skillId));
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }

    await this.prisma.$transaction(async (transaction) => {
      const skillIds = inputs.map((input) => input.skillId);
      const activeSkills = await transaction.skill.count({
        where: { id: { in: skillIds }, is_active: true },
      });
      if (activeSkills !== skillIds.length) {
        throw new BadRequestException("Every skill must be active and known.");
      }
      // Upsert instead of delete-and-recreate, so verification fields and
      // years on skills the worker keeps are not wiped by every save.
      await transaction.userSkill.deleteMany({
        where: { user_id: userId, skill_id: { notIn: skillIds } },
      });
      for (const input of inputs) {
        await transaction.userSkill.upsert({
          where: {
            user_id_skill_id: { user_id: userId, skill_id: input.skillId },
          },
          update: {
            level: input.level,
            ...(input.years === undefined ? {} : { years: input.years }),
            // An omitted flag keeps the worker's earlier answer.
            ...(input.hasPriorTraining === undefined
              ? {}
              : { has_prior_training: input.hasPriorTraining }),
          },
          create: {
            user_id: userId,
            skill_id: input.skillId,
            level: input.level,
            years: input.years,
            has_prior_training: input.hasPriorTraining ?? false,
          },
        });
      }
    });
    return this.loadWorkerSkills(userId);
  }

  async updateWorkerRates(userId: string, input: UpdateWorkerProfileDto) {
    const fields = {
      hourly_rate_poisha: input.hourlyRatePoisha,
      daily_rate_poisha: input.dailyRatePoisha,
      monthly_rate_poisha: input.monthlyRatePoisha,
      // P3.7: work preferences (the feed's "match my preferences").
      preferred_arrangements: input.preferredArrangements,
      prefers_flexible_hours: input.prefersFlexibleHours,
    };
    const profile = await this.prisma.workerProfile.upsert({
      where: { user_id: userId },
      update: fields,
      create: { user_id: userId, ...fields },
    });
    return {
      hourlyRatePoisha: profile.hourly_rate_poisha?.toString() ?? null,
      dailyRatePoisha: profile.daily_rate_poisha?.toString() ?? null,
      monthlyRatePoisha: profile.monthly_rate_poisha?.toString() ?? null,
      preferredArrangements: profile.preferred_arrangements,
      prefersFlexibleHours: profile.prefers_flexible_hours,
    };
  }

  /** R3: paged by the favourite's user id (limit, cursor; 100 default). */
  async favorites(userId: string, query: CursorQueryDto = {}) {
    const limit = query.limit ?? 100;
    const engagement = new EngagementService(this.prisma);
    // W6 (D-9): nobody in a block with you; nobody who left the directory
    // unless you already deal with them (the public-profile rule).
    const hidden = await new UserBlocksService(this.prisma).hiddenFrom(userId);
    const saved = await this.prisma.favorite.findMany({
      where: { user_id: userId, target_user_id: { notIn: hidden } },
      include: { target: { include: { profile: true, worker_profile: true } } },
      orderBy: [{ created_at: "desc" }, { target_user_id: "desc" }],
      take: limit + 1,
      ...(query.cursor
        ? {
            cursor: {
              user_id_target_user_id: {
                user_id: userId,
                target_user_id: query.cursor,
              },
            },
            skip: 1,
          }
        : {}),
    });
    const nextCursor =
      saved.length > limit ? saved[limit - 1]!.target_user_id : null;
    saved.splice(limit);
    const rows = [];
    for (const row of saved)
      if (
        row.target.profile?.discoverable !== false ||
        (await engagement.engaged(userId, row.target_user_id))
      )
        rows.push(row);
    // One name rule (R1): masked unless shown by choice or already hired.
    const hiredWith = await engagement.hiredWith(
      userId,
      rows.map((row) => row.target_user_id),
    );
    return {
      items: rows.map((row) => ({
        userId: row.target_user_id,
        displayName:
          visibleDisplayName(row.target.profile?.display_name ?? "", {
            showFullName: row.target.profile?.show_full_name ?? false,
            hired: hiredWith.has(row.target_user_id),
          }) || "কর্মী",
        ratingAverage: row.target.worker_profile?.rating_avg.toString() ?? "0",
        savedAt: row.created_at.toISOString(),
      })),
      nextCursor,
    };
  }

  async saveFavorite(userId: string, workerId: string) {
    if (userId === workerId)
      throw new BadRequestException("Cannot save yourself.");
    const worker = await this.prisma.user.findFirst({
      where: {
        id: workerId,
        worker_profile: { isNot: null },
        deleted_at: null,
      },
      select: { id: true, profile: { select: { discoverable: true } } },
    });
    if (!worker) throw new NotFoundException();
    // W6 (D-9): the same 404 a blocked or hidden public profile gives.
    if (await new UserBlocksService(this.prisma).between(userId, workerId))
      throw new NotFoundException();
    if (
      worker.profile?.discoverable === false &&
      !(await new EngagementService(this.prisma).engaged(userId, workerId))
    )
      throw new NotFoundException();
    await this.prisma.favorite.upsert({
      where: {
        user_id_target_user_id: { user_id: userId, target_user_id: workerId },
      },
      update: {},
      create: { user_id: userId, target_user_id: workerId },
    });
    return { saved: true, workerId };
  }

  async removeFavorite(userId: string, workerId: string) {
    await this.prisma.favorite.deleteMany({
      where: { user_id: userId, target_user_id: workerId },
    });
    return { saved: false, workerId };
  }

  private async loadWorkerSkills(userId: string) {
    const rows = await this.prisma.userSkill.findMany({
      where: { user_id: userId },
      orderBy: { created_at: "asc" },
      include: {
        skill: {
          select: { id: true, slug: true, name_en: true, name_bn: true },
        },
      },
    });
    return rows.map((row) => ({
      skillId: row.skill.id,
      slug: row.skill.slug,
      nameEn: row.skill.name_en,
      nameBn: row.skill.name_bn,
      level: row.level,
      years: row.years?.toString() ?? null,
      isVerified: row.is_verified,
      hasPriorTraining: row.has_prior_training,
    }));
  }
}

const privacySelect = {
  photo_visibility: true,
  show_full_name: true,
  hide_precise_area: true,
  allow_messages_from: true,
  discoverable: true,
} satisfies Prisma.ProfileSelect;

function serializePrivacy(
  profile: Prisma.ProfileGetPayload<{ select: typeof privacySelect }>,
) {
  return {
    photoVisibility: profile.photo_visibility,
    showFullName: profile.show_full_name,
    hidePreciseArea: profile.hide_precise_area,
    allowMessagesFrom: profile.allow_messages_from,
    discoverable: profile.discoverable,
  };
}
