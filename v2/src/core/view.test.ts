import { describe, expect, it } from "vitest";
import type { PlayScope } from "../model/runtime";
import { BackingTrack, Song, type SectionId } from "../model/schema";
import { generateSong } from "./generate";
import { DEFAULT_PRACTICE } from "./settings";
import { STYLES } from "./styles";
import {
  grooveOptions,
  nowView,
  playerView,
  SECTION_COLORS,
  sectionColor,
  sectionCardsView,
  soundOptions,
  sectionSettings,
  songOrderView,
  songRowView,
  takeRowsView,
} from "./view";

const ARR: PlayScope = { kind: "arrangement" };
const id = (s: string) => s as SectionId;

const bt = BackingTrack.parse({
  version: 2,
  kind: "backingTrack",
  title: "Recipe",
  key: "Eb",
  tempo: 100,
  style: { kind: "builtin", id: "pop" },
  drums: "simple",
  bass: "simple",
  voicing: "root",
  sections: [
    { id: "a", name: "Verse", progression: "I bVII7:1 IV/I:2", barsPerChord: 2 },
    { id: "b", name: "Chorus", progression: "vi", barsPerChord: 1, bass: "busy", tempo: 120 },
  ],
  arrangement: ["a", "b", "a"],
});

describe("sectionSettings", () => {
  it("backing track: marks section overrides, everything else comes from the recipe", () => {
    expect(sectionSettings(bt, id("b"))).toEqual({
      kind: "backingTrack",
      drumsStyle: { value: { kind: "builtin", id: "pop" }, from: "song" },
      bassStyle: { value: { kind: "builtin", id: "pop" }, from: "song" },
      drums: { value: "simple", from: "song" },
      bass: { value: "busy", from: "section" },
      tempo: { value: 120, from: "section" },
      voicing: { value: "root", from: "song" },
      instruments: {
        chords: { value: { kind: "builtin", id: "pad-v1" }, from: "song" },
        bass: { value: { kind: "builtin", id: "bass-v1" }, from: "song" },
        drums: { value: { kind: "builtin", id: "kit-v1" }, from: "song" },
      },
    });
  });

  it("backing track: each part's style resolves on its own, section before track", () => {
    const split = BackingTrack.parse({
      ...bt,
      bassStyle: { kind: "builtin", id: "funk" },
      sections: [
        { ...bt.sections[0], style: { kind: "builtin", id: "rock" } },
        { ...bt.sections[1], drumsStyle: { kind: "builtin", id: "ballad" } },
      ],
    });
    const a = sectionSettings(split, id("a"));
    const b = sectionSettings(split, id("b"));
    if (a.kind !== "backingTrack" || b.kind !== "backingTrack") throw new Error("backing");
    // A section's `style` covers both parts, over the track's bassStyle.
    expect(a.drumsStyle).toEqual({ value: { kind: "builtin", id: "rock" }, from: "section" });
    expect(a.bassStyle).toEqual({ value: { kind: "builtin", id: "rock" }, from: "section" });
    expect(b.drumsStyle).toEqual({ value: { kind: "builtin", id: "ballad" }, from: "section" });
    expect(b.bassStyle).toEqual({ value: { kind: "builtin", id: "funk" }, from: "song" });
  });

  it("backing track: instruments come from the section, else the track, else the default", () => {
    const withSounds = BackingTrack.parse({
      ...bt,
      instruments: { chords: { kind: "builtin", id: "piano-v1" } },
      sections: [
        bt.sections[0],
        { ...bt.sections[1], instruments: { bass: { kind: "builtin", id: "bass-electric-v1" } } },
      ],
    });
    const s = sectionSettings(withSounds, id("b"));
    expect(s.instruments).toEqual({
      chords: { value: { kind: "builtin", id: "piano-v1" }, from: "song" },
      bass: { value: { kind: "builtin", id: "bass-electric-v1" }, from: "section" },
      drums: { value: { kind: "builtin", id: "kit-v1" }, from: "song" },
    });
  });

  it("song: marks overrides per setting and per instrument", () => {
    const song = structuredClone(generateSong(bt, STYLES)) as Song;
    song.sections[0].overrides = {
      swing: 0.5,
      instruments: { bass: { kind: "builtin", id: "bass-v1" } },
    };
    const s = sectionSettings(Song.parse(song), id("a"));
    expect(s).toMatchObject({
      kind: "song",
      tempo: { value: 100, from: "song" },
      swing: { value: 0.5, from: "section" },
      instruments: {
        chords: { value: { id: "pad-v1" }, from: "song" },
        bass: { value: { id: "bass-v1" }, from: "section" },
      },
    });
  });

  it("the generated song loses which settings were overridden; the recipe keeps it", () => {
    // Why views take the doc, not the generated song: the seed holds resolved values.
    const fromSong = sectionSettings(generateSong(bt, STYLES), id("b"));
    expect(fromSong.kind === "song" && fromSong.tempo.from).toBe("section");
    expect(sectionSettings(bt, id("b"))).toMatchObject({ bass: { from: "section" } });
  });
});

