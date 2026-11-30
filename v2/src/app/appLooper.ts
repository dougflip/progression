/**
 * The app's looper, beside its engine (`appEngine.ts`) and loop store
 * (`appLibrary.ts`): it records over the open item's sections, and a take belongs
 * to the item open when it was armed. The app tells it which item is open and the
 * device's timing prefs; the first recording asks for persistent storage.
 */

import { makeBrowserLooper } from "../engine/looper";
import type { AppPrefs, ItemId, SectionId } from "../model/schema";
import { requestPersistence } from "../storage/loopStore";
import { engine, openSource } from "./appEngine";
import { loopStore } from "./appLibrary";

let openItemId: ItemId | undefined;
let silenceWhileRecording = false;

export const looper = makeBrowserLooper({
  engine,
  source: openSource,
  store: loopStore,
  itemId: () => {
    if (!openItemId) throw new Error("nothing is open");
    return openItemId;
  },
  silenceWhileRecording: () => silenceWhileRecording,
});

/** The open item: a recording armed now belongs to it. */
export function setLooperItem(id: ItemId): void {
  openItemId = id;
}

/** The device's timing: the offset re-trims every take from its next pass. */
export function setLooperPrefs(prefs: Pick<AppPrefs, "loopOffsetMs" | "silenceWhileRecording">) {
  engine.setLoopOffsetMs(prefs.loopOffsetMs);
  silenceWhileRecording = prefs.silenceWhileRecording;
}

let persistence: Promise<boolean> | undefined;

/**
 * Records one pass over the section. The first recording asks the browser to keep
 * the app's storage (not at startup: Firefox shows a prompt).
 */
export function record(sectionId: SectionId): Promise<void> {
  persistence ??= requestPersistence().then((granted) => {
    if (!granted) console.info("looper: storage may be cleared under pressure (not persistent)");
    return granted;
  });
  return looper.record(sectionId);
}

/** Whether this browser can record at all (the mic itself is only known on asking). */
export function browserCanRecord(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
}
