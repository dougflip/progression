import { expect, test, type Page } from "@playwright/test";

const V2 = "/progression/v2/";

const title = (page: Page) => page.locator(".s-title");
const mini = (page: Page) => page.locator(".mini");
const songRow = (page: Page) => page.locator(".st-song");
const library = (page: Page) => page.getByRole("dialog", { name: "Library" });

/** The open item's doc, as saved on this device. */
async function savedDoc(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem("progression-v2-library") ?? "{}");
    return store.items.find((it: { id: string }) => it.id === store.currentItemId).doc;
  });
}

async function openStudio(page: Page) {
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(mini(page)).toBeVisible();
}

/** Keep Scratch under a name from the studio, so the open item can be renamed in place. */
async function keepScratch(page: Page, name: string) {
  const field = page.getByRole("textbox", { name: "Name to keep it as" });
  await field.fill(name);
  await page.getByRole("button", { name: "Keep", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(name);
}

test("v2 studio - ✎ opens it while playing, the mini player follows, Done returns", async ({
  page,
}) => {
  await page.goto(V2);
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".tile.cur")).toHaveCount(1);

  await openStudio(page);
  await expect(mini(page).getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(mini(page).getByRole("status")).toContainText(/bar \d+ → /);

  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".tile.cur")).toHaveCount(1); // still playing
  await page.getByRole("button", { name: "Stop" }).click();
});

test("v2 studio - change the drum groove only; the bass is unchanged", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  const bassBefore = await songRow(page)
    .getByRole("button", { name: /🎸 Bass ·/ })
    .innerText();
  const before = await savedDoc(page);

  await songRow(page)
    .getByRole("button", { name: /🥁 Drums ·/ })
    .click();
  const picker = page.getByRole("dialog", { name: "Grooves" });
  await expect(picker.getByRole("tab", { name: "🥁 Drums" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await picker.getByRole("button", { name: "Funk busy" }).click();
  await expect(picker.getByRole("button", { name: "Funk busy" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await picker.getByRole("button", { name: "Close" }).click();

  await expect(songRow(page).getByRole("button", { name: /🥁 Drums ·/ })).toHaveText(
    "🥁 Drums · Funk busy ▾",
  );
  await expect(songRow(page).getByRole("button", { name: /🎸 Bass ·/ })).toHaveText(bassBefore);

  const after = await savedDoc(page);
  expect(after.style).toEqual({ kind: "builtin", id: "funk" });
  expect(after.drums).toBe("busy");
  expect(after.bass).toBe(before.bass);
  expect(after.bassStyle).toEqual(before.bassStyle ?? before.style);

  // The stage names both styles now.
  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(title(page)).toContainText("Funk / ");
});

test("v2 studio - change the chord sound", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  await songRow(page)
    .getByRole("button", { name: /Chord sound/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "🎹 Chord sound" });
  await sheet.getByRole("button", { name: /^Piano/ }).click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(songRow(page).getByRole("button", { name: "Chord sound: Piano" })).toBeVisible();
  expect((await savedDoc(page)).instruments).toMatchObject({
    chords: { kind: "builtin", id: "piano-v1" },
  });
});

test("v2 studio - rename, then reload", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  await keepScratch(page, "Kept jam");

  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("Renamed jam");
  await name.press("Enter");
  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(title(page)).toContainText("Renamed jam");

  await page.reload();
  await expect(title(page)).toContainText("Renamed jam");
  await title(page).click();
  await expect(library(page).getByRole("list", { name: "Yours" })).toContainText("Renamed jam");
});

test("v2 studio - tempo: steps change the song tempo shown on the stage", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  const tempo = songRow(page).getByRole("button", { name: "Tempo" });
  const start = Number((await tempo.innerText()).replace(/\D/g, ""));
  await tempo.click();
  const sheet = page.getByRole("dialog", { name: "Tempo" });
  await sheet.getByRole("button", { name: "Faster by 5" }).click();
  await sheet.getByRole("button", { name: "Slower by 1" }).click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(tempo).toHaveText(`♩ ${start + 4}`);
  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(title(page)).toContainText(`♩ ${start + 4}`);
});

// ── Chunk 4b: sections, keypad, song order, Open in composer ─────────────────

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const keypad = (page: Page) => page.getByRole("group", { name: "Chord keypad" });
const order = (page: Page) => page.getByRole("group", { name: "Song order", exact: true });

test("v2 studio - change a chord with the keypad while playing; the stage shows it", async ({
  page,
}) => {
  await page.goto(V2);
  await page.getByRole("button", { name: "Play" }).click();
  await openStudio(page);

  // The 12-bar blues starts on I7 (C7) for 4 bars.
  await card(page, "A").getByRole("button", { name: "I7 C7, 4 bars" }).click();
  await expect(keypad(page)).toContainText("A · chord 1 of 7");
  await keypad(page).getByRole("button", { name: "ii Dm" }).click();
  await keypad(page).getByRole("button", { name: "m7", exact: true }).click();
  await expect(card(page, "A").getByRole("button", { name: "ii7 Dm7, 4 bars" })).toBeVisible();
  expect((await savedDoc(page)).sections).toMatchObject([
    { progression: "ii7:4 IV7:2 I7:2 V7:1 IV7:1 I7:1 V7:1" },
  ]);

  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".tile").first()).toContainText("Dm7");
  await page.getByRole("button", { name: "Stop" }).click();
});