describe("playerView", () => {
  it("shows the section, chips with numerals, names and bar spans", () => {
    const v = playerView(bt, DEFAULT_PRACTICE, { arrIdx: 0, lap: 0, bar: 2 }, ARR, STYLES);
    expect(v).toMatchObject({
      title: "Recipe",
      kind: "backingTrack",
      key: "Eb",
      keys: ["Eb"],
      lap: 0,
      arrIdx: 0,
      section: { id: "a", name: "Verse", bars: 5, bar: 2 },
      meter: { beatsPerBar: 4, beatUnit: 4 },
      barLength: 192,
    });
    expect(v.chips.map((c) => [c.numeral, c.name, c.bars])).toEqual([
      ["I", "Eb", [0, 1]],
      ["bVII7", "Db7", [2]],
      ["IV/I", "Ab/Eb", [3, 4]],
    ]);
    expect(v.arrangement.map((e) => `${e.arrIdx}:${e.name}`)).toEqual([
      "0:Verse",
      "1:Chorus",
      "2:Verse",
    ]);
  });

  it("sizes the road by bars and colours sections by their place in the doc", () => {
    const v = playerView(bt, DEFAULT_PRACTICE, { arrIdx: 1, lap: 0, bar: 0 }, ARR, STYLES);
    expect(v.arrangement.map((e) => [e.name, e.bars, e.color])).toEqual([
      ["Verse", 5, 0],
      ["Chorus", 1, 1],
      ["Verse", 5, 0],
    ]);
    expect(v.section).toMatchObject({ name: "Chorus", color: 1 });
  });

  it("section colours wrap around the palette", () => {
    const sections = Array.from({ length: SECTION_COLORS + 1 }, (_, i) => ({
      id: `s${i}`,
      name: `S${i}`,
      progression: "I",
      barsPerChord: 1,
    }));
    const many = BackingTrack.parse({ ...bt, sections, arrangement: sections.map((s) => s.id) });
    const song = generateSong(many, STYLES);
    expect(sectionColor(song, id(`s${SECTION_COLORS}`))).toBe(0);
    expect(sectionColor(song, id("s1"))).toBe(1);
  });

  it("names chords in the lap's key while cycling", () => {
    const practice = { ...DEFAULT_PRACTICE, cycle: { kind: "fifths" as const } };
    const v = playerView(bt, practice, { arrIdx: 1, lap: 1, bar: 0 }, ARR, STYLES);
    expect(v.keys[0]).toBe("Eb"); // the first lap keeps the song key's spelling
    expect(v.keys[2]).toBe("F"); // later laps: fifths spell with sharps (keys[1] is A#)
    expect(v).toMatchObject({ key: "A#", lap: 1 });
    expect(v.chips[0]!.name).toBe("Gm");
  });

  it("has no current arrangement entry while looping a section", () => {
    const v = playerView(
      bt,
      DEFAULT_PRACTICE,
      { arrIdx: 0, lap: 0, bar: 0 },
      { kind: "section", sectionId: id("b") },
      STYLES,
    );
    expect(v.arrIdx).toBeUndefined();
    expect(v.section.name).toBe("Chorus");
  });

  it("gives sub-bar chords and chords in other meters the right bars", () => {
    const song = Song.parse({
      ...structuredClone(generateSong(bt, STYLES)),
      sections: [
        {
          ...structuredClone(generateSong(bt, STYLES).sections[0]),
          overrides: { meter: { beatsPerBar: 3, beatUnit: 4 } },
          bars: 3,
          chords: [
            { start: 0, duration: 72, root: { degree: 1 }, quality: "major" },
            { start: 72, duration: 216, root: { degree: 5 }, quality: "major" },
            { start: 288, duration: 144, root: { degree: 4 }, quality: "major" },
          ],
          drums: {},
          parts: { bass: [] },
        },
        structuredClone(generateSong(bt, STYLES).sections[1]),
      ],
    });
    const v = playerView(song, DEFAULT_PRACTICE, { arrIdx: 0, lap: 0, bar: 0 }, ARR, STYLES);
    expect(v.barLength).toBe(144);
    expect(v.chips.map((c) => c.bars)).toEqual([[0], [0, 1], [2]]);
  });
});

