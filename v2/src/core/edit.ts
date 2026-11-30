/**
 * Studio edits: the song row, the sections (cards, for both doc kinds), a song's meter
 * and swing, and the song order.
 * Pure: each takes a doc and returns a new one; the input is never changed.
 */

import {
  BackingSection,
  MAX_SECTION_BARS,
  type BackingTrack,
  type BuiltinPatchRef,
  type Bpm,
  type Doc,
  type Meter,
  type PatchRef,
  type Role,
  type Section,
  type SectionId,
  type Song,
  type StyleRef,
  type Swing,
  type TakeId,
  type Variant,
  type Voicing,
} from "../model/schema";
import { assertNever, type DeepReadonly, type NonEmpty } from "../model/types";
import { partStyle, type GroovePart } from "./generate";
import type { TakeCopy } from "./looper";
import { isEmptyCut, remeterSection, sameMeter, type SectionCut } from "./time";
import { parseProgression, progressionBars } from "./numerals";
import { progressionTokens } from "./progression";

type R<T> = DeepReadonly<T>;

/** One part's groove: a style and its simple/busy variant. */
export interface Groove {
  style: R<StyleRef>;
  variant: Variant;
}

/** A backing track's own groove for a part (what its sections inherit). */
export function trackGroove(bt: R<BackingTrack>, part: GroovePart): Groove {
  return { style: partStyle(bt, undefined, part), variant: bt[part] };
}

/**
 * Sets one part's groove on the track; the other part keeps what it plays. The
 * track is written in one form: `style` is the drums' style and `bassStyle` is set
 * only when the bass differs, so docs don't collect redundant fields.
 */
export function setTrackGroove(
  bt: R<BackingTrack>,
  part: GroovePart,
  groove: Groove,
): BackingTrack {
  const drums = part === "drums" ? groove : trackGroove(bt, "drums");
  const bass = part === "bass" ? groove : trackGroove(bt, "bass");
  const { drumsStyle: _d, bassStyle: _b, ...rest } = structuredClone(bt) as BackingTrack;
  const next: BackingTrack = {
    ...rest,
    style: { ...drums.style },
    drums: drums.variant,
    bass: bass.variant,
  };
  if (bass.style.id !== drums.style.id) next.bassStyle = { ...bass.style };
  return next;
}

/** The song tempo (a backing track's `tempo`, a song's default). */
export function setTempo(doc: R<Doc>, tempo: Bpm): Doc {
  switch (doc.kind) {
    case "backingTrack":
      return { ...doc, tempo } as BackingTrack;
    case "song":
      return { ...doc, defaults: { ...doc.defaults, tempo } } as Doc;
  }
}

/** The song voicing (a backing track's `voicing`, a song's default). */
export function setVoicing(doc: R<Doc>, voicing: Voicing): Doc {
  switch (doc.kind) {
    case "backingTrack":
      return { ...doc, voicing } as BackingTrack;
    case "song":
      return { ...doc, defaults: { ...doc.defaults, voicing } } as Doc;
  }
}

/**
 * The song's sound for a role. A song can play its own (custom) patches too; a
 * backing track takes built-ins only.
 */
export function setSound<D extends R<Doc>>(doc: D, role: Role, sound: R<PatchRef>): DocOf<D> {
  if (doc.kind === "backingTrack") builtinOnly(sound);
  const next = structuredClone(doc) as unknown as Doc;
  next.instruments = { ...next.instruments, [role]: structuredClone(sound) } as Doc["instruments"];
  return next as DocOf<D>;
}

function builtinOnly(sound: R<PatchRef>): asserts sound is R<BuiltinPatchRef> {
  if (sound.kind !== "builtin") throw new Error("a backing track plays built-in sounds only");
}

// ─────────────────────────────────────────────────────────────────────────────
// Song-only settings: meter and swing
// ─────────────────────────────────────────────────────────────────────────────

/** What a meter change made, and what it cut (only sections that lost something). */
export interface MeterChange {
  song: Song;
  cuts: SectionCut[];
}

