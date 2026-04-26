import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";

test("recording a settlement reduces the outstanding balance", async ({ page }) => {
  const groupName = uniqueName("Settle");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();
  await page.getByLabel(/group name|name/i).fill(groupName);
  await page.getByRole("button", { name: /create|save/i }).click();

  await page.getByText(groupName).first().click();
  await page
    .getByRole("button", { name: /add member|invite/i })
    .first()
    .click();
  await page.getByLabel(/name/i).fill("Offline Bob");
  await page.getByRole("button", { name: /add|save/i }).click();

  await page.getByRole("button", { name: /add expense|new expense/i }).click();
  await page.getByLabel(/description/i).fill("Cena");
  await page.getByLabel(/amount/i).fill("20");
  await page.getByRole("button", { name: /save|add/i }).click();

  await page
    .getByRole("button", { name: /settle|pay|record payment/i })
    .first()
    .click();
  await page.getByLabel(/amount/i).fill("10");
  await page.getByRole("button", { name: /confirm|save/i }).click();

  await expect(page.getByText(/settled|all paid|even|no debts/i).first()).toBeVisible({
    timeout: 10_000,
  });
});

test("toggles between Detailed and Optimized views and persists", async ({ page }) => {
  const groupName = uniqueName("ToggleView");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();
  await page.getByLabel(/group name|name/i).fill(groupName);
  await page.getByRole("button", { name: /create|save/i }).click();

  await page.getByText(groupName).first().click();
  await page
    .getByRole("button", { name: /add member|invite/i })
    .first()
    .click();
  await page.getByLabel(/name/i).fill("Offline Bob");
  await page.getByRole("button", { name: /add|save/i }).click();

  await page.getByRole("button", { name: /add expense|new expense/i }).click();
  await page.getByLabel(/description/i).fill("Cena");
  await page.getByLabel(/amount/i).fill("20");
  await page.getByRole("button", { name: /save|add/i }).click();

  // Switch to Optimized
  await page.getByRole("combobox", { name: /detailed|optimized/i }).click();
  await page.getByRole("option", { name: /optimized/i }).click();
  await expect(page.getByText(/optimized/i).first()).toBeVisible();

  // Reload and verify persistence
  await page.reload();
  await expect(page.getByText(/optimized/i).first()).toBeVisible();
});

test("expands a Detailed card to show the chain rows", async ({ page }) => {
  const groupName = uniqueName("ChainExpand");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();
  await page.getByLabel(/group name|name/i).fill(groupName);
  await page.getByRole("button", { name: /create|save/i }).click();

  await page.getByText(groupName).first().click();
  await page
    .getByRole("button", { name: /add member|invite/i })
    .first()
    .click();
  await page.getByLabel(/name/i).fill("Offline Bob");
  await page.getByRole("button", { name: /add|save/i }).click();

  await page.getByRole("button", { name: /add expense|new expense/i }).click();
  await page.getByLabel(/description/i).fill("Pizza Margherita");
  await page.getByLabel(/amount/i).fill("40");
  await page.getByRole("button", { name: /save|add/i }).click();

  // Click the first settlement card to expand it
  const firstCard = page.locator("[data-pair-id]").first();
  await firstCard.click();
  await expect(firstCard.getByText("Pizza Margherita")).toBeVisible();
});
