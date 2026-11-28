/**
 * Agent output → a link that opens it in the app. Pure apart from encoding (async
 * compression): JSON text in, a `LinkResult` out, never a throw.
 *
 *   parse JSON → wrap a bare doc in an envelope → validate (schema + cross-field
 *   rules) → refuse takes → play every bar once through the core → encode
 *
 * The summary (sections, chord names in the key, length) is for the agent to read
 * back and check it wrote what it meant.
 */

import { generateSong } from "../core/generate";
import { scheduleBar } from "../core/schedule";
import { DEFAULT_PRACTICE, effectiveSettings, findSection } from "../core/settings";
import { STYLES } from "../core/styles";
import { nextPosition } from "../core/transport";
import { playerView } from "../core/view";
import { encodeEnvelope, validateEnvelope } from "../model/envelope";
import type { EngineSource, Transport } from "../model/runtime";
import {
  barLength,
  PPQ,
  type BackingSection,
  type Cycle,
  type PatchRef,
  type Role,
  type Section,
  type ShareEnvelope,
  type Song,
} from "../model/schema";
import { assertNever, type DeepReadonly } from "../model/types";

type R<T> = DeepReadonly<T>;

/** Where links open: the deployed app, or the dev server. */
export const APP_URLS = {
  deployed: "https://dougflip.github.io/progression/v2/",
  local: "http://localhost:5173/progression/v2/",
} as const;

export type LinkProblem =
  | { kind: "notJson"; message: string }
  /** Schema or cross-field rule failures, one readable line each (`path: message`). */
  | { kind: "invalid"; errors: string[] }
  /** Takes are recorded in the app; their audio can't be in a link. */
  | { kind: "hasTakes"; sections: string[] }
  /** Valid, but the core failed to play it (a bug worth reporting). */
  | { kind: "unplayable"; message: string };

export interface SectionSummary {
  id: string;
  name: string;
  bars: number;
  tempo: number;
  meter: string;
  /** Chord names in the song's key, in order, e.g. ["Dm7", "G7", "Cmaj7"]. */
  chords: string[];
  /** The same chords as numerals, e.g. ["ii7", "V7", "Imaj7"]. */
  numerals: string[];
  /** This section's own sounds, where it overrides the song's. */
  instruments: Partial<Record<Role, string>>;
}

export interface SongSummary {
  title: string;
  kind: ShareEnvelope["doc"]["kind"];
  key: string;
  /** Sections in arrangement order of first appearance; unused ones are listed in `unused`. */
  sections: SectionSummary[];
  unused: string[];
  /** The song's sound per role (patch ids; custom ones as `custom:<id>`). */
  instruments: Record<Role, string>;
  /** Section names, as played. */
  arrangement: string[];
  /** One pass of the arrangement. */
  bars: number;
  seconds: number;
  practice: { cycle: string; advance: string; muted: string[] } | undefined;
}

export type Checked =
  | { ok: true; envelope: ShareEnvelope; summary: SongSummary }
  | { ok: false; problem: LinkProblem };

export type LinkResult =
  | { ok: true; url: string; envelope: ShareEnvelope; summary: SongSummary }
  | { ok: false; problem: LinkProblem };

/** Checks agent JSON (an envelope, or a bare doc) without encoding it. */
export function checkJson(text: string): Checked {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch (e) {
    return { ok: false, problem: { kind: "notJson", message: (e as Error).message } };
  }
  return checkEnvelope(wrapDoc(input));
}

/** A bare doc (`kind` at the top) becomes `{ version: 2, doc }`; anything else passes through. */
export function wrapDoc(input: unknown): unknown {
  if (typeof input === "object" && input !== null && !Array.isArray(input) && "kind" in input) {
    return { version: 2, doc: input };
  }
  return input;
}

export function checkEnvelope(input: unknown): Checked {
  const valid = validateEnvelope(input);
  if (!valid.ok) return { ok: false, problem: { kind: "invalid", errors: valid.errors } };
  const envelope = valid.value;

  const withTakes = (envelope.doc.sections as R<(Section | BackingSection)[]>)
    .filter((s) => (s.loops ?? []).length > 0)
    .map((s) => s.id);
  if (withTakes.length > 0) {
    return { ok: false, problem: { kind: "hasTakes", sections: withTakes } };
  }

  try {
    const song = envelope.doc.kind === "song" ? envelope.doc : generateSong(envelope.doc, STYLES);
    playThrough(song, envelope);
    return { ok: true, envelope, summary: summarize(song, envelope) };
  } catch (e) {
    return { ok: false, problem: { kind: "unplayable", message: String(e) } };
  }
}

/** Checks, then encodes into a link on `base` (an app URL ending in `/`). */
export async function makeLink(text: string, base: string): Promise<LinkResult> {
  const checked = checkJson(text);
  if (!checked.ok) return checked;
  // The note is for whoever reads the JSON; the app ignores it, so links leave it out.
  const { $comment: _, ...envelope } = checked.envelope;
  const param = await encodeEnvelope(envelope);
  return { ...checked, url: `${base}?s=${param}` };
}

