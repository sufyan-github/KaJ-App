import { expect, test, type Page } from "@playwright/test";

const REASON = "Not in the statement of today.";
const reply = (data: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({ data, meta: {} }),
});
const payment = {
  id: "pay-1",
  kind: "ADVANCE",
  status: "SUBMITTED",
  orderNumber: 1042,
  title: "Quilt",
  amountPoisha: "38000",
  paidPoisha: "38500",
  trxId: "TESTTRX001",
  isRepeated: true,
  senderNumber: "01800000001",
  buyerName: "Salma",
  sellerName: "Rahima",
  sendTo: null,
  rejectReason: null,
  sentReference: null,
  createdAt: "2026-12-26T06:00:00.000Z",
};
const due = {
  ...payment,
  id: "pay-2",
  status: "PAYOUT_DUE",
  sendTo: {
    side: "SELLER",
    bkashNumber: "01900000002",
    bankDetails: null,
    contactNumber: null,
  },
};
const problem = {
  id: "o-1",
  number: 1050,
  title: "Cake",
  totalPoisha: "70000",
  advancePoisha: "7000",
  note: "It never came",
  buyerName: "Salma",
  sellerName: "Rahima",
  problemAt: "2026-12-26T06:00:00.000Z",
};

async function open(page: Page) {
  const sent: Array<{ path: string; body: unknown }> = [];
  await page.route("**/api/admin/session", (route) =>
    route.fulfill(
      reply({ userId: "a", email: "finance@kaj.local", role: "FINANCE" }),
    ),
  );
  await page.route("**/api/admin/ops/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.split("/ops/")[1]!;
    if (route.request().method() !== "GET") {
      sent.push({ path, body: route.request().postDataJSON() });
      return route.fulfill(reply({}));
    }
    const items =
      path === "homemade-orders/problems"
        ? [problem]
        : path !== "homemade-payments"
          ? []
          : url.searchParams.get("state") === "SEND"
            ? [due]
            : [payment];
    return route.fulfill(
      reply({
        items,
        nextCursor: null,
        counts: { check: 1, send: 1, problems: 1 },
      }),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Order payments" }).click();
  return sent;
}

test("a payment is matched by its exact id, or refused with a reason", async ({
  page,
}) => {
  const sent = await open(page);
  await expect(
    page.getByText("This transaction ID was used before."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Money has come" }).click();
  await expect(page.getByRole("dialog")).toContainText("TESTTRX001");
  await page.getByRole("button", { name: "Yes, it is in the account" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Not found" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill(REASON);
  await dialog.getByRole("button", { name: "Not found" }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toEqual([
    { path: "homemade-payments/pay-1/verify", body: { trxId: "TESTTRX001" } },
    {
      path: "homemade-payments/pay-1/reject",
      body: { trxId: "TESTTRX001", reason: REASON },
    },
  ]);
});

test("what was sent on is recorded with its reference", async ({ page }) => {
  const sent = await open(page);
  await page.getByRole("button", { name: "To send 1" }).click();
  await expect(page.getByText("bKash 01900000002")).toBeVisible();
  await page.getByRole("button", { name: "I have sent it" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("SENT0001");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toEqual([
    {
      path: "homemade-payments/pay-2/sent",
      body: { to: "SELLER", reference: "SENT0001" },
    },
  ]);
});

test("staff decide a problem the two could not settle", async ({ page }) => {
  const sent = await open(page);
  await page.getByRole("button", { name: "Reported problems 1" }).click();
  await expect(page.getByText("It never came")).toBeVisible();
  await page.getByRole("button", { name: "Cancel and refund" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill(REASON);
  await dialog.getByRole("button", { name: "Cancel and refund" }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toEqual([
    {
      path: "homemade-orders/o-1/decide",
      body: { to: "BUYER", reason: REASON },
    },
  ]);
});
