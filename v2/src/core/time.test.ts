import { describe, expect, it } from "vitest";
import { Section, type SectionId } from "../model/schema";
import {
  isEmptyCut,
  meterChoices,
  meterText,
  remeterSection,
  swingText,
  SWING_PRESETS,
  METERS,
} from "./time";

const FOUR = { beatsPerBar: 4, beatUnit: 4 } as const;
const THREE = { beatsPerBar: 3, beatUnit: 4 } as const;
const SIX_EIGHT = { beatsPerBar: 6, beatUnit: 8 } as const;
const tone1 = { kind: "chordTone", tone: 1 } as const;
const I = { degree: 1, accidental: 0 } as const;
const V = { degree: 5, accidental: 0 } as const;

// Two bars of 4/4 (192 ticks each).
const section = Section.parse({
  id: "a" as SectionId,
  name: "A",
  bars: 2,
  overrides: {},
  chords: [
    { start: 0, duration: 192, root: I, quality: "major" }, // fills bar 1
    { start: 192, duration: 168, root: V, quality: "dom7" }, // bar 2, into beat 4
  ],
  drums: { kick: [0, 96, 192, 288], hat: [144, 336] }, // hats on beat 4 only
  parts: {
    bass: [
      { start: 0, duration: 48, pitch: tone1 },
      { start: 144, duration: 96, pitch: tone1 }, // beat 4, rings into bar 2
      { start: 192, duration: 48, pitch: tone1 },
    ],
  },
  loops: [],
});

describe("meter and swing names", () => {
  it("names meters and offers the current one if it isn't a preset", () => {
    expect(meterText(SIX_EIGHT)).toBe("6/8");
    expect(meterChoices(FOUR)).toHaveLength(METERS.length);
    const odd = { beatsPerBar: 5, beatUnit: 8 } as const;
    expect(meterChoices(odd).at(-1)).toEqual(odd);
  });

  it("names swing: presets by name, anything else as a percentage", () => {
    expect(SWING_PRESETS.map((p) => p.amount)).toEqual([0, 0.33, 0.66]);
    expect(swingText(0)).toBe("Straight");
    expect(swingText(0.33)).toBe("Light swing");
    expect(swingText(0.66)).toBe("Heavy swing");
    expect(swingText(0.5)).toBe("Swing 50%");
  });
});

describe("remeterSection", () => {
  it("4/4 → 3/4: each bar keeps its place and loses beat 4", () => {
    const { section: s, cut } = remeterSection(section, FOUR, THREE);
    expect(cut).toEqual({ chords: 0, hits: 2, notes: 1, shortChords: 1, shortNotes: 0 });
    expect(s.bars).toBe(2);
    // The chord that filled bar 1 still does; the one into beat 4 ends at the bar line
    // (counted as shorter).
    expect(s.chords.map((c) => [c.start, c.duration])).toEqual([
      [0, 144],
      [144, 144],
    ]);
    expect(s.drums).toEqual({ kick: [0, 96, 144, 240] });
    expect(s.parts.bass.map((n) => [n.start, n.duration])).toEqual([
      [0, 48],
      [144, 48],
    ]);
    expect(Section.safeParse(s).success).toBe(true);
  });

  it("3/4 → 4/4: nothing is cut; chords that filled a bar stretch to fill it", () => {
    const three = remeterSection(section, FOUR, THREE).section;
    const { section: s, cut } = remeterSection(three, THREE, FOUR);
    expect(isEmptyCut(cut)).toBe(true);
    expect(s.chords.map((c) => [c.start, c.duration])).toEqual([
      [0, 192],
      [192, 192],
    ]);
    expect(s.drums.kick).toEqual([0, 96, 192, 288]);
  });

  it("drops a chord that starts past the new end, and leaves same-length meters alone", () => {
    const late = Section.parse({
      ...section,
      chords: [
        { start: 0, duration: 144, root: I, quality: "major" },
        { start: 144, duration: 48, root: V, quality: "major" },
      ],
    });
    expect(remeterSection(late, FOUR, THREE).cut.chords).toBe(1);
    const same = remeterSection(remeterSection(section, FOUR, THREE).section, THREE, SIX_EIGHT);
    expect(isEmptyCut(same.cut)).toBe(true);
  });

  it("never changes its input", () => {
    const before = structuredClone(section);
    remeterSection(section, FOUR, THREE);
    expect(section).toEqual(before);
  });
});
