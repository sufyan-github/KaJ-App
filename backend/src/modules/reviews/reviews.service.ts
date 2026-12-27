import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AssignmentStatus,
  JobActorType,
  JobStatus,
  OpportunityType,
  Prisma,
  ReviewDirection,
  ReviewSubjectType,
  SessionParticipantRole,
  SessionParticipantStatus,
  SessionStatus,
  TrustLevel,
} from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { JobStateMachine } from "../jobs/state-machine/job-state.machine";
import { assertWork, isWork, WORK_ONLY } from "../jobs/opportunity";
import { NotificationsService } from "../notifications/notifications.service";
import {
  CreateReviewDto,
  CreateSubjectReviewDto,
  ReviewSubjectQueryDto,
} from "./dto/create-review.dto";
import { hasTrust } from "../verification/trust-level";
import { eligibleBadgeSlugs, RULE_BADGE_SLUGS } from "./badge.rules";
import { rateBps, rawRating, workerReliability } from "./reputation.calculator";

const REVIEW_WINDOW_MS = 7 * 24 * 60 * 60_000;

/** Q3: people per reputation transaction. */
const RECOMPUTE_BATCH = 200;

@Injectable()
export class ReviewsService {
  private readonly states = new JobStateMachine();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async create(
    userId: string,
    assignmentId: string,
    input: CreateReviewDto,
    subjectType: ReviewSubjectType = ReviewSubjectType.ASSIGNMENT,
  ) {
    const assignment = await this.participantAssignment(
      userId,
      assignmentId,
      subjectType,
    );
    this.assertReviewable(assignment);
    const work = isWork(assignment.job);
    const isCustomer = assignment.job.poster_user_id === userId;
    const revieweeUserId = isCustomer
      ? assignment.worker_user_id
      : assignment.job.poster_user_id;

    const result = await this.prisma.$transaction(async (transaction) => {
      const duplicate = await transaction.review.findUnique({
        where: {
          assignment_id_reviewer_user_id: {
            assignment_id: assignmentId,
            reviewer_user_id: userId,
          },
        },
      });
      if (duplicate) throw new ConflictException("Review already submitted.");

      const review = await transaction.review.create({
        data: {
          subject_type: subjectType,
          subject_id: assignmentId,
          assignment_id: assignmentId,
          job_id: assignment.job_id,
          reviewer_user_id: userId,
          reviewee_user_id: revieweeUserId,
          direction: isCustomer ? ReviewDirection.C2W : ReviewDirection.W2C,
          rating: input.rating,
          punctuality: input.punctuality,
          quality: input.quality,
          communication: input.communication,
          reliability: input.reliability,
          comment: input.comment?.trim() || null,
        },
      });
      const pairCount = await transaction.review.count({
        // A review staff hid was still written: it reveals the other one.
        where: { assignment_id: assignmentId },
      });
      // Learning reviews are shown on the enrolment but never feed the work
      // rating, reliability or job state.
      if (pairCount === 2 && work) {
        await this.recomputeProfiles(transaction, [
          assignment.worker_user_id,
          assignment.job.poster_user_id,
        ]);
        if (
          assignment.job.status === JobStatus.PAYMENT_RELEASED ||
          assignment.job.status === JobStatus.PAYMENT_RECORDED
        ) {
          await this.states.transitionInTransaction(
            transaction,
            assignment.job,
            JobStatus.REVIEWED,
            { type: JobActorType.SYSTEM },
            "Both participants submitted reviews",
          );
        }
      }
      return { review, revealed: pairCount === 2 };
    });

    await this.notifications.create({
      userId: revieweeUserId,
      type: "REVIEW_RECEIVED",
      title: "নতুন রিভিউ",
      body: result.revealed
        ? "দুজনের রিভিউ এখন দেখা যাচ্ছে।"
        : "রিভিউ জমা হয়েছে। আপনার রিভিউ দেওয়ার পর এটি দেখা যাবে।",
      payload: work
        ? { assignmentId, route: "/reviews" }
        : {
            assignmentId,
            subjectType,
            route: `/learn/enrolments/${assignmentId}`,
          },
      dedupeKey: `review:${result.review.id}`,
    });
    return { submitted: true, revealed: result.revealed };
  }

