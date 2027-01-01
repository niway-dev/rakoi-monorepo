import { test, expect } from "@playwright/test";
import { gotoHydrated } from "./fixtures/hydrate";

// Smoke test: the app sidebar routes between the main sections.
// Runs with the shared storage state from auth.setup.ts.

test("sidebar navigates between the wallet, the inbox and groups", async ({ page }) => {
  await gotoHydrated(page, "/groups");
  await expect(page).toHaveURL(/\/groups/);

  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: /my wallet/i }).click();
  await expect(page).toHaveURL(/\/wallet/);

  await nav.getByRole("link", { name: /inbox/i }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();

  await nav.getByRole("link", { name: /my wallet/i }).click();
  await expect(page).toHaveURL(/\/wallet/);
  await page.getByRole("link", { name: "Rakoi" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
});

test("the sidebar renders the create-group entry point", async ({ page }) => {
  await gotoHydrated(page, "/groups");
  await expect(page.getByTestId("create-group-trigger")).toBeVisible();
});

test("the old friends address opens the friends sheet", async ({ page }) => {
  await gotoHydrated(page, "/friends");
  await expect(page).toHaveURL(/\/inbox\?friends=list/);
  await expect(page.getByRole("dialog", { name: /friends/i })).toBeVisible();
});

test("the old notifications address opens the inbox", async ({ page }) => {
  await gotoHydrated(page, "/notifications");
  await expect(page).toHaveURL(/\/inbox$/);
});
