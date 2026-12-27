import { expect, Page, test } from "@playwright/test";

async function answer(page: Page, path: string, data: unknown) {
  await page.route(`**/api/admin/ops/${path}`, (route) =>
    route.fulfill({
      body: JSON.stringify({ data, meta: { requestId: "e2e" } }),
      contentType: "application/json",
      status: 200,
    }),
  );
}
async function open(page: Page, role = "ADMIN") {
  await page.route("**/api/admin/session", (route) =>
    route.fulfill({
      body: JSON.stringify({
        data: { email: "ops@kaj.test", role, userId: "admin-1" },
      }),
      contentType: "application/json",
      status: 200,
    }),
  );
  await answer(page, "dashboard", { counts: {}, stuckJobs: [] });
  const side = (counts: number[], keys: string[]) => ({
    nidApproved: 51,
    nidSent: 58,
    steps: keys.map((key, index) => ({ count: counts[index], key })),
    waitsForNid: 5,
  });
  await answer(page, "insights/journey?*", {
    customer: side(
      [8, 5, 4, 3, 3],
      ["joined", "tried", "answered", "confirmed", "finished"],
    ),
    days: 30,
    worker: side(
      [120, 52, 24, 17, 14],
      ["joined", "tried", "chosen", "confirmed", "finished"],
    ),
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Analytics" }).click();
}

test("the biggest stop is named, and its people can be opened", async ({
  page,
}) => {
  const asked: string[] = [];
  await page.route("**/api/admin/ops/insights/journey/people?*", (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({
      body: JSON.stringify({
        data: {
          items: [
            {
              id: "user-1",
              joinedAt: "2026-12-20T12:00:00.000Z",
              lastSeenAt: null,
              name: "Rubel",
              phone: "+8801000000000",
            },
          ],
        },
      }),
      contentType: "application/json",
      status: 200,
    });
  });
  await open(page);
  const workers = page.getByRole("region", { name: "Workers" });
  await expect(workers.getByText("68 stopped here")).toBeVisible();
  await expect(workers).toContainText("Chosen, but the NID is missing: 5");
  // Eight people are few, a hundred and twenty are not.
  await expect(workers.getByRole("note")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Customers" }).getByRole("note"),
  ).toBeVisible();

  await workers.getByRole("button", { name: "See these people (68)" }).click();
  await expect(page.getByRole("dialog")).toContainText("+8801000000000");
  expect(asked.at(-1)).toBe("?side=worker&step=tried&days=30");
  // Opening the person closes the list in front of them.
  await answer(page, "users/user-1", null);
  await page.getByRole("dialog").getByRole("button", { name: "Rubel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
});

test("missing workers come first; kinds without posts wait behind a button", async ({
  page,
}) => {
  await open(page);
  const work = (id: string, extra: object) => ({
    groupBn: "বাসার সেবা",
    groupEn: "Home",
    id,
    isWhole: false,
    level: "NEEDED",
    nameBn: id,
    nameEn: id,
    posts: 9,
    silent: 7,
    workers: 1,
    ...extra,
  });
  await answer(page, "insights/shortage?*", {
    by: "work",
    items: [
      work("Cooking", {}),
      work("Cleaning", { level: "NO_POSTS", posts: 0, silent: 0 }),
    ],
    open: [
      {
        areaBn: "কাজলা",
        areaEn: "Kajla",
        id: "job-1",
        since: "2026-12-20T12:00:00.000Z",
        title: "Cook for ten people",
      },
    ],
  });
  await page.getByRole("tab", { name: "Where workers are missing" }).click();
  await expect(page.getByRole("row", { name: /Cooking/ })).toContainText(
    "Shortage needed",
  );
  await expect(page.getByRole("row", { name: /Cleaning/ })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Also those without posts (1)" })
    .click();
  await expect(page.getByRole("row", { name: /Cleaning/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Cook for ten people" }),
  ).toBeVisible();
});

test("who stopped, how and why; finance sees it, support does not", async ({
  page,
}) => {
  await answer(page, "insights/stops?*", {
    after: [{ count: 1, key: "WEEK" }],
    answered: 1,
    days: 30,
    how: [{ count: 1, key: "IN_APP" }],
    people: [
      {
        days: 0,
        hasDeletedAccount: false,
        how: "IN_APP",
        id: "user-1",
        name: "Rubel",
        reason: "TOO_COSTLY",
        role: "WORKER",
        stoppedAt: "2026-12-27T12:00:00.000Z",
      },
    ],
    total: 1,
    why: [{ count: 1, key: "TOO_COSTLY" }],
  });
  await open(page, "FINANCE");
  await page.getByRole("tab", { name: "Who stops the subscription" }).click();
  const who = page.getByRole("region", { exact: true, name: "Who" });
  await expect(who).toContainText("Rubel");
  await expect(who).toContainText("Less than a day");
  await expect(who).toContainText("Why too costly");

  await open(page, "SUPPORT");
  await expect(
    page.getByRole("tab", { name: "Where people stop" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Who stops the subscription" }),
  ).toHaveCount(0);
});