describe("the studio", () => {
  it("songRowView: a backing track's song-level values, each groove named", () => {
    const split = BackingTrack.parse({ ...bt, bassStyle: { kind: "builtin", id: "funk" } });
    expect(songRowView(split)).toEqual({
      kind: "backingTrack",
      key: "Eb",
      tempo: 100,
      voicing: "root",
      sounds: {
        chords: { kind: "builtin", id: "pad-v1" },
        bass: { kind: "builtin", id: "bass-v1" },
      },
      grooves: {
        drums: { style: { kind: "builtin", id: "pop" }, variant: "simple", text: "Pop simple" },
        bass: { style: { kind: "builtin", id: "funk" }, variant: "simple", text: "Funk simple" },
      },
    });
    expect(songRowView(generateSong(bt, STYLES))).toMatchObject({ kind: "song", tempo: 100 });
  });

  it("grooveOptions: every style × variant, drawn from the style data", () => {
    const drums = grooveOptions("drums", STYLES);
    expect(drums).toHaveLength(Object.keys(STYLES).length * 2);
    const pop = drums.find((o) => o.style.id === "pop" && o.variant === "simple")!;
    expect(pop).toMatchObject({ name: "Pop", variantName: "Simple" });
    const row = (label: string) =>
      pop.rows
        .find((r) => r.label === label)!
        .steps.map((x) => (x ? "x" : "."))
        .join("");
    expect(row("Kick")).toBe("x.......x.......");
    expect(row("Snare")).toBe("....x.......x...");
    expect(row("Cymbals")).toBe("x.x.x.x.x.x.x.x.");

    const bass = grooveOptions("bass", STYLES).find(
      (o) => o.style.id === "pop" && o.variant === "simple",
    )!;
    expect(bass.rows.map((r) => r.label)).toEqual(["Major", "Minor"]);
    expect(bass.rows[0]!.steps.map((x) => (x ? "x" : ".")).join("")).toBe("x...x...x...x...");
  });

  describe("nowView", () => {
    const at = (arrIdx: number, bar: number) => ({ arrIdx, lap: 0, bar });
    const now = (pos: ReturnType<typeof at>, chord?: number, practice = DEFAULT_PRACTICE) =>
      nowView(bt, practice, pos, ARR, undefined, chord, STYLES);

    it("names the sounding chord, the section and bar, and the next chord", () => {
      // Verse: I (2 bars) bVII7 (1) IV/I (2); Chorus: vi.
      expect(now(at(0, 0), 0)).toEqual({ chord: "Eb", section: "Verse", bar: 1, next: "Db7" });
      expect(now(at(0, 3), 2)).toEqual({ chord: "Ab/Eb", section: "Verse", bar: 4, next: "Cm" });
    });

    it("without a sounding chord, uses the chord in the bar", () => {
      expect(now(at(0, 1))).toMatchObject({ chord: "Eb", next: "Db7" });
    });

    it("follows the transport: repeats in manual advance, a queued jump", () => {
      const manual = { ...DEFAULT_PRACTICE, advance: "manual" as const };
      expect(now(at(1, 0), 0, manual)).toMatchObject({ chord: "Cm", next: "Cm" });
      const jumped = nowView(
        bt,
        DEFAULT_PRACTICE,
        at(0, 0),
        ARR,
        { kind: "chord", arrIdx: 1, bar: 0, chordIndex: 0 },
        0,
        STYLES,
      );
      expect(jumped.next).toBe("Db7"); // the next chord in the section still comes first
      const sectionJump = nowView(
        bt,
        DEFAULT_PRACTICE,
        at(0, 3),
        ARR,
        { kind: "section", arrIdx: 2 },
        2,
        STYLES,
      );
      expect(sectionJump.next).toBe("Eb");
    });
  });
});

