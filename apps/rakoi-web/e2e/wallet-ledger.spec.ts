import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated } from "./fixtures/hydrate";

// Wallet runs as the shared authenticated user, so entries accumulate across
// tests. Always assert on unique descriptions (not counts/totals) to stay
// deterministic. Currency/category/date use form defaults. The month view shows
// every entry, so a new one is on screen however many came before it.

async function addEntry(
  page: import("@playwright/test").Page,
  opts: { type: "income" | "expense"; description: string; amount: string },
) {
  await page.getByTestId("add-expense").click();
  await page.getByTestId(`entry-type-${opts.type}`).click();
  await page.getByTestId("entry-description").fill(opts.description);
  await page.getByTestId("entry-amount").fill(opts.amount);
  await page.getByTestId("entry-submit").click();
  // The sheet closes once the entry is saved; the next step needs the screen behind it.
  await expect(page.getByTestId("add-sheet")).toBeHidden({ timeout: 10_000 });
}

test("add an income entry — it shows in the list", async ({ page }) => {
  const desc = uniqueName("Salary");
  await gotoHydrated(page, "/wallet");
  await addEntry(page, { type: "income", description: desc, amount: "1500" });
  await expect(page.getByText(desc)).toBeVisible({ timeout: 10_000 });
});

test("add an expense entry — it shows in the list", async ({ page }) => {
  const desc = uniqueName("Lunch");
  await gotoHydrated(page, "/wallet");
  await addEntry(page, { type: "expense", description: desc, amount: "30" });
  await expect(page.getByText(desc)).toBeVisible({ timeout: 10_000 });
});

test("edit a manual entry's amount", async ({ page }) => {
  const desc = uniqueName("EditMe");
  await gotoHydrated(page, "/wallet");
  await addEntry(page, { type: "expense", description: desc, amount: "10" });

  const row = page.getByTestId("entry-row").filter({ hasText: desc });
  await expect(row).toBeVisible({ timeout: 10_000 });
  // The concept opens the row's menu.
  await row.getByRole("button", { name: `Options for ${desc}` }).click();
  await page.getByTestId("entry-edit").click();

  await page.getByTestId("entry-amount").fill("37.77");
  await page.getByTestId("entry-submit").click();
  await expect(page.getByTestId("add-sheet")).toBeHidden({ timeout: 10_000 });

  // The row now reflects the new amount.
  await expect(row).toContainText("37.77", { timeout: 10_000 });
});

test("delete a manual entry", async ({ page }) => {
  const desc = uniqueName("DeleteMe");
  await gotoHydrated(page, "/wallet");
  await addEntry(page, { type: "expense", description: desc, amount: "15" });

  const row = page.getByTestId("entry-row").filter({ hasText: desc });
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.getByRole("button", { name: `Options for ${desc}` }).click();
  await page.getByTestId("entry-delete").click();
  await page.getByTestId("confirm-dialog-confirm").click();

  await expect(row).toHaveCount(0, { timeout: 10_000 });
});

test("month navigation changes the visible month", async ({ page }) => {
  await gotoHydrated(page, "/wallet");
  const label = page.getByTestId("month-label");
  // Wait for the browser's own month: the server renders the UTC one, which
  // differs for a few hours around the end of a month.
  const current = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  await expect(label).toHaveText(current);

  await page.getByTestId("month-prev").click();
  await expect(label).not.toHaveText(current);

  await page.getByTestId("month-next").click();
  await expect(label).toHaveText(current);
});

test("filters show only income or only expense entries", async ({ page }) => {
  const income = uniqueName("FilterIn");
  const expense = uniqueName("FilterOut");
  await gotoHydrated(page, "/wallet");
  await addEntry(page, { type: "income", description: income, amount: "200" });
  await addEntry(page, { type: "expense", description: expense, amount: "50" });

  await page.getByTestId("filter-income").click();
  await expect(page.getByText(income)).toBeVisible();
  await expect(page.getByText(expense)).toHaveCount(0);

  await page.getByTestId("filter-expense").click();
  await expect(page.getByText(expense)).toBeVisible();
  await expect(page.getByText(income)).toHaveCount(0);

  await page.getByTestId("filter-all").click();
  await expect(page.getByText(income)).toBeVisible();
  await expect(page.getByText(expense)).toBeVisible();
});
