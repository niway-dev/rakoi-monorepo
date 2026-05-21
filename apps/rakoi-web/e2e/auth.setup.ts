import { test as setup, expect } from "@playwright/test";
import { uniqueEmail } from "./fixtures/unique";

const AUTH_FILE = "./e2e/.auth/user.json";

setup("authenticate", async ({ page }) => {
  const email = uniqueEmail("playwright");
  const password = "Password-123!";

  // ── Temporary diagnostics: surface why signup does not redirect in CI ──
  page.on("console", (msg) => {
    // eslint-disable-next-line no-console
    console.log(`[browser:${msg.type()}] ${msg.text()}`);
  });
  page.on("pageerror", (err) => {
    // eslint-disable-next-line no-console
    console.log(`[pageerror] ${err.message}`);
  });
  page.on("response", (res) => {
    if (res.url().includes("/api/")) {
      // eslint-disable-next-line no-console
      console.log(`[response] ${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  await page.goto("/auth/signup");
  await page.getByLabel(/name/i).fill("Playwright User");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);

  const [signupResponse] = await Promise.all([
    page
      .waitForResponse((r) => r.url().includes("/api/auth/sign-up"), { timeout: 15_000 })
      .catch(() => null),
    page.getByRole("button", { name: /sign up/i }).click(),
  ]);

  if (signupResponse) {
    const body = await signupResponse.text().catch(() => "<unreadable>");
    // eslint-disable-next-line no-console
    console.log(`[signup] status=${signupResponse.status()} body=${body}`);
  } else {
    // eslint-disable-next-line no-console
    console.log("[signup] no /api/auth/sign-up response was observed");
  }

  await expect(page).toHaveURL(/\/groups/);
  await page.context().storageState({ path: AUTH_FILE });
});
