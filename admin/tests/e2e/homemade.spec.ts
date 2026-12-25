import { expect, test, type Page } from "@playwright/test";

const REASON = "Agreed in the weekly review.";
const reply = (data: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({ data, meta: {} }),
});
const kind = {
  id: "k-1",
  slug: "cakes",
  nameEn: "Cakes",
  nameBn: "কেক",
  icon: "cake:brown",
  units: ["পাউন্ড", "পিস"],
  questions: [
    {
      id: "flavour",
      labelBn: "কোন ফ্লেভার?",
      labelEn: "Which flavour?",
      type: "TEXT",
      options: [],
      required: true,
    },
  ],
  isActive: true,
  sortOrder: 0,
  products: 3,
};
const product = {
  id: "p-1",
  title: "Chocolate cake",
  description: "Two pounds",
  kindBn: "কেক",
  kindEn: "Cakes",
  icon: "cake",
  areaBn: "মতিহার",
  areaEn: "Motihar",
  sellerName: "Rahima Begum",
  pricePoisha: "70000",
  unit: "পাউন্ড",
  orders: 2,
  isActive: true,
  isHidden: false,
  hiddenReason: null,
};

async function open(page: Page, tab: string) {
  const sent: Array<{ path: string; body: unknown }> = [];
  await page.route("**/api/admin/session", (route) =>
    route.fulfill(
      reply({ userId: "a", email: "admin@kaj.local", role: "ADMIN" }),
    ),
  );
  await page.route("**/api/admin/ops/**", (route) => {
    const path = new URL(route.request().url()).pathname.split("/ops/")[1]!;
    if (route.request().method() !== "GET") {
      sent.push({ path, body: route.request().postDataJSON() });
      return route.fulfill(reply({}));
    }
    const lists: Record<string, unknown[]> = {
      "homemade-kinds": [kind],
      "homemade-products": [product],
    };
    return route.fulfill(
      reply({
        items: lists[path] ?? [],
        total: 0,
        nextCursor: null,
        counts: {},
      }),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Categories and skills" }).click();
  await page.getByRole("tab", { name: tab }).click();
  return sent;
}

test("a kind gets a question with a list to choose from", async ({ page }) => {
  const sent = await open(page, "Home-made kinds");
  await expect(page.getByText("Which flavour? (required)")).toBeVisible();
  await page.getByRole("button", { name: "Edit: Cakes" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Units, with a comma between").fill("পাউন্ড, কেজি");
  await dialog.getByRole("button", { name: "Add question" }).click();
  await dialog.getByLabel("Question 2", { exact: true }).fill("কোন আকার?");
  await dialog.getByLabel("How it is answered").last().selectOption("CHOICE");
  await dialog
    .getByLabel("The list, with a comma between")
    .fill("গোল, চারকোনা, গোল");
  await dialog.getByLabel("Must be answered").last().check();
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await dialog.getByRole("button", { name: "Save kind" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([
    {
      path: "homemade-kinds/k-1",
      body: {
        slug: "cakes",
        nameEn: "Cakes",
        nameBn: "কেক",
        icon: "cake:brown",
        units: ["পাউন্ড", "কেজি"],
        questions: [
          kind.questions[0],
          {
            id: "q2",
            labelBn: "কোন আকার?",
            labelEn: "",
            type: "CHOICE",
            options: ["গোল", "চারকোনা"],
            required: true,
          },
        ],
        isActive: true,
        reason: REASON,
      },
    },
  ]);
});

test("a product is hidden with a reason", async ({ page }) => {
  const sent = await open(page, "Home-made products");
  await expect(page.getByRole("row", { name: /Chocolate cake/ })).toContainText(
    "Rahima Begum",
  );
  await page.getByRole("button", { name: "Hide content" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Required operational reason").fill(REASON);
  await dialog.getByRole("button", { name: "Hide content" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent[0]).toEqual({
    path: "content/HOMEMADE_PRODUCT/p-1/hide",
    body: { reason: REASON },
  });
});
