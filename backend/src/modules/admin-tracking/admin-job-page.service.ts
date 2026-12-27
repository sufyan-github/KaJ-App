import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { found, money, person, personOf, seesSafety } from "./tracking-shared";

const MOST_APPLICATIONS = 100;

/** One job from the post to the payment, to look at only. */
@Injectable()
export class AdminJobPageService {
  constructor(private readonly prisma: PrismaService) {}

  async page(id: string, actor: AdminActor, context: AdminRequestContext) {
    const job = found(
      await this.prisma.job.findUnique({
        where: { id },
        include: {
          applications: {
            include: { worker: person },
            orderBy: { created_at: "asc" },
            take: MOST_APPLICATIONS,
          },
          assignments: {
            include: { work_sessions: true, worker: person },
            orderBy: { created_at: "asc" },
          },
          category: { select: { name_bn: true, name_en: true } },
          disputes: { orderBy: { created_at: "desc" } },
          location: { select: { name_bn: true, name_en: true } },
          payments: { orderBy: { created_at: "asc" } },
          poster: person,
          reviews: {
            include: { reviewee: person, reviewer: person },
            orderBy: { created_at: "asc" },
          },
          status_history: {
            include: { actor: person },
            orderBy: [{ created_at: "asc" }, { id: "asc" }],
          },
        },
      }),
    );
    const reports = seesSafety(actor)
      ? await this.prisma.report.findMany({
          orderBy: { created_at: "desc" },
          where: {
            OR: [
              { target_id: job.id, target_type: "JOB" },
              {
                target_id: { in: job.assignments.map((item) => item.id) },
                target_type: "ASSIGNMENT",
              },
            ],
          },
        })
      : null;
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_JOB_PAGE_VIEWED",
        "JOB",
        id,
        null,
        null,
      ),
    });
    return {
      id: job.id,
      title: job.title,
      description: job.description,
      status: job.status,
      jobType: job.job_type,
      isLearning: job.opportunity_type !== "WORK",
      categoryBn: job.category.name_bn,
      categoryEn: job.category.name_en,
      areaBn: job.location.name_bn,
      areaEn: job.location.name_en,
      budgetMinPoisha: money(job.budget_min_poisha),
      budgetMaxPoisha: money(job.budget_max_poisha),
      startsAt: job.starts_at,
      endsAt: job.ends_at,
      dueAt: job.due_at,
      viewsCount: job.views_count,
      applicationsCount: job.applications_count,
      workersFilled: job.workers_filled,
      workersRequired: job.workers_required,
      approvalRequestedAt: job.approval_requested_at,
      approvalNote: job.approval_note,
      createdAt: job.created_at,
      poster: personOf(job.poster),
      history: job.status_history.map((step) => ({
        id: step.id,
        status: step.to_status,
        at: step.created_at,
        by: step.actor ? personOf(step.actor) : null,
        byType: step.actor_type,
        reason: step.reason,
      })),
      applications: job.applications.map((item) => ({
        id: item.id,
        worker: personOf(item.worker),
        status: item.status,
        pricePoisha: money(item.proposed_price_poisha),
        message: item.message,
        createdAt: item.created_at,
      })),
      assignments: job.assignments.map((item) => {
        const session = item.work_sessions[0];
        return {
          id: item.id,
          worker: personOf(item.worker),
          status: item.status,
          pricePoisha: money(item.agreed_price_poisha),
          startsAt: item.agreed_starts_at,
          cancelReason: item.cancel_reason,
          checkinAt: session?.checkin_at ?? null,
          checkoutAt: session?.checkout_at ?? null,
          minutesWorked: session?.minutes_worked ?? null,
        };
      }),
      payments: job.payments.map((item) => ({
        id: item.id,
        status: item.status,
        method: item.method,
        amountPoisha: money(item.amount_poisha),
        recordedAt: item.cash_recorded_at,
      })),
      disputes: job.disputes.map((item) => ({
        id: item.id,
        status: item.status,
        reasonCode: item.reason_code,
        decision: item.decision,
        createdAt: item.created_at,
      })),
      /** Null when this role does not handle reports. */
      reports:
        reports?.map((item) => ({
          id: item.id,
          status: item.status,
          reasonCode: item.reason_code,
          createdAt: item.created_at,
        })) ?? null,
      reviews: job.reviews.map((item) => ({
        id: item.id,
        from: personOf(item.reviewer),
        about: personOf(item.reviewee),
        rating: item.rating,
        comment: item.comment,
        isHidden: !item.is_visible,
      })),
    };
  }
}
