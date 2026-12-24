import "reflect-metadata";
import {
  PhotoVisibility,
  RoleMode,
  TrustLevel,
  UserStatus,
} from "@prisma/client";
import request from "supertest";

import { cardPage } from "../src/modules/work-card/work-card.page";
import { Actor, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

const PHONE_BROWSER = "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile";

describe("work card page", () => {
  const facts = {
    displayName: "Rahim U.",
    photoUrl: null,
    work: { nameBn: "ইলেকট্রিশিয়ান", nameEn: "Electrician" },
    area: { nameBn: "কাজলা", nameEn: "Kazla" },
    completedJobs: 12,
    rating: null,
    ratingCount: 0,
    certificates: [],
    workPhotoUrls: [],
  };

  it("escapes what people typed", () => {
    const html = cardPage(
      { ...facts, displayName: `<img src=x onerror="a()">` },
      null,
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x");
  });

  it("says plainly that a new worker has no rating yet", () => {
    const html = cardPage(facts, null);
    expect(html).toContain("এখনো নেই");
    expect(html).toContain("<dd>১২</dd>");
    expect(html).not.toContain("KAAJ-এ ডাকুন");
    expect(cardPage(facts, "https://site.test")).toContain("KAAJ-এ ডাকুন");
  });
});

databaseDescribe("work card (real HTTP)", () => {
  let api: HttpHarness;
  let worker: Actor;
  let phone: string;

  const mine = async (as = worker) =>
    (await api.get("me/work-card", as).expect(200)).body.data;
  const change = async (body: object, as = worker) =>
    (await api.patch("me/work-card", as, body).expect(200)).body.data;
  const open = (url: string, agent = PHONE_BROWSER) =>
    request(api.app.getHttpServer())
      .get(new URL(url).pathname)
      .set("User-Agent", agent);

  beforeAll(async () => {
    api = await HttpHarness.start();
  });
  beforeEach(async () => {
    worker = await api.actor([RoleMode.WORKER], {
      displayName: "Rahim Uddin",
      profile: { bio: "Call me on 01712345678" },
    });
    phone = (await api.db.user.findUniqueOrThrow({ where: { id: worker.id } }))
      .phone_e164!;
  });
  afterAll(async () => {
    await api?.close();
  });

  it("is private until the worker turns it on", async () => {
    expect(await mine()).toMatchObject({
      isVerified: true,
      active: false,
      url: null,
      card: { displayName: "Rahim U.", completedJobs: 0, rating: null },
    });
    const { url } = await change({ active: true });
    const page = await open(url).expect(200);
    expect(page.headers["content-type"]).toContain("text/html");
    expect(page.headers["cache-control"]).toBe("no-store");
    expect(page.headers["content-security-policy"]).toContain(
      "default-src 'none'",
    );
    expect(page.headers["x-robots-tag"]).toContain("noindex");
    expect(page.text).toContain("Rahim U.");
    for (const secret of ["Uddin", "01712345678", phone, worker.id])
      expect(page.text).not.toContain(secret);
  });

  it("keeps the code while on, and never revives a closed one", async () => {
    const first = (await change({ active: true })).url;
    expect((await change({ active: true })).url).toBe(first);
    expect((await change({ active: false })).url).toBeNull();
    const closed = await open(first).expect(404);
    expect(closed.text).toContain("কার্ডটি চালু নেই");
    const second = (await change({ active: true })).url;
    expect(second).not.toBe(first);
    await open(first).expect(404);
    await open(second).expect(200);
    await open(`${new URL(second).origin}/card/%3Cscript%3E`).expect(404);
  });

  it("needs an approved identity, checked again on every view", async () => {
    const beginner = await api.actor([RoleMode.WORKER], {
      trust: TrustLevel.PHONE,
    });
    expect((await mine(beginner)).isVerified).toBe(false);
    const refused = await api
      .patch("me/work-card", beginner, { active: true })
      .expect(422);
    expect(refused.body.error.code).toBe("IDENTITY_REQUIRED");

    const { url } = await change({ active: true });
    await api.db.user.update({
      where: { id: worker.id },
      data: { status: UserStatus.SUSPENDED },
    });
    await open(url).expect(404);
  });

  it("is only for workers", async () => {
    const customer = await api.actor([RoleMode.CUSTOMER]);
    await api.get("me/work-card", customer).expect(403);
  });

  it("follows the photo rule until the card's own switch is used", async () => {
    await api.db.profile.update({
      where: { user_id: worker.id },
      data: {
        photo_key: "profiles/face.jpg",
        photo_visibility: PhotoVisibility.NOBODY,
      },
    });
    expect((await mine()).card.photoUrl).toBeNull();
    const { url } = await change({ active: true });
    expect((await open(url)).text).not.toContain("face.jpg");
    expect((await change({ showPhoto: true })).card.photoUrl).toContain(
      "face.jpg",
    );
    expect((await open(url)).text).toContain("face.jpg");
    await change({ showPhoto: false });
    expect((await open(url)).text).not.toContain("face.jpg");
  });

  it("counts people once, and not the previews chat apps load", async () => {
    const { url } = await change({ active: true });
    await open(url, "WhatsApp/2.24").expect(200);
    expect((await mine()).viewsThisMonth).toBe(0);
    await open(url).expect(200);
    await open(url).expect(200);
    expect((await mine()).viewsThisMonth).toBe(1);
    await api.db.workCard.update({
      where: { user_id: worker.id },
      data: { views_month: new Date("2020-01-01") },
    });
    expect((await mine()).viewsThisMonth).toBe(0);
  });

  it("shows finished jobs as soon as they finish", async () => {
    const customer = await api.actor([RoleMode.CUSTOMER]);
    await api.completedAssignment(customer, worker);
    expect((await mine()).card.completedJobs).toBe(1);
  });
});
