import { Injectable } from "@nestjs/common";
import { AssignmentStatus, JobType } from "@prisma/client";

import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import {
  found,
  money,
  person,
  personOf,
  seesSafety,
  seesSubscriptionMoney,
} from "./tracking-shared";

/** The newest of each kind; the counts beside them are of all. */
const NEWEST = 20;

/** Everything about one person, to look at only. */
@Injectable()
export class AdminUserPageService {
  constructor(private readonly prisma: PrismaService) {}

  async page(id: string, actor: AdminActor, context: AdminRequestContext) {
    const user = found(
      await this.prisma.user.findUnique({
        where: { id },
        include: {
          customer_profile: true,
          devices: { orderBy: { last_seen_at: "desc" }, take: 1 },
          profile: true,
          subscription_activity: { select: { last_open_at: true } },
          worker_profile: true,
        },
      }),
    );
    const bookings = {
      job: { job_type: JobType.SERVICE_BOOKING },
      OR: [{ worker_user_id: id }, { job: { poster_user_id: id } }],
    };
    const orders = { OR: [{ buyer_user_id: id }, { seller_user_id: id }] };
    const newest = {
      orderBy: { created_at: "desc" as const },
      take: NEWEST,
    };
    const areaId = user.profile?.primary_location_id;
    const [
      area,
      posted,
      postedCount,
      worked,
      workedCount,
      applications,
      applicationsCount,
      booked,
      bookedCount,
      ordered,
      orderedCount,
      reviews,
      reviewsCount,
      cancelledCount,
      safety,
      subscription,
    ] = await Promise.all([
      areaId
        ? this.prisma.location.findUnique({ where: { id: areaId } })
        : null,
      this.prisma.job.findMany({
        ...newest,
        where: { deleted_at: null, poster_user_id: id },
      }),
      this.prisma.job.count({
        where: { deleted_at: null, poster_user_id: id },
      }),
      this.prisma.assignment.findMany({
        ...newest,
        include: { job: { include: { poster: person } } },
        where: { worker_user_id: id },
      }),
      this.prisma.assignment.count({ where: { worker_user_id: id } }),
      this.prisma.application.findMany({
        ...newest,
        include: { job: { select: { id: true, title: true } } },
        where: {
          job: { job_type: { not: JobType.SERVICE_BOOKING } },
          worker_user_id: id,
        },
      }),
      this.prisma.application.count({
        where: {
          job: { job_type: { not: JobType.SERVICE_BOOKING } },
          worker_user_id: id,
        },
      }),
      this.prisma.assignment.findMany({
        ...newest,
        include: { job: { include: { poster: person } }, worker: person },
        where: bookings,
      }),
      this.prisma.assignment.count({ where: bookings }),
      this.prisma.homemadeOrder.findMany({
        ...newest,
        include: { buyer: person, seller: person },
        where: orders,
      }),
      this.prisma.homemadeOrder.count({ where: orders }),
      this.prisma.review.findMany({
        ...newest,
        include: { reviewer: person },
        where: { reviewee_user_id: id },
      }),
      this.prisma.review.count({ where: { reviewee_user_id: id } }),
      this.prisma.assignment.count({
        where: {
          cancelled_by_user_id: id,
          status: AssignmentStatus.CANCELLED,
        },
      }),
      seesSafety(actor) ? this.safety(id) : null,
      seesSubscriptionMoney(actor) ? this.subscription(id) : null,
    ]);
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_USER_PAGE_VIEWED",
        "USER",
        id,
        null,
        null,
      ),
    });
    const work = user.worker_profile;
    const custom = user.customer_profile;
    return {
      id: user.id,
      name: user.profile?.display_name ?? "",
      phone: user.phone_e164,
      email: user.email,
      status: user.status,
      roles: user.role_modes,
      trustLevel: user.profile?.trust_level ?? "NONE",
      areaBn: area?.name_bn ?? null,
      areaEn: area?.name_en ?? null,
      createdAt: user.created_at,
      lastSeenAt: latest(
        user.subscription_activity?.last_open_at,
        user.last_active_at,
        user.devices[0]?.last_seen_at,
      ),
      appVersion: user.devices[0]?.app_version ?? null,
      moderationLevel: user.moderation_level,
      moderationReason: user.moderation_reason,
      restrictionEndsAt: user.restriction_ends_at,
      reverificationRequired: user.reverification_required,
      counts: {
        completedJobs: work?.completed_jobs_count ?? 0,
        cancelled: cancelledCount,
        reports: safety?.reportsCount ?? null,
        posted: postedCount,
        worked: workedCount,
        applications: applicationsCount,
        bookings: bookedCount,
        orders: orderedCount,
        reviews: reviewsCount,
      },
      workerRating: work?.rating_count
        ? { average: work.rating_avg.toString(), count: work.rating_count }
        : null,
      customerRating: custom?.rating_count
        ? { average: custom.rating_avg.toString(), count: custom.rating_count }
        : null,
      /** Null when this role does not see it. */
      subscription,
      verifications: safety?.verifications ?? null,
      reports: safety?.reports ?? null,
      decisions: safety?.decisions ?? null,
      posted: posted.map((job) => ({
        id: job.id,
        title: job.title,
        status: job.status,
        createdAt: job.created_at,
      })),
      worked: worked.map((item) => ({
        id: item.id,
        jobId: item.job_id,
        title: item.job.title,
        other: personOf(item.job.poster),
        status: item.status,
        pricePoisha: money(item.agreed_price_poisha),
        createdAt: item.created_at,
      })),
      applications: applications.map((item) => ({
        id: item.id,
        jobId: item.job.id,
        title: item.job.title,
        status: item.status,
        pricePoisha: money(item.proposed_price_poisha),
        createdAt: item.created_at,
      })),
      bookings: booked.map((item) => ({
        id: item.id,
        jobId: item.job_id,
        title: item.job.title,
        asWorker: item.worker_user_id === id,
        other: personOf(
          item.worker_user_id === id ? item.job.poster : item.worker,
        ),
        status: item.status,
        pricePoisha: money(item.agreed_price_poisha),
        createdAt: item.created_at,
      })),
      orders: ordered.map((item) => ({
        id: item.id,
        number: item.number,
        title: item.product_title,
        asSeller: item.seller_user_id === id,
        other: personOf(item.seller_user_id === id ? item.buyer : item.seller),
        status: item.status,
        totalPoisha: money(item.offer_total_poisha),
        createdAt: item.created_at,
      })),
      reviews: reviews.map((item) => ({
        id: item.id,
        jobId: item.job_id,
        from: personOf(item.reviewer),
        rating: item.rating,
        comment: item.comment,
        isHidden: !item.is_visible,
        createdAt: item.created_at,
      })),
    };
  }

  private async safety(id: string) {
    const newest = {
      orderBy: { created_at: "desc" as const },
      take: NEWEST,
    };
    const [verifications, reports, reportsCount, decisions] = await Promise.all(
      [
        this.prisma.verificationRequest.findMany({
          ...newest,
          where: { user_id: id },
        }),
        this.prisma.report.findMany({
          ...newest,
          include: { reporter: person },
          where: { subject_user_id: id },
        }),
        this.prisma.report.count({ where: { subject_user_id: id } }),
        this.prisma.moderationAction.findMany({
          ...newest,
          where: { target_id: id, target_type: "USER" },
        }),
      ],
    );
    return {
      reportsCount,
      verifications: verifications.map((item) => ({
        id: item.id,
        kind: item.kind,
        status: item.status,
        sentAt: item.created_at,
        decidedAt: item.reviewed_at,
        rejectionReason: item.rejection_reason,
      })),
      reports: reports.map((item) => ({
        id: item.id,
        from: personOf(item.reporter),
        reasonCode: item.reason_code,
        description: item.description,
        status: item.status,
        createdAt: item.created_at,
      })),
      decisions: decisions.map((item) => ({
        id: item.id,
        action: item.action,
        reason: item.reason,
        createdAt: item.created_at,
      })),
    };
  }

  private async subscription(id: string) {
    const [latest, paid] = await Promise.all([
      this.prisma.subscription.findFirst({
        include: { plan: { select: { name_bn: true, name_en: true } } },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        where: { user_id: id },
      }),
      this.prisma.subscriptionChargeDay.aggregate({
        _count: true,
        _max: { day: true },
        _sum: { amount_poisha: true },
        where: { user_id: id },
      }),
    ]);
    return {
      status: latest?.status ?? null,
      planBn: latest?.plan.name_bn ?? null,
      planEn: latest?.plan.name_en ?? null,
      startsAt: latest?.starts_at ?? null,
      expiresAt: latest?.expires_at ?? null,
      cancelledAt: latest?.cancelled_at ?? null,
      paidDays: paid._count,
      paidPoisha: (paid._sum.amount_poisha ?? 0n).toString(),
      lastPaidDay: paid._max.day?.toISOString().slice(0, 10) ?? null,
    };
  }
}

/** Each record is kept for its own purpose; the newest one is the truth. */
const latest = (...times: Array<Date | null | undefined>) =>
  times.reduce<Date | null>(
    (newest, at) => (at && (!newest || at > newest) ? at : newest),
    null,
  );
