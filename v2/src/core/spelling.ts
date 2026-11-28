/**
 * Spelling: how pitches are named (chord names, note names, which name a cycle's
 * lap keys get). Names only: nothing here changes a pitch (`theory.ts` has the
 * pitch math, and the scheduler resolves MIDI without names).
 *
 * Chord roots and slash basses are spelled by letter: a scale step's letter is the
 * key's letter moved up by (degree − 1), and the accidental makes up the pitch. So
 * ♭VI in Eb is Cb (not B), ♭VII in C is Bb (not A#), IV in Gb is Cb. Where that
 * would need a double flat or sharp (♭VI in Db = Bbb), the simpler enharmonic name
 * is used instead, from the key's side (sharps or flats).
 *
 * Differs from v1, which named every root from a sharp or a flat table by pitch
 * class (♭VII in C → A#). Pitches are the same; only labels differ.
 */

import type { Accidental, ChordQuality, KeyName, ScaleStep } from "../model/schema";
import { assertNever } from "../model/types";
import { KEY_PC, mod12, stepSemitones } from "./theory";

/** Which side a name table spells black keys on. */
export type Accidentals = "sharps" | "flats";

export const SHARP_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const satisfies readonly KeyName[];

export const FLAT_NAMES = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const satisfies readonly KeyName[];

/** Keys spelled with flats (v1's FLAT_KEYS); every other key uses sharps. */
const FLAT_KEYS: ReadonlySet<KeyName> = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb"]);

export function keyAccidentals(key: KeyName): Accidentals {
  return FLAT_KEYS.has(key) ? "flats" : "sharps";
}

/** A pitch class by table: for single notes with no scale step behind them. */
export function pcName(pc: number, accidentals: Accidentals): KeyName {
  switch (accidentals) {
    case "sharps":
      return SHARP_NAMES[mod12(pc)]!;
    case "flats":
      return FLAT_NAMES[mod12(pc)]!;
    default:
      return assertNever(accidentals);
  }
}

// ── Letter spelling ──────────────────────────────────────────────────────────

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
export type Letter = (typeof LETTERS)[number];
const LETTER_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A note name: a letter and one flat, natural or sharp. */
export interface NoteName {
  letter: Letter;
  accidental: Accidental;
}

export function noteNameText(n: NoteName): string {
  return n.letter + (n.accidental === -1 ? "b" : n.accidental === 1 ? "#" : "");
}

function parseName(name: KeyName): NoteName {
  const letter = name[0] as Letter;
  const accidental = name[1] === "b" ? -1 : name[1] === "#" ? 1 : 0;
  return { letter, accidental };
}

/** A scale step of `key`, spelled by letter (see the module comment). */
export function spellStep(key: KeyName, step: ScaleStep): NoteName {
  const keyLetter = LETTERS.indexOf(key[0] as Letter);
  const letter = LETTERS[(keyLetter + step.degree - 1) % 7]!;
  const pc = mod12(KEY_PC[key] + stepSemitones(step));
  // −6…+5 semitones from the letter's natural pitch.
  const accidental = mod12(pc - LETTER_PC[letter] + 6) - 6;
  if (accidental >= -1 && accidental <= 1) return { letter, accidental: accidental as Accidental };
  return parseName(pcName(pc, keyAccidentals(key)));
}

// ── Chords and notes ─────────────────────────────────────────────────────────

/** Suffix after the root in chord names (v1's QUALITY_DISPLAY). */
export const QUALITY_NAME: Record<ChordQuality, string> = {
  major: "",
  minor: "m",
  maj7: "maj7",
  m7: "m7",
  dom7: "7",
  dim: "dim",
  aug: "aug",
  sus2: "sus2",
  sus4: "sus4",
  m7b5: "m7b5",
  dim7: "dim7",
  mMaj7: "mMaj7",
  dom7sus4: "7sus4",
};

/** A chord's name in a key: ♭VII7 in Eb → "Db7", ♭VI in Eb → "Cb", IV/I in C → "F/C". */
export function chordName(
  chord: { root: ScaleStep; quality: ChordQuality; bass?: ScaleStep },
  key: KeyName,
): string {
  const name = noteNameText(spellStep(key, chord.root)) + QUALITY_NAME[chord.quality];
  return chord.bass ? `${name}/${noteNameText(spellStep(key, chord.bass))}` : name;
}

/** MIDI note name for display, e.g. 60 → "C4" (Tone/v1 octave numbering). */
export function midiName(midi: number, accidentals: Accidentals = "sharps"): string {
  return pcName(midi, accidentals) + (Math.floor(midi / 12) - 1);
}
