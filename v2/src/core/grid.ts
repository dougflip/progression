/**
 * The section editor's grid: the grids it snaps to, and its view data (cells, chord
 * blocks, drum lanes, bass notes, takes, where each part came from) and the
 * inspector's words. The editor draws these; positions are in cells of the chosen
 * grid (fractional for anything off it). Pure.
 */

import {
  barLength,
  type ChordEvent,
  type DrumInstrument,
  type KeyName,
  type Meter,
  type NoteEvent,
  type Pitch,
  type SectionId,
  type Song,
  type TakeId,
} from "../model/schema";
import type { DeepReadonly } from "../model/types";
import type { GroovePart } from "./generate";
import { formatNumeral } from "./numerals";
import { partOrigin, sectionLength, type PartOrigin } from "./sectionEdit";
import { effectiveSettings, findSection } from "./settings";
import { chordName, noteNameText, pcName, keyAccidentals, spellStep } from "./spelling";
import type { Styles } from "./styles";
import { KEY_PC, mod12 } from "./theory";
import { beatLength } from "./time";
import { grooveText } from "./view";

type R<T> = DeepReadonly<T>;

// ─────────────────────────────────────────────────────────────────────────────
// Grids
// ─────────────────────────────────────────────────────────────────────────────

export type GridKind = "eighth" | "sixteenth" | "eighthTriplet";

export const GRIDS: Record<GridKind, { ticks: number; label: string; name: string }> = {
  eighth: { ticks: 24, label: "⅛", name: "Eighths" },
  sixteenth: { ticks: 12, label: "1/16", name: "Sixteenths" },
  eighthTriplet: { ticks: 16, label: "⅛ triplet", name: "Eighth triplets" },
};

export const GRID_ORDER: readonly GridKind[] = ["eighth", "sixteenth", "eighthTriplet"];

/** The grids a meter's bar divides into whole cells (7/8 has no eighth triplets). */
export function gridChoices(meter: R<Meter>): GridKind[] {
  return GRID_ORDER.filter((g) => barLength(meter) % GRIDS[g].ticks === 0);
}

/** `want` if the meter offers it, else sixteenths (every meter does). */
export function usableGrid(meter: R<Meter>, want: GridKind): GridKind {
  return gridChoices(meter).includes(want) ? want : "sixteenth";
}

// ─────────────────────────────────────────────────────────────────────────────
// Words
// ─────────────────────────────────────────────────────────────────────────────

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const round = (n: number) => Math.round(n * 100) / 100;

/** Where a tick is: "bar 2", "bar 2 · beat 3", "bar 2 · beat 3.5". */
export function placeText(t: number, meter: R<Meter>): string {
  const bar = barLength(meter);
  const at = t % bar;
  const text = `bar ${Math.floor(t / bar) + 1}`;
  return at === 0 ? text : `${text} · beat ${round(at / beatLength(meter) + 1)}`;
}

/** How long something lasts: "1 bar", "2 bars", "1 beat", "1.5 beats". */
export function lengthText(ticks: number, meter: R<Meter>): string {
  const bar = barLength(meter);
  if (ticks % bar === 0) return plural(ticks / bar, "bar");
  return plural(round(ticks / beatLength(meter)), "beat");
}

const OCTAVE_MARK: Record<number, string> = { [-2]: "↓↓", [-1]: "↓", 0: "", 1: "↑", 2: "↑↑" };

/**
 * A bass note's short label: a chord tone by its number ("R", "3", "5"), a scale
 * degree or chromatic note by its name in the key ("E", "Bb"), with ↑ ↓ for octaves.
 */
export function pitchLabel(pitch: R<Pitch>, key: KeyName): string {
  const octave = OCTAVE_MARK[pitch.octave ?? 0] ?? "";
  switch (pitch.kind) {
    case "chordTone":
      return (pitch.tone === 1 ? "R" : String(pitch.tone)) + octave;
    case "scaleDegree":
      return noteNameText(spellStep(key, pitch.step)) + octave;
    case "chromatic":
      return chromaticName(pitch.semitones, key) + octave;
  }
}

/** The note `semitones` above the tonic of `key`. */
export function chromaticName(semitones: number, key: KeyName): string {
  return pcName(mod12(KEY_PC[key] + semitones), keyAccidentals(key));
}

