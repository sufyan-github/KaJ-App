import { Inject, Injectable } from "@nestjs/common";
import {
  ApplicationStatus,
  AssignmentStatus,
  JobStatus,
  PaymentStatus,
  Prisma,
  TrustLevel,
} from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { callName } from "../users/call-name";
import { maskPublicDisplayName } from "../users/public-profile.projection";
import { hasTrust } from "../verification/trust-level";
import { JobsService } from "./jobs.service";
import { WORK_ONLY } from "./opportunity";
import {
  canRelease,
  jobFacts,
  jobFactsSelect,
  WAITING_APPLICATIONS,
} from "./work-facts";

const DAY = 86_400_000;
const MAX = 50;

/** One piece of work is one card; this is what its card says now. */
export type WorkState =
  // The worker's side.
  | "ASKED" // somebody asks for them: yes or no
  | "WAITING" // they said yes, the customer has not chosen
  | "NOT_CHOSEN"
  | "BOOKED" // agreed, not begun
  | "WORKING" // the time has come: "work done"
  | "SENT" // done, the customer has not said so
  | "UNPAID" // done, no money recorded
  | "PAID"
  // The customer's side (BOOKED and WORKING are shared).
  | "CHECKING" // KAAJ looks at the post first
  | "OPEN" // nobody has said yes
  | "CHOOSE" // people want to do it
  | "ASKING" // waiting for one worker's answer
  | "NO_ANSWER" // that worker said no, or nothing
  | "FINISH"; // done, says the worker: pay and close

const ORDER: Record<WorkState, number> = {
  ASKED: 0,
  FINISH: 0,
  NO_ANSWER: 1,
  CHOOSE: 1,
  WORKING: 2,
  BOOKED: 3,
  ASKING: 4,
  UNPAID: 5,
  SENT: 6,
  WAITING: 7,
  OPEN: 8,
  CHECKING: 9,
  PAID: 10,
  NOT_CHOSEN: 11,
};
const NEEDS_YOU: WorkState[] = [
  "ASKED",
  "FINISH",
  "NO_ANSWER",
  "CHOOSE",
  "WORKING",
];

const personSelect = {
  id: true,
  profile: { select: { display_name: true, trust_level: true } },
  worker_profile: {
    select: {
      rating_avg: true,
      rating_count: true,
      completed_jobs_count: true,
    },
  },
} satisfies Prisma.UserSelect;
type Person = Prisma.UserGetPayload<{ select: typeof personSelect }>;

const assignmentInclude = {
  worker: { select: personSelect },
  job: {
    select: {
      ...jobFactsSelect,
      description: true,
      status: true,
      completed_at: true,
      invite_only: true,
      poster: { select: personSelect },
    },
  },
  payments: { orderBy: { created_at: "desc" as const }, take: 1 },
} satisfies Prisma.AssignmentInclude;
type Row = Prisma.AssignmentGetPayload<{ include: typeof assignmentInclude }>;

