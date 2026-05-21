import { test, expect } from "@playwright/test";
import { gotoHydrated } from "./fixtures/hydrate";

test("logout returns to the landing page", async ({ page }) => {
  await gotoHydrated(page, "/groups");
  await page
    .getByRole("button", { name: /menu|account|user/i })
    .first()
    .click();
  await page.getByRole("menuitem", { name: /sign out|log out/i }).click();
  // useSignOut navigates to "/" (the landing page).
  await expect(page).toHaveURL(/\/$/);
});
