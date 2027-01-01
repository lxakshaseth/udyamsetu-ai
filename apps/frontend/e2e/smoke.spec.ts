import { test, expect } from "@playwright/test";

test("public demo journey is reachable", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByText("Explore a fictional regulatory journey")).toBeVisible();
  await expect(page.getByText("Changed business facts")).toBeVisible();
});

test("workspace is reachable from dashboard", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByText("Good morning, Rajesh")).toBeVisible();
  await page.getByText("Sample Works").first().click();
  await expect(page.getByText("Conversation")).toBeVisible();
});
