import { test, expect, type Page } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated, waitForHydration } from "./fixtures/hydrate";

// Create a group (auto-navigates to its detail) and add one offline member.
async function setupGroupWithMember(page: Page, label = "Expenses") {
  await gotoHydrated(page, "/groups");
  await page.getByTestId("create-group-trigger").click();
  await page.getByTestId("group-name-input").fill(uniqueName(label));
  await page.getByTestId("create-group-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);
  await waitForHydration(page);

  await page.getByTestId("open-members").click();
  await page.getByTestId("add-member-name").fill("Offline Alice");
  await page.getByTestId("add-member-submit").click();
  // Only inside the sheet's list: the "Offline Alice added" toast has the name too.
  const panel = page.getByTestId("people-panel");
  await expect(panel.getByRole("listitem").filter({ hasText: "Offline Alice" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Closing goes back in history; wait for it before the next navigation.
  await expect(panel).toHaveCount(0);
}

// The split row of one member. The API returns members in no fixed order, so a
// row is found by name, never by position. The sheet calls people by first name.
function splitAmount(page: Page, member: RegExp) {
  return page
    .getByTestId("add-sheet")
    .getByRole("listitem", { name: member })
    .getByTestId("split-amount");
}

// Closing the sheet leaves the group's own address behind.
async function waitForSheetToClose(page: Page) {
  await expect(page.getByTestId("add-sheet")).toHaveCount(0);
  await page.waitForURL(/\/groups\/[^/?]+$/);
}

async function openAddSheet(page: Page) {
  await page.getByTestId("add-expense").click();
  await page.waitForURL(/\?add=1$/);
}

async function addExpense(page: Page, description: string, amount: string) {
  await openAddSheet(page);
  await page.getByTestId("expense-amount").fill(amount);
  await page.getByTestId("expense-description").fill(description);
  await page.getByTestId("expense-submit").click();
  await waitForSheetToClose(page);
}

async function openExpense(page: Page) {
  await page.getByTestId("expense-edit-link").first().click();
  await page.waitForURL(/\?edit=[^&]+$/);
}

test("add expense (even split) shows up in the group", async ({ page }) => {
  await setupGroupWithMember(page);
  await addExpense(page, "Cena", "20");
  await expect(page.getByText("Cena").first()).toBeVisible({ timeout: 10_000 });
});

test("add from a screen that is not a group asks where it goes", async ({ page }) => {
  await setupGroupWithMember(page, "FromWallet");
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  await gotoHydrated(page, "/wallet");

  await openAddSheet(page);
  await page.getByTestId("add-sheet").getByRole("button", { name, exact: true }).click();
  await page.getByTestId("expense-amount").fill("12");
  await page.getByTestId("expense-description").fill("FromWallet");
  await page.getByTestId("expense-submit").click();

  await waitForSheetToClose(page);
  await expect(page.getByText("FromWallet").first()).toBeVisible({ timeout: 10_000 });
});

test("edit an expense updates its amount", async ({ page }) => {
  await setupGroupWithMember(page, "EditExpense");
  await addExpense(page, "EditMe", "20");
  await expect(page.getByText("EditMe").first()).toBeVisible({ timeout: 10_000 });

  await openExpense(page);
  await page.getByTestId("expense-amount").fill("30");
  await page.getByTestId("expense-submit").click();

  await waitForSheetToClose(page);
  await expect(
    page
      .getByRole("main")
      .getByText(/30[.,]00/)
      .first(),
  ).toBeVisible({ timeout: 10_000 });
});

test("delete an expense removes it from the group", async ({ page }) => {
  await setupGroupWithMember(page, "DeleteExpense");
  await addExpense(page, "DeleteMe", "25");
  await expect(page.getByText("DeleteMe").first()).toBeVisible({ timeout: 10_000 });

  await openExpense(page);
  await page.getByTestId("expense-delete-trigger").click();
  await page.getByTestId("expense-delete-confirm").click();

  await waitForSheetToClose(page);
  await expect(page.getByText("DeleteMe")).toHaveCount(0, { timeout: 10_000 });
});

test("by-amount split applies custom shares", async ({ page }) => {
  await setupGroupWithMember(page, "SplitExpense");

  await openAddSheet(page);
  await page.getByTestId("expense-amount").fill("20");
  await page.getByTestId("expense-description").fill("Mixed");

  // Switch to "by amount" and give an uneven 5 / 15 split.
  await page.getByTestId("split-mode").click();
  await page.getByTestId("split-mode-amounts").click();
  // The new member's row arrives with a refetch, so wait for both.
  await expect(page.getByTestId("split-amount")).toHaveCount(2);
  await splitAmount(page, /^You$/).fill("5");
  await splitAmount(page, /^Offline/).fill("15");
  await page.getByTestId("expense-submit").click();
  await waitForSheetToClose(page);

  // A 5/15 split (not the even 10/10) means Alice owes 15.00.
  await expect(page.getByTestId("debt-row")).toContainText(/15[.,]00/, { timeout: 10_000 });
});

test("the old new and edit addresses open the sheet", async ({ page }) => {
  await setupGroupWithMember(page, "OldLinks");
  const group = new URL(page.url()).pathname;

  await gotoHydrated(page, `${group}/expenses/new`);
  await page.waitForURL(/\?add=1$/);
  await page.getByTestId("expense-amount").fill("8");
  await page.getByTestId("expense-description").fill("OldAddress");
  await page.getByTestId("expense-submit").click();
  await waitForSheetToClose(page);

  const link = page.getByTestId("expense-edit-link").first();
  const id = new URL((await link.getAttribute("href"))!, page.url()).searchParams.get("edit")!;
  await gotoHydrated(page, `${group}/expenses/${id}/edit`);

  await page.waitForURL(/\?edit=[^&]+$/);
  await expect(page.getByTestId("expense-description")).toHaveValue("OldAddress");
  await page.keyboard.press("Escape");
  await waitForSheetToClose(page);
});
