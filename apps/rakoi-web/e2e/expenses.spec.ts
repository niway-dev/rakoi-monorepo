import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated, waitForHydration } from "./fixtures/hydrate";

test("add expense (even split) shows up in the group", async ({ page }) => {
  const groupName = uniqueName("Expenses");

  // Create a group (auto-navigates to the group detail page).
  await gotoHydrated(page, "/groups");
  await page.getByTestId("create-group-trigger").click();
  await page.getByTestId("group-name-input").fill(groupName);
  await page.getByTestId("create-group-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);
  await waitForHydration(page);

  // Add an offline member via the members drawer.
  await page.getByTestId("open-members").click();
  await page.getByTestId("add-member-name").fill("Offline Alice");
  await page.getByTestId("add-member-submit").click();
  await expect(page.getByText("Offline Alice")).toBeVisible();
  await page.keyboard.press("Escape");

  // Add an expense.
  await page.getByTestId("add-expense").click();
  await page.waitForURL(/\/expenses\/new$/);
  await waitForHydration(page);
  await page.getByTestId("expense-amount").fill("20");
  await page.getByTestId("expense-description").fill("Cena");
  await page.getByTestId("expense-submit").click();

  // Back on the group detail, the expense is listed.
  await page.waitForURL(/\/groups\/[^/]+$/);
  await expect(page.getByText("Cena").first()).toBeVisible({ timeout: 10_000 });
});
