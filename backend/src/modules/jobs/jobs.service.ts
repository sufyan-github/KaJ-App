import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
  Optional,
  HttpStatus,
} from "@nestjs/common";
import {
  ApplicationStatus,
  AssignmentStatus,
  JobActorType,
  JobStatus,
  JobType,
  PaymentModel,
  Prisma,
  RoleMode,
  TrustLevel,
  UserStatus,
  type Job,
  BusinessMemberRole,
  BusinessStage,
  VerificationStatus,
  WorkArrangement,
} from "@prisma/client";

import { PrismaService } from "../../infra/prisma/prisma.service";
import { KajHttpException } from "../../common/errors/kaj-http.exception";
import { businessErrors } from "../business/business.errors";
import { ACTIVE_ACCOUNT } from "../safety/account-cascade";
import { assertNoGenderRestriction } from "./gender-restriction";
import { isVerifiedBusiness } from "../business/business-labels";
import { CLOCK, type Clock } from "../../common/time/clock";
import { AvailabilityService } from "../availability/availability.service";
import { MatchingService } from "../matching/matching.service";
import { NotificationsService } from "../notifications/notifications.service";
import { FeatureSwitches } from "../feature-switches/feature-switches";
import { FeatureSwitchesService } from "../feature-switches/feature-switches.service";
import { isOfficialAccount } from "../official-content/official-account";
import { ChatService } from "../chat/chat.service";
import {
  AcceptApplicationDto,
  ApplyToJobDto,
  CancelAssignmentDto,
  CreateBookingRequestDto,
  CreateJobDto,
  JobFeedQueryDto,
} from "./dto/jobs.dto";
import {
  calculateCancellation,
  defaultCancellationPolicy,
  type CancellationActor,
  type CancellationPreview,
  type CancellationPolicy,
} from "./cancellation/cancellation.calculator";
import { JobStateMachine } from "./state-machine/job-state.machine";
import { recurrenceRuleJson } from "./recurrence/recurrence";
import { RecurrenceService } from "./recurrence/recurrence.service";
import { hasTrust } from "../verification/trust-level";
import {
  type HiringRequirement,
  posterRequirementGaps,
  workerRequirementGaps,
} from "./hiring-policy";
import { calculateBreakdown, globalFeeRule } from "../payments/fee-resolver";
import { PaymentsService } from "../payments/payments.service";
import { JobAlertsService } from "../job-alerts/job-alerts.service";
import {
  maskPublicDisplayName,
  visibleDisplayName,
} from "../users/public-profile.projection";
import { EngagementService } from "../safety/engagement.service";
import { UserBlocksService } from "../safety/user-blocks.service";
import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { withinLocation } from "../../common/location-scope";
import {
  CLOSABLE,
  dueForExpiry,
  endOpenJob,
  jobNotClosable,
} from "./close-job";
import { managesJob } from "../business/job-managers";
import { callName } from "../users/call-name";
import { isNight, replyDeadline } from "./reply-window";
import {
  canRelease,
  jobFacts,
  jobFactsSelect,
  WAITING_APPLICATIONS,
} from "./work-facts";
import { assertWork, isWork, WORK_ONLY } from "./opportunity";
import {
  assertOpenWorkInput,
  assertOpenWorkPublishable,
  isOpenWork,
  openWorkExpiry,
  openWorkStart,
} from "./open-work";
import { CursorQueryDto } from "../../common/api/cursor-query.dto";
import { disputeEligibility } from "../disputes/dispute-eligibility";

// Anyone signed in may read these; every other state is private to the
// poster and the workers who applied or were assigned.
const PUBLICLY_OPEN_STATUSES: readonly JobStatus[] = [
  JobStatus.PUBLISHED,
  JobStatus.APPLICATIONS_OPEN,
];

export const jobInclude = {
  category: { select: { id: true, name_bn: true, name_en: true } },
  subcategory: { select: { id: true, name_bn: true, name_en: true } },
  location: { select: { id: true, name_bn: true, name_en: true } },
  skills: {
    include: { skill: { select: { id: true, name_bn: true, name_en: true } } },
  },
  schedules: true,
  business_profile: {
    select: {
      id: true,
      business_name: true,
      stage: true,
      verification_status: true,
      suspended_at: true,
      deleted_at: true,
    },
  },
} satisfies Prisma.JobInclude;

