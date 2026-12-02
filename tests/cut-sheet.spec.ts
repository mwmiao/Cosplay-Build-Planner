import { type Page, expect, test } from "@playwright/test";
import { createProject, newUser, register } from "./helpers";

async function addPart(page: Page, projectId: string, name: string) {
  await page.goto(`/projects/${projectId}/parts/new`);
  await page.getByLabel("Part name").fill(name);
  await page.getByRole("button", { name: "Add part", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}`));
  await expect(page.getByRole("button", { name: `Mark ${name} as done` })).toBeVisible();
}

test("project page puts the build parts first, grouped by what to do next", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The shared test database keeps this user, and moderation.spec.ts needs "Suspendee" to stay on the first
  // page of the admin user list (sorted by name), so this name has to sort after it.
  await register(page, newUser("Tailor"));
  const projectId = await createProject(page, "Cut sheet");
  await addPart(page, projectId, "Finished wig");
  await addPart(page, projectId, "Chest armour");
  await page.getByRole("button", { name: "Mark Finished wig as done" }).click();
  await expect(page.getByRole("button", { name: "Mark Finished wig as not done" })).toBeVisible();

  await expect(page.getByRole("region", { name: "Buy next" })).toContainText("Chest armour");
  await expect(page.getByRole("region", { name: "Finished" })).toContainText("Finished wig");

  // The first part is on the first screen of a phone.
  const guide = page.getByTestId("project-guide");
  if (await guide.count()) {
    await guide.getByRole("button", { name: "Skip this" }).click();
    await expect(guide).toHaveCount(0);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const row = await page.locator("#parts .sheet-row").first().boundingBox();
  expect(row!.y).toBeLessThan(700);

  // Filters start collapsed.
  const filters = page.locator("#parts summary", { hasText: "Filters" });
  const byStatus = page.getByRole("group", { name: "Filter by status" });
  await expect(filters).toBeVisible();
  await expect(byStatus).toBeHidden();
  await filters.click();
  await expect(byStatus).toBeVisible();

  // Nothing overflows on the narrowest phones.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
