import { Inject, Injectable } from "@nestjs/common";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDayStart } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";

const DAYS = 30;
const MOST_OPEN = 20;

export type ShortageLevel = "NEEDED" | "SOME" | "FINE" | "NO_POSTS";
type Row = {
  id: string;
  nameBn: string;
  nameEn: string;
  posts: number;
  silent: number;
  workers: number;
};
type WorkRow = Row & {
  groupBn: string;
  groupEn: string;
  /** The category itself: posts that named no exact work. */
  isWhole: boolean;
};

/**
 * Where workers are missing: many posts nobody answered, or nobody to answer
 * them. A post younger than a day is not yet called unanswered.
 */
export function shortageLevel(
  row: Pick<Row, "posts" | "silent" | "workers">,
): ShortageLevel {
  if (!row.posts) return "NO_POSTS";
  if (!row.workers || row.silent / row.posts >= 0.4) return "NEEDED";
  return row.silent / row.posts >= 0.2 ? "SOME" : "FINE";
}
const ORDER: ShortageLevel[] = ["NEEDED", "SOME", "FINE", "NO_POSTS"];

@Injectable()
export class ShortageService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async summary(by: "work" | "area") {
    const [rows, open] = await Promise.all([
      by === "work" ? this.works() : this.areas(),
      this.unanswered(),
    ]);
    return {
      by,
      days: DAYS,
      items: rows
        .map((row) => ({ ...row, level: shortageLevel(row) }))
        .sort(
          (a, b) =>
            ORDER.indexOf(a.level) - ORDER.indexOf(b.level) ||
            b.silent - a.silent ||
            b.posts - a.posts ||
            a.workers - b.workers,
        ),
      open,
    };
  }

  /** Direct bookings are not posts: one worker was asked, not everybody. */
  private get since() {
    return dhakaDayStart(this.clock.now(), DAYS - 1);
  }
  private get dayAgo() {
    return new Date(this.clock.now().getTime() - 86_400_000);
  }

  /**
   * By the exact work (the skill) a post asks for. A post that names none is
   * counted under its category, where any worker of the category could answer.
   */
  private works() {
    return this.prisma.$queryRaw<WorkRow[]>`
      WITH posts AS (
        SELECT js.skill_id, COALESCE(jc.parent_id, jc.id) AS category_id,
          COALESCE(j.published_at, j.created_at) <= ${this.dayAgo}
            AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id) AS silent
        FROM jobs j
        JOIN categories jc ON jc.id = j.category_id
        LEFT JOIN job_skills js ON js.job_id = j.id
        WHERE j.opportunity_type = 'WORK' AND j.job_type <> 'SERVICE_BOOKING'
          AND j.status <> 'DRAFT' AND j.deleted_at IS NULL
          AND COALESCE(j.published_at, j.created_at) >= ${this.since}
      ), able AS (
        SELECT us.user_id, us.skill_id, COALESCE(sc.parent_id, sc.id) AS category_id
        FROM user_skills us
        JOIN skills s ON s.id = us.skill_id
        JOIN categories sc ON sc.id = s.category_id
        JOIN users u ON u.id = us.user_id
        WHERE u.status = 'ACTIVE' AND u.deleted_at IS NULL
          AND 'WORKER' = ANY (u.role_modes::text[])
      )
      SELECT * FROM (
        SELECT s.id, s.name_bn AS "nameBn", s.name_en AS "nameEn", false AS "isWhole",
          c.name_bn AS "groupBn", c.name_en AS "groupEn",
          (SELECT COUNT(*)::int FROM posts p WHERE p.skill_id = s.id) AS posts,
          (SELECT COUNT(*)::int FROM posts p WHERE p.skill_id = s.id AND p.silent) AS silent,
          (SELECT COUNT(DISTINCT a.user_id)::int FROM able a WHERE a.skill_id = s.id) AS workers,
          s.is_active AND c.is_active AS shown
        FROM skills s JOIN categories c ON c.id = s.category_id
        UNION ALL
        SELECT c.id, c.name_bn, c.name_en, true, c.name_bn, c.name_en,
          (SELECT COUNT(*)::int FROM posts p WHERE p.skill_id IS NULL AND p.category_id = c.id),
          (SELECT COUNT(*)::int FROM posts p WHERE p.skill_id IS NULL AND p.category_id = c.id AND p.silent),
          (SELECT COUNT(DISTINCT a.user_id)::int FROM able a WHERE a.category_id = c.id),
          false
        FROM categories c WHERE c.parent_id IS NULL
      ) rows WHERE shown OR posts > 0`;
  }

  /** A worker who covers a whole thana or city covers the areas in it. */
  private areas() {
    return this.prisma.$queryRaw<Row[]>`
      WITH RECURSIVE covers AS (
        SELECT id AS area_id, id AS place_id, parent_id FROM locations
        UNION ALL
        SELECT covers.area_id, l.id, l.parent_id
        FROM covers JOIN locations l ON l.id = covers.parent_id
      ), places AS (
        SELECT pr.user_id, pr.primary_location_id AS place_id
        FROM profiles pr WHERE pr.primary_location_id IS NOT NULL
        UNION SELECT sa.user_id, sa.location_id FROM service_areas sa
      ), posts AS (
        SELECT j.location_id, COUNT(*) AS posts,
          COUNT(*) FILTER (WHERE COALESCE(j.published_at, j.created_at) <= ${this.dayAgo}
            AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id)) AS silent
        FROM jobs j
        WHERE j.opportunity_type = 'WORK' AND j.job_type <> 'SERVICE_BOOKING'
          AND j.status <> 'DRAFT' AND j.deleted_at IS NULL
          AND COALESCE(j.published_at, j.created_at) >= ${this.since}
        GROUP BY 1
      )
      SELECT l.id, l.name_bn AS "nameBn", l.name_en AS "nameEn",
        COALESCE(p.posts, 0)::int AS posts, COALESCE(p.silent, 0)::int AS silent,
        (SELECT COUNT(DISTINCT u.id)::int
          FROM covers c
          JOIN places ON places.place_id = c.place_id
          JOIN users u ON u.id = places.user_id
          WHERE c.area_id = l.id AND u.status = 'ACTIVE' AND u.deleted_at IS NULL
            AND 'WORKER' = ANY (u.role_modes::text[])) AS workers
      FROM locations l LEFT JOIN posts p ON p.location_id = l.id
      WHERE p.posts > 0 OR (l.is_active AND l.type::text = 'AREA')`;
  }

  /** Still open, and nobody has applied: the one waiting longest first. */
  private async unanswered() {
    const rows = await this.prisma.job.findMany({
      where: {
        applications: { none: {} },
        deleted_at: null,
        job_type: { not: "SERVICE_BOOKING" },
        opportunity_type: "WORK",
        status: { in: ["PUBLISHED", "APPLICATIONS_OPEN"] },
      },
      orderBy: [{ published_at: "asc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        created_at: true,
        published_at: true,
        location: { select: { name_bn: true, name_en: true } },
      },
      take: MOST_OPEN,
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      areaBn: row.location.name_bn,
      areaEn: row.location.name_en,
      since: row.published_at ?? row.created_at,
    }));
  }
}