@Injectable()
export class JobsService {
  private readonly states = new JobStateMachine();

  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly matching?: MatchingService,
    private readonly notifications?: NotificationsService,
    @Optional() @Inject(CLOCK) private readonly clock?: Clock,
    @Optional() private readonly chat?: ChatService,
    @Optional() private readonly recurrence?: RecurrenceService,
    @Optional() private readonly payments?: PaymentsService,
    @Optional() private readonly jobAlerts?: JobAlertsService,
    @Optional() private readonly userBlocks?: UserBlocksService,
    @Optional() private readonly engagementService?: EngagementService,
    @Optional() private readonly switches?: FeatureSwitchesService,
  ) {}

  private get engagement() {
    return this.engagementService ?? new EngagementService(this.prisma);
  }

  private now() {
    return this.clock?.now() ?? new Date();
  }

  private get blocks() {
    return this.userBlocks ?? new UserBlocksService(this.prisma);
  }

  async create(posterUserId: string, input: CreateJobDto) {
    if (input.jobType === JobType.RECURRING && !input.recurrenceRule) {
      throw new BadRequestException(
        "Recurring jobs require a recurrence rule.",
      );
    }
    if (input.jobType !== JobType.RECURRING && input.recurrenceRule) {
      throw new BadRequestException(
        "Only recurring jobs can have a recurrence rule.",
      );
    }
    if (input.recurrenceRule) await this.recurrence?.assertEnabled();
    assertSingleWorker(input.workersRequired ?? 1);
    // W16: a budget's minimum can't be above its maximum.
    if (
      input.budgetMinPoisha !== undefined &&
      input.budgetMaxPoisha !== undefined &&
      BigInt(input.budgetMinPoisha) > BigInt(input.budgetMaxPoisha)
    )
      throw new BadRequestException({
        code: "VALIDATION_FAILED",
        message: "The highest budget must be at least the lowest.",
        messageKey: "error.validation.failed",
        field: "budgetMaxPoisha",
      });
    assertNoGenderRestriction(input);
    assertOpenWorkInput(input);
    await this.assertActiveReferences(input.categoryId, input.locationId);
    if (input.businessProfileId)
      await assertCanPostForBusiness(
        this.prisma,
        posterUserId,
        input.businessProfileId,
      );
    const window = parseWindow(input.startsAt, input.endsAt);
    const job = await this.prisma.$transaction(async (transaction) => {
      // A poster's rating lives on the customer profile; a business-only
      // account gets one with its first job (activation no longer adds it).
      await transaction.customerProfile.upsert({
        where: { user_id: posterUserId },
        update: {},
        create: { user_id: posterUserId },
      });
      // Online work has no place, so the poster's own pin is not copied.
      const site =
        input.workArrangement === WorkArrangement.REMOTE
          ? { lat: null, lng: null }
          : await siteCoordinates(transaction, posterUserId, input);
      const created = await transaction.job.create({
        data: {
          poster_user_id: posterUserId,
          title: input.title.trim(),
          description: input.description.trim(),
          category_id: input.categoryId,
          subcategory_id: input.subcategoryId,
          business_profile_id: input.businessProfileId ?? null,
          ...(input.workArrangement
            ? { work_arrangement: input.workArrangement }
            : {}),
          flexible_hours: input.flexibleHours ?? false,
          due_at: input.dueAt ? new Date(input.dueAt) : null,
          begins_at: input.beginsAt ? new Date(input.beginsAt) : null,
          days_per_week: input.daysPerWeek ?? null,
          hours_per_day: input.hoursPerDay ?? null,
          student_friendly: input.studentFriendly ?? false,
          lat: site.lat,
          lng: site.lng,
          job_type: input.jobType,
          payment_model: input.paymentModel,
          budget_min_poisha: toBigInt(input.budgetMinPoisha),
          budget_max_poisha: toBigInt(input.budgetMaxPoisha),
          location_id: input.locationId,
          area_label: input.areaLabel?.trim(),
          starts_at: window?.startsAt,
          ends_at: window?.endsAt,
          workers_required: input.workersRequired ?? 1,
          recurrence_rule: input.recurrenceRule
            ? recurrenceRuleJson(input.recurrenceRule)
            : undefined,
          skills: {
            create: [...new Set(input.skillIds)].map((skillId) => ({
              skill_id: skillId,
            })),
          },
          schedules: {
            create: (input.schedules ?? []).map((schedule) => ({
              date: schedule.date ? new Date(schedule.date) : undefined,
              day_of_week: schedule.dayOfWeek,
              start_time: parseTime(schedule.startTime),
              end_time: parseTime(schedule.endTime),
            })),
          },
        },
        include: jobInclude,
      });
      await this.states.recordInitialDraft(
        transaction,
        created.id,
        posterUserId,
      );
      return created;
    });
    return serializeJob(job);
  }

  async publish(posterUserId: string, jobId: string) {
    const job = await this.ownedJob(posterUserId, jobId);
    assertWork(job);
    if (job.status !== JobStatus.DRAFT) {
      throw new ConflictException("Only draft jobs can be published.");
    }
    validatePublishable(job);
    await this.assertPosterEligible(posterUserId, job.category_id);
    // Still allowed to post for that business (not removed, not suspended).
    if (job.business_profile_id)
      await assertCanPostForBusiness(
        this.prisma,
        posterUserId,
        job.business_profile_id,
      );
    if (job.job_type === JobType.RECURRING) {
      if (!job.recurrence_rule) {
        throw new BadRequestException(
          "Recurring jobs require a recurrence rule.",
        );
      }
      await this.recurrence?.assertEnabled();
    }
    const category = await this.prisma.category.findUniqueOrThrow({
      where: { id: job.category_id },
      select: { requires_manual_approval: true },
    });
    if (
      category.requires_manual_approval ||
      (await this.waitsForStaff(posterUserId))
    ) {
      // Stays a draft, which nobody else can see, until KAAJ decides. Asking
      // twice keeps the first place in the queue.
      return serializeJob(
        await this.prisma.job.update({
          where: { id: jobId },
          data: {
            approval_requested_at: job.approval_requested_at ?? this.now(),
            approval_note: null,
          },
          include: jobInclude,
        }),
      );
    }
    return this.openForApplications(job);
  }

  /** With the switch on every post waits, except what the KAAJ team posts. */
  private async waitsForStaff(posterUserId: string): Promise<boolean> {
    if (!(await this.switches?.isOn(FeatureSwitches.jobApproval))) return false;
    const poster = await this.prisma.user.findUniqueOrThrow({
      where: { id: posterUserId },
      select: { email: true },
    });
    return !isOfficialAccount(poster);
  }

  /**
   * KAAJ's answer to a post in a category that needs approval: it opens now,
   * or goes back to the poster with the reason.
   */
  async decideApproval(jobId: string, approve: boolean, reason: string) {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, deleted_at: null },
      include: {
        ...jobInclude,
        poster: { select: { status: true } },
      },
    });
    if (!job) throw new NotFoundException();
    if (job.status !== JobStatus.DRAFT || !job.approval_requested_at)
      throw new ConflictException("This job is not waiting for approval.");
    if (approve) {
      if (job.poster.status !== UserStatus.ACTIVE)
        throw new ConflictException("The poster's account is not active.");
      validatePublishable(job);
      await this.assertPosterEligible(job.poster_user_id, job.category_id);
    }
    // Only one of two decisions made at once goes through.
    const { count } = await this.prisma.job.updateMany({
      where: {
        id: jobId,
        status: JobStatus.DRAFT,
        approval_requested_at: job.approval_requested_at,
      },
      data: {
        approval_requested_at: null,
        approval_note: approve ? null : reason,
      },
    });
    if (count === 0)
      throw new ConflictException("This job is not waiting for approval.");
    if (approve) await this.openForApplications(job);
    await this.notifications?.create({
      userId: job.poster_user_id,
      type: approve ? "JOB_APPROVED" : "JOB_NOT_APPROVED",
      title: approve ? "আপনার কাজ প্রকাশ হয়েছে" : "কাজটা প্রকাশ করা যায়নি",
      body: approve
        ? `"${job.title}" এখন সবাই দেখতে পাচ্ছে।`
        : `"${job.title}": ${reason}`,
      payload: { route: `/jobs/${jobId}`, jobId },
      dedupeKey: `job:${jobId}:approval:${job.approval_requested_at.getTime()}`,
    });
  }

  private async openForApplications(job: Job) {
    const jobId = job.id;
    const posterUserId = job.poster_user_id;
    const updated = await this.prisma.$transaction(async (transaction) => {
      const published = await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.PUBLISHED,
        { type: JobActorType.POSTER, userId: posterUserId },
      );
      await transaction.job.update({
        where: { id: jobId },
        data: {
          published_at: new Date(),
          expires_at: isOpenWork(job)
            ? openWorkExpiry(job, this.now())
            : (job.starts_at ?? new Date(Date.now() + 14 * 86_400_000)),
        },
      });
      await this.states.transitionInTransaction(
        transaction,
        published,
        JobStatus.APPLICATIONS_OPEN,
        { type: JobActorType.SYSTEM },
      );
      return transaction.job.findUniqueOrThrow({
        where: { id: jobId },
        include: jobInclude,
      });
    });
    if (job.job_type === JobType.RECURRING) {
      await this.recurrence?.generate(jobId);
    }
    // Runs after the publish transaction; it logs and swallows its own errors.
    await this.jobAlerts?.notifyForPublishedJob(updated);
    return serializeJob(updated);
  }

  async feed(userId: string, query: JobFeedQueryDto) {
    // Own jobs and jobs of anyone in a block with the viewer stay out.
    const hidden = await this.blocks.hiddenFrom(userId);
    // P3.7: home-based / remote / flexible work filters, or my preferences.
    const preferences =
      query.matchMyPreferences === "true"
        ? await this.prisma.workerProfile.findUnique({
            where: { user_id: userId },
            select: {
              preferred_arrangements: true,
              prefers_flexible_hours: true,
            },
          })
        : null;
    const arrangements = query.workArrangement
      ? (query.workArrangement.split(",") as WorkArrangement[])
      : preferences?.preferred_arrangements.length
        ? preferences.preferred_arrangements
        : undefined;
    // W13: "false" asks for jobs without flexible hours; it used to be
    // ignored.
    const flexible =
      query.flexibleHours === "true"
        ? true
        : query.flexibleHours === "false"
          ? false
          : preferences?.prefers_flexible_hours === true
            ? true
            : undefined;
    const text = query.q?.trim();
    const featuredFirst =
      (await this.switches?.isOn(FeatureSwitches.featuredJobs, userId)) ?? true;
    const jobs = await this.prisma.job.findMany({
      where: {
        ...WORK_ONLY,
        status: JobStatus.APPLICATIONS_OPEN,
        invite_only: false,
        deleted_at: null,
        poster_user_id: { notIn: [userId, ...hidden] },
        // DB-3: nothing from a suspended, banned or deleting account.
        poster: ACTIVE_ACCOUNT,
        AND: [
          { OR: [{ expires_at: null }, { expires_at: { gt: this.now() } }] },
          // W13: free-text search on title and description; R7 (M7) also
          // the category, subcategory and skill names, in English or Bangla.
          ...(text ? [textSearch(text)] : []),
        ],
        category_id: query.categoryId,
        // W13: a thana or city also finds its areas' jobs.
        location: withinLocation(query.locationId),
        skills: query.skillId
          ? { some: { skill_id: query.skillId } }
          : undefined,
        ...(arrangements ? { work_arrangement: { in: arrangements } } : {}),
        job_type: query.jobType,
        ...(query.studentFriendly ? { student_friendly: true } : {}),
        ...(flexible !== undefined ? { flexible_hours: flexible } : {}),
      },
      include: jobInclude,
      // id breaks ties so cursor pages never overlap or skip.
      orderBy: [
        ...(featuredFirst ? [{ is_featured: "desc" as const }] : []),
        { published_at: "desc" },
        { id: "desc" },
      ],
      ...pageArgs({ limit: query.limit ?? 50, cursor: query.cursor }),
    });
    const page = pageResult(jobs, query.limit ?? 50);
    jobs.splice(page.items.length);
    const availabilityByJob = new Map<
      string,
      { timeCompatibility: string; availabilityCoverage: number | null }
    >();
    // W13: availableOnly needs the availability even outside "for me".
    if (query.scope === "for-me" || query.availableOnly === "true") {
      await Promise.all(
        jobs.map(async (job) => {
          if (!job.starts_at || !job.ends_at) {
            availabilityByJob.set(job.id, {
              timeCompatibility: "NOT_SCHEDULED",
              availabilityCoverage: null,
            });
            return;
          }
          const result = await this.availability.evaluate(
            userId,
            { startsAt: job.starts_at, endsAt: job.ends_at },
            1,
          );
          availabilityByJob.set(job.id, {
            timeCompatibility: result.isAvailable ? "AVAILABLE" : "UNAVAILABLE",
            availabilityCoverage: result.coverage,
          });
        }),
      );
    }
    const visibleJobs =
      query.availableOnly === "true"
        ? jobs.filter(
            (job) =>
              availabilityByJob.get(job.id)?.timeCompatibility === "AVAILABLE",
          )
        : jobs;
    if (query.scope === "for-me" && this.matching) {
      const ranked = await this.matching.scoreJobsForWorker(
        userId,
        visibleJobs,
      );
      return {
        items: ranked.map(({ job, match }) => ({
          ...serializeJob(job),
          ...availabilityByJob.get(job.id),
          matchScore: match.score,
          matchReasons: match.reasons,
          matchComponents: match.components,
        })),
        nextCursor: page.nextCursor,
      };
    }
    return {
      items: visibleJobs.map((job) => ({
        ...serializeJob(job),
        ...availabilityByJob.get(job.id),
      })),
      nextCursor: page.nextCursor,
    };
  }

  async suggestedWorkers(posterUserId: string, jobId: string) {
    const job = await this.prisma.job.findFirst({
      where: { ...WORK_ONLY, id: jobId, deleted_at: null },
      include: { skills: true },
    });
    if (!job || !(await managesJob(this.prisma, posterUserId, job)))
      throw new NotFoundException();
    if (!this.matching) return { items: [] };
    const ranked = await this.matching.suggestedWorkers(
      job,
      await this.blocks.hiddenFrom(posterUserId),
    );
    // One name rule (R1): masked unless shown by choice or already hired.
    const hiredWith = await this.engagement.hiredWith(
      posterUserId,
      ranked.map(({ worker }) => worker.id),
    );
    return {
      items: ranked.map(({ worker, match }) => ({
        id: worker.id,
        displayName: visibleDisplayName(worker.profile?.display_name ?? "", {
          showFullName: worker.profile?.show_full_name ?? false,
          hired: hiredWith.has(worker.id),
        }),
        ratingAverage: worker.worker_profile?.rating_avg.toString() ?? "0",
        experienceYears: worker.worker_profile?.experience_years ?? 0,
        skills: worker.skills.map((item) => ({
          nameEn: item.skill.name_en,
          nameBn: item.skill.name_bn,
        })),
        matchScore: match.score,
        matchReasons: match.reasons,
      })),
    };
  }

  async mine(posterUserId: string) {
    const jobs = await this.prisma.job.findMany({
      // Learning opportunities have their own list (/learning-opportunities/mine).
      where: { ...WORK_ONLY, poster_user_id: posterUserId, deleted_at: null },
      include: jobInclude,
      orderBy: { created_at: "desc" },
      take: 100,
    });
    return { items: jobs.map(serializeJob) };
  }

  async get(jobId: string, viewerUserId: string) {
    const job = await this.prisma.job.findFirst({
      // R7 B5: learning rows are read through the learning routes.
      where: { ...WORK_ONLY, id: jobId, deleted_at: null },
      include: {
        ...jobInclude,
        poster: {
          select: {
            id: true,
            profile: {
              select: {
                display_name: true,
                trust_level: true,
                show_full_name: true,
              },
            },
            badges: {
              where: { revoked_at: null },
              select: { badge: { select: { slug: true } } },
            },
          },
        },
        applications: {
          where: { worker_user_id: viewerUserId },
          select: { status: true },
          take: 1,
        },
        assignments: {
          where: { worker_user_id: viewerUserId },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!job) throw new NotFoundException();
    const viewerIsPoster = job.poster_user_id === viewerUserId;
    const involved =
      viewerIsPoster ||
      job.applications.length > 0 ||
      job.assignments.length > 0;
    if (
      !involved &&
      (job.invite_only || !PUBLICLY_OPEN_STATUSES.includes(job.status))
    ) {
      throw new NotFoundException();
    }
    // A blocked pair can't see each other's jobs, open or not.
    if (
      !viewerIsPoster &&
      (await this.blocks.between(viewerUserId, job.poster_user_id))
    ) {
      throw new NotFoundException();
    }
    // Raw, so that being looked at does not count as a change of the job.
    if (!viewerIsPoster)
      await this.prisma
        .$executeRaw`UPDATE "jobs" SET "views_count" = "views_count" + 1 WHERE "id" = ${jobId}::uuid`;
    const { poster, applications, assignments: _assignments, ...rest } = job;
    const displayName = poster.profile?.display_name ?? "";
    return {
      ...serializeJob(rest),
      poster: {
        id: poster.id,
        // Same rule as the chat list: masked until a confirmed hire,
        // unless the poster chose to show their full name.
        displayName: viewerIsPoster
          ? displayName
          : visibleDisplayName(displayName, {
              showFullName: poster.profile?.show_full_name ?? false,
              hired: await this.engagement.hired(viewerUserId, poster.id),
            }),
        trustLevel: poster.profile?.trust_level ?? TrustLevel.NONE,
        badges: poster.badges.map(({ badge }) => badge.slug),
      },
      viewerApplicationStatus: applications[0]?.status ?? null,
      viewerIsPoster,
    };
  }

  async apply(workerUserId: string, jobId: string, input: ApplyToJobDto) {
    const [job, worker] = await Promise.all([
      this.prisma.job.findFirst({
        where: {
          id: jobId,
          status: JobStatus.APPLICATIONS_OPEN,
          invite_only: false,
          deleted_at: null,
        },
      }),
      this.prisma.user.findFirst({
        where: { id: workerUserId, deleted_at: null },
        select: {
          status: true,
          reverification_required: true,
          profile: { select: { trust_level: true } },
        },
      }),
    ]);
    if (!job) throw new NotFoundException();
    if (!worker) throw new NotFoundException();
    assertWork(job);
    if (job.poster_user_id === workerUserId) {
      throw new ForbiddenException(
        "A job poster cannot apply to their own job.",
      );
    }
    if (job.expires_at && job.expires_at <= this.now()) {
      throw new ConflictException({
        code: "JOB_EXPIRED",
        message: "This job is no longer taking applications.",
        messageKey: "error.job.expired",
      });
    }
    await this.assertWorkerEligible(
      workerUserId,
      job.poster_user_id,
      job.category_id,
      "applying",
    );
    let window: { startsAt: Date; endsAt: Date } | null = null;
    if (!isOpenWork(job)) {
      window =
        parseWindow(input.proposedStartsAt, input.proposedEndsAt) ?? null;
      if (!window)
        throw new BadRequestException("Both slot start and end are required.");
      this.assertFutureSlot(window.startsAt);
      if (await this.availability.isTaken(workerUserId, window)) {
        throw slotUnavailable("Worker is not available for this slot.");
      }
    }
    const application = await this.prisma
      .$transaction(async (transaction) => {
        const answer = {
          message: input.message?.trim() ?? null,
          proposed_price_poisha: toBigInt(input.proposedPricePoisha) ?? null,
          proposed_starts_at: window?.startsAt ?? null,
          proposed_ends_at: window?.endsAt ?? null,
        };
        // Taken back earlier: the same person may change their mind again.
        const { count: again } = await transaction.application.updateMany({
          where: {
            job_id: jobId,
            worker_user_id: workerUserId,
            status: ApplicationStatus.WITHDRAWN,
            assignments: { none: {} },
          },
          data: {
            ...answer,
            status: ApplicationStatus.PENDING,
            withdrawn_at: null,
            responded_at: null,
          },
        });
        const created = again
          ? await transaction.application.findUniqueOrThrow({
              where: {
                job_id_worker_user_id: {
                  job_id: jobId,
                  worker_user_id: workerUserId,
                },
              },
            })
          : await transaction.application.create({
              data: {
                job_id: jobId,
                worker_user_id: workerUserId,
                ...answer,
              },
            });
        await transaction.job.update({
          where: { id: jobId },
          data: { applications_count: { increment: 1 } },
        });
        return created;
      })
      .catch((error: unknown) => {
        // The database unique constraint remains the race-safe source of truth.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw new ConflictException({
            code: "ALREADY_APPLIED",
            message: "You have already applied to this job.",
            messageKey: "error.jobs.already_applied",
          });
        }
        throw error;
      });
    await this.tell({
      userId: job.poster_user_id,
      type: "JOB_APPLICATION_RECEIVED",
      text: "work.applied",
      jobId: job.id,
      aboutUserId: workerUserId,
      pricePoisha: application.proposed_price_poisha,
      payload: { route: "/jobs" },
      dedupeKey: `application:${application.id}`,
    });
    await this.chat?.systemMessageForJob(
      jobId,
      workerUserId,
      "কর্মী কাজটিতে আবেদন করেছেন। নিরাপত্তার জন্য আলোচনা ও পেমেন্ট KAAJ-এ রাখুন।",
    );
    return serializeApplication(application);
  }

  /** R3: paged (limit, cursor; 100 by default). */
  async listApplications(
    posterUserId: string,
    jobId: string,
    query: CursorQueryDto = {},
  ) {
    const job = await this.ownedJob(posterUserId, jobId);
    // R7 B5: a learning row's applicants are on the learning routes.
    if (!isWork(job)) throw new NotFoundException();
    const limit = query.limit ?? 100;
    const hidden = await this.blocks.hiddenFrom(posterUserId);
    const rows = await this.prisma.application.findMany({
      where: {
        job_id: jobId,
        worker_user_id: { notIn: hidden },
        status: { not: ApplicationStatus.WITHDRAWN },
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      include: { worker: { select: applicantSelect } },
      ...pageArgs({ limit, cursor: query.cursor }),
    });
    const { items: applications, nextCursor } = pageResult(rows, limit);
    return {
      items: applications.map((application) => ({
        ...serializeApplication(application),
        applicant: applicantSummary(application.worker),
      })),
      nextCursor,
    };
  }

  async listAssignments(userId: string, query: CursorQueryDto = {}) {
    // DB-4: the minute runner reconciles; reading no longer does.
    const limit = query.limit ?? 100;
    const rows = await this.prisma.assignment.findMany({
      where: {
        // W2: learning enrolments have their own routes.
        job: WORK_ONLY,
        OR: [{ worker_user_id: userId }, { job: { poster_user_id: userId } }],
      },
      include: {
        job: {
          select: {
            title: true,
            poster_user_id: true,
            status: true,
            ...workAmount,
          },
        },
        payments: { orderBy: { created_at: "desc" }, take: 1 },
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      ...pageArgs({ limit, cursor: query.cursor }),
    });
    const { items: assignments, nextCursor } = pageResult(rows, limit);
    const workedBefore = await this.workedTogether(
      userId,
      assignments
        .filter((item) => isRequestFor(userId, item))
        .map((item) => item.job.poster_user_id),
    );
    return {
      nextCursor,
      items: assignments.map((assignment) => ({
        ...serializeAssignment(assignment),
        isRepeatCustomer:
          isRequestFor(userId, assignment) &&
          workedBefore.has(assignment.job.poster_user_id),
        title: assignment.job.title,
        ...serializeWorkAmount(assignment.job),
        jobStatus: assignment.job.status,
        confirmationDeadlineAt:
          assignment.confirmation_deadline_at?.toISOString() ?? null,
        submittedAt: assignment.submitted_at?.toISOString() ?? null,
        completionDueAt: assignment.completion_due_at?.toISOString() ?? null,
        isWorker: assignment.worker_user_id === userId,
        isPoster: assignment.job.poster_user_id === userId,
        posterUserId: assignment.job.poster_user_id,
        payment: assignment.payments[0]
          ? serializeCashPayment(assignment.payments[0])
          : null,
      })),
    };
  }

  async getAssignment(userId: string, assignmentId: string) {
    // DB-4: only this assignment is brought up to date on read.
    await this.reconcileDueAssignments(userId, assignmentId);
    const assignment = await this.prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        job: WORK_ONLY,
        OR: [{ worker_user_id: userId }, { job: { poster_user_id: userId } }],
      },
      include: {
        job: {
          include: {
            status_history: { orderBy: { created_at: "asc" } },
            location: { select: { name_bn: true, name_en: true } },
          },
        },
        contracts: { orderBy: { version: "desc" } },
        payments: { orderBy: { created_at: "desc" }, take: 1 },
        disputes: {
          select: { id: true, status: true },
          orderBy: { created_at: "desc" },
          take: 1,
        },
      },
    });
    if (!assignment) throw new NotFoundException();
    await this.markSeen(userId, [assignment]);
    const dispute = disputeEligibility({
      jobStatus: assignment.job.status,
      jobCompletedAt: assignment.job.completed_at,
      submittedAt: assignment.submitted_at,
      jobUpdatedAt: assignment.job.updated_at,
      hasDispute: assignment.disputes.length > 0,
      now: this.now(),
    });
    const workedBefore = await this.workedTogether(
      userId,
      isRequestFor(userId, assignment) ? [assignment.job.poster_user_id] : [],
    );
    return {
      ...serializeAssignment(assignment),
      isRepeatCustomer: workedBefore.has(assignment.job.poster_user_id),
      // The app shows "Open dispute" only when the server will accept it.
      canDispute: dispute.canDispute,
      disputeWindowEndsAt: dispute.disputeWindowEndsAt?.toISOString() ?? null,
      disputeUnavailableReason: dispute.reason,
      dispute: assignment.disputes[0] ?? null,
      title: assignment.job.title,
      ...serializeWorkAmount(assignment.job),
      description: assignment.job.description,
      locationName: assignment.job.location.name_bn,
      jobStatus: assignment.job.status,
      isWorker: assignment.worker_user_id === userId,
      isPoster: assignment.job.poster_user_id === userId,
      posterUserId: assignment.job.poster_user_id,
      confirmationDeadlineAt:
        assignment.confirmation_deadline_at?.toISOString() ?? null,
      submittedAt: assignment.submitted_at?.toISOString() ?? null,
      completionDueAt: assignment.completion_due_at?.toISOString() ?? null,
      contractVersion: assignment.contracts[0]?.version ?? null,
      payment: assignment.payments[0]
        ? serializeCashPayment(assignment.payments[0])
        : null,
      timeline: assignment.job.status_history.map((item) => ({
        status: item.to_status,
        at: item.created_at.toISOString(),
        reason: item.reason,
      })),
    };
  }

  /** So that the customer knows the worker has the news. */
  async markSeen(
    userId: string,
    assignments: readonly {
      id: string;
      worker_user_id: string;
      status: AssignmentStatus;
      worker_seen_at: Date | null;
    }[],
  ) {
    const unseen = assignments.filter(
      (item) =>
        item.worker_user_id === userId &&
        item.status === AssignmentStatus.CONFIRMED &&
        !item.worker_seen_at,
    );
    if (unseen.length === 0) return;
    await this.prisma.assignment.updateMany({
      where: { id: { in: unseen.map((item) => item.id) } },
      data: { worker_seen_at: this.now() },
    });
  }

  /** Of `posterIds`, the people this worker has finished a job for. */
  private async workedTogether(
    workerUserId: string,
    posterIds: string[],
  ): Promise<Set<string>> {
    if (posterIds.length === 0) return new Set();
    const rows = await this.prisma.assignment.findMany({
      where: {
        worker_user_id: workerUserId,
        status: AssignmentStatus.COMPLETED,
        job: { ...WORK_ONLY, poster_user_id: { in: posterIds } },
      },
      select: { job: { select: { poster_user_id: true } } },
    });
    return new Set(rows.map((row) => row.job.poster_user_id));
  }

  async submitWork(workerUserId: string, assignmentId: string) {
    const assignment = await this.participantAssignment(
      workerUserId,
      assignmentId,
    );
    if (assignment.worker_user_id !== workerUserId)
      throw new NotFoundException();
    assertWork(assignment.job);
    if (assignment.status !== AssignmentStatus.CONFIRMED) {
      throw new ConflictException("Only confirmed work can be submitted.");
    }
    const settings = await this.assignmentSettings();
    const now = this.now();
    const updated = await this.prisma.$transaction(async (transaction) => {
      let job = await transaction.job.findUniqueOrThrow({
        where: { id: assignment.job_id },
      });
      job = await this.advanceForTime(transaction, job, assignment, now);
      if (job.status !== JobStatus.IN_PROGRESS) {
        throw new ConflictException(
          "Work cannot be submitted before it starts.",
        );
      }
      const submitted = await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.SUBMITTED,
        { type: JobActorType.WORKER, userId: workerUserId },
      );
      await this.states.transitionInTransaction(
        transaction,
        submitted,
        JobStatus.CUSTOMER_REVIEW,
        { type: JobActorType.SYSTEM },
      );
      return transaction.assignment.update({
        where: { id: assignmentId },
        data: {
          submitted_at: now,
          completion_due_at: new Date(
            now.getTime() + settings.autoConfirmHours * 3_600_000,
          ),
        },
      });
    });
    await this.tell({
      userId: assignment.job.poster_user_id,
      type: "WORK_SUBMITTED",
      text: "work.finished",
      jobId: assignment.job_id,
      aboutUserId: workerUserId,
      pricePoisha: assignment.agreed_price_poisha,
      payload: { route: "/assignments", assignmentId },
      dedupeKey: `assignment:${assignmentId}:submitted`,
    });
    return serializeAssignment(updated);
  }

  async completeWork(posterUserId: string, assignmentId: string) {
    const assignment = await this.participantAssignment(
      posterUserId,
      assignmentId,
    );
    if (assignment.job.poster_user_id !== posterUserId)
      throw new NotFoundException();
    assertWork(assignment.job);
    await this.finishForWorker(posterUserId, assignment);
    return this.finishAssignment(
      assignmentId,
      JobActorType.POSTER,
      posterUserId,
    );
  }

  /**
   * The customer says the work is done though the worker has not: people
   * forget to tap. The work must have begun.
   */
  private async finishForWorker(
    posterUserId: string,
    assignment: {
      id: string;
      job_id: string;
      status: AssignmentStatus;
      agreed_starts_at: Date | null;
    },
  ) {
    if (assignment.status !== AssignmentStatus.CONFIRMED) return;
    const now = this.now();
    await this.prisma.$transaction(async (transaction) => {
      let job = await this.advanceForTime(
        transaction,
        await transaction.job.findUniqueOrThrow({
          where: { id: assignment.job_id },
        }),
        assignment,
        now,
      );
      if (job.status === JobStatus.CHECKED_IN)
        job = await this.states.transitionInTransaction(
          transaction,
          job,
          JobStatus.IN_PROGRESS,
          { type: JobActorType.SYSTEM },
        );
      if (job.status !== JobStatus.IN_PROGRESS) return;
      const submitted = await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.SUBMITTED,
        { type: JobActorType.POSTER, userId: posterUserId },
        "The customer said the work is done.",
      );
      await this.states.transitionInTransaction(
        transaction,
        submitted,
        JobStatus.CUSTOMER_REVIEW,
        { type: JobActorType.SYSTEM },
      );
      await transaction.assignment.update({
        where: { id: assignment.id },
        data: { submitted_at: now },
      });
    });
  }

  async cancelPreview(
    userId: string,
    assignmentId: string,
    input: CancelAssignmentDto,
  ) {
    const assignment = await this.participantAssignment(userId, assignmentId);
    assertWork(assignment.job);
    const actor = this.cancellationActor(userId, assignment);
    const policy = await this.cancellationPolicy();
    return calculateCancellation({
      actor,
      now: this.now(),
      startsAt: assignment.agreed_starts_at ?? this.now(),
      agreedPricePoisha: assignment.agreed_price_poisha,
      reasonCode: input.reasonCode,
      policy,
    });
  }

  async cancelAssignment(
    userId: string,
    assignmentId: string,
    input: CancelAssignmentDto,
  ) {
    if (input.confirmed !== true) {
      throw new BadRequestException("Preview and confirm cancellation first.");
    }
    const assignment = await this.participantAssignment(userId, assignmentId);
    assertWork(assignment.job);
    // Only live assignments can be cancelled. A DECLINED assignment belongs to
    // a job that has already reopened for other applicants.
    if (
      assignment.status !== AssignmentStatus.PENDING_CONFIRMATION &&
      assignment.status !== AssignmentStatus.CONFIRMED
    ) {
      throw new ConflictException("Assignment can no longer be cancelled.");
    }
    const actor = this.cancellationActor(userId, assignment);
    const noShow = input.reasonCode === WORKER_NO_SHOW;
    if (noShow) await this.assertNoShow(actor, assignment);
    const preview = noShow
      ? noShowPreview(await this.cancelPreview(userId, assignmentId, input))
      : await this.cancelPreview(userId, assignmentId, input);
    const to =
      actor === "customer"
        ? JobStatus.CANCELLED_BY_CUSTOMER
        : JobStatus.CANCELLED_BY_WORKER;
    const actorType =
      actor === "customer" ? JobActorType.POSTER : JobActorType.WORKER;
    const policy = await this.cancellationPolicy();
    const strikeCutoff = new Date(
      this.now().getTime() - policy.strikeWindowDays * 86_400_000,
    );
    const previousStrikes = preview.addsStrike
      ? await this.prisma.auditLog.count({
          where: {
            actor_user_id: userId,
            action: "CANCELLATION_STRIKE",
            created_at: { gte: strikeCutoff },
          },
        })
      : 0;
    await this.prisma.$transaction(async (transaction) => {
      const job = await transaction.job.findUniqueOrThrow({
        where: { id: assignment.job_id },
      });
      await this.states.transitionInTransaction(
        transaction,
        job,
        to,
        { type: actorType, userId },
        input.reasonCode,
      );
      await transaction.assignment.update({
        where: { id: assignmentId },
        data: {
          status: AssignmentStatus.CANCELLED,
          cancelled_at: this.now(),
          cancel_reason: `${input.reasonCode}${input.note ? `: ${input.note.trim()}` : ""}`,
          cancelled_by_user_id: userId,
          cancellation_penalised:
            actor === "worker" && preview.reliabilityDelta !== 0,
          // W12: record the fee the preview showed (cash platform: owed
          // between the two people, not collected by KAAJ).
          cancellation_fee_poisha:
            BigInt(preview.feePoisha) > 0n ? BigInt(preview.feePoisha) : null,
        },
      });
      if (
        assignment.status === AssignmentStatus.CONFIRMED &&
        job.workers_filled > 0
      ) {
        await transaction.job.update({
          where: { id: job.id },
          data: { workers_filled: { decrement: 1 } },
        });
      }
      if (actor === "customer" && !noShow) {
        await transaction.customerProfile.updateMany({
          where: { user_id: userId },
          data: { cancellation_count: { increment: 1 } },
        });
      }
      // Worker reputation (reliability, cancellation rate) is written only by
      // the reputation recompute, from the job's status history. This path
      // used to adjust the same columns with a different formula.
      await transaction.auditLog.create({
        data: {
          actor_user_id: userId,
          action: preview.addsStrike
            ? "CANCELLATION_STRIKE"
            : "ASSIGNMENT_CANCELLED",
          entity: "Assignment",
          entity_id: assignmentId,
          after_json: { ...preview, reasonCode: input.reasonCode },
        },
      });
      if (preview.needsAdminReview) {
        await transaction.report.create({
          data: {
            reporter_user_id: userId,
            target_type: "ASSIGNMENT_CANCELLATION",
            target_id: assignmentId,
            reason_code: input.reasonCode,
            description: input.note,
          },
        });
      }
      if (
        preview.addsStrike &&
        previousStrikes + 1 >= (policy.strikesBeforeSuspension ?? 3)
      ) {
        await transaction.user.update({
          where: { id: userId },
          data: { status: UserStatus.SUSPENDED },
        });
      }
    });
    const otherUserId =
      actor === "customer"
        ? assignment.worker_user_id
        : assignment.job.poster_user_id;
    await this.tell({
      userId: otherUserId,
      type: "ASSIGNMENT_CANCELLED",
      text: "work.cancelled",
      jobId: assignment.job_id,
      aboutUserId: userId,
      payload: { route: "/assignments", assignmentId },
      dedupeKey: `assignment:${assignmentId}:cancelled`,
    });
    return { id: assignmentId, status: AssignmentStatus.CANCELLED, preview };
  }

  async acceptApplication(
    posterUserId: string,
    applicationId: string,
    input: AcceptApplicationDto,
  ) {
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: { job: true },
    });
    if (
      !application ||
      !(await managesJob(this.prisma, posterUserId, application.job))
    ) {
      throw new NotFoundException();
    }
    assertWork(application.job);
    if (application.status !== ApplicationStatus.PENDING) {
      throw new ConflictException("Application is no longer pending.");
    }
    if (await this.blocks.between(posterUserId, application.worker_user_id)) {
      throw hiringUnavailable();
    }
    await this.assertBothVerified(posterUserId, application.worker_user_id);
    const openWork = isOpenWork(application.job);
    const agreedStartsAt = openWork
      ? openWorkStart(application.job, this.now())
      : application.proposed_starts_at;
    const agreedEndsAt = openWork ? null : application.proposed_ends_at;
    if (!agreedStartsAt || (!openWork && !agreedEndsAt)) {
      throw new BadRequestException("Application has no proposed slot.");
    }
    if (!openWork) this.assertFutureSlot(agreedStartsAt);
    if (
      agreedEndsAt &&
      (await this.availability.isTaken(application.worker_user_id, {
        startsAt: agreedStartsAt,
        endsAt: agreedEndsAt,
      }))
    )
      throw slotUnavailable("This worker has taken other work for that time.");
    const price =
      toBigInt(input.agreedPricePoisha) ??
      application.proposed_price_poisha ??
      application.job.budget_max_poisha ??
      application.job.budget_min_poisha;
    if (price === null) {
      throw new BadRequestException("An agreed price is required.");
    }
    const assignment = await this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${application.job_id}))`,
        );
        const lockedJob = await transaction.job.findUniqueOrThrow({
          where: { id: application.job_id },
        });
        if (lockedJob.workers_filled >= lockedJob.workers_required) {
          throw new ConflictException("All worker slots are already filled.");
        }
        const accepted = await transaction.application.updateMany({
          where: { id: applicationId, status: ApplicationStatus.PENDING },
          data: {
            status: ApplicationStatus.ACCEPTED,
            responded_at: new Date(),
          },
        });
        if (accepted.count !== 1) {
          throw new ConflictException("Application is no longer pending.");
        }
        const selected = await this.states.transitionInTransaction(
          transaction,
          lockedJob,
          JobStatus.WORKER_SELECTED,
          { type: JobActorType.POSTER, userId: posterUserId },
        );
        const created = await transaction.assignment.create({
          data: {
            job_id: application.job_id,
            worker_user_id: application.worker_user_id,
            application_id: application.id,
            agreed_price_poisha: price,
            agreed_starts_at: agreedStartsAt,
            agreed_ends_at: agreedEndsAt,
          },
        });
        await createContractSnapshot(transaction, {
          assignmentId: created.id,
          job: lockedJob,
          workerUserId: application.worker_user_id,
          agreedPricePoisha: price,
          agreedStartsAt,
          agreedEndsAt,
        });
        const pending = await this.states.transitionInTransaction(
          transaction,
          selected,
          JobStatus.CONFIRMATION_PENDING,
          { type: JobActorType.SYSTEM },
        );
        // They said yes when they applied, so there is nothing left to ask.
        return this.bookInTransaction(transaction, pending, created);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.tell({
      userId: application.worker_user_id,
      type: "APPLICATION_ACCEPTED",
      text: "work.chosen",
      jobId: application.job_id,
      aboutUserId: application.job.poster_user_id,
      pricePoisha: price,
      payload: { route: "/assignments", assignmentId: assignment.id },
      dedupeKey: `assignment:${assignment.id}:accepted`,
    });
    await this.afterBooking(assignment);
    return serializeAssignment(assignment);
  }

  async createBookingRequest(
    posterUserId: string,
    workerUserId: string,
    input: CreateBookingRequestDto,
  ) {
    const settings = await this.assignmentSettings();
    if (posterUserId === workerUserId) {
      throw new BadRequestException("You cannot book yourself.");
    }
    await this.assertActiveReferences(input.categoryId, input.locationId);
    await this.assertPosterEligible(posterUserId, input.categoryId);
    await this.assertWorkerEligible(
      workerUserId,
      posterUserId,
      input.categoryId,
      "booking",
    );
    await this.assertBothVerified(posterUserId, workerUserId);
    const window = requiredWindow(input.startsAt, input.endsAt);
    this.assertFutureSlot(window.startsAt);
    const result = await this.availability.evaluate(workerUserId, window, 1);
    if (!result.isAvailable) {
      throw slotUnavailable("Worker is not available for this slot.");
    }
    const price = BigInt(input.offeredPricePoisha);
    const workedBefore = await this.workedTogether(workerUserId, [
      posterUserId,
    ]);
    const isRepeat = workedBefore.has(posterUserId);
    const assignment = await this.prisma.$transaction(async (transaction) => {
      // W11: one pending booking request per worker and slot. The lock
      // makes the check and the insert one step. Only booking requests
      // count: a worker may still hold pending confirmations from two
      // accepted applications for the same time, and pick one.
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking-worker:${workerUserId}`}))`;
      const held = await transaction.assignment.count({
        where: {
          worker_user_id: workerUserId,
          status: AssignmentStatus.PENDING_CONFIRMATION,
          agreed_starts_at: window.startsAt,
          agreed_ends_at: window.endsAt,
          job: { job_type: JobType.SERVICE_BOOKING },
        },
      });
      if (held) throw bookingAlreadyPending();
      const site = input.repeatOfAssignmentId
        ? await repeatSiteCoordinates(
            transaction,
            posterUserId,
            workerUserId,
            input.repeatOfAssignmentId,
            input,
          )
        : await siteCoordinates(transaction, posterUserId, input);
      const job = await transaction.job.create({
        data: {
          poster_user_id: posterUserId,
          title: input.title.trim(),
          description: input.description.trim(),
          category_id: input.categoryId,
          lat: site.lat,
          lng: site.lng,
          job_type: JobType.SERVICE_BOOKING,
          invite_only: true,
          payment_model: PaymentModel.FIXED,
          budget_min_poisha: price,
          budget_max_poisha: price,
          location_id: input.locationId,
          starts_at: window.startsAt,
          ends_at: window.endsAt,
          skills: input.skillId
            ? { create: [{ skill_id: input.skillId }] }
            : undefined,
        },
      });
      await this.states.recordInitialDraft(transaction, job.id, posterUserId);
      const published = await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.PUBLISHED,
        { type: JobActorType.POSTER, userId: posterUserId },
      );
      await transaction.job.update({
        where: { id: job.id },
        data: { published_at: new Date(), expires_at: window.startsAt },
      });
      const opened = await this.states.transitionInTransaction(
        transaction,
        published,
        JobStatus.APPLICATIONS_OPEN,
        { type: JobActorType.SYSTEM },
      );
      const application = await transaction.application.create({
        data: {
          job_id: job.id,
          worker_user_id: workerUserId,
          status: ApplicationStatus.ACCEPTED,
          proposed_price_poisha: price,
          proposed_starts_at: window.startsAt,
          proposed_ends_at: window.endsAt,
          responded_at: new Date(),
        },
      });
      const selected = await this.states.transitionInTransaction(
        transaction,
        opened,
        JobStatus.WORKER_SELECTED,
        { type: JobActorType.POSTER, userId: posterUserId },
      );
      const assignment = await transaction.assignment.create({
        data: {
          job_id: job.id,
          worker_user_id: workerUserId,
          application_id: application.id,
          agreed_price_poisha: price,
          agreed_starts_at: window.startsAt,
          agreed_ends_at: window.endsAt,
          confirmation_deadline_at: replyDeadline(
            this.now(),
            settings.confirmWindowMinutes,
            window.startsAt,
          ),
        },
      });
      await createContractSnapshot(transaction, {
        assignmentId: assignment.id,
        job,
        workerUserId,
        agreedPricePoisha: price,
        agreedStartsAt: window.startsAt,
        agreedEndsAt: window.endsAt,
      });
      await this.states.transitionInTransaction(
        transaction,
        selected,
        JobStatus.CONFIRMATION_PENDING,
        { type: JobActorType.SYSTEM },
      );
      return assignment;
    });
    await this.tell({
      userId: workerUserId,
      type: "BOOKING_REQUESTED",
      text: "work.asked",
      jobId: assignment.job_id,
      aboutUserId: posterUserId,
      pricePoisha: price,
      payload: {
        route: "/assignments",
        assignmentId: assignment.id,
        replyBy: assignment.confirmation_deadline_at!.toISOString(),
        isRepeat,
      },
      dedupeKey: `assignment:${assignment.id}:booking`,
    });
    return serializeAssignment(assignment);
  }

  async confirmAssignment(workerUserId: string, assignmentId: string) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { job: { select: { opportunity_type: true } } },
    });
    if (!assignment || assignment.worker_user_id !== workerUserId) {
      throw new NotFoundException();
    }
    assertWork(assignment.job);
    // Chosen from the applicants, the work is agreed at once; versions of the
    // app that still ask the worker to confirm get the same answer again.
    if (assignment.status === AssignmentStatus.CONFIRMED)
      return serializeAssignment(assignment);
    if (assignment.status !== AssignmentStatus.PENDING_CONFIRMATION) {
      throw new ConflictException(
        "Assignment is no longer awaiting confirmation.",
      );
    }
    if (
      assignment.confirmation_deadline_at &&
      this.now() > assignment.confirmation_deadline_at
    ) {
      await this.expirePendingAssignment(
        assignment,
        "Confirmation window expired",
      );
      throw new ConflictException("The confirmation window has expired.");
    }
    const assignedJob = await this.prisma.job.findUniqueOrThrow({
      where: { id: assignment.job_id },
      select: {
        poster_user_id: true,
        category_id: true,
        starts_at: true,
        due_at: true,
        days_per_week: true,
      },
    });
    const openWork = isOpenWork(assignedJob);
    if (
      !assignment.agreed_starts_at ||
      (!openWork && !assignment.agreed_ends_at)
    ) {
      throw new BadRequestException("Assignment has no agreed slot.");
    }
    await this.assertWorkerEligible(
      workerUserId,
      assignedJob.poster_user_id,
      assignedJob.category_id,
    );
    // Null for open work, which takes no place in the calendar.
    const slot = assignment.agreed_ends_at && {
      startsAt: assignment.agreed_starts_at,
      endsAt: assignment.agreed_ends_at,
    };
    if (
      slot &&
      (await this.availability.isTaken(workerUserId, slot, assignmentId))
    ) {
      throw slotUnavailable("This slot is no longer available.");
    }
    const updated = await this.prisma.$transaction(
      async (transaction) => {
        const job = await transaction.job.findUniqueOrThrow({
          where: { id: assignment.job_id },
        });
        const result = await this.bookInTransaction(
          transaction,
          job,
          assignment,
        );
        await createContractSnapshot(transaction, {
          assignmentId: result.id,
          job,
          workerUserId,
          agreedPricePoisha: result.agreed_price_poisha,
          agreedStartsAt: result.agreed_starts_at!,
          agreedEndsAt: result.agreed_ends_at,
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.tell({
      userId: assignedJob.poster_user_id,
      type: "ASSIGNMENT_CONFIRMED",
      text: "work.agreed",
      jobId: assignment.job_id,
      aboutUserId: workerUserId,
      pricePoisha: updated.agreed_price_poisha,
      payload: { route: "/assignments", assignmentId: assignment.id },
      dedupeKey: `assignment:${assignment.id}:confirmed`,
    });
    await this.afterBooking(updated);
    return serializeAssignment(updated);
  }

  /**
   * The work is agreed: the worker is booked, everybody else who applied is
   * let go, and so are the worker's own applications for the same time.
   */
  private async bookInTransaction(
    transaction: Prisma.TransactionClient,
    job: Job,
    assignment: {
      id: string;
      worker_user_id: string;
      agreed_starts_at: Date | null;
      agreed_ends_at: Date | null;
    },
  ) {
    const now = this.now();
    const worker = assignment.worker_user_id;
    await transaction.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${worker}))`,
    );
    const { agreed_starts_at: startsAt, agreed_ends_at: endsAt } = assignment;
    const travel = 30 * 60_000;
    if (startsAt && endsAt) {
      const clash = await transaction.assignment.count({
        where: {
          id: { not: assignment.id },
          worker_user_id: worker,
          status: AssignmentStatus.CONFIRMED,
          agreed_starts_at: { lt: new Date(endsAt.getTime() + travel) },
          agreed_ends_at: { gt: new Date(startsAt.getTime() - travel) },
        },
      });
      if (clash) throw slotUnavailable("This slot is no longer available.");
    }
    if (job.workers_filled >= job.workers_required) {
      throw new ConflictException("All worker slots are already filled.");
    }
    const { count } = await transaction.assignment.updateMany({
      where: {
        id: assignment.id,
        status: AssignmentStatus.PENDING_CONFIRMATION,
      },
      data: {
        status: AssignmentStatus.CONFIRMED,
        confirmed_at: now,
        confirmation_deadline_at: null,
      },
    });
    if (count !== 1) {
      throw new ConflictException(
        "Assignment is no longer awaiting confirmation.",
      );
    }
    await this.states.transitionInTransaction(
      transaction,
      job,
      JobStatus.CONFIRMED,
      { type: JobActorType.WORKER, userId: worker },
    );
    await transaction.job.update({
      where: { id: job.id },
      data: { workers_filled: { increment: 1 } },
    });
    if (job.workers_filled + 1 >= job.workers_required)
      await transaction.application.updateMany({
        where: { job_id: job.id, status: { in: WAITING_APPLICATIONS } },
        data: { status: ApplicationStatus.EXPIRED, responded_at: now },
      });
    if (startsAt && endsAt)
      await transaction.application.updateMany({
        where: {
          job_id: { not: job.id },
          worker_user_id: worker,
          status: { in: WAITING_APPLICATIONS },
          proposed_starts_at: { lt: new Date(endsAt.getTime() + travel) },
          proposed_ends_at: { gt: new Date(startsAt.getTime() - travel) },
        },
        data: { status: ApplicationStatus.WITHDRAWN, withdrawn_at: now },
      });
    return transaction.assignment.findUniqueOrThrow({
      where: { id: assignment.id },
    });
  }

  private async afterBooking(assignment: {
    job_id: string;
    worker_user_id: string;
    confirmed_at: Date | null;
  }) {
    await this.chat?.systemMessageForJob(
      assignment.job_id,
      assignment.worker_user_id,
      "কাজটা ঠিক হয়েছে। ঠিকানা আর সময় নিয়ে এখানে কথা বলে নিন।",
    );
    if (assignment.confirmed_at)
      await this.tellNotChosen(
        assignment.job_id,
        assignment.confirmed_at,
        "work.not_chosen",
      );
  }

  /** Those who were still waiting when the job was filled or closed. */
  private async tellNotChosen(jobId: string, since: Date, text: string) {
    if (!this.notifications) return;
    const job = await this.prisma.job.findUniqueOrThrow({
      where: { id: jobId },
      select: { poster_user_id: true, invite_only: true },
    });
    if (job.invite_only) return;
    const rows = await this.prisma.application.findMany({
      where: {
        job_id: jobId,
        status: ApplicationStatus.EXPIRED,
        responded_at: { gte: since },
        assignments: { none: {} },
      },
      select: { id: true, worker_user_id: true },
    });
    for (const row of rows)
      await this.tell({
        userId: row.worker_user_id,
        type: "APPLICATION_NOT_CHOSEN",
        text,
        jobId,
        aboutUserId: job.poster_user_id,
        payload: { route: "/jobs" },
        dedupeKey: `application:${row.id}:not-chosen`,
      });
  }

  /** Sends one of the WORK_TEXTS with the facts of the job in it. */
  private async tell(input: {
    userId: string;
    type: string;
    text: string;
    jobId: string;
    /** The other person, who is named in the text. */
    aboutUserId: string;
    pricePoisha?: bigint | null;
    payload?: Prisma.InputJsonObject;
    dedupeKey: string;
  }) {
    if (!this.notifications) return;
    const [job, about] = await Promise.all([
      this.prisma.job.findUniqueOrThrow({
        where: { id: input.jobId },
        select: jobFactsSelect,
      }),
      this.prisma.profile.findUnique({
        where: { user_id: input.aboutUserId },
        select: { display_name: true },
      }),
    ]);
    await this.notifications.create({
      userId: input.userId,
      type: input.type,
      title: `${input.text}.title`,
      body: `${input.text}.body`,
      payload: {
        ...jobFacts(job, input.pricePoisha),
        name: callName(about?.display_name),
        ...input.payload,
      },
      dedupeKey: input.dedupeKey,
    });
  }

  /** The worker changes their mind while the customer is still choosing. */
  async withdrawApplication(workerUserId: string, applicationId: string) {
    const { count } = await this.prisma.application.updateMany({
      where: {
        id: applicationId,
        worker_user_id: workerUserId,
        status: { in: WAITING_APPLICATIONS },
        job: WORK_ONLY,
      },
      data: { status: ApplicationStatus.WITHDRAWN, withdrawn_at: this.now() },
    });
    if (count) {
      return { id: applicationId, status: ApplicationStatus.WITHDRAWN };
    }
    const row = await this.prisma.application.findFirst({
      where: { id: applicationId, worker_user_id: workerUserId },
      select: { id: true },
    });
    if (!row) throw new NotFoundException();
    throw new ConflictException("Application is no longer pending.");
  }

  /** The customer no longer waits for the answer of the one they asked. */
  private async takeRequestBack(
    posterUserId: string,
    assignment: {
      id: string;
      job_id: string;
      application_id: string;
      worker_user_id: string;
      agreed_starts_at: Date | null;
    },
  ) {
    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.assignment.updateMany({
        where: {
          id: assignment.id,
          status: AssignmentStatus.PENDING_CONFIRMATION,
        },
        data: {
          status: AssignmentStatus.DECLINED,
          cancel_reason: "Customer released",
        },
      });
      if (count !== 1)
        throw new ConflictException("Assignment can no longer be released.");
      await transaction.application.update({
        where: { id: assignment.application_id },
        data: { status: ApplicationStatus.EXPIRED },
      });
      const opened = await this.states.transitionInTransaction(
        transaction,
        await transaction.job.findUniqueOrThrow({
          where: { id: assignment.job_id },
        }),
        JobStatus.APPLICATIONS_OPEN,
        { type: JobActorType.SYSTEM },
      );
      await this.states.transitionInTransaction(
        transaction,
        opened,
        JobStatus.CANCELLED_BY_CUSTOMER,
        { type: JobActorType.POSTER, userId: posterUserId },
        "Request taken back.",
      );
    });
    await this.tell({
      userId: assignment.worker_user_id,
      type: "ASSIGNMENT_CANCELLED",
      text: "work.cancelled",
      jobId: assignment.job_id,
      aboutUserId: posterUserId,
      payload: { route: "/assignments", assignmentId: assignment.id },
      dedupeKey: `assignment:${assignment.id}:cancelled`,
    });
    return { id: assignment.id, status: AssignmentStatus.DECLINED };
  }

  /** "Work done" was tapped too early; possible until the customer agrees. */
  async resumeWork(workerUserId: string, assignmentId: string) {
    const assignment = await this.participantAssignment(
      workerUserId,
      assignmentId,
    );
    if (assignment.worker_user_id !== workerUserId)
      throw new NotFoundException();
    assertWork(assignment.job);
    if (
      assignment.status !== AssignmentStatus.CONFIRMED ||
      assignment.job.status !== JobStatus.CUSTOMER_REVIEW
    )
      throw new ConflictException("This work is not waiting for the customer.");
    const updated = await this.prisma.$transaction(async (transaction) => {
      await this.states.transitionInTransaction(
        transaction,
        assignment.job,
        JobStatus.IN_PROGRESS,
        { type: JobActorType.WORKER, userId: workerUserId },
        "Marked as done by mistake.",
      );
      return transaction.assignment.update({
        where: { id: assignmentId },
        data: { submitted_at: null, completion_due_at: null },
      });
    });
    return serializeAssignment(updated);
  }

  /**
   * Letting go of agreed work before it begins, without a fee or a mark:
   * the worker soon after being booked, the customer while the worker has
   * not even seen it. The job looks for somebody else again.
   */
  async releaseAssignment(userId: string, assignmentId: string) {
    const assignment = await this.participantAssignment(userId, assignmentId);
    assertWork(assignment.job);
    const byWorker = assignment.worker_user_id === userId;
    if (
      !byWorker &&
      assignment.status === AssignmentStatus.PENDING_CONFIRMATION
    )
      return this.takeRequestBack(userId, assignment);
    if (!canRelease(assignment, byWorker, this.now()))
      throw new ConflictException({
        code: "RELEASE_NOT_FREE",
        message: "This job can only be cancelled now.",
        messageKey: "error.jobs.release_not_free",
      });
    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.assignment.updateMany({
        where: {
          id: assignmentId,
          status: AssignmentStatus.CONFIRMED,
          ...(byWorker ? {} : { worker_seen_at: null }),
        },
        data: {
          status: AssignmentStatus.DECLINED,
          cancel_reason: byWorker ? "Worker released" : "Customer released",
        },
      });
      if (count !== 1)
        throw new ConflictException("Assignment can no longer be released.");
      const job = await transaction.job.findUniqueOrThrow({
        where: { id: assignment.job_id },
      });
      await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.APPLICATIONS_OPEN,
        {
          type: byWorker ? JobActorType.WORKER : JobActorType.POSTER,
          userId,
        },
        "Released before the work began.",
      );
      await transaction.job.update({
        where: { id: job.id },
        data: { workers_filled: { decrement: 1 } },
      });
      await transaction.application.update({
        where: { id: assignment.application_id },
        data: { status: ApplicationStatus.EXPIRED },
      });
      // Those let go when the job was filled can be chosen again.
      await transaction.application.updateMany({
        where: {
          job_id: job.id,
          status: ApplicationStatus.EXPIRED,
          assignments: { none: {} },
        },
        data: { status: ApplicationStatus.PENDING, responded_at: null },
      });
    });
    await this.tell({
      userId: byWorker
        ? assignment.job.poster_user_id
        : assignment.worker_user_id,
      type: byWorker ? "ASSIGNMENT_DECLINED" : "ASSIGNMENT_CANCELLED",
      text: !byWorker
        ? "work.taken_back"
        : assignment.job.invite_only
          ? "work.cannot"
          : "work.reopened",
      jobId: assignment.job_id,
      aboutUserId: userId,
      payload: { route: "/jobs", assignmentId },
      dedupeKey: `assignment:${assignmentId}:released`,
    });
    return { id: assignmentId, status: AssignmentStatus.DECLINED };
  }

  async declineAssignment(workerUserId: string, assignmentId: string) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { job: { select: { opportunity_type: true } } },
    });
    if (!assignment || assignment.worker_user_id !== workerUserId) {
      throw new NotFoundException();
    }
    assertWork(assignment.job);
    if (assignment.status !== AssignmentStatus.PENDING_CONFIRMATION) {
      throw new ConflictException(
        "Assignment is no longer awaiting confirmation.",
      );
    }
    await this.expirePendingAssignment(assignment, "Worker declined");
    return { id: assignmentId, status: AssignmentStatus.DECLINED };
  }

  private async expirePendingAssignment(
    assignment: {
      id: string;
      job_id: string;
      application_id: string;
      worker_user_id: string;
    },
    reason: string,
  ) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.assignment.updateMany({
        where: {
          id: assignment.id,
          status: AssignmentStatus.PENDING_CONFIRMATION,
        },
        data: { status: AssignmentStatus.DECLINED, cancel_reason: reason },
      });
      if (changed.count !== 1) return null;
      await transaction.application.update({
        where: { id: assignment.application_id },
        data: { status: ApplicationStatus.EXPIRED },
      });
      const job = await transaction.job.findUniqueOrThrow({
        where: { id: assignment.job_id },
      });
      if (job.status === JobStatus.CONFIRMATION_PENDING) {
        await this.states.transitionInTransaction(
          transaction,
          job,
          JobStatus.APPLICATIONS_OPEN,
          {
            type:
              reason === "Worker declined"
                ? JobActorType.WORKER
                : JobActorType.SYSTEM,
          },
          reason,
        );
      }
      return job;
    });
    if (result) {
      await this.tell({
        userId: result.poster_user_id,
        type: "ASSIGNMENT_DECLINED",
        text: reason === "Worker declined" ? "work.cannot" : "work.no_answer",
        jobId: result.id,
        aboutUserId: assignment.worker_user_id,
        payload: { route: "/jobs" },
        dedupeKey: `assignment:${assignment.id}:declined`,
      });
    }
  }

  /**
   * Moves assignments on with time: expired confirmation windows, jobs
   * starting within a day or started, and work waiting in customer review.
   * DB-4: paid work only (learning enrolments stay CONFIRMED for a whole
   * course), only rows that are due, at most RECONCILE_BATCH per run
   * (indexed by status + agreed_starts_at); `assignmentId` limits it to one.
   */
  async reconcileDueAssignments(userId?: string, assignmentId?: string) {
    const now = this.now();
    const participantWhere = {
      ...(userId
        ? {
            OR: [
              { worker_user_id: userId },
              { job: { poster_user_id: userId } },
            ],
          }
        : {}),
      ...(assignmentId ? { id: assignmentId } : {}),
    };
    const pending = await this.prisma.assignment.findMany({
      where: {
        status: AssignmentStatus.PENDING_CONFIRMATION,
        confirmation_deadline_at: { lte: now },
        ...participantWhere,
      },
      select: {
        id: true,
        job_id: true,
        application_id: true,
        worker_user_id: true,
      },
      orderBy: { confirmation_deadline_at: "asc" },
      take: RECONCILE_BATCH,
    });
    for (const item of pending) {
      await this.expirePendingAssignment(item, "Confirmation window expired");
    }
    if (!userId) await this.remind(now);

    const active = await this.prisma.assignment.findMany({
      where: {
        status: AssignmentStatus.CONFIRMED,
        ...participantWhere,
        job: WORK_ONLY,
        AND: [
          {
            OR: [
              {
                job: { status: JobStatus.CONFIRMED },
                agreed_starts_at: {
                  lte: new Date(now.getTime() + 24 * 3_600_000),
                },
              },
              {
                job: { status: JobStatus.UPCOMING },
                agreed_starts_at: { lte: now },
              },
              { job: { status: JobStatus.CUSTOMER_REVIEW } },
            ],
          },
        ],
      },
      include: { job: true },
      orderBy: [{ agreed_starts_at: "asc" }, { id: "asc" }],
      take: RECONCILE_BATCH,
    });
    for (const item of active) {
      if (
        item.completion_due_at &&
        item.completion_due_at <= now &&
        item.job.status === JobStatus.CUSTOMER_REVIEW
      ) {
        const dispute = await this.prisma.dispute.findFirst({
          where: { assignment_id: item.id, status: { not: "CLOSED" } },
          select: { id: true },
        });
        if (!dispute) await this.finishAssignment(item.id, JobActorType.SYSTEM);
      } else {
        await this.prisma.$transaction(async (transaction) => {
          const job = await transaction.job.findUniqueOrThrow({
            where: { id: item.job_id },
          });
          await this.advanceForTime(transaction, job, item, now);
        });
        if (
          item.submitted_at &&
          item.job.status === JobStatus.CUSTOMER_REVIEW
        ) {
          const elapsedHours =
            (now.getTime() - item.submitted_at.getTime()) / 3_600_000;
          for (const hour of [24, 44]) {
            if (elapsedHours >= hour) {
              await this.tell({
                userId: item.job.poster_user_id,
                type: "WORK_REVIEW_REMINDER",
                text: "work.finished",
                jobId: item.job_id,
                aboutUserId: item.worker_user_id,
                pricePoisha: item.agreed_price_poisha,
                payload: { route: "/assignments", assignmentId: item.id },
                dedupeKey: `assignment:${item.id}:review:${hour}h`,
              });
            }
          }
        }
      }
    }
  }

  /**
   * A nudge where somebody is being waited for, once each and never at
   * night: a request not answered, applicants nobody has looked at for a
   * day, and work that begins in a few hours.
   */
  private async remind(now: Date) {
    const hours = (count: number) =>
      new Date(now.getTime() + count * 3_600_000);
    const night = isNight(now);
    const [asked, soon, choosing] = await Promise.all([
      night
        ? []
        : this.prisma.assignment.findMany({
            where: {
              status: AssignmentStatus.PENDING_CONFIRMATION,
              confirmation_deadline_at: { gt: now, lte: hours(1) },
              created_at: { lte: hours(-0.5) },
              job: WORK_ONLY,
            },
            include: { job: { select: { poster_user_id: true } } },
            take: RECONCILE_BATCH,
          }),
      this.prisma.assignment.findMany({
        where: {
          status: AssignmentStatus.CONFIRMED,
          confirmed_at: { lte: hours(-1) },
          // Early work is announced shortly before, not in the night.
          agreed_starts_at: { gt: now, lte: hours(night ? 1.5 : 3) },
          agreed_ends_at: { not: null },
          job: WORK_ONLY,
        },
        include: { job: { select: { poster_user_id: true } } },
        take: RECONCILE_BATCH,
      }),
      night
        ? []
        : this.prisma.job.findMany({
            where: {
              ...WORK_ONLY,
              status: JobStatus.APPLICATIONS_OPEN,
              invite_only: false,
              deleted_at: null,
              applications: {
                some: {
                  status: { in: WAITING_APPLICATIONS },
                  created_at: { gte: hours(-40), lte: hours(-20) },
                },
              },
            },
            select: {
              id: true,
              poster_user_id: true,
              _count: {
                select: {
                  applications: {
                    where: { status: { in: WAITING_APPLICATIONS } },
                  },
                },
              },
            },
            take: RECONCILE_BATCH,
          }),
    ]);
    for (const item of asked)
      await this.tell({
        userId: item.worker_user_id,
        type: "BOOKING_REQUESTED",
        text: "work.asked.reminder",
        jobId: item.job_id,
        aboutUserId: item.job.poster_user_id,
        pricePoisha: item.agreed_price_poisha,
        payload: { route: "/assignments", assignmentId: item.id },
        dedupeKey: `assignment:${item.id}:booking:reminder`,
      });
    for (const item of soon)
      for (const toWorker of [true, false])
        await this.tell({
          userId: toWorker ? item.worker_user_id : item.job.poster_user_id,
          type: "JOB_REMINDER_24H",
          text: toWorker ? "work.soon.worker" : "work.soon.customer",
          jobId: item.job_id,
          aboutUserId: toWorker ? item.job.poster_user_id : item.worker_user_id,
          pricePoisha: item.agreed_price_poisha,
          payload: {
            route: "/assignments",
            assignmentId: item.id,
            startsAt: item.agreed_starts_at!.toISOString(),
          },
          dedupeKey: `assignment:${item.id}:soon`,
        });
    for (const job of choosing)
      await this.tell({
        userId: job.poster_user_id,
        type: "APPLICANTS_WAITING",
        text: "work.choose",
        jobId: job.id,
        aboutUserId: job.poster_user_id,
        payload: { route: "/jobs", count: job._count.applications },
        dedupeKey: `job:${job.id}:choose`,
      });
  }

  private async advanceForTime(
    transaction: Prisma.TransactionClient,
    initialJob: Job,
    assignment: { agreed_starts_at: Date | null },
    now: Date,
  ) {
    if (!assignment.agreed_starts_at) return initialJob;
    let job = initialJob;
    if (
      job.status === JobStatus.CONFIRMED &&
      now.getTime() >= assignment.agreed_starts_at.getTime() - 24 * 3_600_000
    ) {
      job = await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.UPCOMING,
        { type: JobActorType.SYSTEM },
      );
    }
    if (
      job.status === JobStatus.UPCOMING &&
      now >= assignment.agreed_starts_at
    ) {
      job = await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.IN_PROGRESS,
        { type: JobActorType.SYSTEM },
      );
    }
    return job;
  }

  private async finishAssignment(
    assignmentId: string,
    actorType: JobActorType,
    actorUserId?: string,
  ) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const assignment = await transaction.assignment.findUniqueOrThrow({
        where: { id: assignmentId },
        include: { job: true },
      });
      const job = await transaction.job.findUniqueOrThrow({
        where: { id: assignment.job_id },
      });
      if (job.status !== JobStatus.CUSTOMER_REVIEW) {
        throw new ConflictException("Work is not awaiting completion review.");
      }
      await this.states.transitionInTransaction(
        transaction,
        job,
        JobStatus.COMPLETED,
        { type: actorType, userId: actorUserId },
      );
      await this.payments?.ensureCashPending(transaction, assignment);
      await transaction.job.update({
        where: { id: job.id },
        data: { completed_at: this.now() },
      });
      return transaction.assignment.update({
        where: { id: assignmentId },
        data: { status: AssignmentStatus.COMPLETED },
      });
    });
    return serializeAssignment(result);
  }

  /**
   * One eligibility check for applying, being booked and confirming a booking:
   * an active worker account, not blocked by or blocking the poster, meeting
   * the category's safety rules. The identity must be approved too, except
   * to apply: that is open while the NID is checked.
   */
  private async assertWorkerEligible(
    workerUserId: string,
    posterUserId: string,
    categoryId: string,
    // W15: who is told: the worker themself, or a client booking them.
    asker: "applying" | "worker" | "booking" = "worker",
  ) {
    const [worker, category, block] = await Promise.all([
      this.prisma.user.findFirst({
        where: { id: workerUserId, deleted_at: null },
        select: {
          status: true,
          reverification_required: true,
          role_modes: true,
          profile: { select: { trust_level: true, birth_year: true } },
        },
      }),
      this.prisma.category.findUnique({
        where: { id: categoryId },
        select: CATEGORY_POLICY_SELECT,
      }),
      this.blocks.between(posterUserId, workerUserId),
    ]);
    if (!worker) throw new NotFoundException();
    const trustLevel = worker.profile?.trust_level ?? TrustLevel.NONE;
    if (
      worker.status !== UserStatus.ACTIVE ||
      worker.reverification_required ||
      (asker !== "applying" && !hasTrust(trustLevel, TrustLevel.IDENTITY))
    ) {
      throw asker === "booking" ? workerNotVerified() : identityRequired();
    }
    if (!worker.role_modes.includes(RoleMode.WORKER)) {
      throw new UnprocessableEntityException({
        code: "WORKER_ROLE_REQUIRED",
        message: "This account is not set up to take work.",
        messageKey: "error.job.worker_role_required",
      });
    }
    if (block) throw hiringUnavailable();
    const gaps = category
      ? workerRequirementGaps(
          category,
          { birthYear: worker.profile?.birth_year ?? null, trustLevel },
          this.now(),
        ).filter((gap) => asker !== "applying" || gap.type !== "IDENTITY")
      : [];
    if (gaps.length > 0) throw categoryPolicyUnmet(gaps);
  }

  /**
   * Nobody is hired, and nobody hires, before KAAJ has checked their NID.
   * Asked when a client picks a worker, so that the worker's time to confirm
   * does not run out while the check is still going on.
   */
  private async assertBothVerified(posterUserId: string, workerUserId: string) {
    const profiles = await this.prisma.profile.findMany({
      where: {
        user_id: { in: [posterUserId, workerUserId] },
        user: { reverification_required: false },
      },
      select: { user_id: true, trust_level: true },
    });
    const verified = (userId: string) =>
      profiles.some(
        (profile) =>
          profile.user_id === userId &&
          hasTrust(profile.trust_level, TrustLevel.IDENTITY),
      );
    if (!verified(posterUserId)) throw identityRequired();
    if (!verified(workerUserId)) throw workerNotVerified();
  }

  private async assertPosterEligible(posterUserId: string, categoryId: string) {
    const [poster, category] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { user_id: posterUserId },
        select: { trust_level: true },
      }),
      this.prisma.category.findUnique({
        where: { id: categoryId },
        select: CATEGORY_POLICY_SELECT,
      }),
    ]);
    const gaps = category
      ? posterRequirementGaps(category, {
          trustLevel: poster?.trust_level ?? TrustLevel.NONE,
        })
      : [];
    if (gaps.length > 0) throw categoryPolicyUnmet(gaps);
  }

  /** Unknown or deactivated catalogue entries used to fail as 500s. */
  private async assertActiveReferences(categoryId: string, locationId: string) {
    const [category, location] = await Promise.all([
      this.prisma.category.findFirst({
        where: { id: categoryId, is_active: true },
        select: { id: true },
      }),
      this.prisma.location.findFirst({
        where: { id: locationId, is_active: true },
        select: { id: true },
      }),
    ]);
    if (!category || !location) {
      throw new UnprocessableEntityException({
        code: "INVALID_REFERENCE",
        field: !category ? "categoryId" : "locationId",
        message: "The selected category or area is not available.",
        messageKey: "error.common.invalid_reference",
      });
    }
  }

  private assertFutureSlot(startsAt: Date) {
    if (startsAt.getTime() <= this.now().getTime()) {
      throw new UnprocessableEntityException({
        code: "SLOT_IN_PAST",
        message: "The proposed time has already passed.",
        messageKey: "error.job.slot_in_past",
      });
    }
  }

  /**
   * A customer may report that the worker never arrived: only once the agreed
   * start plus a grace period has passed and no check-in exists. It closes
   * the job without a customer penalty and is queued for admin review; it
   * does not penalise the worker automatically.
   */
  private async assertNoShow(
    actor: CancellationActor,
    assignment: { id: string; agreed_starts_at: Date | null; job: Job },
  ) {
    if (actor !== "customer")
      throw new ConflictException("Only the customer can report a no-show.");
    // The worker chooses the hours, so there is no moment to miss.
    if (isOpenWork(assignment.job))
      throw new ConflictException("This work has no agreed start time.");
    if (
      !assignment.agreed_starts_at ||
      this.now().getTime() <
        assignment.agreed_starts_at.getTime() + NO_SHOW_GRACE_MINUTES * 60_000
    )
      throw new ConflictException(
        `A no-show can be reported ${NO_SHOW_GRACE_MINUTES} minutes after the agreed start time.`,
      );
    const checkedIn = await this.prisma.workSession.findFirst({
      where: { assignment_id: assignment.id, checkin_at: { not: null } },
      select: { id: true },
    });
    if (checkedIn)
      throw new ConflictException(
        "The worker has checked in, so this is not a no-show.",
      );
  }

  private participantAssignment(userId: string, assignmentId: string) {
    return this.prisma.assignment.findFirstOrThrow({
      where: {
        id: assignmentId,
        OR: [{ worker_user_id: userId }, { job: { poster_user_id: userId } }],
      },
      include: { job: true },
    });
  }

  private cancellationActor(
    userId: string,
    assignment: { worker_user_id: string; job: { poster_user_id: string } },
  ): CancellationActor {
    if (assignment.job.poster_user_id === userId) return "customer";
    if (assignment.worker_user_id === userId) return "worker";
    throw new NotFoundException();
  }

  private async assignmentSettings() {
    const setting = await this.prisma.configSetting.findUnique({
      where: { key: "assignment.settings" },
    });
    const value = asRecord(setting?.value_json);
    return {
      confirmWindowMinutes: integerValue(value?.confirmWindowMinutes) ?? 120,
      autoConfirmHours: integerValue(value?.autoConfirmHours) ?? 48,
    };
  }

  private async cancellationPolicy(): Promise<CancellationPolicy> {
    const setting = await this.prisma.configSetting.findUnique({
      where: { key: "cancellation.policy" },
    });
    const value = setting?.value_json;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return defaultCancellationPolicy;
    }
    return value as unknown as CancellationPolicy;
  }

  /**
   * DB-1: the poster (or a business's managers) closes a draft or an open
   * job nobody is booked for; waiting applications expire.
   */
  async closeJob(userId: string, jobId: string) {
    const job = await this.ownedJob(userId, jobId);
    assertWork(job);
    if (!CLOSABLE.includes(job.status)) throw jobNotClosable(job.status);
    const closed = await endOpenJob(
      this.prisma,
      this.states,
      job,
      JobStatus.CANCELLED_BY_CUSTOMER,
      { type: JobActorType.POSTER, userId },
      "Closed by the poster.",
    );
    await this.tellNotChosen(jobId, closed.updated_at, "work.ended");
    return { id: jobId, status: closed.status };
  }

  /**
   * DB-1: jobs and learning opportunities past their date that nobody was
   * booked for become EXPIRED (runner, every minute, 100 at a time).
   */
  async expireDueJobs(limit = 100) {
    const due = await this.prisma.job.findMany({
      where: dueForExpiry(this.now()),
      select: {
        id: true,
        status: true,
        workers_filled: true,
        workers_required: true,
      },
      orderBy: [{ expires_at: "asc" }, { id: "asc" }],
      take: limit,
    });
    let expired = 0;
    for (const job of due) {
      try {
        await endOpenJob(
          this.prisma,
          this.states,
          job,
          JobStatus.EXPIRED,
          { type: JobActorType.SYSTEM },
          "Not filled before its date.",
        );
        await this.tellNotChosen(job.id, this.now(), "work.ended");
        expired += 1;
      } catch {
        // Changed meanwhile (booked, closed): the next run looks again.
      }
    }
    return { expired };
  }

  /** The job, if this user runs it (poster, or a business's managers: W8). */
  private async ownedJob(posterUserId: string, jobId: string) {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, deleted_at: null },
    });
    if (!job || !(await managesJob(this.prisma, posterUserId, job)))
      throw new NotFoundException();
    return job;
  }
}

