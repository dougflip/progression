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
