import "reflect-metadata";
import { AdminRole, RoleMode } from "@prisma/client";

import { OFFICIAL_ACCOUNT_EMAIL } from "../src/modules/official-content/official-account";
import { adminSession } from "./support/admin-session";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const REASON = "Added for the official content test.";

/** Content staff add in the KAAJ team's name, over real HTTP. */
databaseDescribe("official content (real HTTP)", () => {
  let api: HttpHarness;
  let admin: Actor;
  let support: Actor;
  let worker: Actor;
  let categoryId: string;
  let locationId: string;
  const slot = futureSlot(6);
  const times = {
    startsAt: slot.startsAt.toISOString(),
    endsAt: slot.endsAt.toISOString(),
  };

  beforeAll(async () => {
    api = await HttpHarness.start();
    admin = await adminSession(api, AdminRole.ADMIN);
    support = await adminSession(api, AdminRole.SUPPORT);
    worker = await api.actor([RoleMode.WORKER]);
    categoryId = (
      await api.db.category.findFirstOrThrow({
        where: { is_active: true, parent_id: null },
      })
    ).id;
    locationId = (
      await api.db.location.findFirstOrThrow({ where: { is_active: true } })
    ).id;
  });
  afterAll(() => api.close());

  const job = (extra: object = {}) => ({
    title: "Festival stall helper",
    description: "Help set up and look after a stall for one hour.",
    categoryId,
    locationId,
    skillIds: [],
    jobType: "ONE_TIME",
    paymentModel: "FIXED",
    budgetMinPoisha: "50000",
    budgetMaxPoisha: "50000",
    ...times,
    reason: REASON,
    ...extra,
  });
  const apply = (jobId: string) =>
    api.post(`jobs/${jobId}/applications`, worker, {
      proposedStartsAt: times.startsAt,
      proposedEndsAt: times.endsAt,
      proposedPricePoisha: "50000",
    });

  it("publishes a job in the team's name, approves and audits", async () => {
    const created = await api.post("admin/jobs", admin, job());
    expect(created.body).toMatchObject({
      data: { status: "APPLICATIONS_OPEN" },
    });
    const id = created.body.data.id as string;
    const row = await api.db.job.findUniqueOrThrow({
      where: { id },
      include: { poster: true },
    });
    expect(row.poster).toMatchObject({
      email: OFFICIAL_ACCOUNT_EMAIL,
      is_admin: false,
      password_hash: null,
      phone_e164: null,
    });
    expect((await api.get(`jobs/${id}`, worker)).status).toBe(200);

    const applied = await apply(id);
    expect(applied.status).toBe(201);
    const applicationId = applied.body.data.id as string;
    const listed = await api.get(
      "admin/applications?search=Festival%20stall",
      admin,
    );
    expect(
      listed.body.data.items.find(
        (item: { id: string }) => item.id === applicationId,
      ),
    ).toMatchObject({ isOfficial: true, status: "PENDING" });
    const approved = await api.post(
      `admin/applications/${applicationId}/approve`,
      admin,
      { reason: REASON },
    );
    expect(approved.body.data).toMatchObject({ status: "ACCEPTED" });
    expect(
      await api.db.assignment.count({
        where: { application_id: applicationId },
      }),
    ).toBe(1);
    expect(
      await api.db.auditLog.count({
        where: {
          actor_user_id: admin.id,
          action: { in: ["ADMIN_CONTENT_ADDED", "ADMIN_APPLICATION_APPROVED"] },
        },
      }),
    ).toBe(2);
  });

  it("declines, but never decides for another person's job", async () => {
    // The worker was hired for this time above: give them their time back.
    await api.db.assignment.updateMany({
      where: { worker_user_id: worker.id },
      data: { status: "CANCELLED" },
    });
    const created = await api.post("admin/jobs", admin, job());
    const mine = await apply(created.body.data.id);
    const declined = await api.post(
      `admin/applications/${mine.body.data.id}/decline`,
      admin,
      { reason: REASON },
    );
    expect(declined.body.data).toMatchObject({ status: "REJECTED" });

    const customer = await api.actor([RoleMode.CUSTOMER]);
    const theirs = await api.openJob(customer, {}, 8);
    const later = futureSlot(8);
    const applied = await api.post(`jobs/${theirs}/applications`, worker, {
      proposedStartsAt: later.startsAt.toISOString(),
      proposedEndsAt: later.endsAt.toISOString(),
      proposedPricePoisha: "15000",
    });
    expect(applied.status).toBe(201);
    const refused = await api.post(
      `admin/applications/${applied.body.data.id}/approve`,
      admin,
      { reason: REASON },
    );
    expect(refused.status).toBe(404);
  });

  it("adds learning, a business, a group and an event", async () => {
    const learning = await api.post("admin/learning-opportunities", admin, {
      opportunityType: "TRAINING",
      title: "Free sewing basics",
      description: "Three evenings of basic sewing for beginners.",
      categoryId,
      locationId,
      skillIds: [],
      participantTerms: "FREE",
      seats: 10,
      ...times,
      reason: REASON,
    });
    expect(learning.status).toBe(201);
    const sector = await api.db.businessCategory.findFirstOrThrow({
      where: { is_active: true },
    });
    const business = await api.post("admin/businesses", admin, {
      name: "KAAJ help desk",
      description: "A desk where people get help using KAAJ in Rajshahi.",
      categoryId: sector.id,
      locationId,
      isPublic: true,
      reason: REASON,
    });
    expect(business.body.data.id).toBeDefined();
    const group = await api.post("admin/community/groups", admin, {
      name: "Rajshahi helpers",
      reason: REASON,
    });
    expect(group.status).toBe(201);
    const session = await api.post("admin/sessions", admin, {
      groupId: group.body.data.id,
      kind: "EVENT",
      title: "KAAJ open day",
      mode: "IN_PERSON",
      locationId,
      startsAt: times.startsAt,
      durationMinutes: 120,
      capacity: 50,
      reason: REASON,
    });
    expect(session.status).toBe(201);
    expect(
      await api.db.session.findUnique({
        where: { id: session.body.data.id },
        select: { status: true },
      }),
    ).toEqual({ status: "SCHEDULED" });
  });

  it("keeps the app's rules, and leaves nothing behind on a refusal", async () => {
    const before = await api.db.job.count({ where: { deleted_at: null } });
    const short = await api.post("admin/jobs", admin, job({ title: "Abc" }));
    expect(short.status).toBe(400);
    expect(await api.db.job.count({ where: { deleted_at: null } })).toBe(
      before,
    );
    expect(
      (
        await api.post("admin/community/groups", admin, {
          name: "Women only",
          womenOnly: true,
          reason: REASON,
        })
      ).status,
    ).toBe(409);
    expect((await api.post("admin/jobs", support, job())).status).toBe(403);
  });
});