/** The feed's `q`: title, description, category and skill names. */
function textSearch(text: string): Prisma.JobWhereInput {
  const like = { contains: text, mode: Prisma.QueryMode.insensitive };
  const named = { OR: [{ name_en: like }, { name_bn: like }] };
  return {
    OR: [
      { title: like },
      { description: like },
      { category: named },
      { subcategory: named },
      { skills: { some: { skill: named } } },
      // An area, or the thana or city it is in.
      { location: named },
      { location: { parent: named } },
    ],
  };
}

function parseWindow(startsAt?: string, endsAt?: string) {
  if (!startsAt && !endsAt) return undefined;
  if (!startsAt || !endsAt) {
    throw new BadRequestException("Both slot start and end are required.");
  }
  return requiredWindow(startsAt, endsAt);
}

function requiredWindow(startsAt: string, endsAt: string) {
  const window = { startsAt: new Date(startsAt), endsAt: new Date(endsAt) };
  if (window.endsAt <= window.startsAt) {
    throw new BadRequestException("Slot end must be after its start.");
  }
  return window;
}

function parseTime(value: string): Date {
  const [hour, minute] = value.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, hour, minute));
}

function toBigInt(value?: string): bigint | undefined {
  return value === undefined ? undefined : BigInt(value);
}

function validatePublishable(job: Job): void {
  if (job.title.trim().length < 5 || job.title.trim().length > 80) {
    throw new BadRequestException(
      "Published job titles must be 5–80 characters.",
    );
  }
  if (job.description.trim().length < 20) {
    throw new BadRequestException(
      "Published job descriptions must be at least 20 characters.",
    );
  }
  if (job.workers_required < 1 || job.workers_required > 20) {
    throw new BadRequestException("Published jobs require 1–20 workers.");
  }
  assertSingleWorker(job.workers_required);
  assertOpenWorkPublishable(job, new Date());
  if (job.starts_at && job.starts_at.getTime() < Date.now() + 30 * 60_000) {
    throw new BadRequestException(
      "A job must start at least 30 minutes from now.",
    );
  }
  if (job.starts_at && job.ends_at) {
    const duration = job.ends_at.getTime() - job.starts_at.getTime();
    if (duration <= 0 || duration > 24 * 60 * 60_000) {
      throw new BadRequestException(
        "A job occurrence must be longer than zero and at most 24 hours.",
      );
    }
  }
  if (
    job.budget_min_poisha !== null &&
    job.budget_max_poisha !== null &&
    job.budget_max_poisha < job.budget_min_poisha
  ) {
    throw new BadRequestException(
      "Maximum budget cannot be below minimum budget.",
    );
  }
}

