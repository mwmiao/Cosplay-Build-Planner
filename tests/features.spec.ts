import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import { parseJsonLd, parseViralAgenda, robotsAllows } from "../src/lib/events/parse";
import { PNG, asNewPerson, createProject, makeAdmin, newUser, register } from "./helpers";

/** Uploads images through the real upload route (same as the forms). */
async function upload(page: Page, projectId: string, fields: Record<string, string>, count = 1) {
  const res = await page.request.post(`/api/projects/${projectId}/references`, {
    multipart: {
      ...fields,
      ...Object.fromEntries(
        Array.from({ length: count }, (_, i) => [`images${i ? `_${i}` : ""}`, { name: `img${i}.png`, mimeType: "image/png", buffer: PNG }]),
      ),
    },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);
  return res.headers().location ?? "";
}

/** Part edit page URL of the first part named `name`. */
async function addPart(page: Page, projectId: string, name: string) {
  await page.goto(`/projects/${projectId}/parts/new`);
  await page.getByLabel("Part name").fill(name);
  await page.getByRole("button", { name: "Add part", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}`));
}

test("start date: validation, shown on the project, sorting and grid/list views", async ({ page }) => {
  await register(page, newUser("Dates"));
  await page.goto("/projects/new");
  await page.getByLabel("Character name").fill("Zelda");
  await page.getByText("More details (optional)").click();
  await page.getByLabel("Start date").fill("2027-03-10");
  await page.getByLabel("Deadline").fill("2027-03-01");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("The deadline can't be before the start date.")).toBeVisible();
  await page.getByLabel("Deadline").fill("2027-06-01");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Zelda", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Summary")).toContainText("10 Mar 2027");
  await expect(page.getByLabel("Summary")).toContainText(/Starts in \d+ days/);

  await createProject(page, "Aloy");
  await page.goto("/projects");
  const names = () => page.getByTestId("projects-list").locator("h2").allTextContents();
  await page.getByTestId("sort-select").selectOption("name");
  await expect(page).toHaveURL(/sort=name/);
  expect(await names()).toEqual(["Aloy", "Zelda"]);

  await page.getByRole("button", { name: "Grid" }).click();
  await expect(page.getByTestId("projects-list")).toHaveAttribute("data-layout", "grid");
  // The choice is remembered without the URL.
  await page.goto("/projects");
  await expect(page.getByTestId("projects-list")).toHaveAttribute("data-layout", "grid");
  expect(await names()).toEqual(["Aloy", "Zelda"]);
});

test("main picture is uploaded on purpose; references never replace it", async ({ page }) => {
  await register(page, newUser("Cover"));
  const projectId = await createProject(page, "Cover test");

  // A reference image no longer becomes the project's picture.
  await upload(page, projectId, { caption: "Ref" });
  await page.goto("/projects");
  await expect(page.getByTestId("projects-list").locator("img")).toHaveCount(0);

  await page.goto(`/projects/${projectId}/edit`);
  await page.getByLabel("Image").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Upload main picture" }).click();
  await expect(page.getByText("Main picture saved.")).toBeVisible();
  await expect(page.getByTestId("cover-preview")).toBeVisible();

  await page.goto("/projects");
  await expect(page.getByTestId("projects-list").locator("img")).toHaveCount(1);
  await page.goto(`/projects/${projectId}`);
  await page.getByTestId("project-cover").click();
  await expect(page.getByTestId("lightbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("lightbox")).toHaveCount(0);

  // Replacing keeps exactly one; removing clears it.
  await upload(page, projectId, { kind: "cover" });
  const exported = await (await page.request.get(`/api/export/projects/${projectId}/json`)).json();
  expect(exported.references.filter((r: { kind: string }) => r.kind === "cover")).toHaveLength(1);
  await page.goto(`/projects/${projectId}/edit`);
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove main picture" }).click();
  await expect(page.getByTestId("cover-preview")).toHaveCount(0);
});

test("thumbnails keep the whole picture; the owner chooses which part stays in view", async ({ page }) => {
  await register(page, newUser("Uncropped"));
  const projectId = await createProject(page, "Focus test");
  const tall = await sharp({ create: { width: 300, height: 900, channels: 3, background: "#7a3d73" } }).png().toBuffer();
  const res = await page.request.post(`/api/projects/${projectId}/references`, {
    multipart: { kind: "cover", images: { name: "tall.png", mimeType: "image/png", buffer: tall } },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);

  await page.goto("/projects");
  const listed = page.getByTestId("projects-list").locator("img");
  await expect(listed).toHaveCSS("object-position", "50% 30%");
  const thumb = await (await page.request.get((await listed.getAttribute("src"))!)).body();
  const size = await sharp(thumb).metadata();
  expect([size.width, size.height]).toEqual([300, 900]);

  await page.goto(`/projects/${projectId}/edit`);
  // A tap on the whole picture moves the point; the sliders follow.
  await page.waitForLoadState("networkidle"); // the full picture has loaded and the picker is interactive
  const picture = page.getByTestId("focus-picture");
  await expect(picture).toBeVisible();
  const box = (await picture.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(1 / 3, 1);
  await picture.click({ position: { x: box.width * 0.25, y: box.height * 0.75 } });
  expect(Number(await page.getByLabel("Left to right").inputValue())).toBeCloseTo(25, -1);
  expect(Number(await page.getByLabel("Top to bottom").inputValue())).toBeCloseTo(75, -1);

  await page.getByLabel("Left to right").fill("50");
  await page.getByLabel("Top to bottom").fill("10");
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    page.getByRole("button", { name: "Save position" }).click(),
  ]);
  await expect(page.getByTestId("cover-preview")).toHaveCSS("object-position", "50% 10%");
  await expect(page.getByLabel("Top to bottom")).toHaveValue("10");

  await page.goto("/projects");
  await expect(listed).toHaveCSS("object-position", "50% 10%");
  await page.goto(`/projects/${projectId}`);
  await expect(page.getByTestId("project-cover")).toHaveCSS("object-position", "50% 10%");

  // The picker fits a 320px screen in Portuguese.
  await page.context().addCookies([{ name: "lang", value: "pt-PT", url: page.url() }]);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(`/projects/${projectId}/edit`);
  await expect(page.getByLabel("De cima para baixo")).toHaveValue("10");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

type Exported = { references: { kind: string; caption: string | null }[] };
const exportedImages = async (page: Page, projectId: string) =>
  ((await (await page.request.get(`/api/export/projects/${projectId}/json`)).json()) as Exported).references;

/** The main picture's thumbnail on the edit page, checked to load. */
async function coverSrc(page: Page) {
  const src = (await page.getByTestId("cover-preview").getAttribute("src"))!;
  expect((await page.request.get(src)).status()).toBe(200);
  return src;
}

test("a picture already added can become the main picture, and stays where it was", async ({ page }) => {
  await register(page, newUser("Uppicker"));
  const projectId = await createProject(page, "Pick test");
  await page.goto(`/projects/${projectId}/edit`);
  await expect(page.getByText("Or choose one you already added")).toHaveCount(0);
  await upload(page, projectId, { caption: "Helmet" });

  // From the reference's own Edit menu.
  await page.goto(`/projects/${projectId}/references`);
  const card = page.getByTestId("image-card");
  await card.getByText("Edit").click();
  await card.getByRole("button", { name: "Use as main picture" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/edit\\?uploaded=1#cover`));
  await expect(page.getByText("Main picture saved.")).toBeVisible();
  await expect(page.getByTestId("cover-preview")).toBeVisible();
  let images = await exportedImages(page, projectId);
  expect(images.filter((i) => i.kind === "cover")).toHaveLength(1);
  expect(images.filter((i) => i.kind === "reference")).toHaveLength(1);

  // The main picture has its own files: deleting the reference leaves it.
  const first = await coverSrc(page);
  page.on("dialog", (d) => d.accept());
  await page.goto(`/projects/${projectId}/references`);
  await card.getByText("Edit").click();
  await card.getByRole("button", { name: "Delete image" }).click();
  await expect(card).toHaveCount(0);
  expect((await page.request.get(first)).status()).toBe(200);

  // From the row on the edit page; the replaced main picture's files are removed.
  await upload(page, projectId, { caption: "Visor" });
  await page.goto(`/projects/${projectId}/edit`);
  await page.getByRole("button", { name: "Use Visor as main picture" }).click();
  await expect(page.getByText("Main picture saved.")).toBeVisible();
  await expect(page.getByTestId("cover-preview")).not.toHaveAttribute("src", first);
  const second = await coverSrc(page);
  expect((await page.request.get(first)).status()).toBe(404);
  images = await exportedImages(page, projectId);
  expect(images.filter((i) => i.kind === "cover")).toHaveLength(1);
  expect(images.filter((i) => i.kind === "reference")).toHaveLength(1);

  // A source whose file is gone changes nothing and leaves no half-made copy.
  const folder = path.join("./data/playwright-uploads", projectId);
  await upload(page, projectId, { caption: "Broken" });
  await page.goto(`/projects/${projectId}/references`);
  const broken = card.filter({ hasText: "Broken" });
  const thumb = (await broken.locator("img").getAttribute("src"))!;
  rmSync(path.join(folder, thumb.split("/").pop()!));
  const files = readdirSync(folder).sort();
  await broken.getByText("Edit").click();
  await broken.getByRole("button", { name: "Use as main picture" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "couldn't be saved." })).toBeVisible();
  expect(await coverSrc(page)).toBe(second);
  expect(readdirSync(folder).sort()).toEqual(files);

  // On a 320px screen in Portuguese the row scrolls inside itself.
  await upload(page, projectId, { caption: "More" }, 5);
  await page.context().addCookies([{ name: "lang", value: "pt-PT", url: page.url() }]);
  await page.setViewportSize({ width: 320, height: 720 });
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.goto(`/projects/${projectId}/edit`);
  await expect(page.getByText("Ou escolha uma já adicionada")).toBeVisible();
  const row = page.getByTestId("cover-pick");
  expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  const box = (await row.getByRole("button", { name: "Usar Visor como imagem principal" }).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(88);
  expect(box.width / box.height).toBeCloseTo(4 / 5, 1);
  expect(await pageWidth()).toBeLessThanOrEqual(320);
  await page.goto(`/projects/${projectId}/references`);
  await card.first().getByText("Editar").click();
  await expect(card.first().getByRole("button", { name: "Usar como imagem principal" })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(320);
});

