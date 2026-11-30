import { describe, expect, it } from "vitest";
import { BackingTrack, SectionSeed, Song, type SectionId, type TakeId } from "../model/schema";
import { blankSong } from "./blank";
import { setSectionMeter } from "./edit";
import { generateSong } from "./generate";
import {
  addChord,
  addNote,
  chordAt,
  clearHits,
  deleteChord,
  deleteNote,
  moveChord,
  moveNote,
  noteAt,
  partOrigin,
  pitchOfKind,
  regeneratePart,
  resizeChord,
  resizeNote,
  seedPartGroove,
  seedProgression,
  setChord,
  setNotePitch,
  setSectionBars,
  toggleHit,
  withOctave,
} from "./sectionEdit";
import { STYLES } from "./styles";
import { isEmptyCut, remeterSection } from "./time";

const A = "a" as SectionId;
const BAR = 192;
const rock = { kind: "builtin", id: "rock" } as const;
const funk = { kind: "builtin", id: "funk" } as const;

const I = { root: { degree: 1 }, quality: "major" } as const;
const vi = { root: { degree: 6 }, quality: "minor" } as const;

/** blankSong with section A's content replaced. */
function song(section: Partial<Song["sections"][number]> = {}): Song {
  const s = blankSong();
  return Song.parse({ ...s, sections: [{ ...s.sections[0], ...section }] });
}
const sec = (s: Song) => s.sections[0];
const valid = (s: Song) => expect(Song.safeParse(s).success).toBe(true);

const generated = generateSong(
  BackingTrack.parse({
    version: 2,
    kind: "backingTrack",
    title: "Gen",
    key: "C",
    tempo: 100,
    style: rock,
    drums: "busy",
    bass: "simple",
    voicing: "root",
    sections: [{ id: "a", name: "A", progression: "I vi:2 IV", barsPerChord: 1 }],
    arrangement: ["a"],
  }),
  STYLES,
);

describe("drum hits", () => {
  it("toggles a hit at a cell's start, and clears any hit in the cell", () => {
    const one = toggleHit(song(), A, "kick", { start: 24, end: 48 });
    expect(sec(one).drums.kick).toEqual([24]);
    const off = song({ drums: { kick: [0, 30] } }); // 30 is off an eighth grid
    expect(sec(toggleHit(off, A, "kick", { start: 24, end: 48 })).drums.kick).toEqual([0]);
    expect(sec(toggleHit(one, A, "kick", { start: 24, end: 48 })).drums).toEqual({});
  });

  it("keeps hits sorted", () => {
    const s = toggleHit(song({ drums: { snare: [96, 288] } }), A, "snare", { start: 0, end: 12 });
    expect(sec(s).drums.snare).toEqual([0, 96, 288]);
    valid(s);
  });

  it("erase clears and never adds", () => {
    const s = song({ drums: { hat: [0, 24] } });
    expect(sec(clearHits(s, A, "hat", { start: 0, end: 12 })).drums.hat).toEqual([24]);
    expect(sec(clearHits(s, A, "hat", { start: 48, end: 60 })).drums.hat).toEqual([0, 24]);
  });
});

