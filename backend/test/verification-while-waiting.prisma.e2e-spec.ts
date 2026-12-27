import { randomUUID } from "node:crypto";
import {
  AdminRole,
  RoleMode,
  TrustLevel,
  VerificationStatus,
} from "@prisma/client";

import { AdminOpsService } from "../src/modules/admin-ops/admin-ops.service";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

/**
 * While KAAJ checks an NID the person keeps using the app: every document can
 * be sent, jobs can be posted and applied for. Only confirming work waits,
 * for both sides.
 */
databaseDescribe("using KAAJ while the identity is checked", () => {
  let api: HttpHarness;
  let ops: AdminOpsService;
  let categoryId: string;
  let locationId: string;
  const slot = futureSlot(17);
  const context = { ip: "127.0.0.1", ua: "waiting-test" };

  const documentOf = async (user: Actor) =>
    (
      await api.db.document.create({
        data: {
          user_id: user.id,
          kind: "VERIFICATION_DOCUMENT",
          storage_key: `private/documents/${user.id}/${randomUUID()}.jpg`,
          mime: "image/jpeg",
          size_bytes: 2000,
          is_sensitive: true,
        },
      })
    ).id;
  const sendIdentity = async (user: Actor) =>
    (
      await api
        .post("verification-requests", user, {
          kind: "IDENTITY",
          nidDocumentId: await documentOf(user),
          selfieDocumentId: await documentOf(user),
          gender: "FEMALE",
        })
        .expect(201)
    ).body.data.id as string;
  const sendSkill = async (user: Actor) =>
    (
      await api
        .post("verification-requests", user, {
          kind: "SKILL",
          documentIds: [await documentOf(user)],
        })
        .expect(201)
    ).body.data.id as string;
  const decide = async (id: string, status: VerificationStatus) =>
    ops.decideVerification(
      id,
      { status, reason: "Checked by the waiting test." } as never,
      {
        userId: (await api.actor([RoleMode.CUSTOMER])).id,
        email: "admin@kaj.test",
        role: AdminRole.ADMIN,
        sessionId: randomUUID(),
      },
      context,
    );
  const newcomer = (role: RoleMode) =>
    api.actor([role], { trust: TrustLevel.PHONE });
  const post = async (poster: Actor) => {
    const id = (
      await api
        .post("jobs", poster, {
          title: `Waiting job ${randomUUID().slice(0, 6)}`,
          description: "A job used only by the waiting test.",
          categoryId,
          skillIds: [],
          locationId,
          jobType: "ONE_TIME",
          paymentModel: "FIXED",
          budgetMinPoisha: "10000",
          budgetMaxPoisha: "20000",
          startsAt: slot.startsAt.toISOString(),
          endsAt: slot.endsAt.toISOString(),
        })
        .expect(201)
    ).body.data.id as string;
    await api.post(`jobs/${id}/publish`, poster).expect(201);
    return id;
  };
  const apply = async (worker: Actor, jobId: string) =>
    (
      await api
        .post(`jobs/${jobId}/applications`, worker, {
          proposedPricePoisha: "15000",
          proposedStartsAt: slot.startsAt.toISOString(),
          proposedEndsAt: slot.endsAt.toISOString(),
        })
        .expect(201)
    ).body.data.id as string;
  const accept = (poster: Actor, applicationId: string) =>
    api.post(`applications/${applicationId}/accept`, poster, {});

  beforeAll(async () => {
    api = await HttpHarness.start();
    ops = api.app.get(AdminOpsService);
    categoryId = (
      await api.db.category.findFirstOrThrow({
        where: {
          is_active: true,
          parent_id: null,
          requires_poster_identity: false,
          requires_manual_approval: false,
        },
      })
    ).id;
    locationId = (
      await api.db.location.findFirstOrThrow({
        where: { type: "AREA", is_active: true },
      })
    ).id;
  });

  afterAll(async () => {
    await api?.close();
  });

  it("posts, applies and waits only to confirm, until both are approved", async () => {
    const poster = await newcomer(RoleMode.CUSTOMER);
    const worker = await newcomer(RoleMode.WORKER);
    const workerRequest = await sendIdentity(worker);

    const eligibility = await api
      .get("verification-requests/application-eligibility", worker)
      .expect(200);
    expect(eligibility.body.data).toMatchObject({
      canApply: true,
      canConfirm: false,
      identityStatus: "PENDING",
    });

    const application = await apply(worker, await post(poster));

    // The client first hears about their own identity.
    const client = await accept(poster, application).expect(409);
    expect(client.body.error).toMatchObject({
      code: "IDENTITY_REQUIRED",
      action: { type: "VERIFY_IDENTITY" },
    });
    await decide(await sendIdentity(poster), VerificationStatus.APPROVED);

    // Then that the worker is still being checked; the application stays.
    const waiting = await accept(poster, application).expect(409);
    expect(waiting.body.error.code).toBe("WORKER_NOT_VERIFIED");
    await decide(workerRequest, VerificationStatus.APPROVED);

    const assignment = (await accept(poster, application).expect(201)).body.data
      .id as string;
    await api.post(`assignments/${assignment}/confirm`, worker).expect(201);

    const news = await api.get("notifications", worker).expect(200);
    const texts = JSON.stringify(news.body.data);
    expect(texts).toContain("আপনার NID ও সেলফি যাচাই চলছে");
    expect(texts).toContain("এখন কাজ কনফার্ম করতে পারবেন");
  });

  it("does not let a worker confirm whose approval was withdrawn", async () => {
    const poster = await api.actor([RoleMode.CUSTOMER]);
    const worker = await api.actor([RoleMode.WORKER]);
    const job = await api.db.job.findUniqueOrThrow({
      where: { id: await post(poster) },
    });
    const asked = await api
      .post(`workers/${worker.id}/booking-requests`, poster, {
        title: job.title,
        description: job.description,
        categoryId: job.category_id,
        locationId: job.location_id,
        startsAt: job.starts_at!.toISOString(),
        endsAt: job.ends_at!.toISOString(),
        offeredPricePoisha: "15000",
      })
      .expect(201);
    const assignment = asked.body.data.id as string;
    await api.db.profile.update({
      where: { user_id: worker.id },
      data: { trust_level: TrustLevel.PHONE },
    });
    const refused = await api
      .post(`assignments/${assignment}/confirm`, worker)
      .expect(409);
    expect(refused.body.error.code).toBe("IDENTITY_REQUIRED");
  });

  it("takes every document at once, but approves the identity first", async () => {
    const worker = await newcomer(RoleMode.WORKER);
    const skill = await sendSkill(worker);
    const trust = async () =>
      (
        await api.db.profile.findUniqueOrThrow({
          where: { user_id: worker.id },
        })
      ).trust_level;

    // SKILL ranks above IDENTITY: approving it first would verify the person.
    await expect(
      decide(skill, VerificationStatus.APPROVED),
    ).rejects.toMatchObject({
      response: { code: "IDENTITY_DECISION_FIRST" },
    });
    expect(await trust()).toBe(TrustLevel.PHONE);

    await decide(await sendIdentity(worker), VerificationStatus.APPROVED);
    await decide(skill, VerificationStatus.APPROVED);
    expect(await trust()).toBe(TrustLevel.SKILL);

    // Turning a request down needs no identity.
    const other = await newcomer(RoleMode.WORKER);
    await decide(await sendSkill(other), VerificationStatus.REJECTED);
  });
});