  async forAssignment(
    userId: string,
    assignmentId: string,
    subjectType: ReviewSubjectType = ReviewSubjectType.ASSIGNMENT,
  ) {
    const assignment = await this.participantAssignment(
      userId,
      assignmentId,
      subjectType,
    );
    const completedAt = completionTime(assignment);
    // A learning enrolment not completed yet: nothing to review so far.
    if (!completedAt && !isWork(assignment.job))
      return {
        canReview: false,
        revealed: false,
        windowEndsAt: null,
        myReview: null,
        receivedReview: null,
      };
    const reviews = await this.prisma.review.findMany({
      where: { assignment_id: assignmentId },
      include: { reviewer: { include: { profile: true } } },
      orderBy: { created_at: "asc" },
    });
    const windowEndsAt = this.windowEndsAt(completedAt);
    const revealed = reviews.length === 2 || this.clock.now() >= windowEndsAt;
    const own = reviews.find((review) => review.reviewer_user_id === userId);
    const counterpart = reviews.find(
      (review) => review.reviewer_user_id !== userId,
    );
    return {
      canReview:
        !own &&
        assignment.status === AssignmentStatus.COMPLETED &&
        this.clock.now() <= windowEndsAt,
      revealed,
      windowEndsAt: windowEndsAt.toISOString(),
      myReview: own ? serializeReview(own) : null,
      receivedReview:
        revealed && counterpart?.is_visible
          ? serializeReview(counterpart)
          : null,
    };
  }

  /**
   * Reviews of any subject, by type. Each subject type decides who may
   * review whom and when; ASSIGNMENT is the job flow above. Later modules
   * (sessions, businesses) add their type here.
   */
  async createForSubject(userId: string, input: CreateSubjectReviewDto) {
    const { subjectType, subjectId, ...review } = input;
    switch (subjectType) {
      case ReviewSubjectType.ASSIGNMENT:
      case ReviewSubjectType.LEARNING_ENROLMENT:
        return this.create(userId, subjectId, review, subjectType);
      case ReviewSubjectType.SESSION:
        return this.createSessionFeedback(userId, subjectId, review);
      default:
        throw unsupportedSubject(subjectType);
    }
  }

  async forSubject(userId: string, query: ReviewSubjectQueryDto) {
    switch (query.subjectType) {
      case ReviewSubjectType.ASSIGNMENT:
      case ReviewSubjectType.LEARNING_ENROLMENT:
        return {
          subjectType: query.subjectType,
          subjectId: query.subjectId,
          ...(await this.forAssignment(
            userId,
            query.subjectId,
            query.subjectType,
          )),
        };
      case ReviewSubjectType.SESSION:
        return {
          subjectType: query.subjectType,
          subjectId: query.subjectId,
          ...(await this.forSession(userId, query.subjectId)),
        };
      default:
        throw unsupportedSubject(query.subjectType);
    }
  }

