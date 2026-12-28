import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { decisionReason } from "../admin-ops/decision-reason";
import { audit } from "../learning/learning-admin.service";
import { NotificationsService } from "../notifications/notifications.service";
import { ReviewsService } from "../reviews/reviews.service";
import { ReviewQueryDto, ReviewVisibilityDto } from "./dto/admin-tracking.dto";
import { found, person, personOf } from "./tracking-shared";

const LOW = 2;

/**
 * What people wrote about each other. Abuse or lies can be hidden, with a
 * reason the writer reads; the rating then stops counting too.
 */
@Injectable()
export class AdminReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    query: ReviewQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const page =
      query.source === "work"
        ? await this.work(query)
        : await this.homemade(query);
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_REVIEWS_VIEWED",
        "REVIEW",
        null,
        null,
        {
          search: query.search ?? null,
          source: query.source,
          state: query.state,
        },
      ),
    });
    return page;
  }

  async setVisibility(
    id: string,
    input: ReviewVisibilityDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const reason = decisionReason(input.visible, input.reason);
    const isWork = input.source === "work";
    const writerId = isWork
      ? found(await this.prisma.review.findUnique({ where: { id } }))
          .reviewer_user_id
      : found(
          await this.prisma.homemadeOrder.findFirst({
            where: { id, rating: { not: null } },
          }),
        ).buyer_user_id;
    const notice = await this.prisma.$transaction(async (transaction) => {
      const changed = isWork
        ? await this.reviews.setVisible(transaction, id, input.visible)
        : (
            await transaction.homemadeOrder.updateMany({
              data: { review_hidden_at: input.visible ? null : new Date() },
              where: {
                id,
                review_hidden_at: input.visible ? { not: null } : null,
              },
            })
          ).count > 0;
      // Someone else did the same a moment ago: nothing more to tell.
      if (!changed) return null;
      const entity = isWork ? "REVIEW" : "HOMEMADE_REVIEW";
      await transaction.moderationAction.create({
        data: {
          action: input.visible ? "RESTORE_CONTENT" : "HIDE_CONTENT",
          admin_user_id: actor.userId,
          reason,
          target_id: id,
          target_type: entity,
        },
      });
      await transaction.auditLog.create({
        data: audit(
          actor,
          context,
          input.visible ? "ADMIN_REVIEW_RESTORED" : "ADMIN_REVIEW_HIDDEN",
          entity,
          id,
          null,
          { reason },
        ),
      });
      return this.notifications.create(
        {
          userId: writerId,
          type: input.visible ? "REVIEW_RESTORED" : "REVIEW_HIDDEN",
          title: input.visible
            ? "আপনার রিভিউ আবার দেখা যাচ্ছে"
            : "আপনার একটা রিভিউ লুকানো হয়েছে",
          body: input.visible
            ? "আপনার লেখা রিভিউটা আবার সবাই দেখতে পাচ্ছেন।"
            : `কারণ: ${reason}`,
        },
        transaction,
      );
    });
    this.notifications.showOnPhones([notice]);
    return { id, visible: input.visible };
  }

  private async work(query: ReviewQueryDto) {
    const named = (search: string) => ({
      profile: {
        display_name: { contains: search, mode: "insensitive" as const },
      },
    });
    const where: Prisma.ReviewWhereInput = {
      ...(query.state === "low" ? { rating: { lte: LOW } } : {}),
      ...(query.state === "hidden" ? { is_visible: false } : {}),
      ...(query.search
        ? {
            OR: [
              { comment: { contains: query.search, mode: "insensitive" } },
              { reviewer: named(query.search) },
              { reviewee: named(query.search) },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: {
          job: { select: { title: true } },
          reviewee: person,
          reviewer: person,
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        ...pageArgs(query),
      }),
      this.prisma.review.count({ where }),
    ]);
    const page = pageResult(rows, query.limit);
    return {
      total,
      nextCursor: page.nextCursor,
      items: page.items.map((row) => ({
        id: row.id,
        jobId: row.job_id,
        orderId: null as string | null,
        title: row.job?.title ?? null,
        from: personOf(row.reviewer),
        about: personOf(row.reviewee),
        rating: row.rating,
        comment: row.comment,
        isHidden: !row.is_visible,
        createdAt: row.created_at,
      })),
    };
  }

  private async homemade(query: ReviewQueryDto) {
    const named = (search: string) => ({
      profile: {
        display_name: { contains: search, mode: "insensitive" as const },
      },
    });
    const where: Prisma.HomemadeOrderWhereInput = {
      rating: query.state === "low" ? { lte: LOW } : { not: null },
      ...(query.state === "hidden" ? { review_hidden_at: { not: null } } : {}),
      ...(query.search
        ? {
            OR: [
              { review: { contains: query.search, mode: "insensitive" } },
              { buyer: named(query.search) },
              { seller: named(query.search) },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.homemadeOrder.findMany({
        where,
        include: { buyer: person, seller: person },
        orderBy: [{ reviewed_at: "desc" }, { id: "desc" }],
        ...pageArgs(query),
      }),
      this.prisma.homemadeOrder.count({ where }),
    ]);
    const page = pageResult(rows, query.limit);
    return {
      total,
      nextCursor: page.nextCursor,
      items: page.items.map((row) => ({
        id: row.id,
        jobId: null as string | null,
        orderId: row.id as string | null,
        title: row.product_title as string | null,
        from: personOf(row.buyer),
        about: personOf(row.seller),
        rating: row.rating!,
        comment: row.review,
        isHidden: row.review_hidden_at !== null,
        createdAt: row.reviewed_at ?? row.updated_at,
      })),
    };
  }
}
