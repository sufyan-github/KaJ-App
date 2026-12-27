import { ConflictException } from "@nestjs/common";
import { AssignmentStatus, TrustLevel, UserStatus } from "@prisma/client";

import { PrismaService } from "../src/infra/prisma/prisma.service";
import { AvailabilityService } from "../src/modules/availability/availability.service";
import { JobsService } from "../src/modules/jobs/jobs.service";
import { Clock } from "../src/common/time/clock";

describe("JobsService slot confirmation", () => {
  const assignmentFindUnique = jest.fn();
  const assignmentCount = jest.fn();
  const assignmentUpdateMany = jest.fn();
  const assignmentFindUniqueOrThrow = jest.fn();
  const jobUpdate = jest.fn();
  const jobUpdateMany = jest.fn();
  const jobFindUniqueOrThrow = jest.fn();
  const historyCreate = jest.fn();
  const executeRaw = jest.fn();
  const contractCreate = jest.fn();
  const transactionClient = {
    $executeRaw: executeRaw,
    assignment: {
      count: assignmentCount,
      updateMany: assignmentUpdateMany,
      findUniqueOrThrow: assignmentFindUniqueOrThrow,
    },
    application: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    job: {
      update: jobUpdate,
      updateMany: jobUpdateMany,
      findUniqueOrThrow: jobFindUniqueOrThrow,
    },
    jobStatusHistory: { create: historyCreate },
    configSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    contract: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: contractCreate,
    },
  };
  const prisma = {
    assignment: { findUnique: assignmentFindUnique },
    $transaction: jest.fn((callback) => callback(transactionClient)),
    ...eligibleWorkerLookups(),
  } as unknown as PrismaService;
  const availability = {
    evaluate: jest.fn(),
    isTaken: jest.fn().mockResolvedValue(false),
  } as unknown as AvailabilityService;
  const service = new JobsService(prisma, availability);

  beforeEach(() => {
    jest.clearAllMocks();
    assignmentFindUnique.mockResolvedValue({
      id: "assignment-id",
      job_id: "job-id",
      worker_user_id: "worker-id",
      status: AssignmentStatus.PENDING_CONFIRMATION,
      agreed_price_poisha: 10000n,
      agreed_starts_at: new Date("2026-09-03T08:00:00Z"),
      agreed_ends_at: new Date("2026-09-03T10:00:00Z"),
      job: { opportunity_type: "WORK" },
    });
    (availability.isTaken as jest.Mock).mockResolvedValue(false);
    executeRaw.mockResolvedValue(1);
    assignmentCount.mockResolvedValue(0);
    assignmentUpdateMany.mockResolvedValue({ count: 1 });
    assignmentFindUniqueOrThrow.mockResolvedValue({
      id: "assignment-id",
      job_id: "job-id",
      worker_user_id: "worker-id",
      status: AssignmentStatus.CONFIRMED,
      agreed_price_poisha: 10000n,
      agreed_starts_at: new Date("2026-09-03T08:00:00Z"),
      agreed_ends_at: new Date("2026-09-03T10:00:00Z"),
    });
    jobUpdate.mockResolvedValue({});
    jobUpdateMany.mockResolvedValue({ count: 1 });
    jobFindUniqueOrThrow.mockResolvedValue({
      id: "job-id",
      status: "CONFIRMATION_PENDING",
      workers_filled: 0,
      workers_required: 1,
    });
    historyCreate.mockResolvedValue({});
    contractCreate.mockResolvedValue({ id: "contract-id", version: 1 });
  });

  it("confirms a free slot under the worker-scoped transaction lock", async () => {
    const result = await service.confirmAssignment(
      "worker-id",
      "assignment-id",
    );

    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(assignmentUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: AssignmentStatus.PENDING_CONFIRMATION,
        }),
      }),
    );
    expect(result.status).toBe(AssignmentStatus.CONFIRMED);
  });

  it("rejects confirmation when another confirmed assignment owns the slot", async () => {
    assignmentCount.mockResolvedValue(1);

    await expect(
      service.confirmAssignment("worker-id", "assignment-id"),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(assignmentUpdateMany).not.toHaveBeenCalled();
  });
});

describe("JobsService confirmation deadline", () => {
  it("expires and reopens an assignment outside the injected confirmation window", async () => {
    const assignmentUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const applicationUpdate = jest.fn().mockResolvedValue({});
    const jobUpdate = jest.fn().mockResolvedValue({
      id: "job-id",
      status: "APPLICATIONS_OPEN",
      workers_filled: 0,
      workers_required: 1,
    });
    const jobStatusUpdate = jest.fn().mockResolvedValue({ count: 1 });
    const transaction = {
      assignment: { updateMany: assignmentUpdateMany },
      application: { update: applicationUpdate },
      job: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: "job-id",
          poster_user_id: "poster-id",
          title: "Test job",
          status: "CONFIRMATION_PENDING",
          workers_filled: 0,
          workers_required: 1,
        }),
        update: jobUpdate,
        updateMany: jobStatusUpdate,
      },
      jobStatusHistory: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      assignment: {
        findUnique: jest.fn().mockResolvedValue({
          id: "assignment-id",
          job_id: "job-id",
          application_id: "application-id",
          worker_user_id: "worker-id",
          status: "PENDING_CONFIRMATION",
          confirmation_deadline_at: new Date("2026-09-02T09:00:00Z"),
          job: { opportunity_type: "WORK" },
        }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const availability = {
      evaluate: jest.fn(),
    } as unknown as AvailabilityService;
    const clock = {
      now: () => new Date("2026-09-02T10:00:00Z"),
    } satisfies Clock;
    const service = new JobsService(
      prisma,
      availability,
      undefined,
      undefined,
      clock,
    );

    await expect(
      service.confirmAssignment("worker-id", "assignment-id"),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(assignmentUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "DECLINED" }),
      }),
    );
    expect(jobStatusUpdate).toHaveBeenCalledWith({
      where: { id: "job-id", status: "CONFIRMATION_PENDING" },
      data: { status: "APPLICATIONS_OPEN" },
    });
    expect(availability.evaluate).not.toHaveBeenCalled();
  });
});