  /**
   * P3.2: feedback on a session — a participant who attended rates the
   * host, within 7 days of completion. One-way, so shown at once.
   */
  private async createSessionFeedback(
    userId: string,
    sessionId: string,
    input: CreateReviewDto,
  ) {
    const { session, windowEndsAt, attended } = await this.sessionForReview(
      userId,
      sessionId,
    );
    if (!attended || session.status !== SessionStatus.COMPLETED)
      throw new ConflictException({
        code: "REVIEW_NOT_ALLOWED",
        message:
          "Feedback opens for people who attended, once the session is completed.",
        messageKey: "error.review.not_allowed",
      });
    if (!windowEndsAt || this.clock.now() > windowEndsAt)
      throw new ConflictException("The seven-day review window has closed.");
    const review = await this.prisma.review
      .create({
        data: {
          subject_type: ReviewSubjectType.SESSION,
          subject_id: sessionId,
          reviewer_user_id: userId,
          reviewee_user_id: session.host_user_id,
          direction: ReviewDirection.C2W,
          rating: input.rating,
          punctuality: input.punctuality,
          quality: input.quality,
          communication: input.communication,
          reliability: input.reliability,
          comment: input.comment?.trim() || null,
        },
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        )
          throw new ConflictException("Review already submitted.");
        throw error;
      });
    await this.notifications.create({
      userId: session.host_user_id,
      type: "REVIEW_RECEIVED",
      title: "নতুন মতামত",
      body: `${session.title} — একজন অংশগ্রহণকারী মতামত দিয়েছেন।`,
      payload: {
        sessionId,
        subjectType: "SESSION",
        route: `/sessions/${sessionId}`,
      },
      dedupeKey: `review:${review.id}`,
    });
    return { submitted: true, revealed: true };
  }

  private async forSession(userId: string, sessionId: string) {
    const { session, windowEndsAt, attended, isHost } =
      await this.sessionForReview(userId, sessionId);
    const reviews = await this.prisma.review.findMany({
      where: {
        subject_type: ReviewSubjectType.SESSION,
        subject_id: sessionId,
        // Whoever wrote it still finds their own, hidden or not.
        ...(isHost ? { is_visible: true } : { reviewer_user_id: userId }),
      },
      include: { reviewer: { include: { profile: true } } },
      orderBy: { created_at: "asc" },
    });
    const own = reviews.find((review) => review.reviewer_user_id === userId);
    return {
      canReview:
        attended &&
        !own &&
        session.status === SessionStatus.COMPLETED &&
        windowEndsAt !== null &&
        this.clock.now() <= windowEndsAt,
      revealed: true,
      windowEndsAt: windowEndsAt?.toISOString() ?? null,
      myReview: own ? serializeReview(own) : null,
      receivedReviews: isHost ? reviews.map(serializeReview) : [],
    };
  }

  /** The host or a participant only (404 otherwise, as everywhere for sessions). */
  private async sessionForReview(userId: string, sessionId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { participants: { where: { user_id: userId } } },
    });
    const isHost = session?.host_user_id === userId;
    if (
      !session ||
      (!isHost && (session.hidden_at || !session.participants.length))
    )
      throw new NotFoundException();
    const attended = session.participants.some(
      (row) =>
        row.role === SessionParticipantRole.PARTICIPANT &&
        row.status === SessionParticipantStatus.ATTENDED,
    );
    return {
      session,
      isHost,
      attended,
      windowEndsAt: session.completed_at
        ? new Date(session.completed_at.getTime() + REVIEW_WINDOW_MS)
        : null,
    };
  }

  async received(userId: string) {
    const rows = await this.prisma.review.findMany({
      where: { reviewee_user_id: userId, is_visible: true },
      include: {
        reviewer: { include: { profile: true } },
        assignment: { include: { job: true, reviews: true } },
      },
      orderBy: { created_at: "desc" },
    });
    const now = this.clock.now();
    return {
      items: rows
        .filter((row) =>
          // Assignment reviews stay hidden until both sides reviewed or the
          // window closed; other subjects define their own reveal later.
          row.assignment
            ? row.assignment.reviews.length === 2 ||
              now >= this.windowEndsAt(completionTime(row.assignment))
            : true,
        )
        .map(serializeReview),
    };
  }

  async reputation(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        worker_profile: true,
        customer_profile: true,
        badges: {
          where: { revoked_at: null },
          include: { badge: true },
          orderBy: { granted_at: "asc" },
        },
      },
    });
    if (!user) throw new NotFoundException();
    return {
      ratingAverage:
        user.worker_profile?.rating_avg.toString() ??
        user.customer_profile?.rating_avg.toString() ??
        "0",
      ratingCount:
        user.worker_profile?.rating_count ??
        user.customer_profile?.rating_count ??
        0,
      completedJobs: user.worker_profile?.completed_jobs_count ?? 0,
      completionRatePercent: user.worker_profile
        ? Math.round(user.worker_profile.completion_rate_bps / 100)
        : null,
      explanation: user.worker_profile
        ? "সম্পন্ন কাজ, বাতিলের হার এবং প্রকাশিত দুই-পক্ষের রিভিউ থেকে হিসাব করা হয়েছে।"
        : "প্রকাশিত দুই-পক্ষের রিভিউ থেকে হিসাব করা হয়েছে।",
      badges: user.badges.map(({ badge }) => ({
        slug: badge.slug,
        nameEn: badge.name_en,
        nameBn: badge.name_bn,
        icon: badge.icon,
      })),
    };
  }

  /**
   * Staff hide or show a review; a hidden one no longer counts. False when it
   * already was that way.
   */
  async setVisible(
    transaction: Prisma.TransactionClient,
    id: string,
    isVisible: boolean,
  ): Promise<boolean> {
    const { count } = await transaction.review.updateMany({
      where: { id, is_visible: !isVisible },
      data: { is_visible: isVisible },
    });
    if (!count) return false;
    const review = await transaction.review.findUniqueOrThrow({
      where: { id },
      select: { reviewee_user_id: true },
    });
    await this.recomputeProfiles(transaction, [review.reviewee_user_id]);
    return true;
  }

  async recomputeAllReputation() {
    const users = await this.prisma.user.findMany({
      where: {
        OR: [
          { worker_profile: { isNot: null } },
          { customer_profile: { isNot: null } },
        ],
      },
      select: { id: true },
      orderBy: { id: "asc" },
    });
    // Q3: one short transaction per 200 people instead of one for everyone
    // (that one outgrew the 5 s transaction limit as users grew). Each
    // person's figures are independent, so batches change nothing else.
    const ids = users.map((user) => user.id);
    for (let start = 0; start < ids.length; start += RECOMPUTE_BATCH)
      await this.prisma.$transaction((transaction) =>
        this.recomputeProfiles(
          transaction,
          ids.slice(start, start + RECOMPUTE_BATCH),
        ),
      );
    await this.reconcileBadges();
    return { refreshedUsers: users.length };
  }

  private async recomputeProfiles(
    transaction: Prisma.TransactionClient,
    userIds: readonly string[],
  ) {
    for (const userId of userIds) {
      const user = await transaction.user.findUniqueOrThrow({
        where: { id: userId },
        include: { worker_profile: true, customer_profile: true },
      });
      if (user.worker_profile) {
        const ratings = await this.pairedRatings(
          transaction,
          userId,
          ReviewDirection.C2W,
        );
        // Reliability is about paid work; learning doesn't count.
        const completed = await transaction.assignment.count({
          where: {
            worker_user_id: userId,
            status: AssignmentStatus.COMPLETED,
            job: WORK_ONLY,
          },
        });
        // Only cancellations the worker caused and the policy penalised count.
        // Customer, emergency and early cancellations are outside their control.
        const cancelled = await transaction.assignment.count({
          where: {
            worker_user_id: userId,
            status: AssignmentStatus.CANCELLED,
            cancelled_by_user_id: userId,
            cancellation_penalised: true,
            job: WORK_ONLY,
          },
        });
        const facts = {
          completedJobs: completed,
          cancelledJobs: cancelled,
          noShows: user.worker_profile.no_show_count,
          rawRating: rawRating(ratings),
          ratingCount: ratings.length,
        };
        const total = completed + cancelled + facts.noShows;
        await transaction.workerProfile.update({
          where: { user_id: userId },
          data: {
            completed_jobs_count: completed,
            rating_avg: facts.rawRating,
            rating_count: facts.ratingCount,
            completion_rate_bps: rateBps(completed, total),
            cancellation_rate_bps: rateBps(cancelled, total),
            reliability_score: workerReliability(facts),
          },
        });
      }
      if (user.customer_profile) {
        const ratings = await this.pairedRatings(
          transaction,
          userId,
          ReviewDirection.W2C,
        );
        await transaction.customerProfile.update({
          where: { user_id: userId },
          data: {
            rating_avg: rawRating(ratings),
            rating_count: ratings.length,
          },
        });
      }
    }
  }

  private async reconcileBadges() {
    const users = await this.prisma.user.findMany({
      where: { worker_profile: { isNot: null } },
      include: { profile: true, worker_profile: true, badges: true },
    });
    const badges = await this.prisma.badge.findMany();
    const badgeBySlug = new Map(badges.map((badge) => [badge.slug, badge]));
    for (const user of users) {
      if (!user.worker_profile) continue;
      const eligible = new Set(
        eligibleBadgeSlugs({
          trustLevel: user.profile?.trust_level ?? TrustLevel.NONE,
          completedJobs: user.worker_profile.completed_jobs_count,
          ratingAverage: user.worker_profile.rating_avg.toNumber(),
          ratingCount: user.worker_profile.rating_count,
          completionRateBps: user.worker_profile.completion_rate_bps,
        }),
      );
      for (const [slug, badge] of badgeBySlug) {
        if (!RULE_BADGE_SLUGS.has(slug)) continue; // staff-granted badges
        const current = user.badges.find((item) => item.badge_id === badge.id);
        const shouldHave = eligible.has(slug);
        if (shouldHave && current?.revoked_at) {
          await this.prisma.userBadge.update({
            where: {
              user_id_badge_id: { user_id: user.id, badge_id: badge.id },
            },
            data: { granted_at: this.clock.now(), revoked_at: null },
          });
          await this.auditBadge(user.id, badge.id, "BADGE_GRANTED");
        } else if (shouldHave && !current) {
          await this.prisma.userBadge.create({
            data: { user_id: user.id, badge_id: badge.id },
          });
          await this.auditBadge(user.id, badge.id, "BADGE_GRANTED");
        } else if (!shouldHave && current && !current.revoked_at) {
          await this.prisma.userBadge.update({
            where: {
              user_id_badge_id: { user_id: user.id, badge_id: badge.id },
            },
            data: { revoked_at: this.clock.now() },
          });
          await this.auditBadge(user.id, badge.id, "BADGE_REVOKED");
        }
      }
    }
  }

  private auditBadge(userId: string, badgeId: string, action: string) {
    return this.prisma.auditLog.create({
      data: {
        action,
        entity: "UserBadge",
        entity_id: badgeId,
        after_json: { userId, badgeId },
      },
    });
  }

  private async pairedRatings(
    transaction: Prisma.TransactionClient,
    userId: string,
    direction: ReviewDirection,
  ) {
    const reviews = await transaction.review.findMany({
      where: {
        reviewee_user_id: userId,
        direction,
        is_visible: true,
        assignment: {
          job: WORK_ONLY,
          reviews: {
            // Hiding one side's review must not cost the other its rating.
            some: { direction: opposite(direction) },
          },
        },
      },
      select: { rating: true },
    });
    return reviews.map((review) => review.rating);
  }

  /**
   * The assignment behind a review subject, for one of its two sides.
   * ASSIGNMENT is paid work only (a learning row is refused with
   * NOT_A_WORK_JOB); LEARNING_ENROLMENT is a learning enrolment only.
   */
  private async participantAssignment(
    userId: string,
    assignmentId: string,
    subjectType: ReviewSubjectType = ReviewSubjectType.ASSIGNMENT,
  ) {
    const assignment = await this.prisma.assignment.findFirstOrThrow({
      where: {
        id: assignmentId,
        OR: [{ worker_user_id: userId }, { job: { poster_user_id: userId } }],
      },
      include: { job: true },
    });
    if (subjectType === ReviewSubjectType.ASSIGNMENT)
      assertWork(assignment.job);
    else if (isWork(assignment.job)) throw new NotFoundException();
    return assignment;
  }

  private assertReviewable(
    assignment: Awaited<ReturnType<ReviewsService["participantAssignment"]>>,
  ) {
    if (assignment.status !== AssignmentStatus.COMPLETED) {
      throw new ConflictException(
        "Reviews unlock after assignment completion.",
      );
    }
    if (this.clock.now() > this.windowEndsAt(completionTime(assignment))) {
      throw new ConflictException("The seven-day review window has closed.");
    }
  }

  private windowEndsAt(completedAt: Date | null): Date {
    if (!completedAt)
      throw new ConflictException("Completion time is missing.");
    return new Date(completedAt.getTime() + REVIEW_WINDOW_MS);
  }
}

