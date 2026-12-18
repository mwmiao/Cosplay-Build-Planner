import { expect, test } from "@playwright/test";
import { newUser, register } from "./helpers";

test("a colour theme picked in Settings persists and recolours the app", async ({ page }) => {
  // The shared test database keeps this user, and moderation.spec.ts needs "Suspendee" to stay on the first
  // page of the admin user list (sorted by name), so this name has to sort after it.
  await register(page, newUser("Tailor"));
  const html = page.locator("html");
  const newProject = page.locator("main header").getByRole("link", { name: "New project" });

  await page.goto("/settings");
  await page.getByText("Moss", { exact: true }).click();
  await expect(html).toHaveAttribute("data-palette", "moss");
  await page.reload();
  await expect(html).toHaveAttribute("data-palette", "moss");
  await expect(page.getByRole("radio", { name: "Moss" })).toBeChecked();

  await page.goto("/projects");
  await expect(newProject).toHaveCSS("background-color", "rgb(39, 102, 72)");

  await page.goto("/settings");
  await page.getByText("Studio", { exact: true }).click();
  await expect(html).toHaveAttribute("data-palette", "studio");
  await page.goto("/projects");
  await expect(newProject).toHaveCSS("background-color", "rgb(47, 74, 168)");
});