/** `after` with every section whose meter changed from `before` re-metered (`remeterSection`). */
function remeter(before: R<Song>, after: Song): MeterChange {
  const cuts: SectionCut[] = [];
  after.sections = after.sections.map((s) => {
    const old = before.sections.find((x) => x.id === s.id)!;
    const was = old.overrides.meter ?? before.defaults.meter;
    const now = s.overrides.meter ?? after.defaults.meter;
    if (sameMeter(was, now)) return s;
    const r = remeterSection(s, was, now);
    if (!isEmptyCut(r.cut)) cuts.push({ sectionId: s.id, name: s.name, cut: r.cut });
    return r.section;
  }) as NonEmpty<Section>;
  return { song: after, cuts };
}

/**
 * The song's meter. Sections without their own meter keep their bars, and anything
 * past a bar's new end is cut (`cuts` says what, so the UI can confirm first).
 */
export function setSongMeter(song: R<Song>, meter: Meter): MeterChange {
  const next = structuredClone(song) as Song;
  next.defaults.meter = { ...meter };
  return remeter(song, next);
}

/** A section's own meter, or `undefined` for the song's. Cuts as `setSongMeter` does. */
export function setSectionMeter(
  song: R<Song>,
  id: SectionId,
  meter: Meter | undefined,
): MeterChange {
  const next = updateSection(song, id, (s) => ({
    ...s,
    overrides: withField(s.overrides, "meter", meter && { ...meter }),
  }));
  return remeter(song, next);
}

/** The song's swing (0–1). */
export function setSwing(song: R<Song>, swing: Swing): Song {
  return { ...song, defaults: { ...song.defaults, swing } } as Song;
}

/** A section's own swing, or `undefined` for the song's. */
export function setSectionSwing(song: R<Song>, id: SectionId, swing: Swing | undefined): Song {
  return updateSection(song, id, (s) => ({
    ...s,
    overrides: withField(s.overrides, "swing", swing),
  }));
}

