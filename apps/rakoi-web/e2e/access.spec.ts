import { test, expect } from "@playwright/test";
import { gotoHydrated } from "./fixtures/hydrate";

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("visiting a protected route redirects to login", async ({ page }) => {
    await page.goto("/groups");
    await expect(page).toHaveURL(/\/auth\/login/);
  });
});

test("an unknown group id shows the error state, not a crash", async ({ page }) => {
  await gotoHydrated(page, "/groups/does-not-exist-123");
  // The loader's 404 surfaces the root error boundary; the in-component
  // GroupLoadError covers cases where the query returns an error without
  // throwing. Either is a graceful error state (not a blank crash).
  const errorState = page.getByTestId("error-fallback").or(page.getByTestId("group-load-error"));
  await expect(errorState.first()).toBeVisible({ timeout: 10_000 });
});
