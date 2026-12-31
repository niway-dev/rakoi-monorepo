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
  // Only inside the drawer: the "Offline Alice added" toast has the name too.
  await expect(
    page.locator('[data-slot="drawer-content"]').getByText("Offline Alice"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
}

// The split row of one member. The API returns members in no fixed order, so a
// row is found by name, never by position. The last match is the innermost div.
function splitAmount(page: Page, member: string) {
  const input = page.getByTestId("split-amount");
  return page
    .locator("div")
    .filter({ hasText: member, has: input })
    .last()
    .getByTestId("split-amount");
}

async function addExpense(page: Page, description: string, amount: string) {
  await page.getByTestId("add-expense").click();
  await page.waitForURL(/\/expenses\/new$/);
  await waitForHydration(page);
  await page.getByTestId("expense-amount").fill(amount);
  await page.getByTestId("expense-description").fill(description);
  await page.getByTestId("expense-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);
}

test("add expense (even split) shows up in the group", async ({ page }) => {
  await setupGroupWithMember(page);
  await addExpense(page, "Cena", "20");
  await expect(page.getByText("Cena").first()).toBeVisible({ timeout: 10_000 });
});

test("edit an expense updates its amount", async ({ page }) => {
  await setupGroupWithMember(page, "EditExpense");
  await addExpense(page, "EditMe", "20");
  await expect(page.getByText("EditMe").first()).toBeVisible({ timeout: 10_000 });

  // Open the expense's edit page from the matrix.
  await page.getByTestId("expense-edit-link").first().click();
  await page.waitForURL(/\/expenses\/[^/]+\/edit$/);
  await waitForHydration(page);
  await page.getByTestId("expense-amount").fill("30");
  await page.getByTestId("expense-submit").click();

  await page.waitForURL(/\/groups\/[^/]+$/);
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

  await page.getByTestId("expense-edit-link").first().click();
  await page.waitForURL(/\/expenses\/[^/]+\/edit$/);
  await waitForHydration(page);
  await page.getByTestId("expense-delete-trigger").click();
  await page.getByTestId("expense-delete-confirm").click();

  await page.waitForURL(/\/groups\/[^/]+$/);
  await expect(page.getByText("DeleteMe")).toHaveCount(0, { timeout: 10_000 });
});

test("by-amount split applies custom shares", async ({ page }) => {
  await setupGroupWithMember(page, "SplitExpense");

  await page.getByTestId("add-expense").click();
  await page.waitForURL(/\/expenses\/new$/);
  await waitForHydration(page);
  await page.getByTestId("expense-amount").fill("20");
  await page.getByTestId("expense-description").fill("Mixed");

  // Switch to "by amount" and give an uneven 5 / 15 split.
  await page.getByTestId("split-mode-amounts").click();
  // The new member's row arrives with a refetch, so wait for both.
  await expect(page.getByTestId("split-amount")).toHaveCount(2);
  await splitAmount(page, "You").fill("5");
  await splitAmount(page, "Offline Alice").fill("15");
  await page.getByTestId("expense-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);

  // A 5/15 split (not the even 10/10) means Alice owes 15.00.
  await page.getByTestId("open-members").click();
  // Look inside the drawer: the sidebar shows the group balance too. The legacy
  // drawer has no dialog role, so it is found by its slot.
  await expect(
    page
      .locator('[data-slot="drawer-content"]')
      .getByText(/15[.,]00/)
      .first(),
  ).toBeVisible({ timeout: 10_000 });
});