/** A drum lane's name. */
export const DRUM_LABELS: Record<DrumInstrument, string> = {
  kick: "kick",
  snare: "snare",
  hat: "hat",
  hatOpen: "open hat",
  crash: "crash",
  ride: "ride",
  rideBell: "ride bell",
  tom: "tom",
  tom2: "low tom",
  clap: "clap",
};

/** The lanes always shown; the rest are under "more" unless they have hits. */
export const MAIN_DRUMS: readonly DrumInstrument[] = ["kick", "snare", "hat", "hatOpen", "crash"];
export const MORE_DRUMS: readonly DrumInstrument[] = ["ride", "rideBell", "tom", "tom2", "clap"];

/** A part's group header: "from Rock busy · edited", "empty", "your own". */
export function originText(origin: PartOrigin): string {
  switch (origin.kind) {
    case "empty":
      return "empty";
    case "own":
      return "your own";
    case "groove":
      return `from ${grooveText(origin.groove.style, origin.groove.variant)}${origin.edited ? " · edited" : ""}`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// The grid
// ─────────────────────────────────────────────────────────────────────────────

/** A cell's left line, and where it is (for its button's label). */
export interface CellView {
  line: "bar" | "beat" | "none";
  /** "bar 2 · beat 3" */
  place: string;
  start: number;
  end: number;
}

export interface ChordBlockView {
  index: number;
  /** In cells. */
  left: number;
  width: number;
  numeral: string;
  name: string;
}

export interface NoteBlockView {
  index: number;
  left: number;
  width: number;
  label: string;
}

export interface DrumLaneView {
  drum: DrumInstrument;
  label: string;
  /** Per cell: a hit starts in it (on the grid or off it). */
  hits: boolean[];
}

export interface TakeLaneView {
  id: TakeId;
  name: string;
  /** In cells. */
  width: number;
  bars: number;
  muted: boolean;
}

export interface GridView {
  bars: number;
  meter: R<Meter>;
  grid: GridKind;
  cellTicks: number;
  cellsPerBar: number;
  cells: CellView[];
  chords: ChordBlockView[];
  /** The main lanes, plus any other with hits. */
  drums: DrumLaneView[];
  /** Empty lanes under "more". */
  moreDrums: DrumLaneView[];
  bass: NoteBlockView[];
  takes: TakeLaneView[];
  origins: Record<GroovePart, string>;
}

/** Section `id` on the grid `want` (sixteenths if its meter can't have it), names in `key`. */
export function gridView(
  song: R<Song>,
  id: SectionId,
  key: KeyName,
  want: GridKind,
  styles: Styles,
): GridView {
  const section = findSection(song, id);
  const { meter } = effectiveSettings(song, id);
  const grid = usableGrid(meter, want);
  const cellTicks = GRIDS[grid].ticks;
  const bar = barLength(meter);
  const beat = beatLength(meter);
  const count = sectionLength(song, id) / cellTicks;
  const at = (t: number) => t / cellTicks;
  const cells = Array.from({ length: count }, (_, i): CellView => {
    const start = i * cellTicks;
    return {
      line: start % bar === 0 ? "bar" : start % beat === 0 ? "beat" : "none",
      place: placeText(start, meter),
      start,
      end: start + cellTicks,
    };
  });

  const lane = (drum: DrumInstrument): DrumLaneView => {
    const hits = Array.from({ length: count }, () => false);
    for (const t of section.drums[drum] ?? []) hits[Math.floor(at(t))] = true;
    return { drum, label: DRUM_LABELS[drum], hits };
  };
  const has = (d: DrumInstrument) => (section.drums[d]?.length ?? 0) > 0;

  return {
    bars: section.bars,
    meter,
    grid,
    cellTicks,
    cellsPerBar: bar / cellTicks,
    cells,
    chords: section.chords.map((c, index) => ({
      index,
      left: at(c.start),
      width: at(c.duration),
      numeral: formatNumeral(c),
      name: chordName(c, key),
    })),
    drums: [...MAIN_DRUMS, ...MORE_DRUMS.filter(has)].map(lane),
    moreDrums: MORE_DRUMS.filter((d) => !has(d)).map(lane),
    bass: section.parts.bass.map((n, index) => ({
      index,
      left: at(n.start),
      // A note is heard until the next one starts (one note at a time), drawn to the end.
      width: at(
        Math.min(
          n.duration,
          (section.parts.bass[index + 1]?.start ?? Infinity) - n.start,
          count * cellTicks - n.start,
        ),
      ),
      label: pitchLabel(n.pitch, key),
    })),
    takes: section.loops.map((t) => ({
      id: t.id,
      name: t.name,
      width: at(t.bars * bar),
      bars: t.bars,
      muted: t.muted ?? false,
    })),
    origins: {
      drums: originText(partOrigin(song, id, "drums", styles)),
      bass: originText(partOrigin(song, id, "bass", styles)),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// The inspector
// ─────────────────────────────────────────────────────────────────────────────

/** The selected chord: its name, place and length, and the steps it can take. */
export interface ChordInspectorView {
  numeral: string;
  name: string;
  place: string;
  length: string;
  canEarlier: boolean;
  canLater: boolean;
  canShorter: boolean;
  canLonger: boolean;
}

/**
 * Chord `index` in the inspector. Steps are one grid cell: it moves between its
 * neighbours and grows up to the next chord (or the section's end).
 */
export function chordInspector(
  song: R<Song>,
  id: SectionId,
  index: number,
  key: KeyName,
  grid: GridKind,
): ChordInspectorView | undefined {
  const section = findSection(song, id);
  const c: R<ChordEvent> | undefined = section.chords[index];
  if (!c) return undefined;
  const { meter } = effectiveSettings(song, id);
  const step = GRIDS[usableGrid(meter, grid)].ticks;
  const prevEnd =
    index > 0 ? section.chords[index - 1]!.start + section.chords[index - 1]!.duration : 0;
  const nextStart = section.chords[index + 1]?.start ?? sectionLength(song, id);
  return {
    numeral: formatNumeral(c),
    name: chordName(c, key),
    place: placeText(c.start, meter),
    length: lengthText(c.duration, meter),
    canEarlier: c.start - step >= prevEnd,
    canLater: c.start + c.duration + step <= nextStart,
    canShorter: c.duration - step > 0,
    canLonger: c.start + c.duration + step <= nextStart,
  };
}

/** The selected bass note: its pitch, place and length, and the steps it can take. */
export interface NoteInspectorView {
  label: string;
  pitch: R<Pitch>;
  octave: number;
  place: string;
  length: string;
  canEarlier: boolean;
  canLater: boolean;
  canShorter: boolean;
  canLonger: boolean;
  /** Chromatic notes 0–11 by name in the key, for the chromatic picker. */
  chromatic: string[];
  /** Scale degrees 1–7 by name in the key (natural). */
  degrees: string[];
}

export function noteInspector(
  song: R<Song>,
  id: SectionId,
  index: number,
  key: KeyName,
  grid: GridKind,
): NoteInspectorView | undefined {
  const section = findSection(song, id);
  const n: R<NoteEvent> | undefined = section.parts.bass[index];
  if (!n) return undefined;
  const { meter } = effectiveSettings(song, id);
  const step = GRIDS[usableGrid(meter, grid)].ticks;
  const length = sectionLength(song, id);
  const taken = (t: number) => section.parts.bass.some((x, i) => i !== index && x.start === t);
  return {
    label: pitchLabel(n.pitch, key),
    pitch: n.pitch,
    octave: n.pitch.octave ?? 0,
    place: placeText(n.start, meter),
    length: lengthText(n.duration, meter),
    canEarlier: n.start - step >= 0 && !taken(n.start - step),
    canLater: n.start + step < length && !taken(n.start + step),
    canShorter: n.duration - step > 0,
    canLonger: n.start + n.duration + step <= length,
    chromatic: Array.from({ length: 12 }, (_, s) => chromaticName(s, key)),
    degrees: ([1, 2, 3, 4, 5, 6, 7] as const).map((degree) =>
      noteNameText(spellStep(key, { degree })),
    ),
  };
}

/** Where the playhead is, in cells: bar `bar` (0-based, in the section), beat `beat` (0-based). */
export function playheadCell(view: GridView, bar: number, beat: number): number {
  return (bar * barLength(view.meter) + beat * beatLength(view.meter)) / view.cellTicks;
}
