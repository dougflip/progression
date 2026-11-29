import { describe, expect, it } from "vitest";
import { STARTERS } from "../app/starters";
import { DEFAULT_PRACTICE } from "../core/settings";
import { LibraryStore, type ItemId } from "../model/schema";
import { deepFreeze } from "../model/types";
import {
  currentItem,
  editCurrent,
  firstRunLibrary,
  loadStarter,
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
