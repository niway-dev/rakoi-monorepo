import { test, expect } from "@playwright/test";

test("logout returns to sign-in page", async ({ page }) => {
  await page.goto("/groups");
  await page
    .getByRole("button", { name: /menu|account|user/i })
    .first()
    .click();
  await page.getByRole("menuitem", { name: /sign out|log out/i }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in|\/auth\/login/);
});
