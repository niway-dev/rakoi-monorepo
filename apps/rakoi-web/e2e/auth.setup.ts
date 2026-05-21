import { test as setup, expect } from "@playwright/test";
import { uniqueEmail } from "./fixtures/unique";
import { gotoHydrated } from "./fixtures/hydrate";

const AUTH_FILE = "./e2e/.auth/user.json";

setup("authenticate", async ({ page }) => {
  const email = uniqueEmail("playwright");
  const password = "Password-123!";

  await gotoHydrated(page, "/auth/signup");
  await page.getByLabel(/name/i).fill("Playwright User");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /sign up/i }).click();

  await expect(page).toHaveURL(/\/groups/);
  await page.context().storageState({ path: AUTH_FILE });
});
