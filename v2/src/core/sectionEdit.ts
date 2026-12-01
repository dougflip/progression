/**
 * The section editor's edits: a song section's content, note by note. Drum hits,
 * chords and bass notes are added, moved, resized and removed here, keeping the
 * schema's section rules (`checkSection`): chords sorted and non-overlapping inside
 * the section, hits sorted and unique, notes sorted with one note per start. Also
 * the section's bars, and starting one part over from a groove. Pure.
 *
 * An edit that can fail returns a typed problem (as `setProgression` does) and the
 * song is unchanged; the editor only offers edits that fit, so a problem means a
 * stale tap.
 */

import {
  barLength,
  MAX_SECTION_BARS,
  type ChordEvent,
  type DrumInstrument,
  type Meter,
  type NoteEvent,
  type Pitch,
  type Section,
  type SectionId,
  type SectionSeed,
  type Song,
  type StyleRef,
  type Variant,
} from "../model/schema";
import type { DeepReadonly, NonEmpty } from "../model/types";
import type { GroovePart } from "./generate";
import { formatToken } from "./progression";
import { MAX_TOKEN_BARS } from "./numerals";
import { effectiveSettings, findSection } from "./settings";
import type { Styles } from "./styles";
import { MINORISH } from "./theory";
import { emptyCut, type Cut } from "./time";

type R<T> = DeepReadonly<T>;

/** A chord's harmony: what the keypad changes (its place and length are separate). */
export type ChordHarmony = Pick<ChordEvent, "root" | "quality" | "bass">;

/** Why an edit can't be made. The song is unchanged. */
export type EditProblem =
  /** Something already starts there (a chord covers it; a note starts on it). */
  | { kind: "occupied" }
  /** It would run past the section's end, or before its start. */
  | { kind: "outside" }
  /** It would overlap the next or previous chord. */
  | { kind: "overlaps" };

export type SectionEdit = { ok: true; song: Song } | { ok: false; problem: EditProblem };
/** An edit that leaves an event selected: `index` is where it is now. */
export type EventEdit =
  | { ok: true; song: Song; index: number }
  | { ok: false; problem: EditProblem };

/** A section's length in ticks, in its own meter. */
export function sectionLength(song: R<Song>, id: SectionId): number {
  return findSection(song, id).bars * barLength(effectiveSettings(song, id).meter);
}

/** `song` with section `id` replaced by what `change` makes of a copy of it. */
function withSection(song: R<Song>, id: SectionId, change: (s: Section) => Section): Song {
  findSection(song, id);
  const copy = structuredClone(song) as Song;
  copy.sections = copy.sections.map((s) => (s.id === id ? change(s) : s)) as NonEmpty<Section>;
  return copy;
}

// ─────────────────────────────────────────────────────────────────────────────
// Drums
// ─────────────────────────────────────────────────────────────────────────────

/** A grid cell: ticks `start` (inclusive) to `end` (exclusive). */
export interface Span {
  start: number;
  end: number;
}

const inSpan = (t: number, span: Span) => t >= span.start && t < span.end;

/**
 * Draw on a drum cell: an empty cell gets a hit at its start; a cell with any hit in
 * it (on the grid or off it) is cleared.
 */
export function toggleHit(song: R<Song>, id: SectionId, drum: DrumInstrument, cell: Span): Song {
  const hits = findSection(song, id).drums[drum] ?? [];
  return hits.some((t) => inSpan(t, cell))
    ? clearHits(song, id, drum, cell)
    : withSection(song, id, (s) => ({
        ...s,
        drums: { ...s.drums, [drum]: [...hits, cell.start].sort((a, b) => a - b) },
      }));
}

