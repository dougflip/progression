/**
 * The looper's words: why recording isn't possible, why a recording failed, what
 * changed since a take was recorded, and why a take is silent. One exhaustive switch
 * per type; the ⚙ Loops tab and the bench both use them.
 */

import type { RecordAvailability, TakeWarning } from "../core/looper";
import type { RecordError } from "../engine/looper";
import { storeErrorText } from "../engine/takes";
import type { LoopProblem } from "../model/runtime";
import { assertNever } from "../model/types";

/** Whether this device can record now: the core's answer, plus the browser's. */
export type LoopsAvailability =
  | RecordAvailability
  /** No getUserMedia or MediaRecorder (an old browser, or not a secure page). */
  | { kind: "unavailable"; reason: "unsupported" };

export type UnavailableReason = Extract<LoopsAvailability, { kind: "unavailable" }>["reason"];

export function unavailableText(reason: UnavailableReason): string {
  switch (reason) {
    case "cycle":
      return "Loops are off while cycling keys: a take is in one key.";
    case "unsupported":
      return "This browser can't record audio.";
    default:
      return assertNever(reason);
  }
}

export function recordErrorText(error: RecordError): string {
  switch (error.kind) {
    case "unavailable":
      return unavailableText(error.reason);
    case "busy":
      return "A recording is already under way.";
    case "micDenied":
      return "The microphone is blocked. Allow it in the browser's site settings, then try again.";
    case "noMic":
      return "No microphone found.";
    case "notSupported":
      return unavailableText("unsupported");
    case "micFailed":
      return `The microphone failed (${error.message}).`;
    case "emptyRecording":
      return "The browser recorded no audio. Try again.";
    case "saveFailed":
      return `Couldn't save the take: ${storeErrorText(error.error)}.`;
    default:
      return assertNever(error);
  }
}

export function warningText(w: TakeWarning): string {
  switch (w.kind) {
    case "keyChanged":
      return `Recorded in ${w.recorded}; the song is now in ${w.now}. It still plays in ${w.recorded}.`;
    case "tempoChanged":
      return `Recorded at ♩ ${w.recorded}; the song is now ♩ ${w.now}. It still plays, unstretched.`;
    case "meterChanged":
      return `Recorded in ${w.recorded}; the section is now in ${w.now}. It still plays, unstretched.`;
    default:
      return assertNever(w);
  }
}

export function problemText(problem: LoopProblem): string {
  switch (problem.kind) {
    case "missing":
      return "Its audio isn't on this device (recorded on another one, or site data was cleared). It's silent.";
    case "failed":
      return `Its audio couldn't load (${problem.error}). It's silent.`;
    default:
      return assertNever(problem);
  }
}