describe("chords", () => {
  it("adds a chord to the end of its bar, or up to the next chord", () => {
    const r = addChord(song(), A, 96, I);
    if (!r.ok) throw new Error();
    expect(sec(r.song).chords).toEqual([{ ...I, start: 96, duration: 96 }]);
    const r2 = addChord(r.song, A, 48, vi);
    if (!r2.ok) throw new Error();
    expect(r2.index).toBe(0);
    expect(sec(r2.song).chords[0]).toEqual({ ...vi, start: 48, duration: 48 });
    valid(r2.song);
  });

  it("refuses a start inside a chord or past the end", () => {
    const s = song({ chords: [{ ...I, start: 0, duration: BAR }] });
    expect(addChord(s, A, 48, vi)).toEqual({ ok: false, problem: { kind: "occupied" } });
    expect(addChord(s, A, 4 * BAR, vi)).toEqual({ ok: false, problem: { kind: "outside" } });
  });

  it("sets a chord's harmony, keeping its place; a slash bass can go", () => {
    const s = song({ chords: [{ ...I, start: 0, duration: BAR, bass: { degree: 3 } }] });
    expect(sec(setChord(s, A, 0, vi)).chords[0]).toEqual({ ...vi, start: 0, duration: BAR });
  });

  it("moves and resizes within its neighbours", () => {
    const s = song({
      chords: [
        { ...I, start: 0, duration: 96 },
        { ...vi, start: 192, duration: 192 },
      ],
    });
    const later = moveChord(s, A, 0, 96);
    expect(later.ok && sec(later.song).chords[0]!.start).toBe(96);
    expect(moveChord(s, A, 0, 120)).toEqual({ ok: false, problem: { kind: "overlaps" } });
    expect(moveChord(s, A, 1, 4 * BAR - 96)).toEqual({ ok: false, problem: { kind: "outside" } });
    const longer = resizeChord(s, A, 0, 192);
    expect(longer.ok && sec(longer.song).chords[0]!.duration).toBe(192);
    expect(resizeChord(s, A, 0, 200).ok).toBe(false);
    expect(resizeChord(s, A, 0, 0).ok).toBe(false);
  });

  it("deletes a chord", () => {
    const s = song({ chords: [{ ...I, start: 0, duration: BAR }] });
    expect(sec(deleteChord(s, A, 0)).chords).toEqual([]);
  });

  it("finds the chord at a tick", () => {
    const chords = [{ ...I, start: 48, duration: 48 }];
    expect(chordAt(chords, 0)).toBeUndefined();
    expect(chordAt(chords, 60)).toBe(0);
    expect(chordAt(chords, 96)).toBeUndefined();
  });
});

describe("bass notes", () => {
  it("adds a root note; one note per start", () => {
    const r = addNote(song(), A, 24, 24);
    if (!r.ok) throw new Error();
    expect(sec(r.song).parts.bass).toEqual([
      { start: 24, duration: 24, pitch: { kind: "chordTone", tone: 1 } },
    ]);
    expect(addNote(r.song, A, 24, 12)).toEqual({ ok: false, problem: { kind: "occupied" } });
    const r2 = addNote(r.song, A, 0, 12);
    expect(r2.ok && r2.index).toBe(0);
  });

  it("moves a note past another, keeping them sorted", () => {
    const s = song({
      parts: {
        bass: [
          { start: 0, duration: 24, pitch: { kind: "chordTone", tone: 1 } },
          { start: 24, duration: 24, pitch: { kind: "chordTone", tone: 5 } },
        ],
      },
    });
    const r = moveNote(s, A, 0, 48);
    if (!r.ok) throw new Error();
    expect(r.index).toBe(1);
    expect(sec(r.song).parts.bass.map((n) => n.start)).toEqual([24, 48]);
    expect(moveNote(s, A, 0, 24)).toEqual({ ok: false, problem: { kind: "occupied" } });
    valid(r.song);
  });

  it("sets pitch, resizes and deletes", () => {
    const s = song({
      parts: { bass: [{ start: 0, duration: 24, pitch: { kind: "chordTone", tone: 1 } }] },
    });
    const pitch = { kind: "scaleDegree", step: { degree: 3, accidental: -1 }, octave: 1 } as const;
    expect(sec(setNotePitch(s, A, 0, pitch)).parts.bass[0]!.pitch).toEqual(pitch);
    const r = resizeNote(s, A, 0, 48);
    expect(r.ok && sec(r.song).parts.bass[0]!.duration).toBe(48);
    expect(sec(deleteNote(s, A, 0)).parts.bass).toEqual([]);
  });

  it("finds the note sounding at a tick (cut by the next)", () => {
    const notes = [
      { start: 0, duration: 48, pitch: { kind: "chordTone", tone: 1 } },
      { start: 24, duration: 24, pitch: { kind: "chordTone", tone: 5 } },
    ] as const;
    expect(noteAt(notes, 12)).toBe(0);
    expect(noteAt(notes, 30)).toBe(1);
    expect(noteAt(notes, 48)).toBeUndefined();
  });
});

