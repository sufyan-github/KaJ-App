import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Notification, NotificationChannel, Prisma } from "@prisma/client";
import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { CursorQueryDto } from "../../common/api/cursor-query.dto";

import { PrismaService } from "../../infra/prisma/prisma.service";
import { NotificationPreferenceDto } from "./dto/notification-preference.dto";
import { ENGLISH_BY_TYPE, TEXT_BY_KEY } from "./notification-texts";
import { PushService } from "./push.service";

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  payload?: Prisma.InputJsonObject;
  dedupeKey?: string;
}

/** Phones told at the same time. */
const AT_ONCE = 5;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly push?: PushService,
  ) {}

  /**
   * Pass a transaction client to make the notification part of a larger
   * write, and the result to showOnPhones once that write is through.
   */
  async create(
    input: NotificationInput,
    client: Prisma.TransactionClient = this.prisma,
  ) {
    const preference = await client.notificationPreference.findUnique({
      where: {
        user_id_channel_type: {
          user_id: input.userId,
          channel: NotificationChannel.IN_APP,
          type: input.type,
        },
      },
    });
    if (preference?.is_enabled === false) return null;

    const payload: Prisma.InputJsonObject = {
      ...(input.payload ?? {}),
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
    };
    if (input.dedupeKey) {
      const existing = await client.notification.findFirst({
        where: {
          user_id: input.userId,
          type: input.type,
          created_at: { gte: new Date(Date.now() - 24 * 60 * 60_000) },
          payload_json: { path: ["dedupeKey"], equals: input.dedupeKey },
        },
      });
      if (existing) return existing;
    }
    const created = await client.notification.create({
      data: {
        user_id: input.userId,
        type: input.type,
        title_key: input.title,
        body_key: input.body,
        payload_json: payload,
      },
    });
    // Inside a transaction the change may still be undone: only the bell,
    // until the caller says it is done (showOnPhones).
    if (client === this.prisma) this.showOnPhones([created]);
    return created;
  }

  /**
   * For notices written inside a transaction: call this after it, when the
   * change can no longer be undone. Nobody waits for it and it never fails.
   */
  showOnPhones(rows: readonly (Notification | null | undefined)[]): void {
    const written = rows.filter((row): row is Notification => Boolean(row));
    if (!this.push?.isOn || written.length === 0) return;
    void this.toPhonesOf(written).catch((error: unknown) =>
      this.logger.warn(
        `Notices not shown on phones: ${error instanceof Error ? error.message : "unknown"}`,
      ),
    );
  }

  private async toPhonesOf(rows: readonly Notification[]) {
    // Who switched a kind of notice off is not rung for it either.
    const off = await this.prisma.notificationPreference.findMany({
      where: {
        user_id: { in: [...new Set(rows.map((row) => row.user_id))] },
        channel: NotificationChannel.IN_APP,
        type: { in: [...new Set(rows.map((row) => row.type))] },
        is_enabled: false,
      },
      select: { user_id: true, type: true },
    });
    const muted = new Set(off.map((row) => `${row.user_id}:${row.type}`));
    const wanted = rows.filter(
      (row) => !muted.has(`${row.user_id}:${row.type}`),
    );
    // An announcement can go to very many: a few at a time, so that the
    // database keeps room for everybody else.
    for (let index = 0; index < wanted.length; index += AT_ONCE)
      await Promise.all(
        wanted.slice(index, index + AT_ONCE).map((row) => this.toPhone(row)),
      );
  }

  /** Also on the person's phone; never fails. */
  private async toPhone(row: Parameters<typeof serializeNotification>[0]) {
    if (!this.push?.isOn) return;
    const item = serializeNotification(row);
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    await this.push.send(row.user_id, (language) => ({
      title: language === "en" ? item.titleEn : item.titleBn,
      body: language === "en" ? item.bodyEn : item.bodyBn,
      data: {
        notificationId: item.id,
        type: item.type,
        jobId: text(item.payload.jobId),
        deepLink: item.deepLink ?? "",
      },
    }));
  }

  /**
   * Batched variant of create for fan-out: one preference query, one dedupe
   * query and one insert, whatever the number of recipients.
   */
  async createMany(inputs: readonly NotificationInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    const userIds = [...new Set(inputs.map((input) => input.userId))];
    const types = [...new Set(inputs.map((input) => input.type))];
    const keyed = inputs.filter((input) => input.dedupeKey);
    const [disabled, existing] = await Promise.all([
      this.prisma.notificationPreference.findMany({
        where: {
          user_id: { in: userIds },
          channel: NotificationChannel.IN_APP,
          type: { in: types },
          is_enabled: false,
        },
        select: { user_id: true, type: true },
      }),
      keyed.length === 0
        ? []
        : this.prisma.notification.findMany({
            where: {
              created_at: { gte: new Date(Date.now() - 24 * 60 * 60_000) },
              OR: keyed.map((input) => ({
                user_id: input.userId,
                type: input.type,
                payload_json: {
                  path: ["dedupeKey"],
                  equals: input.dedupeKey!,
                },
              })),
            },
            select: { user_id: true, type: true, payload_json: true },
          }),
    ]);
    const muted = new Set(disabled.map((row) => `${row.user_id}:${row.type}`));
    const seen = new Set(
      existing.map(
        (row) =>
          `${row.user_id}:${row.type}:${String(asPayload(row.payload_json).dedupeKey)}`,
      ),
    );
    const data = inputs
      .filter((input) => !muted.has(`${input.userId}:${input.type}`))
      .filter(
        (input) =>
          !input.dedupeKey ||
          !seen.has(`${input.userId}:${input.type}:${input.dedupeKey}`),
      )
      .map((input) => ({
        user_id: input.userId,
        type: input.type,
        title_key: input.title,
        body_key: input.body,
        payload_json: {
          ...(input.payload ?? {}),
          ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
        },
      }));
    if (data.length === 0) return 0;
    if (!this.push?.isOn) {
      const result = await this.prisma.notification.createMany({ data });
      return result.count;
    }
    const rows = await this.prisma.notification.createManyAndReturn({ data });
    this.showOnPhones(rows);
    return rows.length;
  }

  async list(userId: string, query: CursorQueryDto = {}) {
    const limit = query.limit ?? 100;
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { user_id: userId },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        ...pageArgs({ limit, cursor: query.cursor }),
      }),
      // Counted separately: counting within the latest 100 capped the badge.
      this.prisma.notification.count({
        where: { user_id: userId, read_at: null },
      }),
    ]);
    const { items, nextCursor } = pageResult(rows, limit);
    return {
      unreadCount,
      items: items.map(serializeNotification),
      nextCursor,
    };
  }

  async markRead(userId: string, notificationId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, user_id: userId },
      data: { read_at: new Date() },
    });
    if (result.count !== 1) throw new NotFoundException();
    return { id: notificationId, isRead: true };
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { user_id: userId, read_at: null },
      data: { read_at: new Date() },
    });
    return { updatedCount: result.count };
  }

  async preferences(userId: string) {
    const items = await this.prisma.notificationPreference.findMany({
      where: { user_id: userId },
      orderBy: [{ channel: "asc" }, { type: "asc" }],
    });
    return { items: items.map(serializePreference) };
  }

  async setPreference(userId: string, input: NotificationPreferenceDto) {
    const preference = await this.prisma.notificationPreference.upsert({
      where: {
        user_id_channel_type: {
          user_id: userId,
          channel: input.channel,
          type: input.type,
        },
      },
      create: {
        user_id: userId,
        channel: input.channel,
        type: input.type,
        is_enabled: input.isEnabled,
        quiet_hours_start: parseTime(input.quietHoursStart),
        quiet_hours_end: parseTime(input.quietHoursEnd),
      },
      update: {
        is_enabled: input.isEnabled,
        quiet_hours_start: parseTime(input.quietHoursStart),
        quiet_hours_end: parseTime(input.quietHoursEnd),
      },
    });
    return serializePreference(preference);
  }
}

