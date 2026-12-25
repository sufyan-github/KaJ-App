import { BadRequestException } from "@nestjs/common";
import { JobType, WorkArrangement, type Job } from "@prisma/client";

const DAY = 86_400_000;

type Timing = Pick<Job, "starts_at" | "due_at" | "days_per_week">;

/**
 * Work without one agreed time slot: finished by a date (online or a
 * project), or some hours a week (part-time). The worker chooses the hours,
 * so it never takes a place in their calendar and has no no-show.
 */
export function isOpenWork(job: Timing): boolean {
  return (
    job.starts_at === null &&
    (job.due_at !== null || job.days_per_week !== null)
  );
}

/** When people can no longer apply. */
export function openWorkExpiry(job: Timing, now: Date): Date {
  return job.due_at ?? new Date(now.getTime() + 30 * DAY);
}

/** Its agreed start: the day the poster named, or as soon as it is agreed. */
export function openWorkStart(job: Pick<Job, "begins_at">, now: Date): Date {
  return job.begins_at && job.begins_at > now ? job.begins_at : now;
}

export function assertOpenWorkInput(input: {
  jobType: JobType;
  workArrangement?: WorkArrangement;
  startsAt?: string;
  dueAt?: string;
  beginsAt?: string;
  daysPerWeek?: number;
  hoursPerDay?: number;
}): void {
  const weekly = [input.daysPerWeek, input.hoursPerDay];
  const partTime = input.jobType === JobType.MONTHLY_PART_TIME;
  if (partTime && !input.startsAt && weekly.includes(undefined))
    throw new BadRequestException(
      "Part-time work needs the days a week and the hours a day.",
    );
  if (!partTime && (weekly.some(Boolean) || input.beginsAt))
    throw new BadRequestException(
      "Days and hours a week are for part-time work.",
    );
  if (input.dueAt && (partTime || input.startsAt))
    throw new BadRequestException(
      "A deadline cannot be combined with a time slot or part-time work.",
    );
}

/** Checked again when the post opens: a draft may have waited for days. */
export function assertOpenWorkPublishable(job: Timing, now: Date): void {
  if (!job.due_at) return;
  const left = job.due_at.getTime() - now.getTime();
  if (left < 3_600_000)
    throw new BadRequestException("The deadline must be in the future.");
  if (left > 366 * DAY)
    throw new BadRequestException("The deadline must be within a year.");
}