async function createContractSnapshot(
  transaction: Prisma.TransactionClient,
  input: {
    assignmentId: string;
    job: Job;
    workerUserId: string;
    agreedPricePoisha: bigint;
    agreedStartsAt: Date;
    /** Null for work without a time slot. */
    agreedEndsAt: Date | null;
  },
) {
  const [feeSetting, cancellationSetting, identities, latestContract] =
    await Promise.all([
      transaction.configSetting.findUnique({ where: { key: "platform.fees" } }),
      transaction.configSetting.findUnique({
        where: { key: "cancellation.policy" },
      }),
      transaction.user.findMany({
        where: { id: { in: [input.job.poster_user_id, input.workerUserId] } },
        select: {
          id: true,
          profile: { select: { display_name: true, trust_level: true } },
        },
      }),
      transaction.contract.findFirst({
        where: { assignment_id: input.assignmentId },
        orderBy: { version: "desc" },
        select: { version: true },
      }),
    ]);
  const version = (latestContract?.version ?? 0) + 1;
  const feeRule = globalFeeRule(feeSetting?.value_json, 800);
  const feeBps = feeRule.feeBps;
  // No platform fee on learning opportunities.
  const platformFee = isWork(input.job)
    ? calculateBreakdown(input.agreedPricePoisha, feeRule).feePoisha
    : 0n;
  const cancellationPolicy =
    cancellationSetting?.value_json ?? ({ tiers: [] } as Prisma.JsonObject);
  const identity = (id: string) => {
    const user = identities.find((item) => item.id === id);
    return {
      userId: id,
      displayName: user?.profile?.display_name ?? null,
      trustLevel: user?.profile?.trust_level ?? "NONE",
    };
  };
  const snapshot: Prisma.JsonObject = {
    version,
    job: {
      id: input.job.id,
      title: input.job.title,
      description: input.job.description,
      categoryId: input.job.category_id,
      subcategoryId: input.job.subcategory_id,
      jobType: input.job.job_type,
      paymentModel: input.job.payment_model,
      locationId: input.job.location_id,
      areaLabel: input.job.area_label,
    },
    agreed: {
      pricePoisha: input.agreedPricePoisha.toString(),
      startsAt: input.agreedStartsAt.toISOString(),
      endsAt: input.agreedEndsAt?.toISOString() ?? null,
      dueAt: input.job.due_at?.toISOString() ?? null,
      daysPerWeek: input.job.days_per_week,
      hoursPerDay: input.job.hours_per_day,
      currency: input.job.currency,
    },
    fee: {
      feeBps,
      platformFeePoisha: platformFee.toString(),
      workerEarningPoisha: (input.agreedPricePoisha - platformFee).toString(),
    },
    parties: {
      poster: identity(input.job.poster_user_id),
      worker: identity(input.workerUserId),
    },
    cancellationPolicy,
  };
  return transaction.contract.create({
    data: {
      assignment_id: input.assignmentId,
      version,
      snapshot_json: snapshot,
      platform_fee_poisha: platformFee,
      worker_earning_poisha: input.agreedPricePoisha - platformFee,
      cancellation_policy_json: cancellationPolicy,
    },
  });
}

