import { ConflictException } from "@nestjs/common";
import { JobActorType, JobStatus, Prisma, type Job } from "@prisma/client";

export interface JobTransitionActor {
  type: JobActorType;
  userId?: string;
}

type TransitionKey = `${JobStatus}->${JobStatus}`;

const transitions = new Map<TransitionKey, readonly JobActorType[]>([
  [key(JobStatus.DRAFT, JobStatus.PUBLISHED), [JobActorType.POSTER]],
  [
    key(JobStatus.PUBLISHED, JobStatus.APPLICATIONS_OPEN),
    [JobActorType.SYSTEM],
  ],
  [
    key(JobStatus.APPLICATIONS_OPEN, JobStatus.WORKER_SELECTED),
    [JobActorType.POSTER],
  ],
  [
    key(JobStatus.WORKER_SELECTED, JobStatus.CONFIRMATION_PENDING),
    [JobActorType.SYSTEM],
  ],
  [
    key(JobStatus.CONFIRMATION_PENDING, JobStatus.CONFIRMED),
    [JobActorType.WORKER],
  ],
  [
    key(JobStatus.CONFIRMATION_PENDING, JobStatus.APPLICATIONS_OPEN),
    [JobActorType.SYSTEM, JobActorType.WORKER],
  ],
  // Let go again before the work began: the job looks for somebody else.
  ...[JobStatus.CONFIRMED, JobStatus.UPCOMING].map(
    (from) =>
      [
        key(from, JobStatus.APPLICATIONS_OPEN),
        [JobActorType.WORKER, JobActorType.POSTER],
      ] as const,
  ),
  [key(JobStatus.CONFIRMED, JobStatus.UPCOMING), [JobActorType.SYSTEM]],
  [key(JobStatus.UPCOMING, JobStatus.CHECKED_IN), [JobActorType.WORKER]],
  [
    key(JobStatus.UPCOMING, JobStatus.IN_PROGRESS),
    [JobActorType.WORKER, JobActorType.SYSTEM],
  ],
  [
    key(JobStatus.CHECKED_IN, JobStatus.IN_PROGRESS),
    [JobActorType.WORKER, JobActorType.SYSTEM],
  ],
  // POSTER/ADMIN: the check-out override, when the worker can't check out.
  [
    key(JobStatus.IN_PROGRESS, JobStatus.SUBMITTED),
    [JobActorType.WORKER, JobActorType.POSTER, JobActorType.ADMIN],
  ],
  [key(JobStatus.SUBMITTED, JobStatus.CUSTOMER_REVIEW), [JobActorType.SYSTEM]],
  // The worker tapped "done" too early.
  [
    key(JobStatus.CUSTOMER_REVIEW, JobStatus.IN_PROGRESS),
    [JobActorType.WORKER],
  ],
  [
    key(JobStatus.CUSTOMER_REVIEW, JobStatus.COMPLETED),
    [JobActorType.POSTER, JobActorType.SYSTEM],
  ],
  [
    key(JobStatus.CUSTOMER_REVIEW, JobStatus.DISPUTED),
    [JobActorType.POSTER, JobActorType.WORKER],
  ],
  [key(JobStatus.COMPLETED, JobStatus.PAYMENT_RELEASED), [JobActorType.SYSTEM]],
  [
    key(JobStatus.COMPLETED, JobStatus.PAYMENT_RECORDED),
    [JobActorType.POSTER, JobActorType.SYSTEM],
  ],
  [key(JobStatus.PAYMENT_RELEASED, JobStatus.REVIEWED), [JobActorType.SYSTEM]],
  [key(JobStatus.PAYMENT_RECORDED, JobStatus.REVIEWED), [JobActorType.SYSTEM]],
  [key(JobStatus.PUBLISHED, JobStatus.EXPIRED), [JobActorType.SYSTEM]],
  // DB-1: an owner closes a draft or an open job nobody is booked for
  // (service-guarded in jobs/close-job.ts).
  ...[JobStatus.DRAFT, JobStatus.PUBLISHED, JobStatus.APPLICATIONS_OPEN].map(
    (from) =>
      [
        key(from, JobStatus.CANCELLED_BY_CUSTOMER),
        [JobActorType.POSTER],
      ] as const,
  ),
  [key(JobStatus.APPLICATIONS_OPEN, JobStatus.EXPIRED), [JobActorType.SYSTEM]],
  // Disputes can be opened, or a resolution appealed, from these states. These
  // were previously written directly by the disputes service.
  ...[
    JobStatus.IN_PROGRESS,
    JobStatus.SUBMITTED,
    JobStatus.COMPLETED,
    JobStatus.PAYMENT_RECORDED,
    JobStatus.REVIEWED,
    JobStatus.CANCELLED_BY_CUSTOMER,
    JobStatus.CANCELLED_BY_WORKER,
  ].map(
    (from) =>
      [
        key(from, JobStatus.DISPUTED),
        [JobActorType.POSTER, JobActorType.WORKER],
      ] as const,
  ),
  // A customer may close a job whose worker never arrived (service-guarded:
  // no check-in, after the agreed start plus grace; reviewed by an admin).
  [
    key(JobStatus.IN_PROGRESS, JobStatus.CANCELLED_BY_CUSTOMER),
    [JobActorType.POSTER],
  ],
  [key(JobStatus.DISPUTED, JobStatus.COMPLETED), [JobActorType.ADMIN]],
  [key(JobStatus.DISPUTED, JobStatus.PAYMENT_RECORDED), [JobActorType.ADMIN]],
  [
    key(JobStatus.DISPUTED, JobStatus.CANCELLED_BY_CUSTOMER),
    [JobActorType.ADMIN],
  ],
  [
    key(JobStatus.DISPUTED, JobStatus.CANCELLED_BY_WORKER),
    [JobActorType.ADMIN],
  ],
]);

