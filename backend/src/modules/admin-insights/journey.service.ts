import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDayStart } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { OFFICIAL_ACCOUNT_EMAIL } from "../official-content/official-account";
import { Side, StoppedPeopleQueryDto } from "./dto/admin-insights.dto";

const MOST_PEOPLE = 200;

/** Each side's steps, in the order they can be taken. */
const STEPS: Record<Side, string[]> = {
  customer: ["tried", "answered", "confirmed", "finished"],
  worker: ["tried", "chosen", "confirmed", "finished"],
};
const REAL_JOB = Prisma.sql`j.opportunity_type = 'WORK' AND j.deleted_at IS NULL`;
const AGREED = Prisma.sql`(a.confirmed_at IS NOT NULL OR a.status IN ('CONFIRMED', 'COMPLETED'))`;

/**
 * How far the people who joined in a period have come. A step counts only for
 * who took every step before it, so the numbers can only go down.
 */
@Injectable()
export class JourneyService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async summary(days: number) {
    const [worker, customer] = await Promise.all([
      this.side("worker", days),
      this.side("customer", days),
    ]);
    return { days, worker, customer };
  }

  /** Who took every step before this one, but not this one. */
  async stopped(
    query: StoppedPeopleQueryDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const steps = STEPS[query.side];
    const at = steps.indexOf(query.step);
    const missing =
      query.step === "identity" && query.side === "worker"
        ? Prisma.sql`waits_for_nid`
        : at < 0
          ? Prisma.sql`false`
          : Prisma.sql`${at === 0 ? Prisma.sql`true` : column(steps[at - 1]!)} AND NOT ${column(query.step)}`;
    const items = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string | null;
        phone: string | null;
        joinedAt: Date;
        lastSeenAt: Date | null;
      }>
    >`${this.people(query.side, query.days)}
      SELECT id, name, phone, created_at AS "joinedAt", last_seen AS "lastSeenAt"
      FROM people WHERE ${missing}
      ORDER BY created_at DESC, id DESC LIMIT ${MOST_PEOPLE}`;
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_JOURNEY_PEOPLE_VIEWED",
        "USER",
        null,
        null,
        { days: query.days, side: query.side, step: query.step },
      ),
    });
    return {
      items: items.map((item) => ({ ...item, name: item.name ?? "" })),
      most: MOST_PEOPLE,
    };
  }

  private async side(side: Side, days: number) {
    const steps = STEPS[side];
    const [row] = await this.prisma.$queryRaw<
      Array<Record<string, number>>
    >`${this.people(side, days)}
      SELECT COUNT(*)::int AS joined,
        ${Prisma.join(
          steps.map(
            (step) =>
              Prisma.sql`COUNT(*) FILTER (WHERE ${column(step)})::int AS ${column(step)}`,
          ),
        )},
        COUNT(*) FILTER (WHERE nid_sent)::int AS "nidSent",
        COUNT(*) FILTER (WHERE nid_approved)::int AS "nidApproved",
        COUNT(*) FILTER (WHERE waits_for_nid)::int AS "waitsForNid"
      FROM people`;
    return {
      steps: ["joined", ...steps].map((key) => ({ key, count: row![key]! })),
      nidApproved: row!.nidApproved!,
      nidSent: row!.nidSent!,
      waitsForNid: row!.waitsForNid!,
    };
  }

  /**
   * A person belongs to the side they use now. Whoever never chose one is a
   * customer, as in the app.
   */
  private people(side: Side, days: number) {
    const from = days ? dhakaDayStart(this.clock.now(), days - 1) : new Date(0);
    const own =
      side === "worker"
        ? Prisma.sql`u.active_role::text IN ('WORKER', 'MENTOR')`
        : Prisma.sql`u.active_role::text NOT IN ('WORKER', 'MENTOR')`;
    const mine =
      side === "worker"
        ? Prisma.sql`a.worker_user_id = u.id`
        : Prisma.sql`j.poster_user_id = u.id`;
    const assigned = (extra: Prisma.Sql) => Prisma.sql`EXISTS (
      SELECT 1 FROM assignments a JOIN jobs j ON j.id = a.job_id
      WHERE ${mine} AND ${REAL_JOB} AND ${extra})`;
    const applied = (whose: Prisma.Sql) => Prisma.sql`EXISTS (
      SELECT 1 FROM applications p JOIN jobs j ON j.id = p.job_id
      WHERE ${whose} AND ${REAL_JOB})`;
    const flags =
      side === "worker"
        ? Prisma.sql`
            ${applied(Prisma.sql`p.worker_user_id = u.id`)} AS tried,
            ${assigned(Prisma.sql`true`)} AS chosen,`
        : Prisma.sql`
            EXISTS (SELECT 1 FROM jobs j WHERE j.poster_user_id = u.id
              AND ${REAL_JOB} AND j.status <> 'DRAFT') AS tried,
            ${applied(Prisma.sql`j.poster_user_id = u.id`)} AS answered,`;
    return Prisma.sql`WITH people AS (
      SELECT u.id, pr.display_name AS name, u.phone_e164 AS phone, u.created_at,
        GREATEST(u.last_active_at, (
          SELECT MAX(d.last_seen_at) FROM user_devices d WHERE d.user_id = u.id
        ), (
          SELECT sa.last_open_at FROM subscription_activity sa WHERE sa.user_id = u.id
        )) AS last_seen,
        ${flags}
        ${assigned(AGREED)} AS confirmed,
        ${assigned(Prisma.sql`a.status = 'COMPLETED'`)} AS finished,
        EXISTS (SELECT 1 FROM verification_requests v WHERE v.user_id = u.id
          AND v.kind = 'IDENTITY' AND v.status <> 'NOT_SUBMITTED') AS nid_sent,
        COALESCE(pr.trust_level::text, 'NONE') NOT IN ('NONE', 'PHONE') AS nid_approved,
        COALESCE(pr.trust_level::text, 'NONE') IN ('NONE', 'PHONE')
          AND ${assigned(Prisma.sql`a.status = 'PENDING_CONFIRMATION'`)} AS waits_for_nid
      FROM users u LEFT JOIN profiles pr ON pr.user_id = u.id
      WHERE u.deleted_at IS NULL AND NOT u.is_admin
        AND u.email IS DISTINCT FROM ${OFFICIAL_ACCOUNT_EMAIL}
        AND u.created_at >= ${from} AND ${own}
    )`;
  }
}

/** Only the names above ever reach this. */
const COLUMNS: Record<string, Prisma.Sql> = Object.fromEntries(
  ["tried", "chosen", "answered", "confirmed", "finished"].map((name) => [
    name,
    Prisma.raw(`"${name}"`),
  ]),
);
const column = (step: string) => COLUMNS[step]!;
