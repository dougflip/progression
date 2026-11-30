/**
 * Studio edits: the song row, a backing track's sections (cards) and the song order.
 * Pure: each takes a doc and returns a new one; the input is never changed.
 */

import {
  BackingSection,
  MAX_SECTION_BARS,
  type BackingTrack,
  type BuiltinPatchRef,
  type Bpm,
  type Doc,
  type Role,
  type SectionId,
  type StyleRef,
  type Variant,
  type Voicing,
} from "../model/schema";
import type { DeepReadonly, NonEmpty } from "../model/types";
import { partStyle, type GroovePart } from "./generate";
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

/** The song's sound for a role (built-ins only from the studio). */
export function setSound(doc: R<Doc>, role: Role, sound: BuiltinPatchRef): Doc {
  return { ...doc, instruments: { ...doc.instruments, [role]: { ...sound } } } as Doc;
}

// ─────────────────────────────────────────────────────────────────────────────
// Backing-track sections
// ─────────────────────────────────────────────────────────────────────────────

type BSection = BackingSection;

function findBacking(bt: R<BackingTrack>, id: SectionId): R<BSection> {
  const s = bt.sections.find((x) => x.id === id);
  if (!s) throw new Error(`no section with id "${id}"`);
  return s;
}

/** `bt` with section `id` replaced by what `change` makes of a copy of it. */
function updateSection(
  bt: R<BackingTrack>,
  id: SectionId,
  change: (s: BSection) => BSection,
): BackingTrack {
  findBacking(bt, id);
  const copy = structuredClone(bt) as BackingTrack;
  copy.sections = copy.sections.map((s) => (s.id === id ? change(s) : s)) as NonEmpty<BSection>;
  return copy;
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
export function renameSection(bt: R<BackingTrack>, id: SectionId, text: string): BackingTrack {
  const name = cleanSectionName(text);
  return updateSection(bt, id, (s) => (name ? { ...s, name } : s));
}

/** What "+ Section" adds: four bars, I IV V I. */
export const NEW_SECTION_PROGRESSION = "I IV V I";

/** "Section N", the first N past the section count that no section uses. */
function newSectionName(bt: R<BackingTrack>): string {
  const names = new Set(bt.sections.map((s) => s.name));
  let n = bt.sections.length + 1;
  while (names.has(`Section ${n}`)) n++;
  return `Section ${n}`;
}

/** Adds a section (playing the song's settings) and puts it at the end of the song order. */
export function addSection(bt: R<BackingTrack>, id: SectionId): BackingTrack {
  if (bt.sections.some((s) => s.id === id)) throw new Error(`section id "${id}" is taken`);
  const copy = structuredClone(bt) as BackingTrack;
  copy.sections = [
    ...copy.sections,
    { id, name: newSectionName(bt), progression: NEW_SECTION_PROGRESSION, barsPerChord: 1 },
  ];
  copy.arrangement = [...copy.arrangement, id];
  return copy;
}

/**
 * Deletes a section and every entry of it in the song order. The last section can't
 * go. If the order would be empty, it plays the first section left.
 */
export function deleteSection(bt: R<BackingTrack>, id: SectionId): BackingTrack {
  findBacking(bt, id);
  if (bt.sections.length === 1) throw new Error("a backing track keeps at least one section");
  const copy = structuredClone(bt) as BackingTrack;
  copy.sections = copy.sections.filter((s) => s.id !== id) as NonEmpty<BSection>;
  const order = copy.arrangement.filter((x) => x !== id);
  copy.arrangement = (order.length ? order : [copy.sections[0].id]) as NonEmpty<SectionId>;
  return copy;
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
export function setSectionTempo(
  bt: R<BackingTrack>,
  id: SectionId,
  tempo: Bpm | undefined,
): BackingTrack {
  return updateSection(bt, id, (s) => {
    if (tempo !== undefined) return { ...s, tempo };
    const { tempo: _t, ...rest } = s;
    return rest;
  });
}

/** A section's own sound for a role, or `undefined` for the song's. */
export function setSectionSound(
  bt: R<BackingTrack>,
  id: SectionId,
  role: Role,
  sound: BuiltinPatchRef | undefined,
): BackingTrack {
  return updateSection(bt, id, (s) => {
    const instruments = { ...s.instruments };
    if (sound) instruments[role] = { ...sound };
    else delete instruments[role];
    const { instruments: _i, ...rest } = s;
    return Object.keys(instruments).length ? { ...rest, instruments } : rest;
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