test("on a published project, making a private photo the main picture asks first", async ({ page }) => {
  await register(page, newUser("Uppublisher"));
  const projectId = await createProject(page, `Pick public ${Date.now()}`);
  await addPart(page, projectId, "Gauntlet");
  await page.locator("#parts").getByRole("link", { name: /Gauntlet/ }).first().click();
  await page.waitForURL(/\/parts\/c[a-z0-9]+\/edit/);
  const partUrl = page.url().split("#")[0]!;
  const partId = partUrl.split("/parts/")[1]!.split("/")[0]!;
  await upload(page, projectId, { kind: "part", partId, caption: "Workbench" });
  await upload(page, projectId, { kind: "progress", caption: "Primer" });
  await upload(page, projectId, { caption: "Poster" });
  await upload(page, projectId, { kind: "cover" });

  await page.goto(`/projects/${projectId}/publish`);
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Published to the Community.").first()).toBeVisible();

  await page.goto(`/projects/${projectId}/edit`);
  const before = await coverSrc(page);
  // References first, then progress, then part photos.
  const row = page.getByTestId("cover-pick").getByRole("button");
  await expect(row).toHaveCount(3);
  for (const [i, name] of ["Poster", "Primer", "Workbench"].entries()) {
    await expect(row.nth(i)).toHaveAttribute("aria-label", `Use ${name} as main picture`);
  }

  const asked: string[] = [];
  page.on("dialog", (d) => {
    asked.push(d.message());
    return d.dismiss();
  });
  const warning = "This project is published. The main picture is public. Continue?";
  // The question is asked by the page's script, so wait for it before pressing.
  const open = async (url: string) => {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  };
  // Part photo, from its Edit menu.
  await open(partUrl);
  const card = page.getByTestId("image-card");
  await card.getByText("Edit").click();
  await card.getByRole("button", { name: "Use as main picture" }).click();
  await expect.poll(() => asked).toEqual([warning]);
  // Progress photo (the timeline is not shown publicly), from its Edit menu.
  await open(`/projects/${projectId}`);
  const photo = page.getByTestId("timeline-item");
  await photo.getByText("Edit").click();
  await photo.getByRole("button", { name: "Use as main picture" }).click();
  await expect.poll(() => asked).toEqual([warning, warning]);
  // Both again from the row on the edit page.
  await open(`/projects/${projectId}/edit`);
  await page.getByRole("button", { name: "Use Primer as main picture" }).click();
  await page.getByRole("button", { name: "Use Workbench as main picture" }).click();
  await expect.poll(() => asked.length).toBe(4);
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(await coverSrc(page)).toBe(before);

  // A reference is public already, so it doesn't ask.
  await page.getByRole("button", { name: "Use Poster as main picture" }).click();
  await expect(page.getByText("Main picture saved.")).toBeVisible();
  expect(asked).toHaveLength(4);
  const afterPoster = await coverSrc(page);
  expect(afterPoster).not.toBe(before);

  // Saying yes goes ahead.
  page.removeAllListeners("dialog");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Use Workbench as main picture" }).click();
  await expect(page.getByTestId("cover-preview")).not.toHaveAttribute("src", afterPoster);
  expect((await exportedImages(page, projectId)).filter((i) => i.kind === "cover")).toHaveLength(1);
});

