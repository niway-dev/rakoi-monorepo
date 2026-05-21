import type { Page } from "@playwright/test";

// Navigate and wait until React has hydrated (the root sets body[data-hydrated]
// after mount). Without this, interacting during the hydration gap can trigger
// a native form submit instead of the React handler.
export async function gotoHydrated(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForSelector("body[data-hydrated]", { timeout: 30_000 });
}

export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForSelector("body[data-hydrated]", { timeout: 30_000 });
}