function asRecord(value: Prisma.JsonValue | undefined) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : undefined;
}

function integerValue(value: Prisma.JsonValue | undefined): number | undefined {
  return typeof value === "number" && Number.isInteger(value)
    ? value
    : undefined;
}

// The work-site pin and address are private: attendance reads them from the
// database, and they are often the poster's home. Never return them.
/** DB-4: assignments the reconciler handles per run (it runs every minute). */
const RECONCILE_BATCH = 200;

const PRIVATE_JOB_FIELDS = new Set(["lat", "lng", "exact_address_encrypted"]);

/**
 * The worker's time is taken or outside their availability (apply, direct
 * booking, confirm). 409 as before, with a code the app can act on.
 */
function slotUnavailable(message: string) {
  return new ConflictException({
    code: "SLOT_UNAVAILABLE",
    message,
    messageKey: "error.jobs.slot_unavailable",
  });
}

/**
 * W15: the worker must verify (NID and selfie) first: the same code the
 * mentor, idea and group routes use, with an action the app can follow.
 */
function identityRequired() {
  return new KajHttpException(
    {
      action: {
        type: "VERIFY_IDENTITY",
        target: "POST /verification-requests",
      },
      code: "IDENTITY_REQUIRED",
      details: [],
      field: null,
      message: "Verify your identity (NID and selfie) before confirming work.",
      messageKey: "error.jobs.identity_required",
      retryable: false,
    },
    HttpStatus.CONFLICT,
  );
}

