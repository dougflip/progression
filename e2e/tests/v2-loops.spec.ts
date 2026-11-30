import { expect, test, type Page } from "@playwright/test";

const V2 = "/progression/v2/";

// Chromium's fake mic (a beep) and no permission prompt.
test.use({
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
  permissions: ["microphone"],
});

const drawer = (page: Page) => page.getByRole("dialog", { name: "Settings" });

/** The open item's doc, as saved on this device. */
async function savedDoc(page: Page) {
  return page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem("progression-v2-library") ?? "{}");
    return store.items.find((it: { id: string }) => it.id === store.currentItemId).doc as {
      sections: { name: string; loops?: { name: string }[] }[];
    };
  });
}

async function openLoopsTab(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  await drawer(page).getByRole("tab", { name: "🎙 Loops" }).click();
}

/**
 * Scratch (the 12-bar blues) plus a short "Section 2" (4 bars at ♩ 120, about 8 s),
 * put on stage from its studio card's ⋯ → 🎙 Loops.
 */
async function shortSectionOnStage(page: Page) {
  await page.goto(V2);
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "+ Section" }).click();
  await page.getByRole("button", { name: "More for Section 2" }).click();
  await page.getByRole("button", { name: "🎙 Loops" }).click();
  await expect(drawer(page).getByRole("tab", { name: "🎙 Loops" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(drawer(page)).toContainText("Section 2 · the section on stage");
}

test("v2 loops - record a take, see it after a reload, then delete it", async ({ page }) => {
  test.setTimeout(60_000);
  await shortSectionOnStage(page);

  await drawer(page).getByRole("button", { name: "● Record over Section 2" }).click();
  await expect(drawer(page).getByRole("button", { name: /Recording · bar \d of 4/ })).toBeVisible({
    timeout: 10_000,
  });
  // The stage marks it too (the drawer covers it on a phone, so check it's there).
  await expect(page.locator(".rec-mark")).toContainText("● Recording · bar");

  const row = drawer(page).getByRole("group", { name: "Take 1" });
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row).toContainText("4 bars");

  const doc = await savedDoc(page);
  expect(doc.sections.find((s) => s.name === "Section 2")?.loops?.map((t) => t.name)).toEqual([
    "Take 1",
  ]);

  // Reload: the take is still there (its audio in IndexedDB, the take in the library).
  await page.reload();
  await expect(page.getByRole("button", { name: /Section 2, 4 bars, with loops/ })).toBeVisible();
  await page.getByRole("button", { name: /Section 2, 4 bars/ }).click(); // cue it
  await openLoopsTab(page);
  await expect(drawer(page).getByRole("group", { name: "Take 1" })).toBeVisible();

  // Delete, after the inline confirm.
  await drawer(page).getByRole("button", { name: "Delete Take 1" }).click();
  await expect(drawer(page)).toContainText("Delete “Take 1”? Its recording is lost.");
  await drawer(page).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(drawer(page).getByRole("group", { name: "Take 1" })).toHaveCount(0);
  await expect(drawer(page)).toContainText("No takes on Section 2 yet.");

  await page.reload();
  const after = await savedDoc(page);
  expect(after.sections.find((s) => s.name === "Section 2")?.loops ?? []).toEqual([]);
});

test("v2 loops - opening another item while armed cancels the recording", async ({ page }) => {
  await shortSectionOnStage(page);
  await drawer(page).getByRole("button", { name: "● Record over Section 2" }).click();
  await expect(drawer(page).getByRole("button", { name: /Waiting|Recording/ })).toBeVisible();
  await drawer(page).getByRole("button", { name: "Close" }).click();

  // Open another item: a new song.
  await page.locator(".s-title").click();
  await page.getByRole("button", { name: "+ New song" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".rec-mark")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();

  // Back in Scratch: no take was added.
  await page.locator(".s-title").click();
  await page
    .getByRole("dialog", { name: "Library" })
    .getByRole("list", { name: "Scratch" })
    .getByRole("button", { name: /12-bar blues/ })
    .click();
  const doc = await savedDoc(page);
  expect(doc.sections.flatMap((s) => s.loops ?? [])).toEqual([]);
});

test("v2 loops - off while cycling keys", async ({ page }) => {
  await page.goto(V2);
  await page.getByRole("button", { name: "Settings" }).click();
  await drawer(page).getByRole("button", { name: "4ths" }).click();
  await drawer(page).getByRole("tab", { name: "🎙 Loops" }).click();
  await expect(drawer(page).getByRole("button", { name: /● Record over/ })).toBeDisabled();
  await expect(drawer(page)).toContainText("Loops are off while cycling keys");
});

test("v2 loops - the offset and silence are saved on this device", async ({ page }) => {
  await page.goto(V2);
  await openLoopsTab(page);
  const offset = drawer(page).getByRole("textbox", { name: "Loop offset in ms" });
  await offset.fill("1200");
  await offset.press("Enter");
  await drawer(page).getByRole("button", { name: "+10 ms" }).click();
  await expect(offset).toHaveValue("1210");
  await drawer(page)
    .getByRole("switch", { name: /Silence while recording/ })
    .click();
  await page.reload();
  await openLoopsTab(page);
  await expect(drawer(page).getByRole("textbox", { name: "Loop offset in ms" })).toHaveValue(
    "1210",
  );
  await expect(
    drawer(page).getByRole("switch", { name: /Silence while recording/ }),
  ).toHaveAttribute("aria-checked", "true");
});

/** The take ids with audio saved on this device. */
async function audioIds(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open("progression-v2");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction("loopAudio").objectStore("loopAudio").getAllKeys();
          req.onsuccess = () => resolve(req.result.map(String));
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

/** Section 2's take ids in the open item. */
async function section2Takes(page: Page): Promise<string[]> {
  const doc = (await savedDoc(page)) as unknown as {
    sections: { name: string; loops?: { id: string }[] }[];
  };
  return (doc.sections.find((s) => s.name === "Section 2")?.loops ?? []).map((t) => t.id);
}

test("v2 loops - a take survives Keep and Open in composer, each with its own audio", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await shortSectionOnStage(page);
  await drawer(page).getByRole("button", { name: "● Record over Section 2" }).click();
  await expect(drawer(page).getByRole("group", { name: "Take 1" })).toBeVisible({
    timeout: 20_000,
  });
  await drawer(page).getByRole("button", { name: "Close" }).click();
  const [recorded] = await section2Takes(page);
  expect(recorded).toBeDefined();

  // Keep: the kept item has the take, under a new id with its own audio.
  await page.locator(".s-title").click();
  const library = page.getByRole("dialog", { name: "Library" });
  await library.getByRole("textbox", { name: "Name to keep it as" }).fill("Kept loop");
  await library.getByRole("button", { name: "Keep" }).click();
  await expect(page.locator(".s-title")).toContainText("Kept loop");
  const [kept] = await section2Takes(page);
  expect(kept).toBeDefined();
  expect(kept).not.toBe(recorded);
  await expect.poll(() => audioIds(page)).toContain(kept);

  // Open in composer: the song's Section 2 has it too, with its own audio again.
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Open in composer" }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
    "Kept loop (song)",
  );
  const [composed] = await section2Takes(page);
  expect(composed).toBeDefined();
  expect([recorded, kept]).not.toContain(composed);
  await expect.poll(() => audioIds(page)).toContain(composed);
  await expect(page.getByRole("region", { name: "Section 2", exact: true })).toContainText("🎙 1");
});