test("v2 studio - keypad: add, slash bass, bars, delete", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  const a = card(page, "A");
  await a.getByRole("button", { name: "V7 G7" }).first().click();
  await a.getByRole("button", { name: "Add a chord after this one" }).click();
  await expect(keypad(page)).toContainText("chord 5 of 8");
  await keypad(page).getByRole("button", { name: "IV F" }).click();
  await keypad(page).getByRole("button", { name: "Slash bass" }).click();
  await keypad(page).getByRole("button", { name: "I C" }).click();
  await keypad(page).getByRole("button", { name: "4 bars" }).click();
  await expect(a.getByRole("button", { name: "IV/I F/C, 4 bars" })).toBeVisible();
  expect((await savedDoc(page)).sections).toMatchObject([
    { progression: "I7:4 IV7:2 I7:2 V7:1 IV/I:4 IV7:1 I7:1 V7:1" },
  ]);
  await keypad(page).getByRole("button", { name: "Delete chord" }).click();
  await expect(a.getByRole("button", { name: /^IV\/I/ })).toHaveCount(0);
  await keypad(page).getByRole("button", { name: "Close" }).click();
  await expect(keypad(page)).toHaveCount(0);
});

test("v2 studio - typed text that doesn't parse stays a draft; the last good one plays", async ({
  page,
}) => {
  await page.goto(V2);
  await openStudio(page);
  await card(page, "A").getByRole("button", { name: "I7 C7, 4 bars" }).click();
  await keypad(page).getByRole("button", { name: "⌨ Type instead" }).click();
  const field = page.getByRole("textbox", { name: "A progression" });
  await field.fill("I IV Q");
  await expect(card(page, "A").getByRole("alert")).toContainText('"Q" is not a chord');
  await card(page, "A").getByRole("button", { name: "Done" }).click();
  await expect(field).toHaveValue("I IV Q"); // kept as a draft
  expect((await savedDoc(page)).sections).toMatchObject([{ progression: /^I7:4/ }]);

  await field.fill("I IV V");
  await expect(card(page, "A").getByRole("alert")).toHaveCount(0);
  await card(page, "A").getByRole("button", { name: "Done" }).click();
  await expect(card(page, "A").getByRole("button", { name: "V G, 2 bars" })).toBeVisible();
  expect((await savedDoc(page)).sections).toMatchObject([{ progression: "I IV V" }]);
});

