/**
 * View data: what screens show, derived from docs by pure functions. The UI
 * renders these and holds no music logic of its own (names, numerals, overrides,
 * bar spans). Golden-tested alongside the scheduled bars.
 */

import {
  barLength,
  MAX_SECTION_BARS,
  PPQ,
  Variant,
  type BackingTrack,
  type DrumInstrument,
  type Bpm,
  type Doc,
  type KeyName,
  type Meter,
  type PatchRef,
  type Practice,
  type Role,
  type ChordEvent,
  type Section,
  type SectionId,
  type Song,
  type TakeId,
  type StyleRef,
  type Swing,
  type Voicing,
} from "../model/schema";
import type {
  EngineSource,
  Jump,
  LoopProblem,
  PlayScope,
  Position,
  Transport,
} from "../model/runtime";
import type { DeepReadonly, NonEmpty } from "../model/types";
import { orderGroups, trackGroove } from "./edit";
import { generateSong, ownPartStyle, partStyle, type GroovePart } from "./generate";
import { sectionTakes, takeWarnings, type TakeWarning } from "./looper";
import { formatNumeral, parseProgression } from "./numerals";
import { DEFAULT_INSTRUMENTS, effectiveSettings, findSection, lapKeys } from "./settings";
import { sectionIdAt } from "./schedule";
import { STYLE_LABELS, VARIANT_LABELS, type Styles } from "./styles";
import { builtinSounds } from "./sounds";
import { chordName } from "./spelling";
import { beatLength, sameMeter } from "./time";
import { nextPosition } from "./transport";

type R<T> = DeepReadonly<T>;

/** A resolved setting and where it comes from: the doc's value, or this section's override. */
export interface Setting<T> {
  value: T;
  from: "song" | "section";
}

const setting = <T>(override: T | undefined, base: T): Setting<T> =>
  override === undefined ? { value: base, from: "song" } : { value: override, from: "section" };

/** What a section plays with, by doc kind: the settings that doc's UI shows. */
export type SectionSettings =
  | {
      kind: "backingTrack";
      /** Each part's style (`partStyle`): a section override if the section sets one. */
      drumsStyle: Setting<R<StyleRef>>;
      bassStyle: Setting<R<StyleRef>>;
      drums: Setting<Variant>;
      bass: Setting<Variant>;
      tempo: Setting<Bpm>;
      voicing: Setting<Voicing>; // song-level only in backing tracks
      instruments: Record<Role, Setting<R<PatchRef>>>;
    }
  | {
      kind: "song";
      tempo: Setting<Bpm>;
      meter: Setting<R<Meter>>;
      swing: Setting<Swing>;
      voicing: Setting<Voicing>;
      instruments: Record<Role, Setting<R<PatchRef>>>;
    };

export function sectionSettings(doc: R<Doc>, sectionId: SectionId): SectionSettings {
  if (doc.kind === "backingTrack") return backingSettings(doc, sectionId);
  const o = findSection(doc, sectionId).overrides;
  const d = doc.defaults;
  const instrument = (role: Role) => setting(o.instruments?.[role], doc.instruments[role]);
  return {
    kind: "song",
    tempo: setting(o.tempo, d.tempo),
    meter: setting(o.meter, d.meter),
    swing: setting(o.swing, d.swing),
    voicing: setting(o.voicing, d.voicing),
    instruments: {
      chords: instrument("chords"),
      bass: instrument("bass"),
      drums: instrument("drums"),
    },
  };
}

function backingSettings(
  bt: R<BackingTrack>,
  sectionId: SectionId,
): Extract<SectionSettings, { kind: "backingTrack" }> {
  const s = bt.sections.find((x) => x.id === sectionId);
  if (!s) throw new Error(`no section with id "${sectionId}"`);
  const instrument = (role: Role) =>
    setting<R<PatchRef>>(
      s.instruments?.[role],
      bt.instruments?.[role] ?? DEFAULT_INSTRUMENTS[role],
    );
  return {
    kind: "backingTrack",
    drumsStyle: setting(ownPartStyle(s, "drums"), partStyle(bt, undefined, "drums")),
    bassStyle: setting(ownPartStyle(s, "bass"), partStyle(bt, undefined, "bass")),
    drums: setting(s.drums, bt.drums),
    bass: setting(s.bass, bt.bass),
    tempo: setting(s.tempo, bt.tempo),
    voicing: { value: bt.voicing, from: "song" },
    instruments: {
      chords: instrument("chords"),
      bass: instrument("bass"),
      drums: instrument("drums"),
    },
  };
}

