import { test, expect } from "@playwright/test";
import { uniqueName } from "./fixtures/unique";
import { gotoHydrated } from "./fixtures/hydrate";

test("create group navigates to the new group", async ({ page }) => {
  const name = uniqueName("Trip");

  await gotoHydrated(page, "/groups");
  await page.getByTestId("create-group-trigger").click();
  await page.getByTestId("group-name-input").fill(name);
  await page.getByTestId("create-group-submit").click();

  // Creating a group navigates straight to its detail page.
  await page.waitForURL(/\/groups\/[^/]+$/);
  // The sidebar lists the name too, so look at the page itself.
  await expect(page.getByRole("main").getByText(name).first()).toBeVisible({ timeout: 10_000 });
});
