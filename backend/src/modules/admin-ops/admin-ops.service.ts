import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ConflictException,
  Optional,
} from "@nestjs/common";
import {
  AdminRole,
  ApplicationStatus,
  AssignmentStatus,
  BusinessStage,
  DisputeAppealStatus,
  DisputeDecision,
  DisputeStatus,
  JobActorType,
  JobStatus,
  LocationType,
  Notification,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  TrustLevel,
  UserStatus,
  VerificationKind,
  VerificationStatus,
} from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { assertMayActOnAccount } from "../admin-auth/staff-accounts";
import { assertValidConfig } from "./config-rules";
import { applyMentorDecision } from "../mentors/mentor-decision";
import { isWork } from "../jobs/opportunity";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { STORAGE_PORT, StoragePort } from "../../infra/storage/storage.port";
import { CLOCK, Clock } from "../../common/time/clock";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { decisionReason } from "./decision-reason";
import {
  ApplicationActionDto,
  AuditLogQueryDto,
  CampaignDto,
  CampaignSegmentDto,
  CampaignSendDto,
  CategoryDto,
  CategoryOrderDto,
  ConfigChangeDto,
  DisputeResolutionDto,
  FeatureJobDto,
  JobApprovalDto,
  FlagChangeDto,
  ForceTransitionDto,
  JobQueryDto,
  LocationDto,
  DisputeQueryDto,
  PageQueryDto,
  SkillDto,
  SkillQueryDto,
  UserActionDto,
  UserQueryDto,
  GenderCorrectionDto,
  VerificationDecisionDto,
  VerificationQueryDto,
} from "./dto/admin-ops.dto";
import {
  hasTrust,
  highestTrust,
  needsIdentityFirst,
  trustForVerification,
} from "../verification/trust-level";
import { CatalogService } from "../catalog/catalog.service";
import {
  adminForceTargets,
  JobStateMachine,
} from "../jobs/state-machine/job-state.machine";
import { LedgerService } from "../payments/ledger.service";
import { JobsService } from "../jobs/jobs.service";
import { PaymentsService } from "../payments/payments.service";
import { planDisputeAllocation } from "../disputes/dispute-ledger";
import { randomUUID } from "node:crypto";
import {
  FEATURE_SWITCHES,
  featureSwitch,
} from "../feature-switches/feature-switches";
import { isOfficialAccount } from "../official-content/official-account";
import { NotificationsService } from "../notifications/notifications.service";

/** Most rows one audit-log export returns. */
export const AUDIT_EXPORT_MAX_ROWS = 5_000;

/** Most recipients one campaign may reach (unchanged from the first version). */
const CAMPAIGN_AUDIENCE_CAP = 10_000;

/**
 * `notification_campaigns.status`. PARTIAL rows were written by the old
 * single-batch send and are left alone: resuming them days later would surprise
 * their recipients.
 */
export const CampaignStatus = {
  SENDING: "SENDING",
  COMPLETED: "COMPLETED",
} as const;

const TERMINAL_JOB_STATUSES: JobStatus[] = [
  JobStatus.REVIEWED,
  JobStatus.EXPIRED,
  JobStatus.CANCELLED_BY_CUSTOMER,
  JobStatus.CANCELLED_BY_WORKER,
];

