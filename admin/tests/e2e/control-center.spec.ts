import { expect, type Page, test } from "@playwright/test";

// A first visit: the full menu, nothing remembered.
test.use({ storageState: { cookies: [], origins: [] } });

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
/** Opens the screen's menu group, then the screen. */
async function go(page: Page, group: string, name: string) {
  const heading = menu(page).getByRole("button", { name: group });
  if ((await heading.getAttribute("aria-expanded")) === "false")
    await heading.click();
  await menu(page).getByRole("button", { name, exact: true }).click();
}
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
  await page.getByRole("button", { name: "Control centre" }).click();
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
  await go(page, "Control centre", "Feature switches");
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
  await go(page, "Control centre", "Feature switches");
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
  await go(page, "Control centre", "Feature switches");
  await expect(page.getByRole("switch", { name: "Chat" })).toBeDisabled();
  await go(page, "Control centre", "Fees and rules");
  await expect(
    page.getByText("Only an administrator can change these."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Edit/ })).toHaveCount(0);
});

test("the home notice is written and previewed", async ({ page }) => {
  const sent = await open(page);
  await go(page, "Control centre", "App notice");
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
  await go(page, "Control centre", "Categories and skills");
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

test("categories are put in order by dragging or with the arrows", async ({
  page,
}) => {
  const sent = await open(page);
  const row = (id: string, nameEn: string, sortOrder: number) => ({
    ...category,
    id,
    nameEn,
    sortOrder,
  });
  await page.route("**/api/admin/ops/categories", (route) =>
    route.fulfill(
      reply({
        items: [row("a", "Aaa", 0), row("b", "Bbb", 1), row("c", "Ccc", 2)],
      }),
    ),
  );
  await go(page, "Control centre", "Categories and skills");
  await page.getByRole("button", { name: "Change order" }).click();
  const dialog = page.getByRole("dialog");
  const names = dialog.getByRole("listitem");
  await dialog.getByRole("button", { name: "Move up: Ccc" }).click();
  await expect(names).toHaveText(["Aaa", "Ccc", "Bbb"]);
  await expect(
    dialog.getByRole("button", { name: "Move up: Aaa" }),
  ).toBeDisabled();
  await names.nth(2).dragTo(names.nth(0));
  await expect(names).toHaveText(["Bbb", "Aaa", "Ccc"]);
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await dialog.getByRole("button", { name: "Save order" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent[0]).toEqual({
    path: "categories/order",
    body: { ids: ["b", "a", "c"], reason: REASON },
  });
});

test("switches look the same when the computer is in dark mode", async ({
  page,
}) => {
  await open(page);
  await go(page, "Control centre", "Feature switches");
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

test("one menu group is open at a time, and it is remembered", async ({
  page,
}) => {
  await open(page);
  const group = (name: string) => menu(page).getByRole("button", { name });
  const item = (name: string) =>
    menu(page).getByRole("button", { name, exact: true });
  // The dashboard is on show, so its group starts open.
  await expect(group("Daily work")).toHaveAttribute("aria-expanded", "true");
  await expect(item("Jobs")).toBeVisible();
  await group("Control centre").click();
  await expect(item("Feature switches")).toBeVisible();
  await expect(group("Daily work")).toHaveAttribute("aria-expanded", "false");
  await expect(item("Jobs")).toHaveCount(0);
  await page.reload();
  await expect(item("Feature switches")).toBeVisible();
  await expect(item("Jobs")).toHaveCount(0);
  // Pressing the open group closes it.
  await group("Control centre").click();
  await expect(item("Feature switches")).toHaveCount(0);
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
  await go(page, "Daily work", "Jobs");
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
  await go(page, "Daily work", "Applications");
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

test("sign-in: a complete code is sent by itself, and a refusal is shown", async ({
  page,
}) => {
  const sent: unknown[] = [];
  await page.route("**/api/admin/session", (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
  await page.route("**/api/admin/login", (route) =>
    route.fulfill(reply({ challengeToken: "challenge" })),
  );
  await page.route("**/api/admin/totp", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      status: 401,
      json: { error: { message: "That code is not right." } },
    });
  });
  await page.goto("/");
  await page.getByLabel("Email address").fill("ops@kaj.test");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("a-long-password");
  await page.getByRole("button", { name: "Show it" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Continue securely" }).click();
  const code = page.getByLabel("Authenticator code");
  await code.pressSequentially("12345");
  expect(sent).toEqual([]);
  await code.press("6");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "not right",
  );
  expect(sent).toEqual([{ challengeToken: "challenge", code: "123456" }]);
});
