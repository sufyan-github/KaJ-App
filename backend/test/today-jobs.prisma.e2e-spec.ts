import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { LocationType, RoleMode } from "@prisma/client";

import { dhakaDayStart } from "../src/common/time/dhaka";
import { Actor, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

databaseDescribe("today's jobs (real HTTP)", () => {
  let api: HttpHarness;
  let poster: Actor;
  let worker: Actor;
  let skill: { id: string; category_id: string };
  let otherSkill: { id: string; category_id: string };
  let home: string;
  let close: string;
  let far: string;
  let unplaced: string;
  let base = 10;

  const area = async (name: string, lat?: number, lng?: number) =>
    (
      await api.db.location.create({
        data: {
          type: LocationType.AREA,
          name_en: `${name} ${randomUUID()}`,
          name_bn: name,
          lat,
          lng,
        },
      })
    ).id;
  const job = (locationId: string, extra: Record<string, unknown> = {}) =>
    api.openJob(poster, {
      locationId,
      categoryId: skill.category_id,
      skillIds: [skill.id],
      ...extra,
    });
  const today = async (as = worker) =>
    (await api.get("me/today-jobs", as).expect(200)).body.data;
  const ids = (list: { items: { id: string }[] }) =>
    list.items.map((item) => item.id);

  beforeAll(async () => {
    api = await HttpHarness.start();
    const skills = await api.db.skill.findMany({
      where: { is_active: true, category: { parent_id: null } },
      distinct: ["category_id"],
      take: 2,
    });
    skill = skills[0]!;
    otherSkill = skills[1]!;
  });
  beforeEach(async () => {
    // A new place for each test, so jobs of other tests are never near.
    base += 1;
    home = await area("Home", base + 0.36, 88.6);
    close = await area("Close", base + 0.37, 88.61);
    far = await area("Far", base + 0.41, 88.65);
    unplaced = await area("Unplaced");
    poster = await api.actor([RoleMode.CUSTOMER]);
    worker = await api.actor([RoleMode.WORKER], {
      profile: { primary_location_id: home },
    });
    await api.db.userSkill.create({
      data: { user_id: worker.id, skill_id: skill.id },
    });
  });
  afterAll(async () => {
    await api?.close();
  });

  it("counts the own and neighbouring areas as near, with real distances", async () => {
    const here = await job(home);
    const beside = await job(close);
    await job(far);
    await job(unplaced);
    const result = await today();
    expect(result.hasArea).toBe(true);
    expect(result.near).toMatchObject({ openCount: 2, newCount: 2 });
    expect(ids(result.near).sort()).toEqual([here, beside].sort());
    const kilometres = Object.fromEntries(
      result.near.items.map((item: { id: string; distanceKm: number }) => [
        item.id,
        item.distanceKm,
      ]),
    );
    expect(kilometres[here]).toBe(0);
    expect(kilometres[beside]).toBeGreaterThan(1);
    expect(kilometres[beside]).toBeLessThan(2);
    expect(result.farther.items[0].distanceKm).toBeGreaterThan(5);
    expect(result.near.items[0]).toMatchObject({
      isNew: true,
      fitsSkill: true,
      fitsTime: true,
    });
  });

  it("calls a job new from the start of yesterday", async () => {
    const [recent, old] = [await job(home), await job(home)];
    const yesterday = dhakaDayStart(new Date(), 1);
    await api.db.job.update({
      where: { id: recent },
      data: { published_at: yesterday },
    });
    await api.db.job.update({
      where: { id: old },
      data: { published_at: new Date(yesterday.getTime() - 1) },
    });
    const result = await today();
    expect(result.near).toMatchObject({ openCount: 2, newCount: 1 });
    expect(ids(result.near)).toEqual([recent, old]);
  });

  it("leaves out other trades, applied jobs, own jobs and blocked people", async () => {
    const fits = await job(home);
    const applied = await job(home);
    await job(home, {
      categoryId: otherSkill.category_id,
      skillIds: [otherSkill.id],
    });
    await api.apply(applied, worker);
    expect(ids((await today()).near)).toEqual([fits]);

    await api.db.userBlock.create({
      data: { blocker_user_id: worker.id, blocked_user_id: poster.id },
    });
    expect((await today()).near.openCount).toBe(0);
  });

  it("never sends a coordinate", async () => {
    await job(home, { lat: base + 0.3601, lng: 88.6001 });
    await job(far);
    const text = JSON.stringify(await today());
    expect(text).not.toMatch(/"(lat|lng|exact_address)/);
    expect(text).not.toContain("88.6");
  });

  it("says when the person has no area yet", async () => {
    await job(home);
    const newcomer = await api.actor([RoleMode.WORKER]);
    const result = await today(newcomer);
    expect(result.hasArea).toBe(false);
    expect(result.near.openCount).toBe(0);
    expect(result.farther.openCount).toBeGreaterThan(0);
    expect(result.farther.items[0]).toMatchObject({
      distanceKm: null,
      fitsSkill: false,
    });
    await api.get("me/today-jobs").expect(401);
  });
});
