import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";

test("add expense (even split) updates balance", async ({ page }) => {
  const groupName = uniqueName("Expenses");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();
  await page.getByLabel(/group name|name/i).fill(groupName);
  await page.getByRole("button", { name: /create|save/i }).click();

  await page.getByText(groupName).first().click();
  await page
    .getByRole("button", { name: /add member|invite/i })
    .first()
    .click();
  await page.getByLabel(/name/i).fill("Offline Alice");
  await page.getByRole("button", { name: /add|save/i }).click();

  await page.getByRole("button", { name: /add expense|new expense/i }).click();
  await page.getByLabel(/description/i).fill("Cena");
  await page.getByLabel(/amount/i).fill("20");
  await page.getByRole("button", { name: /save|add/i }).click();

  await expect(page.getByText(/you are owed|you lent|owes you/i).first()).toBeVisible({
    timeout: 10_000,
  });
});
