/**
 * The library sheet's actions: open, Keep, Duplicate, Delete, starters, + New song,
 * Import. The pure rules are `storage/library.ts`; this adds the audio (copied or
 * deleted around them) and the app's ways of opening an item (`openWith`).
 */

import type { Dispatch, SetStateAction } from "react";
import { blankSong } from "../core/blank";
import { docTakeIds } from "../core/looper";
import { DEFAULT_PRACTICE } from "../core/settings";
import type { Doc, ItemId, LibraryStore, Origin, Practice, ShareEnvelope } from "../model/schema";
import { randomId, type DeepReadonly } from "../model/types";
import {
  addItem,
  cleanTitle,
  copyTitle,
  deleteItem,
  keepScratch,
  loadStarter,
  openItem,
  scratchItem,
  type Starter,
} from "../storage/library";
import { readImport } from "../storage/share";
import { copyDocForItem, deleteItemAudio } from "./appLibrary";
import { looper } from "./appLooper";
import { storeErrorText } from "./library/messages";
import { STARTERS } from "./starters";

export interface LibraryContext {
  library: LibraryStore;
  setLibrary: Dispatch<SetStateAction<LibraryStore>>;
  /** Opens what `next` has open. */
  switchTo: (next: LibraryStore) => void;
  /** Every way of opening another item (see `App`). */
  openWith: (
    change: (l: LibraryStore) => LibraryStore,
    practice: DeepReadonly<Practice>,
    sound?: "stop" | "carryOn",
  ) => void;
  addAndOpen: (doc: DeepReadonly<Doc>, practice: DeepReadonly<Practice>, origin: Origin) => void;
  addIncoming: (env: ShareEnvelope, origin: "shared" | "imported", hadTakes: boolean) => void;
  /** The library sheet's error line (undefined clears it). */
  setError: (error: string | undefined) => void;
  close: () => void;
  /** Goes to the studio (a new song is named and set up there). */
  toStudio: () => void;
}

export function libraryActions(ctx: LibraryContext) {
  return {
    open: (id: ItemId) => {
      if (id !== ctx.library.currentItemId) ctx.switchTo(openItem(ctx.library, id));
      ctx.close();
    },
    starter: (starter: Starter) => {
      const scratch = scratchItem(ctx.library);
      ctx.switchTo(loadStarter(ctx.library, starter, Date.now()));
      // Scratch's recordings went with its doc.
      if (docTakeIds(scratch.doc).length > 0) deleteItemAudio(scratch.id);
      ctx.close();
    },
    keep: async (text: string) => {
      const title = cleanTitle(text);
      if (!title) return;
      const scratch = scratchItem(ctx.library);
      const id = randomId() as ItemId;
      const copied = await copyDocForItem({ ...scratch.doc, title }, id);
      if (!copied.ok) return ctx.setError(`Couldn't keep Scratch. ${storeErrorText(copied.error)}`);
      if (copied.doc.kind !== "backingTrack") throw new Error("Scratch holds a backing track");
      const kept = copied.doc;
      ctx.setError(undefined);
      // A take still being recorded belongs to Scratch, which is reset: drop it.
      looper.cancel();
      // The kept item opens. If Scratch was open, the same music carries on.
      ctx.openWith(
        (l) => keepScratch(l, kept, id, STARTERS[0]!, Date.now()),
        scratch.practice,
        ctx.library.currentItemId === scratch.id ? "carryOn" : "stop",
      );
      deleteItemAudio(scratch.id);
      ctx.close();
    },
    duplicate: async (sourceId: ItemId) => {
      const source = ctx.library.items.find((it) => it.id === sourceId);
      if (!source) return;
      const id = randomId() as ItemId;
      const copied = await copyDocForItem(
        { ...source.doc, title: copyTitle(source.doc.title) },
        id,
      );
      if (!copied.ok) return ctx.setError(`Couldn't duplicate. ${storeErrorText(copied.error)}`);
      ctx.setError(undefined);
      ctx.setLibrary((l) =>
        addItem(
          l,
          { doc: copied.doc, practice: source.practice, origin: "created" },
          id,
          Date.now(),
        ),
      );
    },
    delete: (id: ItemId) => {
      ctx.setError(undefined);
      if (id === ctx.library.currentItemId) ctx.switchTo(deleteItem(ctx.library, id));
      else ctx.setLibrary((l) => deleteItem(l, id));
      deleteItemAudio(id);
    },
    newSong: () => {
      ctx.addAndOpen(blankSong(), DEFAULT_PRACTICE, "created");
      ctx.toStudio(); // name it and set its song row
    },
    import: (text: string) => {
      const r = readImport(text);
      if (!r.ok) return r.problem;
      ctx.addIncoming(r.envelope, "imported", r.hadTakes);
      ctx.close();
      return undefined;
    },
  };
}
