import "reflect-metadata";
import { randomUUID } from "node:crypto";

import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { CLOCK } from "../src/common/time/clock";
import { BdappsGatewayClient } from "../src/infra/bdapps/bdapps-gateway.client";
import { PrismaService } from "../src/infra/prisma/prisma.service";
import { AUTH_RATE_LIMITER } from "../src/modules/auth/auth-rate-limiter";
import {
  api,
  cleanupPhones,
  configureBdappsEnvironment,
  createCarrierPlan,
  deleteCarrierPlan,
  enableSubscriptionGate,
} from "./fixtures/bdapps-e2e.fixture";

// Synthetic numbers only; BDApps is replaced by an in-memory fake.
const PHONES = Array.from(
  { length: 12 },
  (_, index) => `+88018100094${String(index).padStart(2, "0")}`,
);
const DAY = 86_400_000;
const HOUR = 3_600_000;
const databaseDescribe =
  process.env.BDAPPS_DATABASE_E2E === "1" ? describe : describe.skip;

class FakeGateway {
  failFor = new Set<string>();
  onUnsubscribe?: () => Promise<void>;
  readonly references = new Map<string, string>();
  readonly subscribers = new Map<string, string>();
  readonly stopped: string[] = [];

  async post(endpoint: string, payload: Record<string, string>) {
    const number = payload.subscriberId?.slice(4) ?? "";
    switch (endpoint) {
      case "otp_request.php": {
        const referenceNo = randomUUID().replaceAll("-", "");
        this.references.set(referenceNo, number);
        return { referenceNo, statusCode: "S1000" };
      }
      case "otp_verify.php": {
        const owner = this.references.get(payload.referenceNo!)!;
        this.subscribers.set(owner, "REGISTERED");
        return {
          statusCode: "S1000",
          subscriberId: `tel:${owner}`,
          subscriptionStatus: "REGISTERED",
        };
      }
      case "status.php":
        return {
          statusCode: "S1000",
          subscriptionStatus: this.subscribers.get(number) ?? "UNREGISTERED",
        };
      case "unsubscribe.php":
        this.stopped.push(number);
        await this.onUnsubscribe?.();
        if (this.failFor.has(number)) return { statusCode: "E1601" };
        this.subscribers.set(number, "UNREGISTERED");
        return { statusCode: "S1000", subscriptionStatus: "UNREGISTERED" };
      default:
        throw new Error(`unexpected endpoint ${endpoint}`);
    }
  }
}

