/**
 * The library's rules, as pure functions on `LibraryStore` values: first run,
 * the current item, edits (autosaved by the app), loading a starter into Scratch.
 * Chunk 2 has Scratch only; saved items and the library screen come in chunk 3.
 */

import { DEFAULT_PRACTICE } from "../core/settings";
import type {
  BackingTrack,
  Doc,
  ItemId,
  LibraryItem,
  LibraryStore,
  Practice,
} from "../model/schema";
import type { DeepReadonly } from "../model/types";

type R<T> = DeepReadonly<T>;

/** A starter: a backing track and the practice it comes with. */
export interface Starter {
  id: string;
  doc: R<BackingTrack>;
  practice?: R<Practice>;
}

/** The store on first run: Scratch holds `starter`, so the app is never empty. */
export function firstRunLibrary(starter: Starter, scratchId: ItemId, now: number): LibraryStore {
  const scratch: LibraryItem = {
    kind: "scratch",
    id: scratchId,
    doc: starter.doc as BackingTrack,
    practice: (starter.practice ?? DEFAULT_PRACTICE) as Practice,
    updated: now,
    state: "pristine",
  };
  return { version: 1, items: [scratch], currentItemId: scratchId };
}

export function currentItem(store: R<LibraryStore>): R<LibraryItem> {
  const item = store.items.find((it) => it.id === store.currentItemId);
  // The schema guarantees it; a store built in code could still break the rule.
  if (!item) throw new Error(`no item with id "${store.currentItemId}"`);
  return item;
}

export function scratchItem(store: R<LibraryStore>): R<Extract<LibraryItem, { kind: "scratch" }>> {
  const item = store.items.find((it) => it.kind === "scratch");
  if (item?.kind !== "scratch") throw new Error("the library has no scratch item");
  return item;
}

/** What an edit changes on the current item. */
export type ItemEdit = { doc: R<Doc> } | { practice: R<Practice> };

/**
 * The store with the current item edited. Scratch becomes `edited`, so a starter
 * asks before replacing it. A Scratch doc must stay a backing track.
 */
export function editCurrent(store: R<LibraryStore>, edit: ItemEdit, now: number): LibraryStore {
  const item = currentItem(store);
  const next = applyEdit(item, edit, now);
  return {
    ...(store as LibraryStore),
    items: store.items.map((it) => (it.id === item.id ? next : it)) as LibraryStore["items"],
  };
}

function applyEdit(item: R<LibraryItem>, edit: ItemEdit, now: number): LibraryItem {
  const base = item as LibraryItem;
  switch (base.kind) {
    case "scratch": {
      if ("practice" in edit) {
        return { ...base, practice: edit.practice as Practice, updated: now, state: "edited" };
      }
      if (edit.doc.kind !== "backingTrack") throw new Error("Scratch holds a backing track");
      return { ...base, doc: edit.doc as BackingTrack, updated: now, state: "edited" };
    }
    case "saved":
      return "practice" in edit
        ? { ...base, practice: edit.practice as Practice, updated: now }
        : { ...base, doc: edit.doc as Doc, updated: now };
  }
}

/** Whether loading a starter would lose edits (the UI confirms first). */
export function starterNeedsConfirm(store: R<LibraryStore>): boolean {
  return scratchItem(store).state === "edited";
}

/** Scratch replaced by a fresh copy of `starter` (pristine), and opened. */
export function loadStarter(store: R<LibraryStore>, starter: Starter, now: number): LibraryStore {
  const scratch = scratchItem(store);
  const next: LibraryItem = {
    kind: "scratch",
    id: scratch.id,
    doc: starter.doc as BackingTrack,
    practice: (starter.practice ?? DEFAULT_PRACTICE) as Practice,
    updated: now,
    state: "pristine",
  };
  return {
    ...(store as LibraryStore),
    items: store.items.map((it) => (it.id === scratch.id ? next : it)) as LibraryStore["items"],
    currentItemId: scratch.id,
  };
}
