import { describe, expect, it } from "vitest";
import {
  BackingSection as BackingSectionSchema,
  BackingTrack,
  DEFAULT_INSTRUMENTS,
  Song,
  type SectionId,
  type SectionSeed,
} from "../model/schema";
import { backingSeed, generateSong, partStyle, regenerateSection } from "./generate";
import { STYLES } from "./styles";

const bt = BackingTrack.parse({
  version: 2,
  kind: "backingTrack",
  title: "Test",
  key: "G",
  tempo: 100,
  style: { kind: "builtin", id: "pop" },
  drums: "simple",
  bass: "simple",
  voicing: "voice-lead",
  sections: [
    { id: "a", name: "A", progression: "I vi:1 IV/I", barsPerChord: 2 },
    {
      id: "b",
      name: "B",
      progression: "ii7 V7",
      barsPerChord: 1,
      style: { kind: "builtin", id: "rock" },
      bass: "busy",
      tempo: 120,
    },
  ],
  arrangement: ["a", "b", "a"],
});
const id = (s: string) => s as SectionId;

describe("generateSong", () => {
  const song = generateSong(bt, STYLES);

  it("produces a valid song with the recipe's settings", () => {
    expect(Song.safeParse(song).error).toBeUndefined();
    expect(song).toMatchObject({
      title: "Test",
      key: "G",
      defaults: {
        tempo: 100,
        meter: { beatsPerBar: 4, beatUnit: 4 },
        swing: 0,
        voicing: "voice-lead",
      },
      instruments: { chords: { id: "pad-v1" }, bass: { id: "bass-v1" }, drums: { id: "kit-v1" } },
      arrangement: ["a", "b", "a"],
    });
  });

  it("lays chords out by bars-per-chord and :bars", () => {
    const [a] = song.sections;
    expect(a.bars).toBe(5);
    expect(a.chords.map((c) => [c.start, c.duration])).toEqual([
      [0, 384],
      [384, 192],
      [576, 384],
    ]);
    expect(a.chords[2]).toMatchObject({ root: { degree: 4 }, bass: { degree: 1 } });
  });

  it("repeats the style's drums every bar", () => {
    const [a] = song.sections;
    expect(a.drums.kick).toEqual(
      [0, 96].flatMap((t) => [0, 1, 2, 3, 4].map((b) => b * 192 + t)).sort((x, y) => x - y),
    );
    expect(Object.keys(a.drums).sort()).toEqual(Object.keys(STYLES.pop.drums.simple).sort());
  });

  it("picks the bass phrase by the chord sounding in each bar", () => {
    const [a] = song.sections;
    const bar = (b: number) =>
      a.parts.bass.filter((n) => n.start >= b * 192 && n.start < (b + 1) * 192);
    const tones = (b: number) =>
      bar(b).map((n) => (n.pitch.kind === "chordTone" ? n.pitch.tone : 0));
    expect(tones(0)).toEqual([1, 1, 5, 1]); // I: pop simple major
    expect(tones(2)).toEqual([1, 1, 1, 1]); // vi: minor phrase
    expect(bar(2)[0]!.start).toBe(384);
  });

  it("applies section overrides: style and variants into the seed, tempo into overrides", () => {
    const b = song.sections[1]!;
    expect(b.seed).toEqual({
      progression: "ii7 V7",
      barsPerChord: 1,
      style: { kind: "builtin", id: "rock" },
      drums: "simple",
      bass: "busy",
    });
    expect(b.overrides).toEqual({ tempo: 120 });
    expect(b.drums).toEqual({
      kick: [0, 72, 96, 192, 264, 288],
      snare: [48, 144, 240, 336],
      hat: Array.from({ length: 16 }, (_, i) => i * 24),
    });
  });

  it("is deep-frozen in dev builds, so in-place edits throw", () => {
    expect(() => {
      (song.sections[0].chords[0] as { start: number }).start = 1;
    }).toThrow(TypeError);
  });

  it("caches by input identity", () => {
    expect(generateSong(bt, STYLES)).toBe(song);
    expect(generateSong(structuredClone(bt), STYLES)).not.toBe(song);
  });
});

