import "reflect-metadata";
import { AdminRole, RoleMode } from "@prisma/client";

import { adminSession } from "./support/admin-session";
import { Actor, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const REASON = "Checking the control centre.";

/** Control centre switches and settings over real HTTP. */
databaseDescribe("feature switches (real HTTP)", () => {
  let api: HttpHarness;
  let admin: Actor;
  let finance: Actor;
  let person: Actor;
  let flags: Awaited<ReturnType<HttpHarness["db"]["featureFlag"]["findMany"]>>;
  let settings: Awaited<
    ReturnType<HttpHarness["db"]["configSetting"]["findMany"]>
  >;

  beforeAll(async () => {
    api = await HttpHarness.start();
    flags = await api.db.featureFlag.findMany();
    settings = await api.db.configSetting.findMany();
    admin = await adminSession(api, AdminRole.ADMIN);
    finance = await adminSession(api, AdminRole.FINANCE);
    person = await api.actor([RoleMode.CUSTOMER]);
  });

  afterAll(async () => {
    for (const { key, is_enabled, rollout_percent } of flags)
      await api.db.featureFlag.update({
        where: { key },
        data: { is_enabled, rollout_percent },
      });
    for (const { key, value_json } of settings)
      await api.db.configSetting.update({
        where: { key },
        data: { value_json: value_json as object },
      });
    const actors = { in: [admin.id, finance.id] };
    await api.db.configRevision.deleteMany({ where: { changed_by: actors } });
    await api.db.auditLog.deleteMany({ where: { actor_user_id: actors } });
    await api.close();
  });

  const set = (key: string, body: object, actor = admin) =>
    api.put(`admin/flags/${key}`, actor, {
      isEnabled: true,
      rolloutPercent: 100,
      reason: REASON,
      confirm: true,
      ...body,
    });

  it("lists only switches the API obeys", async () => {
    const response = await api.get("admin/flags", finance);
    expect(response.status).toBe(200);
    const keys = response.body.data.items.map(
      (item: { key: string }) => item.key,
    );
    expect(keys).toContain("chat_enabled");
    expect(keys).not.toContain("payments_enabled");
    expect((await set("payments_enabled", {})).status).toBe(404);
  });

  it("refuses the feature at once and gives it back", async () => {
    expect((await api.get("community/groups", person)).status).toBe(200);
    expect(
      (await set("community_module_enabled", { isEnabled: false })).status,
    ).toBe(200);
    const refused = await api.get("community/groups", person);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("FEATURE_DISABLED");
    // What a person already has stays readable.
    expect((await api.get("me/community/groups", person)).status).toBe(200);
    const session = await api.get("auth/session", person);
    expect(session.body.data.flags.community_module_enabled).toBe(false);
    expect((await set("community_module_enabled", {})).status).toBe(200);
    expect((await api.get("community/groups", person)).status).toBe(200);
    const audit = await api.db.auditLog.findFirst({
      where: { actor_user_id: admin.id, action: "ADMIN_FEATURE_FLAG_CHANGED" },
    });
    expect(audit?.after_json).toMatchObject({ reason: REASON });
  });

  it("asks for confirmation, the ADMIN role and a sensible share", async () => {
    expect((await set("chat_enabled", { confirm: false })).status).toBe(409);
    expect((await set("chat_enabled", { rolloutPercent: 50 })).status).toBe(
      400,
    );
    expect((await set("chat_enabled", {}, finance)).status).toBe(403);
    expect(
      (
        await set("learn_module_enabled", {
          expectedUpdatedAt: "2020-01-01T00:00:00.000Z",
        })
      ).status,
    ).toBe(409);
  });

  it("lets only ADMIN change settings, and serves the notice", async () => {
    const value = {
      enabled: true,
      titleBn: "ছুটির নোটিশ",
      titleEn: "Holiday notice",
      bodyBn: "সাপোর্ট সীমিত।",
      bodyEn: "Support is limited.",
      endsAt: null,
    };
    const body = { value, reason: REASON, confirm: true };
    expect(
      (await api.put("admin/config/app.notice", finance, body)).status,
    ).toBe(403);
    expect((await api.put("admin/config/app.notice", admin, body)).status).toBe(
      200,
    );
    const shown = await api.get("app/notice", person);
    expect(shown.body.data.notice.titleEn).toBe("Holiday notice");
    await api.put("admin/config/app.notice", admin, {
      ...body,
      value: { ...value, enabled: false },
    });
    expect((await api.get("app/notice", person)).body.data.notice).toBeNull();
  });
});
