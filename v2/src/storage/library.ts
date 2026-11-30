/**
 * The library's rules, as pure functions on `LibraryStore` values: first run,
 * the current item, edits (autosaved by the app), Scratch (starters, Keep), and
 * saved items (add, open, delete). Audio isn't touched here: the app copies or
 * deletes a doc's take audio around these calls (`storage/itemAudio.ts`).
 */

import { duplicateSection } from "../core/edit";
import { addTake, type TakeCopy } from "../core/looper";
import { DEFAULT_PRACTICE } from "../core/settings";
import type {
  BackingTrack,
  Doc,
  ItemId,
  LibraryItem,
  LibraryStore,
  LoopTake,
  Origin,
  Practice,
  SectionId,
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
  return editItem(store, currentItem(store).id, edit, now);
}

/** Applies an edit to one item, open or not. */
function editItem(store: R<LibraryStore>, id: ItemId, edit: ItemEdit, now: number): LibraryStore {
  return {
    ...(store as LibraryStore),
    items: store.items.map((it) =>
      it.id === id ? applyEdit(it, edit, now) : it,
    ) as LibraryStore["items"],
  };
}

/**
 * A recorded take joins its section in the item that was open when recording started
 * (which may no longer be open). If that item or section is gone the store is
 * unchanged, and the next startup sweep removes the take's audio.
 */
export function addRecordedTake(
  store: R<LibraryStore>,
  recorded: { itemId: ItemId; sectionId: SectionId; take: R<LoopTake> },
  now: number,
): LibraryStore {
  const item = store.items.find((it) => it.id === recorded.itemId);
  if (!item || !item.doc.sections.some((s) => s.id === recorded.sectionId)) {
    return store as LibraryStore;
  }
  const doc = addTake(item.doc, recorded.sectionId, recorded.take);
  return editItem(store, item.id, { doc }, now);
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
/**
 * A copy of a section (Duplicate) in item `itemId`, made once its takes' audio was
 * copied (`takes`). It's made from the item's doc as it is now; a take with no copy
 * is left out. If the item or the section is gone, nothing changes (the startup sweep
 * removes the copied audio).
 */
export function addSectionCopy(
  store: R<LibraryStore>,
  copy: { itemId: ItemId; sectionId: SectionId; newId: SectionId; takes: readonly TakeCopy[] },
  now: number,
): LibraryStore {
  const item = store.items.find((it) => it.id === copy.itemId);
  if (!item || !item.doc.sections.some((s) => s.id === copy.sectionId)) {
    return store as LibraryStore;
  }
  const { doc } = duplicateSection(
    item.doc,
    copy.sectionId,
    copy.newId,
    (from) => copy.takes.find((t) => t.from === from)?.to,
  );
  return editItem(store, item.id, { doc }, now);
}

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

type SavedItem = Extract<LibraryItem, { kind: "saved" }>;

/** Saved items, most recently changed first. */
export function savedItems(store: R<LibraryStore>): R<SavedItem>[] {
  return store.items
    .filter((it): it is R<SavedItem> => it.kind === "saved")
    .sort((a, b) => b.updated - a.updated);
}

/** Makes `id` the open item. */
export function openItem(store: R<LibraryStore>, id: ItemId): LibraryStore {
  if (!store.items.some((it) => it.id === id)) throw new Error(`no item with id "${id}"`);
  return { ...(store as LibraryStore), currentItemId: id };
}

/** What a new saved item holds. */
export interface NewItem {
  doc: R<Doc>;
  practice: R<Practice>;
  origin: Origin;
}

/** The store with a new saved item (not opened: compose with `openItem`). */
export function addItem(
  store: R<LibraryStore>,
  item: NewItem,
  id: ItemId,
  now: number,
): LibraryStore {
  if (store.items.some((it) => it.id === id)) throw new Error(`item id "${id}" is taken`);
  const saved: SavedItem = {
    kind: "saved",
    id,
    doc: item.doc as Doc,
    practice: item.practice as Practice,
    updated: now,
    origin: item.origin,
  };
  return { ...(store as LibraryStore), items: [...(store as LibraryStore).items, saved] };
}

/**
 * Keep: Scratch's practice and `doc` (Scratch's doc, renamed, with its takes
 * copied) become a new saved item, which opens. Scratch resets to `reset`, ready
 * for the next jam.
 */
export function keepScratch(
  store: R<LibraryStore>,
  doc: R<BackingTrack>,
  id: ItemId,
  reset: Starter,
  now: number,
): LibraryStore {
  const scratch = scratchItem(store);
  const added = addItem(store, { doc, practice: scratch.practice, origin: "created" }, id, now);
  return openItem(loadStarter(added, reset, now), id);
}

/** "Blues copy": the title for a duplicate, within the 80-character limit. */
export function copyTitle(title: string): string {
  const suffix = " copy";
  return title.slice(0, 80 - suffix.length).trimEnd() + suffix;
}

/** The name "Open in composer" gives the new song: "‹title› (song)", at most 80 characters. */
export function composerTitle(title: string): string {
  const suffix = " (song)";
  return title.slice(0, 80 - suffix.length).trimEnd() + suffix;
}

/** A trimmed name, or undefined if it's empty. At most 80 characters. */
export function cleanTitle(text: string): string | undefined {
  const t = text.trim().slice(0, 80).trim();
  return t || undefined;
}

/** The store without a saved item. If it was open, Scratch opens. Scratch can't be deleted. */
export function deleteItem(store: R<LibraryStore>, id: ItemId): LibraryStore {
  const item = store.items.find((it) => it.id === id);
  if (!item) throw new Error(`no item with id "${id}"`);
  if (item.kind === "scratch") throw new Error("Scratch can't be deleted");
  const items = (store as LibraryStore).items.filter((it) => it.id !== id) as LibraryStore["items"];
  const currentItemId = store.currentItemId === id ? scratchItem(store).id : store.currentItemId;
  return { ...(store as LibraryStore), items, currentItemId };
}
