import { Injectable } from "@nestjs/common";
import {
  AdminRole,
  ApplicationStatus,
  DisputeStatus,
  HomemadeOrderStatus,
  HomemadePaymentStatus,
  JobStatus,
  JobType,
  ReportStatus,
  RiskReviewStatus,
  VerificationKind,
  VerificationStatus,
} from "@prisma/client";

import { PrismaService } from "../../infra/prisma/prisma.service";
import { AdminActor } from "../admin-auth/admin-auth.types";
import { OFFICIAL_ACCOUNT_EMAIL } from "../official-content/official-account";

const { ADMIN, FINANCE, MODERATOR, SUPPORT } = AdminRole;
const EVERYONE = [ADMIN, MODERATOR, SUPPORT, FINANCE];
const RECENT = 25;

interface Waiting {
  count: number;
  oldestAt: Date | null;
}
export interface InboxEvent {
  at: Date;
  id: string;
  /** The person it came from. */
  person: string;
  title: string | null;
  type: string;
}

const named = { select: { profile: { select: { display_name: true } } } };
const nameOf = (user: { profile: { display_name: string } | null }) =>
  user.profile?.display_name ?? "";

/**
 * What waits for a decision, and what people sent lately. The console asks
 * every minute, so nothing here is written to the audit trail and no private
 * text is returned: opening the item itself still is audited.
 */
@Injectable()
export class AdminInboxService {
  constructor(private readonly prisma: PrismaService) {}

