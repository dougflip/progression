/** New, empty docs: what "+ New song" creates. Pure. */

import { DEFAULT_INSTRUMENTS, PPQ, type SectionId, type Song } from "../model/schema";

/** A minimal valid song: one empty 4-bar section in C, ♩ 120, 4/4. */
export function blankSong(): Song {
  const id = "a" as SectionId;
  return {
    version: 2,
    kind: "song",
    title: "New song",
    key: "C",
    ppq: PPQ,
    defaults: {
      tempo: 120,
      meter: { beatsPerBar: 4, beatUnit: 4 },
      swing: 0,
      voicing: "voice-lead-loop",
    },
    instruments: structuredClone(DEFAULT_INSTRUMENTS),
    patches: {},
    sections: [
      {
        id,
        name: "A",
        bars: 4,
        overrides: {},
        chords: [],
        drums: {},
        parts: { bass: [] },
        loops: [],
      },
    ],
    arrangement: [id],
  };
}
