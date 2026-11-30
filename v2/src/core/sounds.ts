/**
 * The sound label map: what the UI calls each built-in patch. Every screen names a
 * sound through here, never by its patch id.
 */

import {
  BUILTIN_PATCH_ROLE,
  type BuiltinPatchId,
  type BuiltinPatchRef,
  type PatchRef,
  type Role,
} from "../model/schema";
import type { DeepReadonly } from "../model/types";

export interface SoundLabel {
  name: string;
  description: string;
}

export const SOUND_LABELS: Record<BuiltinPatchId, SoundLabel> = {
  "pad-v1": { name: "Pad", description: "Soft synth pad (v1's chords)" },
  "piano-v1": { name: "Piano", description: "Sampled grand piano" },
  "epiano-fm-v1": { name: "Electric piano", description: "FM electric piano, DX7 style" },
  "crunch-v1": { name: "Crunch", description: "Gritty, amp-like chord stab" },
  "bass-v1": { name: "Synth bass", description: "Round synth bass (v1's bass)" },
  "bass-electric-v1": { name: "Electric bass", description: "Sampled finger-played bass" },
  "kit-v1": { name: "Kit", description: "Sampled acoustic drum kit" },
};

/** A sound's display name. A custom patch (from the song's JSON) is named by its key. */
export function soundName(ref: DeepReadonly<PatchRef>): string {
  switch (ref.kind) {
    case "builtin":
      return SOUND_LABELS[ref.id].name;
    case "custom":
      return `${ref.id} (custom)`;
  }
}

/** The built-in sounds a role can play, in the label map's order (what pickers offer). */
export function builtinSounds(role: Role): BuiltinPatchRef[] {
  return (Object.keys(SOUND_LABELS) as BuiltinPatchId[])
    .filter((id) => BUILTIN_PATCH_ROLE[id] === role)
    .map((id) => ({ kind: "builtin", id }));
}

/** A sound's name and a line about it, for pickers. */
export function soundLabel(ref: DeepReadonly<PatchRef>): SoundLabel {
  switch (ref.kind) {
    case "builtin":
      return SOUND_LABELS[ref.id];
    case "custom":
      return { name: soundName(ref), description: "This song's own sound" };
  }
}