/** A section's own voicing (songs only; a backing track's is song-wide), or `undefined`. */
export function setSectionVoicing(
  song: R<Song>,
  id: SectionId,
  voicing: Voicing | undefined,
): Song {
  return updateSection(song, id, (s) => ({
    ...s,
    overrides: withField(s.overrides, "voicing", voicing),
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Sections (cards), for both doc kinds
// ─────────────────────────────────────────────────────────────────────────────

/** The (writable) doc an edit of `D` returns: a backing track for a backing track, and so on. */
export type DocOf<D> = D extends { kind: "backingTrack" }
  ? BackingTrack
  : D extends { kind: "song" }
    ? Song
    : never;

/** `obj` with `key` set to `value`, or without `key` when `value` is undefined. */
function withField<T extends object, K extends keyof T>(
  obj: T,
  key: K,
  value: T[K] | undefined,
): T {
  const { [key]: _old, ...rest } = obj;
  return (value === undefined ? rest : { ...rest, [key]: value }) as T;
}

function findIn(doc: R<Doc>, id: SectionId): R<BackingSection | Section> {
  const s = (doc.sections as readonly R<BackingSection | Section>[]).find((x) => x.id === id);
  if (!s) throw new Error(`no section with id "${id}"`);
  return s;
}

/** `doc` with section `id` replaced by what `change` makes of a copy of it. */
function updateSection(
  doc: R<BackingTrack>,
  id: SectionId,
  change: (s: BackingSection) => BackingSection,
): BackingTrack;
function updateSection(doc: R<Song>, id: SectionId, change: (s: Section) => Section): Song;
function updateSection(
  doc: R<Doc>,
  id: SectionId,
  change: (s: BackingSection & Section) => BackingSection | Section,
): Doc {
  findIn(doc, id);
  const copy = structuredClone(doc) as Doc;
  const sections = (copy.sections as unknown as (BackingSection & Section)[]).map((s) =>
    s.id === id ? change(s) : s,
  );
  copy.sections = sections as never;
  return copy;
}

/** Each doc kind's own change to a section, picked by the doc's kind. */
function updateEither<D extends R<Doc>>(
  doc: D,
  id: SectionId,
  change: {
    backingTrack: (s: BackingSection) => BackingSection;
    song: (s: Section) => Section;
  },
): DocOf<D> {
  const d = doc as R<Doc>;
  switch (d.kind) {
    case "backingTrack":
      return updateSection(d, id, change.backingTrack) as DocOf<D>;
    case "song":
      return updateSection(d, id, change.song) as DocOf<D>;
  }
}

function findBacking(bt: R<BackingTrack>, id: SectionId): R<BackingSection> {
  return findIn(bt, id) as R<BackingSection>;
}

/** Why a progression can't be used. Turned into text by the UI. */
export type ProgressionProblem =
  | { kind: "unreadable"; errors: string[] }
  | { kind: "tooLong"; bars: number; max: number }
  | { kind: "shorterThanTake"; bars: number; takeBars: number }
  | { kind: "invalid"; errors: string[] };

export type ProgressionEdit =
  | { ok: true; doc: BackingTrack }
  | { ok: false; problem: ProgressionProblem };

/**
 * A section's new progression (whitespace tidied), or why it can't be used: it
 * doesn't parse, it's longer than a section can be, or it would be shorter than one
 * of the section's recordings. The doc is unchanged on a problem, so playback keeps
 * the last good progression.
 */
export function setProgression(bt: R<BackingTrack>, id: SectionId, text: string): ProgressionEdit {
  const section = findBacking(bt, id);
  const progression = progressionTokens(text).join(" ");
  const parsed = parseProgression(progression);
  if (!parsed.ok) return { ok: false, problem: { kind: "unreadable", errors: parsed.errors } };
  const bars = progressionBars(parsed.chords, section.barsPerChord);
  if (bars > MAX_SECTION_BARS)
    return { ok: false, problem: { kind: "tooLong", bars, max: MAX_SECTION_BARS } };
  const takeBars = Math.max(0, ...(section.loops ?? []).map((t) => t.bars));
  if (bars < takeBars) return { ok: false, problem: { kind: "shorterThanTake", bars, takeBars } };
  const doc = updateSection(bt, id, (s) => ({ ...s, progression }));
  const check = BackingSection.safeParse(doc.sections.find((s) => s.id === id));
  if (!check.success)
    return {
      ok: false,
      problem: { kind: "invalid", errors: check.error.issues.map((i) => i.message) },
    };
  return { ok: true, doc };
}

/** A trimmed section name (at most 40 characters), or undefined if it's empty. */
export function cleanSectionName(text: string): string | undefined {
  const t = text.trim().slice(0, 40).trim();
  return t || undefined;
}

/** Renames a section. A blank name changes nothing. */
export function renameSection<D extends R<Doc>>(doc: D, id: SectionId, text: string): DocOf<D> {
  const name = cleanSectionName(text);
  return updateEither(doc, id, {
    backingTrack: (s) => (name ? { ...s, name } : s),
    song: (s) => (name ? { ...s, name } : s),
  });
}

/** What "+ Section" adds to a backing track: four bars, I IV V I. */
export const NEW_SECTION_PROGRESSION = "I IV V I";

/** How many bars "+ Section" gives a song's new (empty) section. */
export const NEW_SONG_SECTION_BARS = 4;

/** "Section N", the first N past the section count that no section uses. */
function newSectionName(doc: R<Doc>): string {
  const names = new Set(doc.sections.map((s) => s.name));
  let n = doc.sections.length + 1;
  while (names.has(`Section ${n}`)) n++;
  return `Section ${n}`;
}

/**
 * Adds a section, playing the song's settings, at the end of the song order. A
 * backing track's plays I IV V I; a song's is empty, 4 bars in the song's meter.
 */
export function addSection<D extends R<Doc>>(doc: D, id: SectionId): DocOf<D> {
  if (doc.sections.some((s) => s.id === id)) throw new Error(`section id "${id}" is taken`);
  const name = newSectionName(doc);
  const d = structuredClone(doc) as unknown as Doc;
  switch (d.kind) {
    case "backingTrack":
      d.sections = [
        ...d.sections,
        { id, name, progression: NEW_SECTION_PROGRESSION, barsPerChord: 1 },
      ];
      break;
    case "song":
      d.sections = [
        ...d.sections,
        {
          id,
          name,
          bars: NEW_SONG_SECTION_BARS,
          overrides: {},
          chords: [],
          drums: {},
          parts: { bass: [] },
          loops: [],
        },
      ];
      break;
    default:
      assertNever(d);
  }
  d.arrangement = [...d.arrangement, id];
  return d as DocOf<D>;
}

/** "Verse copy", kept within a section name's 40 characters. */
export function sectionCopyName(name: string): string {
  const suffix = " copy";
  return name.slice(0, 40 - suffix.length).trimEnd() + suffix;
}

/**
 * A copy of section `id` ("Verse copy", new id `newId`), right after it in the
 * section list and not in the song order. Its takes get the ids `takeId` gives; a
 * take it gives none is left out. `copies` says which audio to copy where.
 */
export function duplicateSection<D extends R<Doc>>(
  doc: D,
  id: SectionId,
  newId: SectionId,
  takeId: (from: TakeId) => TakeId | undefined,
): { doc: DocOf<D>; copies: TakeCopy[] } {
  if (doc.sections.some((s) => s.id === newId)) throw new Error(`section id "${newId}" is taken`);
  const source = structuredClone(findIn(doc, id)) as BackingSection | Section;
  const copies: TakeCopy[] = [];
  const loops = (source.loops ?? []).flatMap((take) => {
    const to = takeId(take.id);
    if (!to) return [];
    copies.push({ from: take.id, to });
    return [{ ...take, id: to }];
  });
  const copy = { ...source, id: newId, name: sectionCopyName(source.name) };
  if (source.loops) copy.loops = loops;
  const next = structuredClone(doc) as unknown as Doc;
  const sections: (BackingSection | Section)[] = [...next.sections];
  sections.splice(sections.findIndex((s) => s.id === id) + 1, 0, copy);
  next.sections = sections as Doc["sections"] as never;
  return { doc: next as DocOf<D>, copies };
}

/**
 * Deletes a section and every entry of it in the song order. The last section can't
 * go. If the order would be empty, it plays the first section left.
 */
export function deleteSection<D extends R<Doc>>(doc: D, id: SectionId): DocOf<D> {
  findIn(doc, id);
  if (doc.sections.length === 1) throw new Error("a doc keeps at least one section");
  const copy = structuredClone(doc) as unknown as Doc;
  const sections = (copy.sections as (BackingSection | Section)[]).filter((s) => s.id !== id);
  copy.sections = sections as Doc["sections"] as never;
  const order = copy.arrangement.filter((x) => x !== id);
  copy.arrangement = (order.length ? order : [sections[0]!.id]) as NonEmpty<SectionId>;
  return copy as DocOf<D>;
}

const STYLE_FIELD = { drums: "drumsStyle", bass: "bassStyle" } as const;

/**
 * A section's own groove for one part, or `undefined` for the song's. A section
 * writes per-part fields only (`drumsStyle` + `drums`, `bassStyle` + `bass`), so each
 * part is overridden or not on its own. An old `style` is first expanded into the
 * parts that lack their own, so they keep playing the same. An override equal to the
 * track's groove is kept: the user set it.
 */
export function setSectionGroove(
  bt: R<BackingTrack>,
  id: SectionId,
  part: GroovePart,
  groove: Groove | undefined,
): BackingTrack {
  return updateSection(bt, id, (section) => {
    const { style, ...s } = section;
    if (style) {
      for (const p of ["drums", "bass"] as const) s[STYLE_FIELD[p]] ??= { ...style };
    }
    const field = STYLE_FIELD[part];
    if (groove) {
      s[field] = { ...groove.style };
      s[part] = groove.variant;
    } else {
      delete s[field];
      delete s[part];
    }
    return s;
  });
}

/** A section's own tempo, or `undefined` for the song's. */
export function setSectionTempo<D extends R<Doc>>(
  doc: D,
  id: SectionId,
  tempo: Bpm | undefined,
): DocOf<D> {
  return updateEither(doc, id, {
    backingTrack: (s) => withField(s, "tempo", tempo),
    song: (s) => ({ ...s, overrides: withField(s.overrides, "tempo", tempo) }),
  });
}

/** `instruments` with `role` set to `sound` (or removed); undefined once empty. */
function withSound<I extends Partial<Record<Role, unknown>>>(
  instruments: I | undefined,
  role: Role,
  sound: R<PatchRef> | undefined,
): I | undefined {
  const next = withField(
    { ...instruments } as I,
    role,
    sound && (structuredClone(sound) as I[Role]),
  );
  return Object.keys(next).length ? next : undefined;
}

/** A section's own sound for a role, or `undefined` for the song's. Backing tracks: built-ins only. */
export function setSectionSound<D extends R<Doc>>(
  doc: D,
  id: SectionId,
  role: Role,
  sound: R<PatchRef> | undefined,
): DocOf<D> {
  if (sound && doc.kind === "backingTrack") builtinOnly(sound);
  return updateEither(doc, id, {
    backingTrack: (s) => withField(s, "instruments", withSound(s.instruments, role, sound)),
    song: (s) => ({
      ...s,
      overrides: withField(
        s.overrides,
        "instruments",
        withSound(s.overrides.instruments, role, sound),
      ),
    }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// The song order (any doc's arrangement), edited as groups of repeats
// ─────────────────────────────────────────────────────────────────────────────

/** A run of the same section in the song order: "Verse ×2". */
export interface OrderGroup {
  sectionId: SectionId;
  count: number;
  /** Arrangement index of its first entry. */
  start: number;
}

/** The song order with repeats folded. */
export function orderGroups(arrangement: readonly SectionId[]): OrderGroup[] {
  const groups: OrderGroup[] = [];
  arrangement.forEach((sectionId, i) => {
    const last = groups.at(-1);
    if (last?.sectionId === sectionId) last.count++;
    else groups.push({ sectionId, count: 1, start: i });
  });
  return groups;
}

function unfold(groups: readonly OrderGroup[]): SectionId[] {
  return groups.flatMap((g) => Array.from({ length: g.count }, () => g.sectionId));
}

function nonEmpty(order: SectionId[]): NonEmpty<SectionId> {
  if (order.length === 0) throw new Error("the song order keeps at least one entry");
  return order as NonEmpty<SectionId>;
}

/** Swaps group `index` with its neighbour (`-1` earlier, `1` later). Neighbours of one section merge. */
export function moveGroup(
  arrangement: readonly SectionId[],
  index: number,
  direction: -1 | 1,
): NonEmpty<SectionId> {
  const groups = orderGroups(arrangement);
  const other = index + direction;
  if (!groups[index] || !groups[other]) throw new Error(`can't move group ${index} ${direction}`);
  [groups[index], groups[other]] = [groups[other], groups[index]];
  return nonEmpty(unfold(groups));
}

/** How many times group `index` plays in a row; 0 removes it. The order never ends up empty. */
export function setGroupCount(
  arrangement: readonly SectionId[],
  index: number,
  count: number,
): NonEmpty<SectionId> {
  const groups = orderGroups(arrangement);
  const group = groups[index];
  if (!group) throw new Error(`no group ${index}`);
  if (!Number.isInteger(count) || count < 0) throw new Error(`bad count ${count}`);
  group.count = count;
  return nonEmpty(unfold(groups));
}

/** Plays a section once more at the end of the song order. */
export function appendToOrder(
  arrangement: readonly SectionId[],
  sectionId: SectionId,
): NonEmpty<SectionId> {
  return nonEmpty([...arrangement, sectionId]);
}

/** A doc with a new song order (every entry must be one of its sections). */
export function setArrangement(doc: R<Doc>, arrangement: NonEmpty<SectionId>): Doc {
  const ids = new Set<string>(doc.sections.map((s) => s.id));
  const unknown = arrangement.find((id) => !ids.has(id));
  if (unknown) throw new Error(`no section with id "${unknown}"`);
  return { ...doc, arrangement: [...arrangement] } as Doc;
}
