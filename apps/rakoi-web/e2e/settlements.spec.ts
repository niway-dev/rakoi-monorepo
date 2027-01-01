import { test, expect, type Page } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated, waitForHydration } from "./fixtures/hydrate";

// Create a group, add a member, and log an expense the current user paid for
// (so the member owes them half) — leaving an outstanding debt to settle.
async function setupGroupWithDebt(page: Page, amount = "20") {
  await gotoHydrated(page, "/groups");
  await page.getByTestId("create-group-trigger").click();
  await page.getByTestId("group-name-input").fill(uniqueName("Settle"));
  await page.getByTestId("create-group-submit").click();
  await page.waitForURL(/\/groups\/[^/]+$/);
  await waitForHydration(page);

  await page.getByTestId("open-members").click();
  await page.getByTestId("add-member-name").fill("Offline Bob");
  await page.getByTestId("add-member-submit").click();
  // Only inside the sheet's list: the "Offline Bob added" toast has the name too.
  const panel = page.getByTestId("people-panel");
  await expect(panel.getByRole("listitem").filter({ hasText: "Offline Bob" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Closing goes back in history; wait for it before the next navigation.
  await expect(panel).toHaveCount(0);

  await page.getByTestId("add-expense").click();
  await page.waitForURL(/\?add=1$/);
  await page.getByTestId("expense-amount").fill(amount);
  await page.getByTestId("expense-description").fill("Cena");
  await page.getByTestId("expense-submit").click();
  await expect(page.getByTestId("add-sheet")).toHaveCount(0);
  await page.waitForURL(/\/groups\/[^/?]+$/);
}

test("recording a settlement clears the outstanding debt", async ({ page }) => {
  await setupGroupWithDebt(page);

  // Creditor marking it paid auto-confirms it.
  await page.getByTestId("settle-trigger").first().click();
  await page.getByTestId("pay-method-cash").click();
  await page.getByTestId("settle-confirm").click();

  // Once settled, there is no outstanding debt to act on.
  await expect(page.getByTestId("settle-trigger")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByText("Everyone is settled up.")).toBeVisible();
});

test("a partial payment leaves the debt open", async ({ page }) => {
  await setupGroupWithDebt(page); // Bob owes 10.00

  await page.getByTestId("settle-trigger").first().click();
  // Pay less than the full amount owed.
  await page.getByTestId("settle-amount").fill("5");
  await page.getByTestId("pay-method-cash").click();
  await page.getByTestId("settle-confirm").click();

  // Debt is reduced but not cleared — the settle action is still available.
  await expect(page.getByTestId("debt-row")).toContainText("S/ 5.00", { timeout: 10_000 });
  await expect(page.getByTestId("settle-trigger")).toBeVisible();
});
