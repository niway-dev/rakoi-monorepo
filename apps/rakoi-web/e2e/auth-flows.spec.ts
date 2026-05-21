import { test, expect } from "@playwright/test";
import { uniqueEmail } from "./fixtures/unique";
import { gotoHydrated } from "./fixtures/hydrate";

// These flows authenticate from scratch, so start from an empty (signed-out)
// storage state rather than the shared authenticated session.
test.use({ storageState: { cookies: [], origins: [] } });

test("sign-up lands on the groups page", async ({ page }) => {
  const email = uniqueEmail("signup-flow");

  await gotoHydrated(page, "/auth/signup");
  await page.getByLabel(/name/i).fill("New User");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill("Password-123!");
  await page.getByRole("button", { name: /sign up/i }).click();

  await expect(page).toHaveURL(/\/groups/);
});

test("sign-in with valid credentials lands on the groups page", async ({ page }) => {
  const email = uniqueEmail("signin-flow");
  const password = "Password-123!";

  // Register first via the sign-up UI, then sign out.
  await gotoHydrated(page, "/auth/signup");
  await page.getByLabel(/name/i).fill("Returning User");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /sign up/i }).click();
  await expect(page).toHaveURL(/\/groups/);

  await page.context().clearCookies();

  // Now sign in with the same credentials.
  await gotoHydrated(page, "/auth/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page
    .getByRole("main")
    .getByRole("button", { name: /sign in/i })
    .click();

  await expect(page).toHaveURL(/\/groups/);
});

test("sign-in with a wrong password keeps the user on the login page", async ({ page }) => {
  const email = uniqueEmail("badlogin-flow");
  const password = "Password-123!";

  await gotoHydrated(page, "/auth/signup");
  await page.getByLabel(/name/i).fill("Wrong Pass User");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /sign up/i }).click();
  await expect(page).toHaveURL(/\/groups/);

  await page.context().clearCookies();

  await gotoHydrated(page, "/auth/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page
    .getByRole("main")
    .getByRole("button", { name: /sign in/i })
    .click();

  await expect(page).toHaveURL(/\/auth\/login/);
});