/** One chord chip. */
export interface ChipView {
  chordIndex: number;
  numeral: string; // "ii7", "bVII", "IV/I"
  name: string; // in the shown key: "Dm7", "Bb", "F/C"
  start: number; // ticks in the section
  duration: number;
  /** Bars of the section this chord sounds in (0-based): bar-progress dots, cue outlines. */
  bars: number[];
}

export interface PlayerView {
  title: string;
  kind: Doc["kind"];
  /** The key now (the lap's key while cycling). */
  key: KeyName;
  /** KEY scrubber: every lap's key, and the current lap. */
  keys: NonEmpty<KeyName>;
  lap: number;
  /** SONG road: the arrangement, and the current entry (undefined while looping one section). */
  arrangement: {
    arrIdx: number;
    sectionId: SectionId;
    name: string;
    bars: number;
    color: number;
    /** The section has a take that isn't muted (it plays unless a cycle is on). */
    loops: boolean;
  }[];
  arrIdx: number | undefined;
  section: { id: SectionId; name: string; bars: number; bar: number; color: number };
  settings: SectionSettings;
  meter: R<Meter>;
  barLength: number;
  chips: ChipView[];
}

/** How many section colours the UI has (`--sec-0` …). */
export const SECTION_COLORS = 6;

/**
 * A section's colour: its place in the doc's section list, so it's the same wherever the
 * section appears and stays put when the arrangement changes. Not stored.
 */
export function sectionColor(song: R<Song>, sectionId: SectionId): number {
  return (
    Math.max(
      0,
      song.sections.findIndex((s) => s.id === sectionId),
    ) % SECTION_COLORS
  );
}