test("a guest's picked main picture stays readable", async ({ page }) => {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.78.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Try without an account" }).click();
  await expect(page).toHaveURL(/\/projects\?welcome=guest/, { timeout: 30_000 });
  const projectId = await createProject(page, "Guest pick");
  await upload(page, projectId, { caption: "Mask" });

  await page.goto(`/projects/${projectId}/edit`);
  await page.getByRole("button", { name: "Use Mask as main picture" }).click();
  await expect(page.getByText("Main picture saved.")).toBeVisible();
  const src = await coverSrc(page);
  expect(src).toMatch(/\.thumb\.enc$/);
  const full = await page.request.get(src.replace(".thumb.enc", ".enc"));
  expect(full.status()).toBe(200);
  expect((await sharp(await full.body()).metadata()).format).toBe("png");
  await expect.poll(() => page.getByTestId("cover-preview").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  const files = readdirSync(path.join("./data/playwright-uploads", projectId));
  expect(files).toHaveLength(4);
  expect(files.every((f) => f.endsWith(".enc"))).toBe(true);
});

test("chosen pictures can be reviewed, removed, dropped and pasted before uploading", async ({ page }) => {
  await register(page, newUser("Uppreview"));
  const projectId = await createProject(page, "Preview test");
  await page.goto(`/projects/${projectId}/references`);
  await page.waitForLoadState("networkidle");
  const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
  const input = page.getByLabel("Images");
  const count = page.getByTestId("files-chosen");
  const picks = page.getByTestId("pick");

  await input.setInputFiles([png("one.png"), png("two.png")]);
  await expect(picks).toHaveCount(2);
  await expect(count).toHaveText("2 images chosen");
  await page.getByRole("button", { name: "Remove one.png" }).click();
  await expect(count).toHaveText("1 image chosen");
  // Choosing again adds to the selection.
  await input.setInputFiles(png("three.png"));
  await expect(picks).toHaveCount(2);
  await expect(count).toHaveText("2 images chosen");

  // A failed upload keeps the selection.
  await page.route("**/api/projects/*/references", (route) => route.abort());
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText("The upload didn't finish.")).toBeVisible();
  await expect(picks).toHaveCount(2);
  await page.unroute("**/api/projects/*/references");
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page).toHaveURL(/uploaded=2/, { timeout: 30_000 });
  await expect(page.getByTestId("image-card")).toHaveCount(2);

  // A file the server would refuse is explained and does not block the others.
  await page.waitForLoadState("networkidle");
  await page.getByText("Add images", { exact: true }).click();
  await input.setInputFiles([png("good.png"), { name: "phone.heic", mimeType: "", buffer: PNG }]);
  await expect(page.getByTestId("files-rejected")).toContainText("phone.heic: Unsupported image format. iPhone HEIC photos");
  await expect(count).toHaveText("1 image chosen");

  // Dropped and pasted pictures join the same selection.
  const transfer = await page.evaluateHandle((bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], "dropped.png", { type: "image/png" }));
    return data;
  }, [...PNG]);
  await page.getByTestId("drop-zone").dispatchEvent("drop", { dataTransfer: transfer });
  await expect(count).toHaveText("2 images chosen");
  await page.getByPlaceholder("e.g. Back of the armor").evaluate((el, bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], "pasted.png", { type: "image/png" }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, [...PNG]);
  await expect(count).toHaveText("3 images chosen");

  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page).toHaveURL(/uploaded=3/, { timeout: 30_000 });
  await expect(page.getByTestId("image-card")).toHaveCount(5);
});

