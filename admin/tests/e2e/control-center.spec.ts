import { expect, type Page, test } from "@playwright/test";

const envelope = (data: unknown) => ({
  data,
  meta: { requestId: "e2e", serverTime: new Date().toISOString() },
});
const reply = (data: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(envelope(data)),
});
const flag = (key: string, group: string, extra: object = {}) => ({
  key,
  group,
  supportsRollout: false,
  needsConfirmation: false,
  isEnabled: true,
  rolloutPercent: 100,
  updatedAt: "2026-12-24T00:00:00.000Z",
  ...extra,
});
const notice = {
  enabled: false,
  titleBn: "",
  titleEn: "",
  bodyBn: "",
  bodyEn: "",
  endsAt: null,
};
const category = {
  id: "cat-1",
  parentId: null,
  slug: "cleaning",
  nameEn: "Cleaning",
  nameBn: "পরিচ্ছন্নতা",
  icon: "broom",
  sortOrder: 2,
  isActive: true,
  requiresManualApproval: false,
  minAge: 18,
  requiresCertificate: false,
  requiresIdentity: true,
  requiresPosterIdentity: true,
  requiresReferences: 0,
  requiresLicence: false,
  safetyNotice: null,
  unsafeForStudents: false,
};

async function open(page: Page, role = "ADMIN") {
  const sent: Array<{ path: string; body: Record<string, unknown> }> = [];
  const lists: Record<string, unknown> = {
    flags: {
      items: [
        flag("chat_enabled", "COMMUNICATION", { needsConfirmation: true }),
        flag("learn_module_enabled", "MODULES", {
          supportsRollout: true,
          isEnabled: false,
        }),
      ],
    },
    config: {
      items: [
        { key: "app.notice", value: notice, updatedAt: "t1" },
        {
          key: "platform.fees",
          updatedAt: "t1",
          value: { feeBps: 800, minFeePoisha: 0, maxFeePoisha: null },
        },
      ],
      revisions: [],
    },
    categories: { items: [category] },
  };
  await page.route("**/api/admin/session", (route) =>
    route.fulfill(reply({ email: "ops@kaj.test", role, userId: "a" })),
  );
  await page.route("**/api/admin/ops/**", (route) => {
    const path = new URL(route.request().url()).pathname.split("/ops/")[1]!;
    if (route.request().method() !== "GET") {
      sent.push({ path, body: route.request().postDataJSON() });
      return route.fulfill(reply({}));
    }
    return route.fulfill(
      reply(
        lists[path] ?? { items: [], total: 0, nextCursor: null, counts: {} },
      ),
    );
  });
  await page.goto("/");
  return sent;
}
const menu = (page: Page) =>
  page.getByRole("navigation", { name: "Main menu" });
const REASON = "Agreed in the weekly review.";

test("the menu collapses, stays collapsed after a reload and still works", async ({
  page,
}) => {
  await open(page);
  await expect(menu(page).getByText("Control centre")).toBeVisible();
  // Keyboard: Enter on the focused trigger.
  await page.getByRole("button", { name: "Collapse menu" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Expand menu" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Expand menu" })).toBeVisible();
  await menu(page).getByRole("button", { name: "Feature switches" }).click();
  await expect(
    page.getByRole("heading", { name: "Feature switches" }),
  ).toBeVisible();
});