describe("section cards and the song order", () => {
  it("a card per section: tokens named in the key, bars, overrides marked", () => {
    const [verse, chorus] = sectionCardsView(bt, "Eb");
    expect(verse).toMatchObject({
      id: "a",
      name: "Verse",
      bars: 5,
      color: 0,
      plays: 2,
      takes: 0,
      tokens: [
        { numeral: "I", name: "Eb", bars: 2, ownBars: false },
        { numeral: "bVII7", name: "Db7", bars: 1, ownBars: true },
        { numeral: "IV/I", name: "Ab/Eb", bars: 2, ownBars: true },
      ],
      grooves: {
        drums: { text: "Pop simple", from: "song" },
        bass: { text: "Pop simple", from: "song" },
      },
      tempo: { value: 100, from: "song" },
      sounds: { chords: { from: "song" }, bass: { from: "song" } },
    });
    expect(chorus).toMatchObject({
      color: 1,
      plays: 1,
      grooves: {
        drums: { text: "Pop simple", from: "song" },
        bass: { text: "Pop busy", from: "section" },
      },
      tempo: { value: 120, from: "section" },
    });
    // Names follow the key asked for (the lap's key while cycling).
    expect(sectionCardsView(bt, "A")[1]!.tokens[0]).toMatchObject({ name: "F#m" });
  });

  it("a song's cards: chords from its events, lengths in bars or beats, its own meter and swing", () => {
    const song = Song.parse({
      ...generateSong(bt, STYLES),
      sections: generateSong(bt, STYLES).sections.map((s, i) =>
        i === 1
          ? {
              ...s,
              bars: 2,
              overrides: { meter: { beatsPerBar: 3, beatUnit: 4 }, swing: 0.33 },
              chords: [
                { start: 0, duration: 96, root: { degree: 6, accidental: 0 }, quality: "minor" },
                { start: 144, duration: 144, root: { degree: 4, accidental: 0 }, quality: "major" },
              ],
              drums: {},
              parts: { bass: [] },
            }
          : s,
      ),
    });
    const [verse, chorus] = sectionCardsView(song, "C");
    expect(verse).toMatchObject({ kind: "song", bars: 5, ownMeter: false, plays: 2 });
    expect(verse!.tokens[0]).toEqual({
      kind: "chord",
      index: 0,
      numeral: "I",
      name: "C",
      bars: 2,
      length: "2 bars",
    });
    expect(chorus).toMatchObject({
      kind: "song",
      ownMeter: true,
      meter: { value: { beatsPerBar: 3, beatUnit: 4 }, from: "section" },
      swing: { value: 0.33, from: "section" },
      voicing: { from: "song" },
      tokens: [
        { kind: "chord", index: 0, numeral: "vi", name: "Am", length: "2 beats" },
        { kind: "gap", length: "1 beat" },
        { kind: "chord", index: 1, numeral: "IV", name: "F", length: undefined },
      ],
    });
  });

  it("a song card shows a gap token where no chord sounds, and no tokens when it has no chords", () => {
    const base = generateSong(bt, STYLES);
    const song = Song.parse({
      ...base,
      sections: base.sections.map((s, i) =>
        i === 0
          ? {
              ...s,
              bars: 4,
              chords: [{ start: 192, duration: 192, root: { degree: 5 }, quality: "major" }],
              drums: {},
              parts: { bass: [] },
            }
          : { ...s, chords: [] },
      ),
    });
    const [first, second] = sectionCardsView(song, "C");
    expect(first!.tokens).toEqual([
      { kind: "gap", bars: 1, length: undefined },
      { kind: "chord", index: 0, numeral: "V", name: "G", bars: 1, length: undefined },
      { kind: "gap", bars: 2, length: "2 bars" },
    ]);
    expect(second!.tokens).toEqual([]);
  });

  it("sound options: built-ins, then a song's own patches for the role", () => {
    const song = Song.parse({
      ...generateSong(bt, STYLES),
      patches: {
        lead: {
          kind: "synth",
          role: "chords",
          oscillator: { type: "sawtooth" },
          envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.3 },
          volume: -6,
        },
      },
    });
    expect(soundOptions(song, "chords").at(-1)).toEqual({ kind: "custom", id: "lead" });
    expect(soundOptions(song, "bass").every((r) => r.kind === "builtin")).toBe(true);
    expect(soundOptions(bt, "chords").every((r) => r.kind === "builtin")).toBe(true);
  });

  it("the song order folds repeats, with names and colours", () => {
    const doc = BackingTrack.parse({ ...bt, arrangement: ["a", "a", "b", "a"] });
    expect(songOrderView(doc)).toEqual([
      { sectionId: "a", name: "Verse", color: 0, count: 2, start: 0 },
      { sectionId: "b", name: "Chorus", color: 1, count: 1, start: 2 },
      { sectionId: "a", name: "Verse", color: 0, count: 1, start: 3 },
    ]);
  });
});