describe("split grooves (drumsStyle / bassStyle)", () => {
  const builtin = (id: "pop" | "rock" | "funk" | "ballad") => ({ kind: "builtin", id }) as const;

  it("partStyle: the section's own part style, its style, then the track's", () => {
    const track = { style: builtin("pop"), bassStyle: builtin("funk") };
    expect(partStyle(track, undefined, "drums")).toEqual(builtin("pop"));
    expect(partStyle(track, undefined, "bass")).toEqual(builtin("funk"));
    expect(partStyle(track, { style: builtin("rock") }, "bass")).toEqual(builtin("rock"));
    expect(partStyle(track, { drumsStyle: builtin("ballad") }, "drums")).toEqual(builtin("ballad"));
    expect(partStyle(track, { drumsStyle: builtin("ballad") }, "bass")).toEqual(builtin("funk"));
  });

  it("a seed names a part's style only when it differs from `style`", () => {
    expect(backingSeed(bt, bt.sections[0])).toEqual({
      progression: "I vi:1 IV/I",
      barsPerChord: 2,
      style: builtin("pop"),
      drums: "simple",
      bass: "simple",
    });
    const split = BackingTrack.parse({ ...bt, drumsStyle: builtin("rock") });
    expect(backingSeed(split, split.sections[0])).toMatchObject({
      style: builtin("pop"),
      drumsStyle: builtin("rock"),
    });
    expect(backingSeed(split, split.sections[0]).bassStyle).toBeUndefined();
  });

  it("changing the drum style leaves the bass unchanged, and the other way round", () => {
    const base = generateSong(bt, STYLES).sections[0];
    const drumsOnly = generateSong(
      BackingTrack.parse({ ...bt, drumsStyle: builtin("funk") }),
      STYLES,
    ).sections[0];
    expect(drumsOnly.parts).toEqual(base.parts);
    expect(drumsOnly.drums).not.toEqual(base.drums);
    expect(drumsOnly.drums.hat!.slice(0, 7)).toEqual(STYLES.funk.drums.simple.hat!.slice(0, 7));

    const bassOnly = generateSong(BackingTrack.parse({ ...bt, bassStyle: builtin("funk") }), STYLES)
      .sections[0];
    expect(bassOnly.drums).toEqual(base.drums);
    expect(bassOnly.parts).not.toEqual(base.parts);
  });

  it("regenerating from a split seed reproduces the section", () => {
    const split = BackingTrack.parse({
      ...bt,
      sections: [bt.sections[0], { ...bt.sections[1], bassStyle: builtin("ballad") }],
    });
    const song = generateSong(split, STYLES);
    const b = song.sections[1]!;
    expect(b.seed).toMatchObject({ style: builtin("rock"), bassStyle: builtin("ballad") });
    const again = regenerateSection(song, id("b"), b.seed!, STYLES).sections[1];
    expect(again).toEqual(b);
  });
});

describe("regenerateSection", () => {
  const seed: SectionSeed = {
    progression: "I IV",
    barsPerChord: 1,
    style: { kind: "builtin", id: "ballad" },
    drums: "busy",
    bass: "simple",
  };
  const base = structuredClone(generateSong(bt, STYLES));
  base.sections[0].name = "Intro";
  base.sections[0].overrides = { swing: 0.5 };
  base.sections[0].loops = [
    {
      id: "t1" as never,
      name: "Take 1",
      bars: 4,
      gain: 1,
      recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
    },
    {
      id: "t2" as never,
      name: "Take 2",
      bars: 1,
      gain: 0.5,
      recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
    },
  ];

  it("rebuilds content, keeps id, name, overrides; shortens loops to fit", () => {
    const next = regenerateSection(base, id("a"), seed, STYLES);
    expect(Song.safeParse(next).error).toBeUndefined();
    const a = next.sections[0];
    expect(a).toMatchObject({ id: "a", name: "Intro", bars: 2, overrides: { swing: 0.5 }, seed });
    expect(a.loops.map((t) => t.bars)).toEqual([2, 1]);
    expect(next.sections[1]).toEqual(base.sections[1]);
    expect(base.sections[0].bars).toBe(5); // input untouched
  });

  it("forces 4/4 when the song's default meter isn't", () => {
    const waltz = structuredClone(base);
    waltz.defaults.meter = { beatsPerBar: 3, beatUnit: 4 };
    const next = regenerateSection(waltz, id("a"), seed, STYLES);
    expect(next.sections[0].overrides.meter).toEqual({ beatsPerBar: 4, beatUnit: 4 });

    const back = regenerateSection({ ...next, defaults: base.defaults }, id("a"), seed, STYLES);
    expect(back.sections[0].overrides.meter).toBeUndefined();
  });
});

