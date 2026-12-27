import { Injectable } from "@nestjs/common";
import { AssignmentStatus, JobType, Prisma } from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { BookingQueryDto } from "./dto/admin-tracking.dto";
import { money, person, personOf } from "./tracking-shared";

const S = AssignmentStatus;
const STATES: Record<BookingQueryDto["state"], AssignmentStatus[] | null> = {
  all: null,
  waiting: [S.PENDING_CONFIRMATION],
  confirmed: [S.CONFIRMED],
  refused: [S.DECLINED, S.CANCELLED],
  done: [S.COMPLETED],
};
/** What the job service writes when the worker let the time run out. */
const NO_REPLY = "Confirmation window expired";

/** Customers who asked one worker directly. Staff look; the two decide. */
@Injectable()
export class AdminBookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: BookingQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const direct = { job: { is: { job_type: JobType.SERVICE_BOOKING } } };
    const named = (search: string) => ({
      profile: {
        display_name: { contains: search, mode: "insensitive" as const },
      },
    });
    const statuses = STATES[query.state];
    const where: Prisma.AssignmentWhereInput = {
      AND: [
        direct,
        ...(statuses ? [{ status: { in: statuses } }] : []),
        ...(query.search
          ? [
              {
                OR: [
                  { worker: named(query.search) },
                  { job: { poster: named(query.search) } },
                  {
                    job: {
                      title: {
                        contains: query.search,
                        mode: "insensitive" as const,
                      },
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    };
    const [rows, total, waiting] = await Promise.all([
      this.prisma.assignment.findMany({
        where,
        include: { job: { include: { poster: person } }, worker: person },
        // Whoever has waited longest for an answer comes first.
        orderBy:
          query.state === "waiting"
            ? [{ created_at: "asc" }, { id: "asc" }]
            : [{ created_at: "desc" }, { id: "desc" }],
        ...pageArgs(query),
      }),
      this.prisma.assignment.count({ where }),
      this.prisma.assignment.count({
        where: { ...direct, status: S.PENDING_CONFIRMATION },
      }),
    ]);
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_BOOKINGS_VIEWED",
        "ASSIGNMENT",
        null,
        null,
        { search: query.search ?? null, state: query.state },
      ),
    });
    const page = pageResult(rows, query.limit);
    return {
      total,
      waiting,
      nextCursor: page.nextCursor,
      items: page.items.map((row) => ({
        id: row.id,
        jobId: row.job_id,
        title: row.job.title,
        customer: personOf(row.job.poster),
        worker: personOf(row.worker),
        pricePoisha: money(row.agreed_price_poisha),
        startsAt: row.agreed_starts_at,
        status: row.status,
        noReply: row.status === S.DECLINED && row.cancel_reason === NO_REPLY,
        cancelReason: row.cancel_reason,
        createdAt: row.created_at,
        answerBy: row.confirmation_deadline_at,
      })),
    };
  }
}