function serializeNotification(item: {
  id: string;
  user_id: string;
  type: string;
  title_key: string;
  body_key: string;
  payload_json: Prisma.JsonValue;
  read_at: Date | null;
  created_at: Date;
}) {
  const payload = asPayload(item.payload_json);
  // W14: message keys (moderation, hidden content, verification) are
  // written out from the payload in both languages.
  const titleKey = TEXT_BY_KEY[item.title_key];
  const bodyKey = TEXT_BY_KEY[item.body_key];
  const titleBn = titleKey?.bn(payload) ?? titleFor(item.type, item.title_key);
  const bodyBn = bodyKey?.bn(payload) ?? bodyFor(item.type, item.body_key);
  const titleEn =
    titleKey?.en(payload) ?? titleEnglishFor(item.type, item.title_key);
  const bodyEn =
    bodyKey?.en(payload) ?? bodyEnglishFor(item.type, item.body_key);
  const deepLink = deepLinkFor(item.type, payload);
  return {
    id: item.id,
    type: item.type,
    title: titleBn,
    body: bodyBn,
    titleBn,
    bodyBn,
    titleEn,
    bodyEn,
    deepLink,
    payload,
    readAt: item.read_at?.toISOString() ?? null,
    createdAt: item.created_at.toISOString(),
  };
}