test("v2 studio - add a section and put it in the song order", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  await page.getByRole("button", { name: "+ Section" }).click();
  await expect(card(page, "Section 2")).toBeVisible();
  await expect(order(page).getByRole("button")).toHaveText(["A", "Section 2"]);

  // Move it first, play it twice, then add A once more at the end.
  await order(page).getByRole("button", { name: "Section 2" }).click();
  await page.getByRole("button", { name: "◀ Earlier" }).click();
  await page.getByRole("button", { name: "Play it once more" }).click();
  await page.getByRole("group", { name: "Add to the song order" }).getByText("+ A").click();
  await expect(order(page).getByRole("button")).toHaveText(["Section 2×2", "A×2"]);
  const doc = await savedDoc(page);
  const id = (doc.sections as { id: string; name: string }[])[1]!.id;
  expect(doc.arrangement).toEqual([id, id, "a", "a"]);

  // The stage's SONG road plays it.
  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".s-road")).toContainText("Section 2");
});

test("v2 studio - a section's own groove, then back to the song's", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  const groove = card(page, "A").getByRole("button", { name: /🥁 Drums ·/ });
  await expect(groove).toContainText("song");
  await groove.click();
  const picker = page.getByRole("dialog", { name: "Grooves · A" });
  await picker.getByRole("button", { name: "Funk busy" }).click();
  await picker.getByRole("button", { name: "Close" }).click();
  await expect(groove).toHaveClass(/ovr/);
  await expect(groove).toContainText("Funk busy");
  await expect(songRow(page).getByRole("button", { name: /🥁 Drums ·/ })).not.toContainText(
    "Funk busy",
  );
  expect((await savedDoc(page)).sections).toMatchObject([
    { drumsStyle: { id: "funk" }, drums: "busy" },
  ]);

  await groove.click();
  await picker.getByRole("button", { name: /^Song default/ }).click();
  await picker.getByRole("button", { name: "Close" }).click();
  await expect(groove).not.toHaveClass(/ovr/);
  const [section] = (await savedDoc(page)).sections as Record<string, unknown>[];
  expect(section!.drumsStyle).toBeUndefined();
  expect(section!.drums).toBeUndefined();
});

test("v2 studio - delete a section after a confirm", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  await page.getByRole("button", { name: "+ Section" }).click();
  await card(page, "Section 2").getByRole("button", { name: "More for Section 2" }).click();
  await card(page, "Section 2").getByRole("button", { name: "Delete" }).click();
  const confirm = card(page, "Section 2").getByRole("group", { name: "Confirm delete" });
  await expect(confirm).toContainText("Delete “Section 2”?");
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(card(page, "Section 2")).toHaveCount(0);
  await expect(order(page).getByRole("button")).toHaveText(["A"]);
  // The last section can't go.
  await card(page, "A").getByRole("button", { name: "More for A" }).click();
  await expect(card(page, "A").getByRole("button", { name: "Delete" })).toBeDisabled();
});

test("v2 studio - Open in composer adds a song item and opens it", async ({ page }) => {
  await page.goto(V2);
  await openStudio(page);
  await page.getByRole("button", { name: "Open in composer" }).click();
  await expect(page.getByText("“12-bar blues (song)” is a new song in your library")).toBeVisible();
  await expect(mini(page)).toBeVisible(); // still in the studio
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
    "12-bar blues (song)",
  );
  const doc = await savedDoc(page);
  expect(doc.kind).toBe("song");

  await mini(page).getByRole("button", { name: "Done" }).click();
  await title(page).click();
  await expect(library(page).getByRole("list", { name: "Yours" })).toContainText(
    "12-bar blues (song)",
  );
});