/** Erase on a drum cell: every hit that starts in it goes. */
export function clearHits(song: R<Song>, id: SectionId, drum: DrumInstrument, cell: Span): Song {
  return withSection(song, id, (s) => {
    const kept = (s.drums[drum] ?? []).filter((t) => !inSpan(t, cell));
    const drums = { ...s.drums };
    if (kept.length) drums[drum] = kept;
    else delete drums[drum];
    return { ...s, drums };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Chords
// ─────────────────────────────────────────────────────────────────────────────

/** Where chord `index` can go: from the previous chord's end to the next one's start. */
export function chordRoom(song: R<Song>, id: SectionId, index: number): Span {
  const chords = findSection(song, id).chords;
  return {
    start: chords[index - 1] ? chords[index - 1]!.start + chords[index - 1]!.duration : 0,
    end: chords[index + 1]?.start ?? sectionLength(song, id),
  };
}

/** The chord sounding at tick `t`, by index. */
export function chordAt(chords: R<ChordEvent[]>, t: number): number | undefined {
  const i = chords.findIndex((c) => t >= c.start && t < c.start + c.duration);
  return i < 0 ? undefined : i;
}

/**
 * A new chord starting at `start`. It lasts to the end of that bar, or up to the next
 * chord if that comes first.
 */
export function addChord(
  song: R<Song>,
  id: SectionId,
  start: number,
  chord: R<ChordHarmony>,
): EventEdit {
  const section = findSection(song, id);
  const length = sectionLength(song, id);
  if (start < 0 || start >= length) return { ok: false, problem: { kind: "outside" } };
  if (chordAt(section.chords, start) !== undefined) {
    return { ok: false, problem: { kind: "occupied" } };
  }
  const bar = barLength(effectiveSettings(song, id).meter);
  const next = section.chords.find((c) => c.start > start)?.start ?? length;
  const end = Math.min(next, (Math.floor(start / bar) + 1) * bar);
  const event = { ...structuredClone(chord), start, duration: end - start } as ChordEvent;
  const chords = [...(structuredClone(section.chords) as ChordEvent[]), event].sort(
    (a, b) => a.start - b.start,
  );
  return {
    ok: true,
    song: withSection(song, id, (s) => ({ ...s, chords })),
    index: chords.indexOf(event),
  };
}

/** Chord `index` with another harmony (the keypad). Its place and length stay. */
export function setChord(
  song: R<Song>,
  id: SectionId,
  index: number,
  harmony: R<ChordHarmony>,
): Song {
  return withSection(song, id, (s) => ({
    ...s,
    chords: s.chords.map((c, i) => {
      if (i !== index) return c;
      const next: ChordEvent = { start: c.start, duration: c.duration, ...harmony } as ChordEvent;
      if (harmony.bass === undefined) delete next.bass;
      return next;
    }),
  }));
}

/** Chord `index` moved to start at `start`, keeping its length, within its neighbours. */
export function moveChord(song: R<Song>, id: SectionId, index: number, start: number): SectionEdit {
  const c = findSection(song, id).chords[index];
  if (!c) throw new Error(`no chord ${index}`);
  return placeChord(song, id, index, start, c.duration);
}

/** Chord `index` lasting `duration` ticks, up to the next chord or the section's end. */
export function resizeChord(
  song: R<Song>,
  id: SectionId,
  index: number,
  duration: number,
): SectionEdit {
  const c = findSection(song, id).chords[index];
  if (!c) throw new Error(`no chord ${index}`);
  return placeChord(song, id, index, c.start, duration);
}

function placeChord(
  song: R<Song>,
  id: SectionId,
  index: number,
  start: number,
  duration: number,
): SectionEdit {
  const room = chordRoom(song, id, index);
  if (duration <= 0 || start < 0 || start + duration > sectionLength(song, id)) {
    return { ok: false, problem: { kind: "outside" } };
  }
  if (start < room.start || start + duration > room.end) {
    return { ok: false, problem: { kind: "overlaps" } };
  }
  return {
    ok: true,
    song: withSection(song, id, (s) => ({
      ...s,
      chords: s.chords.map((c, i) => (i === index ? { ...c, start, duration } : c)),
    })),
  };
}

export function deleteChord(song: R<Song>, id: SectionId, index: number): Song {
  return withSection(song, id, (s) => ({ ...s, chords: s.chords.filter((_, i) => i !== index) }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Bass notes (one part plays one note at a time: a new note cuts the previous)
// ─────────────────────────────────────────────────────────────────────────────

/** The pitch a drawn note starts with: the chord's root. */
export const NEW_NOTE_PITCH: Pitch = { kind: "chordTone", tone: 1 };

/** Bass note `index` sounding at `t`, if one starts at or holds over `t` (the latest start). */
export function noteAt(notes: R<NoteEvent[]>, t: number): number | undefined {
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i]!;
    if (n.start <= t) return t < n.start + n.duration ? i : undefined;
  }
  return undefined;
}

const sortNotes = (notes: NoteEvent[]) => notes.sort((a, b) => a.start - b.start);

/** A new bass note at `start`, `duration` long, playing the chord's root. */
export function addNote(song: R<Song>, id: SectionId, start: number, duration: number): EventEdit {
  const section = findSection(song, id);
  if (start < 0 || start >= sectionLength(song, id) || duration <= 0) {
    return { ok: false, problem: { kind: "outside" } };
  }
  if (section.parts.bass.some((n) => n.start === start)) {
    return { ok: false, problem: { kind: "occupied" } };
  }
  const note: NoteEvent = { start, duration, pitch: { ...NEW_NOTE_PITCH } };
  const bass = sortNotes([...(structuredClone(section.parts.bass) as NoteEvent[]), note]);
  return {
    ok: true,
    song: withSection(song, id, (s) => ({ ...s, parts: { ...s.parts, bass } })),
    index: bass.indexOf(note),
  };
}

/** Bass note `index` with another pitch. */
export function setNotePitch(song: R<Song>, id: SectionId, index: number, pitch: R<Pitch>): Song {
  return withSection(song, id, (s) => ({
    ...s,
    parts: {
      ...s.parts,
      bass: s.parts.bass.map((n, i) =>
        i === index ? { ...n, pitch: structuredClone(pitch) as Pitch } : n,
      ),
    },
  }));
}

/** Bass note `index` moved to `start` (any free start in the section). */
export function moveNote(song: R<Song>, id: SectionId, index: number, start: number): EventEdit {
  const notes = findSection(song, id).parts.bass;
  const note = notes[index];
  if (!note) throw new Error(`no note ${index}`);
  if (start < 0 || start >= sectionLength(song, id)) {
    return { ok: false, problem: { kind: "outside" } };
  }
  if (notes.some((n, i) => i !== index && n.start === start)) {
    return { ok: false, problem: { kind: "occupied" } };
  }
  const bass = sortNotes(structuredClone(notes) as NoteEvent[]);
  const moved = bass[index]!;
  moved.start = start;
  sortNotes(bass);
  return {
    ok: true,
    song: withSection(song, id, (s) => ({ ...s, parts: { ...s.parts, bass } })),
    index: bass.indexOf(moved),
  };
}

/** Bass note `index` lasting `duration` ticks (it may ring past the section's end). */
export function resizeNote(
  song: R<Song>,
  id: SectionId,
  index: number,
  duration: number,
): SectionEdit {
  if (duration <= 0) return { ok: false, problem: { kind: "outside" } };
  return {
    ok: true,
    song: withSection(song, id, (s) => ({
      ...s,
      parts: {
        ...s.parts,
        bass: s.parts.bass.map((n, i) => (i === index ? { ...n, duration } : n)),
      },
    })),
  };
}

export function deleteNote(song: R<Song>, id: SectionId, index: number): Song {
  return withSection(song, id, (s) => ({
    ...s,
    parts: { ...s.parts, bass: s.parts.bass.filter((_, i) => i !== index) },
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Bars
// ─────────────────────────────────────────────────────────────────────────────

/** Why a section can't have that many bars. */
export type BarsProblem =
  | { kind: "range"; min: number; max: number }
  /** A recording is longer: it would no longer fit. */
  | { kind: "shorterThanTake"; takeBars: number };

export type BarsChange = { ok: true; song: Song; cut: Cut } | { ok: false; problem: BarsProblem };

/**
 * The section with `bars` bars. Longer adds empty bars at the end. Shorter drops
 * the chords, hits and notes that start past the new end, and a chord that ran past
 * it ends there (`cut` counts both, so the UI can confirm first). It can't be made
 * shorter than one of its recordings.
 */
export function setSectionBars(song: R<Song>, id: SectionId, bars: number): BarsChange {
  if (!Number.isInteger(bars) || bars < 1 || bars > MAX_SECTION_BARS) {
    return { ok: false, problem: { kind: "range", min: 1, max: MAX_SECTION_BARS } };
  }
  const section = findSection(song, id);
  const takeBars = Math.max(0, ...section.loops.map((t) => t.bars));
  if (bars < takeBars) return { ok: false, problem: { kind: "shorterThanTake", takeBars } };

  const end = bars * barLength(effectiveSettings(song, id).meter);
  const cut = emptyCut();
  const next = withSection(song, id, (s) => {
    const chords = s.chords.flatMap((c) => {
      if (c.start >= end) {
        cut.chords++;
        return [];
      }
      if (c.start + c.duration > end) cut.shortChords++;
      return [{ ...c, duration: Math.min(c.duration, end - c.start) }];
    });
    const bass = s.parts.bass.filter((n) => n.start < end);
    cut.notes = s.parts.bass.length - bass.length;
    const drums: Section["drums"] = {};
    for (const [drum, hits] of Object.entries(s.drums) as [DrumInstrument, number[]][]) {
      const kept = hits.filter((t) => t < end);
      cut.hits += hits.length - kept.length;
      if (kept.length) drums[drum] = kept;
    }
    return { ...s, bars, chords, drums, parts: { ...s.parts, bass } };
  });
  return { ok: true, song: next, cut };
}

// ─────────────────────────────────────────────────────────────────────────────
// Starting a part over from a groove
// ─────────────────────────────────────────────────────────────────────────────

/** A part's groove: a style and simple/busy. */
export interface PartGroove {
  style: R<StyleRef>;
  variant: Variant;
}

/** The groove a seed gives a part. */
export function seedGroove(seed: R<SectionSeed>, part: GroovePart): PartGroove {
  switch (part) {
    case "drums":
      return { style: seed.drumsStyle ?? seed.style, variant: seed.drums };
    case "bass":
      return { style: seed.bassStyle ?? seed.style, variant: seed.bass };
  }
}

/**
 * What a groove plays in one part of a section, bar by bar, over the section's chords
 * now. Drums repeat the style's one-bar pattern; the bass plays the style's phrase for
 * the chord sounding at each bar's start (major or minor by its quality), and nothing
 * in a bar without a chord. The patterns are one 4/4 bar: in a shorter bar, what's
 * past its end is left out; a longer bar has room at its end.
 */
export function partFromGroove(
  section: R<Section>,
  meter: R<Meter>,
  part: GroovePart,
  groove: PartGroove,
  styles: Styles,
): Pick<Section, "drums"> | Pick<Section["parts"], "bass"> {
  const def = styles[groove.style.id];
  const bar = barLength(meter);
  const bars = Array.from({ length: section.bars }, (_, b) => b);
  switch (part) {
    case "drums": {
      const drums: Section["drums"] = {};
      for (const [drum, hits] of Object.entries(def.drums[groove.variant])) {
        const ticks = bars.flatMap((b) => hits.filter((t) => t < bar).map((t) => b * bar + t));
        if (ticks.length) drums[drum as DrumInstrument] = ticks;
      }
      return { drums };
    }
    case "bass": {
      const bass = bars.flatMap((b) => {
        const i = chordAt(section.chords, b * bar);
        if (i === undefined) return [];
        const quality = section.chords[i]!.quality;
        const phrase = def.bass[groove.variant][MINORISH[quality] ? "minor" : "major"];
        return phrase
          .filter((n) => n.start < bar)
          .map((n) => ({
            ...(structuredClone(n) as NoteEvent),
            start: b * bar + n.start,
            duration: patternEnd(n.start + n.duration, bar) - n.start,
          }));
      });
      return { bass };
    }
  }
}

/** A style's bar: one bar of 4/4. */
const PATTERN_BAR = barLength({ beatsPerBar: 4, beatUnit: 4 });

/**
 * Where a pattern note's end lands in a bar of `bar` ticks, as a meter change
 * (`remeterSection`) would put it: each bar keeps its place, so an end past a shorter
 * bar's end stops there. In 4/4 it's unchanged, so the result is the generator's.
 */
function patternEnd(end: number, bar: number): number {
  return Math.floor(end / PATTERN_BAR) * bar + Math.min(end % PATTERN_BAR, bar);
}

/**
 * A section's chords written as a seed progression: one token per bar, the chord
 * sounding at the bar's start (`I` where none is), repeats joined (`I:2`). It's what
 * `partFromGroove` reads, so a seed made for a section without one tells the truth
 * about where its part came from.
 */
export function seedProgression(section: R<Section>, meter: R<Meter>): string {
  const bar = barLength(meter);
  const tokens: { text: string; bars: number }[] = [];
  for (let b = 0; b < section.bars; b++) {
    const i = chordAt(section.chords, b * bar);
    const c = i === undefined ? undefined : section.chords[i]!;
    const text = c
      ? formatToken({ root: c.root, quality: c.quality, ...(c.bass && { bass: c.bass }) })
      : "I";
    const last = tokens[tokens.length - 1];
    if (last && last.text === text && last.bars < MAX_TOKEN_BARS) last.bars++;
    else tokens.push({ text, bars: 1 });
  }
  return tokens.map((t) => (t.bars === 1 ? t.text : `${t.text}:${t.bars}`)).join(" ");
}

/**
 * `seed` with `part` playing `groove`. A part's own style is kept only when it differs,
 * and `part` joins the parts the seed covers (dropped once it covers both).
 */
function withPartGroove(seed: R<SectionSeed>, part: GroovePart, groove: PartGroove): SectionSeed {
  const next = structuredClone(seed) as SectionSeed;
  next[part] = groove.variant;
  const key = part === "drums" ? "drumsStyle" : "bassStyle";
  if (groove.style.id === next.style.id) delete next[key];
  else next[key] = { ...groove.style };
  if (next.parts && !next.parts.includes(part)) delete next.parts; // two parts: both
  return next;
}

/**
 * The groove the section's seed gives `part`, if the seed made that part: what the
 * Start over picker marks as the current one.
 */
export function seedPartGroove(
  song: R<Song>,
  id: SectionId,
  part: GroovePart,
): PartGroove | undefined {
  const seed = findSection(song, id).seed;
  return seed && seedCovers(seed, part) ? seedGroove(seed, part) : undefined;
}

/** Whether `seed`'s groove made `part` (a seed without `parts` made both). */
export const seedCovers = (seed: R<SectionSeed>, part: GroovePart): boolean =>
  seed.parts?.includes(part) ?? true;

/**
 * "Start over from…": one part of a section (drums or bass) made again from a
 * groove; the chords and the other part stay. The pick is recorded in the section's
 * seed. A section without one gets one, its progression from its chords, that covers
 * only this part (the other stays its own).
 */
export function regeneratePart(
  song: R<Song>,
  id: SectionId,
  part: GroovePart,
  groove: PartGroove,
  styles: Styles,
): Song {
  const meter = effectiveSettings(song, id).meter;
  return withSection(song, id, (s) => {
    const made = partFromGroove(s, meter, part, groove, styles);
    const seed: SectionSeed = s.seed
      ? withPartGroove(s.seed, part, groove)
      : {
          progression: seedProgression(s, meter),
          barsPerChord: 1,
          style: { ...groove.style },
          drums: groove.variant,
          bass: groove.variant,
          parts: [part],
        };
    return "drums" in made
      ? { ...s, drums: made.drums, seed }
      : { ...s, parts: { ...s.parts, bass: made.bass }, seed };
  });
}

/** Where a part came from, as its group header says it. */
export type PartOrigin =
  /** No drums or notes in it. */
  | { kind: "empty" }
  /** From the seed's groove; `edited` when it no longer matches what that groove plays. */
  | { kind: "groove"; groove: PartGroove; edited: boolean }
  /** Written note by note (no seed, or a seed that didn't make this part). */
  | { kind: "own" };

export function partOrigin(
  song: R<Song>,
  id: SectionId,
  part: GroovePart,
  styles: Styles,
): PartOrigin {
  const s = findSection(song, id);
  const current = part === "drums" ? s.drums : s.parts.bass;
  const empty = part === "drums" ? Object.keys(s.drums).length === 0 : s.parts.bass.length === 0;
  if (empty) return { kind: "empty" };
  if (!s.seed || !seedCovers(s.seed, part)) return { kind: "own" };
  const groove = seedGroove(s.seed, part);
  const made = partFromGroove(s, effectiveSettings(song, id).meter, part, groove, styles);
  const fresh = "drums" in made ? made.drums : made.bass;
  return { kind: "groove", groove, edited: !sameData(current, fresh) };
}

/** Deep equality for plain data (drum maps, note lists). */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) =>
    sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pitches (the bass inspector)
// ─────────────────────────────────────────────────────────────────────────────

export type PitchKind = Pitch["kind"];

/** `pitch` as another kind: its first value (root, degree 1, the tonic), same octave. */
export function pitchOfKind(pitch: R<Pitch>, kind: PitchKind): Pitch {
  if (pitch.kind === kind) return structuredClone(pitch) as Pitch;
  const octave = pitch.octave ? { octave: pitch.octave } : {};
  switch (kind) {
    case "chordTone":
      return { kind, tone: 1, ...octave };
    case "scaleDegree":
      return { kind, step: { degree: 1 }, ...octave };
    case "chromatic":
      return { kind, semitones: 0, ...octave };
  }
}

/** `pitch` moved to `octave` (−2…2; 0 is left out). */
export function withOctave(pitch: R<Pitch>, octave: number): Pitch {
  const { octave: _old, ...rest } = structuredClone(pitch) as Pitch;
  const clamped = Math.max(-2, Math.min(2, Math.round(octave)));
  return (clamped === 0 ? rest : { ...rest, octave: clamped }) as Pitch;
}
