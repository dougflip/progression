import { describe, expect, it } from "vitest";
import { BackingTrack, Song, type Meter, type SectionId } from "../model/schema";
import { blankSong } from "./blank";
import { generateSong } from "./generate";
import {
  chordInspector,
  followCell,
  gridChoices,
  gridView,
  lengthText,
  noteInspector,
  pitchLabel,
  placeText,
  usableGrid,
} from "./grid";
import { STYLES } from "./styles";

const A = "a" as SectionId;
const four = { beatsPerBar: 4, beatUnit: 4 } as const;
const I = { root: { degree: 1 }, quality: "major" } as const;

function song(section: Partial<Song["sections"][number]> = {}, meter: Meter = four): Song {
  const s = blankSong();
  return Song.parse({
    ...s,
    key: "Eb",
    defaults: { ...s.defaults, meter },
    sections: [{ ...s.sections[0], ...section }],
  });
}

describe("grids", () => {
  it("offers the grids a bar divides into", () => {
    expect(gridChoices(four)).toEqual(["eighth", "sixteenth", "eighthTriplet"]);
    expect(gridChoices({ beatsPerBar: 7, beatUnit: 8 })).toEqual(["eighth", "sixteenth"]);
    expect(usableGrid({ beatsPerBar: 9, beatUnit: 8 }, "eighthTriplet")).toBe("sixteenth");
  });
});

describe("words", () => {
  it("says where and how long", () => {
    expect(placeText(0, four)).toBe("bar 1");
    expect(placeText(192 + 96 + 24, four)).toBe("bar 2 · beat 3.5");
    expect(lengthText(384, four)).toBe("2 bars");
    expect(lengthText(48, four)).toBe("1 beat");
    expect(lengthText(72, four)).toBe("1.5 beats");
    expect(lengthText(24, { beatsPerBar: 6, beatUnit: 8 })).toBe("1 beat");
  });

  it("labels bass pitches", () => {
    expect(pitchLabel({ kind: "chordTone", tone: 1 }, "C")).toBe("R");
    expect(pitchLabel({ kind: "chordTone", tone: 5, octave: -1 }, "C")).toBe("5↓");
    expect(pitchLabel({ kind: "scaleDegree", step: { degree: 3, accidental: -1 } }, "C")).toBe(
      "Eb",
    );
    expect(pitchLabel({ kind: "chromatic", semitones: 6, octave: 2 }, "Eb")).toBe("A↑↑");
  });
});

