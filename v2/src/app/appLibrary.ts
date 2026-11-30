/**
 * The app's loop store and the library actions that touch audio. One store for
 * the app's life; at startup it sweeps audio no saved doc references. A copied
 * doc (Duplicate, Keep) gets new take ids and its audio is copied first, so a doc
 * never names audio that failed to copy.
 */

import { copyTakes, docTakeIds, type TakeCopy } from "../core/looper";
import type { Doc, ItemId, LibraryStore, TakeId } from "../model/schema";
import { randomId, type DeepReadonly } from "../model/types";
import { copyTakeAudio, type CopyResult } from "../storage/itemAudio";
import { openLoopStore, type StoreError } from "../storage/loopStore";

type R<T> = DeepReadonly<T>;

export const loopStore = openLoopStore();

let swept: Promise<unknown> = Promise.resolve();

/** Removes audio no item in `library` references. Copies wait for it to finish. */
export function sweepLoopAudio(library: R<LibraryStore>): void {
  const keep = new Set<string>(library.items.flatMap((it) => docTakeIds(it.doc)));
  swept = loopStore.sweep(keep).then((r) => {
    if (r.ok && r.value.length)
      console.info(`library: removed ${r.value.length} unused recordings`);
    if (!r.ok) console.warn("library: couldn't sweep recordings", r.error);
  });
}

export type CopyDocResult = { ok: true; doc: R<Doc> } | { ok: false; error: StoreError };

/** `doc` with its takes under new ids, their audio copied to be owned by `itemId`. */
export async function copyDocForItem(doc: R<Doc>, itemId: ItemId): Promise<CopyDocResult> {
  const { doc: copy, copies } = copyTakes(doc, () => randomId() as TakeId);
  if (copies.length === 0) return { ok: true, doc };
  await swept;
  const r = await copyTakeAudio(loopStore, copies, itemId);
  return r.ok ? { ok: true, doc: copy } : r;
}

/** Deletes an item's audio (it was deleted, or Scratch was reset). Failures are swept later. */
export function deleteItemAudio(itemId: ItemId): void {
  void loopStore.deleteItem(itemId).then((r) => {
    if (!r.ok) console.warn("library: couldn't delete recordings", r.error);
  });
}

/** Deletes recordings the doc no longer names (a section was deleted). Failures are swept later. */
export function deleteTakeAudio(ids: readonly TakeId[]): void {
  for (const id of ids)
    void loopStore.delete(id).then((r) => {
      if (!r.ok) console.warn("library: couldn't delete a recording", r.error);
    });
}

/** Copies a duplicated section's take audio, owned by `itemId` (its doc names the copies after). */
export async function copySectionAudio(
  copies: readonly TakeCopy[],
  itemId: ItemId,
): Promise<CopyResult> {
  if (copies.length === 0) return { ok: true };
  await swept;
  return copyTakeAudio(loopStore, copies, itemId);
}