describe("JobsService filtered feed", () => {
  it("filters by subtype and keeps only jobs matching the worker's time", async () => {
    const availableJob = {
      id: "available-job",
      poster_user_id: "poster-1",
      starts_at: new Date("2026-09-07T03:00:00Z"),
      ends_at: new Date("2026-09-07T05:00:00Z"),
      skills: [],
    };
    const unavailableJob = {
      id: "unavailable-job",
      poster_user_id: "poster-2",
      starts_at: new Date("2026-09-07T12:00:00Z"),
      ends_at: new Date("2026-09-07T14:00:00Z"),
      skills: [],
    };
    const findMany = jest
      .fn()
      .mockResolvedValue([availableJob, unavailableJob]);
    const prisma = {
      job: { findMany },
      userBlock: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { blocker_user_id: "worker-id", blocked_user_id: "blocked-poster" },
          ]),
      },
    } as unknown as PrismaService;
    const availability = {
      evaluate: jest
        .fn()
        .mockResolvedValueOnce({ isAvailable: true, coverage: 1 })
        .mockResolvedValueOnce({ isAvailable: false, coverage: 0 }),
    } as unknown as AvailabilityService;
    const service = new JobsService(prisma, availability);

    const result = await service.feed("worker-id", {
      scope: "for-me",
      skillId: "01991fab-bd51-72a2-84bb-bd2ee9681301",
      availableOnly: "true",
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          skills: {
            some: { skill_id: "01991fab-bd51-72a2-84bb-bd2ee9681301" },
          },
          // Own jobs and blocked posters' jobs are excluded in the query.
          poster_user_id: { notIn: ["worker-id", "blocked-poster"] },
        }),
      }),
    );
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: "available-job",
      timeCompatibility: "AVAILABLE",
      availabilityCoverage: 1,
    });
  });
});

describe("JobsService application identity gate", () => {
  const job = {
    id: "job-id",
    poster_user_id: "poster-id",
    title: "Test job",
    opportunity_type: "WORK",
  };
  const input = {
    proposedPricePoisha: "10000",
    proposedStartsAt: "2026-09-07T03:00:00.000Z",
    proposedEndsAt: "2026-09-07T05:00:00.000Z",
  };

  it("lets a worker apply while the NID and selfie are being checked", async () => {
    const availability = {
      isTaken: jest.fn().mockResolvedValue(true),
    } as unknown as AvailabilityService;
    const prisma = {
      ...eligibleWorkerLookups(TrustLevel.PHONE),
      job: { findFirst: jest.fn().mockResolvedValue(job) },
    } as unknown as PrismaService;
    const service = new JobsService(
      prisma,
      availability,
      undefined,
      undefined,
      fixedClock,
    );

    // Past the identity rule: only the slot is asked about.
    await expect(
      service.apply("worker-id", job.id, input),
    ).rejects.not.toMatchObject({
      descriptor: expect.objectContaining({ code: "IDENTITY_REQUIRED" }),
    });
    expect(availability.isTaken).toHaveBeenCalled();
  });

  it("allows an identity-approved worker through to slot validation", async () => {
    const availability = {
      isTaken: jest.fn().mockResolvedValue(true),
    } as unknown as AvailabilityService;
    const prisma = {
      ...eligibleWorkerLookups(TrustLevel.IDENTITY),
      job: { findFirst: jest.fn().mockResolvedValue(job) },
    } as unknown as PrismaService;
    const service = new JobsService(
      prisma,
      availability,
      undefined,
      undefined,
      fixedClock,
    );

    await expect(
      service.apply("worker-id", job.id, input),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(availability.isTaken).toHaveBeenCalledTimes(1);
  });
});

/** Before the identity-gate fixtures' slots (7 Sep 2026). */
const fixedClock = { now: () => new Date("2026-09-01T00:00:00.000Z") };

/** Lookups made by the shared worker-eligibility check. */
function eligibleWorkerLookups(trustLevel: TrustLevel = TrustLevel.IDENTITY) {
  return {
    user: {
      findFirst: jest.fn().mockResolvedValue({
        status: UserStatus.ACTIVE,
        reverification_required: false,
        role_modes: ["WORKER"],
        profile: { trust_level: trustLevel, birth_year: null },
      }),
    },
    category: { findUnique: jest.fn().mockResolvedValue(null) },
    userBlock: { findFirst: jest.fn().mockResolvedValue(null) },
    job: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        poster_user_id: "poster-id",
        category_id: "category-id",
      }),
    },
  };
}