/** W15: a client booking a worker who has not verified their identity. */
function workerNotVerified() {
  return new ConflictException({
    code: "WORKER_NOT_VERIFIED",
    message:
      "This worker's identity isn't verified yet, so they can't be hired yet.",
    messageKey: "error.jobs.worker_not_verified",
  });
}

/** W11: this worker already has a pending booking for exactly this time. */
function bookingAlreadyPending() {
  return new ConflictException({
    code: "BOOKING_ALREADY_PENDING",
    message: "This worker already has a booking request waiting for this time.",
    messageKey: "error.jobs.booking_already_pending",
  });
}

/** Deliberately does not say who blocked whom. */
/** P2.3: only an OWNER or MANAGER may post jobs for an active business. */
async function assertCanPostForBusiness(
  prisma: PrismaService,
  userId: string,
  businessId: string,
) {
  const membership = await prisma.businessMember.findFirst({
    where: {
      business_profile_id: businessId,
      user_id: userId,
      accepted_at: { not: null },
      role: { in: [BusinessMemberRole.OWNER, BusinessMemberRole.MANAGER] },
      business: { deleted_at: null },
    },
    include: { business: { select: { suspended_at: true } } },
  });
  if (!membership)
    throw new NotFoundException({
      code: "NOT_FOUND",
      message: "Business not found.",
      messageKey: "error.not_found",
      field: "businessProfileId",
    });
  if (membership.business.suspended_at) throw businessErrors.suspended();
}

