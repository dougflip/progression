/**
 * Parts as text, so an agent that can't hear the result can check what it wrote:
 * a drum grid per section (one column per 16th) and the bass as note names, with
 * where each note falls in the bar ("2+" = the and of beat 2) and how long it is.
 *
 * Shown straight (swing off), as written: swing only moves notes at play time.
 * Bass notes are resolved through the core's scheduler, so the names are what
 * plays (in the song's key, first lap).
 */

import { generateSong } from "../core/generate";
import { scheduleBar } from "../core/schedule";
import { DEFAULT_PRACTICE, effectiveSettings, findSection } from "../core/settings";
import { STYLES } from "../core/styles";
import { chordName, keyAccidentals, midiName } from "../core/spelling";
import type { EngineSource } from "../model/runtime";
import {
  barLength,
  DrumInstrument,
  type Meter,
  type NoteEvent,
  type Section,
  type ShareEnvelope,
  type Song,
} from "../model/schema";
import { assertNever, type DeepReadonly } from "../model/types";

type R<T> = DeepReadonly<T>;

/** Grid resolution: a 16th note. Hits between steps are listed under the grid. */
const STEP = 12;
/** Bars per grid row, so long sections wrap. */
const BARS_PER_ROW = 4;

/** Every section, in doc order. */
export function showParts(envelope: R<ShareEnvelope>): string {
  const song = straight(
    envelope.doc.kind === "song" ? envelope.doc : generateSong(envelope.doc, STYLES),
  );
  const source: EngineSource = { song, practice: DEFAULT_PRACTICE };
  return song.sections.map((s) => showSection(source, s)).join("\n\n");
}

/** The song with swing off everywhere, so scheduled times are the written ticks. */
function straight(song: R<Song>): Song {
  const next = structuredClone(song) as Song;
  next.defaults.swing = 0;
  for (const s of next.sections) if (s.overrides.swing !== undefined) s.overrides.swing = 0;
  return next;
}

function showSection(source: EngineSource, section: R<Section>): string {
  const { tempo, meter } = effectiveSettings(source.song, section.id);
  const length = barLength(meter);
  const lines = [
    `${section.name} (${section.id}) · ${section.bars} bars · ${meter.beatsPerBar}/${meter.beatUnit} · ` +
      `${tempo} bpm · a bar is ${length} ticks`,
  ];
  lines.push(...drumGrid(section, meter));
  lines.push(...bassLines(source, section, meter));
  return lines.join("\n");
}

// ── Drums ────────────────────────────────────────────────────────────────────

function drumGrid(section: R<Section>, meter: R<Meter>): string[] {
  const length = barLength(meter);
  const steps = length / STEP;
  const drums = DrumInstrument.options.filter((d) => (section.drums[d] ?? []).length > 0);
  if (drums.length === 0) return ["  drums: none"];

  const lines: string[] = [];
  const offGrid: string[] = [];
  for (let from = 0; from < section.bars; from += BARS_PER_ROW) {
    const bars = Math.min(BARS_PER_ROW, section.bars - from);
    const counts = Array.from({ length: bars }, () => countRow(meter, steps)).join("|");
    lines.push(`  ${"bar " + String(from + 1)}`.padEnd(12) + `|${counts}|`);
    for (const drum of drums) {
      const cells: string[] = [];
      for (let bar = from; bar < from + bars; bar++) {
        let row = "";
        for (let step = 0; step < steps; step++) {
          const tick = bar * length + step * STEP;
          row += section.drums[drum]!.includes(tick) ? "x" : ".";
        }
        cells.push(row);
      }
      lines.push(`  ${drum.padEnd(10)}|${cells.join("|")}|`);
    }
  }
  for (const drum of drums) {
    const hits = section.drums[drum]!.filter((t) => t % STEP !== 0);
    if (hits.length) {
      offGrid.push(
        `${drum} ${hits.map((t) => `${positionName(t % length, meter)} of bar ${Math.floor(t / length) + 1}`).join(", ")}`,
      );
    }
  }
  if (offGrid.length) lines.push(`  between 16ths: ${offGrid.join("; ")}`);
  return lines;
}

