import "reflect-metadata";

import {
  AdminRole,
  JobStatus,
  PaymentModel,
  PrismaClient,
  RoleMode,
} from "@prisma/client";
import {
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";

import { Clock } from "../src/common/time/clock";
import { PrismaService } from "../src/infra/prisma/prisma.service";
import { AttendanceService } from "../src/modules/attendance/attendance.service";
import { AvailabilityService } from "../src/modules/availability/availability.service";
import { JobsService } from "../src/modules/jobs/jobs.service";
import { NotificationsService } from "../src/modules/notifications/notifications.service";

const databaseDescribe =
  process.env.ATTENDANCE_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("attendance lifecycle with PostgreSQL", () => {
  const prisma = new PrismaClient();
  const prismaService = prisma as unknown as PrismaService;
  const createdUserIds: string[] = [];
  const createdJobIds: string[] = [];
  let now = new Date("2026-09-04T15:00:00.000Z");
  const clock: Clock = { now: () => now };
  const attendance = new AttendanceService(
    prismaService,
    new NotificationsService(prismaService),
    clock,
  );
  const jobs = new JobsService(prismaService, {} as AvailabilityService);
  let categoryId: string;
  let locationId: string;
  // An area with a validated centre and radius, created for this suite.
  let pinnedAreaId: string;
  let originalFlag: {
    is_enabled: boolean;
    rollout_percent: number;
  } | null;

  beforeAll(async () => {
    const [category, location, flag] = await Promise.all([
      prisma.category.findUniqueOrThrow({ where: { slug: "home-services" } }),
      prisma.location.findFirstOrThrow({
        where: { type: "AREA", is_active: true },
      }),
      prisma.featureFlag.findUnique({
        where: { key: "checkin_enabled" },
        select: { is_enabled: true, rollout_percent: true },
      }),
    ]);
    categoryId = category.id;
    // An area without a centre (seeded areas have one since R2 W1), for
    // the "nothing to measure against" cases.
    locationId = (
      await prisma.location.create({
        data: {
          parent_id: location.parent_id,
          type: "AREA",
          name_en: `Attendance area without centre ${Date.now()}`,
          name_bn: "কেন্দ্রহীন পরীক্ষা এলাকা",
        },
      })
    ).id;
    originalFlag = flag;
    const pinnedArea = await prisma.location.create({
      data: {
        parent_id: location.parent_id,
        type: "AREA",
        name_en: `Attendance test area ${Date.now()}`,
        name_bn: "উপস্থিতি পরীক্ষা এলাকা",
        lat: JOB.lat,
        lng: JOB.lng,
        radius_km: 1,
      },
    });
    pinnedAreaId = pinnedArea.id;
    await prisma.featureFlag.upsert({
      where: { key: "checkin_enabled" },
      update: { is_enabled: true, rollout_percent: 100 },
      create: {
        key: "checkin_enabled",
        is_enabled: true,
        rollout_percent: 100,
      },
    });
  });

  afterAll(async () => {
    await prisma.workSession.deleteMany({
      where: { assignment: { job_id: { in: createdJobIds } } },
    });
    await prisma.idempotencyRecord.deleteMany({
      where: { actor_user_id: { in: createdUserIds } },
    });
    await prisma.notification.deleteMany({
      where: { user_id: { in: createdUserIds } },
    });
    await prisma.auditLog.deleteMany({
      where: { actor_user_id: { in: createdUserIds } },
    });
    await prisma.contract.deleteMany({
      where: { assignment: { job_id: { in: createdJobIds } } },
    });
    await prisma.assignment.deleteMany({
      where: { job_id: { in: createdJobIds } },
    });
    await prisma.application.deleteMany({
      where: { job_id: { in: createdJobIds } },
    });
    await prisma.jobStatusHistory.deleteMany({
      where: { job_id: { in: createdJobIds } },
    });
    await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.location.delete({ where: { id: pinnedAreaId } });
    await prisma.location.delete({ where: { id: locationId } });
    await prisma.featureFlag.update({
      where: { key: "checkin_enabled" },
      data: originalFlag ?? { is_enabled: false, rollout_percent: 0 },
    });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    now = new Date("2026-09-04T15:00:00.000Z");
  });

  it("accepts 299 m, rejects 301 m, and returns the first idempotent result", async () => {
    const inside = await fixture("boundary-in");
    const response = await attendance.checkIn(
      inside.workerId,
      inside.assignmentId,
      checkinInput(pointNorth(299)),
      "boundary-in-key",
    );
    const duplicate = await attendance.checkIn(
      inside.workerId,
      inside.assignmentId,
      checkinInput(pointNorth(299)),
      "boundary-in-key",
    );
    expect(response.checkinDistanceM).toBe(299);
    expect(duplicate).toEqual(response);
    expect(
      await prisma.workSession.count({
        where: { assignment_id: inside.assignmentId },
      }),
    ).toBe(1);

    const outside = await fixture("boundary-out");
    await expect(
      attendance.checkIn(
        outside.workerId,
        outside.assignmentId,
        checkinInput(pointNorth(301)),
        "boundary-out-key",
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it("rejects poor accuracy, excessive clock skew, and stale offline sync", async () => {
    const poor = await fixture("poor-accuracy");
    await expect(
      attendance.checkIn(
        poor.workerId,
        poor.assignmentId,
        { ...checkinInput(pointNorth(10)), accuracyM: 101 },
        "poor-key",
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    const future = await fixture("clock-future");
    await expect(
      attendance.checkIn(
        future.workerId,
        future.assignmentId,
        {
          ...checkinInput(pointNorth(10)),
          capturedAt: new Date(now.getTime() + 121_000).toISOString(),
        },
        "future-key",
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    const stale = await fixture("offline-stale");
    await expect(
      attendance.checkIn(
        stale.workerId,
        stale.assignmentId,
        {
          ...checkinInput(pointNorth(10)),
          capturedAt: new Date(now.getTime() - 16 * 60_000).toISOString(),
        },
        "stale-key",
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it("syncs a recent offline check-in with captured and received times", async () => {
    const item = await fixture(
      "offline-valid",
      new Date(now.getTime() - 10 * 60_000),
    );
    const capturedAt = new Date(now.getTime() - 10 * 60_000).toISOString();
    const response = await attendance.checkIn(
      item.workerId,
      item.assignmentId,
      { ...checkinInput(pointNorth(20)), capturedAt },
      "offline-valid-key",
    );
    expect(response.checkinCapturedAt).toBe(capturedAt);
    expect(response.checkinReceivedAt).toBe(now.toISOString());
  });

  it("checks out atomically, computes duration server-side, and opens review", async () => {
    const item = await fixture("checkout");
    await attendance.checkIn(
      item.workerId,
      item.assignmentId,
      checkinInput(pointNorth(25)),
      "checkout-in-key",
    );
    now = new Date(now.getTime() + 65 * 60_000);
    const response = await attendance.checkOut(
      item.workerId,
      item.assignmentId,
      {
        ...checkinInput(pointNorth(30)),
        notes: "Work completed safely.",
      },
      "checkout-out-key",
    );
    expect(response.minutesWorked).toBe(65);
    const [job, assignment] = await Promise.all([
      prisma.job.findUniqueOrThrow({ where: { id: item.jobId } }),
      prisma.assignment.findUniqueOrThrow({
        where: { id: item.assignmentId },
      }),
    ]);
    expect(job.status).toBe(JobStatus.CUSTOMER_REVIEW);
    expect(assignment.submitted_at).toEqual(now);
    expect(assignment.completion_due_at).toEqual(
      new Date(now.getTime() + 48 * 3_600_000),
    );
  });

  it("falls back to the area centre and radius when the job has no pin", async () => {
    const inside = await fixture("area-in", now, {
      pinned: false,
      locationId: pinnedAreaId,
    });
    const response = await attendance.checkIn(
      inside.workerId,
      inside.assignmentId,
      checkinInput(pointNorth(900)),
      "area-in-key",
    );
    expect(response.checkinDistanceM).toBe(900);

    const outside = await fixture("area-out", now, {
      pinned: false,
      locationId: pinnedAreaId,
    });
    await expect(
      attendance.checkIn(
        outside.workerId,
        outside.assignmentId,
        checkinInput(pointNorth(1_100)),
        "area-out-key",
      ),
    ).rejects.toThrow("Move within 1000 m");
  });

  it("asks for an override when neither the job nor its area has coordinates", async () => {
    const area = await prisma.location.findUniqueOrThrow({
      where: { id: locationId },
    });
    expect(area.lat).toBeNull();
    const item = await fixture("no-coordinates", now, { pinned: false });
    await expect(
      attendance.checkIn(
        item.workerId,
        item.assignmentId,
        checkinInput(pointNorth(10)),
        "no-coordinates-key",
      ),
    ).rejects.toThrow("no check-in coordinates");
  });

  it("accepts mockLocation on check-out and records it for review", async () => {
    const item = await fixture("checkout-mock");
    await attendance.checkIn(
      item.workerId,
      item.assignmentId,
      checkinInput(pointNorth(10)),
      "checkout-mock-in",
    );
    now = new Date(now.getTime() + 30 * 60_000);
    await attendance.checkOut(
      item.workerId,
      item.assignmentId,
      { ...checkinInput(pointNorth(12)), mockLocation: true },
      "checkout-mock-out",
    );
    const audit = await prisma.auditLog.findFirst({
      where: {
        actor_user_id: item.workerId,
        action: "ATTENDANCE_MOCK_LOCATION_REPORTED",
      },
    });
    expect(audit?.after_json).toMatchObject({ event: "CHECKOUT" });
  });

  it("records a reason and audit trail for a poster override", async () => {
    const item = await fixture("override");
    const response = await attendance.overrideByPoster(
      item.posterId,
      item.assignmentId,
      { reason: "GPS is unavailable inside the building." },
      "override-key",
    );
    expect(response.verifiedBy).toBe("CUSTOMER");
    expect(response.overrideReason).toContain("GPS is unavailable");
    expect(
      await prisma.auditLog.count({
        where: {
          actor_user_id: item.posterId,
          action: "ATTENDANCE_CHECKIN_OVERRIDDEN",
        },
      }),
    ).toBe(1);
  });

  it("allows an authenticated administrator to record an audited override", async () => {
    const item = await fixture("admin-override");
    const admin = await prisma.user.create({
      data: {
        email: `attendance-admin-${createdUserIds.length}@test.local`,
        is_admin: true,
      },
    });
    createdUserIds.push(admin.id);
    const response = await attendance.overrideByAdmin(
      {
        email: admin.email!,
        role: AdminRole.MODERATOR,
        sessionId: "attendance-admin-session",
        userId: admin.id,
      },
      item.assignmentId,
      { reason: "Customer confirmed arrival after GPS failure." },
      "admin-override-key",
      { ip: "127.0.0.1", ua: "attendance-e2e" },
    );
    expect(response.verifiedBy).toBe("ADMIN");
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        actor_user_id: admin.id,
        action: "ATTENDANCE_CHECKIN_OVERRIDDEN",
      },
    });
    expect(audit.ip).toBe("127.0.0.1");
    expect(audit.ua).toBe("attendance-e2e");
  });

  it("fails closed while the feature flag is off", async () => {
    const item = await fixture("flag-off");
    await prisma.featureFlag.update({
      where: { key: "checkin_enabled" },
      data: { is_enabled: false },
    });
    await expect(
      attendance.checkIn(
        item.workerId,
        item.assignmentId,
        checkinInput(pointNorth(10)),
        "flag-off-key",
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await prisma.featureFlag.update({
      where: { key: "checkin_enabled" },
      data: { is_enabled: true, rollout_percent: 100 },
    });
  });

  it("lets the worker finish without a check-out while attendance is enabled", async () => {
    const item = await fixture("legacy-submit");
    await jobs.submitWork(item.workerId, item.assignmentId);
    const row = await prisma.assignment.findUniqueOrThrow({
      where: { id: item.assignmentId },
      include: { job: { select: { status: true } } },
    });
    expect(row.submitted_at).not.toBeNull();
    expect(row.job.status).toBe("CUSTOMER_REVIEW");
  });

  describe("a job with no coordinates can always finish (N1)", () => {
    async function overriddenIn(label: string) {
      const item = await fixture(label, now, { pinned: false });
      await attendance.overrideByPoster(
        item.posterId,
        item.assignmentId,
        { reason: "The job was posted without a site pin." },
        `${label}-in`,
      );
      now = new Date(now.getTime() + 90 * 60_000);
      return item;
    }

    it("lets the worker check out, unverified, instead of a dead end", async () => {
      const item = await overriddenIn("pinless-checkout");
      const response = await attendance.checkOut(
        item.workerId,
        item.assignmentId,
        // Poor accuracy is fine too: there is nothing to measure against.
        { ...checkinInput(pointNorth(5_000)), accuracyM: 900 },
        "pinless-checkout-out",
      );
      expect(response).toMatchObject({
        checkoutDistanceM: null,
        checkoutLocationUnverified: true,
        minutesWorked: 90,
      });
      const job = await prisma.job.findUniqueOrThrow({
        where: { id: item.jobId },
      });
      expect(job.status).toBe(JobStatus.CUSTOMER_REVIEW);
      const assignment = await prisma.assignment.findUniqueOrThrow({
        where: { id: item.assignmentId },
      });
      expect(assignment.submitted_at).not.toBeNull();
      expect(assignment.completion_due_at).not.toBeNull();
    });

    it("still measures distance when the job has a pin", async () => {
      const item = await fixture("pinned-checkout");
      await attendance.checkIn(
        item.workerId,
        item.assignmentId,
        checkinInput(pointNorth(10)),
        "pinned-checkout-in",
      );
      now = new Date(now.getTime() + 30 * 60_000);
      await expect(
        attendance.checkOut(
          item.workerId,
          item.assignmentId,
          checkinInput(pointNorth(5_000)),
          "pinned-checkout-far",
        ),
      ).rejects.toThrow("request an override");
      const ok = await attendance.checkOut(
        item.workerId,
        item.assignmentId,
        checkinInput(pointNorth(20)),
        "pinned-checkout-near",
      );
      expect(ok).toMatchObject({
        checkoutDistanceM: 20,
        checkoutLocationUnverified: false,
      });
    });

    it("lets the poster record the check-out with a reason, audited", async () => {
      const item = await overriddenIn("poster-checkout");
      const response = await attendance.checkoutOverrideByPoster(
        item.posterId,
        item.assignmentId,
        { reason: "The worker's phone has no GPS; work finished at 5 pm." },
        "poster-checkout-out",
      );
      expect(response).toMatchObject({
        checkoutOverrideReason:
          "The worker's phone has no GPS; work finished at 5 pm.",
        checkoutOverriddenByActorType: "POSTER",
        minutesWorked: 90,
      });
      // Idempotent retry returns the same result.
      await expect(
        attendance.checkoutOverrideByPoster(
          item.posterId,
          item.assignmentId,
          { reason: "The worker's phone has no GPS; work finished at 5 pm." },
          "poster-checkout-out",
        ),
      ).resolves.toEqual(response);
      expect(
        (await prisma.job.findUniqueOrThrow({ where: { id: item.jobId } }))
          .status,
      ).toBe(JobStatus.CUSTOMER_REVIEW);
      const history = await prisma.jobStatusHistory.findFirstOrThrow({
        where: { job_id: item.jobId, to_status: JobStatus.SUBMITTED },
      });
      expect(history).toMatchObject({
        actor_type: "POSTER",
        actor_user_id: item.posterId,
      });
      expect(
        await prisma.auditLog.count({
          where: {
            actor_user_id: item.posterId,
            action: "ATTENDANCE_CHECKOUT_OVERRIDDEN",
          },
        }),
      ).toBe(1);
      // The worker can no longer check out over it.
      await expect(
        attendance.checkOut(
          item.workerId,
          item.assignmentId,
          checkinInput(pointNorth(10)),
          "poster-checkout-worker",
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it("refuses a stranger and a job that was never checked in", async () => {
      const item = await overriddenIn("checkout-stranger");
      const other = await fixture("checkout-other", now, { pinned: false });
      await expect(
        attendance.checkoutOverrideByPoster(
          other.posterId,
          item.assignmentId,
          { reason: "Someone else's job, not mine to close." },
          "checkout-stranger-key",
        ),
      ).rejects.toThrow();
      await expect(
        attendance.checkoutOverrideByPoster(
          other.posterId,
          other.assignmentId,
          { reason: "Trying to close before any check-in." },
          "checkout-not-started",
        ),
      ).rejects.toThrow("Check-in is required before check-out.");
    });

    it("lets an admin record the check-out", async () => {
      const item = await overriddenIn("admin-checkout");
      const admin = await prisma.user.create({
        data: {
          email: `checkout-admin-${Date.now()}@kaj.test`,
          is_admin: true,
          role_modes: [RoleMode.CUSTOMER],
        },
      });
      createdUserIds.push(admin.id);
      const response = await attendance.checkoutOverrideByAdmin(
        {
          email: admin.email!,
          role: AdminRole.SUPPORT,
          sessionId: "checkout-admin-session",
          userId: admin.id,
        },
        item.assignmentId,
        { reason: "Support confirmed the work ended with both parties." },
        "admin-checkout-key",
        { ip: "127.0.0.1", ua: "attendance-test" },
      );
      expect(response.checkoutOverriddenByActorType).toBe("ADMIN");
      expect(
        (await prisma.job.findUniqueOrThrow({ where: { id: item.jobId } }))
          .status,
      ).toBe(JobStatus.CUSTOMER_REVIEW);
    });
  });

  async function fixture(
    label: string,
    startsAt = now,
    place: { pinned: boolean; locationId?: string } = { pinned: true },
  ) {
    const suffix = `${Date.now()}${createdJobIds.length}`.slice(-10);
    const [poster, worker] = await Promise.all([
      prisma.user.create({
        data: {
          phone_e164: `+88017${suffix}`,
          active_role: RoleMode.CUSTOMER,
          role_modes: [RoleMode.CUSTOMER],
          profile: { create: { display_name: `${label} poster` } },
        },
      }),
      prisma.user.create({
        data: {
          phone_e164: `+88018${suffix}`,
          active_role: RoleMode.WORKER,
          role_modes: [RoleMode.WORKER],
          profile: { create: { display_name: `${label} worker` } },
          worker_profile: { create: {} },
        },
      }),
    ]);
    createdUserIds.push(poster.id, worker.id);
    const job = await prisma.job.create({
      data: {
        poster_user_id: poster.id,
        title: `Attendance ${label}`,
        description: "A scheduled attendance lifecycle integration fixture.",
        category_id: categoryId,
        job_type: "ONE_TIME",
        payment_model: PaymentModel.FIXED,
        budget_min_poisha: 50_000,
        budget_max_poisha: 50_000,
        location_id: place.locationId ?? locationId,
        ...(place.pinned ? { lat: JOB.lat, lng: JOB.lng } : {}),
        starts_at: startsAt,
        ends_at: new Date(startsAt.getTime() + 2 * 3_600_000),
        status: JobStatus.UPCOMING,
        workers_filled: 1,
      },
    });
    createdJobIds.push(job.id);
    const application = await prisma.application.create({
      data: {
        job_id: job.id,
        worker_user_id: worker.id,
        status: "ACCEPTED",
      },
    });
    const assignment = await prisma.assignment.create({
      data: {
        job_id: job.id,
        worker_user_id: worker.id,
        application_id: application.id,
        agreed_price_poisha: 50_000,
        agreed_starts_at: startsAt,
        agreed_ends_at: new Date(startsAt.getTime() + 2 * 3_600_000),
        status: "CONFIRMED",
        confirmed_at: new Date(startsAt.getTime() - 60_000),
      },
    });
    return {
      assignmentId: assignment.id,
      jobId: job.id,
      posterId: poster.id,
      workerId: worker.id,
    };
  }
});

const JOB = { lat: 24.3745, lng: 88.6042 };

function pointNorth(metres: number) {
  return {
    lat: JOB.lat + (metres / 6_371_000) * (180 / Math.PI),
    lng: JOB.lng,
  };
}

function checkinInput(point: { lat: number; lng: number }) {
  return {
    ...point,
    accuracyM: 10,
    consentGranted: true,
    consentVersion: "location-checkin-v1",
  };
}
