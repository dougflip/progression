import { describe, expect, it } from "vitest";
import { STARTERS } from "../app/starters";
import { DEFAULT_PRACTICE } from "../core/settings";
import { LibraryStore, type ItemId } from "../model/schema";
import { deepFreeze } from "../model/types";
import { blankSong } from "../core/blank";
import {
  addItem,
  cleanTitle,
  composerTitle,
  copyTitle,
  currentItem,
  deleteItem,
  editCurrent,
  firstRunLibrary,
  keepScratch,
  loadStarter,
  openItem,
  savedItems,
  scratchItem,
  starterNeedsConfirm,
} from "./library";

const SCRATCH = "scratch" as ItemId;
const [blues, , otherside, cycle4] = STARTERS;

describe("starters", () => {
  it("are the five v1 presets, blues first", () => {
    expect(STARTERS.map((s) => s.doc.title)).toEqual([
      "12-bar blues",
      "I vi ii V",
      "Otherside",
      "Cycle 4ths",
      "Cycle 5ths",
    ]);
  });
});

describe("library", () => {
  const first = deepFreeze(firstRunLibrary(blues!, SCRATCH, 1));

  it("first run: Scratch holds a starter, pristine, and is open", () => {
    expect(LibraryStore.safeParse(first).success).toBe(true);
    expect(currentItem(first)).toMatchObject({
      kind: "scratch",
      state: "pristine",
      doc: { title: "12-bar blues" },
      practice: DEFAULT_PRACTICE,
    });
  });

  it("a starter's own practice comes with it", () => {
    const s = firstRunLibrary(cycle4!, SCRATCH, 1);
    expect(currentItem(s).practice.cycle.kind).toBe("fourths");
  });

  it("edits make a new store (frozen input untouched) and mark Scratch edited", () => {
    const doc = { ...blues!.doc, key: "G" as const };
    const next = editCurrent(first, { doc }, 5);
    expect(currentItem(next)).toMatchObject({ doc: { key: "G" }, updated: 5, state: "edited" });
    expect(currentItem(first).doc.key).toBe("C");
    expect(LibraryStore.safeParse(next).success).toBe(true);

    const practice = { ...DEFAULT_PRACTICE, advance: "manual" as const };
    const p = editCurrent(first, { practice }, 6);
    expect(currentItem(p)).toMatchObject({ practice: { advance: "manual" }, state: "edited" });
  });

  it("asks before a starter replaces an edited Scratch", () => {
    expect(starterNeedsConfirm(first)).toBe(false);
    const edited = editCurrent(first, { doc: { ...blues!.doc, tempo: 90 } }, 2);
    expect(starterNeedsConfirm(edited)).toBe(true);
  });

  it("loading a starter replaces Scratch with a pristine copy and opens it", () => {
    const edited = editCurrent(first, { doc: { ...blues!.doc, tempo: 90 } }, 2);
    const next = loadStarter(edited, otherside!, 3);
    expect(scratchItem(next)).toMatchObject({
      id: SCRATCH,
      state: "pristine",
      updated: 3,
      doc: { title: "Otherside" },
    });
    expect(next.currentItemId).toBe(SCRATCH);
    expect(LibraryStore.safeParse(next).success).toBe(true);
  });

  it("Scratch only holds a backing track", () => {
    const song = { kind: "song" } as never;
    expect(() => editCurrent(first, { doc: song }, 1)).toThrow(/backing track/);
  });
});

describe("saved items", () => {
  const first = deepFreeze(firstRunLibrary(blues!, SCRATCH, 1));
  const A = "a" as ItemId;
  const B = "b" as ItemId;
  const withTwo = deepFreeze(
    addItem(
      addItem(first, { doc: otherside!.doc, practice: DEFAULT_PRACTICE, origin: "shared" }, A, 10),
      { doc: blankSong(), practice: DEFAULT_PRACTICE, origin: "created" },
      B,
      20,
    ),
  );

  it("adds items without opening them, and lists them newest first", () => {
    expect(LibraryStore.safeParse(withTwo).success).toBe(true);
    expect(withTwo.currentItemId).toBe(SCRATCH);
    expect(savedItems(withTwo).map((it) => it.id)).toEqual([B, A]);
    expect(savedItems(first)).toEqual([]);
  });

  it("refuses an id that's taken", () => {
    const item = { doc: blankSong(), practice: DEFAULT_PRACTICE, origin: "created" } as const;
    expect(() => addItem(withTwo, item, A, 1)).toThrow(/taken/);
  });

  it("an edit moves an item to the top", () => {
    const opened = openItem(withTwo, A);
    const edited = editCurrent(opened, { doc: { ...otherside!.doc, tempo: 99 } }, 30);
    expect(savedItems(edited).map((it) => it.id)).toEqual([A, B]);
  });

  it("opens an item by id", () => {
    expect(currentItem(openItem(withTwo, A)).id).toBe(A);
    expect(() => openItem(withTwo, "nope" as ItemId)).toThrow(/no item/);
  });

  it("deletes a saved item; deleting the open one opens Scratch", () => {
    const opened = openItem(withTwo, A);
    const gone = deleteItem(opened, A);
    expect(gone.items.map((it) => it.id)).toEqual([SCRATCH, B]);
    expect(gone.currentItemId).toBe(SCRATCH);
    expect(LibraryStore.safeParse(gone).success).toBe(true);
    expect(deleteItem(openItem(withTwo, B), A).currentItemId).toBe(B);
  });

  it("Scratch can't be deleted", () => {
    expect(() => deleteItem(withTwo, SCRATCH)).toThrow(/Scratch/);
    expect(() => deleteItem(withTwo, "nope" as ItemId)).toThrow(/no item/);
  });

  it("Keep saves Scratch as a new item, opens it and resets Scratch", () => {
    const edited = editCurrent(
      first,
      { practice: { ...DEFAULT_PRACTICE, advance: "manual" as const } },
      2,
    );
    const doc = { ...scratchItem(edited).doc, title: "My blues" };
    const kept = keepScratch(edited, doc, A, otherside!, 5);
    expect(LibraryStore.safeParse(kept).success).toBe(true);
    expect(currentItem(kept)).toMatchObject({
      kind: "saved",
      id: A,
      origin: "created",
      doc: { title: "My blues" },
      practice: { advance: "manual" },
      updated: 5,
    });
    expect(scratchItem(kept)).toMatchObject({ state: "pristine", doc: { title: "Otherside" } });
  });

  it("titles: copies say so and stay within 80 characters; names are trimmed", () => {
    expect(copyTitle("Blues")).toBe("Blues copy");
    expect(copyTitle("x".repeat(80))).toHaveLength(80);
    expect(composerTitle("Blues")).toBe("Blues (song)");
    expect(composerTitle("x".repeat(80))).toHaveLength(80);
    expect(cleanTitle("  My song ")).toBe("My song");
    expect(cleanTitle("   ")).toBeUndefined();
    expect(cleanTitle("y".repeat(100))).toHaveLength(80);
  });
});