/** "1e+a2e+a…" for quarter-note beats; "1+2+…" for 8th-note beats; beat numbers otherwise. */
function countRow(meter: R<Meter>, steps: number): string {
  const perBeat = 192 / meter.beatUnit / STEP; // steps per beat
  let row = "";
  for (let step = 0; step < steps; step++) {
    const beat = Math.floor(step / perBeat) + 1;
    const inBeat = step % perBeat;
    if (inBeat === 0) row += beat < 10 ? String(beat) : String.fromCharCode(55 + beat); // 10 → A
    else if (inBeat * 2 === perBeat) row += "+";
    else if (perBeat === 4) row += inBeat === 1 ? "e" : "a";
    else row += ".";
  }
  return row;
}

/**
 * Where a tick falls in its bar, counted: "1", "2+" (and), "3e", "4a" (16ths of a
 * quarter-note beat), else the beat plus ticks: "2+16" (an 8th-note triplet).
 */
export function positionName(tickInBar: number, meter: R<Meter>): string {
  const beatTicks = 192 / meter.beatUnit;
  const beat = Math.floor(tickInBar / beatTicks) + 1;
  const offset = tickInBar % beatTicks;
  if (offset === 0) return String(beat);
  if (offset * 2 === beatTicks) return `${beat}+`;
  if (offset * 4 === beatTicks) return `${beat}e`;
  if (offset * 4 === beatTicks * 3) return `${beat}a`;
  return `${beat}+${offset}`;
}

/** A length as a note value: "4" quarter, "8." dotted 8th, "8t" 8th triplet, else ticks. */
export function lengthName(ticks: number): string {
  const NAMES: [number, string][] = [
    [192, "1"],
    [144, "2."],
    [96, "2"],
    [72, "4."],
    [48, "4"],
    [36, "8."],
    [32, "4t"],
    [24, "8"],
    [18, "16."],
    [16, "8t"],
    [12, "16"],
    [8, "16t"],
    [6, "32"],
  ];
  const named = NAMES.find(([t]) => t === ticks);
  if (named) return named[1];
  if (ticks % 192 === 0) return `${ticks / 192} bars`;
  return `${ticks} ticks`;
}

// ── Bass ─────────────────────────────────────────────────────────────────────

function bassLines(source: EngineSource, section: R<Section>, meter: R<Meter>): string[] {
  const notes = section.parts.bass;
  if (notes.length === 0) return ["  bass: none"];
  const length = barLength(meter);
  const accidentals = keyAccidentals(source.song.key);
  const arrIdx = Math.max(0, source.song.arrangement.indexOf(section.id));
  const lines = ["  bass (note name, pitch as written, length):"];
  let voicing: number[] | undefined;
  for (let bar = 0; bar < section.bars; bar++) {
    const scheduled = scheduleBar(
      source,
      { arrIdx, lap: 0, bar },
      { kind: "section", sectionId: section.id },
      voicing,
    );
    voicing = scheduled.voicing;
    const chords = scheduled.chords.map((c) =>
      chordName(findSection(source.song, section.id).chords[c.chordIndex]!, source.song.key),
    );
    const inBar = notes.filter((n) => Math.floor(n.start / length) === bar);
    const cells = inBar.map((n) => {
      const played = scheduled.parts.bass.find((p) => p.time === n.start - bar * length);
      const name = played ? midiName(played.midi, accidentals) : "— (no chord sounding)";
      return `${positionName(n.start % length, meter)} ${name} ${pitchText(n)} /${lengthName(n.duration)}`;
    });
    const over = chords.length ? ` [${chords.join(" ")}]` : "";
    lines.push(`    bar ${bar + 1}${over}: ${cells.join(" · ") || "rest"}`);
  }
  return lines;
}

/** The pitch as written: "R", "3", "5↓" (chord tones), "deg ♭7", "+6 st". */
function pitchText(note: R<NoteEvent>): string {
  const p = note.pitch;
  const octave = p.octave ? (p.octave > 0 ? "↑".repeat(p.octave) : "↓".repeat(-p.octave)) : "";
  switch (p.kind) {
    case "chordTone":
      return `(${p.tone === 1 ? "R" : p.tone}${octave})`;
    case "scaleDegree": {
      const acc = p.step.accidental === -1 ? "♭" : p.step.accidental === 1 ? "♯" : "";
      return `(deg ${acc}${p.step.degree}${octave})`;
    }
    case "chromatic":
      return `(+${p.semitones} st${octave})`;
    default:
      return assertNever(p);
  }
}