function hiringUnavailable() {
  return new UnprocessableEntityException({
    code: "HIRING_UNAVAILABLE",
    message: "This worker can't be hired for this job.",
    messageKey: "error.job.hiring_unavailable",
  });
}

export function serializeJob<T extends Record<string, unknown>>(job: T) {
  // P2.3: the business a job is posted for, as the app shows it (hidden
  // once the business is suspended or deleted).
  const { business_profile: business, ...rest } = job as T & {
    business_profile?: {
      id: string;
      business_name: string;
      stage: BusinessStage;
      verification_status: VerificationStatus;
      suspended_at: Date | null;
      deleted_at: Date | null;
    } | null;
  };
  const shaped =
    business === undefined
      ? rest
      : {
          ...rest,
          business:
            business && !business.suspended_at && !business.deleted_at
              ? {
                  id: business.id,
                  name: business.business_name,
                  stage: business.stage,
                  verified: isVerifiedBusiness(business),
                }
              : null,
        };
  return JSON.parse(
    JSON.stringify(shaped, (key, value: unknown) =>
      PRIVATE_JOB_FIELDS.has(key)
        ? undefined
        : typeof value === "bigint"
          ? value.toString()
          : value,
    ),
  ) as Omit<T, "lat" | "lng" | "exact_address_encrypted">;
}

