import { expect, Page, test } from "@playwright/test";

const AT = "2026-12-27T12:00:00.000Z";
const rina = { id: "user-rina", name: "Rina" };
const kamal = { id: "user-kamal", name: "Kamal" };

async function answer(page: Page, path: string, data: unknown) {
  await page.route(`**/api/admin/ops/${path}`, (route) =>
    route.fulfill({
      body: JSON.stringify({ data, meta: { requestId: "e2e" } }),
      contentType: "application/json",
      status: 200,
    }),
  );
}
async function signIn(page: Page, role = "ADMIN") {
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
}

const JOB = {
  applications: [
    {
      createdAt: AT,
      id: "application-1",
      message: "I can come",
      pricePoisha: "60000",
      status: "ACCEPTED",
      worker: kamal,
    },
  ],
  applicationsCount: 1,
  approvalNote: null,
  approvalRequestedAt: null,
  areaBn: "রাজশাহী",
  areaEn: "Rajshahi",
  assignments: [
    {
      cancelReason: null,
      checkinAt: null,
      checkoutAt: null,
      id: "assignment-1",
      minutesWorked: null,
      pricePoisha: "60000",
      status: "CONFIRMED",
      worker: kamal,
    },
  ],
  budgetMaxPoisha: "70000",
  budgetMinPoisha: null,
  categoryBn: "ইলেকট্রিশিয়ান",
  categoryEn: "Electrician",
  description: "Two fans.",
  disputes: [],
  dueAt: null,
  history: [
    {
      at: AT,
      by: rina,
      byType: "POSTER",
      id: "1",
      reason: null,
      status: "PUBLISHED",
    },
    {
      at: AT,
      by: null,
      byType: "SYSTEM",
      id: "2",
      reason: "internal note",
      status: "UPCOMING",
    },
  ],
  id: "job-1",
  payments: [],
  poster: rina,
  reports: null,
  reviews: [],
  startsAt: AT,
  status: "CONFIRMED",
  title: "Hang two fans",
  viewsCount: 41,
  workersFilled: 1,
  workersRequired: 1,
};
const user = (extra: object = {}) => ({
  appVersion: "1.0.6",
  applications: [],
  areaBn: null,
  areaEn: null,
  bookings: [],
  counts: {
    applications: 0,
    bookings: 0,
    cancelled: 1,
    completedJobs: 7,
    orders: 0,
    posted: 0,
    reports: 0,
    reviews: 0,
    worked: 1,
  },
  createdAt: AT,
  customerRating: null,
  decisions: [],
  email: null,
  lastSeenAt: null,
  moderationLevel: "NONE",
  moderationReason: null,
  orders: [],
  phone: "+8801000000000",
  posted: [],
  reports: [],
  reverificationRequired: false,
  reviews: [],
  roles: ["WORKER"],
  status: "ACTIVE",
  subscription: {
    cancelledAt: null,
    lastPaidDay: "2026-12-26",
    paidDays: 9,
    paidPoisha: "2502",
    planBn: null,
    planEn: null,
    status: "ACTIVE",
  },
  trustLevel: "IDENTITY",
  verifications: [],
  worked: [
    {
      createdAt: AT,
      id: "assignment-1",
      jobId: "job-1",
      other: rina,
      pricePoisha: "60000",
      status: "CONFIRMED",
      title: "Hang two fans",
    },
  ],
  workerRating: { average: "4.60", count: 5 },
  ...kamal,
  ...extra,
});

