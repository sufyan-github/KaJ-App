import {
  ApplicationStatus,
  AssignmentStatus,
  Prisma,
  WorkArrangement,
} from "@prisma/client";

/** Applications the customer can still choose from. */
export const WAITING_APPLICATIONS: ApplicationStatus[] = [
  ApplicationStatus.PENDING,
  ApplicationStatus.SHORTLISTED,
];

export const jobFactsSelect = {
  id: true,
  title: true,
  starts_at: true,
  ends_at: true,
  begins_at: true,
  due_at: true,
  days_per_week: true,
  hours_per_day: true,
  budget_min_poisha: true,
  budget_max_poisha: true,
  work_arrangement: true,
  published_at: true,
  created_at: true,
  location: { select: { name_bn: true, name_en: true } },
} satisfies Prisma.JobSelect;

type JobFacts = Prisma.JobGetPayload<{ select: typeof jobFactsSelect }>;

/** What, how much, when and where, as the notices and the home cards say. */
export function jobFacts(job: JobFacts, pricePoisha?: bigint | null) {
  const price =
    pricePoisha ?? job.budget_max_poisha ?? job.budget_min_poisha ?? null;
  return {
    jobId: job.id,
    jobTitle: job.title,
    pricePoisha: price?.toString() ?? null,
    startsAt: (
      job.starts_at ??
      job.begins_at ??
      job.published_at ??
      job.created_at
    ).toISOString(),
    dueAt: job.due_at?.toISOString() ?? null,
    daysPerWeek: job.days_per_week,
    hoursPerDay: job.hours_per_day,
    isOnline: job.work_arrangement === WorkArrangement.REMOTE,
    areaBn: job.location.name_bn,
    areaEn: job.location.name_en,
  };
}

/** How long a booked worker may still say that they cannot come after all. */
export const RELEASE_HOURS = 2;

export function canRelease(
  assignment: {
    status: AssignmentStatus;
    confirmed_at: Date | null;
    worker_seen_at: Date | null;
    agreed_starts_at: Date | null;
  },
  byWorker: boolean,
  now: Date,
): boolean {
  const {
    status,
    confirmed_at: confirmed,
    agreed_starts_at: start,
  } = assignment;
  if (status !== AssignmentStatus.CONFIRMED || !confirmed) return false;
  const soon = now.getTime() - confirmed.getTime() <= RELEASE_HOURS * 3_600_000;
  // Work without a time slot may begin the moment it is agreed.
  const begun = start !== null && start <= now && start > confirmed;
  if (begun) return false;
  return byWorker ? soon : assignment.worker_seen_at === null;
}
