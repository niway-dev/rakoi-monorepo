import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated, waitForHydration } from "./fixtures/hydrate";

// Full functional flow: create a group, add a member, log an expense the
// current user paid for (so the member owes them), then record the settlement
// and confirm the debt is cleared. The settle button disappears once settled.
test("recording a settlement clears the outstanding debt", async ({ page }) => {
  const groupName = uniqueName("Settle");

  await gotoHydrated(page, "/groups");
  await page.getByTestId("create-group-trigger").click();
  await page.getByTestId("group-name-input").fill(groupName);
  await page.getByTestId("create-group-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);
  await waitForHydration(page);

  // Add an offline member.
  await page.getByTestId("open-members").click();
  await page.getByTestId("add-member-name").fill("Offline Bob");
  await page.getByTestId("add-member-submit").click();
  await expect(page.getByText("Offline Bob")).toBeVisible();
  await page.keyboard.press("Escape");

  // Log an expense the current user paid (Bob ends up owing half).
  await page.getByTestId("add-expense").click();
  await page.waitForURL(/\/expenses\/new$/);
  await waitForHydration(page);
  await page.getByTestId("expense-amount").fill("20");
  await page.getByTestId("expense-description").fill("Cena");
  await page.getByTestId("expense-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);

  // Record the settlement (creditor marking it paid auto-confirms it).
  await page.getByTestId("settle-trigger").first().click();
  await page.getByTestId("pay-method-cash").click();
  await page.getByTestId("settle-confirm").click();

  // Once settled, there is no outstanding debt to act on.
  await expect(page.getByTestId("settle-trigger")).toHaveCount(0, { timeout: 10_000 });
});
