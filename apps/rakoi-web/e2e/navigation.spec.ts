import { test, expect } from "@playwright/test";

// Smoke test: the authenticated header links route between the main sections.
// Runs with the shared storage state from auth.setup.ts.

test("header navigates between Splits (groups) and Wallet", async ({ page }) => {
  await page.goto("/groups");
  await expect(page).toHaveURL(/\/groups/);

  const nav = page.getByRole("navigation");
  await nav.getByRole("link", { name: /wallet/i }).click();
  await expect(page).toHaveURL(/\/wallet/);

  await nav.getByRole("link", { name: /split|group/i }).click();
  await expect(page).toHaveURL(/\/groups/);
});

test("the groups page renders the create-group entry point", async ({ page }) => {
  await page.goto("/groups");
  await expect(page.getByRole("button", { name: /create group|new group/i }).first()).toBeVisible();
});