@Injectable()
export class MyWorkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(userId: string, side: "worker" | "customer") {
    const items =
      side === "worker"
        ? await this.asWorker(userId)
        : await this.asCustomer(userId);
    items.sort(
      (a, b) =>
        ORDER[a.state] - ORDER[b.state] || a.startsAt.localeCompare(b.startsAt),
    );
    return { items: items.slice(0, MAX) };
  }

  private async asWorker(userId: string) {
    const now = this.clock.now();
    const [applications, assignments] = await Promise.all([
      this.prisma.application.findMany({
        where: {
          worker_user_id: userId,
          job: { ...WORK_ONLY, deleted_at: null },
          assignments: { none: {} },
          OR: [
            { status: { in: WAITING_APPLICATIONS } },
            {
              status: {
                in: [ApplicationStatus.EXPIRED, ApplicationStatus.REJECTED],
              },
              responded_at: { gte: new Date(now.getTime() - 2 * DAY) },
            },
          ],
        },
        include: {
          job: {
            select: {
              ...jobFactsSelect,
              description: true,
              poster: { select: personSelect },
            },
          },
        },
        orderBy: { created_at: "desc" },
        take: MAX,
      }),
      this.prisma.assignment.findMany({
        where: { worker_user_id: userId, job: WORK_ONLY, ...this.live(now) },
        include: assignmentInclude,
        orderBy: { created_at: "desc" },
        take: MAX,
      }),
    ]);
    await this.jobs.markSeen(userId, assignments);
    return [
      ...applications.map((row) => ({
        ...card(
          WAITING_APPLICATIONS.includes(row.status) ? "WAITING" : "NOT_CHOSEN",
          row.job,
          row.proposed_price_poisha,
          row.job.poster,
        ),
        applicationId: row.id,
      })),
      ...assignments.map((row) => this.booked(row, true, now, row.job.poster)),
    ];
  }

  private async asCustomer(userId: string) {
    const now = this.clock.now();
    const [open, assignments] = await Promise.all([
      this.prisma.job.findMany({
        where: {
          ...WORK_ONLY,
          poster_user_id: userId,
          deleted_at: null,
          OR: [
            { status: JobStatus.APPLICATIONS_OPEN },
            { status: JobStatus.DRAFT, approval_requested_at: { not: null } },
          ],
        },
        select: {
          ...jobFactsSelect,
          description: true,
          status: true,
          invite_only: true,
          category_id: true,
          skills: { select: { skill_id: true }, take: 1 },
          _count: {
            select: {
              applications: { where: { status: { in: WAITING_APPLICATIONS } } },
            },
          },
          assignments: {
            where: { status: AssignmentStatus.DECLINED },
            orderBy: { updated_at: "desc" },
            take: 1,
            select: {
              id: true,
              cancel_reason: true,
              worker: { select: personSelect },
            },
          },
        },
        orderBy: { created_at: "desc" },
        take: MAX,
      }),
      this.prisma.assignment.findMany({
        where: {
          job: { ...WORK_ONLY, poster_user_id: userId },
          ...this.live(now),
        },
        include: assignmentInclude,
        orderBy: { created_at: "desc" },
        take: MAX,
      }),
    ]);
    return [
      ...open.map((job) => {
        const refused = job.invite_only ? job.assignments[0] : undefined;
        const applicants = job._count.applications;
        const state: WorkState =
          job.status === JobStatus.DRAFT
            ? "CHECKING"
            : refused
              ? "NO_ANSWER"
              : applicants > 0
                ? "CHOOSE"
                : "OPEN";
        return {
          ...card(state, job, null, refused?.worker ?? null),
          // To ask somebody else without writing it all again.
          categoryId: job.category_id,
          skillId: job.skills[0]?.skill_id ?? null,
          applicants,
          saidNo: refused
            ? refused.cancel_reason !== "Confirmation window expired"
            : null,
        };
      }),
      ...assignments.map((row) => this.booked(row, false, now, row.worker)),
    ];
  }

  /** Going on, or finished lately (until paid, up to a month). */
  private live(now: Date): Prisma.AssignmentWhereInput {
    const after = (days: number) => new Date(now.getTime() - days * DAY);
    return {
      OR: [
        {
          status: {
            in: [
              AssignmentStatus.PENDING_CONFIRMATION,
              AssignmentStatus.CONFIRMED,
            ],
          },
        },
        {
          status: AssignmentStatus.COMPLETED,
          job: { completed_at: { gte: after(30) } },
          payments: { none: { status: PaymentStatus.CASH_RECORDED } },
        },
        {
          status: AssignmentStatus.COMPLETED,
          payments: {
            some: {
              status: PaymentStatus.CASH_RECORDED,
              cash_recorded_at: { gte: after(1) },
            },
          },
        },
      ],
    };
  }

  private booked(row: Row, isWorker: boolean, now: Date, other: Person) {
    const paid = row.payments[0]?.status === PaymentStatus.CASH_RECORDED;
    const begun = row.agreed_starts_at !== null && row.agreed_starts_at <= now;
    const state: WorkState =
      row.status === AssignmentStatus.PENDING_CONFIRMATION
        ? isWorker
          ? "ASKED"
          : "ASKING"
        : row.status === AssignmentStatus.COMPLETED
          ? paid
            ? "PAID"
            : "UNPAID"
          : row.submitted_at
            ? isWorker
              ? "SENT"
              : "FINISH"
            : begun
              ? "WORKING"
              : "BOOKED";
    return {
      ...card(state, row.job, row.agreed_price_poisha, other),
      startsAt: (row.agreed_starts_at ?? row.created_at).toISOString(),
      endsAt: row.agreed_ends_at?.toISOString() ?? null,
      assignmentId: row.id,
      replyBy: row.confirmation_deadline_at?.toISOString() ?? null,
      autoCloseAt: row.completion_due_at?.toISOString() ?? null,
      workerHasSeen: row.worker_seen_at !== null,
      canRelease: canRelease(row, isWorker, now),
      isDisputed: row.job.status === JobStatus.DISPUTED,
    };
  }
}

function card(
  state: WorkState,
  job: Parameters<typeof jobFacts>[0] & { description: string },
  pricePoisha: bigint | null,
  other: Person | null,
) {
  return {
    state,
    needsYou: NEEDS_YOU.includes(state),
    ...jobFacts(job, pricePoisha),
    description: job.description,
    endsAt: job.ends_at?.toISOString() ?? null,
    applicationId: null as string | null,
    assignmentId: null as string | null,
    applicants: 0,
    /** NO_ANSWER only: they said no, or let the time pass. */
    saidNo: null as boolean | null,
    replyBy: null as string | null,
    autoCloseAt: null as string | null,
    workerHasSeen: false,
    canRelease: false,
    isDisputed: false,
    other: other && {
      userId: other.id,
      callName: callName(other.profile?.display_name),
      displayName: maskPublicDisplayName(other.profile?.display_name ?? ""),
      isVerified: hasTrust(
        other.profile?.trust_level ?? TrustLevel.NONE,
        TrustLevel.IDENTITY,
      ),
      ratingAverage: Number(other.worker_profile?.rating_avg ?? 0),
      ratingCount: other.worker_profile?.rating_count ?? 0,
      completedJobs: other.worker_profile?.completed_jobs_count ?? 0,
    },
  };
}
