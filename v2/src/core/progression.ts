/**
 * Editing a progression string token by token, and the numeral keypad that builds a
 * token. Pure, on top of the grammar in `numerals.ts`: components never touch the
 * string themselves. Tokens the user didn't touch keep their own text.
 */

import type { ChordQuality, KeyName, ScaleStep } from "../model/schema";
import { formatNumeral, parseToken, type ParsedChord } from "./numerals";
import { chordName } from "./spelling";

/** The tokens of a progression, in order. */
export function progressionTokens(progression: string): string[] {
  return progression.trim().split(/\s+/).filter(Boolean);
}

/** A chord as a token: its numeral, plus `:bars` when it has its own length. */
export function formatToken(chord: ParsedChord): string {
  const numeral = formatNumeral(chord);
  return chord.bars === undefined ? numeral : `${numeral}:${chord.bars}`;
}

/** The token at `index` parsed, or undefined if it doesn't parse (or isn't there). */
export function tokenChord(progression: string, index: number): ParsedChord | undefined {
  const token = progressionTokens(progression)[index];
  if (token === undefined) return undefined;
  const parsed = parseToken(token);
  return typeof parsed === "string" ? undefined : parsed;
}

const join = (tokens: readonly string[]) => tokens.join(" ");

function checkIndex(tokens: readonly string[], index: number, allowEnd = false) {
  const max = allowEnd ? tokens.length : tokens.length - 1;
  if (!Number.isInteger(index) || index < 0 || index > max)
    throw new Error(`no token at ${index} (progression has ${tokens.length})`);
}

export function replaceToken(progression: string, index: number, chord: ParsedChord): string {
  const tokens = progressionTokens(progression);
  checkIndex(tokens, index);
  tokens[index] = formatToken(chord);
  return join(tokens);
}

/** Inserts a chord so it becomes token `index` (`index` = length appends). */
export function insertToken(progression: string, index: number, chord: ParsedChord): string {
  const tokens = progressionTokens(progression);
  checkIndex(tokens, index, true);
  tokens.splice(index, 0, formatToken(chord));
  return join(tokens);
}

/** Removes token `index`. The last token can't go: a progression is never empty. */
export function deleteToken(progression: string, index: number): string {
  const tokens = progressionTokens(progression);
  checkIndex(tokens, index);
  if (tokens.length === 1) throw new Error("a progression keeps at least one chord");
  tokens.splice(index, 1);
  return join(tokens);
}

/**
 * Sets how many bars token `index` lasts. The section's bars-per-chord (or
 * `undefined`) drops the token's own `:bars`, so it follows the section again.
 */
