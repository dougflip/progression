/**
 * The generator: BackingTrack (recipe) → Song. Pure.
 *
 * A generated section is 4/4. Each chord lasts its `:bars` or the section's
 * bars-per-chord; every bar repeats the style's one-bar drum pattern and the bass
 * phrase for the chord sounding at that bar (`major` or `minor` by its quality).
 * Instruments (built-ins only) become the song's instruments and section
 * overrides; a role the recipe leaves out plays its default.
 *
 * Drums and bass each have a style: `drumsStyle` / `bassStyle`, else `style`, the
 * section's before the track's (`partStyle`).
 */

import {
  PPQ,
  type BackingTrack,
  type ChordEvent,
  type DrumHits,
  type InstrumentMap,
  type NoteEvent,
  type Section,
  type SectionId,
  type LoopTake,
  type SectionSeed,
  type Song,
  type StyleRef,
} from "../model/schema";
import { freezeInDev, type DeepReadonly } from "../model/types";
import { parseProgression } from "./numerals";
import { DEFAULT_INSTRUMENTS, findSection } from "./settings";
import type { Styles } from "./styles";
import { MINORISH } from "./theory";

type R<T> = DeepReadonly<T>;

const FOUR_FOUR = { beatsPerBar: 4, beatUnit: 4 } as const;
const BAR = 4 * PPQ;

/** The style fields a part's style is resolved from (a track, a section or a seed). */
interface PartStyles {
  style?: R<StyleRef> | undefined;
  drumsStyle?: R<StyleRef> | undefined;
  bassStyle?: R<StyleRef> | undefined;
}

export type { GroovePart } from "../model/schema";
import type { GroovePart } from "../model/schema";

/** One part's own style field on `on`, if it sets one: `drumsStyle` / `bassStyle`, else `style`. */
export function ownPartStyle(on: R<PartStyles>, part: GroovePart): R<StyleRef> | undefined {
  switch (part) {
    case "drums":
      return on.drumsStyle ?? on.style;
    case "bass":
      return on.bassStyle ?? on.style;
  }
}

/** The style a part plays: the section's (if it sets one), else the track's. */
export function partStyle(
  track: R<PartStyles & { style: StyleRef }>,
  section: R<PartStyles> | undefined,
  part: GroovePart,
): R<StyleRef> {
  return (section && ownPartStyle(section, part)) ?? ownPartStyle(track, part)!;
}

/**
 * A backing section's seed. `style` is the one it used before parts could differ;
 * a part's style is added only when it differs, so older docs make the same seeds.
 */
export function backingSeed(
  bt: R<BackingTrack>,
  s: R<BackingTrack["sections"][number]>,
): SectionSeed {
  const style = s.style ?? bt.style;
  const seed: SectionSeed = {
    progression: s.progression,
    barsPerChord: s.barsPerChord,
    style: { ...style },
    drums: s.drums ?? bt.drums,
    bass: s.bass ?? bt.bass,
  };
  const drums = partStyle(bt, s, "drums");
  const bass = partStyle(bt, s, "bass");
  if (drums.id !== style.id) seed.drumsStyle = { ...drums };
  if (bass.id !== style.id) seed.bassStyle = { ...bass };
  return seed;
}