test("on a phone the menu is a drawer that closes after a choice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Feature switches" }).click();
  await expect(page.getByRole("switch", { name: "Chat" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("a risky switch needs a reason and a tick before it is sent", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  const sent = await open(page);
  await menu(page).getByRole("button", { name: "Feature switches" }).click();
  await page.getByRole("switch", { name: "Chat" }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Turn off" });
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([
    {
      path: "flags/chat_enabled",
      body: {
        isEnabled: false,
        rolloutPercent: 100,
        reason: REASON,
        confirm: true,
        expectedUpdatedAt: "2026-12-24T00:00:00.000Z",
      },
    },
  ]);
  // Kumo's styles run under the strict CSP.
  expect(problems.filter((text) => /Content Security/i.test(text))).toEqual([]);
});

test("cancelling a switch changes nothing", async ({ page }) => {
  const sent = await open(page);
  await menu(page).getByRole("button", { name: "Feature switches" }).click();
  await page.getByRole("switch", { name: "Learn" }).click();
  await expect(page.getByRole("dialog").getByRole("slider")).toHaveValue("100");
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.getByRole("switch", { name: "Learn" })).not.toBeChecked();
  expect(sent).toEqual([]);
});

test("a role that may only read cannot use the switches or edit rules", async ({
  page,
}) => {
  await open(page, "FINANCE");
  await menu(page).getByRole("button", { name: "Feature switches" }).click();
  await expect(page.getByRole("switch", { name: "Chat" })).toBeDisabled();
  await menu(page).getByRole("button", { name: "Fees and rules" }).click();
  await expect(
    page.getByText("Only an administrator can change these."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Edit/ })).toHaveCount(0);
});

test("the home notice is written and previewed", async ({ page }) => {
  const sent = await open(page);
  await menu(page).getByRole("button", { name: "App notice" }).click();
  await page
    .getByRole("switch", { name: "Show the notice on the home screen" })
    .click();
  await page.getByLabel("Title (Bangla)").fill("ছুটির নোটিশ");
  await expect(
    page.getByRole("region", { name: "How it looks" }),
  ).toContainText("ছুটির নোটিশ");
  await page.getByLabel("Required operational reason").fill(REASON);
  await page.getByRole("button", { name: "Save notice" }).click();
  await expect
    .poll(() => sent[0]?.body)
    .toMatchObject({
      confirm: true,
      value: { ...notice, enabled: true, titleBn: "ছুটির নোটিশ" },
    });
});

test("editing a category keeps the fields that were not touched", async ({
  page,
}) => {
  const sent = await open(page);
  await menu(page)
    .getByRole("button", { name: "Categories and skills" })
    .click();
  await page.getByRole("button", { name: "Edit: Cleaning" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("English name").fill("Home cleaning");
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await dialog.getByRole("button", { name: "Save category" }).click();
  await expect(dialog).toHaveCount(0);
  const { id: _id, parentId: _parent, ...kept } = category;
  expect(sent[0]).toEqual({
    path: "categories/cat-1",
    body: { ...kept, nameEn: "Home cleaning", reason: REASON },
  });
});

test("switches look the same when the computer is in dark mode", async ({
  page,
}) => {
  await open(page);
  await menu(page).getByRole("button", { name: "Feature switches" }).click();
  const colours = () =>
    Promise.all(
      ["Chat", "Learn"].map((name) =>
        page
          .getByRole("switch", { name })
          .evaluate((node) =>
            [node, node.firstElementChild!].map(
              (part) => getComputedStyle(part).backgroundColor,
            ),
          ),
      ),
    );
  const light = await colours();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(colours).toEqual(light);
});

test("menu groups close, stay closed and keep the open screen visible", async ({
  page,
}) => {
  await open(page);
  const group = menu(page).getByRole("button", { name: "Daily work" });
  const jobs = menu(page).getByRole("button", { name: "Jobs", exact: true });
  await expect(jobs).toBeVisible();
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await expect(jobs).toHaveCount(0);
  // The dashboard is the screen on show.
  await expect(
    menu(page).getByRole("button", { name: "Dashboard" }),
  ).toBeVisible();
  await page.reload();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await group.click();
  await expect(jobs).toBeVisible();
});

test("an administrator posts a job as KAAJ team", async ({ page }) => {
  const sent = await open(page);
  const list = (path: string, items: unknown[]) =>
    page.route(`**/api/admin/ops/${path}`, (route) =>
      route.fulfill(reply({ items })),
    );
  await list("locations", [
    { id: "area-1", type: "AREA", nameEn: "Motihar", nameBn: "মতিহার" },
    { id: "thana-1", type: "THANA", nameEn: "Motihar", nameBn: "মতিহার" },
    { id: "area-2", nameEn: "Closed", nameBn: "বন্ধ", isActive: false },
  ]);
  await list("skills", [
    { id: "s-1", categoryId: "cat-1", nameEn: "Mopping", nameBn: "মোছা" },
    { id: "s-2", categoryId: "cat-2", nameEn: "Cooking", nameBn: "রান্না" },
  ]);
  await menu(page).getByRole("button", { name: "Jobs", exact: true }).click();
  await page.getByRole("button", { name: "Add job" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Job title").fill("Festival stall helper");
  await dialog
    .getByLabel("Details")
    .fill("Help set up and look after a stall.");
  await dialog.getByLabel("Category").selectOption("cat-1");
  await expect(
    dialog.getByLabel("Skill (optional)").locator("option"),
  ).toHaveText(["Choose", "Mopping"]);
  await dialog.getByLabel("Skill (optional)").selectOption("s-1");
  await expect(dialog.getByLabel("Location").locator("option")).toHaveText([
    "Choose",
    "Motihar",
    "Motihar (Thana)",
  ]);
  await dialog.getByLabel("Location").selectOption("area-1");
  await dialog.getByLabel("Budget (BDT)").fill("500.50");
  await dialog.getByLabel("Starts at").fill("2030-01-05T10:00");
  await dialog.getByLabel("How many hours").fill("3");
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await dialog.getByRole("button", { name: "Publish now" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent[0]).toMatchObject({
    path: "jobs",
    body: {
      categoryId: "cat-1",
      skillIds: ["s-1"],
      locationId: "area-1",
      budgetMinPoisha: "50050",
      budgetMaxPoisha: "50050",
      reason: REASON,
    },
  });
  const { startsAt, endsAt } = sent[0]!.body as Record<string, string>;
  expect(Date.parse(endsAt!) - Date.parse(startsAt!)).toBe(3 * 3_600_000);
});

test("only applications to KAAJ team's posts can be approved", async ({
  page,
}) => {
  const sent = await open(page);
  await page.route("**/api/admin/ops/applications?*", (route) =>
    route.fulfill(
      reply({
        nextCursor: null,
        items: [
          ["ours", true, "Rahim"],
          ["theirs", false, "Karim"],
        ].map(([id, isOfficial, name]) => ({
          id,
          isOfficial,
          status: "PENDING",
          job: { title: "Stall helper" },
          worker: { name },
        })),
      }),
    ),
  );
  await menu(page).getByRole("button", { name: "Applications" }).click();
  await expect(
    page.getByRole("row", { name: /Karim/ }).getByRole("button"),
  ).toHaveText(["Unstick"]);
  await page
    .getByRole("row", { name: /Rahim/ })
    .getByRole("button", { name: "Approve" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await dialog.getByRole("button", { name: "Approve application" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([
    { path: "applications/ours/approve", body: { reason: REASON } },
  ]);
});
