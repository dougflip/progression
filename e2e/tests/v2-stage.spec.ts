import { expect, test, type Page } from "@playwright/test";

const V2 = "/progression/v2/";

const play = (page: Page) => page.getByRole("button", { name: "Play" });
const pause = (page: Page) => page.getByRole("button", { name: "Pause" });
const stop = (page: Page) => page.getByRole("button", { name: "Stop" });
const sounding = (page: Page) => page.locator(".tile.cur");

async function openSettings(page: Page, tab: "Practice" | "Mix" | "App") {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("tab", { name: new RegExp(tab) }).click();
}
const closeSheet = (page: Page) => page.getByRole("button", { name: "Close" }).click();

async function loadStarter(page: Page, title: string) {
  await page.locator(".s-title").click();
  await page
    .getByRole("dialog", { name: "Library" })
    .getByRole("list", { name: "Starters" })
    .getByRole("button", { name: title })
    .click();
  const replace = page.getByRole("button", { name: "Replace" });
  if (await replace.isVisible()) await replace.click();
}

test("v2 stage - first run opens a starter in Scratch, and it plays", async ({ page }) => {
  await page.goto(V2);
  await expect(page.locator(".s-title")).toContainText("12-bar blues");
  await expect(page.getByRole("button", { name: "Change key" })).toHaveText("C");

  await play(page).click();
  await expect(pause(page)).toBeVisible();
  await expect(sounding(page)).toHaveCount(1);
});

test("v2 stage - play, pause, resume, stop", async ({ page }) => {
  await page.goto(V2);
  await play(page).click();
  await expect(sounding(page)).toHaveCount(1);

  await pause(page).click();
  await expect(page.getByRole("status")).toContainText("Paused");
  await expect(page.locator(".tile.jump")).not.toHaveCount(0);
  await expect(sounding(page)).toHaveCount(0);

  await play(page).click();
  await expect(sounding(page)).toHaveCount(1);
  await expect(page.getByRole("status")).not.toContainText("Paused");

  await stop(page).click();
  await expect(play(page)).toBeVisible();
  await expect(stop(page)).toBeDisabled();
  await expect(sounding(page)).toHaveCount(0);
});

test("v2 stage - tap a section in the SONG road to queue a jump", async ({ page }) => {
  await page.goto(V2);
  await loadStarter(page, "Otherside");
  await expect(page.locator(".s-title")).toContainText("Otherside");

  await play(page).click();
  await expect(sounding(page)).toHaveCount(1);
  const bridge = page.locator(".s-road button", { hasText: "Bridge" }).first();
  await bridge.click();
  await expect(bridge).toHaveClass(/\bq\b/);
  await bridge.click(); // tap again cancels
  await expect(bridge).not.toHaveClass(/\bq\b/);
});

test("v2 stage - a cycle shows the KEY strip", async ({ page }) => {
  await page.goto(V2);
  await expect(page.locator(".keystrip")).toHaveCount(0);

  await openSettings(page, "Practice");
  await page
    .getByRole("group", { name: "Cycle keys" })
    .getByRole("button", { name: "4ths" })
    .click();
  await closeSheet(page);

  await expect(page.locator(".keystrip button")).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Settings" })).toHaveClass(/lit/);
});

test("v2 stage - a mute and a level survive a reload", async ({ page }) => {
  await page.goto(V2);
  await openSettings(page, "Mix");
  await page.getByRole("button", { name: "Mute Drums" }).click();
  await page.getByRole("slider", { name: "Chords level" }).fill("30");
  await closeSheet(page);

  await page.reload();
  await openSettings(page, "Mix");
  await expect(page.getByRole("button", { name: "Mute Drums" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("slider", { name: "Chords level" })).toHaveValue("30");
});

test("v2 stage - changing the key is saved", async ({ page }) => {
  await page.goto(V2);
  await page.getByRole("button", { name: "Change key" }).click();
  await page
    .getByRole("group", { name: "Key" })
    .getByRole("button", { name: "G", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Change key" })).toHaveText("G");
  await page.reload();
  await expect(page.getByRole("button", { name: "Change key" })).toHaveText("G");
});

/** The page's background colour. */
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("v2 stage - the light theme is saved and every screen uses it", async ({ page }) => {
  await page.goto(V2);
  const dark = await background(page);
  await openSettings(page, "App");
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await closeSheet(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const light = await background(page);
  expect(light).not.toBe(dark);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  // The studio and the section editor are drawn on the same light background.
  await page.getByRole("button", { name: "Edit" }).click();
  expect(await background(page)).toBe(light);
  await page.getByRole("button", { name: "Open in composer" }).click();
  await page.getByRole("button", { name: "Edit A" }).click();
  await expect(page.getByRole("button", { name: "Settings for A" })).toBeVisible();
  expect(await background(page)).toBe(light);
});

test("v2 stage - no screen is wider than the window", async ({ page }) => {
  const fits = async (where: string) =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      where,
    ).toBe(true);
  await page.goto(V2);
  await fits("stage");
  await page.locator(".s-title").click();
  await fits("library");
  await closeSheet(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await fits("settings");
  await closeSheet(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await fits("studio");
  await page.locator(".tok").first().click();
  await fits("keypad");
  await page
    .getByRole("group", { name: "Chord keypad" })
    .getByRole("button", { name: "Close" })
    .click();
  await page.getByRole("button", { name: "Open in composer" }).click();
  await page.getByRole("button", { name: "Edit A" }).click();
  await fits("section editor");
});