test("v2 studio - + New song opens in the studio", async ({ page }) => {
  await page.goto(V2);
  await title(page).click();
  await library(page).getByRole("button", { name: "+ New song" }).click();
  await expect(mini(page)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("New song");
});

// ── Chunk 6a: the studio for songs ───────────────────────────────────────────

/** Opens the 12-bar blues in composer: a song item, open in the studio. */
async function composeBlues(page: Page) {
  await page.goto(V2);
  await openStudio(page);
  await page.getByRole("button", { name: "Open in composer" }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
    "12-bar blues (song)",
  );
}

test("v2 studio - a song's cards show its chords; no keypad", async ({ page }) => {
  await composeBlues(page);
  await expect(card(page, "A").getByLabel("I7 C7, 4 bars")).toBeVisible();
  await expect(card(page, "A").getByRole("button", { name: /^I7/ })).toHaveCount(0);
  await expect(page.getByText("Tap a section to edit its chords")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open in composer" })).toHaveCount(0);
});

test("v2 studio - a song's meter: 3/4 after a confirm that names what's lost", async ({ page }) => {
  await composeBlues(page);
  await songRow(page).getByRole("button", { name: "Meter 4/4" }).click();
  const sheet = page.getByRole("dialog", { name: "Meter" });
  await sheet.getByRole("button", { name: "3/4" }).click();
  const confirm = sheet.getByRole("group", { name: "Confirm meter" });
  await expect(confirm).toContainText(/3\/4 drops .* from the end of each bar in “A”/);
  // Nothing changes until it's confirmed.
  expect((await savedDoc(page)).defaults).toMatchObject({ meter: { beatsPerBar: 4 } });
  await confirm.getByRole("button", { name: "Change to 3/4" }).click();
  await expect(confirm).toHaveCount(0);
  await sheet.getByRole("button", { name: "Close" }).click();

  await expect(songRow(page).getByRole("button", { name: "Meter 3/4" })).toBeVisible();
  const doc = (await savedDoc(page)) as {
    defaults: { meter: unknown };
    sections: { bars: number }[];
  };
  expect(doc.defaults.meter).toEqual({ beatsPerBar: 3, beatUnit: 4 });
  expect(doc.sections[0]!.bars).toBe(12); // sections keep their bars
  await mini(page).getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".s-meta")).toContainText("3/4");
});

test("v2 studio - a song section's own swing, then back to the song's", async ({ page }) => {
  await composeBlues(page);
  await card(page, "A").getByRole("button", { name: "+ change" }).click();
  await page
    .getByRole("dialog", { name: "Change · A" })
    .getByRole("button", { name: /Swing/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "Swing · A" });
  await sheet.getByRole("button", { name: /^Light/ }).click();
  await sheet.getByRole("button", { name: "Close" }).click();
  const chip = card(page, "A").getByRole("button", { name: "Light swing" });
  await expect(chip).toHaveClass(/ovr/);
  expect((await savedDoc(page)).sections).toMatchObject([{ overrides: { swing: 0.33 } }]);

  await chip.click();
  await sheet.getByRole("button", { name: /Song default \(Straight\)/ }).click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(card(page, "A").getByRole("button", { name: "Light swing" })).toHaveCount(0);
  expect((await savedDoc(page)).sections).toMatchObject([{ overrides: {} }]);
});

test("v2 studio - a new song: + Section, Duplicate, then reload", async ({ page }) => {
  await page.goto(V2);
  await title(page).click();
  await library(page).getByRole("button", { name: "+ New song" }).click();
  await expect(mini(page)).toBeVisible();

  await page.getByRole("button", { name: "+ Section" }).click();
  await expect(card(page, "Section 2")).toContainText("No chords yet.");
  await expect(order(page).getByRole("button", { name: "Section 2" })).toBeVisible();

  await card(page, "A").getByRole("button", { name: "More for A" }).click();
  await card(page, "A").getByRole("button", { name: "Duplicate" }).click();
  await expect(card(page, "A copy")).toContainText("not in the song order");

  await page.reload();
  await openStudio(page);
  await expect(card(page, "A copy")).toBeVisible();
  const doc = (await savedDoc(page)) as { sections: { name: string }[] };
  expect(doc.sections.map((s) => s.name)).toEqual(["A", "A copy", "Section 2"]);
});
