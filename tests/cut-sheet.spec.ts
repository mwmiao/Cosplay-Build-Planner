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

test("project summary with a budget stays short enough to show the parts", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  // Sorts after "Suspendee", see above.
  await register(page, newUser("Tailor"));
  await page.goto("/projects/new");
  await page.getByLabel("Character name").fill("Short summary");
  await page.getByText("More details (optional)").click();
  await page.getByLabel("Budget").fill("200");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Short summary", level: 1 })).toBeVisible();
  const projectId = new URL(page.url()).pathname.split("/")[2]!;
  await addPart(page, projectId, "Chest armour");

  const guide = page.getByTestId("project-guide");
  if (await guide.count()) {
    await guide.getByRole("button", { name: "Skip this" }).click();
    await expect(guide).toHaveCount(0);
  }
  await page.evaluate(() => window.scrollTo(0, 0));

  const summary = page.getByRole("group", { name: "Summary" });
  for (const label of ["Paid", "Planned", "Budget left", "Under budget", "Start", "Parts done"]) {
    await expect(summary).toContainText(label);
  }
  const row = await page.locator("#parts .sheet-row").first().boundingBox();
  expect(row!.y).toBeLessThan(660);

  // Nothing overflows on the narrowest phones.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("sticky create bar meets the bottom of its card on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Sorts after "Suspendee", see above.
  await register(page, newUser("Tailor"));
  await page.goto("/projects/new");
  const bar = page.locator(".sticky-actions");
  const card = page.locator(".card", { has: bar });
  // Scrolled to the end, so the bar rests in its place in the card instead of sticking above the nav.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const barBox = (await bar.boundingBox())!;
  const cardBox = (await card.boundingBox())!;
  expect(Math.abs(barBox.y + barBox.height - (cardBox.y + cardBox.height))).toBeLessThanOrEqual(2);
});

test("event filters start folded away and arrive open on a filtered address", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Sorts after "Suspendee", see above.
  await register(page, newUser("Tailor"));
  await page.goto("/events");
  const byType = page.getByRole("group", { name: "Filter by type" });
  const filters = page.getByText("Filters", { exact: true });
  await expect(filters).toBeVisible();
  await expect(byType).toBeHidden();
  await filters.click();
  await expect(byType).toBeVisible();

  await page.goto("/events?type=gaming");
  await expect(byType).toBeVisible();
});

test("guest banner is a slim strip", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.78.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  await page.goto("/login");
  await page.getByRole("button", { name: "Try without an account" }).click();
  await expect(page).toHaveURL(/\/projects\?welcome=guest/, { timeout: 30_000 });
  const banner = page.getByTestId("guest-banner");
  await expect(banner).toBeVisible();
  expect((await banner.boundingBox())!.height).toBeLessThan(70);

  // Nothing overflows on the narrowest phones.
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/events");
  await expect(banner).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("projects header fits narrow phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  // Sorts after "Suspendee", see above.
  await register(page, newUser("Tailor"));
  for (const path of ["/projects", "/projects?view=archived"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }

  // At ordinary phone widths the heading and the buttons stay on one row.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/projects");
  const heading = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  const button = (await page.locator("main header").getByRole("link", { name: "New project" }).boundingBox())!;
  expect(button.y).toBeLessThan(heading.y + heading.height);
  expect(heading.y).toBeLessThan(button.y + button.height);
});

test("a project without a picture shows fabric swatches", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Sorts after "Suspendee", see above.
  await register(page, newUser("Tailor"));
  // A long unbroken name must not widen the two-column grid.
  const projectId = await createProject(page, "Swatchlessunbrokencharactername".repeat(2));
  await page.goto("/projects");
  const list = page.getByTestId("projects-list");
  await expect(list).toHaveAttribute("data-layout", "grid");
  await expect(list.locator("img")).toHaveCount(0);
  await expect(list.locator("[data-swatch]")).toHaveCount(1);

  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.goto(`/projects/${projectId}`);
  await expect(page.getByRole("link", { name: "Main picture", exact: true })).toHaveAttribute("href", `/projects/${projectId}/edit#cover`);
});