  async inbox(actor: AdminActor) {
    const queues = this.queues().filter((item) =>
      item.roles.includes(actor.role),
    );
    const sources = this.sources().filter((item) =>
      item.roles.includes(actor.role),
    );
    const [waiting, events] = await Promise.all([
      Promise.all(queues.map((item) => item.read())),
      Promise.all(sources.map((item) => item.read())),
    ]);
    return {
      queues: queues.map((item, index) => ({
        key: item.key,
        ...waiting[index]!,
      })),
      recent: events
        .flat()
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, RECENT),
    };
  }

  /** Each queue is for the roles that may decide in it or open it. */
  private queues(): Array<{
    key: string;
    read: () => Promise<Waiting>;
    roles: AdminRole[];
  }> {
    const verification = (key: string, kind: VerificationKind) => ({
      key,
      read: async () => {
        const found = await this.prisma.verificationRequest.aggregate({
          _count: true,
          _min: { created_at: true },
          where: { kind, status: VerificationStatus.PENDING },
        });
        return { count: found._count, oldestAt: found._min.created_at };
      },
      roles: [ADMIN, MODERATOR, SUPPORT],
    });
    return [
      verification("identity", VerificationKind.IDENTITY),
      verification("skill", VerificationKind.SKILL),
      {
        key: "jobs",
        read: async () => {
          const found = await this.prisma.job.aggregate({
            _count: true,
            _min: { approval_requested_at: true },
            where: {
              approval_requested_at: { not: null },
              deleted_at: null,
              status: JobStatus.DRAFT,
            },
          });
          return {
            count: found._count,
            oldestAt: found._min.approval_requested_at,
          };
        },
        roles: EVERYONE,
      },
      {
        key: "applications",
        read: async () => {
          const found = await this.prisma.application.aggregate({
            _count: true,
            _min: { created_at: true },
            where: {
              job: { poster: { email: OFFICIAL_ACCOUNT_EMAIL } },
              status: ApplicationStatus.PENDING,
            },
          });
          return { count: found._count, oldestAt: found._min.created_at };
        },
        roles: EVERYONE,
      },
      {
        key: "reports",
        read: async () => {
          const found = await this.prisma.report.aggregate({
            _count: true,
            _min: { created_at: true },
            where: {
              status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] },
            },
          });
          return { count: found._count, oldestAt: found._min.created_at };
        },
        roles: [ADMIN, MODERATOR, SUPPORT],
      },
      {
        key: "disputes",
        read: async () => {
          const found = await this.prisma.dispute.aggregate({
            _count: true,
            _min: { created_at: true },
            where: {
              status: {
                in: [
                  DisputeStatus.OPEN,
                  DisputeStatus.EVIDENCE,
                  DisputeStatus.UNDER_REVIEW,
                ],
              },
            },
          });
          return { count: found._count, oldestAt: found._min.created_at };
        },
        roles: EVERYONE,
      },
      {
        key: "orderPayments",
        read: async () => {
          const [payments, problems] = await Promise.all([
            this.prisma.homemadePayment.aggregate({
              _count: true,
              _min: { created_at: true },
              where: {
                status: {
                  in: [
                    HomemadePaymentStatus.SUBMITTED,
                    HomemadePaymentStatus.PAYOUT_DUE,
                    HomemadePaymentStatus.REFUND_DUE,
                  ],
                },
              },
            }),
            this.prisma.homemadeOrder.aggregate({
              _count: true,
              _min: { problem_at: true },
              where: {
                problem_at: { not: null },
                status: HomemadeOrderStatus.READY,
              },
            }),
          ]);
          return {
            count: payments._count + problems._count,
            oldestAt: earlier(
              payments._min.created_at,
              problems._min.problem_at,
            ),
          };
        },
        roles: [ADMIN, FINANCE],
      },
      verification("mentor", VerificationKind.MENTOR),
      verification("business", VerificationKind.BUSINESS),
      {
        key: "risk",
        read: async () => {
          const found = await this.prisma.riskReviewItem.aggregate({
            _count: true,
            _min: { created_at: true },
            where: {
              status: {
                in: [RiskReviewStatus.OPEN, RiskReviewStatus.UNDER_REVIEW],
              },
            },
          });
          return { count: found._count, oldestAt: found._min.created_at };
        },
        roles: [ADMIN, MODERATOR, SUPPORT],
      },
    ];
  }

  private sources(): Array<{
    read: () => Promise<InboxEvent[]>;
    roles: AdminRole[];
  }> {
    const newest = { orderBy: { created_at: "desc" as const }, take: RECENT };
    return [
      {
        read: async () =>
          (
            await this.prisma.verificationRequest.findMany({
              ...newest,
              select: { created_at: true, id: true, kind: true, user: named },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row.user),
            title: null,
            type: `VERIFICATION_${row.kind}`,
          })),
        roles: [ADMIN, MODERATOR, SUPPORT],
      },
      {
        // A draft nobody sent is private; a waiting or published one is not.
        read: async () =>
          (
            await this.prisma.job.findMany({
              ...newest,
              select: {
                approval_requested_at: true,
                created_at: true,
                id: true,
                job_type: true,
                poster: named,
                status: true,
                title: true,
              },
              where: {
                deleted_at: null,
                OR: [
                  { status: { not: JobStatus.DRAFT } },
                  { approval_requested_at: { not: null } },
                ],
              },
            })
          ).map((row) => ({
            at: row.approval_requested_at ?? row.created_at,
            id: row.id,
            person: nameOf(row.poster),
            title: row.title,
            type:
              row.job_type === JobType.SERVICE_BOOKING
                ? "BOOKING"
                : row.status === JobStatus.DRAFT
                  ? "JOB_WAITING"
                  : "JOB",
          })),
        roles: EVERYONE,
      },
      {
        read: async () =>
          (
            await this.prisma.application.findMany({
              ...newest,
              select: {
                created_at: true,
                id: true,
                job: { select: { title: true } },
                worker: named,
              },
              // The booking itself is already listed.
              where: { job: { job_type: { not: JobType.SERVICE_BOOKING } } },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row.worker),
            title: row.job.title,
            type: "APPLICATION",
          })),
        roles: EVERYONE,
      },
      {
        read: async () =>
          (
            await this.prisma.report.findMany({
              ...newest,
              select: { created_at: true, id: true, reporter: named },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row.reporter),
            title: null,
            type: "REPORT",
          })),
        roles: [ADMIN, MODERATOR, SUPPORT],
      },
      {
        read: async () =>
          (
            await this.prisma.homemadeOrder.findMany({
              ...newest,
              select: {
                buyer: named,
                created_at: true,
                id: true,
                product_title: true,
              },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row.buyer),
            title: row.product_title,
            type: "ORDER",
          })),
        roles: EVERYONE,
      },
      {
        read: async () =>
          (
            await this.prisma.homemadeProduct.findMany({
              ...newest,
              select: {
                created_at: true,
                id: true,
                seller: named,
                title: true,
              },
              where: { deleted_at: null },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row.seller),
            title: row.title,
            type: "PRODUCT",
          })),
        roles: [ADMIN, MODERATOR, SUPPORT],
      },
      {
        read: async () =>
          (
            await this.prisma.dispute.findMany({
              ...newest,
              select: {
                created_at: true,
                id: true,
                job: { select: { title: true } },
                opened_by: named,
              },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row.opened_by),
            title: row.job.title,
            type: "DISPUTE",
          })),
        roles: EVERYONE,
      },
      {
        read: async () =>
          (
            await this.prisma.user.findMany({
              ...newest,
              select: {
                created_at: true,
                id: true,
                profile: { select: { display_name: true } },
              },
              where: { deleted_at: null, is_admin: false },
            })
          ).map((row) => ({
            at: row.created_at,
            id: row.id,
            person: nameOf(row),
            title: null,
            type: "USER",
          })),
        roles: EVERYONE,
      },
    ];
  }
}

function earlier(a: Date | null, b: Date | null): Date | null {
  if (!a || !b) return a ?? b;
  return a < b ? a : b;
}
