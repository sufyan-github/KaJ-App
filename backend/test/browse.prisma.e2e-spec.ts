import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { JobStatus, RoleMode, UserStatus } from "@prisma/client";
import request from "supertest";

import { Actor, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("browsing without an account (real HTTP)", () => {
  let api: HttpHarness;
  let poster: Actor;
  let categoryId: string;

  const job = (extra: Record<string, unknown> = {}) =>
    api.openJob(poster, { categoryId, ...extra });
  const browse = async (query = "") =>
    (await api.get(`browse/jobs?categoryId=${categoryId}${query}`).expect(200))
      .body.data;

  beforeAll(async () => {
    api = await HttpHarness.start();
  });
  beforeEach(async () => {
    // A category of its own, so jobs of other tests never show up.
    const slug = `browse-${randomUUID()}`;
    categoryId = (
      await api.db.category.create({
        data: { slug, name_en: slug, name_bn: slug },
      })
    ).id;
    poster = await api.actor([RoleMode.CUSTOMER], {
      displayName: "Secret Poster Name",
    });
  });
  afterAll(async () => {
    await api?.close();
  });

  it("shows open jobs with exactly the public fields", async () => {
    const id = await job({
      title: "Paint a room 01712345678",
      description: "Private description of the work",
    });
    await api.db.job.update({
      where: { id },
      data: { area_label: "Private lane", lat: 24.123456, lng: 88.654321 },
    });
    const result = await browse();
    expect(result.openCount).toBe(1);
    expect(Object.keys(result.items[0]).sort()).toEqual([
      "budget_max_poisha",
      "budget_min_poisha",
      "category",
      "days_per_week",
      "due_at",
      "ends_at",
      "hours_per_day",
      "id",
      "job_type",
      "location",
      "payment_model",
      "skills",
      "starts_at",
      "status",
      "student_friendly",
      "title",
      "work_arrangement",
    ]);
    expect(result.items[0]).toMatchObject({
      id,
      title: "Paint a room •••",
      budget_max_poisha: "20000",
    });
    expect(JSON.stringify(result)).not.toMatch(
      new RegExp(`Private|Secret|24\\.12|${poster.id}`),
    );
  });

  it("leaves out closed, deleted and expired jobs and suspended posters", async () => {
    const past = new Date(Date.now() - 60_000);
    for (const data of [
      { status: JobStatus.CANCELLED_BY_CUSTOMER },
      { deleted_at: past },
      { expires_at: past },
      { starts_at: past },
    ])
      await api.db.job.update({ where: { id: await job() }, data });
    expect(await browse()).toEqual({
      openCount: 0,
      items: [],
      nextCursor: null,
    });

    await job();
    expect((await browse()).openCount).toBe(1);
    await api.db.user.update({
      where: { id: poster.id },
      data: { status: UserStatus.SUSPENDED },
    });
    expect((await browse()).openCount).toBe(0);
  });

  it("pages without repeating, and caps the page size", async () => {
    const ids = [await job(), await job(), await job()];
    const first = await browse("&limit=2");
    const second = await browse(`&limit=2&cursor=${first.nextCursor}`);
    const seen = [...first.items, ...second.items].map(
      (item: { id: string }) => item.id,
    );
    expect(seen.sort()).toEqual(ids.sort());
    expect(second.nextCursor).toBeNull();
    await api.get("browse/jobs?limit=31").expect(400);
  });

  it("lists published courses only", async () => {
    const hidden = await api.db.trainingCourse.create({
      data: {
        slug: `browse-${randomUUID()}`,
        title_en: "Draft",
        title_bn: "Draft",
        summary_en: "Draft",
        summary_bn: "Draft",
        minutes: 5,
        est_data_mb: 1,
      },
    });
    const list = async () =>
      (await api.get("browse/courses").expect(200)).body.data.items.map(
        (item: { id: string }) => item.id,
      );
    expect(await list()).not.toContain(hidden.id);
    await api.db.trainingCourse.update({
      where: { id: hidden.id },
      data: { is_published: true },
    });
    expect(await list()).toContain(hidden.id);
    await api.db.trainingCourse.delete({ where: { id: hidden.id } });
  });

  it("still needs an account for the full job", async () => {
    await api.get(`jobs/${await job()}`).expect(401);
    await api.get("jobs").expect(401);
  });

  it("answers a browser on our own pages only", async () => {
    const preflight = (origin: string) =>
      request(api.app.getHttpServer())
        .options("/api/v1/browse/jobs")
        .set("Origin", origin)
        .set("Access-Control-Request-Method", "GET")
        .set("Access-Control-Request-Headers", "authorization");
    const allowed = await preflight("http://localhost:8080");
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "http://localhost:8080",
    );
    const refused = await preflight("https://evil.example");
    expect(refused.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