function titleEnglishFor(type: string, value: string): string {
  const titles: Record<string, string> = {
    APPLICATION_ACCEPTED: "Application accepted",
    ASSIGNMENT_CANCELLED: "Job cancelled",
    ASSIGNMENT_CONFIRMED: "Booking confirmed",
    ASSIGNMENT_DECLINED: "Worker declined the job",
    BOOKING_REQUESTED: "New booking request",
    CASH_PAYMENT_RECORDED: "Cash payment recorded",
    CHAT_MESSAGE: "New message",
    DISPUTE_OPENED: "Dispute opened",
    JOB_ALERT_MATCH: "New job for you",
    JOB_APPLICATION_RECEIVED: "New application",
    REVIEW_RECEIVED: "New review",
    TRAINING_CERTIFICATE_ISSUED: "Test passed",
    VERIFICATION_SUBMITTED: "Verification submitted",
    WORKER_CHECKED_IN: "Worker checked in",
    WORK_REVIEW_REMINDER: "Job awaiting review",
    WORK_SUBMITTED: "Work submitted",
  };
  if (titles[type]) return titles[type];
  if (/^[\x00-\x7F]+$/.test(value) && !value.includes(".")) return value;
  return ENGLISH_BY_TYPE[type]?.title ?? "KAAJ update";
}

function bodyEnglishFor(type: string, value: string): string {
  if (value === "verification.submitted.body") {
    return "Your identity verification request was submitted for review.";
  }
  if (value === "dispute.opened.body") {
    return "Your dispute was submitted. Updates will appear here.";
  }
  if (
    type === "CASH_PAYMENT_RECORDED" &&
    /^.+ has been marked as paid in cash[.]?$/u.test(value)
  ) {
    return value;
  }
  if (/^[\x00-\x7F]+$/.test(value) && !value.includes(".")) return value;

  const dynamicBangla: Array<[RegExp, (detail: string) => string]> = [
    [
      /^You were selected for (.+?)[.]?$/,
      (detail) => `You were selected for ${detail}.`,
    ],
    [
      /^(.+) কাজটিতে একজন কর্মী আবেদন করেছেন। আবেদন দেখুন।$/,
      (detail) => `A worker applied to ${detail}. Review the application.`,
    ],
    [
      /^(.+) কাজটি পর্যালোচনা করে নিশ্চিত করুন।$/,
      (detail) => `Please review and confirm ${detail}.`,
    ],
    [
      /^কর্মী (.+) কাজটি নিশ্চিত করেছেন।$/,
      (detail) => `The worker confirmed ${detail}.`,
    ],
    [
      /^(.+) কাজের জন্য আপনাকে নির্বাচিত করা হয়েছে।$/,
      (detail) => `You were selected for ${detail}.`,
    ],
    [
      /^(.+) কাজের নতুন বুকিং অনুরোধ এসেছে।$/,
      (detail) => `You received a booking request for ${detail}.`,
    ],
    [/^(.+) কাজটি বাতিল হয়েছে।$/, (detail) => `${detail} was cancelled.`],
    [
      /^(.+) কাজটি আবার আবেদনের জন্য খোলা হয়েছে।$/,
      (detail) => `${detail} is open for applications again.`,
    ],
    [
      /^কর্মী (.+) কাজের স্থানে পৌঁছে চেক-ইন করেছেন।$/,
      (detail) => `The worker checked in for ${detail}.`,
    ],
    [
      /^আপনার সতর্কতার সাথে মেলে এমন নতুন কাজ: (.+)$/,
      (detail) => `A new job matches your alert: ${detail}`,
    ],
    [
      /^আপনি (.+) কোর্সের Kaaj জ্ঞান পরীক্ষায় পাস করেছেন।$/,
      (detail) => `You passed the Kaaj knowledge test for ${detail}.`,
    ],
  ];
  for (const [pattern, render] of dynamicBangla) {
    const match = pattern.exec(value);
    if (match?.[1]) return render(match[1]);
  }

  const bodies: Record<string, string> = {
    CHAT_MESSAGE: "You received a new message in a job conversation.",
    DISPUTE_OPENED: "Your dispute was submitted. Updates will appear here.",
    REVIEW_RECEIVED: "You received a new review.",
    VERIFICATION_SUBMITTED:
      "Your identity verification request was submitted for review.",
  };
  return (
    bodies[type] ??
    ENGLISH_BY_TYPE[type]?.body ??
    "There is a new update about your work."
  );
}