test("a second upload from the address the first one landed on reloads the page", async ({ page }) => {
  await register(page, newUser("Upagain"));
  const projectId = await createProject(page, "Upload again");
  await page.goto(`/projects/${projectId}/edit`);
  await page.waitForLoadState("networkidle");
  const choose = () => page.locator("input[name=images]").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG });
  await choose();
  await page.getByRole("button", { name: "Upload main picture" }).click();
  await expect(page).toHaveURL(/uploaded=1#cover/, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  const first = await coverSrc(page);

  await choose();
  await page.getByRole("button", { name: "Replace main picture" }).click();
  await expect(page.getByTestId("cover-preview")).not.toHaveAttribute("src", first, { timeout: 30_000 });
  await expect(page.getByTestId("upload-progress")).toHaveCount(0);
  await expect(page.getByTestId("files-chosen")).toHaveText("Nothing chosen");
  await expect(page).toHaveURL(/uploaded=1#cover/);
});

test("part photos, in-app viewer and manual order for parts and images", async ({ page, browser }) => {
  await register(page, newUser("Parts"));
  const projectId = await createProject(page, "Order test");
  for (const name of ["Wig", "Armour", "Sword"]) await addPart(page, projectId, name);

  // Reorder parts: move "Sword" to the top with the arrow buttons.
  await page.goto(`/projects/${projectId}`);
  await page.getByRole("link", { name: "Reorder" }).click();
  await page.getByRole("button", { name: "Move up: Sword" }).click();
  await page.getByRole("button", { name: "Move up: Sword" }).click();
  await expect(page.getByText("Order saved")).toBeVisible();
  await page.goto(`/projects/${projectId}`);
  const partNames = await page.locator("#parts li .font-medium").allTextContents();
  expect(partNames.map((n) => n.trim())).toEqual(["Sword", "Wig", "Armour"]);

  // Photos for one part.
  await page.locator("#parts").getByRole("link", { name: /Wig/ }).first().click();
  await page.waitForURL(/\/parts\/c[a-z0-9]+\/edit/);
  const editUrl = page.url().split("#")[0]!;
  const partId = editUrl.split("/parts/")[1]!.split("/")[0]!;
  const location = await upload(page, projectId, { kind: "part", partId, caption: "First" });
  expect(location).toContain(`/parts/${partId}/edit`);
  await upload(page, projectId, { kind: "part", partId, caption: "Second" });
  await page.goto(editUrl);
  const cards = page.getByTestId("image-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("First");

  // Viewer opens inside the app and browses between photos.
  await cards.first().getByRole("button", { name: /View image/ }).click();
  const viewer = page.getByTestId("lightbox");
  await expect(viewer).toContainText("First");
  await expect(viewer).toContainText("1 of 2");
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toContainText("Second");
  // Keyboard focus stays inside the open viewer, forwards and backwards.
  const focusInViewer = () => page.evaluate(() => !!document.activeElement?.closest('[data-testid="lightbox"]'));
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await focusInViewer(), `Tab ${i + 1}`).toBe(true);
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await focusInViewer(), `Shift+Tab ${i + 1}`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  // ...and goes back to the photo that opened it.
  await expect(cards.first().getByRole("button", { name: /View image/ })).toBeFocused();

  // Reorder photos.
  await page.getByRole("link", { name: "Reorder" }).click();
  await page.getByRole("button", { name: "Move up: Second" }).click();
  await expect(page.getByText("Order saved")).toBeVisible();
  await page.goto(editUrl);
  await expect(page.getByTestId("image-card").first()).toContainText("Second");

  // The part's thumbnail shows in the parts list; part photos aren't references.
  await page.goto(`/projects/${projectId}`);
  await expect(page.locator("#parts img")).toHaveCount(1);
  await page.goto(`/projects/${projectId}/references`);
  await expect(page.getByTestId("image-card")).toHaveCount(0);

  // Another user can't attach photos to this part.
  const other = await asNewPerson(browser, "10.0.5.10");
  await register(other.page, newUser("Other"));
  const res = await other.page.request.post(`/api/projects/${projectId}/references`, {
    multipart: { kind: "part", partId, images: { name: "x.png", mimeType: "image/png", buffer: PNG } },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(404);
  await other.context.close();
});

test("references can be grouped, filtered and reordered", async ({ page }) => {
  await register(page, newUser("Refs"));
  const projectId = await createProject(page, "Groups test");
  await upload(page, projectId, { caption: "Helmet front", groupName: "Armour" });
  await upload(page, projectId, { caption: "Wig colour" });
  await upload(page, projectId, { caption: "Helmet side", groupName: "Armour" });

  await page.goto(`/projects/${projectId}/references`);
  await expect(page.getByRole("heading", { name: /Armour/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Ungrouped/ })).toBeVisible();
  await page.getByRole("link", { name: "Armour (2)" }).click();
  await expect(page.getByTestId("image-card")).toHaveCount(2);

  // Reorder inside the group.
  await page.getByRole("link", { name: "Reorder" }).click();
  await page.getByRole("button", { name: "Move up: Helmet side" }).click();
  await expect(page.getByText("Order saved")).toBeVisible();
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByTestId("image-card").first()).toContainText("Helmet side");

  // Move an image to a group from its edit form.
  await page.goto(`/projects/${projectId}/references`);
  const wig = page.getByTestId("image-card").filter({ hasText: "Wig colour" });
  await wig.getByText("Edit").click();
  await wig.getByLabel("Group").fill("Wig");
  await wig.getByRole("button", { name: "Save" }).click();
  // The card moves into its new group's section.
  await expect(page.getByRole("heading", { name: /^Wig/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Wig (1)" })).toBeVisible();
});

test("Events: public list of Portuguese events; only admins add, edit and delete", async ({ page, browser }) => {
  // Visitors can read it without an account.
  const visitor = await asNewPerson(browser, "10.0.5.20");
  await visitor.page.goto("/events");
  await expect(visitor.page.getByRole("heading", { name: "Events", level: 1 })).toBeVisible();
  await visitor.page.getByRole("link", { name: "Past" }).click();
  await expect(visitor.page.getByTestId("event").filter({ hasText: "Comic Con Portugal" })).toBeVisible();
  await expect(visitor.page.getByRole("link", { name: "Add event" })).toHaveCount(0);
  await visitor.context.close();

  // A regular user can't reach the admin form.
  await register(page, newUser("Fan"));
  await page.goto("/admin/events/new");
  await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();

  const adminUser = newUser("EventAdmin");
  const admin = await asNewPerson(browser, "10.0.5.21");
  await register(admin.page, adminUser);
  makeAdmin(adminUser.email);
  await admin.page.goto("/login?next=%2Fevents");
  await admin.page.getByLabel("Email").fill(adminUser.email);
  await admin.page.getByLabel("Password").fill(adminUser.password);
  await admin.page.getByRole("button", { name: "Log in" }).click();
  await admin.page.getByRole("link", { name: "Add event" }).click();
  const name = `BragaKossai ${Date.now()}`;
  await admin.page.getByLabel("Name").fill(name);
  await admin.page.getByLabel("Start date").fill("2099-05-10");
  await admin.page.getByLabel("End date").fill("2099-05-09");
  await admin.page.getByLabel("City").fill("Braga");
  await admin.page.getByRole("button", { name: "Save event" }).click();
  await expect(admin.page.getByText("The end date can't be before the start date.")).toBeVisible();
  await admin.page.getByLabel("End date").fill("2099-05-11");
  await admin.page.getByRole("button", { name: "Save event" }).click();
  const card = admin.page.getByTestId("event").filter({ hasText: name });
  await expect(card).toContainText("Braga");

  // Everyone sees it; then the admin deletes it.
  await page.goto("/events?city=Braga");
  await expect(page.getByTestId("event").filter({ hasText: name })).toBeVisible();
  await card.getByRole("link", { name: "Edit" }).click();
  admin.page.on("dialog", (d) => d.accept());
  await admin.page.getByRole("button", { name: "Delete event" }).click();
  await expect(admin.page.getByTestId("event").filter({ hasText: name })).toHaveCount(0);
  await admin.context.close();
});

test("Events: maps button, suggestions wait for admin approval", async ({ page, browser }) => {
  // Every event with a venue opens it in Maps (a search for the venue as the organiser names it).
  await page.goto("/events");
  const aniaki = page.getByTestId("event").filter({ hasText: "Aniaki" });
  if (await aniaki.count()) {
    const href = await aniaki.getByTestId("map-link").getAttribute("href");
    expect(decodeURIComponent(href!)).toContain("ESPAV – Escola Secundária Padre António Vieira, Lisboa");
  }

  // A user suggests an event: it isn't public until approved.
  const fan = newUser("Suggester");
  await register(page, fan);
  await page.goto("/events");
  await page.getByRole("link", { name: "Suggest event" }).click();
  const name = `Mercado Teste ${Date.now()}`;
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Start date").fill("2099-03-01");
  await page.getByLabel("City").fill("Porto");
  await page.getByLabel("Venue").fill("Mercado Ferreira Borges");
  await page.getByLabel("Where did you see it?").fill("https://www.instagram.com/p/example/");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByText("An admin will check your suggestion.")).toBeVisible();
  await expect(page.getByTestId("event").filter({ hasText: name })).toHaveCount(0);

  const adminUser = newUser("Approver");
  const admin = await asNewPerson(browser, "10.0.6.30");
  await register(admin.page, adminUser);
  makeAdmin(adminUser.email);
  await admin.page.goto("/login?next=%2Fadmin%2Fevents");
  await admin.page.getByLabel("Email").fill(adminUser.email);
  await admin.page.getByLabel("Password").fill(adminUser.password);
  await admin.page.getByRole("button", { name: "Log in" }).click();
  const queued = admin.page.getByTestId("queued-event").filter({ hasText: name });
  await expect(queued).toContainText("User suggestion");
  await queued.getByRole("button", { name: "Approve" }).click();
  await expect(queued).toHaveCount(0);

  await page.goto("/events?city=Porto");
  const card = page.getByTestId("event").filter({ hasText: name });
  await expect(card).toBeVisible();
  const href = await card.getByTestId("map-link").getAttribute("href");
  expect(href).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//);
  expect(decodeURIComponent(href!)).toContain("Mercado Ferreira Borges, Porto");
  await admin.context.close();
});

test("events check: parsers and robots.txt rules", async () => {
  const va = `<ul><li id="c1" data-id="1" data-url="/pt/events/1/con" data-date-start="2099-05-02T10:00:00+01:00" data-date-end="2099-05-03T19:00:00+01:00" class="viral-item viral-event">
    <div class="viral-event-title vds-title"><a class="viral-linked" aria-label="Con &amp; Cosplay" href="/pt/events/1/con"><span>Con &amp; Cosplay</span></a></div>
    <a class="node-name" href="/pt/braga"><span class="varios node-name">Braga</span></a>
    <a class="viral-event-place" title="x" href="/pt/p/v"> <span>Altice Forum Braga</span> </a></li>
    <li id="c2" data-id="2" data-url="/pt/events/2/old" data-date-start="2020-01-01T10:00:00+01:00" class="viral-item viral-event finished"></li></ul>`;
  expect(parseViralAgenda(va, "https://www.viralagenda.com/pt/tags/cosplay")).toEqual([
    {
      key: "viralagenda:1",
      name: "Con & Cosplay",
      start: "2099-05-02",
      end: "2099-05-03",
      city: "Braga",
      venue: "Altice Forum Braga",
      url: "https://www.viralagenda.com/pt/events/1/con",
    },
  ]);
  const ld = `<script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":"Event","name":"Expo","startDate":"2099-06-01T10:00:00+00:00","location":{"@type":"Place","name":"Pavilhão","address":{"addressLocality":"Lisboa","addressCountry":"PT"}}},{"@type":"Event","name":"Abroad","startDate":"2099-06-01","location":{"address":{"addressLocality":"Madrid","addressCountry":"ES"}}}]}</script>`;
  const found = parseJsonLd(ld, "https://example.pt/");
  expect(found.map((e) => [e.name, e.city, e.venue])).toEqual([["Expo", "Lisboa", "Pavilhão"]]);
  expect(robotsAllows("User-agent: *\nDisallow: /pt/\n", "/pt/tags/cosplay")).toBe(false);
  expect(robotsAllows("User-agent: Yandex\nDisallow: /\n", "/pt/tags/cosplay")).toBe(true);
  expect(robotsAllows("", "/anything")).toBe(true);
});

test("undoing done restores the previous status and the shopping item", async ({ page }) => {
  await register(page, newUser("Undo"));
  const id = await createProject(page, "Undo Character");
  await addPart(page, id, "Undo foam");

  await page.getByRole("button", { name: "Mark Undo foam as done" }).click();
  await expect(page.getByRole("button", { name: "Mark Undo foam as not done" })).toBeVisible();

  await page.getByRole("button", { name: "Mark Undo foam as not done" }).click();
  await expect(page.getByRole("button", { name: "Mark Undo foam as done" })).toBeVisible();
  await expect(page.getByRole("list").filter({ hasText: "Undo foam" }).getByText("Needed", { exact: true }).first()).toBeVisible();

  await page.goto("/shopping");
  await expect(page.getByText("Undo foam")).toBeVisible();
});