describe("gridView", () => {
  const s = song({
    chords: [{ ...I, start: 96, duration: 192 }],
    drums: { kick: [0, 30], ride: [48] },
    parts: {
      bass: [
        { start: 0, duration: 48, pitch: { kind: "chordTone", tone: 1 } },
        { start: 24, duration: 24, pitch: { kind: "chordTone", tone: 3 } },
        { start: 744, duration: 96, pitch: { kind: "chordTone", tone: 5 } },
      ],
    },
  });

  it("has a cell per grid step with bar and beat lines", () => {
    const v = gridView(s, A, "Eb", "eighth", STYLES);
    expect(v.cells).toHaveLength(32);
    expect(v.cellsPerBar).toBe(8);
    expect(v.cells.slice(0, 3).map((c) => c.line)).toEqual(["bar", "none", "beat"]);
    expect(v.cells[2]!.place).toBe("bar 1 · beat 2");
  });

  it("places chords and notes in cells, names in the key", () => {
    const v = gridView(s, A, "Eb", "sixteenth", STYLES);
    expect(v.chords).toEqual([{ index: 0, left: 8, width: 16, numeral: "I", name: "Eb" }]);
    // The first note is cut by the next; the last is drawn to the section's end.
    expect(v.bass.map((n) => [n.left, n.width, n.label])).toEqual([
      [0, 2, "R"],
      [2, 2, "3"],
      [62, 2, "5"],
    ]);
  });

  it("shows the main drums, any other with hits, and the rest under more", () => {
    const v = gridView(s, A, "Eb", "eighth", STYLES);
    expect(v.drums.map((d) => d.drum)).toEqual([
      "kick",
      "snare",
      "hat",
      "hatOpen",
      "crash",
      "ride",
    ]);
    expect(v.moreDrums.map((d) => d.drum)).toEqual(["rideBell", "tom", "tom2", "clap"]);
    // 30 is off the eighth grid: it shows in the cell it starts in.
    expect(v.drums[0]!.hits.slice(0, 3)).toEqual([true, true, false]);
  });

  it("falls back to sixteenths when the meter can't have the grid", () => {
    const v = gridView(song({}, { beatsPerBar: 7, beatUnit: 8 }), A, "C", "eighthTriplet", STYLES);
    expect(v.grid).toBe("sixteenth");
    expect(v.cellsPerBar).toBe(14);
  });

  it("says where each part came from", () => {
    const gen = generateSong(
      BackingTrack.parse({
        version: 2,
        kind: "backingTrack",
        title: "G",
        key: "C",
        tempo: 100,
        style: { kind: "builtin", id: "rock" },
        drums: "busy",
        bass: "simple",
        voicing: "root",
        sections: [{ id: "a", name: "A", progression: "I", barsPerChord: 1 }],
        arrangement: ["a"],
      }),
      STYLES,
    );
    expect(gridView(gen, A, "C", "eighth", STYLES).origins).toEqual({
      drums: "from Rock busy",
      bass: "from Rock simple",
    });
    expect(gridView(s, A, "C", "eighth", STYLES).origins).toEqual({
      drums: "your own",
      bass: "your own",
    });
    expect(gridView(song(), A, "C", "eighth", STYLES).origins.drums).toBe("empty");
  });
});

describe("following the playhead", () => {
  it("stays put while the playhead is in view, else turns to its bar", () => {
    // 16 cells a bar, 16 visible.
    expect(followCell(5, 0, 16, 16)).toBeUndefined();
    expect(followCell(16, 0, 16, 16)).toBe(16);
    expect(followCell(40, 16, 16, 16)).toBe(32);
    // Wrapping back to bar 1 of a looped section.
    expect(followCell(0, 48, 16, 16)).toBe(0);
    // Less than a bar fits: the playhead's own cell.
    expect(followCell(12.5, 0, 10, 16)).toBe(12);
  });
});

describe("inspectors", () => {
  it("a chord's steps stay within its neighbours", () => {
    const s = song({
      chords: [
        { ...I, start: 0, duration: 192 },
        { ...I, start: 192, duration: 96 },
      ],
    });
    expect(chordInspector(s, A, 0, "C", "eighth")).toMatchObject({
      harmony: { root: { degree: 1 }, quality: "major" },
      place: "bar 1",
      length: "1 bar",
      steps: { earlier: undefined, later: undefined, shorter: 168, longer: undefined },
    });
    expect(chordInspector(s, A, 1, "C", "eighth")!.steps).toEqual({
      earlier: undefined,
      later: 216,
      shorter: 72,
      longer: 120,
    });
    expect(chordInspector(s, A, 5, "C", "eighth")).toBeUndefined();
  });

  it("a note can't step onto another's start", () => {
    const s = song({
      parts: {
        bass: [
          { start: 0, duration: 24, pitch: { kind: "chordTone", tone: 1 } },
          { start: 24, duration: 24, pitch: { kind: "chordTone", tone: 5 } },
        ],
      },
    });
    const v = noteInspector(s, A, 0, "Eb", "eighth")!;
    expect(v).toMatchObject({
      steps: { earlier: undefined, later: undefined, shorter: undefined, longer: 48 },
      label: "R",
    });
    expect(v.degrees[2]).toBe("G");
    expect(v.chromatic[1]).toBe("E");
  });
});
