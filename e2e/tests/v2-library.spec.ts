import { expect, test, type Page } from "@playwright/test";

const V2 = "/progression/v2/";

const title = (page: Page) => page.locator(".s-title");
const library = (page: Page) => page.getByRole("dialog", { name: "Library" });
const yours = (page: Page) => library(page).getByRole("list", { name: "Yours" });
const sounding = (page: Page) => page.locator(".tile.cur");

async function openLibrary(page: Page) {
  await title(page).click();
  await expect(library(page)).toBeVisible();
}

/** The open item's share link, with practice included or not. */
async function shareLink(page: Page, withPractice?: boolean): Promise<string> {
  await page.getByRole("button", { name: "Share" }).click();
  const sheet = page.getByRole("dialog", { name: "Share" });
  const toggle = sheet.getByRole("switch", { name: /Include practice/ });
  if (
    withPractice !== undefined &&
    (await toggle.getAttribute("aria-checked")) !== String(withPractice)
  ) {
    await toggle.click();
  }
  const link = sheet.getByRole("textbox", { name: "Link" });
  await expect(link).toHaveValue(/\?s=/);
  const url = await link.inputValue();
  await sheet.getByRole("button", { name: "Close" }).click();
  return url;
}

async function playsATile(page: Page) {
  await page.getByRole("button", { name: "Play" }).click();
  await expect(sounding(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Stop" }).click();
}

const IMPORTED = {
  version: 2,
  kind: "backingTrack",
  title: "Imported jam",
  key: "G",
  tempo: 100,
  style: { kind: "builtin", id: "rock" },
  drums: "simple",
  bass: "simple",
  voicing: "root",
  sections: [{ id: "a", name: "A", progression: "I IV V I", barsPerChord: 1 }],
  arrangement: ["a"],
};

test("v2 library - open a share link: the item is added, the param is gone, and it plays", async ({
  page,
}) => {
  await page.goto(V2);
  await openLibrary(page);
  await library(page)
    .getByRole("list", { name: "Starters" })
    .getByRole("button", { name: "Otherside" })
    .click();
  const url = await shareLink(page);

  await page.goto(url);
  await expect(page.getByRole("status").filter({ hasText: "Opened a shared link" })).toBeVisible();
  await expect(title(page)).toContainText("Otherside");
  expect(new URL(page.url()).searchParams.has("s")).toBe(false);
  await playsATile(page);

  await openLibrary(page);
  await expect(yours(page).getByText("shared with you")).toHaveCount(1);

  // A refresh doesn't add it again.
  await page.reload();
  await openLibrary(page);
  await expect(yours(page).getByRole("listitem")).toHaveCount(1);
});

test("v2 library - an invalid link shows a message and the app still works", async ({ page }) => {
  await page.goto(`${V2}?s=not-a-real-link`);
  await expect(page.getByRole("alert")).toContainText("Couldn't open the shared link");
  expect(new URL(page.url()).searchParams.has("s")).toBe(false);
  await expect(title(page)).toContainText("12-bar blues");
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await playsATile(page);
});

test("v2 library - Keep saves Scratch as a named item and resets Scratch", async ({ page }) => {
  await page.goto(V2);
  // Edit Scratch: change the key.
  await page.getByRole("button", { name: "Change key" }).click();
  await page
    .getByRole("group", { name: "Key" })
    .getByRole("button", { name: "G", exact: true })
    .click();

  await openLibrary(page);
  const name = library(page).getByRole("textbox", { name: "Name to keep it as" });
  await name.fill("My blues in G");
  await library(page).getByRole("button", { name: "Keep" }).click();

  await expect(title(page)).toContainText("My blues in G");
  await expect(page.getByRole("button", { name: "Change key" })).toHaveText("G");

  await page.reload();
  await openLibrary(page);
  await expect(yours(page).getByRole("button", { name: /My blues in G/ })).toBeVisible();
  await expect(library(page).getByRole("list", { name: "Scratch" })).toContainText("unchanged");
});

test("v2 library - a starter replaces an edited Scratch only after the confirm", async ({
  page,
}) => {
  await page.goto(V2);
  await page.getByRole("button", { name: "Change key" }).click();
  await page
    .getByRole("group", { name: "Key" })
    .getByRole("button", { name: "D", exact: true })
    .click();

  await openLibrary(page);
  const starters = library(page).getByRole("list", { name: "Starters" });
  await starters.getByRole("button", { name: "Otherside" }).click();
  await expect(library(page).getByRole("alert")).toContainText("Replace “12-bar blues”");
  await library(page).getByRole("button", { name: "Cancel" }).click();
  await expect(title(page)).toContainText("12-bar blues");

  await starters.getByRole("button", { name: "Otherside" }).click();
  await library(page).getByRole("button", { name: "Replace" }).click();
  await expect(title(page)).toContainText("Otherside");
});

test("v2 library - duplicate, then delete", async ({ page }) => {
  await page.goto(V2);
  await openLibrary(page);
  await library(page).getByRole("textbox", { name: "Name to keep it as" }).fill("Blues");
  await library(page).getByRole("button", { name: "Keep" }).click();

  await openLibrary(page);
  await yours(page).getByRole("button", { name: "Duplicate" }).click();
  await expect(yours(page).getByRole("listitem")).toHaveCount(2);
  const copy = yours(page).getByRole("listitem").filter({ hasText: "Blues copy" });
  await expect(copy).toHaveCount(1);

  await copy.getByRole("button", { name: "Delete" }).click();
  await expect(copy.getByRole("alert")).toContainText("Delete “Blues copy”? This can't be undone.");
  await copy.getByRole("button", { name: "Delete" }).click();
  await expect(yours(page).getByRole("listitem")).toHaveCount(1);

  // Deleting the open item opens Scratch.
  const kept = yours(page).getByRole("listitem");
  await kept.getByRole("button", { name: "Delete" }).click();
  await kept.getByRole("button", { name: "Delete" }).click();
  await expect(library(page).getByText("Nothing saved yet.")).toBeVisible();
  await library(page).getByRole("button", { name: "Close" }).click();
  await expect(title(page)).toContainText("12-bar blues");
});

test("v2 library - share from one browser, open in another: same song and practice", async ({
  browser,
}) => {
  const a = await browser.newPage();
  await a.goto(V2);
  await a.getByRole("button", { name: "Change key" }).click();
  await a
    .getByRole("group", { name: "Key" })
    .getByRole("button", { name: "Eb", exact: true })
    .click();
  await a.getByRole("button", { name: "Settings" }).click();
  await a.getByRole("group", { name: "Cycle keys" }).getByRole("button", { name: "5ths" }).click();
  await a.getByRole("button", { name: "Close" }).click();
  const url = await shareLink(a, true);

  const other = await browser.newContext();
  const b = await other.newPage();
  await b.goto(url);
  await expect(b.locator(".s-title")).toContainText("12-bar blues");
  // A 5ths cycle spells lap keys with sharps (Eb shows as D#), so compare with
  // the sender rather than a literal name.
  await expect(b.locator(".keyrow")).toHaveText(await a.locator(".keyrow").innerText());
  await expect(b.locator(".keystrip button")).toHaveCount(12);
  await expect(b.locator(".keystrip button")).toHaveText(
    await a.locator(".keystrip button").allTextContents(),
  );
  await expect(b.locator(".tile")).toHaveCount(await a.locator(".tile").count());
  await other.close();
  await a.close();
});

test("v2 library - import pasted JSON", async ({ page }) => {
  await page.goto(V2);
  await openLibrary(page);
  const box = library(page).getByRole("textbox", { name: "JSON to import" });

  await box.fill("{ not json");
  await library(page).getByRole("button", { name: "Import" }).click();
  await expect(library(page).getByRole("alert")).toContainText("That isn't JSON");

  await box.fill(JSON.stringify({ ...IMPORTED, tempo: 999 }));
  await library(page).getByRole("button", { name: "Import" }).click();
  await expect(library(page).getByRole("alert")).toContainText("doc.tempo");

  await box.fill(JSON.stringify(IMPORTED));
  await library(page).getByRole("button", { name: "Import" }).click();
  await expect(title(page)).toContainText("Imported jam");
  await expect(page.getByRole("button", { name: "Change key" })).toHaveText("G");
  await playsATile(page);

  await openLibrary(page);
  await expect(yours(page).getByText("imported", { exact: true })).toHaveCount(1);
});
