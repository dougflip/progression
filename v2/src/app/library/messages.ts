/**
 * Text for the library's typed outcomes: one exhaustive switch per type.
 */

import type { SaveError } from "../../storage/local";
import type { StoreError } from "../../storage/loopStore";
import type { IncomingProblem } from "../../storage/share";
import { assertNever } from "../../model/types";

/** Why pasted JSON or a link couldn't be opened, plus any per-field errors. */
export function incomingText(problem: IncomingProblem): { text: string; errors: string[] } {
  switch (problem.kind) {
    case "empty":
      return { text: "Paste some JSON first.", errors: [] };
    case "notJson":
      return { text: `That isn't JSON (${problem.message}).`, errors: [] };
    case "unreadableLink":
      return {
        text: "This link can't be read. It may have been cut short when it was copied.",
        errors: [],
      };
    case "invalid":
      return {
        text: "This isn't a song or backing track the app can open:",
        errors: problem.errors,
      };
    default:
      return assertNever(problem);
  }
}

/** Why recordings couldn't be copied (Duplicate, Keep). */
export function storeErrorText(error: StoreError): string {
  switch (error.kind) {
    case "quotaExceeded":
      return "The device is out of space for recordings.";
    case "unavailable":
      return `Recordings can't be reached on this device (${error.message}).`;
    case "failed":
      return `Copying the recordings failed (${error.message}).`;
    default:
      return assertNever(error);
  }
}

/** Why autosave failed. Shown until a save works again. */
export function saveErrorText(error: SaveError): string {
  switch (error.kind) {
    case "quotaExceeded":
      return "Your changes can't be saved: this device's storage is full. Delete items you don't need, or your latest changes are lost when the page reloads.";
    case "failed":
      return `Your changes can't be saved on this device (${error.message}). They're lost when the page reloads.`;
    default:
      return assertNever(error);
  }
}

/** Something the stage tells you once: what a link or import did, or a reset library. */
export type AppNotice =
  /** The saved library didn't read at startup; its text was kept under `backupKey`. */
  | { kind: "libraryReset"; backupKey: string }
  | { kind: "linkProblem"; problem: IncomingProblem }
  | { kind: "added"; title: string; origin: "shared" | "imported"; hadTakes: boolean }
  /** "Open in composer" made `title` from the backing track `from`. */
  | { kind: "composer"; title: string; from: string };

export interface NoticeView {
  tone: "info" | "error";
  text: string;
  errors: string[];
}

export function noticeView(notice: AppNotice): NoticeView {
  switch (notice.kind) {
    case "libraryReset":
      return {
        tone: "error",
        text: `Your saved library couldn't be read, so the app started fresh. A backup was kept on this device (${notice.backupKey}).`,
        errors: [],
      };
    case "linkProblem": {
      const { text, errors } = incomingText(notice.problem);
      return { tone: "error", text: `Couldn't open the shared link. ${text}`, errors };
    }
    case "added": {
      const how = notice.origin === "shared" ? "Opened a shared link:" : "Imported";
      const takes = notice.hadTakes ? " Its recordings weren't included." : "";
      return {
        tone: "info",
        text: `${how} “${notice.title}” is now in your library.${takes}`,
        errors: [],
      };
    }
    case "composer":
      return {
        tone: "info",
        text: `“${notice.title}” is a new song in your library. “${notice.from}” stays as it was; nothing syncs back.`,
        errors: [],
      };
    default:
      return assertNever(notice);
  }
}