databaseDescribe("a daily charge nobody uses", () => {
  const savedEnvironment = { ...process.env };
  const gateway = new FakeGateway();
  let offset = 0;
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof api>;
  let restoreGate: () => Promise<void>;
  let stopDue: (limit?: number) => Promise<{ stopped: number; failed: number }>;
  let nextPhone = 0;

  beforeAll(async () => {
    process.env.RUN_SCHEDULERS = "false";
    configureBdappsEnvironment("https://gateway.invalid/api");
    const { AppModule } = await import("../src/app.module");
    const { configureApp } = await import("../src/app.bootstrap");
    const { IdleChargeService } =
      await import("../src/modules/subscriptions/idle-charge.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BdappsGatewayClient)
      .useValue(gateway)
      .overrideProvider(CLOCK)
      .useValue({ now: () => new Date(Date.now() + offset) })
      .overrideProvider(AUTH_RATE_LIMITER)
      .useValue({
        consume: async () => ({ allowed: true, retryAfterSeconds: 0 }),
      })
      .compile();
    app = moduleRef.createNestApplication({ logger: false, rawBody: true });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const idle = app.get(IdleChargeService);
    stopDue = (limit) => idle.stopDue(limit);
    http = api(app);
    await cleanupPhones(prisma, PHONES);
    await deleteCarrierPlan(prisma);
    await createCarrierPlan(prisma);
    restoreGate = await enableSubscriptionGate(prisma);
  }, 60_000);

  beforeEach(() => {
    offset = 0;
    gateway.stopped.length = 0;
    gateway.failFor.clear();
    gateway.onUnsubscribe = undefined;
  });

  afterEach(async () => {
    // Each account only matters to its own test.
    await prisma.userOperatorIdentity.updateMany({
      where: { user: { phone_e164: { in: PHONES } } },
      data: { provider_status: "UNREGISTERED" },
    });
  });

  afterAll(async () => {
    await cleanupPhones(prisma, PHONES);
    await deleteCarrierPlan(prisma);
    await restoreGate();
    await app.close();
    process.env = savedEnvironment;
  });

  /** Signs up through the carrier; the last use was `daysAgo` days ago. */
  async function subscriber(daysAgo: number) {
    const phone = PHONES[nextPhone++]!;
    const otp = await http.requestOtp(phone).expect(201);
    const verified = await http
      .verifyOtp(otp.body.data.challengeId, "123456", randomUUID())
      .expect(201);
    const user = await prisma.user.findUniqueOrThrow({
      where: { phone_e164: phone },
    });
    const then = new Date(Date.now() - daysAgo * DAY);
    const longAgo = new Date(Date.now() - 200 * DAY);
    await prisma.user.update({
      where: { id: user.id },
      data: { created_at: longAgo, last_active_at: null },
    });
    await prisma.userOperatorIdentity.update({
      where: { user_id: user.id },
      data: { verified_at: longAgo },
    });
    await prisma.subscriptionActivity.upsert({
      where: { user_id: user.id },
      create: { user_id: user.id, last_open_at: then },
      update: { last_open_at: then },
    });
    return {
      id: user.id,
      number: phone.slice(1),
      token: verified.body.data.accessToken as string,
    };
  }

  const activity = (id: string) =>
    prisma.subscriptionActivity.findUniqueOrThrow({ where: { user_id: id } });
  const audits = (id: string) =>
    prisma.auditLog.findMany({
      where: {
        action: "subscription.auto-stopped",
        after_json: { path: ["userId"], equals: id },
      },
    });

  it("stops the charge at the carrier after 30 days, writes one audit row and says so in the app", async () => {
    const user = await subscriber(31);
    // An idle account has long lost its local access; the carrier still bills.
    await prisma.subscription.updateMany({
      where: { user_id: user.id },
      data: { status: "EXPIRED" },
    });

    expect(await stopDue()).toEqual({ stopped: 1, failed: 0 });
    expect(gateway.stopped).toEqual([user.number]);
    expect(gateway.subscribers.get(user.number)).toBe("UNREGISTERED");
    const rows = await audits(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actor_user_id: null,
      after_json: { attempts: 1, awayDays: 31, reason: "not-opened" },
    });
    expect(JSON.stringify(rows[0])).not.toContain(user.number);

    // Nothing left to do on the next run.
    expect(await stopDue()).toEqual({ stopped: 0, failed: 0 });
    expect(gateway.stopped).toHaveLength(1);

    const me = await http.me(user.token).expect(200);
    expect(me.body.data).toMatchObject({
      autoStopped: { daysAway: 31 },
      awayNotice: null,
      carrierStatus: "UNREGISTERED",
    });
    const seen = await request(app.getHttpServer())
      .post("/api/v1/subscriptions/charge-notice/seen")
      .auth(user.token, { type: "bearer" })
      .expect(201);
    expect(seen.body.data.autoStopped).toBeNull();
    // The record of it stays.
    expect(await audits(user.id)).toHaveLength(1);
  });

  it("ends a still active subscription with the charge", async () => {
    const user = await subscriber(40);
    await stopDue();
    expect(
      await prisma.subscription.count({
        where: { user_id: user.id, status: { in: ["ACTIVE", "PENDING"] } },
      }),
    ).toBe(0);
  });

  it("never touches anyone who used the app, logged in, joined or subscribed within 30 days", async () => {
    const opened = await subscriber(29);
    const loggedIn = await subscriber(60);
    await prisma.user.update({
      where: { id: loggedIn.id },
      data: { last_active_at: new Date(Date.now() - 2 * DAY) },
    });
    const resubscribed = await subscriber(60);
    await prisma.userOperatorIdentity.update({
      where: { user_id: resubscribed.id },
      data: { verified_at: new Date(Date.now() - 2 * DAY) },
    });

    expect(await stopDue()).toEqual({ stopped: 0, failed: 0 });
    expect(gateway.stopped).toEqual([]);
    expect(gateway.subscribers.get(opened.number)).toBe("REGISTERED");
  });

  it("opening the app one moment before the run is enough", async () => {
    const user = await subscriber(45);
    // Any signed-in request, not only the subscription page.
    await request(app.getHttpServer())
      .get("/api/v1/profiles/me")
      .auth(user.token, { type: "bearer" })
      .expect(200);
    expect(await stopDue()).toEqual({ stopped: 0, failed: 0 });
    expect(gateway.stopped).toEqual([]);
  });

  it("waits longer after each failure, changes nothing meanwhile, and never gives up", async () => {
    const user = await subscriber(31);
    gateway.failFor.add(user.number);

    expect(await stopDue()).toEqual({ stopped: 0, failed: 1 });
    expect(await audits(user.id)).toHaveLength(0);
    expect(
      await prisma.subscription.count({
        where: { user_id: user.id, status: "ACTIVE" },
      }),
    ).toBe(1);
    // Not asked again within the hour.
    expect(await stopDue()).toEqual({ stopped: 0, failed: 0 });
    offset = HOUR + 1_000;
    expect(await stopDue()).toEqual({ stopped: 0, failed: 1 });
    offset += HOUR + 1_000;
    expect(await stopDue()).toEqual({ stopped: 0, failed: 0 });
    for (let index = 0; index < 8; index += 1) {
      offset += DAY + 1_000;
      expect(await stopDue()).toEqual({ stopped: 0, failed: 1 });
    }
    gateway.failFor.clear();
    offset += DAY + 1_000;
    expect(await stopDue()).toEqual({ stopped: 1, failed: 0 });
    expect((await audits(user.id))[0]?.after_json).toMatchObject({
      attempts: 11,
    });
    expect(await activity(user.id)).toMatchObject({
      next_stop_at: null,
      stop_attempts: 0,
    });
  });

  it("two servers at once ask the carrier only once", async () => {
    const user = await subscriber(31);
    const results = await Promise.all([stopDue(), stopDue(), stopDue()]);
    expect(results.reduce((sum, item) => sum + item.stopped, 0)).toBe(1);
    expect(gateway.stopped).toEqual([user.number]);
  });

  it("points the charge out after 7 days away, until it is kept", async () => {
    const user = await subscriber(9);
    const me = await http.me(user.token).expect(200);
    expect(me.body.data).toMatchObject({
      autoStopped: null,
      awayNotice: { autoStopDays: 30, daysAway: 9 },
    });
    const kept = await request(app.getHttpServer())
      .post("/api/v1/subscriptions/charge-notice/seen")
      .auth(user.token, { type: "bearer" })
      .expect(201);
    expect(kept.body.data).toMatchObject({
      awayNotice: null,
      carrierStatus: "REGISTERED",
    });
    expect(gateway.stopped).toEqual([]);
    const again = await http.me(user.token).expect(200);
    expect(again.body.data.awayNotice).toBeNull();
  });

  it("says nothing before 7 days, or once the charge is off", async () => {
    const recent = await subscriber(6);
    expect(
      (await http.me(recent.token).expect(200)).body.data.awayNotice,
    ).toBeNull();
    const user = await subscriber(9);
    await http.me(user.token).expect(200);
    const cancelled = await http.cancel(user.token).expect(201);
    expect(cancelled.body.data).toMatchObject({
      autoStopped: null,
      awayNotice: null,
    });
  });

  it("stops a deleted account's charge at once and keeps the number until then", async () => {
    const { AccountPurgeService } =
      await import("../src/modules/users/account-purge.service");
    const purge = app.get(AccountPurgeService);
    const user = await subscriber(0);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        status: "PENDING_DELETION",
        deleted_at: new Date(Date.now() - 31 * DAY),
      },
    });
    gateway.failFor.add(user.number);
    await stopDue();
    await purge.purgeDue();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .phone_e164,
    ).not.toBeNull();

    gateway.failFor.clear();
    offset = HOUR + 1_000;
    expect(await stopDue()).toEqual({ stopped: 1, failed: 0 });
    expect((await audits(user.id))[0]?.after_json).toMatchObject({
      reason: "account-deleted",
    });
    await purge.purgeDue();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .phone_e164,
    ).toBeNull();
    await prisma.subscriptionPayment.deleteMany({
      where: { user_id: user.id },
    });
    await prisma.subscription.deleteMany({ where: { user_id: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});