describe("loops", () => {
  const meter = { beatsPerBar: 4, beatUnit: 4 } as const;
  const withTakes = BackingTrack.parse({
    ...bt,
    sections: [
      {
        ...bt.sections[0],
        loops: [
          {
            id: "t1",
            name: "Take 1",
            bars: 4,
            gain: 0.5,
            recorded: { key: "Eb", tempo: 100, meter },
          },
          {
            id: "t2",
            name: "Harmony",
            bars: 4,
            gain: 1,
            muted: true,
            recorded: { key: "Eb", tempo: 96, meter },
          },
        ],
      },
      {
        ...bt.sections[1],
        loops: [
          {
            id: "t3",
            name: "Take 1",
            bars: 1,
            gain: 1,
            muted: true,
            recorded: { key: "Eb", tempo: 120, meter },
          },
        ],
      },
    ],
  });

  it("the road marks sections with a take that isn't muted", () => {
    const view = playerView(
      withTakes,
      DEFAULT_PRACTICE,
      { arrIdx: 0, lap: 0, bar: 0 },
      ARR,
      STYLES,
    );
    expect(view.arrangement.map((e) => e.loops)).toEqual([true, false, true]);
  });

  it("take rows: settings, warnings since recording, and problems", () => {
    const source = {
      song: generateSong(withTakes, STYLES),
      practice: DEFAULT_PRACTICE,
      doc: withTakes,
    };
    const rows = takeRowsView(source, id("a"), new Map([["t1", { kind: "missing" as const }]]));
    expect(rows).toEqual([
      {
        id: "t1",
        name: "Take 1",
        bars: 4,
        gain: 0.5,
        muted: false,
        warnings: [],
        problem: { kind: "missing" },
      },
      {
        id: "t2",
        name: "Harmony",
        bars: 4,
        gain: 1,
        muted: true,
        warnings: [{ kind: "tempoChanged", recorded: 96, now: 100 }],
        problem: undefined,
      },
    ]);
  });
});
