/**
 * Song-level edits (the studio's song row). Pure: each takes a doc and returns a new
 * one; the input is never changed. Section edits come with the section cards.
 */

import type {
  BackingTrack,
  BuiltinPatchRef,
  Bpm,
  Doc,
  Role,
  StyleRef,
  Variant,
  Voicing,
} from "../model/schema";
import type { DeepReadonly } from "../model/types";
import { partStyle, type GroovePart } from "./generate";

type R<T> = DeepReadonly<T>;

/** One part's groove: a style and its simple/busy variant. */
export interface Groove {
  style: R<StyleRef>;
  variant: Variant;
}

/** A backing track's own groove for a part (what its sections inherit). */
export function trackGroove(bt: R<BackingTrack>, part: GroovePart): Groove {
  return { style: partStyle(bt, undefined, part), variant: bt[part] };
}

/**
 * Sets one part's groove on the track; the other part keeps what it plays. The
 * track is written in one form: `style` is the drums' style and `bassStyle` is set
 * only when the bass differs, so docs don't collect redundant fields.
 */
export function setTrackGroove(
  bt: R<BackingTrack>,
  part: GroovePart,
  groove: Groove,
): BackingTrack {
  const drums = part === "drums" ? groove : trackGroove(bt, "drums");
  const bass = part === "bass" ? groove : trackGroove(bt, "bass");
  const { drumsStyle: _d, bassStyle: _b, ...rest } = structuredClone(bt) as BackingTrack;
  const next: BackingTrack = {
    ...rest,
    style: { ...drums.style },
    drums: drums.variant,
    bass: bass.variant,
  };
  if (bass.style.id !== drums.style.id) next.bassStyle = { ...bass.style };
  return next;
}

/** The song tempo (a backing track's `tempo`, a song's default). */
export function setTempo(doc: R<Doc>, tempo: Bpm): Doc {
  switch (doc.kind) {
    case "backingTrack":
      return { ...doc, tempo } as BackingTrack;
    case "song":
      return { ...doc, defaults: { ...doc.defaults, tempo } } as Doc;
  }
}

/** The song voicing (a backing track's `voicing`, a song's default). */
export function setVoicing(doc: R<Doc>, voicing: Voicing): Doc {
  switch (doc.kind) {
    case "backingTrack":
      return { ...doc, voicing } as BackingTrack;
    case "song":
      return { ...doc, defaults: { ...doc.defaults, voicing } } as Doc;
  }
}

/** The song's sound for a role (built-ins only from the studio). */
export function setSound(doc: R<Doc>, role: Role, sound: BuiltinPatchRef): Doc {
  return { ...doc, instruments: { ...doc.instruments, [role]: { ...sound } } } as Doc;
}
