import { expect, test, type Page } from "@playwright/test";

const V2 = "/progression/v2/";

const title = (page: Page) => page.locator(".s-title");
const mini = (page: Page) => page.locator(".mini");
const library = (page: Page) => page.getByRole("dialog", { name: "Library" });
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

interface SavedSection {
  id: string;
  name: string;
  bars: number;
  chords: unknown[];
  drums: Record<string, number[]>;
  parts: { bass: unknown[] };
  overrides: { meter?: unknown };
}

/** The open item's sections, as saved on this device. */
async function savedSections(page: Page): Promise<SavedSection[]> {
  return page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem("progression-v2-library") ?? "{}");
    return store.items.find((it: { id: string }) => it.id === store.currentItemId).doc.sections;
  });
}
const section = async (page: Page, name: string) =>
  (await savedSections(page)).find((s) => s.name === name)!;

/** Opens the studio's section editor on a song section's card. */
async function openEditor(page: Page, name: string) {
  await card(page, name)
    .getByRole("button", { name: `Edit ${name}` })
    .click();
  await expect(page.getByRole("button", { name: `Settings for ${name}` })).toBeVisible();
}

/** The 12-bar blues in composer: a song item, open in the studio. */
async function composeBlues(page: Page) {
  await page.goto(V2);
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Open in composer" }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
    "12-bar blues (song)",
  );
}

test("v2 editor - new song: add a section, draw a chord, a kick and a bass note, hear it", async ({
  page,
}) => {
  await page.goto(V2);
  await title(page).click();
  await library(page).getByRole("button", { name: "+ New song" }).click();
  await page.getByRole("button", { name: "+ Section" }).click();
  await openEditor(page, "Section 2");

  await page.getByRole("button", { name: "Draw a chord at bar 1", exact: true }).click();
  await expect(page.getByRole("group", { name: "Chord keypad" })).toBeVisible();
  await page.getByRole("button", { name: "kick at bar 1", exact: true }).click();
  await page.getByRole("button", { name: "Draw a bass note at bar 1", exact: true }).click();
  await expect(page.getByRole("group", { name: "Bass note", exact: true })).toBeVisible();

  const s = await section(page, "Section 2");
  expect(s.chords).toHaveLength(1);
  expect(s.drums.kick).toEqual([0]);
  expect(s.parts.bass).toHaveLength(1);

  // It loops while it's open: play, and the mini player shows the chord.
  await mini(page).getByRole("button", { name: "Play" }).click();
  await expect(mini(page).getByRole("status")).toContainText("C");
  await expect(mini(page).getByRole("status")).toContainText("Section 2 (looping)");
  await expect(page.locator(".g-head")).toBeVisible();
  await mini(page).getByRole("button", { name: "Stop" }).click();
});

test("v2 editor - start the drums over from another groove; the bass is unchanged", async ({
  page,
}) => {
  await composeBlues(page);
  await openEditor(page, "A");
  await expect(page.locator(".g-grp").first()).toContainText("from Rock simple");
  const before = await section(page, "A");

  await page.getByRole("button", { name: "Start the drums over from a groove" }).click();
  const picker = page.getByRole("dialog", { name: "Start over · A" });
  await picker.getByRole("button", { name: "Funk busy" }).click();
  await picker.getByRole("button", { name: "Close" }).click();

  const after = await section(page, "A");
  expect(after.drums).not.toEqual(before.drums);
  expect(after.parts).toEqual(before.parts);
  expect(after.chords).toEqual(before.chords);
  await expect(page.locator(".g-grp").first()).toContainText("from Funk busy");
});

test("v2 editor - the section's meter to 3/4, after the confirm", async ({ page }) => {
  await composeBlues(page);
  await openEditor(page, "A");
  await page.getByRole("button", { name: "Settings for A" }).click();
  await page
    .getByRole("dialog", { name: "Settings · A" })
    .getByRole("button", { name: /Meter/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "Meter · A" });
  await sheet.getByRole("button", { name: "3/4" }).click();
  const confirm = sheet.getByRole("group", { name: "Confirm meter" });
  await expect(confirm).toContainText(/3\/4 drops .* in “A”/);
  await confirm.getByRole("button", { name: "Change to 3/4" }).click();
  await sheet.getByRole("button", { name: "Close" }).click();

  await expect(page.locator(".ed-head")).toContainText("12 bars · 3/4");
  expect((await section(page, "A")).overrides.meter).toEqual({ beatsPerBar: 3, beatUnit: 4 });
});

test("v2 editor - undo steps back over the editor's edits", async ({ page }) => {
  await composeBlues(page);
  await openEditor(page, "A");
  const undo = page.getByRole("button", { name: "↶ Undo" });
  await expect(undo).toBeDisabled();
  const before = await section(page, "A");

  const clap = page.getByRole("button", { name: /^\+ more:/ });
  await clap.click();
  await page.getByRole("button", { name: "clap at bar 1", exact: true }).click();
  expect((await section(page, "A")).drums.clap).toEqual([0]);

  await undo.click();
  expect((await section(page, "A")).drums).toEqual(before.drums);
  await expect(undo).toBeDisabled();
});

test("v2 editor - Done returns to the studio and the whole song", async ({ page }) => {
  await composeBlues(page);
  await openEditor(page, "A");
  await mini(page).getByRole("button", { name: "Play" }).click();
  await expect(mini(page).getByRole("status")).toContainText("A (looping)");

  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeVisible();
  await expect(mini(page).getByRole("status")).not.toContainText("(looping)");
  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Back to the song")).toHaveCount(0);
  await page.getByRole("button", { name: "Stop" }).click();
});

test("v2 editor - start the drums over on a section you wrote: the bass stays your own", async ({
  page,
}) => {
  await page.goto(V2);
  await title(page).click();
  await library(page).getByRole("button", { name: "+ New song" }).click();
  await openEditor(page, "A");
  await page.getByRole("button", { name: "Draw a chord at bar 1", exact: true }).click();
  await page.getByRole("button", { name: "Draw a bass note at bar 1", exact: true }).click();
  const bass = page.locator(".g-grp").nth(1);
  await expect(bass).toContainText("your own");

  await page.getByRole("button", { name: "Start the drums over from a groove" }).click();
  const picker = page.getByRole("dialog", { name: "Start over · A" });
  await picker.getByRole("button", { name: "Funk busy" }).click();
  await picker.getByRole("button", { name: "Close" }).click();

  await expect(page.locator(".g-grp").first()).toContainText("from Funk busy");
  await expect(bass).toContainText("your own");
  await expect(bass).not.toContainText("edited");
  expect((await section(page, "A")).parts.bass).toHaveLength(1);
});

test("v2 editor - a bar with no chord shows as a gap on the song's card", async ({ page }) => {
  await page.goto(V2);
  await title(page).click();
  await library(page).getByRole("button", { name: "+ New song" }).click();
  await openEditor(page, "A");
  await page.getByRole("button", { name: "Draw a chord at bar 2", exact: true }).click();
  await mini(page).getByRole("button", { name: "Done" }).click();

  const tokens = card(page, "A").locator(".tok");
  await expect(tokens).toHaveCount(3);
  await expect(tokens.nth(0)).toHaveAccessibleName("No chord, 1 bar");
  await expect(tokens.nth(1)).toHaveAccessibleName("I C");
  await expect(tokens.nth(2)).toHaveAccessibleName("No chord, 2 bars");
});