/**
 * When the review window opens: the job's completion for work, the mentor's
 * completion (assignment.submitted_at, set with the completion record) for
 * learning, where the opportunity stays open for other learners.
 */
function completionTime(assignment: {
  submitted_at: Date | null;
  job: { opportunity_type: OpportunityType; completed_at: Date | null };
}): Date | null {
  return isWork(assignment.job)
    ? assignment.job.completed_at
    : assignment.submitted_at;
}

function opposite(direction: ReviewDirection): ReviewDirection {
  return direction === ReviewDirection.C2W
    ? ReviewDirection.W2C
    : ReviewDirection.C2W;
}

function serializeReview(review: {
  id: string;
  subject_type: ReviewSubjectType;
  subject_id: string;
  assignment_id: string | null;
  reviewer_user_id: string;
  direction: ReviewDirection;
  rating: number;
  punctuality: number | null;
  quality: number | null;
  communication: number | null;
  reliability: number | null;
  comment: string | null;
  created_at: Date;
  reviewer: { profile: { display_name: string } | null };
}) {
  return {
    id: review.id,
    subjectType: review.subject_type,
    subjectId: review.subject_id,
    assignmentId: review.assignment_id,
    reviewerUserId: review.reviewer_user_id,
    reviewerName: review.reviewer.profile?.display_name || "KAAJ ব্যবহারকারী",
    direction: review.direction,
    rating: review.rating,
    punctuality: review.punctuality,
    quality: review.quality,
    communication: review.communication,
    reliability: review.reliability,
    comment: review.comment,
    createdAt: review.created_at.toISOString(),
  };
}

function unsupportedSubject(subjectType: string) {
  return new BadRequestException({
    code: "REVIEW_SUBJECT_UNSUPPORTED",
    message: `Reviews of ${subjectType} are not available yet.`,
    messageKey: "error.review.subject_unsupported",
  });
}
