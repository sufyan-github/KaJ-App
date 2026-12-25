import { Prisma } from "@prisma/client";

const name = { select: { id: true, name_bn: true, name_en: true } } as const;

/**
 * Everything someone without an account may read about a job. A field that is
 * not listed here never leaves the database: not the poster, the business,
 * the description, the area label, the address or the pin.
 */
export const guestJobSelect = {
  id: true,
  title: true,
  status: true,
  starts_at: true,
  ends_at: true,
  due_at: true,
  days_per_week: true,
  hours_per_day: true,
  job_type: true,
  payment_model: true,
  work_arrangement: true,
  student_friendly: true,
  budget_min_poisha: true,
  budget_max_poisha: true,
  category: { select: { ...name.select, icon: true } },
  location: name,
  skills: { select: { skill: name } },
} satisfies Prisma.JobSelect;

type GuestJob = Prisma.JobGetPayload<{ select: typeof guestJobSelect }>;

export function guestJob(job: GuestJob) {
  return {
    ...job,
    title: withoutContacts(job.title),
    budget_min_poisha: job.budget_min_poisha?.toString() ?? null,
    budget_max_poisha: job.budget_max_poisha?.toString() ?? null,
  };
}

const HIDDEN = "•••";
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/gu;
/** Eight or more digits, Latin or Bangla, with the usual separators. */
const PHONE = /\+?[0-9০-৯](?:[\s().-]*[0-9০-৯]){7,}/gu;

/** People type their number into a title; guests don't get to collect it. */
export function withoutContacts(text: string): string {
  return text.replace(EMAIL, HIDDEN).replace(PHONE, HIDDEN);
}
