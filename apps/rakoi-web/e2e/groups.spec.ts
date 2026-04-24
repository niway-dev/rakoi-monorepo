import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";

test("create group appears in list", async ({ page }) => {
  const name = uniqueName("Trip");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();

  await page.getByLabel(/group name|name/i).fill(name);
  await page.getByRole("button", { name: /create|save/i }).click();

  await expect(page.getByText(name)).toBeVisible({ timeout: 10_000 });
});
