import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RoleMode } from "@prisma/client";

import { AdminOpsService } from "../src/modules/admin-ops/admin-ops.service";
import { NotificationsService } from "../src/modules/notifications/notifications.service";
import { Actor, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("notices on the phone (Firebase answered by a fake)", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const folder = mkdtempSync(join(tmpdir(), "kaaj-push-"));
  const realFetch = global.fetch;
  const sent: { token: string; message: Record<string, never> }[] = [];
  let signIns = 0;
  let answer: () => Response = () => Response.json({ name: "ok" });
  let api: HttpHarness;
  let notices: NotificationsService;

  const phone = async (as: Actor, token: string, signedIn = true) =>
    api.db.userDevice.create({
      data: {
        user_id: as.id,
        platform: "ANDROID",
        fcm_token: token,
        refresh_tokens: {
          create: {
            user_id: as.id,
            token_hash: `hash-${token}-${as.id}`,
            family_id: "01a2b9a2-d560-7545-9a6e-9803ee595c99",
            expires_at: new Date(Date.now() + 86_400_000),
            revoked_at: signedIn ? null : new Date(),
          },
        },
      },
    });
  const settle = () => new Promise((done) => setTimeout(done, 300));
  const tell = async (as: Actor) => {
    sent.length = 0;
    await notices.create({
      userId: as.id,
      type: "BOOKING_REQUESTED",
      title: "work.asked.title",
      body: "work.asked.body",
      payload: {
        jobId: "job-1",
        assignmentId: "asg-1",
        name: "রহিমা",
        jobTitle: "লাইট লাগানো",
        pricePoisha: "150000",
        startsAt: "2027-01-01T12:00:00.000Z",
        replyBy: "2026-12-29T12:00:00.000Z",
        areaBn: "তালাইমারী",
        areaEn: "Talaimari",
      },
    });
    await settle();
    return sent;
  };

  beforeAll(async () => {
    const file = join(folder, "key.json");
    writeFileSync(
      file,
      JSON.stringify({
        project_id: "kaaj-test",
        client_email: "push@kaaj-test.example",
        private_key: privateKey,
      }),
    );
    process.env.FCM_SERVICE_ACCOUNT_JSON_PATH = file;
    global.fetch = (async (url: string, init: RequestInit) => {
      if (url.startsWith("https://oauth2.googleapis.com")) {
        signIns += 1;
        const jwt = new URLSearchParams(String(init.body)).get("assertion")!;
        const [head, body, signature] = jwt.split(".");
        const genuine = createVerify("RSA-SHA256")
          .update(`${head}.${body}`)
          .verify(publicKey, signature!, "base64url");
        return genuine
          ? Response.json({ access_token: "access", expires_in: 3600 })
          : new Response("", { status: 401 });
      }
      if (url.startsWith("https://fcm.googleapis.com")) {
        expect(url).toContain("/projects/kaaj-test/");
        const { message } = JSON.parse(String(init.body));
        sent.push({ token: message.token, message });
        return answer();
      }
      return realFetch(url, init);
    }) as typeof fetch;
    api = await HttpHarness.start();
    notices = api.app.get(NotificationsService);
  });
  afterAll(async () => {
    global.fetch = realFetch;
    delete process.env.FCM_SERVICE_ACCOUNT_JSON_PATH;
    rmSync(folder, { recursive: true });
    await api?.close();
  });

  it("sends the whole text to phones that are signed in", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    await phone(worker, "here");
    await phone(worker, "signed-out", false);
    const [push, ...more] = await tell(worker);
    expect(more).toEqual([]);
    expect(push!.token).toBe("here");
    expect(push!.message).toMatchObject({
      notification: {
        title: "রহিমা আপনাকে একটা কাজে ডাকছেন",
        body: expect.stringContaining("পাবেন: ১,৫০০ টাকা"),
      },
      data: {
        type: "BOOKING_REQUESTED",
        jobId: "job-1",
        deepLink: "/assignments/asg-1",
      },
      android: { priority: "HIGH" },
    });
    await tell(worker);
    // The sign-in is kept for its hour.
    expect(signIns).toBe(1);
  });

  it("forgets a phone the app was removed from", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    const device = await phone(worker, "gone");
    answer = () =>
      Response.json({ error: { status: "NOT_FOUND" } }, { status: 404 });
    await tell(worker);
    answer = () => Response.json({ name: "ok" });
    const after = await api.db.userDevice.findUniqueOrThrow({
      where: { id: device.id },
    });
    expect(after.fcm_token).toBeNull();
    expect(await tell(worker)).toEqual([]);
  });

  it("keeps the notice in the app when Firebase fails", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    await phone(worker, "down");
    answer = () => {
      throw new Error("offline");
    };
    await tell(worker);
    answer = () => Response.json({ name: "ok" });
    expect(
      await api.db.notification.count({ where: { user_id: worker.id } }),
    ).toBe(1);
  });

  it("gives a shared phone to the one who signed in last", async () => {
    const first = await api.actor([RoleMode.WORKER]);
    const second = await api.actor([RoleMode.CUSTOMER]);
    await phone(first, "shared");
    await api
      .post("auth/devices", second, {
        platform: "ANDROID",
        fcmToken: "shared",
        appVersion: "1.0.8",
      })
      .expect(201);
    expect(await tell(first)).toEqual([]);
  });

  /** Resolves once a notice was sent, or after a while without one. */
  const arrival = async () => {
    for (let turn = 0; turn < 40 && sent.length === 0; turn += 1)
      await new Promise((done) => setTimeout(done, 50));
    await settle();
    return sent.map(({ token, message }) => ({
      token,
      ...(message as unknown as { notification: { title: string } })
        .notification,
      type: (message as unknown as { data: { type: string } }).data.type,
    }));
  };

  it("shows a notice from a larger write only when asked to", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    await phone(worker, "later");
    sent.length = 0;
    const row = await api.db.$transaction((transaction) =>
      notices.create(
        { userId: worker.id, type: "REVIEW_HIDDEN", title: "ক", body: "খ" },
        transaction,
      ),
    );
    await settle();
    expect(sent).toEqual([]);
    notices.showOnPhones([row, null]);
    expect(await arrival()).toMatchObject([{ token: "later", title: "ক" }]);
  });

  it("does not ring for a kind of notice that was switched off", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    await phone(worker, "quiet");
    await api.db.notificationPreference.create({
      data: {
        user_id: worker.id,
        channel: "IN_APP",
        type: "ADMIN_CAMPAIGN",
        is_enabled: false,
      },
    });
    const row = await api.db.notification.create({
      data: {
        user_id: worker.id,
        type: "ADMIN_CAMPAIGN",
        title_key: "ঈদ মোবারক",
        body_key: "সবাইকে শুভেচ্ছা।",
      },
    });
    sent.length = 0;
    notices.showOnPhones([row]);
    await settle();
    expect(sent).toEqual([]);
  });

  it("brings an announcement to every phone it is meant for", async () => {
    const people = [];
    for (let index = 0; index < 7; index += 1) {
      const person = await api.actor([RoleMode.WORKER]);
      await phone(person, `news-${index}`);
      people.push(person);
    }
    const group = await api.db.communityGroup.create({
      data: {
        created_by_user_id: people[0]!.id,
        name: "Push test group",
        members: {
          create: people.map((person) => ({
            user_id: person.id,
            status: "ACTIVE",
            joined_at: new Date(),
          })),
        },
      },
    });
    const campaign = await api.db.notificationCampaign.create({
      data: {
        created_by: people[0]!.id,
        name: "Push test",
        title: "নতুন সুবিধা এসেছে",
        body: "এখন দুই চাপে কাজ বুক করা যায়।",
        segment_json: { communityGroupId: group.id },
        dry_run_count: people.length,
        throttle_per_minute: 100,
        status: "SENDING",
      },
    });
    sent.length = 0;
    await api.app.get(AdminOpsService).sendCampaignBatch(campaign.id);
    const arrived = await arrival();
    expect(arrived.map(({ token }) => token).sort()).toEqual(
      people.map((_, index) => `news-${index}`),
    );
    expect(arrived[0]).toMatchObject({
      title: "নতুন সুবিধা এসেছে",
      body: "এখন দুই চাপে কাজ বুক করা যায়।",
    });
  });

  it("tells the result of an identity check in words", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    const staff = await api.actor([RoleMode.CUSTOMER]);
    await phone(worker, "checked");
    const request = await api.db.verificationRequest.create({
      data: {
        user_id: worker.id,
        kind: "IDENTITY",
        status: "PENDING",
        documents_json: {},
      },
    });
    sent.length = 0;
    await api.app.get(AdminOpsService).decideVerification(
      request.id,
      { status: "REJECTED", reason: "ছবি ঝাপসা, আবার তুলে দিন।" } as never,
      {
        userId: staff.id,
        email: "staff@example.test",
        role: "SUPER_ADMIN",
        sessionId: "01a2b9a2-d560-7545-9a6e-9803ee595c99",
      } as never,
      { ip: "127.0.0.1", ua: "push-test" } as never,
    );
    const [push] = await arrival();
    expect(push).toMatchObject({
      token: "checked",
      type: "VERIFICATION_DECIDED",
    });
    expect(push!.title).not.toContain("verification.");
  });

  it("says in words that a dispute was decided", async () => {
    const worker = await api.actor([RoleMode.WORKER]);
    await phone(worker, "decided");
    const row = await api.db.notification.create({
      data: {
        user_id: worker.id,
        type: "DISPUTE_RESOLVED",
        title_key: "dispute.resolved.title",
        body_key: "dispute.resolved.body",
        payload_json: { disputeId: "dispute-1", canAppeal: true },
      },
    });
    sent.length = 0;
    notices.showOnPhones([row]);
    const [push] = await arrival();
    expect(push).toMatchObject({
      title: "কাজের সমস্যাটার সিদ্ধান্ত হয়েছে",
      body: expect.stringContaining("৭২ ঘণ্টার মধ্যে আপিল"),
    });
  });
});
