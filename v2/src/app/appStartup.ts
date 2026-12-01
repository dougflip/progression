/** What the app reads once at startup: the device's saved state and a shared link's param. */

import type { AppPrefs, ItemId, LibraryStore, Mix } from "../model/schema";
import { randomId } from "../model/types";
import { firstRunLibrary } from "../storage/library";
import { loadLibrary, loadMix, loadPrefs } from "../storage/local";
import { SHARE_PARAM } from "../storage/share";
import type { AppNotice } from "./library/messages";
import { STARTERS } from "./starters";

/** Reads the device's saved state once, at startup. */
export function startup(): {
  library: LibraryStore;
  mix: Mix;
  prefs: AppPrefs;
  notice: AppNotice | undefined;
} {
  const now = Date.now();
  const loaded = loadLibrary(localStorage, now);
  let library: LibraryStore;
  let notice: AppNotice | undefined;
  switch (loaded.kind) {
    case "loaded":
      library = loaded.store;
      break;
    case "invalid":
      console.warn(
        `library: the saved library doesn't read (kept as ${loaded.backupKey}); starting fresh`,
        loaded.errors,
      );
      library = firstRunLibrary(STARTERS[0]!, randomId() as ItemId, now);
      notice = { kind: "libraryReset", backupKey: loaded.backupKey };
      break;
    case "none":
      library = firstRunLibrary(STARTERS[0]!, randomId() as ItemId, now);
      break;
  }
  return { library, mix: loadMix(localStorage), prefs: loadPrefs(localStorage), notice };
}

/** A shared link's param, taken out of the address at once so a refresh doesn't add it again. */
export function takeLinkParam(): string | undefined {
  const url = new URL(location.href);
  const param = url.searchParams.get(SHARE_PARAM);
  if (param === null) return undefined;
  url.searchParams.delete(SHARE_PARAM);
  history.replaceState(history.state, "", url);
  return param;
}