describe("setSectionBars", () => {
  const full = song({
    chords: [
      { ...I, start: 0, duration: 2 * BAR },
      { ...vi, start: 3 * BAR, duration: BAR },
    ],
    drums: { kick: [0, BAR, 3 * BAR] },
    parts: { bass: [{ start: 3 * BAR, duration: 24, pitch: { kind: "chordTone", tone: 1 } }] },
  });

  it("adds empty bars", () => {
    const r = setSectionBars(full, A, 6);
    if (!r.ok) throw new Error();
    expect(sec(r.song).bars).toBe(6);
    expect(isEmptyCut(r.cut)).toBe(true);
    valid(r.song);
  });

  it("drops what starts past the new end and clips a chord that ran over", () => {
    const r = setSectionBars(full, A, 1);
    if (!r.ok) throw new Error();
    expect(r.cut).toEqual({ chords: 1, hits: 2, notes: 1, shortChords: 1, shortNotes: 0 });
    expect(sec(r.song).chords).toEqual([{ ...I, start: 0, duration: BAR }]);
    expect(sec(r.song).drums.kick).toEqual([0]);
    valid(r.song);
  });

  it("refuses fewer bars than a take, or out of range", () => {
    const take = {
      id: "t" as TakeId,
      name: "Take 1",
      bars: 3,
      gain: 1,
      recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
    } as const;
    const s = song({ loops: [take] });
    expect(setSectionBars(s, A, 2)).toEqual({
      ok: false,
      problem: { kind: "shorterThanTake", takeBars: 3 },
    });
    expect(setSectionBars(s, A, 3).ok).toBe(true);
    expect(setSectionBars(s, A, 0).ok).toBe(false);
    expect(setSectionBars(s, A, 65).ok).toBe(false);
  });
});

