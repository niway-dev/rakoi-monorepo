import { test, expect } from "@playwright/test";
import { gotoHydrated } from "./fixtures/hydrate";

// Smoke test: the authenticated header links route between the main sections.
// Runs with the shared storage state from auth.setup.ts.

test("header navigates between Splits (groups) and Wallet", async ({ page }) => {
  await gotoHydrated(page, "/groups");
  await expect(page).toHaveURL(/\/groups/);

  const nav = page.getByRole("navigation");
  await nav.getByRole("link", { name: /wallet/i }).click();
  await expect(page).toHaveURL(/\/wallet/);

  await nav.getByRole("link", { name: /split|group/i }).click();
  await expect(page).toHaveURL(/\/groups/);
});

test("the groups page renders the create-group entry point", async ({ page }) => {
  await gotoHydrated(page, "/groups");
  await expect(page.getByTestId("create-group-trigger")).toBeVisible();
});