/** Schedules every bar of one pass of the arrangement, as the engine would. */
function playThrough(song: R<Song>, envelope: R<ShareEnvelope>) {
  const source: EngineSource = {
    song: song as Song,
    practice: { ...(envelope.practice ?? DEFAULT_PRACTICE), advance: "auto" },
  };
  let t: Extract<Transport, { status: "playing" }> = {
    status: "playing",
    scope: { kind: "arrangement" },
    at: { arrIdx: 0, lap: 0, bar: 0 },
  };
  let voicing: number[] | undefined;
  for (let i = 0; i < passBars(song); i++) {
    voicing = scheduleBar(source, t.at, t.scope, voicing).voicing;
    t = nextPosition(source, t);
  }
}

function passBars(song: R<Song>): number {
  return song.arrangement.reduce((n, id) => n + findSection(song, id).bars, 0);
}

export function summarize(song: R<Song>, envelope: R<ShareEnvelope>): SongSummary {
  const practice = envelope.practice ?? DEFAULT_PRACTICE;
  const firstAt = new Map<string, number>();
  song.arrangement.forEach((id, i) => firstAt.has(id) || firstAt.set(id, i));

  const sections = [...firstAt].map(([id, arrIdx]): SectionSummary => {
    const section = findSection(song, id as Section["id"]);
    const { tempo, meter } = effectiveSettings(song, section.id);
    // Lap 0 without a cycle: chord names in the song's own key.
    const view = playerView(
      envelope.doc,
      { ...practice, cycle: { kind: "none" } },
      { arrIdx, lap: 0, bar: 0 },
      { kind: "arrangement" },
      STYLES,
    );
    return {
      id,
      name: section.name,
      bars: section.bars,
      tempo,
      meter: `${meter.beatsPerBar}/${meter.beatUnit}`,
      chords: view.chips.map((c) => c.name),
      numerals: view.chips.map((c) => c.numeral),
      instruments: Object.fromEntries(
        Object.entries(section.overrides.instruments ?? {}).map(([role, ref]) => [
          role,
          patchText(ref),
        ]),
      ),
    };
  });

  const seconds = song.arrangement.reduce((total, id) => {
    const section = findSection(song, id);
    const { tempo, meter } = effectiveSettings(song, id);
    return total + (section.bars * barLength(meter) * 60) / (tempo * PPQ);
  }, 0);

  return {
    title: song.title,
    kind: envelope.doc.kind,
    key: song.key,
    instruments: {
      chords: patchText(song.instruments.chords),
      bass: patchText(song.instruments.bass),
      drums: patchText(song.instruments.drums),
    },
    sections,
    unused: song.sections.filter((s) => !firstAt.has(s.id)).map((s) => s.name),
    arrangement: song.arrangement.map((id) => findSection(song, id).name),
    bars: passBars(song),
    seconds,
    practice: envelope.practice && {
      cycle: cycleText(envelope.practice.cycle),
      advance: envelope.practice.advance,
      muted: Object.entries(envelope.practice.mutes)
        .filter(([, muted]) => muted)
        .map(([channel]) => channel),
    },
  };
}

function patchText(ref: R<PatchRef>): string {
  switch (ref.kind) {
    case "builtin":
      return ref.id;
    case "custom":
      return `custom:${ref.id}`;
    default:
      return assertNever(ref);
  }
}

function cycleText(cycle: R<Cycle>): string {
  switch (cycle.kind) {
    case "none":
    case "fourths":
    case "fifths":
      return cycle.kind;
    case "custom":
      return `custom (${cycle.keys.join(" ")})`;
    default:
      return assertNever(cycle);
  }
}

const KIND_TEXT: Record<SongSummary["kind"], string> = {
  backingTrack: "Backing track",
  song: "Song",
};

export function formatSummary(s: SongSummary): string {
  const time = `${Math.floor(s.seconds / 60)}:${String(Math.round(s.seconds % 60)).padStart(2, "0")}`;
  const lines = [`${KIND_TEXT[s.kind]} "${s.title}" in ${s.key} · ${s.bars} bars · ${time}`];
  const sounds = (map: Partial<Record<Role, string>>) =>
    Object.entries(map)
      .map(([role, patch]) => `${role} ${patch}`)
      .join(", ");
  lines.push(`Sounds: ${sounds(s.instruments)}`);
  for (const sec of s.sections) {
    const own = Object.keys(sec.instruments).length ? ` · sounds: ${sounds(sec.instruments)}` : "";
    lines.push(
      `  ${sec.name} (${sec.bars} bars, ${sec.tempo} bpm, ${sec.meter}): ` +
        `${sec.chords.join(" ") || "no chords"}  [${sec.numerals.join(" ")}]${own}`,
    );
  }
  if (s.unused.length) lines.push(`  Not in the arrangement: ${s.unused.join(", ")}`);
  lines.push(`Arrangement: ${s.arrangement.join(" → ")}`);
  if (s.practice) {
    const muted = s.practice.muted.length ? `, muted ${s.practice.muted.join(" ")}` : "";
    lines.push(`Practice: cycle ${s.practice.cycle}, advance ${s.practice.advance}${muted}`);
  }
  return lines.join("\n");
}

export function problemText(problem: LinkProblem): string {
  switch (problem.kind) {
    case "notJson":
      return `Not valid JSON: ${problem.message}`;
    case "invalid":
      return ["Doesn't match the schema:", ...problem.errors.map((e) => `  ${e}`)].join("\n");
    case "hasTakes":
      return (
        `Sections ${problem.sections.join(", ")} have loops. Takes are recorded in the app ` +
        `(their audio stays on the device): leave "loops" empty.`
      );
    case "unplayable":
      return `Valid, but it failed to play (please report this): ${problem.message}`;
    default:
      return assertNever(problem);
  }
}