describe("starting a part over", () => {
  it("a generated section's parts come from its seed, unedited", () => {
    expect(partOrigin(generated, A, "drums", STYLES)).toEqual({
      kind: "groove",
      groove: { style: rock, variant: "busy" },
      edited: false,
    });
    expect(partOrigin(generated, A, "bass", STYLES)).toMatchObject({ edited: false });
    const edited = toggleHit(generated, A, "clap", { start: 0, end: 12 });
    expect(partOrigin(edited, A, "drums", STYLES)).toMatchObject({ edited: true });
  });

  it("a meter change alone doesn't count as an edit", () => {
    const three = setSectionMeter(generated, A, { beatsPerBar: 3, beatUnit: 4 }).song;
    expect(partOrigin(three, A, "drums", STYLES)).toMatchObject({ edited: false });
    expect(partOrigin(three, A, "bass", STYLES)).toMatchObject({ edited: false });
    const five = setSectionMeter(generated, A, { beatsPerBar: 5, beatUnit: 4 }).song;
    expect(partOrigin(five, A, "bass", STYLES)).toMatchObject({ edited: false });
  });

  it("regenerates only that part, and records the pick in the seed", () => {
    const s = regeneratePart(generated, A, "drums", { style: funk, variant: "simple" }, STYLES);
    expect(sec(s).parts).toEqual(sec(generated).parts);
    expect(sec(s).chords).toEqual(sec(generated).chords);
    expect(sec(s).drums).not.toEqual(sec(generated).drums);
    expect(sec(s).seed).toMatchObject({ style: rock, drums: "simple", drumsStyle: funk });
    expect(partOrigin(s, A, "drums", STYLES)).toEqual({
      kind: "groove",
      groove: { style: funk, variant: "simple" },
      edited: false,
    });
    // Back to the seed's style: no own part style.
    const back = regeneratePart(s, A, "drums", { style: rock, variant: "busy" }, STYLES);
    expect(sec(back).drums).toEqual(sec(generated).drums);
    expect(sec(back).seed?.drumsStyle).toBeUndefined();
    valid(s);
  });

  it("the bass follows each bar's chord, and is silent where there's none", () => {
    const s = song({
      chords: [
        { ...I, start: 0, duration: BAR },
        { ...vi, start: 2 * BAR, duration: BAR },
      ],
    });
    const r = regeneratePart(s, A, "bass", { style: rock, variant: "simple" }, STYLES);
    const starts = sec(r).parts.bass.map((n) => Math.floor(n.start / BAR));
    expect(new Set(starts)).toEqual(new Set([0, 2]));
    valid(r);
  });

  it("a section without a seed gets one, its progression from its chords", () => {
    const s = song({
      chords: [
        { ...I, start: 0, duration: 2 * BAR },
        { ...vi, start: 3 * BAR, duration: BAR, bass: { degree: 3 } },
      ],
    });
    expect(seedProgression(sec(s), { beatsPerBar: 4, beatUnit: 4 })).toBe("I:3 vi/III");
    const r = regeneratePart(s, A, "drums", { style: funk, variant: "busy" }, STYLES);
    expect(sec(r).seed).toEqual({
      progression: "I:3 vi/III",
      barsPerChord: 1,
      style: funk,
      drums: "busy",
      bass: "busy",
      parts: ["drums"],
    });
    expect(partOrigin(r, A, "bass", STYLES)).toEqual({ kind: "empty" });
    valid(r);
  });

  it("a new seed covers only the part started over; the other stays your own", () => {
    const s = song({
      chords: [{ ...I, start: 0, duration: 4 * BAR }],
      parts: { bass: [{ start: 0, duration: 48, pitch: { kind: "chordTone", tone: 1 } }] },
    });
    const drums = regeneratePart(s, A, "drums", { style: funk, variant: "busy" }, STYLES);
    expect(partOrigin(drums, A, "drums", STYLES)).toMatchObject({ kind: "groove", edited: false });
    expect(partOrigin(drums, A, "bass", STYLES)).toEqual({ kind: "own" });
    expect(sec(drums).parts.bass).toEqual(sec(s).parts.bass);
    // Starting the bass over too: the seed covers both, so `parts` goes.
    const both = regeneratePart(drums, A, "bass", { style: funk, variant: "simple" }, STYLES);
    expect(sec(both).seed?.parts).toBeUndefined();
    expect(partOrigin(both, A, "bass", STYLES)).toMatchObject({ kind: "groove", edited: false });
    expect(partOrigin(both, A, "drums", STYLES)).toMatchObject({ kind: "groove", edited: false });
    valid(both);
    // The Start over picker marks the seed's groove only for a part it made.
    expect(seedPartGroove(drums, A, "drums")).toEqual({ style: funk, variant: "busy" });
    expect(seedPartGroove(drums, A, "bass")).toBeUndefined();
    expect(seedPartGroove(s, A, "drums")).toBeUndefined();
  });

  it("a seed lists each part once", () => {
    const seed = {
      progression: "I",
      barsPerChord: 1,
      style: funk,
      drums: "simple",
      bass: "simple",
    } as const;
    expect(SectionSeed.safeParse({ ...seed, parts: ["bass"] }).success).toBe(true);
    expect(SectionSeed.safeParse({ ...seed, parts: ["bass", "bass"] }).success).toBe(false);
    expect(SectionSeed.safeParse({ ...seed, parts: [] }).success).toBe(false);
  });

  it("an empty part is empty; one without a seed is your own", () => {
    expect(partOrigin(song(), A, "drums", STYLES)).toEqual({ kind: "empty" });
    expect(partOrigin(song({ drums: { kick: [0] } }), A, "drums", STYLES)).toEqual({
      kind: "own",
    });
  });

  it("in 3/4, a groove is what a meter change would make of it", () => {
    const three = { beatsPerBar: 3, beatUnit: 4 } as const;
    const four = { beatsPerBar: 4, beatUnit: 4 } as const;
    const s4 = regeneratePart(generated, A, "bass", { style: funk, variant: "busy" }, STYLES);
    const viaMeter = remeterSection(sec(s4), four, three).section;
    const in3 = regeneratePart(
      setSectionMeter(generated, A, three).song,
      A,
      "bass",
      { style: funk, variant: "busy" },
      STYLES,
    );
    expect(sec(in3).parts.bass).toEqual(viaMeter.parts.bass);
  });
});

describe("pitches", () => {
  it("switches kind keeping the octave, and sets octaves", () => {
    const p = { kind: "chordTone", tone: 5, octave: -1 } as const;
    expect(pitchOfKind(p, "chromatic")).toEqual({ kind: "chromatic", semitones: 0, octave: -1 });
    expect(pitchOfKind(p, "chordTone")).toEqual(p);
    expect(withOctave(p, 0)).toEqual({ kind: "chordTone", tone: 5 });
    expect(withOctave(p, 3)).toEqual({ kind: "chordTone", tone: 5, octave: 2 });
  });
});
