import type { ModuleKey } from "./permissions";

export type InboxEvent = {
  at: string;
  id: string;
  person: string;
  title: string | null;
  type: string;
};
export type InboxData = {
  queues: Array<{ key: string; count: number; oldestAt: string | null }>;
  recent: InboxEvent[];
};

/** What waits for a decision, in words, and the screen it is decided on. */
export const QUEUES: Record<string, { module: ModuleKey; name: string }> = {
  identity: { module: "verification", name: "NID and selfie" },
  skill: { module: "verification", name: "Skill papers" },
  jobs: { module: "jobs", name: "New jobs" },
  applications: { module: "applications", name: "Applications to KAAJ team" },
  reports: { module: "reports", name: "Safety reports" },
  disputes: { module: "disputes", name: "Disputes" },
  orderPayments: { module: "orderPayments", name: "Home-made payments" },
  mentor: { module: "learn", name: "Mentor applications" },
  business: { module: "business", name: "Trade licences" },
  risk: { module: "risk", name: "Risk signals" },
};

const EVENTS: Record<string, { module: ModuleKey; text: string }> = {
  VERIFICATION_IDENTITY: {
    module: "verification",
    text: "sent NID and selfie",
  },
  VERIFICATION_SKILL: { module: "verification", text: "sent skill papers" },
  VERIFICATION_MENTOR: { module: "learn", text: "applied to be a mentor" },
  VERIFICATION_BUSINESS: { module: "business", text: "sent a trade licence" },
  JOB_WAITING: { module: "jobs", text: "wants to post a job" },
  JOB: { module: "jobs", text: "posted a job" },
  BOOKING: { module: "jobs", text: "asked a worker directly" },
  APPLICATION: { module: "applications", text: "applied for a job" },
  REPORT: { module: "reports", text: "sent a report" },
  DISPUTE: { module: "disputes", text: "opened a dispute" },
  ORDER: { module: "orderPayments", text: "ordered a home-made product" },
  PRODUCT: { module: "categories", text: "listed a home-made product" },
  USER: { module: "users", text: "joined KAAJ" },
};

export const eventModule = (type: string): ModuleKey =>
  EVENTS[type]?.module ?? "dashboard";
export const eventText = (type: string) =>
  EVENTS[type]?.text ?? "sent something";

/** How many came after the newest one seen last time. */
export const unseen = (recent: readonly InboxEvent[], seen: string) =>
  recent.filter((event) => event.at > seen).length;
