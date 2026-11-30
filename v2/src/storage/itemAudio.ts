/**
 * Take audio around library changes. A copied doc (Duplicate, Keep) names new
 * take ids; their audio is copied first, so a doc never names audio that failed
 * to copy. Nothing throws: failures come back as a `StoreError`.
 */

import type { TakeCopy } from "../core/looper";
import type { ItemId, TakeId } from "../model/schema";
import type { LoopStore, StoreError } from "./loopStore";

export type CopyResult = { ok: true } | { ok: false; error: StoreError };

/**
 * Copies each take's audio to its new id, owned by `itemId`. A take with no audio
 * on this device stays missing in the copy too. On any failure the copies made so
 * far (only those) are removed and the error returned.
 */
export async function copyTakeAudio(
  store: LoopStore,
  copies: readonly TakeCopy[],
  itemId: ItemId,
): Promise<CopyResult> {
  const made: TakeId[] = [];
  for (const { from, to } of copies) {
    const got = await store.get(from);
    const put = !got.ok
      ? got
      : got.value.kind === "missing"
        ? ({ ok: true } as const)
        : await store.put({ ...got.value.audio, id: to, itemId });
    if (!put.ok) {
      // Only the copies: the item may own other audio (a duplicated section's item does).
      for (const id of made) await store.delete(id);
      return { ok: false, error: put.error };
    }
    made.push(to);
  }
  return { ok: true };
}
