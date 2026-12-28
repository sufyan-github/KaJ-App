import {
  HomemadeOrderStatus,
  Prisma,
  PrismaClient,
  SessionParticipantStatus,
  SessionStatus,
  UserStatus,
} from "@prisma/client";

import type { NotificationsService } from "../notifications/notifications.service";

/**
 * DB-3: an account that can take part. Listings (work and learning feeds)
 * and session reminders only come from such accounts, so a suspended,
 * banned or deleting person's listings disappear while that lasts.
 */
export const ACTIVE_ACCOUNT = {
  status: UserStatus.ACTIVE,
  deleted_at: null,
} satisfies Prisma.UserWhereInput;

/**
 * DB-3: when someone is suspended, banned or asks to delete their account,
 * the sessions they host that have not happened yet are cancelled, and the
 * people who had a place are told. Returns the cancelled session ids.
 */
export async function cancelHostedSessions(
  prisma: PrismaClient,
  hostUserId: string,
  reason: string,
  phones?: Pick<NotificationsService, "showOnPhones">,
): Promise<string[]> {
  const now = new Date();
  const sessions = await prisma.session.findMany({
    where: {
      host_user_id: hostUserId,
      status: { in: [SessionStatus.DRAFT, SessionStatus.SCHEDULED] },
      starts_at: { gt: now },
    },
    select: {
      id: true,
      title: true,
      participants: {
        where: {
          user_id: { not: hostUserId },
          status: {
            in: [
              SessionParticipantStatus.INVITED,
              SessionParticipantStatus.ACCEPTED,
              SessionParticipantStatus.WAITLISTED,
            ],
          },
        },
        select: { user_id: true },
      },
    },
  });
  for (const session of sessions) {
    const cancelled = await prisma.session.updateMany({
      where: {
        id: session.id,
        status: { in: [SessionStatus.DRAFT, SessionStatus.SCHEDULED] },
      },
      data: {
        status: SessionStatus.CANCELLED,
        cancelled_at: now,
        cancel_reason: reason,
      },
    });
    if (cancelled.count !== 1 || !session.participants.length) continue;
    const notices = await prisma.notification.createManyAndReturn({
      data: session.participants.map((participant) => ({
        user_id: participant.user_id,
        type: "SESSION_CANCELLED",
        title_key: "সেশন বাতিল",
        body_key: `${session.title} — বাতিল হয়েছে: আয়োজক এখন আর পাওয়া যাচ্ছেন না।`,
        payload_json: {
          route: `/sessions/${session.id}`,
          sessionId: session.id,
        },
      })),
    });
    phones?.showOnPhones(notices);
  }
  return sessions.map((session) => session.id);
}

/**
 * The same for home-made orders still going on, whichever side the person
 * is on: they are cancelled and the other side is told. Returns their ids.
 */
export async function cancelHomemadeOrders(
  prisma: PrismaClient,
  userId: string,
  reason: string,
  phones?: Pick<NotificationsService, "showOnPhones">,
): Promise<string[]> {
  const open = {
    status: {
      in: [
        HomemadeOrderStatus.REQUESTED,
        HomemadeOrderStatus.OFFERED,
        HomemadeOrderStatus.AGREED,
        HomemadeOrderStatus.CONFIRMED,
        HomemadeOrderStatus.READY,
      ],
    },
  };
  const orders = await prisma.homemadeOrder.findMany({
    where: {
      ...open,
      OR: [{ buyer_user_id: userId }, { seller_user_id: userId }],
    },
    select: {
      id: true,
      product_title: true,
      buyer_user_id: true,
      seller_user_id: true,
    },
  });
  const cancelled: string[] = [];
  for (const order of orders) {
    const changed = await prisma.homemadeOrder.updateMany({
      where: { id: order.id, ...open },
      data: {
        status: HomemadeOrderStatus.CANCELLED,
        closed_at: new Date(),
        close_reason: reason,
      },
    });
    if (changed.count !== 1) continue;
    cancelled.push(order.id);
    // Staff can still send it to the seller if that is fair.
    await prisma.homemadePayment.updateMany({
      where: { order_id: order.id, status: "VERIFIED" },
      data: { status: "REFUND_DUE" },
    });
    const notice = await prisma.notification.create({
      data: {
        user_id:
          order.buyer_user_id === userId
            ? order.seller_user_id
            : order.buyer_user_id,
        type: "HOMEMADE_ORDER_CANCELLED",
        title_key: "অর্ডার বাতিল হয়েছে",
        body_key: `${order.product_title}: অপর পক্ষকে এখন আর পাওয়া যাচ্ছে না।`,
        payload_json: {
          route: `/homemade/orders/${order.id}`,
          orderId: order.id,
        },
      },
    });
    phones?.showOnPhones([notice]);
  }
  return cancelled;
}
