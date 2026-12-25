import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { AdminRole, RoleMode, TrustLevel } from "@prisma/client";
import type { Response } from "supertest";

import { adminSession } from "./support/admin-session";
import { Actor, futureSlot, HttpHarness } from "./support/http-harness";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;
const REASON = "Checking that the console and the app agree.";

/**
 * What staff change in the console is what people see in the app, and what
 * people do in the app reaches the console. Every step is a real HTTP call to
 * the routes the console and the app use; the database is read only to set up
 * people.
 */
databaseDescribe("console and app stay in step (real HTTP)", () => {
  let api: HttpHarness;
  let admin: Actor;
  let poster: Actor;
  let worker: Actor;
  let categoryId: string;
  let locationId: string;
  let sectorId: string;
  let tag: string;

  /** The data of an accepted call; a refusal fails with the API's words. */
  const ok = async (call: PromiseLike<Response>) => {
    const response = await call;
    if (response.status >= 300)
      throw new Error(
        `${response.request.method} ${response.request.url} ${response.status}: ${JSON.stringify(response.body)}`,
      );
    return response.body.data;
  };
  const status = async (call: PromiseLike<Response>) => (await call).status;
  const text = (value: unknown) => JSON.stringify(value);
  const asAdmin = {
    get: (path: string) => ok(api.get(`admin/${path}`, admin)),
    post: (path: string, body: object = {}) =>
      ok(api.post(`admin/${path}`, admin, { reason: REASON, ...body })),
    put: (path: string, body: object = {}) =>
      ok(api.put(`admin/${path}`, admin, { reason: REASON, ...body })),
  };
  const inbox = (person: Actor) => ok(api.get("notifications", person));
  const setSwitch = async (key: string, on: boolean) => {
    const flags = await asAdmin.get("flags");
    const list = (Array.isArray(flags) ? flags : flags.items) as {
      key: string;
      updatedAt?: string | null;
    }[];
    await asAdmin.put(`flags/${key}`, {
      isEnabled: on,
      rolloutPercent: on ? 100 : 0,
      confirm: true,
      expectedUpdatedAt: list.find((flag) => flag.key === key)?.updatedAt,
    });
  };

  beforeAll(async () => {
    api = await HttpHarness.start();
    admin = await adminSession(api, AdminRole.ADMIN);
    categoryId = (
      await api.db.category.findFirstOrThrow({
        where: { is_active: true, parent_id: null },
      })
    ).id;
    sectorId = (await api.db.businessCategory.findFirstOrThrow()).id;
    locationId = (
      await api.db.location.findFirstOrThrow({
        where: { is_active: true, type: "AREA" },
      })
    ).id;
  });
  beforeEach(async () => {
    tag = `Sync${randomUUID().slice(0, 8)}`;
    poster = await api.actor([RoleMode.CUSTOMER, RoleMode.BUSINESS], {
      displayName: `Poster ${tag}`,
      trust: TrustLevel.IDENTITY,
    });
    worker = await api.actor([RoleMode.WORKER, RoleMode.CUSTOMER], {
      displayName: `Worker ${tag}`,
      trust: TrustLevel.IDENTITY,
    });
  });
  afterAll(async () => {
    await api?.close();
  });

  describe("app to console", () => {
    it("a new person and their edited profile", async () => {
      const search = () => asAdmin.get(`users?search=${tag}`);
      expect(text(await search())).toContain(worker.id);
      await ok(
        api.put("profiles/me", worker, {
          displayName: `Renamed ${tag}`,
          primaryLocationId: locationId,
        }),
      );
      expect(text(await search())).toContain(`Renamed ${tag}`);
    });

    it("a job, its applications and its closing", async () => {
      const jobId = await api.openJob(poster, { title: `Job ${tag}` });
      const row = async () =>
        (await asAdmin.get(`jobs?search=${tag}`)).items.find(
          (item: { id: string }) => item.id === jobId,
        );
      expect(await row()).toMatchObject({ status: "APPLICATIONS_OPEN" });
      const applicationId = await api.apply(jobId, worker);
      expect(text(await asAdmin.get(`applications?search=${tag}`))).toContain(
        applicationId,
      );
      await ok(api.post(`jobs/${jobId}/close`, poster));
      expect((await row()).status).not.toBe("APPLICATIONS_OPEN");
    });

    it("a job of a kind that needs approval waits for a person", async () => {
      const categories = (await asAdmin.get("categories")).items as {
        id: string;
        requiresManualApproval: boolean;
      }[];
      const { id: _id, ...category } = categories.find(
        (item) => item.id === categoryId,
      )!;
      const needsApproval = (on: boolean) =>
        asAdmin.put(`categories/${categoryId}`, {
          ...category,
          requiresManualApproval: on,
        });
      const slot = futureSlot();
      const draft = async () =>
        (
          await ok(
            api.post("jobs", poster, {
              title: `Shoot ${tag}`,
              description: "Two hours of product photos in a shop.",
              categoryId,
              skillIds: [],
              jobType: "ONE_TIME",
              paymentModel: "FIXED",
              budgetMinPoisha: "50000",
              budgetMaxPoisha: "50000",
              locationId,
              startsAt: slot.startsAt.toISOString(),
              endsAt: slot.endsAt.toISOString(),
            }),
          )
        ).id as string;
      const waiting = async () =>
        (await asAdmin.get("jobs?awaitingApproval=true&limit=100")).items.map(
          (item: { id: string }) => item.id,
        );
      const seenByOthers = async (jobId: string) => [
        await status(api.get(`jobs/${jobId}`, worker)),
        text(await ok(api.get("jobs?limit=50", worker))).includes(jobId),
        text(await ok(api.get("browse/jobs"))).includes(jobId),
      ];
      try {
        await needsApproval(true);
        const jobId = await draft();
        // Only a post that was sent can be decided on.
        expect(
          await status(
            api.post(`admin/jobs/${jobId}/approval`, admin, {
              approve: true,
              reason: REASON,
            }),
          ),
        ).toBe(409);
        const sent = await ok(api.post(`jobs/${jobId}/publish`, poster));
        expect(sent).toMatchObject({ status: "DRAFT" });
        expect(sent.approval_requested_at).toEqual(expect.any(String));
        // Asking again changes nothing and opens nothing.
        await ok(api.post(`jobs/${jobId}/publish`, poster));
        expect(await seenByOthers(jobId)).toEqual([404, false, false]);
        expect(await waiting()).toContain(jobId);

        await asAdmin.post(`jobs/${jobId}/approval`, {
          approve: false,
          reason: `Say where the pictures are used. ${tag}`,
        });
        expect(await waiting()).not.toContain(jobId);
        expect(await seenByOthers(jobId)).toEqual([404, false, false]);
        expect(text(await ok(api.get("jobs/mine", poster)))).toContain(
          `Say where the pictures are used. ${tag}`,
        );
        expect(text(await inbox(poster))).toContain("JOB_NOT_APPROVED");

        await ok(api.post(`jobs/${jobId}/publish`, poster));
        await asAdmin.post(`jobs/${jobId}/approval`, { approve: true });
        expect(await seenByOthers(jobId)).toEqual([200, true, true]);
        expect(text(await inbox(poster))).toContain("JOB_APPROVED");
        expect(await waiting()).not.toContain(jobId);
      } finally {
        await needsApproval(false);
      }
    });

    it("cash paid for a finished job", async () => {
      const count = async () =>
        text(await asAdmin.get("job-payments/overview"));
      const before = await count();
      const { assignmentId } = await api.completedAssignment(poster, worker);
      await ok(
        api.post(`assignments/${assignmentId}/payment/cash-paid`, poster),
      );
      expect(await count()).not.toBe(before);
      expect(text(await ok(api.get("payments/history", worker)))).toContain(
        assignmentId,
      );
    });

    it("a report, and the decision back to the reporter", async () => {
      const report = await ok(
        api.post("reports", worker, {
          targetType: "USER",
          targetId: poster.id,
          reasonCode: "SCAM",
          description: `Asked for money first. ${tag}`,
        }),
      );
      expect(text(await asAdmin.get("reports"))).toContain(report.id);
      await asAdmin.post(`reports/${report.id}/review`);
      await asAdmin.post(`reports/${report.id}/decision`, {
        status: "ACTIONED",
        action: "WARN",
      });
      expect(text(await ok(api.get("reports/mine", worker)))).toContain(
        "ACTIONED",
      );
      expect((await inbox(poster)).items.length).toBeGreaterThan(0);
    });

    it("a dispute, and the resolution back to both people", async () => {
      const { assignmentId } = await api.completedAssignment(poster, worker);
      const dispute = await ok(
        api.post(`assignments/${assignmentId}/disputes`, worker, {
          reasonCode: "PAYMENT_NOT_RECEIVED",
          description: `The agreed cash was never handed over. ${tag}`,
        }),
      );
      expect(text(await asAdmin.get("disputes"))).toContain(dispute.id);
      await asAdmin.post(`disputes/${dispute.id}/review`);
      await asAdmin.post(`disputes/${dispute.id}/resolve`, {
        decision: "RELEASE_FULL",
        resolution: "The customer has to pay the agreed amount.",
      });
      for (const person of [poster, worker]) {
        expect(
          text(await ok(api.get(`disputes/${dispute.id}`, person))),
        ).toContain("RESOLVED");
        expect(text(await inbox(person))).toContain("DISPUTE");
      }
    });

    it("an identity check, and the answer back to the person", async () => {
      const person = await api.actor([RoleMode.WORKER], {
        displayName: `Unverified ${tag}`,
        trust: TrustLevel.PHONE,
      });
      const file = async (name: string) =>
        (
          await api.db.document.create({
            data: {
              user_id: person.id,
              kind: "VERIFICATION_DOCUMENT",
              storage_key: `private/documents/${person.id}/${name}.jpg`,
              mime: "image/jpeg",
              size_bytes: 100n,
              is_sensitive: true,
            },
          })
        ).id;
      const sent = await ok(
        api.post("verification-requests", person, {
          kind: "IDENTITY",
          nidDocumentId: await file("nid"),
          selfieDocumentId: await file("selfie"),
          gender: "FEMALE",
        }),
      );
      expect(
        text(await asAdmin.get("verification-requests?limit=100")),
      ).toContain(sent.id);
      await asAdmin.post(`verification-requests/${sent.id}/decision`, {
        status: "APPROVED",
      });
      expect(
        text(await ok(api.get("verification-requests/mine", person))),
      ).toContain("APPROVED");
      expect((await inbox(person)).items.length).toBeGreaterThan(0);
    });

    it("a business, an idea and a group", async () => {
      const business = await ok(
        api.post("businesses", poster, {
          name: `Shop ${tag}`,
          isPublic: true,
          categoryId: sectorId,
          locationId,
        }),
      );
      expect(text(await asAdmin.get(`businesses?search=${tag}`))).toContain(
        business.id,
      );
      const idea = await ok(
        api.post("ideas", poster, {
          title: `Idea ${tag}`,
          summary: "A short public summary of the idea.",
          problem: "People cannot find tailors close to home.",
          solution: "A shared booking list for the area.",
          categoryId: sectorId,
          visibility: "SUMMARY_PUBLIC",
        }),
      );
      expect(text(await asAdmin.get(`ideas?search=${tag}`))).toContain(idea.id);
      const group = await ok(
        api.post("community/groups", poster, { name: `Group ${tag}` }),
      );
      expect(text(await asAdmin.get(`community/groups?q=${tag}`))).toContain(
        group.id,
      );
    });

    it("a request to delete the account", async () => {
      await ok(api.delete("me", worker));
      const waiting = await asAdmin.get(
        `users?search=${tag}&status=PENDING_DELETION`,
      );
      expect(waiting.items).toEqual([
        expect.objectContaining({ id: worker.id, status: "PENDING_DELETION" }),
      ]);
      expect(text(await asAdmin.get(`users?search=${tag}`))).not.toContain(
        worker.id,
      );
    });
  });

  describe("console to app", () => {
    it("the home notice, on and off", async () => {
      const save = async (enabled: boolean) => {
        const settings = await asAdmin.get("config");
        const list = settings.items ?? settings;
        const current = list.find(
          (item: { key: string }) => item.key === "app.notice",
        );
        await asAdmin.put("config/app.notice", {
          value: {
            enabled,
            titleBn: `নোটিশ ${tag}`,
            titleEn: `Notice ${tag}`,
            bodyBn: "আজ অফিস বন্ধ।",
            bodyEn: "The office is closed today.",
            endsAt: null,
          },
          expectedUpdatedAt: current?.updatedAt ?? current?.updated_at,
          confirm: true,
        });
      };
      const shown = () => ok(api.get("app/notice"));
      await save(true);
      expect((await shown()).notice).toMatchObject({ titleBn: `নোটিশ ${tag}` });
      await save(false);
      expect((await shown()).notice).toBeNull();
    });

    it("the order of the categories, as the app then lists them", async () => {
      type Row = { id: string; parentId?: string | null };
      const top = async () =>
        ((await asAdmin.get("categories")).items as Row[])
          .filter((item) => !item.parentId)
          .map((item) => item.id);
      const before = await top();
      const wanted = [...before.slice(1), before[0]!];
      // Fills the cache that saving must empty.
      await ok(api.get("categories"));
      await asAdmin.put("categories/order", { ids: wanted });
      expect(await top()).toEqual(wanted);
      const shown = (await ok(api.get("categories"))) as Row[];
      const active = new Set(shown.map((item) => item.id));
      expect(
        shown.filter((item) => !item.parentId).map((item) => item.id),
      ).toEqual(wanted.filter((id) => active.has(id)));

      // A list that misses one, names one twice or an unknown one is refused.
      const refused = (ids: string[]) =>
        status(
          api.put("admin/categories/order", admin, { reason: REASON, ids }),
        );
      expect(await refused(wanted.slice(1))).toBe(409);
      expect(await refused([...wanted, randomUUID()])).toBe(409);
      expect(await refused([wanted[0]!, wanted[0]!])).toBe(400);
      expect(await top()).toEqual(wanted);
      await asAdmin.put("categories/order", { ids: before });
    });

    it("a category, a skill and an area: added, renamed, switched off", async () => {
      const slug = tag.toLowerCase();
      const names = (label: string) => ({
        nameEn: `${label} ${tag}`,
        nameBn: `${label} ${tag}`,
      });
      const catalog = async (path: string) => text(await ok(api.get(path)));

      const category = await asAdmin.post("categories", {
        slug,
        ...names("Category"),
      });
      expect(await catalog("categories?tree=true")).toContain(category.id);
      await asAdmin.put(`categories/${category.id}`, {
        slug,
        ...names("NewName"),
      });
      expect(await catalog("categories?tree=true")).toContain(`NewName ${tag}`);

      const skill = await asAdmin.post("skills", {
        categoryId: category.id,
        slug,
        ...names("Skill"),
      });
      expect(await catalog("skills")).toContain(skill.id);
      await asAdmin.put(`skills/${skill.id}`, {
        categoryId: category.id,
        slug,
        ...names("Skill"),
        isActive: false,
      });
      expect(await catalog("skills")).not.toContain(skill.id);
      await asAdmin.put(`categories/${category.id}`, {
        slug,
        ...names("NewName"),
        isActive: false,
      });
      expect(await catalog("categories?tree=true")).not.toContain(category.id);

      const parent = await api.db.location.findFirstOrThrow({
        where: { type: "THANA", is_active: true },
      });
      const area = await asAdmin.post("locations", {
        type: "AREA",
        parentId: parent.id,
        lat: 24.37,
        lng: 88.6,
        ...names("Area"),
      });
      expect(await catalog(`locations?parentId=${parent.id}`)).toContain(
        area.id,
      );
      await asAdmin.put(`locations/${area.id}`, {
        type: "AREA",
        parentId: parent.id,
        lat: 24.37,
        lng: 88.6,
        ...names("Area"),
        isActive: false,
      });
      expect(await catalog(`locations?parentId=${parent.id}`)).not.toContain(
        area.id,
      );
    });

    it("every module switch, seen by the app and obeyed by the API", async () => {
      const modules: [string, string][] = [
        ["learn_module_enabled", "training/courses"],
        ["business_module_enabled", "partners"],
        ["community_module_enabled", "community/groups"],
      ];
      for (const key of [
        "chat_enabled",
        "disputes_enabled",
        "business_module_enabled",
        "learn_module_enabled",
        "community_module_enabled",
        "ai_features_enabled",
      ]) {
        const flags = async () =>
          (await ok(api.get("auth/session", worker))).flags[key];
        await setSwitch(key, false);
        try {
          expect([key, await flags()]).toEqual([key, false]);
        } finally {
          await setSwitch(key, true);
        }
        expect([key, await flags()]).toEqual([key, true]);
      }
      for (const [key, path] of modules) {
        await setSwitch(key, false);
        try {
          expect([key, await status(api.get(path, worker))]).toEqual([
            key,
            403,
          ]);
        } finally {
          await setSwitch(key, true);
        }
        expect([key, await status(api.get(path, worker))]).toEqual([key, 200]);
      }
    });

    it("the check-in switch: one way to finish work, the one the app shows", async () => {
      const { checkin_enabled: before } = (
        await ok(api.get("auth/session", worker))
      ).flags;
      const refusal = async (path: string) =>
        text((await api.post(path, worker)).body);
      const jobId = await api.openJob(poster);
      const applicationId = await api.apply(jobId, worker);
      const { id } = await ok(
        api.post(`applications/${applicationId}/accept`, poster),
      );
      await ok(api.post(`assignments/${id}/confirm`, worker));
      try {
        for (const on of [true, false]) {
          await setSwitch("checkin_enabled", on);
          const { flags } = await ok(api.get("auth/session", worker));
          expect(flags.checkin_enabled).toBe(on);
          const answer = await refusal(`assignments/${id}/submit`);
          if (on) expect(answer).toContain("check-out endpoint");
          else expect(answer).not.toContain("check-out endpoint");
        }
      } finally {
        await setSwitch("checkin_enabled", before);
      }
    });

    it("a featured, a suspended and an official job", async () => {
      const jobId = await api.openJob(poster, { title: `Feature ${tag}` });
      const listed = async () =>
        (await ok(api.get(`jobs?q=${tag}`, worker))).items as {
          id: string;
          is_featured: boolean;
        }[];
      await asAdmin.post(`jobs/${jobId}/feature`, { isFeatured: true });
      expect((await listed())[0]).toMatchObject({
        id: jobId,
        is_featured: true,
      });
      await asAdmin.post(`jobs/${jobId}/force-transition`, {
        toStatus: "SUSPENDED",
      });
      expect(await listed()).toEqual([]);
      expect(text(await ok(api.get("browse/jobs?limit=30")))).not.toContain(
        jobId,
      );
      expect(text(await ok(api.get("jobs/mine", poster)))).toContain(
        "SUSPENDED",
      );

      const slot = futureSlot(6);
      const official = await asAdmin.post("jobs", {
        title: `Official ${tag}`,
        description: "Help at the KAAJ stall for one hour.",
        categoryId,
        locationId,
        skillIds: [],
        jobType: "ONE_TIME",
        paymentModel: "FIXED",
        budgetMinPoisha: "50000",
        budgetMaxPoisha: "50000",
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
      });
      expect(text(await listed())).toContain(official.id);
      const guests = await ok(
        api.get(`browse/jobs?categoryId=${categoryId}&limit=30`),
      );
      expect(text(guests)).toContain(official.id);
    });

    it("a course: published, then taken back", async () => {
      const { id } = await asAdmin.post("training/courses", {
        document: {
          slug: tag.toLowerCase(),
          skillSlug: null,
          titleEn: `Course ${tag}`,
          titleBn: `কোর্স ${tag}`,
          summaryEn: "A short course.",
          summaryBn: "ছোট কোর্স।",
          minutes: 5,
          estDataMb: 1,
          passMarkPct: 70,
          questionCount: 1,
          isSafetyCritical: false,
          sortOrder: 0,
          lessons: [
            {
              titleEn: "One",
              titleBn: "এক",
              summaryEn: "First.",
              summaryBn: "প্রথম।",
            },
          ],
          questions: [
            {
              promptEn: "Ready?",
              promptBn: "তৈরি?",
              options: [
                { id: "a", en: "Yes", bn: "হ্যাঁ" },
                { id: "b", en: "No", bn: "না" },
              ],
              correctOptionId: "a",
              explanationEn: "Yes.",
              explanationBn: "হ্যাঁ।",
            },
          ],
        },
      });
      const seen = async () =>
        [
          text(await ok(api.get("training/courses?scope=all", worker))),
          text(await ok(api.get("browse/courses"))),
        ].map((list) => list.includes(id));
      expect(await seen()).toEqual([false, false]);
      await asAdmin.post(`training/courses/${id}/publish`);
      expect(await seen()).toEqual([true, true]);
      await asAdmin.post(`training/courses/${id}/unpublish`);
      expect(await seen()).toEqual([false, false]);
    });

    it("a message to a chosen group of people", async () => {
      const group = await ok(
        api.post("community/groups", poster, { name: `Campaign ${tag}` }),
      );
      const message = {
        name: `Campaign ${tag}`,
        title: `Hello ${tag}`,
        body: "Training starts on Friday.",
        segment: { communityGroupId: group.id },
      };
      const { reason: _, ...dry } = { reason: REASON, ...message };
      await ok(api.post("admin/notifications/campaign/dry-run", admin, dry));
      await asAdmin.post("notifications/campaign/send", message);
      expect(text(await inbox(poster))).toContain(`Hello ${tag}`);
      expect(text(await inbox(worker))).not.toContain(`Hello ${tag}`);
      expect(text(await asAdmin.get("notifications/campaigns"))).toContain(tag);
    });

    it("a suspended person is out at once, and back when restored", async () => {
      const jobId = await api.openJob(poster, { title: `Owner ${tag}` });
      const jobs = async () => text(await ok(api.get(`jobs?q=${tag}`, worker)));
      expect(await jobs()).toContain(jobId);
      // One step at a time: a suspension needs a warning and a limit first.
      for (const action of ["WARN", "RESTRICT", "SUSPEND"])
        await asAdmin.post(`users/${poster.id}/moderation`, {
          action,
          ...(action === "WARN" ? {} : { durationDays: 7 }),
        });
      expect(await jobs()).not.toContain(jobId);
      // Signed out everywhere at once.
      expect(await status(api.get("profiles/me", poster))).toBe(401);
      await asAdmin.post(`users/${poster.id}/moderation/restore`);
      const back = await api.tokenFor(poster.id, [RoleMode.CUSTOMER]);
      expect(await status(api.get("profiles/me", back))).toBe(200);
      expect(await jobs()).toContain(jobId);
    });

    it("hidden content disappears and comes back", async () => {
      const business = await ok(
        api.post("businesses", poster, {
          name: `Hidden ${tag}`,
          isPublic: true,
          categoryId: sectorId,
          locationId,
        }),
      );
      const open = () => status(api.get(`businesses/${business.id}`, worker));
      expect(await open()).toBe(200);
      await asAdmin.post(`content/BUSINESS/${business.id}/hide`);
      expect(await open()).toBe(404);
      await asAdmin.post(`content/BUSINESS/${business.id}/restore`);
      expect(await open()).toBe(200);
    });

    it("an official group, session, business and learning place", async () => {
      const slot = futureSlot(8);
      const group = await asAdmin.post("community/groups", {
        name: `Official ${tag}`,
      });
      expect(
        text(await ok(api.get(`community/groups?q=${tag}`, worker))),
      ).toContain(group.id);
      expect(
        text(await asAdmin.get(`community/groups?official=true&q=${tag}`)),
      ).toContain(group.id);
      const session = await asAdmin.post("sessions", {
        groupId: group.id,
        kind: "WORKSHOP",
        title: `Workshop ${tag}`,
        startsAt: slot.startsAt.toISOString(),
        durationMinutes: 60,
        capacity: 10,
        mode: "IN_PERSON",
        locationId,
      });
      await ok(api.post(`community/groups/${group.id}/join`, worker));
      expect(
        text(
          await ok(api.get(`community/groups/${group.id}/sessions`, worker)),
        ),
      ).toContain(session.id);
      await ok(api.post(`sessions/${session.id}/rsvp`, worker));
      expect(await status(api.get(`sessions/${session.id}`, worker))).toBe(200);
      // Someone else's group is not the KAAJ team's to use.
      const other = await ok(
        api.post("community/groups", poster, { name: `Other ${tag}` }),
      );
      const refused = await api.post("admin/sessions", admin, {
        groupId: other.id,
        kind: "EVENT",
        title: `Refused ${tag}`,
        startsAt: slot.startsAt.toISOString(),
        durationMinutes: 60,
        capacity: 10,
        mode: "IN_PERSON",
        locationId,
        reason: REASON,
      });
      expect(refused.status).toBe(409);
      const business = await asAdmin.post("businesses", {
        name: `Official shop ${tag}`,
        isPublic: true,
        categoryId: sectorId,
        locationId,
      });
      expect(await status(api.get(`businesses/${business.id}`, worker))).toBe(
        200,
      );
      const learning = await asAdmin.post("learning-opportunities", {
        opportunityType: "TRAINING",
        title: `Learning ${tag}`,
        description: "A hands-on introduction for beginners.",
        categoryId,
        skillIds: [],
        locationId,
        participantTerms: "FREE",
        seats: 5,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
      });
      const place = () =>
        status(api.get(`learning-opportunities/${learning.id}`, worker));
      expect(await place()).toBe(200);
      await asAdmin.post(`learning-opportunities/${learning.id}/suspend`);
      expect(await place()).not.toBe(200);
      await asAdmin.post(`learning-opportunities/${learning.id}/restore`);
      expect(await place()).toBe(200);
    });

    it("a new price reaches the subscription page", async () => {
      const plan = await asAdmin.post("subscriptions/plans", {
        code: tag.toUpperCase(),
        nameEn: `Plan ${tag}`,
        nameBn: `প্ল্যান ${tag}`,
        pricePoisha: "300",
        durationDays: 1,
        featureKeys: ["JOB_APPLY"],
      });
      // A new plan starts switched off.
      await asAdmin.put(`subscriptions/plans/${plan.id}`, { isActive: true });
      const page = async () =>
        text(await ok(api.get("subscriptions/me", worker)));
      expect(await page()).toContain(plan.id);
      await asAdmin.put(`subscriptions/plans/${plan.id}`, {
        pricePoisha: "350",
      });
      expect(await page()).toContain('"350"');
      await asAdmin.put(`subscriptions/plans/${plan.id}`, { isActive: false });
      expect(await page()).not.toContain(plan.id);
    });
  });

  it("every change by staff is in the audit trail", async () => {
    const log = await asAdmin.get("audit-logs?limit=100");
    expect(text(log)).toContain(admin.id);
    expect(log.items.length).toBeGreaterThan(20);
  });
});