describe("backing-track takes", () => {
  it("ride along into the generated song's sections", () => {
    const take = {
      id: "t1",
      name: "Take 1",
      bars: 2,
      gain: 0.8,
      recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
    };
    const bt = BackingTrack.parse({
      version: 2,
      kind: "backingTrack",
      title: "Loops",
      key: "C",
      tempo: 120,
      style: { kind: "builtin", id: "rock" },
      drums: "simple",
      bass: "simple",
      voicing: "voice-lead",
      sections: [
        { id: "a", name: "A", progression: "I IV", barsPerChord: 1, loops: [take] },
        { id: "b", name: "B", progression: "V", barsPerChord: 1 },
      ],
      arrangement: ["a", "b"],
    });
    const song = generateSong(bt, STYLES);
    expect(song.sections[0].loops).toEqual([take]);
    expect(song.sections[1]!.loops).toEqual([]);
    expect(Song.safeParse(song).error).toBeUndefined();
  });

  it("are validated against the progression's length", () => {
    const r = BackingSectionSchema.safeParse({
      id: "a",
      name: "A",
      progression: "I IV",
      barsPerChord: 1,
      loops: [
        {
          id: "t1",
          name: "T",
          bars: 3,
          gain: 1,
          recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
        },
      ],
    });
    expect(r.error?.issues[0]?.message).toBe("take is 3 bars; the section has 2");
  });
});

describe("backing-track instruments", () => {
  const recipe = (extra: object, sectionExtra: object = {}) =>
    BackingTrack.parse({
      version: 2,
      kind: "backingTrack",
      title: "Sounds",
      key: "C",
      tempo: 120,
      style: { kind: "builtin", id: "rock" },
      drums: "simple",
      bass: "simple",
      voicing: "voice-lead",
      ...extra,
      sections: [
        { id: "a", name: "A", progression: "I IV", barsPerChord: 1, ...sectionExtra },
        { id: "b", name: "B", progression: "V", barsPerChord: 1 },
      ],
      arrangement: ["a", "b"],
    });
  const PIANO = { kind: "builtin", id: "piano-v1" } as const;
  const EPIANO = { kind: "builtin", id: "epiano-fm-v1" } as const;
  const EBASS = { kind: "builtin", id: "bass-electric-v1" } as const;

  it("are the defaults when the recipe names none", () => {
    const song = generateSong(recipe({}), STYLES);
    expect(song.instruments).toEqual(DEFAULT_INSTRUMENTS);
    expect(song.sections[0].overrides.instruments).toBeUndefined();
  });

  it("become the song's instruments; a role left out plays its default", () => {
    const song = generateSong(recipe({ instruments: { chords: PIANO, bass: EBASS } }), STYLES);
    expect(song.instruments).toEqual({
      chords: PIANO,
      bass: EBASS,
      drums: DEFAULT_INSTRUMENTS.drums,
    });
    expect(Song.safeParse(song).error).toBeUndefined();
  });

  it("a section's become its overrides", () => {
    const song = generateSong(
      recipe({ instruments: { chords: PIANO } }, { instruments: { chords: EPIANO } }),
      STYLES,
    );
    expect(song.sections[0].overrides.instruments).toEqual({ chords: EPIANO });
    expect(song.sections[1]!.overrides.instruments).toBeUndefined();
    expect(Song.safeParse(song).error).toBeUndefined();
  });
});
