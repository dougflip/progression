import { describe, expect, it } from "vitest";
import { generateSong } from "../core/generate";
import { STYLES } from "../core/styles";
import type { Meter, ShareEnvelope } from "../model/schema";
import { compactJson, expandEnvelope } from "./expand";
import { checkEnvelope } from "./link";
import { lengthName, positionName, showParts } from "./show";

const fixtures = import.meta.glob<ShareEnvelope>(["../../fixtures/*.json", "!**/frozen.json"], {
  import: "default",
  eager: true,
});
const fixture = (name: string) => fixtures[`../../fixtures/${name}.json`]!;
const FOUR: Meter = { beatsPerBar: 4, beatUnit: 4 };
const SIX_EIGHT: Meter = { beatsPerBar: 6, beatUnit: 8 };

describe("counting", () => {
  it.each([
    [0, FOUR, "1"],
    [12, FOUR, "1e"],
    [72, FOUR, "2+"],
    [180, FOUR, "4a"],
    [64, FOUR, "2+16"], // the middle 8th-note triplet of beat 2
    [24, SIX_EIGHT, "2"],
    [84, SIX_EIGHT, "4+"],
  ])("tick %i in %j is %s", (tick, meter, name) => {
    expect(positionName(tick, meter)).toBe(name);
  });

  it.each([
    [192, "1"],
    [72, "4."],
    [16, "8t"],
    [384, "2 bars"],
    [10, "10 ticks"],
  ])("%i ticks is %s", (ticks, name) => {
    expect(lengthName(ticks)).toBe(name);
  });
});

describe("showParts", () => {
  it("draws the drum grid and names the bass notes, straight (swing off)", () => {
    const text = showParts(fixture("song-overrides-slash-pitches"));
    expect(text).toContain(
      [
        "Verse (verse) · 4 bars · 4/4 · 92 bpm · a bar is 192 ticks",
        "  bar 1     |1e+a2e+a3e+a4e+a|1e+a2e+a3e+a4e+a|1e+a2e+a3e+a4e+a|1e+a2e+a3e+a4e+a|",
        "  kick      |x.......x.......|x.......x.......|x.......x.......|x.......x.......|",
        "  snare     |....x.......x...|....x.......x...|....x.......x...|....x.......x...|",
      ].join("\n"),
    );
    expect(text).toContain(
      "bar 1 [Ebmaj7]: 1 Eb2 (R) /4 · 2 G2 (3) /4 · 3 Bb2 (5) /4 · 4 D2 (7↓) /4",
    );
    // The bridge is 3/4 with swing; triplets are named, not rounded to the grid.
    expect(text).toContain("  bar 1     |1e+a2e+a3e+a|1e+a2e+a3e+a|");
    expect(text).toContain("1 F2 (R) /8t · 1+16 Ab2 (3) /8t · 1+32 C3 (5) /8t");
    // A note where no chord sounds is skipped by the engine, and says so.
    expect(text).toContain("4 — (no chord sounding) (9) /2");
  });

  it("lists hits between 16ths under the grid", () => {
    const text = showParts(fixture("song-sub-bar-triplets"));
    expect(text).toMatch(/between 16ths: .*hat 1\+16 of bar 3, 1\+32 of bar 3/);
  });

  it("works on backing tracks (their generated parts)", () => {
    const text = showParts(fixture("starter-i-vi-ii-v"));
    expect(text).toMatch(/^A \(a\) · 8 bars/);
    expect(text).toContain("bar 1 [C]: 1 C2 (R) /8");
  });
});

describe("expand", () => {
  const backing = Object.entries(fixtures).filter(([, env]) => env.doc.kind === "backingTrack");

  it.each(backing.map(([path, env]) => [path, env] as const))(
    "%s becomes the song it generates",
    (_, env) => {
      const expanded = expandEnvelope(env);
      expect(expanded.doc.kind).toBe("song");
      expect(expanded.practice).toEqual(env.practice);
      if (env.doc.kind !== "backingTrack") return;
      expect(expanded.doc).toEqual(generateSong(env.doc, STYLES));
      // What the agent saves and edits: compact JSON that parses back the same and checks.
      const reparsed = JSON.parse(compactJson(expanded)) as unknown;
      expect(reparsed).toEqual(JSON.parse(JSON.stringify(expanded)));
      expect(checkEnvelope(reparsed).ok).toBe(true);
    },
  );

  it("leaves a song as it is", () => {
    const env = fixture("song-swing");
    const { $comment: _, ...rest } = env;
    expect(expandEnvelope(env)).toEqual(rest);
  });
});

describe("compactJson", () => {
  it("puts short values on one line and fills long number lists", () => {
    const text = compactJson(
      { a: { b: 1 }, ticks: Array.from({ length: 40 }, (_, i) => i * 12) },
      60,
    );
    expect(text.split("\n")[1]).toBe('  "a": { "b": 1 },');
    expect(text.split("\n").every((l) => l.length <= 60)).toBe(true);
    expect(JSON.parse(text)).toEqual({
      a: { b: 1 },
      ticks: Array.from({ length: 40 }, (_, i) => i * 12),
    });
  });
});