test("a booking opens its job, the job its worker, and Back returns", async ({
  page,
}) => {
  await signIn(page);
  const asked: string[] = [];
  await page.route("**/api/admin/ops/bookings?*", (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({
      body: JSON.stringify({
        data: {
          items: [
            {
              cancelReason: "Confirmation window expired",
              createdAt: AT,
              customer: rina,
              id: "assignment-1",
              jobId: "job-1",
              noReply: true,
              pricePoisha: "60000",
              startsAt: AT,
              status: "DECLINED",
              title: "Hang two fans",
              worker: kamal,
            },
          ],
          nextCursor: null,
          total: 1,
          waiting: 2,
        },
      }),
      contentType: "application/json",
      status: 200,
    });
  });
  await answer(page, "jobs/job-1", JOB);
  await answer(page, "users/user-kamal", user());
  await page.goto("/");
  await page.getByRole("button", { name: "Direct bookings" }).click();
  await expect(page.getByText("No answer")).toBeVisible();
  await page.getByRole("button", { name: "Waiting for an answer 2" }).click();
  await expect.poll(() => asked.at(-1)).toContain("state=waiting");

  await page.getByRole("button", { name: "Hang two fans" }).click();
  await expect(
    page.getByRole("heading", { name: "Hang two fans" }),
  ).toBeVisible();
  const happened = page.getByRole("region", { name: "What happened" });
  await expect(happened).toContainText("Published");
  await expect(happened).toContainText("By itself");
  await expect(happened).not.toContainText("internal note");
  await page
    .getByRole("region", { name: "Who applied" })
    .getByRole("button", { name: "Kamal" })
    .click();
  await expect(page.getByRole("heading", { name: "Kamal" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Subscription" }),
  ).toContainText("9 days");

  await page.getByRole("button", { name: "Back" }).click();
  await expect(
    page.getByRole("heading", { name: "Hang two fans" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  // The list is where it was left.
  await expect(
    page.getByRole("button", { name: "Waiting for an answer 2" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Hang two fans" }).click();
  // Choosing in the menu leaves the page too.
  await page.getByRole("button", { name: "Dashboard" }).click();
  await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
});

test("a role without a part of a person's page is not shown it", async ({
  page,
}) => {
  await signIn(page, "SUPPORT");
  await answer(page, "users?limit=100", {
    items: [
      {
        ...kamal,
        phone: null,
        roles: [],
        status: "ACTIVE",
        trustLevel: "NONE",
      },
    ],
    total: 1,
  });
  await answer(
    page,
    "users/user-kamal",
    user({ decisions: null, subscription: null }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Users" }).click();
  await page.getByRole("button", { name: "Kamal" }).click();
  await expect(page.getByRole("heading", { name: "Kamal" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Subscription" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Staff decisions" }),
  ).toHaveCount(0);
});

test("the problems stand out among the orders, and the bell opens one", async ({
  page,
}) => {
  await signIn(page);
  const order = {
    advancePoisha: "50000",
    buyer: rina,
    createdAt: AT,
    hasProblem: true,
    id: "order-1",
    neededBy: "2027-01-03",
    number: 1042,
    quantity: 1,
    rating: null,
    seller: kamal,
    status: "READY",
    title: "Nakshi kantha",
    totalPoisha: "250000",
  };
  await answer(page, "homemade-orders?*", {
    items: [order],
    nextCursor: null,
    problems: 1,
    total: 1,
  });
  await answer(page, "homemade-orders/order-1/page", {
    ...order,
    closeReason: null,
    closedBy: null,
    fulfilment: "PICKUP",
    isReviewHidden: false,
    offerNote: null,
    payments: null,
    problemNote: "Torn on one side",
    review: null,
    steps: [{ at: AT, key: "REQUESTED" }],
    unit: "piece",
    wishes: null,
  });
  await answer(page, "inbox", {
    queues: [],
    recent: [
      {
        at: AT,
        id: "order-1",
        person: "Rina",
        title: "Nakshi kantha",
        type: "ORDER",
      },
    ],
  });
  await page.goto("/");
  await page.getByRole("button", { name: "New from the app: 1" }).click();
  await page.getByRole("dialog").getByRole("button").first().click();
  await expect(page.getByText("Torn on one side")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(
    page.getByRole("button", { name: "#1042 · Nakshi kantha" }),
  ).toBeVisible();
  await expect(page.getByText("Buyer reported a problem")).toBeVisible();
  await expect(page.getByRole("button", { name: "Problems 1" })).toBeVisible();
});

test("a review is hidden with a reason and shown again with a click", async ({
  page,
}) => {
  await signIn(page);
  let isHidden = false;
  const sent: unknown[] = [];
  await page.route("**/api/admin/ops/reviews?*", (route) =>
    route.fulfill({
      body: JSON.stringify({
        data: {
          items: [
            {
              about: kamal,
              comment: "Bad words",
              createdAt: AT,
              from: rina,
              id: "review-1",
              isHidden,
              jobId: "job-1",
              orderId: null,
              rating: 1,
              title: "Hang two fans",
            },
          ],
          nextCursor: null,
          total: 1,
        },
      }),
      contentType: "application/json",
      status: 200,
    }),
  );
  await page.route(
    "**/api/admin/ops/reviews/review-1/visibility",
    async (route) => {
      const body = route.request().postDataJSON();
      sent.push(body);
      isHidden = !body.visible;
      await route.fulfill({
        body: JSON.stringify({ data: { id: "review-1" } }),
        contentType: "application/json",
        status: 200,
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { exact: true, name: "Reviews" }).click();
  await page.getByRole("button", { exact: true, name: "Hide" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Bad words");
  await dialog
    .getByLabel("Choose a reason")
    .selectOption({ label: "Abusive or insulting words" });
  await dialog.getByRole("button", { exact: true, name: "Hide" }).click();
  await page.getByRole("button", { name: "Show again" }).click();
  await expect(
    page.getByText("Everyone can see the review again"),
  ).toBeVisible();
  expect(sent).toEqual([
    {
      reason: "রিভিউতে গালি বা অপমানজনক কথা আছে।",
      source: "work",
      visible: false,
    },
    { source: "work", visible: true },
  ]);
});

for (const [role, reads] of [
  ["MODERATOR", true],
  ["SUPPORT", false],
] as const)
  test(`${role} ${reads ? "reads" : "cannot read"} a reported chat`, async ({
    page,
  }) => {
    await signIn(page, role);
    const report = (id: string, targetType: string) => ({
      createdAt: AT,
      description: "Asked for money first",
      id,
      reasonCode: "SCAM",
      reporter: rina,
      status: "OPEN",
      subject: { ...kamal, moderationLevel: "NONE" },
      targetId: "target",
      targetType,
    });
    await answer(page, "reports?limit=100", {
      items: [
        report("report-1", "CONVERSATION"),
        report("report-2", "USER"),
        report("report-3", "MESSAGE"),
      ],
      total: 3,
    });
    await answer(page, "reports/report-1/chat", {
      items: [
        {
          body: "Can you come?",
          createdAt: AT,
          id: "1",
          isDeleted: false,
          isReporter: true,
          sender: rina,
          type: "TEXT",
        },
        {
          body: null,
          createdAt: AT,
          id: "2",
          isDeleted: true,
          isReporter: false,
          sender: kamal,
          type: "TEXT",
        },
        {
          body: "private/key.jpg",
          createdAt: AT,
          id: "3",
          isDeleted: false,
          isReporter: false,
          sender: kamal,
          type: "IMAGE",
        },
      ],
      reportedAt: AT,
      reporter: rina,
      subject: kamal,
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Safety reports" }).click();
    await expect(page.getByText("Asked for money first").first()).toBeVisible();
    const open = page.getByRole("button", { name: "Read the chat" });
    // A report about a person has no chat to read.
    await expect(open).toHaveCount(reads ? 2 : 0);
    if (!reads) return;
    await open.first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Can you come?");
    await expect(dialog).toContainText("Taken back by the writer");
    await expect(dialog).toContainText("A photo");
    await expect(dialog).not.toContainText("private/key.jpg");
  });
