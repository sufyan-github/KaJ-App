import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RoleMode } from "@prisma/client";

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
});