function asPayload(value: Prisma.JsonValue): Record<string, unknown> {
  if (!value || Array.isArray(value) || typeof value !== "object") return {};
  return value;
}

function titleFor(type: string, value: string): string {
  const titles: Record<string, string> = {
    APPLICATION_ACCEPTED: "আবেদন গ্রহণ করা হয়েছে",
    ASSIGNMENT_CANCELLED: "কাজ বাতিল হয়েছে",
    ASSIGNMENT_CONFIRMED: "বুকিং নিশ্চিত হয়েছে",
    ASSIGNMENT_DECLINED: "কর্মী কাজটি নিশ্চিত করেননি",
    BOOKING_REQUESTED: "নতুন বুকিং অনুরোধ",
    CASH_PAYMENT_RECORDED: "নগদ পেমেন্ট রেকর্ড হয়েছে",
    DISPUTE_OPENED: "বিরোধের অনুরোধ খোলা হয়েছে",
    JOB_ALERT_MATCH: "আপনার জন্য নতুন কাজ",
    JOB_APPLICATION_RECEIVED: "নতুন আবেদন",
    REVIEW_RECEIVED: "নতুন রিভিউ",
    TRAINING_CERTIFICATE_ISSUED: "পরীক্ষায় পাস করেছেন",
    VERIFICATION_SUBMITTED: "যাচাইয়ের অনুরোধ জমা হয়েছে",
    WORKER_CHECKED_IN: "কর্মী চেক-ইন করেছেন",
    WORK_REVIEW_REMINDER: "কাজটি পর্যালোচনার অপেক্ষায়",
    WORK_SUBMITTED: "কাজ জমা হয়েছে",
  };
  if (
    value.includes(".") ||
    /^[\x00-\x7F]+$/.test(value) ||
    value.trim().length === 0
  ) {
    return titles[type] ?? "KAAJ আপডেট";
  }
  return value;
}

