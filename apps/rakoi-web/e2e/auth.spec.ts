import { test, expect } from "@playwright/test";
import { gotoHydrated } from "./fixtures/hydrate";
import { uniqueEmail } from "./fixtures/unique";

// Signing out ends the session on the server. The shared one would go on
// working only until its cached cookie expires, ten minutes into the run.
test.use({ storageState: { cookies: [], origins: [] } });

test("logout returns to the landing page", async ({ page }) => {
  await gotoHydrated(page, "/auth/signup");
  await page.getByLabel(/name/i).fill("Leaving User");
  await page.getByLabel(/email/i).fill(uniqueEmail("logout-flow"));
  await page.getByLabel(/password/i).fill("Password-123!");
  await page.getByRole("button", { name: /sign up/i }).click();
  await expect(page).toHaveURL(/\/inbox/);

  await gotoHydrated(page, "/groups");
  await page.getByRole("button", { name: /account menu/i }).click();
  await page.getByRole("menuitem", { name: /sign out|log out/i }).click();
  // useSignOut navigates to "/" (the landing page).
  await expect(page).toHaveURL(/\/$/);
});