async function siteCoordinates(
  transaction: Prisma.TransactionClient,
  posterUserId: string,
  input: { lat?: number; lng?: number },
): Promise<{
  lat: Prisma.Decimal | number | null;
  lng: Prisma.Decimal | number | null;
}> {
  if ((input.lat === undefined) !== (input.lng === undefined)) {
    throw new BadRequestException(
      "Send both lat and lng for the work site, or neither.",
    );
  }
  if (input.lat !== undefined && input.lng !== undefined) {
    return { lat: input.lat, lng: input.lng };
  }
  const profile = await transaction.profile.findUnique({
    where: { user_id: posterUserId },
    select: { lat: true, lng: true },
  });
  return profile?.lat != null && profile.lng != null
    ? { lat: profile.lat, lng: profile.lng }
    : { lat: null, lng: null };
}

/**
 * "Book again" at the same area is the same place as last time, so check-in
 * uses that job's pin. Elsewhere the customer's saved pin only fits their own
 * area; without one, check-in uses the area's centre.
 */
async function repeatSiteCoordinates(
  transaction: Prisma.TransactionClient,
  posterUserId: string,
  workerUserId: string,
  assignmentId: string,
  input: { lat?: number; lng?: number; locationId: string },
) {
  const last = await transaction.assignment.findFirst({
    where: {
      id: assignmentId,
      worker_user_id: workerUserId,
      status: AssignmentStatus.COMPLETED,
      job: { ...WORK_ONLY, poster_user_id: posterUserId },
    },
    select: { job: { select: { lat: true, lng: true, location_id: true } } },
  });
  if (!last) throw new NotFoundException();
  if (input.lat !== undefined || input.lng !== undefined)
    return siteCoordinates(transaction, posterUserId, input);
  if (last.job.location_id === input.locationId)
    return { lat: last.job.lat, lng: last.job.lng };
  const profile = await transaction.profile.findUnique({
    where: { user_id: posterUserId },
    select: { primary_location_id: true },
  });
  return profile?.primary_location_id === input.locationId
    ? siteCoordinates(transaction, posterUserId, input)
    : { lat: null, lng: null };
}

/** A hire this worker still has to answer. */
function isRequestFor(
  userId: string,
  assignment: { worker_user_id: string; status: AssignmentStatus },
) {
  return (
    assignment.worker_user_id === userId &&
    assignment.status === AssignmentStatus.PENDING_CONFIRMATION
  );
}

const applicantSelect = {
  id: true,
  profile: {
    select: { display_name: true, trust_level: true, show_full_name: true },
  },
  worker_profile: {
    select: {
      rating_avg: true,
      rating_count: true,
      completed_jobs_count: true,
    },
  },
  badges: {
    where: { revoked_at: null },
    select: { badge: { select: { slug: true } } },
  },
} satisfies Prisma.UserSelect;

/**
 * What a poster needs to choose between applicants without opening every
 * profile. The name is masked as on the public profile, which the app opens
 * from `userId` (GET /users/:id/public).
 */
function applicantSummary(
  worker: Prisma.UserGetPayload<{ select: typeof applicantSelect }>,
) {
  const trustLevel = worker.profile?.trust_level ?? TrustLevel.NONE;
  return {
    userId: worker.id,
    displayName: worker.profile?.show_full_name
      ? worker.profile.display_name
      : maskPublicDisplayName(worker.profile?.display_name ?? ""),
    trustLevel,
    // Identity checked (NID + selfie), not merely phone-registered.
    isVerified: hasTrust(trustLevel, TrustLevel.IDENTITY),
    ratingAverage: worker.worker_profile?.rating_avg.toString() ?? "0",
    ratingCount: worker.worker_profile?.rating_count ?? 0,
    completedJobsCount: worker.worker_profile?.completed_jobs_count ?? 0,
    badges: worker.badges.map(({ badge }) => badge.slug),
  };
}

function serializeApplication(application: {
  id: string;
  job_id: string;
  worker_user_id: string;
  status: ApplicationStatus;
  message: string | null;
  proposed_price_poisha: bigint | null;
  proposed_starts_at: Date | null;
  proposed_ends_at: Date | null;
}) {
  return {
    id: application.id,
    jobId: application.job_id,
    workerUserId: application.worker_user_id,
    status: application.status,
    message: application.message,
    proposedPricePoisha: application.proposed_price_poisha?.toString() ?? null,
    proposedStartsAt: application.proposed_starts_at?.toISOString() ?? null,
    proposedEndsAt: application.proposed_ends_at?.toISOString() ?? null,
  };
}

/** Work without a slot: how much of it, or by which day. */
const workAmount = {
  days_per_week: true,
  hours_per_day: true,
  due_at: true,
} as const;

function serializeWorkAmount(job: {
  days_per_week: number | null;
  hours_per_day: number | null;
  due_at: Date | null;
}) {
  return {
    daysPerWeek: job.days_per_week,
    hoursPerDay: job.hours_per_day,
    dueAt: job.due_at?.toISOString() ?? null,
  };
}

function serializeAssignment(assignment: {
  id: string;
  job_id: string;
  worker_user_id: string;
  status: AssignmentStatus;
  agreed_price_poisha: bigint;
  agreed_starts_at: Date | null;
  agreed_ends_at: Date | null;
  cancellation_fee_poisha?: bigint | null;
}) {
  return {
    id: assignment.id,
    jobId: assignment.job_id,
    workerUserId: assignment.worker_user_id,
    status: assignment.status,
    agreedPricePoisha: assignment.agreed_price_poisha.toString(),
    agreedStartsAt: assignment.agreed_starts_at?.toISOString() ?? null,
    agreedEndsAt: assignment.agreed_ends_at?.toISOString() ?? null,
    // W12: the recorded cancellation fee, if any.
    cancellationFeePoisha:
      assignment.cancellation_fee_poisha?.toString() ?? null,
  };
}

function serializeCashPayment(payment: {
  id: string;
  agreed_amount_poisha: bigint;
  amount_poisha: bigint;
  worker_earning_poisha: bigint;
  fee_poisha: bigint;
  method: string;
  status: string;
  cash_recorded_at: Date | null;
  disputed_at: Date | null;
}) {
  return {
    id: payment.id,
    agreedPoisha: payment.agreed_amount_poisha.toString(),
    customerPaysPoisha: payment.amount_poisha.toString(),
    workerReceivesPoisha: payment.worker_earning_poisha.toString(),
    feePoisha: payment.fee_poisha.toString(),
    method: payment.method,
    status: payment.status,
    cashRecordedAt: payment.cash_recorded_at?.toISOString() ?? null,
    disputedAt: payment.disputed_at?.toISOString() ?? null,
  };
}

const WORKER_NO_SHOW = "WORKER_NO_SHOW";
const NO_SHOW_GRACE_MINUTES = 30;

/** A reported no-show carries no customer penalty and always goes to review. */
function noShowPreview(preview: CancellationPreview): CancellationPreview {
  return {
    ...preview,
    penaltyCode: "none",
    feePoisha: "0",
    reliabilityDelta: 0,
    addsStrike: false,
    needsAdminReview: true,
    summaryBn:
      "কর্মী না আসার অভিযোগ প্রশাসক যাচাই করবেন। আপনার কোনো জরিমানা হবে না।",
    summaryEn:
      "An administrator will review the reported no-show. You are not penalised.",
  };
}

/**
 * Jobs needing more than one worker can't fill past the first slot, because
 * one job status drives every assignment. Refuse them clearly until the
 * per-assignment lifecycle lands, instead of failing at the second accept.
 */
function assertSingleWorker(workersRequired: number) {
  if (workersRequired > 1)
    throw new UnprocessableEntityException({
      code: "MULTI_WORKER_NOT_SUPPORTED",
      message:
        "Jobs for more than one worker are not available yet. Post one job per worker.",
      messageKey: "error.job.multi_worker_not_supported",
    });
}

const CATEGORY_POLICY_SELECT = {
  min_age: true,
  requires_identity: true,
  requires_certificate: true,
  requires_licence: true,
  requires_poster_identity: true,
} as const;

function categoryPolicyUnmet(gaps: HiringRequirement[]) {
  return new UnprocessableEntityException({
    code: "CATEGORY_POLICY_UNMET",
    details: gaps,
    message: "Some requirements for this kind of work are not met yet.",
    messageKey: "error.job.category_policy_unmet",
  });
}