const preProgress = new Set<JobStatus>([
  JobStatus.DRAFT,
  JobStatus.PUBLISHED,
  JobStatus.APPLICATIONS_OPEN,
  JobStatus.WORKER_SELECTED,
  JobStatus.CONFIRMATION_PENDING,
  JobStatus.CONFIRMED,
  JobStatus.UPCOMING,
  JobStatus.CHECKED_IN,
]);

// Statuses before any worker was assigned. A job suspended from one of these
// can also be closed (expired or cancelled) instead of restored.
const neverAssigned = new Set<JobStatus>([
  JobStatus.DRAFT,
  JobStatus.PUBLISHED,
  JobStatus.APPLICATIONS_OPEN,
]);

/** Optional facts some admin transitions depend on. */
export interface JobTransitionContext {
  /** For a SUSPENDED job: the status it had when it was suspended. */
  suspendedFrom?: JobStatus | null;
}

/**
 * Where an admin may force a job from its current status:
 * - anything the system itself may do from that status (unsticking a job a
 *   runner should have moved), or SUSPENDED;
 * - SUSPENDED is left by restoring the status it was suspended from, or, if
 *   no worker was ever assigned, by expiring or cancelling it;
 * - a DISPUTED job is settled through dispute resolution (which also settles
 *   the assignment and payment), so it can only be suspended here.
 */
export function adminForceTargets(
  from: JobStatus,
  context: JobTransitionContext = {},
): JobStatus[] {
  if (from === JobStatus.SUSPENDED) {
    const targets = new Set<JobStatus>();
    const previous = context.suspendedFrom;
    if (previous && previous !== JobStatus.SUSPENDED) targets.add(previous);
    if (!previous || neverAssigned.has(previous)) {
      targets.add(JobStatus.EXPIRED);
      targets.add(JobStatus.CANCELLED_BY_CUSTOMER);
    }
    return [...targets];
  }
  if (from === JobStatus.DISPUTED) return [JobStatus.SUSPENDED];
  const targets = new Set<JobStatus>();
  for (const [transition, actors] of transitions) {
    const [source, target] = transition.split("->") as [JobStatus, JobStatus];
    if (source === from && actors.includes(JobActorType.SYSTEM))
      targets.add(target);
  }
  targets.add(JobStatus.SUSPENDED);
  return [...targets];
}

export class InvalidJobTransitionError extends ConflictException {
  constructor(from: JobStatus, to: JobStatus, actor: JobActorType) {
    super(`Invalid job transition: ${from} -> ${to} by ${actor}.`);
  }
}

/** Another request changed the job's status first. */
export class JobStateChangedError extends ConflictException {
  constructor() {
    super({
      code: "JOB_STATE_CHANGED",
      message: "This job was just updated. Refresh and try again.",
      messageKey: "error.job.state_changed",
    });
  }
}

export class JobStateMachine {
  async recordInitialDraft(
    transaction: Prisma.TransactionClient,
    jobId: string,
    posterUserId: string,
  ) {
    return transaction.jobStatusHistory.create({
      data: {
        job_id: jobId,
        from_status: null,
        to_status: JobStatus.DRAFT,
        actor_user_id: posterUserId,
        actor_type: JobActorType.POSTER,
      },
    });
  }

  assertAllowed(
    from: JobStatus,
    to: JobStatus,
    actor: JobActorType,
    context: JobTransitionContext = {},
  ): void {
    if (to === JobStatus.SUSPENDED && actor === JobActorType.ADMIN) return;
    if (
      actor === JobActorType.ADMIN &&
      from !== JobStatus.DISPUTED &&
      adminForceTargets(from, context).includes(to)
    ) {
      return;
    }
    if (
      to === JobStatus.CANCELLED_BY_CUSTOMER &&
      actor === JobActorType.POSTER &&
      preProgress.has(from)
    ) {
      return;
    }
    if (
      to === JobStatus.CANCELLED_BY_WORKER &&
      actor === JobActorType.WORKER &&
      preProgress.has(from)
    ) {
      return;
    }
    if (!transitions.get(key(from, to))?.includes(actor)) {
      throw new InvalidJobTransitionError(from, to, actor);
    }
  }

  async transitionInTransaction(
    transaction: Prisma.TransactionClient,
    job: Pick<Job, "id" | "status" | "workers_filled" | "workers_required">,
    to: JobStatus,
    actor: JobTransitionActor,
    reason?: string,
    context: JobTransitionContext = {},
  ) {
    this.assertAllowed(job.status, to, actor.type, context);
    if (job.workers_filled > job.workers_required) {
      throw new ConflictException("A job cannot overfill its worker slots.");
    }
    if (to === JobStatus.COMPLETED) {
      const assignments = await transaction.assignment.count({
        where: { job_id: job.id },
      });
      if (assignments === 0) {
        throw new ConflictException(
          "A job needs an assignment before completion.",
        );
      }
    }
    // Optimistic check: only move the job if it is still in the status the
    // caller validated. A concurrent request that already moved it makes this
    // update match nothing, so exactly one of them wins.
    const { count } = await transaction.job.updateMany({
      where: { id: job.id, status: job.status },
      data: { status: to },
    });
    if (count !== 1) throw new JobStateChangedError();
    const updated = await transaction.job.findUniqueOrThrow({
      where: { id: job.id },
    });
    await transaction.jobStatusHistory.create({
      data: {
        job_id: job.id,
        from_status: job.status,
        to_status: to,
        actor_user_id: actor.userId,
        actor_type: actor.type,
        reason,
      },
    });
    return updated;
  }
}

function key(from: JobStatus, to: JobStatus): TransitionKey {
  return `${from}->${to}`;
}
