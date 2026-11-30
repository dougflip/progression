/**
 * Deleting a take, in the order that keeps a doc from naming lost audio: the take
 * leaves the doc first, then its audio is deleted and the engine forgets it. A failed
 * audio delete is swept at the next startup.
 */

import { removeTake } from "../core/looper";
import type { Doc, SectionId, TakeId } from "../model/schema";
import type { DeepReadonly } from "../model/types";

export interface TakeDeleteIo {
  editDoc: (doc: DeepReadonly<Doc>) => void;
  deleteAudio: (ids: readonly TakeId[]) => void;
  forget: (id: TakeId) => void;
}

export function deleteTake(
  doc: DeepReadonly<Doc>,
  sectionId: SectionId,
  takeId: TakeId,
  io: TakeDeleteIo,
): void {
  io.editDoc(removeTake(doc, sectionId, takeId));
  io.deleteAudio([takeId]);
  io.forget(takeId);
}