function bodyFor(type: string, value: string): string {
  if (value === "verification.submitted.body") {
    return "আপনার পরিচয় যাচাইয়ের অনুরোধ পর্যালোচনার জন্য জমা হয়েছে।";
  }
  if (value === "dispute.opened.body") {
    return "বিরোধের তথ্য জমা হয়েছে। পরবর্তী আপডেট এখানে জানানো হবে।";
  }

  const dynamicEnglish: Array<[RegExp, (detail: string) => string]> = [
    [
      /^(.+) has been marked as paid in cash[.]?$/,
      (detail) => `${detail} কাজটির নগদ পেমেন্ট রেকর্ড হয়েছে।`,
    ],
    [
      /^A worker applied to (.+)$/,
      (detail) => `${detail} কাজটিতে একজন কর্মী আবেদন করেছেন। আবেদন দেখুন।`,
    ],
    [
      /^Please review (.+)$/,
      (detail) => `${detail} কাজটি পর্যালোচনা করে নিশ্চিত করুন।`,
    ],
    [
      /^The worker confirmed (.+)$/,
      (detail) => `কর্মী ${detail} কাজটি নিশ্চিত করেছেন।`,
    ],
    [
      /^You were selected for (.+)$/,
      (detail) => `${detail} কাজের জন্য আপনাকে নির্বাচিত করা হয়েছে।`,
    ],
    [
      /^You received a booking request for (.+)$/,
      (detail) => `${detail} কাজের নতুন বুকিং অনুরোধ এসেছে।`,
    ],
    [/^(.+) was cancelled$/, (detail) => `${detail} কাজটি বাতিল হয়েছে।`],
    [
      /^(.+) is open for applications again$/,
      (detail) => `${detail} কাজটি আবার আবেদনের জন্য খোলা হয়েছে।`,
    ],
    [
      /^The worker arrived for (.+)$/,
      (detail) => `কর্মী ${detail} কাজের স্থানে পৌঁছে চেক-ইন করেছেন।`,
    ],
  ];
  for (const [pattern, render] of dynamicEnglish) {
    const match = pattern.exec(value);
    if (match?.[1]) return render(match[1]);
  }
  if (/^[\x00-\x7F]+$/.test(value) || value.trim().length === 0) {
    const fallback: Record<string, string> = {
      CHAT_MESSAGE: "একটি কাজের আলোচনায় নতুন বার্তা এসেছে।",
      REVIEW_RECEIVED: "আপনি একটি নতুন রিভিউ পেয়েছেন।",
    };
    return fallback[type] ?? "আপনার কাজের একটি নতুন আপডেট এসেছে।";
  }
  return value;
}

function deepLinkFor(
  type: string,
  payload: Record<string, unknown>,
): string | null {
  const assignmentId = stringValue(payload.assignmentId);
  const conversationId = stringValue(payload.conversationId);
  const disputeId = stringValue(payload.disputeId);
  const supplied = stringValue(payload.route);

  if (assignmentId && assignmentNotificationTypes.has(type)) {
    return `/assignments/${assignmentId}`;
  }
  if (conversationId && type === "CHAT_MESSAGE") {
    return `/conversations/${conversationId}`;
  }
  if (disputeId && type.startsWith("DISPUTE_")) {
    return `/disputes/${disputeId}`;
  }
  if (supplied?.startsWith("/")) return supplied;
  if (type.startsWith("VERIFICATION_")) return "/verification";
  if (type === "REVIEW_RECEIVED" || type === "REVIEW_REQUEST") {
    return "/reviews";
  }
  if (type.includes("APPLICATION")) return "/jobs";
  return null;
}

const assignmentNotificationTypes = new Set([
  "APPLICATION_ACCEPTED",
  "ASSIGNMENT_CANCELLED",
  "ASSIGNMENT_CONFIRMED",
  "ASSIGNMENT_DECLINED",
  "BOOKING_REQUESTED",
  "CASH_PAYMENT_RECORDED",
  "COMPLETION_PENDING",
  "JOB_CONFIRMED",
  "JOB_REMINDER_1H",
  "JOB_REMINDER_24H",
  "REVIEW_REQUEST",
  "WORKER_CHECKED_IN",
  "WORK_REVIEW_REMINDER",
  "WORK_SUBMITTED",
]);

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function parseTime(value?: string) {
  if (!value) return null;
  const [hour, minute] = value.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, hour, minute));
}

function serializePreference(item: {
  channel: NotificationChannel;
  type: string;
  is_enabled: boolean;
  quiet_hours_start: Date | null;
  quiet_hours_end: Date | null;
}) {
  const time = (value: Date | null) =>
    value
      ? `${value.getUTCHours().toString().padStart(2, "0")}:${value.getUTCMinutes().toString().padStart(2, "0")}`
      : null;
  return {
    channel: item.channel,
    type: item.type,
    isEnabled: item.is_enabled,
    quietHoursStart: time(item.quiet_hours_start),
    quietHoursEnd: time(item.quiet_hours_end),
  };
}
