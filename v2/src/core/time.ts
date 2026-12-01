/**
 * Meter and swing: the choices the studio offers, how they're named, and what a
 * meter change does to a song section's content. Pure.
 */

import {
  barLength,
  PPQ,
  type Meter,
  type Section,
  type SectionId,
  type Swing,
} from "../model/schema";
import type { DeepReadonly } from "../model/types";

type R<T> = DeepReadonly<T>;

/** "3/4". */
export function meterText(m: R<Meter>): string {
  return `${m.beatsPerBar}/${m.beatUnit}`;
}

export const sameMeter = (a: R<Meter>, b: R<Meter>): boolean =>
  a.beatsPerBar === b.beatsPerBar && a.beatUnit === b.beatUnit;

/** The meters the pickers offer. Any meter is valid in a song (an agent may write 5/8). */
export const METERS: readonly Meter[] = (
  [
    [2, 4],
    [3, 4],
    [4, 4],
    [5, 4],
    [6, 4],
    [7, 4],
    [2, 2],
    [6, 8],
    [7, 8],
    [9, 8],
    [12, 8],
  ] as const
).map(([beatsPerBar, beatUnit]) => ({ beatsPerBar, beatUnit }));

/** The meters a picker shows: `METERS`, plus `current` when it isn't one of them. */
export function meterChoices(current: R<Meter>): Meter[] {
  return METERS.some((m) => sameMeter(m, current)) ? [...METERS] : [...METERS, { ...current }];
}

/** The swing presets. Any amount 0–1 is valid; one that isn't a preset shows as a percentage. */
export const SWING_PRESETS: readonly { amount: Swing; name: string }[] = [
  { amount: 0, name: "Straight" },
  { amount: 0.33, name: "Light" },
  { amount: 0.66, name: "Heavy" },
];

/** "Straight", "Light swing", "Swing 50%". */
export function swingText(amount: Swing): string {
  if (amount === 0) return "Straight";
  const preset = SWING_PRESETS.find((p) => p.amount === amount);
  return preset ? `${preset.name} swing` : `Swing ${Math.round(amount * 100)}%`;
}

/**
 * What a change cut from a section: chords, hits and notes dropped (they started past
 * the new end), and chords and notes that now end earlier (they ran past it).
 */
export interface Cut {
  chords: number;
  hits: number;
  notes: number;
  shortChords: number;
  shortNotes: number;
}

export const emptyCut = (): Cut => ({
  chords: 0,
  hits: 0,
  notes: 0,
  shortChords: 0,
  shortNotes: 0,
});

export const isEmptyCut = (c: Cut): boolean =>
  c.chords + c.hits + c.notes + c.shortChords + c.shortNotes === 0;

/** A section that lost content in a change. */
export interface SectionCut {
  sectionId: SectionId;
  name: string;
  cut: Cut;
}

/**
 * A section's content in a new meter. The section keeps its bars, and each bar
 * keeps its place: a tick at offset `o` in bar `b` moves to offset `o` in bar `b`
 * of the new meter. A chord, hit or note that starts past a bar's new end is
 * dropped (and counted); a chord or note that ran past it ends there (and is counted
 * as shorter). A chord that
 * ended at a bar line still ends at it, so a chord that filled a bar still does.
 */
export function remeterSection(
  section: R<Section>,
  from: R<Meter>,
  to: R<Meter>,
): { section: Section; cut: Cut } {
  const copy = structuredClone(section) as Section;
  const cut = emptyCut();
  const oldLen = barLength(from);
  const newLen = barLength(to);
  if (oldLen === newLen) return { section: copy, cut };

  /** Where a start moves to, or undefined if it falls past its bar's new end. */
  const start = (t: number): number | undefined => {
    const bar = Math.floor(t / oldLen);
    const at = t % oldLen;
    return at < newLen ? bar * newLen + at : undefined;
  };
  /** Where an end (exclusive) moves to: a bar line stays one; past the new end clips to it. */
  const end = (t: number): number => {
    const bar = Math.floor(t / oldLen);
    return bar * newLen + Math.min(t % oldLen, newLen);
  };
  /** The end ran past its bar's new end, so the event ends earlier in its bar. */
  const clipped = (t: number): boolean => t % oldLen > newLen;
  /** Moves a timed event, or counts it as dropped. */
  const move = <E extends { start: number; duration: number }>(
    events: E[],
    kind: "chords" | "notes",
  ): E[] =>
    events.flatMap((e) => {
      const s = start(e.start);
      if (s === undefined) {
        cut[kind]++;
        return [];
      }
      if (clipped(e.start + e.duration)) cut[kind === "chords" ? "shortChords" : "shortNotes"]++;
      return [{ ...e, start: s, duration: end(e.start + e.duration) - s }];
    });

  copy.chords = move(copy.chords, "chords");
  copy.parts = { ...copy.parts, bass: move(copy.parts.bass, "notes") };
  for (const [drum, hits] of Object.entries(copy.drums) as [keyof Section["drums"], number[]][]) {
    const kept = hits.flatMap((t) => {
      const s = start(t);
      if (s === undefined) cut.hits++;
      return s === undefined ? [] : [s];
    });
    if (kept.length) copy.drums[drum] = kept;
    else delete copy.drums[drum];
  }
  return { section: copy, cut };
}

/** A beat's length in ticks in `meter` (a quarter in 4/4, an eighth in 6/8). */
export const beatLength = (meter: R<Meter>): number => (PPQ * 4) / meter.beatUnit;
