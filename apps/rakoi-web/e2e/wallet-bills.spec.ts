import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated } from "./fixtures/hydrate";

// Runs as the shared authenticated user — bills accumulate, so assert on
// unique bill names. Currency/category/due-day use form defaults.

async function createBill(page: import("@playwright/test").Page, name: string, amount: string) {
  await page.getByTestId("new-bill-button").click();
  await page.getByTestId("bill-name").fill(name);
  await page.getByTestId("bill-amount").fill(amount);
  await page.getByTestId("bill-submit").click();
  // The sheet closes once the bill is saved; the next step needs the screen behind it.
  await expect(page.getByTestId("add-sheet")).toBeHidden({ timeout: 10_000 });
}

test("the old address of the bills opens the recurring tab", async ({ page }) => {
  await gotoHydrated(page, "/wallet/bills");
  await expect(page).toHaveURL(/\/wallet\?tab=recurring$/);
  await expect(page.getByRole("tab", { name: "Recurring" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("create a recurring bill — it appears as a row", async ({ page }) => {
  const name = uniqueName("Netflix");
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "25");
  await expect(page.getByTestId("bill-card").filter({ hasText: name })).toBeVisible({
    timeout: 10_000,
  });
});

test("pause and reactivate a bill", async ({ page }) => {
  const name = uniqueName("ToggleBill");
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "10");

  const card = page.getByTestId("bill-card").filter({ hasText: name });
  await expect(card).toBeVisible({ timeout: 10_000 });
  const toggle = card.getByTestId("bill-toggle");
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await toggle.click();
  await expect(card.getByTestId("bill-toggle")).toHaveAttribute("aria-checked", "false");

  // The switch takes no presses until the pause is saved.
  await expect(toggle).not.toHaveAttribute("aria-readonly", "true");
  await toggle.click();
  await expect(
    page.getByTestId("bill-card").filter({ hasText: name }).getByTestId("bill-toggle"),
  ).toHaveAttribute("aria-checked", "true");
});

test("delete a bill", async ({ page }) => {
  const name = uniqueName("DeleteBill");
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "10");

  const card = page.getByTestId("bill-card").filter({ hasText: name });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await card.getByTestId("bill-edit").click();
  await page.getByTestId("bill-delete").click();
  await page.getByTestId("bill-delete-confirm").click();

  await expect(page.getByTestId("bill-card").filter({ hasText: name })).toHaveCount(0, {
    timeout: 10_000,
  });
});

test("mark a pending bill as paid creates a ledger entry", async ({ page }) => {
  const name = uniqueName("PaidBill");

  // Create an active bill...
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "12");
  await expect(page.getByTestId("bill-card").filter({ hasText: name })).toBeVisible({
    timeout: 10_000,
  });

  // ...then open the dashboard, which generates this month's pending entry.
  await gotoHydrated(page, "/wallet");
  const pending = page.getByTestId("pending-bill-row").filter({ hasText: name });
  await expect(pending).toBeVisible({ timeout: 10_000 });

  // One tap: no confirmation step.
  await pending.getByTestId("pending-mark-paid").click();

  // The pending row clears and a paid ledger entry for the bill shows up.
  await expect(pending).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId("entry-row").filter({ hasText: name })).toBeVisible({
    timeout: 10_000,
  });

  // Undo puts the bill back and takes the entry out.
  await page.getByRole("button", { name: `Undo ${name}` }).click();
  await expect(pending.getByTestId("pending-mark-paid")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("entry-row").filter({ hasText: name })).toHaveCount(0);
});

test("an amount changed for this month is the one paid", async ({ page }) => {
  const name = uniqueName("ChangedBill");
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "20");
  await expect(page.getByTestId("bill-card").filter({ hasText: name })).toBeVisible({
    timeout: 10_000,
  });

  await gotoHydrated(page, "/wallet");
  const pending = page.getByTestId("pending-bill-row").filter({ hasText: name });
  await expect(pending).toBeVisible({ timeout: 10_000 });
  await pending.getByRole("button", { name: "Change amount" }).click();
  // By name: the toast that confirms the change is a dialog too.
  const dialog = page.getByRole("dialog", { name: "Amount for this month" });
  await dialog.getByLabel("Amount").fill("23.45");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden({ timeout: 10_000 });
  await expect(pending).toContainText("23.45", { timeout: 10_000 });

  await pending.getByTestId("pending-mark-paid").click();
  await expect(page.getByTestId("entry-row").filter({ hasText: name })).toContainText("23.45", {
    timeout: 10_000,
  });
});

test("edit a bill updates its amount", async ({ page }) => {
  const name = uniqueName("EditBill");
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "25");

  const card = page.getByTestId("bill-card").filter({ hasText: name });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await card.getByTestId("bill-edit").click();
  await page.getByTestId("bill-amount").fill("40");
  await page.getByTestId("bill-submit").click();

  await expect(page.getByTestId("bill-card").filter({ hasText: name })).toContainText("40.00", {
    timeout: 10_000,
  });
});

test("skipping a pending bill does not create a ledger entry", async ({ page }) => {
  const name = uniqueName("SkipBill");
  await gotoHydrated(page, "/wallet?tab=recurring");
  await createBill(page, name, "18");
  await expect(page.getByTestId("bill-card").filter({ hasText: name })).toBeVisible({
    timeout: 10_000,
  });

  // The dashboard generates this month's pending entry; skip it.
  await gotoHydrated(page, "/wallet");
  const pending = page.getByTestId("pending-bill-row").filter({ hasText: name });
  await expect(pending).toBeVisible({ timeout: 10_000 });
  await pending.getByTestId("pending-skip").click();

  // Skipped bills are not charged — no ledger entry for it.
  const undo = page.getByRole("button", { name: `Undo ${name}` });
  await expect(undo).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("entry-row").filter({ hasText: name })).toHaveCount(0);

  // Undo asks for it again.
  await undo.click();
  await expect(pending.getByTestId("pending-mark-paid")).toBeVisible({ timeout: 10_000 });
});

test("an entry added from the recurring tab is shown on the month", async ({ page }) => {
  const name = uniqueName("FromTab");
  await gotoHydrated(page, "/wallet?tab=recurring");

  await page.getByTestId("add-expense").click();
  await page.getByTestId("entry-type-expense").click();
  await page.getByTestId("entry-description").fill(name);
  await page.getByTestId("entry-amount").fill("9");
  await page.getByTestId("entry-submit").click();

  await expect(page).toHaveURL(/\/wallet$/, { timeout: 10_000 });
  await expect(page.getByTestId("add-sheet")).toBeHidden();
  await expect(page.getByTestId("entry-row").filter({ hasText: name })).toBeVisible({
    timeout: 10_000,
  });

  // Back returns to the tab it was added from, with no sheet left behind.
  await page.goBack();
  await expect(page).toHaveURL(/\/wallet\?tab=recurring$/);
  await expect(page.getByTestId("add-sheet")).toBeHidden();
});