export function setTokenBars(
  progression: string,
  index: number,
  bars: number | undefined,
  barsPerChord: number,
): string {
  const chord = tokenChord(progression, index);
  if (!chord) throw new Error(`token ${index} doesn't parse`);
  const { bars: _old, ...rest } = chord;
  return replaceToken(
    progression,
    index,
    bars === undefined || bars === barsPerChord ? rest : { ...rest, bars },
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// The keypad
// ─────────────────────────────────────────────────────────────────────────────

type Degree = ScaleStep["degree"];
const DEGREES: readonly Degree[] = [1, 2, 3, 4, 5, 6, 7];

/** Each degree's chord in a major key: what tapping it gives. */
const DIATONIC: Record<Degree, ChordQuality> = {
  1: "major",
  2: "minor",
  3: "minor",
  4: "major",
  5: "major",
  6: "minor",
  7: "dim",
};

/** The quality buttons, in keypad order (every quality, the common ones first). */
export const KEYPAD_QUALITIES: readonly { quality: ChordQuality; label: string }[] = [
  { quality: "major", label: "maj" },
  { quality: "minor", label: "m" },
  { quality: "dom7", label: "7" },
  { quality: "maj7", label: "maj7" },
  { quality: "m7", label: "m7" },
  { quality: "sus4", label: "sus4" },
  { quality: "dim", label: "°" },
  { quality: "sus2", label: "sus2" },
  { quality: "aug", label: "+" },
  { quality: "m7b5", label: "ø" },
  { quality: "dim7", label: "°7" },
  { quality: "mMaj7", label: "mMaj7" },
  { quality: "dom7sus4", label: "7sus4" },
];

/** Bar lengths the keypad offers (the section's bars-per-chord choices). */
export const KEYPAD_BARS = [1, 2, 4] as const;

/** Which step the degree and ♭ ♯ keys change: the chord's root, or its slash bass. */
export type KeypadTarget = "root" | "bass";

export interface KeypadState {
  chord: ParsedChord;
  target: KeypadTarget;
}

export type KeypadKey =
  | { kind: "degree"; degree: Degree }
  | { kind: "quality"; quality: ChordQuality }
  | { kind: "accidental"; accidental: -1 | 1 }
  | { kind: "slash" }
  | { kind: "bars"; bars: number };

const natural = (degree: Degree): ScaleStep => ({ degree });

function withAccidental(step: ScaleStep, accidental: -1 | 1): ScaleStep {
  // Tapping the accidental a step already has takes it off.
  return step.accidental === accidental ? natural(step.degree) : { ...step, accidental };
}

/**
 * One keypad press. Rules:
 * - degree: on the root, the degree's chord in the key (ii → minor); on the bass, the
 *   bass note (the target stays on the bass, so ♭ ♯ can change it).
 * - quality: sets it, and the target goes back to the root.
 * - ♭ ♯: adds that accidental to the target step, or takes it off if it has it.
 * - /bass: with no bass, the next degree is the bass; with a bass, removes it; on the
 *   bass, goes back to the root.
 * - bars: the chord's own length (`setTokenBars` decides whether it's stored).
 */
export function keypadPress(state: KeypadState, key: KeypadKey): KeypadState {
  const { chord, target } = state;
  switch (key.kind) {
    case "degree":
      if (target === "bass") return { chord: { ...chord, bass: natural(key.degree) }, target };
      return {
        chord: { ...chord, root: natural(key.degree), quality: DIATONIC[key.degree] },
        target,
      };
    case "quality":
      return { chord: { ...chord, quality: key.quality }, target: "root" };
    case "accidental":
      if (target === "bass" && chord.bass)
        return { chord: { ...chord, bass: withAccidental(chord.bass, key.accidental) }, target };
      return {
        chord: { ...chord, root: withAccidental(chord.root, key.accidental) },
        target: "root",
      };
    case "slash": {
      if (target === "bass") return { chord, target: "root" };
      if (!chord.bass) return { chord, target: "bass" };
      const { bass: _b, ...rest } = chord;
      return { chord: rest, target: "root" };
    }
    case "bars":
      return { chord: { ...chord, bars: key.bars }, target };
  }
}

/** What the keypad shows for a chord: names in the key, and which keys are lit. */
export interface KeypadView {
  degrees: { degree: Degree; numeral: string; name: string; on: boolean }[];
  qualities: { quality: ChordQuality; label: string; on: boolean }[];
  flat: boolean;
  sharp: boolean;
  slash: boolean;
  bars: { bars: number; on: boolean }[];
  /** The chord as it reads now: "ii7", "IV/I". */
  numeral: string;
  name: string;
}

export function keypadView(state: KeypadState, key: KeyName, barsPerChord: number): KeypadView {
  const { chord, target } = state;
  const step = target === "bass" ? chord.bass : chord.root;
  const bars = chord.bars ?? barsPerChord;
  return {
    degrees: DEGREES.map((degree) => {
      const c = { root: natural(degree), quality: DIATONIC[degree] };
      return {
        degree,
        numeral: formatNumeral(c),
        name: chordName(c, key),
        on: step?.degree === degree,
      };
    }),
    qualities: KEYPAD_QUALITIES.map((q) => ({ ...q, on: q.quality === chord.quality })),
    flat: step?.accidental === -1,
    sharp: step?.accidental === 1,
    slash: target === "bass" || chord.bass !== undefined,
    bars: KEYPAD_BARS.map((b) => ({ bars: b, on: b === bars })),
    numeral: formatNumeral(chord),
    name: chordName(chord, key),
  };
}

/**
 * The keypad's chord as token `index`. A length equal to the section's bars-per-chord
 * isn't stored, so the chord follows the section.
 */
export function applyKeypad(
  progression: string,
  index: number,
  chord: ParsedChord,
  barsPerChord: number,
): string {
  const { bars, ...rest } = chord;
  return replaceToken(
    progression,
    index,
    bars === undefined || bars === barsPerChord ? rest : { ...rest, bars },
  );
}

/** The chord "+" adds: the I. */
export const NEW_CHORD: ParsedChord = { root: { degree: 1 }, quality: "major" };