/** Everything the player header, scrubbers and chips show at a position. */
export function playerView(
  doc: R<Doc>,
  practice: R<Practice>,
  at: Position,
  scope: PlayScope,
  styles: Styles,
): PlayerView {
  const song: R<Song> = doc.kind === "song" ? doc : generateSong(doc, styles);
  const sectionId = sectionIdAt({ song, practice }, at, scope);
  const section = findSection(song, sectionId);
  const keys = lapKeys(song, practice);
  const key = keys[at.lap % keys.length]!;
  const meter = effectiveSettings(song, sectionId).meter;
  const length = barLength(meter);
  const lastBar = (end: number) => Math.ceil(end / length) - 1;

  return {
    title: song.title,
    kind: doc.kind,
    key,
    keys: [...keys] as NonEmpty<KeyName>,
    lap: at.lap % keys.length,
    arrangement: song.arrangement.map((id, arrIdx) => {
      const s = findSection(song, id);
      return {
        arrIdx,
        sectionId: id,
        name: s.name,
        bars: s.bars,
        color: sectionColor(song, id),
        loops: s.loops.some((t) => !t.muted),
      };
    }),
    arrIdx: scope.kind === "arrangement" ? at.arrIdx : undefined,
    section: {
      id: section.id,
      name: section.name,
      bars: section.bars,
      bar: at.bar,
      color: sectionColor(song, section.id),
    },
    settings: sectionSettings(doc, sectionId),
    meter,
    barLength: length,
    chips: section.chords.map((c, chordIndex) => {
      const first = Math.floor(c.start / length);
      const last = Math.min(lastBar(c.start + c.duration), section.bars - 1);
      return {
        chordIndex,
        numeral: formatNumeral(c),
        name: chordName(c, key),
        start: c.start,
        duration: c.duration,
        bars: Array.from({ length: last - first + 1 }, (_, i) => first + i),
      };
    }),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// The studio
// ─────────────────────────────────────────────────────────────────────────────

/** A groove as the studio names it: "Rock simple". */
export function grooveText(style: R<StyleRef>, variant: Variant): string {
  return `${STYLE_LABELS[style.id]} ${VARIANT_LABELS[variant].toLowerCase()}`;
}

/** The studio's song row: the song-level values (what sections without overrides play). */
export type SongRowView = {
  key: KeyName;
  tempo: Bpm;
  voicing: Voicing;
  /** Sounds the song row picks. Drums aren't offered (one kit). */
  sounds: Record<"chords" | "bass", R<PatchRef>>;
} & (
  | {
      kind: "backingTrack";
      grooves: Record<GroovePart, { style: R<StyleRef>; variant: Variant; text: string }>;
    }
  | { kind: "song"; meter: R<Meter>; swing: Swing }
);

export function songRowView(doc: R<Doc>): SongRowView {
  switch (doc.kind) {
    case "backingTrack": {
      const groove = (part: GroovePart) => {
        const g = trackGroove(doc, part);
        return { ...g, text: grooveText(g.style, g.variant) };
      };
      return {
        kind: "backingTrack",
        key: doc.key,
        tempo: doc.tempo,
        voicing: doc.voicing,
        sounds: {
          chords: doc.instruments?.chords ?? DEFAULT_INSTRUMENTS.chords,
          bass: doc.instruments?.bass ?? DEFAULT_INSTRUMENTS.bass,
        },
        grooves: { drums: groove("drums"), bass: groove("bass") },
      };
    }
    case "song":
      return {
        kind: "song",
        key: doc.key,
        tempo: doc.defaults.tempo,
        voicing: doc.defaults.voicing,
        sounds: { chords: doc.instruments.chords, bass: doc.instruments.bass },
        meter: doc.defaults.meter,
        swing: doc.defaults.swing,
      };
  }
}

/** The sounds a role's picker offers: the built-ins, then a song's own patches for that role. */
export function soundOptions(doc: R<Doc>, role: "chords" | "bass"): R<PatchRef>[] {
  const builtins: R<PatchRef>[] = builtinSounds(role);
  if (doc.kind === "backingTrack") return builtins;
  const custom = Object.entries(doc.patches)
    .filter(([, p]) => p.role === role)
    .map(([id]) => ({ kind: "custom", id }) as R<PatchRef>);
  return [...builtins, ...custom];
}

/** One row of a groove's small drawing: 16 sixteenth steps, `true` = a hit or note. */
export interface GrooveRow {
  label: string;
  steps: boolean[];
}

/** A pickable groove: one style × variant for one part, drawn small. */
export interface GrooveOption {
  style: StyleRef;
  variant: Variant;
  name: string; // "Rock"
  variantName: string; // "Simple"
  rows: GrooveRow[];
}

/** How the drawing groups drums: kick, snare-like, and cymbals. */
const DRUM_ROWS: readonly { label: string; drums: readonly DrumInstrument[] }[] = [
  { label: "Cymbals", drums: ["hat", "hatOpen", "ride", "rideBell", "crash"] },
  { label: "Snare", drums: ["snare", "clap", "tom", "tom2"] },
  { label: "Kick", drums: ["kick"] },
];

const SIXTEENTH = PPQ / 4;
const steps16 = (ticks: readonly number[]): boolean[] => {
  const steps = Array.from({ length: 16 }, () => false);
  for (const t of ticks) steps[Math.min(15, Math.floor(t / SIXTEENTH))] = true;
  return steps;
};

/**
 * Every groove for a part (each style × simple/busy), from the real style data. A
 * drum groove draws three rows (cymbals, snare, kick); a bass groove one row per
 * chord quality (major, minor), since the phrase depends on the chord.
 */
export function grooveOptions(part: GroovePart, styles: Styles): GrooveOption[] {
  return Object.values(styles).flatMap((def) =>
    Variant.options.map((variant): GrooveOption => {
      const rows: GrooveRow[] =
        part === "drums"
          ? DRUM_ROWS.map((r) => ({
              label: r.label,
              steps: steps16(r.drums.flatMap((d) => def.drums[variant][d] ?? [])),
            }))
          : (["major", "minor"] as const).map((q) => ({
              label: q === "major" ? "Major" : "Minor",
              steps: steps16(def.bass[variant][q].map((n) => n.start)),
            }));
      return {
        style: { kind: "builtin", id: def.id },
        variant,
        name: def.label,
        variantName: VARIANT_LABELS[variant],
        rows,
      };
    }),
  );
}

/** The studio's mini player: what's sounding and what comes next. */
export interface NowView {
  chord: string | undefined; // "Dm7"; undefined when the section has no chords there
  section: string;
  bar: number; // 1-based, in the section
  next: string | undefined;
}

/**
 * What's sounding at `at` (the chord `chordIndex`, or the first chord in the bar) and
 * the next chord to sound, following the transport's rules (advance, loops, a queued
 * jump, the next lap's key). `undefined` next = nothing different comes up.
 */
export function nowView(
  doc: R<Doc>,
  practice: R<Practice>,
  at: Position,
  scope: PlayScope,
  jump: Jump | undefined,
  chordIndex: number | undefined,
  styles: Styles,
): NowView {
  const song: R<Song> = doc.kind === "song" ? doc : generateSong(doc, styles);
  const source = { song, practice } as EngineSource;
  const view = playerView(doc, practice, at, scope, styles);
  const chipAt = (v: PlayerView, bar: number) => v.chips.find((c) => c.bars.includes(bar));
  const current =
    (chordIndex !== undefined ? view.chips[chordIndex] : undefined) ??
    chipAt(view, view.section.bar);
  const base = {
    chord: current?.name,
    section: view.section.name,
    bar: view.section.bar + 1,
  };

  const following = current && view.chips[current.chordIndex + 1];
  if (following) return { ...base, next: following.name };

  // Step bar by bar until a different chord or a new pass of a section.
  let t: Extract<Transport, { status: "playing" }> = { status: "playing", scope, at };
  if (jump) t.jump = jump;
  for (let i = 0; i < MAX_SECTION_BARS * 2; i++) {
    const prev = t.at;
    t = nextPosition(source, t);
    const v = playerView(doc, practice, t.at, scope, styles);
    const chip = chipAt(v, t.at.bar);
    const newPass = t.at.bar <= prev.bar || t.at.arrIdx !== prev.arrIdx || t.at.lap !== prev.lap;
    if (chip && (newPass || chip.chordIndex !== current?.chordIndex)) {
      return { ...base, next: chip.name };
    }
  }
  return { ...base, next: undefined };
}

/** One chord of a section card. Its index is the chord's (in the progression or `chords`). */
export interface TokenView {
  numeral: string; // "ii7", "IV/I"
  name: string; // in the key: "Dm7"
  /** Bars it lasts (a song's chord may last part of one: 0.5). */
  bars: number;
  /** Its length when it isn't one bar: "2 bars", "2 beats". */
  length: string | undefined;
}

/**
 * A song card's token: a chord (`index` in the section's `chords`), or a gap, where no
 * chord sounds (before, between or after the chords).
 */
export type SongTokenView =
  | (TokenView & { kind: "chord"; index: number })
  | { kind: "gap"; bars: number; length: string | undefined };

/** A backing section's token: a chord of its progression. */
export interface BackingTokenView extends TokenView {
  /** It has its own `:bars` (else the section's bars-per-chord). */
  ownBars: boolean;
}

/** What a studio card shows for either doc kind. */
interface CardBase {
  id: SectionId;
  name: string;
  bars: number;
  color: number;
  /** Entries in the song order (0: it doesn't play). */
  plays: number;
  tempo: Setting<Bpm>;
  sounds: Record<"chords" | "bass", Setting<R<PatchRef>>>;
  takes: number;
}

/** A section as its studio card shows it, by doc kind. */
export type SectionCardView =
  | (CardBase & {
      kind: "backingTrack";
      tokens: BackingTokenView[];
      progression: string;
      barsPerChord: number;
      grooves: Record<GroovePart, { text: string; from: Setting<unknown>["from"] }>;
    })
  | (CardBase & {
      kind: "song";
      /** Empty when the section has no chords. */
      tokens: SongTokenView[];
      meter: Setting<R<Meter>>;
      /** Its meter isn't the song's (shown by the bars). */
      ownMeter: boolean;
      swing: Setting<Swing>;
      voicing: Setting<Voicing>;
    });

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** A length in bars as a card says it: undefined for one bar, else "2 bars" or "3 beats". */
function lengthText(ticks: number, meter: R<Meter>): string | undefined {
  const bar = barLength(meter);
  if (ticks === bar) return undefined;
  if (ticks % bar === 0) return plural(ticks / bar, "bar");
  const beats = ticks / beatLength(meter);
  return plural(Math.round(beats * 100) / 100, "beat");
}

/** A song section's chords as tokens, with a gap token wherever no chord sounds. */
function songTokens(section: R<Section>, meter: R<Meter>, key: KeyName): SongTokenView[] {
  if (section.chords.length === 0) return [];
  const bar = barLength(meter);
  const tokens: SongTokenView[] = [];
  const gap = (from: number, to: number) => {
    if (to > from)
      tokens.push({ kind: "gap", bars: (to - from) / bar, length: lengthText(to - from, meter) });
  };
  let at = 0;
  section.chords.forEach((c: R<ChordEvent>, index: number) => {
    gap(at, c.start);
    tokens.push({
      kind: "chord",
      index,
      numeral: formatNumeral(c),
      name: chordName(c, key),
      bars: c.duration / bar,
      length: lengthText(c.duration, meter),
    });
    at = c.start + c.duration;
  });
  gap(at, section.bars * bar);
  return tokens;
}

/** Every section of the doc as a card, chord names in `key`. */
export function sectionCardsView(doc: R<Doc>, key: KeyName): SectionCardView[] {
  switch (doc.kind) {
    case "backingTrack":
      return backingCards(doc, key);
    case "song":
      return songCards(doc, key);
  }
}

const playsOf = (doc: R<Doc>, id: SectionId) => doc.arrangement.filter((x) => x === id).length;

function backingCards(bt: R<BackingTrack>, key: KeyName): SectionCardView[] {
  return bt.sections.map((s, i) => {
    const parsed = parseProgression(s.progression);
    const chords = parsed.ok ? parsed.chords : [];
    const st = backingSettings(bt, s.id);
    const groove = (style: Setting<R<StyleRef>>, variant: Setting<Variant>) => ({
      text: grooveText(style.value, variant.value),
      from:
        style.from === "section" || variant.from === "section"
          ? ("section" as const)
          : ("song" as const),
    });
    const tokens = chords.map((c): BackingTokenView => {
      const bars = c.bars ?? s.barsPerChord;
      return {
        numeral: formatNumeral(c),
        name: chordName(c, key),
        bars,
        length: bars === 1 ? undefined : plural(bars, "bar"),
        ownBars: c.bars !== undefined,
      };
    });
    return {
      kind: "backingTrack",
      id: s.id,
      name: s.name,
      bars: tokens.reduce((n, t) => n + t.bars, 0),
      color: i % SECTION_COLORS,
      progression: s.progression,
      barsPerChord: s.barsPerChord,
      tokens,
      plays: playsOf(bt, s.id),
      grooves: {
        drums: groove(st.drumsStyle, st.drums),
        bass: groove(st.bassStyle, st.bass),
      },
      tempo: st.tempo,
      sounds: { chords: st.instruments.chords, bass: st.instruments.bass },
      takes: s.loops?.length ?? 0,
    };
  });
}

function songCards(song: R<Song>, key: KeyName): SectionCardView[] {
  return song.sections.map((s, i) => {
    const st = sectionSettings(song, s.id);
    if (st.kind !== "song") throw new Error("a song's settings");
    const meter = st.meter.value;
    return {
      kind: "song",
      id: s.id,
      name: s.name,
      bars: s.bars,
      color: i % SECTION_COLORS,
      tokens: songTokens(s, meter, key),
      plays: playsOf(song, s.id),
      tempo: st.tempo,
      meter: st.meter,
      ownMeter: !sameMeter(meter, song.defaults.meter),
      swing: st.swing,
      voicing: st.voicing,
      sounds: { chords: st.instruments.chords, bass: st.instruments.bass },
      takes: s.loops.length,
    };
  });
}

/** One entry of the studio's song order: a run of one section, "Verse ×2". */
export interface OrderGroupView {
  sectionId: SectionId;
  name: string;
  color: number;
  count: number;
  /** Arrangement index of its first entry. */
  start: number;
}

/** The song order with repeats folded, named and coloured. */
export function songOrderView(doc: R<Doc>): OrderGroupView[] {
  return orderGroups(doc.arrangement).map((g) => {
    const i = doc.sections.findIndex((s) => s.id === g.sectionId);
    return { ...g, name: doc.sections[i]?.name ?? "?", color: Math.max(0, i) % SECTION_COLORS };
  });
}

/** One take in the ⚙ Loops tab: its settings, what changed since it was recorded, and a load problem. */
export interface TakeRowView {
  id: TakeId;
  name: string;
  bars: number;
  gain: number;
  muted: boolean;
  warnings: TakeWarning[];
  /** Reported by the engine this play session: the take is silent. */
  problem: LoopProblem | undefined;
}

/** The takes of one section of the open item, for the Loops tab. */
export function takeRowsView(
  source: R<EngineSource>,
  sectionId: SectionId,
  problems: ReadonlyMap<string, LoopProblem>,
): TakeRowView[] {
  return sectionTakes(source.doc ?? source.song, sectionId).map((t) => ({
    id: t.id,
    name: t.name,
    bars: t.bars,
    gain: t.gain,
    muted: t.muted === true,
    warnings: takeWarnings(t, source, sectionId),
    problem: problems.get(t.id),
  }));
}