@Injectable()
export class AdminOpsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly ledger: LedgerService,
    @Optional() private readonly payments?: PaymentsService,
    @Optional() private readonly catalog?: CatalogService,
    @Optional() private readonly jobsService?: JobsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private readonly states = new JobStateMachine();

  async overview(actor: AdminActor, context: AdminRequestContext) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const stuckBefore = new Date(Date.now() - 2 * 60 * 60_000);
    const [
      users,
      jobs,
      todayJobs,
      openDisputes,
      pendingVerification,
      stuckJobs,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deleted_at: null } }),
      this.prisma.job.count({ where: { deleted_at: null } }),
      this.prisma.job.count({ where: { created_at: { gte: today } } }),
      this.prisma.dispute.count({
        where: {
          status: {
            in: [
              DisputeStatus.OPEN,
              DisputeStatus.EVIDENCE,
              DisputeStatus.UNDER_REVIEW,
            ],
          },
        },
      }),
      this.prisma.verificationRequest.count({
        where: { status: VerificationStatus.PENDING },
      }),
      this.prisma.job.findMany({
        where: {
          deleted_at: null,
          status: { notIn: TERMINAL_JOB_STATUSES },
          updated_at: { lt: stuckBefore },
        },
        orderBy: { updated_at: "asc" },
        take: 10,
        select: { id: true, title: true, status: true, updated_at: true },
      }),
    ]);
    await this.audit(
      actor,
      "ADMIN_DASHBOARD_VIEWED",
      "DASHBOARD",
      null,
      null,
      null,
      context,
    );
    return {
      counts: {
        users,
        jobs,
        todayJobs,
        openDisputes,
        pendingVerification,
        stuckJobs: stuckJobs.length,
      },
      stuckJobs,
    };
  }

  async users(
    query: UserQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const where: Prisma.UserWhereInput = {
      // Someone who asked to delete their account has deleted_at set until the
      // purge; that filter is the one place where staff look for them.
      ...(query.status === UserStatus.PENDING_DELETION
        ? { deleted_at: { not: null }, purged_at: null }
        : { deleted_at: null }),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: "insensitive" } },
              { phone_e164: { contains: query.search } },
              {
                profile: {
                  display_name: { contains: query.search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        include: { profile: true, admin_credential: true },
        ...pageArgs(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    await this.audit(
      actor,
      "ADMIN_USERS_VIEWED",
      "USER",
      null,
      null,
      {
        filters: {
          limit: query.limit,
          search: query.search ?? null,
          status: query.status ?? null,
        },
      },
      context,
    );
    const page = pageResult(items, query.limit);
    return {
      total,
      nextCursor: page.nextCursor,
      items: page.items.map((user) => ({
        id: user.id,
        name: user.profile?.display_name ?? "Profile incomplete",
        email: user.email,
        phone: user.phone_e164,
        status: user.status,
        roles: user.role_modes,
        trustLevel: user.profile?.trust_level ?? TrustLevel.NONE,
        moderationLevel: user.moderation_level,
        restrictionEndsAt: user.restriction_ends_at,
        reverificationRequired: user.reverification_required,
        adminRole: user.admin_credential?.role ?? null,
        createdAt: user.created_at,
      })),
    };
  }

  async userAction(
    id: string,
    input: UserActionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    if (id === actor.userId)
      throw new ConflictException("Admins cannot moderate their own account.");
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException();
    await assertMayActOnAccount(this.prisma, actor, id);
    if (input.status !== UserStatus.ACTIVE) {
      throw new ConflictException(
        "Use the progressive moderation endpoint for warnings, restrictions, suspensions, and bans.",
      );
    }
    if (user.reverification_required) {
      throw new ConflictException(
        "Required identity re-verification must be approved before restoration.",
      );
    }
    if (user.status === UserStatus.ACTIVE && user.moderation_level === "NONE") {
      throw new ConflictException("The account is already active.");
    }
    const now = this.clock.now();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          status: UserStatus.ACTIVE,
          moderation_level: "NONE",
          restriction_ends_at: null,
          moderation_reason: null,
          // R7 B9: the sessions revoked below end at once.
          mobile_auth_version: { increment: 1 },
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: now },
      }),
      this.prisma.adminSession.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: now },
      }),
      this.prisma.moderationAction.create({
        data: {
          admin_user_id: actor.userId,
          target_type: "USER",
          target_id: id,
          action: "RESTORE",
          previous_level: user.moderation_level,
          level: "NONE",
          reason: input.reason,
          review_due_at: new Date(now.getTime() + 48 * 3_600_000),
        },
      }),
      this.auditCreate(
        actor,
        "ADMIN_USER_STATUS_CHANGED",
        "USER",
        id,
        { status: user.status },
        {
          status: UserStatus.ACTIVE,
          moderationLevel: "NONE",
          reason: input.reason,
        },
        context,
      ),
    ]);
    return { id, status: UserStatus.ACTIVE, moderationLevel: "NONE" };
  }

  async resetUserSessions(
    id: string,
    reason: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const exists = await this.prisma.user.count({ where: { id } });
    if (!exists) throw new NotFoundException();
    await assertMayActOnAccount(this.prisma, actor, id);
    const now = new Date();
    const [mobile, , admin] = await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: now },
      }),
      // R7 B9: bumping the version ends every access token at once (each
      // request checks it), not when the 15-minute token expires.
      this.prisma.user.update({
        where: { id },
        data: { mobile_auth_version: { increment: 1 } },
      }),
      this.prisma.adminSession.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: now },
      }),
      this.auditCreate(
        actor,
        "ADMIN_USER_SESSIONS_RESET",
        "USER",
        id,
        null,
        { reason },
        context,
      ),
    ]);
    return { id, revokedSessions: mobile.count + admin.count };
  }

  async impersonateReadOnly(
    id: string,
    reason: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        profile: true,
        posted_jobs: {
          take: 10,
          orderBy: { created_at: "desc" },
          select: { id: true, title: true, status: true },
        },
        applications: {
          take: 10,
          orderBy: { created_at: "desc" },
          select: { id: true, job_id: true, status: true },
        },
      },
    });
    if (!user) throw new NotFoundException();
    await this.audit(
      actor,
      "ADMIN_READ_ONLY_IMPERSONATION",
      "USER",
      id,
      null,
      { scope: "support-view", reason },
      context,
    );
    return {
      id: user.id,
      email: user.email,
      phone: user.phone_e164,
      status: user.status,
      profile: user.profile,
      postedJobs: user.posted_jobs,
      applications: user.applications,
    };
  }

  async jobs(
    query: JobQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const where: Prisma.JobWhereInput = {
      deleted_at: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.awaitingApproval
        ? { status: JobStatus.DRAFT, approval_requested_at: { not: null } }
        : {}),
      ...(query.search
        ? { title: { contains: query.search, mode: "insensitive" } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.job.findMany({
        where,
        orderBy: query.awaitingApproval
          ? [{ approval_requested_at: "asc" }, { id: "asc" }]
          : [{ updated_at: "desc" }, { id: "desc" }],
        ...pageArgs(query),
        include: {
          poster: { include: { profile: true } },
          status_history: { orderBy: { created_at: "desc" }, take: 6 },
          category: { select: { name_bn: true, name_en: true } },
          _count: { select: { applications: true, assignments: true } },
        },
      }),
      this.prisma.job.count({ where }),
    ]);
    await this.audit(
      actor,
      "ADMIN_JOBS_VIEWED",
      "JOB",
      null,
      null,
      {
        filters: {
          limit: query.limit,
          search: query.search ?? null,
          status: query.status ?? null,
          awaitingApproval: query.awaitingApproval ?? null,
        },
      },
      context,
    );
    const page = pageResult(items, query.limit);
    return {
      total,
      nextCursor: page.nextCursor,
      items: page.items.map((job) => ({
        ...serializeJob(job),
        // The latest history row of a SUSPENDED job is its suspension.
        allowedTransitions: adminForceTargets(job.status, {
          suspendedFrom:
            job.status === JobStatus.SUSPENDED &&
            job.status_history[0]?.to_status === JobStatus.SUSPENDED
              ? job.status_history[0].from_status
              : null,
        }),
      })),
    };
  }

  /** The status a SUSPENDED job had before its latest suspension. */
  private async suspendedFrom(job: { id: string; status: JobStatus }) {
    if (job.status !== JobStatus.SUSPENDED) return null;
    const suspension = await this.prisma.jobStatusHistory.findFirst({
      where: { job_id: job.id, to_status: JobStatus.SUSPENDED },
      orderBy: { created_at: "desc" },
      select: { from_status: true },
    });
    return suspension?.from_status ?? null;
  }

  async forceTransition(
    id: string,
    input: ForceTransitionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) throw new NotFoundException();
    if (job.status === input.toStatus)
      throw new ConflictException("Job is already in that status.");
    const transition = { suspendedFrom: await this.suspendedFrom(job) };
    const allowed = adminForceTargets(job.status, transition);
    if (!allowed.includes(input.toStatus)) {
      throw new ConflictException({
        code: "JOB_TRANSITION_NOT_ALLOWED",
        message:
          job.status === JobStatus.DISPUTED
            ? "Resolve the dispute instead; a disputed job can only be suspended here."
            : `A ${job.status} job can be moved to: ${allowed.join(", ")}.`,
        messageKey: "error.admin.job_transition_not_allowed",
        details: allowed.map((status) => ({ allowedStatus: status })),
      });
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      // The state machine writes the status history and refuses the change
      // if another request moved the job first.
      const result = await this.states.transitionInTransaction(
        transaction,
        job,
        input.toStatus,
        { type: JobActorType.ADMIN, userId: actor.userId },
        input.reason,
        transition,
      );
      await transaction.moderationAction.create({
        data: {
          admin_user_id: actor.userId,
          target_type: "JOB",
          target_id: id,
          action: `FORCE_${input.toStatus}`,
          reason: input.reason,
        },
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_JOB_FORCE_TRANSITIONED",
          "JOB",
          id,
          { status: job.status },
          { status: input.toStatus, reason: input.reason },
          context,
        ),
      });
      return result;
    });
    return { id: updated.id, status: updated.status };
  }

  async decideJobApproval(
    id: string,
    input: JobApprovalDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    if (!this.jobsService) throw new Error("JobsService is not wired");
    const reason = decisionReason(input.approve, input.reason);
    await this.jobsService.decideApproval(id, input.approve, reason);
    await this.prisma.$transaction([
      this.prisma.moderationAction.create({
        data: {
          admin_user_id: actor.userId,
          target_type: "JOB",
          target_id: id,
          action: input.approve ? "APPROVE" : "REJECT",
          reason,
        },
      }),
      this.auditCreate(
        actor,
        input.approve ? "ADMIN_JOB_APPROVED" : "ADMIN_JOB_NOT_APPROVED",
        "JOB",
        id,
        { status: JobStatus.DRAFT },
        { approved: input.approve, reason },
        context,
      ),
    ]);
    return { id, approved: input.approve };
  }

  async featureJob(
    id: string,
    input: FeatureJobDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) throw new NotFoundException();
    await this.prisma.$transaction([
      this.prisma.job.update({
        where: { id },
        data: { is_featured: input.isFeatured },
      }),
      this.prisma.moderationAction.create({
        data: {
          admin_user_id: actor.userId,
          target_type: "JOB",
          target_id: id,
          action: input.isFeatured ? "FEATURE" : "UNFEATURE",
          reason: input.reason,
        },
      }),
      this.auditCreate(
        actor,
        "ADMIN_JOB_FEATURE_CHANGED",
        "JOB",
        id,
        { isFeatured: job.is_featured },
        { isFeatured: input.isFeatured, reason: input.reason },
        context,
      ),
    ]);
    return { id, isFeatured: input.isFeatured };
  }

  async applications(
    query: PageQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const where: Prisma.ApplicationWhereInput = query.search
      ? {
          OR: [
            { job: { title: { contains: query.search, mode: "insensitive" } } },
            {
              worker: {
                profile: {
                  display_name: { contains: query.search, mode: "insensitive" },
                },
              },
            },
          ],
        }
      : {};
    const rows = await this.prisma.application.findMany({
      where,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      ...pageArgs(query),
      include: {
        job: {
          select: {
            id: true,
            title: true,
            status: true,
            poster: { select: { email: true } },
          },
        },
        worker: { include: { profile: true } },
      },
    });
    await this.audit(
      actor,
      "ADMIN_APPLICATIONS_VIEWED",
      "APPLICATION",
      null,
      null,
      { filters: { limit: query.limit, search: query.search ?? null } },
      context,
    );
    const page = pageResult(rows, query.limit);
    return {
      nextCursor: page.nextCursor,
      items: page.items.map((item) => ({
        id: item.id,
        status: item.status,
        createdAt: item.created_at,
        message: item.message,
        pricePoisha: item.proposed_price_poisha?.toString() ?? null,
        canReset: UNSTICKABLE_APPLICATION_STATUSES.includes(item.status),
        job: {
          id: item.job.id,
          title: item.job.title,
          status: item.job.status,
        },
        // Added from the console, so the console decides who gets it.
        isOfficial: isOfficialAccount(item.job.poster),
        worker: {
          id: item.worker_user_id,
          name: item.worker.profile?.display_name ?? "Unknown",
        },
      })),
    };
  }

  async unstickApplication(
    id: string,
    input: ApplicationActionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const item = await this.prisma.application.findUnique({ where: { id } });
    if (!item) throw new NotFoundException();
    // An accepted application has a live assignment (resetting it allowed a
    // second accept); a withdrawn one was the worker's own decision.
    if (!UNSTICKABLE_APPLICATION_STATUSES.includes(item.status))
      throw new ConflictException(
        `A ${item.status.toLowerCase()} application can't be reset.`,
      );
    await this.prisma.$transaction([
      this.prisma.application.updateMany({
        where: { id, status: { in: UNSTICKABLE_APPLICATION_STATUSES } },
        data: { status: input.status, responded_at: null, withdrawn_at: null },
      }),
      this.auditCreate(
        actor,
        "ADMIN_APPLICATION_UNSTUCK",
        "APPLICATION",
        id,
        { status: item.status },
        { status: input.status, reason: input.reason },
        context,
      ),
    ]);
    return { id, status: input.status };
  }

  async verifications(
    query: VerificationQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const where: Prisma.VerificationRequestWhereInput = {
      // Actionable by default: oldest-first with no filter let 100 decided
      // requests hide every new one.
      status: query.status ?? VerificationStatus.PENDING,
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.search
        ? {
            user: {
              profile: {
                display_name: { contains: query.search, mode: "insensitive" },
              },
            },
          }
        : {}),
    };
    const page = await this.prisma.verificationRequest.findMany({
      where,
      ...pageArgs(query),
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      include: {
        user: {
          include: {
            profile: true,
            // What a mentor applicant offers to teach.
            skills: {
              where: { can_mentor: true },
              include: { skill: true },
            },
          },
        },
        documents: {
          where: { purged_at: null, document: { deleted_at: null } },
          include: { document: true },
        },
        business_profile: {
          include: {
            category: { select: { slug: true, name_en: true, name_bn: true } },
            location: { select: { name_en: true, name_bn: true } },
          },
        },
      },
    });
    await this.audit(
      actor,
      "ADMIN_VERIFICATION_QUEUE_VIEWED",
      "VERIFICATION",
      null,
      null,
      {
        filters: {
          limit: query.limit,
          search: query.search ?? null,
          status: query.status ?? null,
        },
      },
      context,
    );
    const { items, nextCursor } = pageResult(page, query.limit);
    return {
      nextCursor,
      items: items.map((item) => ({
        id: item.id,
        kind: item.kind,
        status: item.status,
        createdAt: item.created_at,
        user: {
          id: item.user_id,
          name: item.user.profile?.display_name ?? "Unknown",
          trustLevel: item.user.profile?.trust_level ?? TrustLevel.NONE,
        },
        // R7 B1: what the person declared, and what the profile says now.
        declaredGender: item.declared_gender ?? null,
        profileGender: item.user.profile?.gender ?? null,
        mentorApplication:
          item.kind === VerificationKind.MENTOR
            ? {
                bio: item.user.profile?.mentor_bio ?? null,
                yearsExperience:
                  item.user.profile?.mentor_years_experience ?? null,
                skills: item.user.skills.map((row) => ({
                  skillId: row.skill_id,
                  nameEn: row.skill.name_en,
                  nameBn: row.skill.name_bn,
                  level: row.level,
                })),
              }
            : null,
        // P2.6: the business a BUSINESS request verifies.
        business: item.business_profile
          ? {
              id: item.business_profile.id,
              name: item.business_profile.business_name,
              stage: item.business_profile.stage,
              tradeLicenceNo: item.business_profile.trade_licence_no,
              address: item.business_profile.address,
              category: item.business_profile.category,
              area: item.business_profile.location,
              verificationStatus: item.business_profile.verification_status,
            }
          : null,
        documents: item.documents.map(({ document }) => ({
          id: document.id,
          kind: document.kind,
          side: identitySide(item.documents_json, document.id),
          mime: document.mime,
          sizeBytes: document.size_bytes.toString(),
        })),
      })),
    };
  }

  async verificationDocument(
    id: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const document = await this.prisma.document.findFirst({
      where: {
        id,
        deleted_at: null,
        verification_links: { some: { purged_at: null } },
      },
    });
    if (!document) throw new NotFoundException();
    const signed = await this.storage.createDownloadUrl({
      key: document.storage_key,
      expiresInSeconds: 60,
    });
    await this.audit(
      actor,
      "ADMIN_SENSITIVE_DOCUMENT_VIEWED",
      "DOCUMENT",
      id,
      null,
      { userId: document.user_id, watermark: actor.email },
      context,
    );
    return {
      documentId: id,
      mime: document.mime,
      downloadUrl: signed.downloadUrl,
      expiresAt: signed.expiresAt,
      watermark: `${actor.email} · ${new Date().toISOString()}`,
    };
  }

  /**
   * R7 B1: the only way to change a verified person's gender (support or an
   * admin, with a reason), audited.
   */
  async correctGender(
    userId: string,
    input: GenderCorrectionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const profile = await this.prisma.profile.findUnique({
      where: { user_id: userId },
      select: { gender: true },
    });
    if (!profile) throw new NotFoundException();
    await this.prisma.$transaction([
      this.prisma.profile.update({
        where: { user_id: userId },
        data: { gender: input.gender },
      }),
      this.auditCreate(
        actor,
        "ADMIN_GENDER_CORRECTED",
        "USER",
        userId,
        { gender: profile.gender },
        { gender: input.gender, reason: input.reason },
        context,
      ),
    ]);
    return { userId, gender: input.gender };
  }

  async decideVerification(
    id: string,
    input: VerificationDecisionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    if (
      input.status !== VerificationStatus.APPROVED &&
      input.status !== VerificationStatus.REJECTED
    )
      throw new ConflictException("Decision must approve or reject.");
    const reason = decisionReason(
      input.status === VerificationStatus.APPROVED,
      input.reason,
    );
    const request = await this.prisma.verificationRequest.findUnique({
      where: { id },
      include: {
        user: { include: { profile: true } },
        documents: true,
        business_profile: { select: { stage: true, deleted_at: true } },
      },
    });
    if (!request) throw new NotFoundException();
    if (request.status !== VerificationStatus.PENDING)
      throw new ConflictException(
        "Only a pending verification can be decided.",
      );
    const currentTrust = request.user.profile?.trust_level ?? TrustLevel.NONE;
    if (
      input.status === VerificationStatus.APPROVED &&
      needsIdentityFirst(request.kind, currentTrust)
    )
      throw new ConflictException({
        code: "IDENTITY_DECISION_FIRST",
        message: "Approve this person's identity (NID and selfie) first.",
        messageKey: "error.verification.identity_first",
      });
    // P2.6: only a registered business can carry the verified badge.
    if (
      input.status === VerificationStatus.APPROVED &&
      request.kind === VerificationKind.BUSINESS &&
      (!request.business_profile ||
        request.business_profile.deleted_at ||
        request.business_profile.stage !== BusinessStage.REGISTERED)
    )
      throw new ConflictException({
        code: "BUSINESS_NOT_REGISTERED",
        message:
          "Only a registered business (stage REGISTERED) can be verified.",
        messageKey: "error.business.not_registered",
      });
    const candidateTrust =
      input.status === VerificationStatus.APPROVED
        ? trustForVerification(request.kind)
        : null;
    const trustLevel = candidateTrust
      ? highestTrust(currentTrust, candidateTrust)
      : currentTrust;
    const decidedAt = this.clock.now();
    const purgeAfter = new Date(decidedAt.getTime() + 90 * 24 * 60 * 60_000);
    let notice: Notification | null = null;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.verificationRequest.update({
        where: { id },
        data: {
          status: input.status,
          reviewer_user_id: actor.userId,
          reviewed_at: decidedAt,
          rejection_reason:
            input.status === VerificationStatus.REJECTED ? reason : null,
        },
      });
      await transaction.verificationDocument.updateMany({
        where: { verification_request_id: id },
        data: { purge_after: purgeAfter },
      });
      // R7 B1: an approved identity confirms the declared gender (or the
      // admin's correction); the profile gender is locked from then on.
      const confirmedGender =
        input.status === VerificationStatus.APPROVED &&
        request.kind === VerificationKind.IDENTITY
          ? (input.gender ?? request.declared_gender ?? null)
          : null;
      if (candidateTrust || confirmedGender)
        await transaction.profile.update({
          where: { user_id: request.user_id },
          data: {
            ...(candidateTrust ? { trust_level: trustLevel } : {}),
            ...(confirmedGender ? { gender: confirmedGender } : {}),
          },
        });
      if (request.business_profile_id)
        await transaction.businessProfile.update({
          where: { id: request.business_profile_id },
          data: { verification_status: input.status },
        });
      if (request.kind === VerificationKind.MENTOR)
        await applyMentorDecision(
          transaction,
          request.user_id,
          input.status === VerificationStatus.APPROVED,
          decidedAt,
        );
      if (
        candidateTrust &&
        request.kind === VerificationKind.IDENTITY &&
        request.user.reverification_required
      ) {
        await transaction.user.update({
          where: { id: request.user_id },
          data: {
            reverification_required: false,
            reverification_requested_at: null,
          },
        });
      }
      if (candidateTrust && hasTrust(trustLevel, TrustLevel.IDENTITY)) {
        const badgeSlugs = [
          "verified",
          ...(trustLevel === TrustLevel.BUSINESS ? ["business-verified"] : []),
        ];
        const badges = await transaction.badge.findMany({
          where: { slug: { in: badgeSlugs } },
        });
        for (const badge of badges) {
          await transaction.userBadge.upsert({
            where: {
              user_id_badge_id: {
                user_id: request.user_id,
                badge_id: badge.id,
              },
            },
            create: { user_id: request.user_id, badge_id: badge.id },
            update: { revoked_at: null, granted_at: decidedAt },
          });
        }
      }
      notice = await transaction.notification.create({
        data: {
          user_id: request.user_id,
          type: "VERIFICATION_DECIDED",
          title_key:
            input.status === VerificationStatus.APPROVED
              ? "verification.approved.title"
              : "verification.rejected.title",
          body_key:
            input.status === VerificationStatus.APPROVED
              ? request.kind === VerificationKind.IDENTITY
                ? "verification.approved.identity.body"
                : "verification.approved.body"
              : "verification.rejected.body",
          payload_json: {
            requestId: id,
            kind: request.kind,
            status: input.status,
            businessProfileId: request.business_profile_id,
          },
        },
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_VERIFICATION_DECIDED",
          "VERIFICATION",
          id,
          {
            status: request.status,
            gender: request.user.profile?.gender ?? null,
          },
          {
            status: input.status,
            trustLevel,
            ...(input.status === VerificationStatus.APPROVED &&
            request.kind === VerificationKind.IDENTITY
              ? {
                  gender:
                    input.gender ??
                    request.declared_gender ??
                    request.user.profile?.gender ??
                    null,
                }
              : {}),
            reason,
            documentPurgeAfter: purgeAfter.toISOString(),
          },
          context,
        ),
      });
    });
    this.notifications?.showOnPhones([notice]);
    return { id, status: input.status, trustLevel };
  }

  async categories(actor: AdminActor, context: AdminRequestContext) {
    const items = await this.prisma.category.findMany({
      orderBy: [{ parent_id: "asc" }, { sort_order: "asc" }],
    });
    await this.audit(
      actor,
      "ADMIN_CATEGORIES_VIEWED",
      "CATEGORY",
      null,
      null,
      null,
      context,
    );
    return { items: items.map(serializeCategory) };
  }

  async saveCategory(
    id: string | null,
    input: CategoryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const data = categoryData(input);
    const before = id
      ? await this.prisma.category.findUnique({ where: { id } })
      : null;
    if (id && !before) throw new NotFoundException();
    const saved = id
      ? await this.prisma.category.update({ where: { id }, data })
      : await this.prisma.category.create({ data });
    await this.audit(
      actor,
      id ? "ADMIN_CATEGORY_UPDATED" : "ADMIN_CATEGORY_CREATED",
      "CATEGORY",
      saved.id,
      before ? serializeCategory(before) : null,
      { ...serializeCategory(saved), reason: input.reason },
      context,
    );
    // The app's catalogue is cached for an hour; without this, a deactivated
    // (e.g. unsafe) category stayed visible.
    await this.catalog?.invalidateCache();
    return serializeCategory(saved);
  }

  /**
   * Puts the categories of one level in the given order. The list must hold
   * all of them: a stale page would otherwise leave two on the same place.
   */
  async orderCategories(
    input: CategoryOrderDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const named = await this.prisma.category.findMany({
      where: { id: { in: input.ids } },
      select: { parent_id: true },
    });
    const parentId = named[0]?.parent_id ?? null;
    const level = await this.prisma.category.findMany({
      where: { parent_id: parentId },
      orderBy: [{ sort_order: "asc" }, { name_en: "asc" }],
      select: { id: true },
    });
    const ids = new Set(level.map((row) => row.id));
    if (
      named.length !== input.ids.length ||
      ids.size !== input.ids.length ||
      input.ids.some((id) => !ids.has(id))
    )
      throw new ConflictException(
        "The list of categories has changed. Load it again.",
      );
    await this.prisma.$transaction(
      input.ids.map((id, index) =>
        this.prisma.category.update({
          where: { id },
          data: { sort_order: index },
        }),
      ),
    );
    await this.audit(
      actor,
      "ADMIN_CATEGORIES_ORDERED",
      "CATEGORY",
      parentId,
      { ids: level.map((row) => row.id) },
      { ids: input.ids, reason: input.reason },
      context,
    );
    await this.catalog?.invalidateCache();
    return { ids: input.ids };
  }

  async skills(
    query: SkillQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const items = await this.prisma.skill.findMany({
      where: { category_id: query.categoryId },
      orderBy: [{ category_id: "asc" }, { name_en: "asc" }],
    });
    await this.audit(
      actor,
      "ADMIN_SKILLS_VIEWED",
      "SKILL",
      null,
      null,
      { categoryId: query.categoryId ?? null },
      context,
    );
    return { items: items.map(serializeSkill) };
  }

  async saveSkill(
    id: string | null,
    input: SkillDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const category = await this.prisma.category.findUnique({
      where: { id: input.categoryId },
      select: { id: true },
    });
    if (!category) throw new NotFoundException("Category not found.");
    const before = id
      ? await this.prisma.skill.findUnique({ where: { id } })
      : null;
    if (id && !before) throw new NotFoundException();
    const data = {
      category_id: input.categoryId,
      slug: input.slug,
      name_en: input.nameEn.trim(),
      name_bn: input.nameBn.trim(),
      is_active: input.isActive,
    };
    const saved = id
      ? await this.prisma.skill.update({ where: { id }, data })
      : await this.prisma.skill.create({ data });
    await this.audit(
      actor,
      id ? "ADMIN_SKILL_UPDATED" : "ADMIN_SKILL_CREATED",
      "SKILL",
      saved.id,
      before ? serializeSkill(before) : null,
      { ...serializeSkill(saved), reason: input.reason },
      context,
    );
    await this.catalog?.invalidateCache();
    return serializeSkill(saved);
  }

  async locations(actor: AdminActor, context: AdminRequestContext) {
    const items = await this.prisma.location.findMany({
      orderBy: [{ type: "asc" }, { name_en: "asc" }],
    });
    await this.audit(
      actor,
      "ADMIN_LOCATIONS_VIEWED",
      "LOCATION",
      null,
      null,
      null,
      context,
    );
    return { items: items.map(serializeLocation) };
  }

  async saveLocation(
    id: string | null,
    input: LocationDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const before = id
      ? await this.prisma.location.findUnique({
          where: { id },
          include: { _count: { select: { children: true } } },
        })
      : null;
    if (id && !before) throw new NotFoundException();
    await this.assertLocationPlacement(id, input, before?._count.children ?? 0);
    const data = locationData(input);
    const saved = id
      ? await this.prisma.location.update({ where: { id }, data })
      : await this.prisma.location.create({ data });
    await this.audit(
      actor,
      id ? "ADMIN_LOCATION_UPDATED" : "ADMIN_LOCATION_CREATED",
      "LOCATION",
      saved.id,
      before ? serializeLocation(before) : null,
      { ...serializeLocation(saved), reason: input.reason },
      context,
    );
    await this.catalog?.invalidateCache();
    return serializeLocation(saved);
  }

  /**
   * CITY → THANA → AREA: a city has no parent, a thana sits in a city and an
   * area in a thana; a location with children keeps its type. Coordinates
   * come as a pair inside Bangladesh.
   */
  private async assertLocationPlacement(
    id: string | null,
    input: LocationDto,
    childCount: number,
  ) {
    const expectedParent = LOCATION_PARENT_TYPE[input.type];
    if (!expectedParent && input.parentId)
      throw locationError("parentId", "A city has no parent location.");
    if (expectedParent) {
      if (!input.parentId)
        throw locationError(
          "parentId",
          `A ${input.type.toLowerCase()} needs a parent ${expectedParent.toLowerCase()}.`,
        );
      if (input.parentId === id)
        throw locationError("parentId", "A location cannot be its own parent.");
      const parent = await this.prisma.location.findUnique({
        where: { id: input.parentId },
        select: { type: true },
      });
      if (!parent)
        throw locationError("parentId", "The parent location does not exist.");
      if (parent.type !== expectedParent)
        throw locationError(
          "parentId",
          `A ${input.type.toLowerCase()} must sit in a ${expectedParent.toLowerCase()}, not a ${parent.type.toLowerCase()}.`,
        );
    }
    if (id && childCount > 0) {
      const current = await this.prisma.location.findUniqueOrThrow({
        where: { id },
        select: { type: true },
      });
      if (current.type !== input.type)
        throw locationError(
          "type",
          "This location has sub-locations, so its type cannot change.",
        );
    }
    const hasLat = input.lat !== undefined && input.lat !== null;
    const hasLng = input.lng !== undefined && input.lng !== null;
    if (hasLat !== hasLng)
      throw locationError(
        hasLat ? "lng" : "lat",
        "Give both latitude and longitude.",
      );
    if (
      hasLat &&
      (input.lat! < BANGLADESH.minLat ||
        input.lat! > BANGLADESH.maxLat ||
        input.lng! < BANGLADESH.minLng ||
        input.lng! > BANGLADESH.maxLng)
    )
      throw locationError(
        hasLat &&
          (input.lat! < BANGLADESH.minLat || input.lat! > BANGLADESH.maxLat)
          ? "lat"
          : "lng",
        "The coordinates are outside Bangladesh.",
      );
  }

  async config(actor: AdminActor, context: AdminRequestContext) {
    const [items, revisions] = await Promise.all([
      this.prisma.configSetting.findMany({ orderBy: { key: "asc" } }),
      this.prisma.configRevision.findMany({
        orderBy: { created_at: "desc" },
        take: 30,
      }),
    ]);
    await this.audit(
      actor,
      "ADMIN_CONFIG_VIEWED",
      "CONFIG",
      null,
      null,
      null,
      context,
    );
    return {
      items: items.map((item) => ({
        key: item.key,
        value: item.value_json,
        updatedAt: item.updated_at,
      })),
      revisions,
    };
  }

  async previewConfig(
    key: string,
    input: ConfigChangeDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const current = await this.prisma.configSetting.findUnique({
      where: { key },
    });
    if (!current) throw new NotFoundException();
    assertValidConfig(key, input.value);
    await this.audit(
      actor,
      "ADMIN_CONFIG_PREVIEWED",
      "CONFIG",
      null,
      null,
      { key },
      context,
    );
    return {
      key,
      before: current.value_json,
      after: input.value,
      changedFields: diffKeys(current.value_json, input.value),
      requiresConfirmation: true,
    };
  }

  async updateConfig(
    key: string,
    input: ConfigChangeDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    if (!input.confirm)
      throw new ConflictException(
        "Configuration changes require confirmation.",
      );
    const current = await this.prisma.configSetting.findUnique({
      where: { key },
    });
    if (!current) throw new NotFoundException();
    if (
      input.expectedUpdatedAt &&
      current.updated_at.toISOString() !== input.expectedUpdatedAt
    )
      throw new ConflictException("Configuration changed since preview.");
    assertValidConfig(key, input.value);
    const after = input.value as Prisma.InputJsonValue;
    const revision = await this.prisma.$transaction(async (transaction) => {
      await transaction.configSetting.update({
        where: { key },
        data: { value_json: after, updated_by: actor.userId },
      });
      const saved = await transaction.configRevision.create({
        data: {
          key,
          before_json: current.value_json as Prisma.InputJsonValue,
          after_json: after,
          reason: input.reason,
          changed_by: actor.userId,
        },
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_CONFIG_CHANGED",
          "CONFIG_REVISION",
          saved.id,
          { key, value: current.value_json as Prisma.InputJsonValue },
          { key, value: after, reason: input.reason },
          context,
        ),
      });
      return saved;
    });
    return { key, value: input.value, revisionId: revision.id };
  }

  async revertConfig(
    revisionId: string,
    reason: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const revision = await this.prisma.configRevision.findUnique({
      where: { id: revisionId },
    });
    if (!revision) throw new NotFoundException();
    const current = await this.prisma.configSetting.findUnique({
      where: { key: revision.key },
    });
    if (!current) throw new NotFoundException();
    assertValidConfig(revision.key, revision.before_json);
    const reverted = await this.prisma.$transaction(async (transaction) => {
      await transaction.configSetting.update({
        where: { key: revision.key },
        data: {
          value_json: revision.before_json as Prisma.InputJsonValue,
          updated_by: actor.userId,
        },
      });
      const saved = await transaction.configRevision.create({
        data: {
          key: revision.key,
          before_json: current.value_json as Prisma.InputJsonValue,
          after_json: revision.before_json as Prisma.InputJsonValue,
          reason,
          changed_by: actor.userId,
        },
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_CONFIG_REVERTED",
          "CONFIG_REVISION",
          saved.id,
          {
            key: revision.key,
            value: current.value_json as Prisma.InputJsonValue,
          },
          {
            key: revision.key,
            value: revision.before_json as Prisma.InputJsonValue,
            revertedRevisionId: revision.id,
            reason,
          },
          context,
        ),
      });
      return saved;
    });
    return {
      key: revision.key,
      value: revision.before_json,
      revisionId: reverted.id,
    };
  }

  async flags(actor: AdminActor, context: AdminRequestContext) {
    const items = await this.prisma.featureFlag.findMany({
      orderBy: { key: "asc" },
    });
    await this.audit(
      actor,
      "ADMIN_FLAGS_VIEWED",
      "FEATURE_FLAG",
      null,
      null,
      null,
      context,
    );
    // Only switches the code obeys; a row nothing reads is not offered.
    return {
      items: FEATURE_SWITCHES.map((definition) => {
        const row = items.find((item) => item.key === definition.key);
        return {
          key: definition.key,
          group: definition.group,
          supportsRollout: definition.supportsRollout,
          needsConfirmation: definition.needsConfirmation,
          isEnabled: row
            ? row.is_enabled &&
              (row.rollout_percent >= 100 ||
                (definition.supportsRollout && row.rollout_percent > 0))
            : definition.defaultOn,
          rolloutPercent: row?.rollout_percent ?? 100,
          updatedAt: row?.updated_at ?? null,
        };
      }),
    };
  }

  async updateFlag(
    key: string,
    input: FlagChangeDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const definition = featureSwitch(key);
    if (!definition) throw new NotFoundException();
    if (definition.needsConfirmation && !input.confirm)
      throw new ConflictException("This switch requires confirmation.");
    if (input.isEnabled && input.rolloutPercent < 1)
      throw new BadRequestException("Turn the switch off instead of using 0%.");
    if (
      input.isEnabled &&
      !definition.supportsRollout &&
      input.rolloutPercent !== 100
    )
      throw new BadRequestException(
        "This switch is for everyone: it can't be turned on for a part.",
      );
    const current = await this.prisma.featureFlag.findUnique({
      where: { key },
    });
    if (
      input.expectedUpdatedAt !== undefined &&
      (current?.updated_at.toISOString() ?? null) !== input.expectedUpdatedAt
    )
      throw new ConflictException("The switch changed since you opened it.");
    const data = {
      is_enabled: input.isEnabled,
      rollout_percent: input.rolloutPercent,
    };
    const updated = await this.prisma.$transaction(async (transaction) => {
      const item = await transaction.featureFlag.upsert({
        where: { key },
        create: { key, ...data },
        update: data,
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_FEATURE_FLAG_CHANGED",
          "FEATURE_FLAG",
          null,
          {
            key,
            isEnabled: current?.is_enabled ?? definition.defaultOn,
            rolloutPercent: current?.rollout_percent ?? 100,
          },
          {
            key,
            isEnabled: input.isEnabled,
            rolloutPercent: input.rolloutPercent,
            reason: input.reason,
          },
          context,
        ),
      });
      return item;
    });
    return {
      key: updated.key,
      isEnabled: updated.is_enabled,
      rolloutPercent: updated.rollout_percent,
    };
  }

  async disputes(
    query: DisputeQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const page = await this.prisma.dispute.findMany({
      // Actionable by default: open disputes and resolved ones under appeal.
      where: query.status
        ? { status: query.status }
        : {
            OR: [
              {
                status: {
                  in: [
                    DisputeStatus.OPEN,
                    DisputeStatus.EVIDENCE,
                    DisputeStatus.UNDER_REVIEW,
                  ],
                },
              },
              { appeal: { status: DisputeAppealStatus.PENDING } },
            ],
          },
      ...pageArgs(query),
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      include: {
        job: {
          include: {
            poster: { include: { profile: true, customer_profile: true } },
            status_history: { orderBy: { created_at: "asc" } },
            conversations: {
              include: { messages: { orderBy: { created_at: "asc" } } },
            },
          },
        },
        assignment: {
          include: {
            worker: { include: { profile: true, worker_profile: true } },
            contracts: { orderBy: { version: "desc" }, take: 1 },
            work_sessions: true,
            payments: true,
          },
        },
        opened_by: { include: { profile: true } },
        evidence: { orderBy: { created_at: "asc" } },
        appeal: true,
      },
    });
    await this.audit(
      actor,
      "ADMIN_DISPUTES_VIEWED",
      "DISPUTE",
      null,
      null,
      null,
      context,
    );
    const { items, nextCursor } = pageResult(page, query.limit);
    return {
      nextCursor,
      items: items.map((item) => ({
        id: item.id,
        reason_code: item.reason_code,
        description: item.description,
        status: item.status,
        decision: item.decision,
        refund_poisha: item.refund_poisha?.toString() ?? null,
        release_poisha: item.release_poisha?.toString() ?? null,
        evidenceDueAt: item.evidence_due_at,
        resolutionDueAt: item.resolution_due_at,
        firstResponseAt: item.first_response_at,
        createdAt: item.created_at,
        sla: {
          firstResponseOverdue:
            !item.first_response_at &&
            this.clock.now().getTime() >
              item.created_at.getTime() + 24 * 60 * 60_000,
          resolutionOverdue:
            !item.resolved_at && this.clock.now() > item.resolution_due_at,
        },
        job: {
          id: item.job.id,
          title: item.job.title,
          status: item.job.status,
          history: item.job.status_history,
        },
        parties: {
          poster: {
            id: item.job.poster_user_id,
            name: item.job.poster.profile?.display_name ?? "Unknown",
            rating:
              item.job.poster.customer_profile?.rating_avg?.toString() ?? "0",
          },
          worker: {
            id: item.assignment.worker_user_id,
            name: item.assignment.worker.profile?.display_name ?? "Unknown",
            rating:
              item.assignment.worker.worker_profile?.rating_avg?.toString() ??
              "0",
          },
        },
        contract: item.assignment.contracts[0]?.snapshot_json ?? null,
        workSessions: item.assignment.work_sessions,
        evidence: item.evidence,
        chat: item.job.conversations.flatMap(
          (conversation) => conversation.messages,
        ),
        payment: item.assignment.payments[0]
          ? {
              id: item.assignment.payments[0].id,
              method: item.assignment.payments[0].method,
              status: item.assignment.payments[0].status,
              amountPoisha:
                item.assignment.payments[0].amount_poisha.toString(),
              frozenAt: item.assignment.payments[0].frozen_at,
            }
          : null,
        appeal: item.appeal,
      })),
    };
  }

  async startDisputeReview(
    id: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const dispute = await this.prisma.dispute.findUnique({ where: { id } });
    if (!dispute) throw new NotFoundException();
    if (
      dispute.status === DisputeStatus.RESOLVED ||
      dispute.status === DisputeStatus.CLOSED
    )
      throw new ConflictException("Dispute is already resolved.");
    const now = this.clock.now();
    const updated = await this.prisma.$transaction(async (transaction) => {
      const item = await transaction.dispute.update({
        where: { id },
        data: {
          status: DisputeStatus.UNDER_REVIEW,
          first_response_at: dispute.first_response_at ?? now,
        },
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_DISPUTE_REVIEW_STARTED",
          "DISPUTE",
          id,
          { status: dispute.status },
          { status: item.status, firstResponseAt: item.first_response_at },
          context,
        ),
      });
      return item;
    });
    return {
      id,
      status: updated.status,
      firstResponseAt: updated.first_response_at,
    };
  }

  /**
   * Brings the assignment in line with the resolved job status. Without this
   * the assignment stayed CONFIRMED with no completion date, which blocked
   * reviews and cash recording permanently.
   */
  private async settleDisputedAssignment(
    transaction: Prisma.TransactionClient,
    assignmentId: string,
    jobStatus: JobStatus,
    now: Date,
  ) {
    const assignment = await transaction.assignment.findUniqueOrThrow({
      where: { id: assignmentId },
      include: { job: true },
    });
    const finished =
      jobStatus === JobStatus.COMPLETED ||
      jobStatus === JobStatus.PAYMENT_RECORDED;
    const cancelled =
      jobStatus === JobStatus.CANCELLED_BY_CUSTOMER ||
      jobStatus === JobStatus.CANCELLED_BY_WORKER;
    if (finished) {
      if (assignment.status !== AssignmentStatus.COMPLETED)
        await transaction.assignment.update({
          where: { id: assignmentId },
          data: {
            status: AssignmentStatus.COMPLETED,
            submitted_at: assignment.submitted_at ?? now,
          },
        });
      if (!assignment.job.completed_at)
        await transaction.job.update({
          where: { id: assignment.job_id },
          data: { completed_at: now },
        });
      if (jobStatus === JobStatus.COMPLETED && isWork(assignment.job))
        await this.payments?.ensureCashPending(transaction, assignment);
    } else if (cancelled && assignment.status !== AssignmentStatus.CANCELLED) {
      await transaction.assignment.update({
        where: { id: assignmentId },
        data: {
          status: AssignmentStatus.CANCELLED,
          cancelled_at: now,
          cancel_reason: "DISPUTE_RESOLUTION",
        },
      });
      if (
        assignment.status === AssignmentStatus.CONFIRMED &&
        assignment.job.workers_filled > 0
      )
        await transaction.job.update({
          where: { id: assignment.job_id },
          data: { workers_filled: { decrement: 1 } },
        });
    }
  }

  async resolveDispute(
    id: string,
    input: DisputeResolutionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: {
        job: true,
        assignment: { include: { payments: true } },
        appeal: true,
      },
    });
    if (!dispute) throw new NotFoundException();
    const pendingAppeal =
      dispute.appeal?.status === DisputeAppealStatus.PENDING
        ? dispute.appeal
        : null;
    if (dispute.status === DisputeStatus.CLOSED)
      throw new ConflictException("Dispute is already resolved.");
    if (dispute.status === DisputeStatus.RESOLVED && !pendingAppeal)
      throw new ConflictException("Dispute is already resolved.");
    if (pendingAppeal) {
      if (dispute.resolved_by === actor.userId)
        throw new ConflictException(
          "An appeal requires a second administrator.",
        );
    }
    const payment = dispute.assignment.payments[0];
    const targetStatus =
      input.jobStatus ??
      (payment?.method === PaymentMethod.CASH_ON_COMPLETION &&
      payment.cash_recorded_at
        ? JobStatus.PAYMENT_RECORDED
        : JobStatus.COMPLETED);
    if (dispute.job.status === JobStatus.DISPUTED)
      // Refuse an invalid outcome (e.g. a pre-work status) before any write.
      this.states.assertAllowed(
        JobStatus.DISPUTED,
        targetStatus,
        JobActorType.ADMIN,
      );
    let allocation;
    try {
      allocation = planDisputeAllocation({
        decision: input.decision,
        refundPoisha: BigInt(input.refundPoisha),
        releasePoisha: BigInt(input.releasePoisha),
        payment: payment
          ? {
              amountPoisha: payment.amount_poisha,
              feePoisha: payment.fee_poisha,
              method: payment.method,
              payerUserId: payment.payer_user_id,
              status: payment.status,
              workerUserId: dispute.assignment.worker_user_id,
            }
          : {
              amountPoisha: dispute.assignment.agreed_price_poisha,
              feePoisha: 0n,
              method: PaymentMethod.CASH_ON_COMPLETION,
              payerUserId: dispute.job.poster_user_id,
              status: PaymentStatus.PENDING,
              workerUserId: dispute.assignment.worker_user_id,
            },
      });
    } catch (error) {
      throw new ConflictException((error as Error).message);
    }
    const now = this.clock.now();
    let notices: Notification[] = [];
    await this.prisma.$transaction(async (transaction) => {
      await transaction.dispute.update({
        where: { id },
        data: {
          status: DisputeStatus.RESOLVED,
          resolution: input.resolution,
          resolved_by: actor.userId,
          resolved_at: now,
          first_response_at: dispute.first_response_at ?? now,
          decision: input.decision,
          refund_poisha: allocation.refundPoisha,
          release_poisha: allocation.releasePoisha,
        },
      });
      if (pendingAppeal)
        await transaction.disputeAppeal.update({
          where: { id: pendingAppeal.id },
          data: {
            status: DisputeAppealStatus.RESOLVED,
            resolved_by: actor.userId,
            resolution: input.resolution,
            resolved_at: now,
          },
        });
      if (payment) {
        if (allocation.digital)
          await this.ledger.append(
            randomUUID(),
            payment.id,
            allocation.entries,
            transaction,
          );
        await transaction.payment.update({
          where: { id: payment.id },
          data: {
            status:
              payment.method === PaymentMethod.CASH_ON_COMPLETION
                ? payment.cash_recorded_at
                  ? PaymentStatus.CASH_RECORDED
                  : PaymentStatus.PENDING
                : allocation.status,
            disputed_at: null,
            frozen_at: null,
            freeze_reason: null,
          },
        });
      }
      if (dispute.job.status === JobStatus.DISPUTED) {
        const job = await transaction.job.findUniqueOrThrow({
          where: { id: dispute.job_id },
        });
        await this.states.transitionInTransaction(
          transaction,
          job,
          targetStatus,
          { type: JobActorType.ADMIN, userId: actor.userId },
          input.reason,
        );
        await this.settleDisputedAssignment(
          transaction,
          dispute.assignment_id,
          targetStatus,
          now,
        );
      }
      notices = await transaction.notification.createManyAndReturn({
        data: [
          dispute.job.poster_user_id,
          dispute.assignment.worker_user_id,
        ].map((userId) => ({
          user_id: userId,
          type: "DISPUTE_RESOLVED",
          title_key: "dispute.resolved.title",
          body_key: "dispute.resolved.body",
          payload_json: {
            disputeId: id,
            decision: input.decision,
            // Only the first decision can be appealed.
            canAppeal: !dispute.appeal,
          },
        })),
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_DISPUTE_RESOLVED",
          "DISPUTE",
          id,
          { status: dispute.status },
          {
            status: DisputeStatus.RESOLVED,
            decision: input.decision,
            resolution: input.resolution,
            refundPoisha: allocation.refundPoisha.toString(),
            releasePoisha: allocation.releasePoisha.toString(),
            ledgerPosted: allocation.digital,
            jobStatus: targetStatus,
            reason: input.reason,
          },
          context,
        ),
      });
    });
    this.notifications?.showOnPhones(notices);
    return {
      id,
      status: DisputeStatus.RESOLVED,
      decision: input.decision,
      refundPoisha: allocation.refundPoisha.toString(),
      releasePoisha: allocation.releasePoisha.toString(),
      ledgerPosted: allocation.digital,
      jobStatus: targetStatus,
    };
  }

  async campaignDryRun(
    input: CampaignDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    await this.assertSegmentTargetsExist(input.segment);
    const where = campaignWhere(segmentJson(input.segment));
    const count = await this.prisma.user.count({ where });
    await this.audit(
      actor,
      "ADMIN_NOTIFICATION_DRY_RUN",
      "NOTIFICATION_CAMPAIGN",
      null,
      null,
      {
        name: input.name,
        segment: segmentJson(input.segment),
        count,
      },
      context,
    );
    return {
      audienceCount: count,
      preview: { title: input.title, body: input.body },
      throttlePerMinute: input.throttlePerMinute,
    };
  }

  /**
   * Starts a campaign and sends its first batch. The rest goes out one batch
   * (`throttlePerMinute` recipients) per minute through `continueCampaigns`,
   * driven by CampaignRunner, until everyone in the frozen audience has it.
   */
  async sendCampaign(
    input: CampaignSendDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    await this.assertSegmentTargetsExist(input.segment);
    const segment = segmentJson(input.segment);
    const audienceCount = Math.min(
      await this.prisma.user.count({ where: campaignWhere(segment) }),
      CAMPAIGN_AUDIENCE_CAP,
    );
    const now = this.clock.now();
    const campaign = await this.prisma.$transaction(async (transaction) => {
      const saved = await transaction.notificationCampaign.create({
        data: {
          name: input.name,
          segment_json: segment,
          title: input.title,
          body: input.body,
          throttle_per_minute: input.throttlePerMinute,
          dry_run_count: audienceCount,
          sent_count: 0,
          status: audienceCount
            ? CampaignStatus.SENDING
            : CampaignStatus.COMPLETED,
          created_by: actor.userId,
          sent_at: audienceCount ? null : now,
        },
      });
      await transaction.auditLog.create({
        data: this.auditData(
          actor,
          "ADMIN_NOTIFICATION_CAMPAIGN_SENT",
          "NOTIFICATION_CAMPAIGN",
          saved.id,
          null,
          {
            name: input.name,
            segment,
            audienceCount,
            throttlePerMinute: input.throttlePerMinute,
            reason: input.reason,
          },
          context,
        ),
      });
      return saved;
    });
    const progress = audienceCount
      ? await this.sendCampaignBatch(campaign.id)
      : null;
    return {
      id: campaign.id,
      audienceCount,
      sentCount: progress?.sentCount ?? 0,
      status: progress?.status ?? campaign.status,
    };
  }

  /** A segment that names a location or group that does not exist is a typo. */
  private async assertSegmentTargetsExist(segment: CampaignSegmentDto) {
    if (segment.locationId) {
      const location = await this.prisma.location.findUnique({
        where: { id: segment.locationId },
        select: { id: true },
      });
      if (!location)
        throw segmentError("locationId", "No location with this id.");
    }
    if (segment.communityGroupId) {
      const group = await this.prisma.communityGroup.findUnique({
        where: { id: segment.communityGroupId },
        select: { id: true },
      });
      if (!group)
        throw segmentError(
          "communityGroupId",
          "No community group with this id.",
        );
    }
  }

  /** One batch for every campaign still sending (oldest first). */
  async continueCampaigns(): Promise<number> {
    const sending = await this.prisma.notificationCampaign.findMany({
      where: { status: CampaignStatus.SENDING },
      orderBy: { created_at: "asc" },
      select: { id: true },
      take: 20,
    });
    for (const campaign of sending) await this.sendCampaignBatch(campaign.id);
    return sending.length;
  }

  /**
   * Sends the next batch of one campaign. The row is locked, so two runners
   * never send the same batch; recipients who already have this campaign's
   * notification are skipped, and only users who existed when the campaign
   * was started are counted, so the audience does not grow while sending.
   */
  async sendCampaignBatch(campaignId: string) {
    let notices: Notification[] = [];
    const sent = await this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT id FROM notification_campaigns
        WHERE id = ${campaignId}::uuid AND status = ${CampaignStatus.SENDING}
        FOR UPDATE SKIP LOCKED`;
      if (!locked.length) return null;
      const campaign = await transaction.notificationCampaign.findUniqueOrThrow(
        {
          where: { id: campaignId },
        },
      );
      const take = Math.max(
        0,
        Math.min(
          campaign.throttle_per_minute,
          campaign.dry_run_count - campaign.sent_count,
        ),
      );
      const recipients = take
        ? await transaction.user.findMany({
            where: {
              AND: [
                campaignWhere(
                  (campaign.segment_json ?? {}) as Record<string, unknown>,
                ),
                { created_at: { lte: campaign.created_at } },
                {
                  notifications: {
                    none: {
                      type: "ADMIN_CAMPAIGN",
                      payload_json: {
                        path: ["campaignId"],
                        equals: campaign.id,
                      },
                    },
                  },
                },
              ],
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take,
          })
        : [];
      if (recipients.length)
        notices = await transaction.notification.createManyAndReturn({
          data: recipients.map((recipient) => ({
            user_id: recipient.id,
            type: "ADMIN_CAMPAIGN",
            title_key: campaign.title,
            body_key: campaign.body,
            payload_json: { campaignId: campaign.id },
          })),
        });
      const sentCount = campaign.sent_count + recipients.length;
      // Fewer recipients than asked for: the rest left the segment.
      const done =
        recipients.length < take || sentCount >= campaign.dry_run_count;
      const status = done ? CampaignStatus.COMPLETED : CampaignStatus.SENDING;
      await transaction.notificationCampaign.update({
        where: { id: campaign.id },
        data: {
          sent_count: sentCount,
          status,
          ...(done ? { sent_at: this.clock.now() } : {}),
        },
      });
      return { sentCount, status };
    });
    this.notifications?.showOnPhones(notices);
    return sent;
  }

  async campaigns(
    query: PageQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const rows = await this.prisma.notificationCampaign.findMany({
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      include: { actor: { select: { email: true } } },
      ...pageArgs(query),
    });
    await this.audit(
      actor,
      "ADMIN_NOTIFICATION_CAMPAIGNS_VIEWED",
      "NOTIFICATION_CAMPAIGN",
      null,
      null,
      { filters: { limit: query.limit, cursor: query.cursor ?? null } },
      context,
    );
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        title: row.title,
        audienceCount: row.dry_run_count,
        sentCount: row.sent_count,
        throttlePerMinute: row.throttle_per_minute,
        status: row.status,
        createdBy: row.actor.email,
        createdAt: row.created_at,
        completedAt: row.sent_at,
      })),
      query.limit,
    );
  }

  async analytics(actor: AdminActor, context: AdminRequestContext) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    const [completedJobs, newUsers, applications, cancellations] =
      await Promise.all([
        this.prisma.job.count({ where: { completed_at: { gte: since } } }),
        this.prisma.user.count({ where: { created_at: { gte: since } } }),
        this.prisma.application.count({
          where: { created_at: { gte: since } },
        }),
        this.prisma.job.count({
          where: {
            updated_at: { gte: since },
            status: {
              in: [
                JobStatus.CANCELLED_BY_CUSTOMER,
                JobStatus.CANCELLED_BY_WORKER,
              ],
            },
          },
        }),
      ]);
    await this.audit(
      actor,
      "ADMIN_ANALYTICS_VIEWED",
      "ANALYTICS",
      null,
      null,
      null,
      context,
    );
    return {
      periodDays: 7,
      completedJobs,
      newUsers,
      applications,
      cancellations,
      note: "Phase 13 adds materialised liquidity and cohort metrics.",
    };
  }

  async auditLogs(
    query: AuditLogQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const rows = await this.prisma.auditLog.findMany({
      where: auditWhere(query),
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      include: { actor: { select: { email: true } } },
      ...pageArgs(query),
    });
    await this.audit(
      actor,
      "ADMIN_AUDIT_LOG_VIEWED",
      "AUDIT_LOG",
      null,
      null,
      { filters: auditFilters(query) },
      context,
    );
    return pageResult(rows, query.limit);
  }

  /**
   * The filtered audit trail as CSV (newest first, at most
   * AUDIT_EXPORT_MAX_ROWS). Returned inside the JSON envelope because the
   * console's proxy relays JSON; the console saves it as a file. The export
   * itself is audited with its filters and row count.
   */
  async exportAuditLogs(
    query: AuditLogQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const rows = await this.prisma.auditLog.findMany({
      where: auditWhere(query),
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      include: { actor: { select: { email: true } } },
      take: AUDIT_EXPORT_MAX_ROWS + 1,
    });
    const truncated = rows.length > AUDIT_EXPORT_MAX_ROWS;
    const exported = rows.slice(0, AUDIT_EXPORT_MAX_ROWS);
    const header = [
      "created_at",
      "action",
      "entity",
      "entity_id",
      "actor_email",
      "actor_user_id",
      "ip",
      "user_agent",
      "before_json",
      "after_json",
    ];
    const lines = exported.map((row) =>
      [
        row.created_at.toISOString(),
        row.action,
        row.entity,
        row.entity_id,
        row.actor?.email ?? null,
        row.actor_user_id,
        row.ip,
        row.ua,
        row.before_json === null ? null : JSON.stringify(row.before_json),
        row.after_json === null ? null : JSON.stringify(row.after_json),
      ]
        .map(csvCell)
        .join(","),
    );
    const now = this.clock.now();
    await this.audit(
      actor,
      "ADMIN_AUDIT_LOG_EXPORTED",
      "AUDIT_LOG",
      null,
      null,
      { filters: auditFilters(query), rowCount: exported.length, truncated },
      context,
    );
    return {
      filename: `kaaj-audit-${now.toISOString().slice(0, 19).replace(/[:T]/gu, "-")}.csv`,
      rowCount: exported.length,
      truncated,
      csv: [header.join(","), ...lines].join("\r\n") + "\r\n",
    };
  }

  private audit(
    actor: AdminActor,
    action: string,
    entity: string,
    entityId: string | null,
    before: Prisma.InputJsonValue | null,
    after: Prisma.InputJsonValue | null,
    context: AdminRequestContext,
  ) {
    return this.prisma.auditLog.create({
      data: this.auditData(
        actor,
        action,
        entity,
        entityId,
        before,
        after,
        context,
      ),
    });
  }

  private auditCreate(
    actor: AdminActor,
    action: string,
    entity: string,
    entityId: string | null,
    before: Prisma.InputJsonValue | null,
    after: Prisma.InputJsonValue | null,
    context: AdminRequestContext,
  ) {
    return this.prisma.auditLog.create({
      data: this.auditData(
        actor,
        action,
        entity,
        entityId,
        before,
        after,
        context,
      ),
    });
  }

  private auditData(
    actor: AdminActor,
    action: string,
    entity: string,
    entityId: string | null,
    before: Prisma.InputJsonValue | null,
    after: Prisma.InputJsonValue | null,
    context: AdminRequestContext,
  ): Prisma.AuditLogUncheckedCreateInput {
    return {
      actor_user_id: actor.userId,
      action,
      entity,
      entity_id: entityId,
      before_json: before ?? Prisma.JsonNull,
      after_json: after ?? Prisma.JsonNull,
      ip: context.ip,
      ua: context.ua,
    };
  }
}

function serializeJob(job: any) {
  return {
    id: job.id,
    title: job.title,
    status: job.status,
    isFeatured: job.is_featured,
    poster: {
      id: job.poster_user_id,
      name: job.poster.profile?.display_name ?? "Unknown",
    },
    applicationsCount: job._count.applications,
    assignmentsCount: job._count.assignments,
    updatedAt: job.updated_at,
    history: job.status_history,
    // Everything a reviewer needs to decide on a post that waits.
    approval: job.approval_requested_at
      ? {
          requestedAt: job.approval_requested_at,
          description: job.description,
          categoryEn: job.category?.name_en ?? null,
          categoryBn: job.category?.name_bn ?? null,
          budgetMaxPoisha: job.budget_max_poisha?.toString() ?? null,
        }
      : null,
  };
}

function categoryData(input: CategoryDto): Prisma.CategoryUncheckedCreateInput {
  return {
    parent_id: input.parentId ?? null,
    slug: input.slug,
    name_en: input.nameEn,
    name_bn: input.nameBn,
    icon: input.icon,
    sort_order: input.sortOrder,
    is_active: input.isActive,
    requires_manual_approval: input.requiresManualApproval,
    min_age: input.minAge,
    requires_certificate: input.requiresCertificate,
    requires_identity: input.requiresIdentity,
    requires_poster_identity: input.requiresPosterIdentity,
    requires_references: input.requiresReferences,
    requires_licence: input.requiresLicence,
    safety_notice: input.safetyNotice,
    unsafe_for_students: input.unsafeForStudents,
  };
}

function serializeCategory(item: any) {
  return {
    id: item.id,
    parentId: item.parent_id,
    slug: item.slug,
    nameEn: item.name_en,
    nameBn: item.name_bn,
    icon: item.icon,
    sortOrder: item.sort_order,
    isActive: item.is_active,
    requiresManualApproval: item.requires_manual_approval,
    minAge: item.min_age,
    requiresCertificate: item.requires_certificate,
    requiresIdentity: item.requires_identity,
    requiresPosterIdentity: item.requires_poster_identity,
    requiresReferences: item.requires_references,
    requiresLicence: item.requires_licence,
    safetyNotice: item.safety_notice,
    unsafeForStudents: item.unsafe_for_students,
  };
}

function locationData(input: LocationDto): Prisma.LocationUncheckedCreateInput {
  return {
    parent_id: input.parentId ?? null,
    type: input.type,
    name_en: input.nameEn,
    name_bn: input.nameBn,
    lat: input.lat,
    lng: input.lng,
    radius_km: input.radiusKm,
    is_active: input.isActive,
  };
}

function serializeLocation(item: any) {
  return {
    id: item.id,
    parentId: item.parent_id,
    type: item.type,
    nameEn: item.name_en,
    nameBn: item.name_bn,
    lat: item.lat?.toString() ?? null,
    lng: item.lng?.toString() ?? null,
    radiusKm: item.radius_km?.toString() ?? null,
    isActive: item.is_active,
  };
}

function diffKeys(
  before: Prisma.JsonValue,
  after: Record<string, unknown>,
): string[] {
  const previous =
    before && typeof before === "object" && !Array.isArray(before)
      ? (before as Record<string, unknown>)
      : {};
  return [...new Set([...Object.keys(previous), ...Object.keys(after)])].filter(
    (key) => JSON.stringify(previous[key]) !== JSON.stringify(after[key]),
  );
}

/** The parent each location type sits in (a city is the top). */
const LOCATION_PARENT_TYPE: Record<LocationType, LocationType | null> = {
  CITY: null,
  THANA: LocationType.CITY,
  AREA: LocationType.THANA,
};

/** A generous box around Bangladesh (Teknaf to Tetulia, Sundarbans to Sylhet). */
const BANGLADESH = { minLat: 20.5, maxLat: 26.7, minLng: 88.0, maxLng: 92.7 };

function fieldError(field: string, code: string, message: string) {
  return new BadRequestException({
    code,
    message,
    messageKey: `error.admin.${code.toLowerCase()}`,
    field,
    details: [{ field, rules: [code.toLowerCase()] }],
  });
}

const locationError = (field: string, message: string) =>
  fieldError(field, "LOCATION_INVALID", message);
const segmentError = (field: string, message: string) =>
  fieldError(`segment.${field}`, "CAMPAIGN_SEGMENT_INVALID", message);

/** The validated segment as stored on the campaign (only known keys). */
function segmentJson(segment: CampaignSegmentDto): Record<string, string> {
  return Object.fromEntries(
    Object.entries({
      status: segment.status,
      role: segment.role,
      locationId: segment.locationId,
      communityGroupId: segment.communityGroupId,
    }).filter((entry): entry is [string, string] => !!entry[1]),
  );
}

function auditWhere(query: AuditLogQueryDto): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (query.action) and.push({ action: query.action });
  if (query.entity) and.push({ entity: query.entity });
  if (query.entityId) and.push({ entity_id: query.entityId });
  if (query.actorEmail)
    and.push({
      actor: { email: { equals: query.actorEmail, mode: "insensitive" } },
    });
  if (query.from || query.to)
    and.push({
      created_at: {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      },
    });
  // Every list view writes a *_VIEWED row; this hides them.
  if (query.changesOnly) and.push({ NOT: { action: { endsWith: "_VIEWED" } } });
  if (query.search)
    and.push({
      OR: [
        { action: { contains: query.search, mode: "insensitive" } },
        { entity: { contains: query.search, mode: "insensitive" } },
      ],
    });
  return and.length ? { AND: and } : {};
}

function auditFilters(query: AuditLogQueryDto): Prisma.InputJsonObject {
  return {
    action: query.action ?? null,
    entity: query.entity ?? null,
    entityId: query.entityId ?? null,
    actorEmail: query.actorEmail ?? null,
    from: query.from ?? null,
    to: query.to ?? null,
    changesOnly: query.changesOnly ?? false,
    search: query.search ?? null,
  };
}

/**
 * One CSV cell: quoted when needed, and prefixed with ' when it could be read
 * as a spreadsheet formula (=, +, -, @, tab, CR), since audit rows hold text
 * that users typed.
 */
export function csvCell(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const safe = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;
  return /[",\r\n]/u.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function campaignWhere(
  segment: Record<string, unknown>,
): Prisma.UserWhereInput {
  const status =
    typeof segment.status === "string" &&
    Object.values(UserStatus).includes(segment.status as UserStatus)
      ? (segment.status as UserStatus)
      : UserStatus.ACTIVE;
  const role = typeof segment.role === "string" ? segment.role : undefined;
  const uuid = (value: unknown) =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
      value,
    )
      ? value
      : undefined;
  // P3.6 platform announcements: by area (incl. what lies inside it) or to
  // a community group's active members.
  const locationId = uuid(segment.locationId);
  const communityGroupId = uuid(segment.communityGroupId);
  return {
    status,
    deleted_at: null,
    ...(role && ["CUSTOMER", "WORKER", "BUSINESS", "MENTOR"].includes(role)
      ? { role_modes: { has: role as any } }
      : {}),
    ...(locationId
      ? {
          profile: {
            primary_location: {
              OR: [
                { id: locationId },
                { parent_id: locationId },
                { parent: { parent_id: locationId } },
              ],
            },
          },
        }
      : {}),
    ...(communityGroupId
      ? {
          community_memberships: {
            some: { group_id: communityGroupId, status: "ACTIVE" },
          },
        }
      : {}),
  };
}

/** One of these can go back to waiting; a waiting one already is. */
const UNSTICKABLE_APPLICATION_STATUSES: ApplicationStatus[] = [
  ApplicationStatus.SHORTLISTED,
  ApplicationStatus.REJECTED,
  ApplicationStatus.EXPIRED,
];

function serializeSkill(skill: {
  id: string;
  category_id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  is_active: boolean;
}) {
  return {
    id: skill.id,
    categoryId: skill.category_id,
    slug: skill.slug,
    nameEn: skill.name_en,
    nameBn: skill.name_bn,
    isActive: skill.is_active,
  };
}

/** Which photo of an identity request this is; null for any other paper. */
function identitySide(
  documents: Prisma.JsonValue,
  documentId: string,
): "NID" | "SELFIE" | null {
  const pair = (
    documents as { identityDocuments?: Record<string, unknown> } | null
  )?.identityDocuments;
  if (pair?.nidDocumentId === documentId) return "NID";
  return pair?.selfieDocumentId === documentId ? "SELFIE" : null;
}