/** Chords, drums and bass for one section, from its seed. */
export function buildSection(
  id: SectionId,
  name: string,
  seed: R<SectionSeed>,
  styles: Styles,
): Section {
  const parsed = parseProgression(seed.progression);
  if (!parsed.ok) throw new Error(`invalid progression: ${parsed.errors.join("; ")}`);
  const drumsStyle = styles[(seed.drumsStyle ?? seed.style).id];
  const bassStyle = styles[(seed.bassStyle ?? seed.style).id];

  const chords: ChordEvent[] = [];
  const bass: NoteEvent[] = [];
  let bar = 0;
  for (const c of parsed.chords) {
    const bars = c.bars ?? seed.barsPerChord;
    const chord: ChordEvent = {
      start: bar * BAR,
      duration: bars * BAR,
      root: c.root,
      quality: c.quality,
    };
    if (c.bass) chord.bass = c.bass;
    chords.push(chord);
    const phrase = bassStyle.bass[seed.bass][MINORISH[c.quality] ? "minor" : "major"];
    for (let b = bar; b < bar + bars; b++) {
      for (const n of phrase) bass.push({ ...n, start: b * BAR + n.start });
    }
    bar += bars;
  }

  const drums: DrumHits = {};
  for (const [drum, hits] of Object.entries(drumsStyle.drums[seed.drums])) {
    drums[drum as keyof DrumHits] = Array.from({ length: bar }, (_, b) =>
      hits.map((t) => b * BAR + t),
    ).flat();
  }

  return {
    id,
    name,
    bars: bar,
    overrides: {},
    chords,
    drums,
    parts: { bass },
    loops: [],
    seed: wholeSeed(seed),
  };
}

/** `seed` as one that made every part (as a section built from it has). */
function wholeSeed(seed: R<SectionSeed>): SectionSeed {
  const { parts: _parts, ...whole } = structuredClone(seed) as SectionSeed;
  return whole;
}

const cache = new WeakMap<object, WeakMap<object, Song>>();

/**
 * Recipe → song. Called at every bar while a backing track plays, so results are
 * cached by input identity. Inputs are immutable and so is the result (frozen in
 * dev builds); "Open in composer" saves it as is, edits make new objects.
 */
export function generateSong(bt: R<BackingTrack>, styles: Styles): Song {
  let byStyles = cache.get(bt);
  const hit = byStyles?.get(styles);
  if (hit) return hit;

  const song: Song = {
    version: 2,
    kind: "song",
    title: bt.title,
    key: bt.key,
    ppq: PPQ,
    defaults: { tempo: bt.tempo, meter: { ...FOUR_FOUR }, swing: 0, voicing: bt.voicing },
    instruments: structuredClone({ ...DEFAULT_INSTRUMENTS, ...bt.instruments }) as InstrumentMap,
    patches: {},
    sections: bt.sections.map((s) => {
      const section = buildSection(s.id, s.name, backingSeed(bt, s), styles);
      if (s.tempo !== undefined) section.overrides.tempo = s.tempo;
      if (s.instruments) section.overrides.instruments = structuredClone(s.instruments);
      if (s.loops) section.loops = structuredClone(s.loops) as LoopTake[]; // recorded takes ride along
      return section;
    }) as Song["sections"],
    arrangement: [...bt.arrangement],
  };

  freezeInDev(song);
  if (!byStyles) cache.set(bt, (byStyles = new WeakMap()));
  byStyles.set(styles, song);
  return song;
}

/**
 * Composer "Regenerate": rebuilds one section's chords, drums and bass from a seed.
 * Keeps id, name, overrides and loops. The result is 4/4, so a meter override is
 * set or removed to make that true. Loop takes longer than the new section are
 * shortened to fit (their audio is kept).
 */
export function regenerateSection(
  song: R<Song>,
  sectionId: SectionId,
  seed: R<SectionSeed>,
  styles: Styles,
): Song {
  const old = findSection(song, sectionId);
  const next = buildSection(old.id, old.name, seed, styles);
  const overrides = structuredClone(old.overrides) as Section["overrides"];
  const d = song.defaults.meter;
  if (d.beatsPerBar === 4 && d.beatUnit === 4) delete overrides.meter;
  else overrides.meter = { ...FOUR_FOUR };
  next.overrides = overrides;
  next.loops = old.loops.map((t) => ({ ...t, bars: Math.min(t.bars, next.bars) }));

  const copy = structuredClone(song) as Song;
  copy.sections = copy.sections.map((s) => (s.id === sectionId ? next : s)) as Song["sections"];
  return copy;
}
