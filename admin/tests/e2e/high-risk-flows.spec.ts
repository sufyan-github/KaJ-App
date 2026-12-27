import { expect, Page, test } from "@playwright/test";

const envelope = (data: unknown) => ({
  data,
  meta: { requestId: "e2e", serverTime: new Date().toISOString() },
});

async function fulfill(page: Page, path: string, data: unknown) {
  await page.route(`**/api/admin/ops/${path}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(envelope(data)),
    }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/admin/session", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        envelope({ email: "ops@kaj.test", role: "ADMIN", userId: "admin-1" }),
      ),
    }),
  );
  await fulfill(page, "dashboard", {
    counts: { users: 4, jobs: 3, stuckJobs: 1 },
    stuckJobs: [],
  });
});

test("progressive moderation requires a reason and submits only the next step", async ({
  page,
}) => {
  let requestBody: Record<string, unknown> | null = null;
  await fulfill(page, "users?limit=100", {
    total: 1,
    items: [
      {
        id: "user-1",
        name: "Worker One",
        phone: "+8801700000000",
        email: null,
        roles: ["WORKER"],
        trustLevel: "PHONE",
        status: "ACTIVE",
        moderationLevel: "NONE",
        reverificationRequired: false,
      },
    ],
  });
  await page.route(
    "**/api/admin/ops/users/user-1/moderation",
    async (route) => {
      requestBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({ id: "user-1", moderationLevel: "WARN" }),
        ),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Users" }).click();
  await page.getByRole("button", { name: "Next: Warn" }).click();
  await page
    .getByLabel("Required operational reason")
    .fill("Repeated marketplace safety violation.");
  await page.getByRole("button", { name: "Confirm Warn" }).click();
  await expect
    .poll(() => requestBody)
    .toMatchObject({
      action: "WARN",
      reason: "Repeated marketplace safety violation.",
    });
});

test("force-transition a stuck job requires target and reason", async ({
  page,
}) => {
  let requestBody: Record<string, unknown> | null = null;
  await fulfill(page, "jobs?limit=100", {
    total: 1,
    items: [
      {
        id: "job-1",
        title: "Stuck plumbing job",
        status: "CONFIRMATION_PENDING",
        isFeatured: false,
        poster: { name: "Customer" },
        applicationsCount: 2,
        assignmentsCount: 1,
        allowedTransitions: ["APPLICATIONS_OPEN", "SUSPENDED"],
      },
    ],
  });
  await page.route(
    "**/api/admin/ops/jobs/job-1/force-transition",
    async (route) => {
      requestBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({ id: "job-1", status: "APPLICATIONS_OPEN" }),
        ),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Jobs" }).click();
  await page.getByRole("button", { name: "Force transition" }).click();
  // Only the states the server allows are offered.
  await expect(page.getByLabel("Target status").locator("option")).toHaveText([
    "APPLICATIONS_OPEN",
    "SUSPENDED",
  ]);
  await page.getByLabel("Target status").selectOption("APPLICATIONS_OPEN");
  await page
    .getByLabel("Required operational reason")
    .fill("Selected worker confirmation window expired.");
  await page.getByRole("button", { name: "Apply forced transition" }).click();
  await expect
    .poll(() => requestBody)
    .toMatchObject({ toStatus: "APPLICATIONS_OPEN" });
});

test("safety report resolution enforces the next human moderation step", async ({
  page,
}) => {
  let requestBody: Record<string, unknown> | null = null;
  await fulfill(page, "reports?limit=100", {
    total: 1,
    items: [
      {
        id: "report-1",
        targetType: "USER",
        targetId: "user-1",
        reasonCode: "HARASSMENT",
        description: "Repeated abusive messages in a job conversation.",
        status: "UNDER_REVIEW",
        createdAt: new Date().toISOString(),
        reporter: { id: "reporter-1", name: "Reporter" },
        subject: {
          id: "user-1",
          name: "Reported worker",
          status: "ACTIVE",
          moderationLevel: "NONE",
          reverificationRequired: false,
        },
      },
    ],
  });
  await page.route(
    "**/api/admin/ops/reports/report-1/decision",
    async (route) => {
      requestBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({ id: "user-1", moderationLevel: "WARN" }),
        ),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Safety reports" }).click();
  await page.getByRole("button", { name: "Decide" }).click();
  await page
    .getByLabel("Required decision reason")
    .fill("Evidence supports a formal first warning.");
  await page.getByRole("button", { name: "Confirm decision" }).click();
  await expect
    .poll(() => requestBody)
    .toMatchObject({
      status: "ACTIONED",
      action: "WARN",
    });
});

test("risk signals require a human decision and never request moderation", async ({
  page,
}) => {
  let scanBody: Record<string, unknown> | null = null;
  let decisionBody: Record<string, unknown> | null = null;
  await fulfill(page, "risk/items?limit=100", {
    total: 1,
    metrics: {
      adjudicatedCount: 4,
      observedPrecisionBps: 7500,
      observedFalsePositiveRateBps: 2500,
    },
    items: [
      {
        id: "risk-1",
        score: 55,
        severity: "MEDIUM",
        signals: [{ type: "DUPLICATE_DEVICE", score: 55, evidence: {} }],
        status: "UNDER_REVIEW",
        lastDetectedAt: new Date().toISOString(),
        subject: {
          id: "user-1",
          name: "Observed worker",
          status: "ACTIVE",
          moderationLevel: "NONE",
        },
      },
    ],
  });
  await page.route("**/api/admin/ops/risk/scan", async (route) => {
    scanBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        envelope({ detectedAccounts: 1, automaticActions: 0 }),
      ),
    });
  });
  await page.route(
    "**/api/admin/ops/risk/items/risk-1/decision",
    async (route) => {
      decisionBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            id: "risk-1",
            status: "ESCALATED",
            automaticModerationAction: null,
          }),
        ),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Risk review" }).click();
  await expect(page.getByText("75.0%")).toBeVisible();
  await page.getByRole("button", { name: "Run reviewed scan" }).click();
  await page
    .getByLabel("Required operational reason")
    .fill("Daily operations review of deterministic risk signals.");
  await page.getByRole("button", { name: "Run scan" }).click();
  await expect
    .poll(() => scanBody)
    .toMatchObject({
      reason: "Daily operations review of deterministic risk signals.",
    });
  await page.getByRole("button", { name: "Decide" }).click();
  await page
    .getByLabel("Required decision reason")
    .fill("Shared device evidence needs separate moderation review.");
  await page.getByRole("button", { name: "Confirm risk decision" }).click();
  await expect
    .poll(() => decisionBody)
    .toEqual({
      status: "ESCALATED",
      reason: "Shared device evidence needs separate moderation review.",
    });
  expect(decisionBody).not.toHaveProperty("action");
});

const identityRequest = {
  id: "verification-1",
  kind: "IDENTITY",
  status: "PENDING",
  createdAt: "2026-12-27T12:00:00.000Z",
  user: { name: "Worker One", trustLevel: "PHONE" },
  documents: [
    { id: "nid", kind: "IDENTITY", mime: "image/webp", side: "NID" },
    { id: "selfie", kind: "IDENTITY", mime: "image/webp", side: "SELFIE" },
  ],
};
async function decisions(page: Page) {
  const sent: unknown[] = [];
  await fulfill(page, "verification-requests?limit=100", {
    items: [identityRequest],
  });
  await page.route(
    "**/api/admin/ops/verification-requests/verification-1/decision",
    async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope({ id: "verification-1" })),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Verification" }).click();
  return sent;
}

test("approving takes one click, beside both photos", async ({ page }) => {
  for (const id of ["nid", "selfie"])
    await fulfill(page, `verification-documents/${id}`, {
      downloadUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
      mime: "image/gif",
      watermark: "ops@kaj.test",
    });
  const sent = await decisions(page);
  await page.getByRole("button", { name: "See NID and selfie" }).click();
  const papers = page.getByRole("dialog");
  await expect(papers.getByRole("img", { name: "NID" })).toBeVisible();
  await expect(papers.getByRole("img", { name: "Selfie" })).toBeVisible();
  await papers.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("status")).toContainText("Approved: Worker One");
  expect(sent).toEqual([{ status: "APPROVED" }]);
});

test("rejecting asks why: from a list, or written under Other", async ({
  page,
}) => {
  const sent = await decisions(page);
  const dialog = page.getByRole("dialog");
  const reject = async () => {
    await page.getByRole("button", { name: "Reject" }).click();
    await dialog.getByRole("button", { name: "Reject" }).click();
    // Nothing goes out before a reason is chosen.
    await expect(dialog).toBeVisible();
  };
  await reject();
  await dialog
    .getByLabel("Choose a reason")
    .selectOption({ label: "The selfie and the NID do not match" });
  await dialog.getByRole("button", { name: "Reject" }).click();
  await expect(dialog).toHaveCount(0);

  await reject();
  await dialog
    .getByLabel("Choose a reason")
    .selectOption({ label: "Other (write it)" });
  await dialog.getByLabel("Write the reason").fill("  Send the front side. ");
  await dialog.getByRole("button", { name: "Reject" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([
    // The person reads Bangla, whatever language the console is in.
    { reason: expect.stringContaining("সেলফির"), status: "REJECTED" },
    { reason: "Send the front side.", status: "REJECTED" },
  ]);
});

test("the dashboard and the menu say what waits, and the bell what came", async ({
  page,
}) => {
  await fulfill(page, "inbox", {
    queues: [
      { key: "identity", count: 2, oldestAt: "2026-12-27T12:00:00.000Z" },
      { key: "reports", count: 0, oldestAt: null },
    ],
    recent: [
      {
        at: "2026-12-27T12:00:00.000Z",
        id: "job-1",
        person: "Rina",
        title: "Fix the tap",
        type: "JOB",
      },
    ],
  });
  await fulfill(page, "verification-requests?limit=100", { items: [] });
  await page.goto("/");
  // An empty queue is not listed.
  await expect(page.locator(".waiting-list button")).toHaveCount(1);
  await page.getByRole("button", { name: "New from the app: 1" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Rina posted a job: Fix the tap",
  );
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "New from the app: 0" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /NID and selfie/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Verification" }),
  ).toBeVisible();
});

test("a skill waits for the person's NID before it can be approved", async ({
  page,
}) => {
  const waiting = (id: string, trustLevel: string) => ({
    id,
    kind: "SKILL",
    status: "PENDING",
    createdAt: "2026-12-27T12:00:00.000Z",
    user: { name: id, trustLevel },
    documents: [],
  });
  await fulfill(page, "verification-requests?limit=100", {
    items: [waiting("Unchecked", "PHONE"), waiting("Checked", "IDENTITY")],
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Verification" }).click();
  const unchecked = page.getByRole("row", { name: /Unchecked/ });
  await expect(unchecked.getByText("Approve the NID first")).toBeVisible();
  await expect(
    unchecked.getByRole("button", { name: "Approve" }),
  ).toBeDisabled();
  await expect(unchecked.getByRole("button", { name: "Reject" })).toBeEnabled();
  await expect(
    page
      .getByRole("row", { name: /^Checked/ })
      .getByRole("button", { name: "Approve" }),
  ).toBeEnabled();
});

test("resolve dispute captures resolution, refund and final job state", async ({
  page,
}) => {
  let requestBody: Record<string, unknown> | null = null;
  await fulfill(page, "disputes?limit=100", {
    items: [
      {
        id: "dispute-1",
        reason_code: "WORK_NOT_COMPLETE",
        description: "Work stopped early",
        status: "UNDER_REVIEW",
        evidence: [{}],
        job: { title: "House painting" },
      },
    ],
  });
  await page.route(
    "**/api/admin/ops/disputes/dispute-1/resolve",
    async (route) => {
      requestBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope({ id: "dispute-1", status: "RESOLVED" })),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Disputes" }).click();
  await page.getByRole("button", { name: "Resolve" }).click();
  await page
    .getByLabel("Resolution")
    .fill("Customer and worker agreed to close the job.");
  await page
    .getByLabel("Decision reason")
    .fill("Evidence confirms partial completion and cash refund.");
  await page.getByLabel("Cash refund to record (BDT)").fill("50");
  await page.getByRole("button", { name: "Confirm resolution" }).click();
  await expect
    .poll(() => requestBody)
    .toMatchObject({ refundPoisha: 5000, jobStatus: "COMPLETED" });
});

test("a platform fee change needs a reason, a tick and shows the diff", async ({
  page,
}) => {
  let requestBody: Record<string, unknown> | null = null;
  const value = {
    feeBps: 800,
    minFeePoisha: 0,
    maxFeePoisha: null,
    payer: "worker",
    currency: "BDT",
  };
  await fulfill(page, "config", {
    items: [
      { key: "platform.fees", value, updatedAt: "2026-09-02T00:00:00.000Z" },
    ],
    revisions: [],
  });
  await page.route("**/api/admin/ops/config/platform.fees", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        envelope({ key: "platform.fees", revisionId: "revision-1" }),
      ),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Fees and rules" }).click();
  await page.getByRole("button", { name: "Edit: Platform fee" }).click();
  const save = page.getByRole("button", { name: "Save change" });
  const fee = page.getByLabel("Fee (%)", { exact: true });
  await fee.fill("101");
  await expect(page.getByText("Allowed: 0 – 100")).toBeVisible();
  await fee.fill("9");
  await expect(
    page.getByRole("region", { name: "What will change" }),
  ).toContainText("8 % → 9 %");
  await page
    .getByLabel("Required operational reason")
    .fill("Fee change agreed in the weekly review.");
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox").check();
  await save.click();
  await expect
    .poll(() => requestBody)
    .toMatchObject({
      confirm: true,
      expectedUpdatedAt: "2026-09-02T00:00:00.000Z",
      value: { ...value, feeBps: 900 },
    });
});

test("notification dry-run previews audience without sending", async ({
  page,
}) => {
  let dryRunCalls = 0;
  await page.route(
    "**/api/admin/ops/notifications/campaign/dry-run",
    async (route) => {
      dryRunCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            audienceCount: 42,
            preview: {
              title: "KAAJ update",
              body: "A marketplace update is available.",
            },
          }),
        ),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Notifications" }).click();
  await page.getByRole("button", { name: "Run dry-run" }).click();
  await expect(
    page.getByText("42 recipients match this segment"),
  ).toBeVisible();
  expect(dryRunCalls).toBe(1);
});

test("campaign send asks for confirmation and shows batch progress", async ({
  page,
}) => {
  let sendBody: Record<string, unknown> | null = null;
  let campaigns: unknown[] = [];
  await page.route(
    "**/api/admin/ops/notifications/campaigns?limit=20",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope({ items: campaigns, nextCursor: null })),
      }),
  );
  await fulfill(page, "notifications/campaign/dry-run", {
    audienceCount: 250,
    preview: { title: "KAAJ update", body: "Update" },
  });
  await page.route(
    "**/api/admin/ops/notifications/campaign/send",
    async (route) => {
      sendBody = route.request().postDataJSON();
      campaigns = [
        {
          id: "c-1",
          name: "Pilot update",
          title: "KAAJ update",
          audienceCount: 250,
          sentCount: 100,
          throttlePerMinute: 100,
          status: "SENDING",
          createdBy: "ops@kaj.test",
          createdAt: new Date().toISOString(),
          completedAt: null,
        },
      ];
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            id: "c-1",
            audienceCount: 250,
            sentCount: 100,
            status: "SENDING",
          }),
        ),
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByText("Nothing to show")).toBeVisible();
  await page.getByRole("button", { name: "Run dry-run" }).click();
  await page.getByRole("button", { name: "Send campaign" }).click();
  // Nothing is sent until the operator confirms the audience size.
  await expect(page.getByRole("dialog")).toContainText("250 people");
  expect(sendBody).toBeNull();
  await expect(
    page.getByRole("button", { name: "Confirm send" }),
  ).toBeDisabled();
  await page
    .getByRole("dialog")
    .getByLabel("Required operational reason")
    .fill("Monthly update to all active users.");
  await page.getByRole("button", { name: "Confirm send" }).click();
  await expect
    .poll(() => sendBody)
    .toMatchObject({
      name: "Pilot update",
      throttlePerMinute: 100,
      reason: "Monthly update to all active users.",
    });
  await expect(page.getByText("Sent to 100 of 250")).toBeVisible();
  await expect(page.getByText("100 / 250")).toBeVisible();
  await expect(page.getByText("Sending", { exact: true })).toBeVisible();
});

test("audit trail filters, shows details and exports CSV", async ({ page }) => {
  const requested: string[] = [];
  let exported: string | null = null;
  await page.route("**/api/admin/ops/audit-logs?*", (route) => {
    requested.push(new URL(route.request().url()).search);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        envelope({
          nextCursor: null,
          items: [
            {
              id: "log-1",
              action: "ADMIN_STAFF_ROLE_CHANGED",
              entity: "ADMIN_STAFF",
              entity_id: "staff-2",
              created_at: "2026-11-19T08:00:00.000Z",
              ip: "203.0.113.5",
              ua: "Chrome",
              before_json: { role: "MODERATOR" },
              after_json: { role: "SUPPORT" },
              actor: { email: "ops@kaj.test" },
            },
          ],
        }),
      ),
    });
  });
  await page.route("**/api/admin/ops/audit-logs/export?*", (route) => {
    exported = new URL(route.request().url()).search;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        envelope({
          filename: "kaaj-audit.csv",
          rowCount: 1,
          truncated: false,
          csv: "created_at,action\r\n",
        }),
      ),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Audit trail" }).click();
  await expect(page.getByText("ADMIN_STAFF_ROLE_CHANGED")).toBeVisible();
  expect(requested[0]).toContain("changesOnly=true");
  await page.getByLabel("Action").fill("admin_staff_role_changed");
  await page.getByLabel("Actor email").fill("ops@kaj.test");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect
    .poll(() => requested.at(-1))
    .toContain("action=ADMIN_STAFF_ROLE_CHANGED");
  expect(requested.at(-1)).toContain("actorEmail=ops%40kaj.test");
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText('"role": "SUPPORT"');
  await expect(page.getByRole("dialog")).toContainText("203.0.113.5");
  await page.getByRole("button", { name: "Close dialog" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("kaaj-audit.csv");
  expect(exported).toContain("action=ADMIN_STAFF_ROLE_CHANGED");
  await expect(page.getByText("Exported 1 rows.")).toBeVisible();
});

test("users: search and status filter reach the API, load more appends", async ({
  page,
}) => {
  const requested: string[] = [];
  const user = (id: string, name: string) => ({
    id,
    name,
    phone: "+8801700000000",
    email: null,
    roles: ["WORKER"],
    trustLevel: "PHONE",
    status: "ACTIVE",
    moderationLevel: "NONE",
    reverificationRequired: false,
  });
  await page.route("**/api/admin/ops/users?*", (route) => {
    const url = new URL(route.request().url());
    requested.push(url.search);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        envelope(
          url.searchParams.get("cursor")
            ? { total: 2, items: [user("u-2", "Second")], nextCursor: null }
            : { total: 2, items: [user("u-1", "First")], nextCursor: "u-1" },
        ),
      ),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Users" }).click();
  await expect(page.getByText("Showing 1 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByText("Second")).toBeVisible();
  await page.getByRole("searchbox").fill("rahim");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Status").selectOption("SUSPENDED");
  await expect.poll(() => requested.at(-1)).toContain("status=SUSPENDED");
  expect(requested.at(-1)).toContain("search=rahim");
});
