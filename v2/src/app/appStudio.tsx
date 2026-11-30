/**
 * The studio's wiring, kept out of `App.tsx`: the section props (cards, song order,
 * Duplicate; for a backing track the progressions and Open in composer) and the
 * song-row / section sheets (tempo, meter, swing, voicing, sound, groove, "+ change").
 * Edits go through `editDoc`; the app owns the library.
 */

import { useState } from "react";
import {
  addSection,
  appendToOrder,
  deleteSection,
  duplicateSection,
  moveGroup,
  renameSection,
  setArrangement,
  setGroupCount,
  setProgression,
  setSectionGroove,
  setSectionMeter,
  setSectionSound,
  setSectionSwing,
  setSectionTempo,
  setSectionVoicing,
  setSongMeter,
  setSound,
  setSwing,
  setTempo,
  setTrackGroove,
  setVoicing,
  trackGroove,
  type Groove,
} from "../core/edit";
import { generateSong, type GroovePart } from "../core/generate";
import { sectionTakes, type TakeCopy } from "../core/looper";
import { regeneratePart, seedGroove, setSectionBars } from "../core/sectionEdit";
import { findSection } from "../core/settings";
import { soundName } from "../core/sounds";
import { STYLES } from "../core/styles";
import { meterText, swingText } from "../core/time";
import {
  grooveOptions,
  sectionCardsView,
  sectionSettings,
  songOrderView,
  songRowView,
  soundOptions,
  type SectionCardView,
  type SongRowView,
} from "../core/view";
import { VOICING_LABELS } from "../core/voicing";
import type { BackingTrack, Doc, ItemId, KeyName, Role, SectionId, TakeId } from "../model/schema";
import { assertNever, randomId, type DeepReadonly } from "../model/types";
import { composerTitle } from "../storage/library";
import { copyDocForItem, copySectionAudio, deleteTakeAudio } from "./appLibrary";
import { storeErrorText } from "./library/messages";
import { unsetSettings, type SectionChange, type SectionSetting } from "./studio/SectionCard";
import type { SectionsProps } from "./studio/Studio";
import {
  GroovePicker,
  MeterSheet,
  BarsSheet,
  SectionChangeSheet,
  SectionSettingsSheet,
  SoundSheet,
  SwingSheet,
  TempoSheet,
  VoicingSheet,
  type ForSection,
} from "./studio/StudioSheets";

type R<T> = DeepReadonly<T>;

/** The studio's sheets. `section`: the sheet sets that section's own value, not the song's. */
export type StudioSheet =
  | { kind: "tempo"; section?: SectionId | undefined }
  | { kind: "voicing"; section?: SectionId | undefined }
  | { kind: "sound"; role: Extract<Role, "chords" | "bass">; section?: SectionId | undefined }
  | { kind: "groove"; part: GroovePart; section?: SectionId | undefined }
  /** A song's meter and swing. */
  | { kind: "meter"; section?: SectionId | undefined }
  | { kind: "swing"; section?: SectionId | undefined }
  /** A section's "+ change": what it can set that it doesn't yet. */
  | { kind: "change"; section: SectionId }
  /** The section editor's ⚙: every setting of the section. */
  | { kind: "sectionSettings"; section: SectionId }
  /** A song section's bars. */
  | { kind: "bars"; section: SectionId }
  /** "Start over from…": one part of a song section made again from a groove. */
  | { kind: "startOver"; part: GroovePart; section: SectionId };

export const STUDIO_SHEETS: readonly StudioSheet["kind"][] = [
  "tempo",
  "voicing",
  "sound",
  "groove",
  "meter",
  "swing",
  "change",
  "sectionSettings",
  "bars",
  "startOver",
];

/** A duplicated section, to add to item `itemId` once its takes' audio is copied. */
export interface SectionCopy {
  itemId: ItemId;
  sectionId: SectionId;
  newId: SectionId;
  takes: TakeCopy[];
}

export interface StudioWiring {
  row: SongRowView;
  cards: SectionCardView[];
  sections: SectionsProps;
}

/** The studio's section props for the open doc. */
export function useStudioSections(args: {
  doc: R<Doc>;
  itemId: ItemId;
  /** The key chord names are shown in (the lap's key while cycling). */
  keyName: KeyName;
  sounding: SectionsProps["sounding"];
  editDoc: (doc: R<Doc>) => void;
  openSheet: (sheet: StudioSheet) => void;
  /** Opens a section's loops (the stage on it, the ⚙ Loops tab). */
  onLoops: (id: SectionId) => void;
  /** Open in composer made `doc` (its audio copied for `id`): add it and open it. */
  onComposed: (doc: R<Doc>, id: ItemId, from: string) => void;
  /** Duplicate copied a section's audio: add the copy to its item. */
  onSectionCopy: (copy: SectionCopy) => void;
  /** A song section's card was tapped: open the section editor. */
  onOpenSection: (id: SectionId) => void;
}): StudioWiring {
  const { doc, editDoc, openSheet } = args;
  const [error, setError] = useState<string>();
  const row = songRowView(doc);
  const cards = sectionCardsView(doc, args.keyName);

  /** "Open in composer": the backing track as a new song item. */
  const openComposer = async (bt: R<BackingTrack>) => {
    const id = randomId() as ItemId;
    const song = { ...generateSong(bt, STYLES), title: composerTitle(bt.title) };
    const copied = await copyDocForItem(song, id);
    if (!copied.ok) return setError(`Couldn't open in composer. ${storeErrorText(copied.error)}`);
    setError(undefined);
    args.onComposed(copied.doc, id, bt.title);
  };

  /** Duplicate: the takes' audio first, then the copy joins the item (as it is by then). */
  const duplicate = async (sectionId: SectionId) => {
    const { itemId } = args;
    const newId = randomId() as SectionId;
    const { copies } = duplicateSection(doc, sectionId, newId, () => randomId() as TakeId);
    const copied = await copySectionAudio(copies, itemId);
    if (!copied.ok) return setError(`Couldn't duplicate. ${storeErrorText(copied.error)}`);
    setError(undefined);
    args.onSectionCopy({ itemId, sectionId, newId, takes: copies });
  };

  const onSetting = (section: SectionId, s: SectionSetting) => {
    switch (s.kind) {
      case "groove":
        return openSheet({ kind: "groove", part: s.part, section });
      case "tempo":
      case "meter":
      case "swing":
      case "voicing":
        return openSheet({ kind: s.kind, section });
      case "sound":
        return openSheet({ kind: "sound", role: s.role, section });
      case "change":
        return openSheet({ kind: "change", section });
      case "loops":
        return args.onLoops(section);
      default:
        return assertNever(s);
    }
  };

  const sections: SectionsProps = {
    cards,
    order: songOrderView(doc),
    keyName: args.keyName,
    sounding: args.sounding,
    onSetting,
    onRename: (id, name) => editDoc(renameSection(doc, id, name)),
    onDuplicate: (id) => void duplicate(id),
    onDelete: (id) => {
      const takes = sectionTakes(doc, id).map((t) => t.id);
      editDoc(deleteSection(doc, id));
      deleteTakeAudio(takes);
    },
    onAdd: () => editDoc(addSection(doc, randomId() as SectionId)),
    onMove: (group, dir) => editDoc(setArrangement(doc, moveGroup(doc.arrangement, group, dir))),
    onCount: (group, n) => editDoc(setArrangement(doc, setGroupCount(doc.arrangement, group, n))),
    onAppend: (id) => editDoc(setArrangement(doc, appendToOrder(doc.arrangement, id))),
    error,
    onOpen: doc.kind === "song" ? args.onOpenSection : undefined,
    backing:
      doc.kind === "backingTrack"
        ? {
            onProgression: (id, text) => {
              const r = setProgression(doc, id, text);
              if (!r.ok) return r.problem;
              editDoc(r.doc);
              return undefined;
            },
            onOpenComposer: () => void openComposer(doc),
          }
        : undefined,
  };

  return { row, cards, sections };
}

/** The open studio sheet, if any: the song's value, or a section's own. */
export function StudioSheets(props: {
  sheet: StudioSheet;
  doc: R<Doc>;
  wiring: StudioWiring;
  editDoc: (doc: R<Doc>) => void;
  openSheet: (sheet: StudioSheet) => void;
  onClose: () => void;
}) {
  const { sheet, doc, editDoc, openSheet, onClose } = props;
  const { row, cards } = props.wiring;
  const bt = doc.kind === "backingTrack" ? doc : undefined;
  const song = doc.kind === "song" ? doc : undefined;
  const cardOf = (id: SectionId | undefined) => cards.find((c) => c.id === id);
  const songCardOf = (id: SectionId | undefined) => {
    const c = cardOf(id);
    return c?.kind === "song" ? c : undefined;
  };

  /** A section sheet's "Song default" row. */
  const forSection = (
    id: SectionId | undefined,
    songValue: string,
    usesSong: (c: SectionCardView) => boolean,
    onSongDefault: (id: SectionId) => R<Doc>,
  ): ForSection | undefined => {
    const card = cardOf(id);
    if (!card || !id) return undefined;
    return {
      name: card.name,
      songValue,
      usesSong: usesSong(card),
      onSongDefault: () => editDoc(onSongDefault(id)),
    };
  };
  const sectionGroove = (id: SectionId, part: GroovePart): Groove | undefined => {
    if (!bt) return undefined;
    const st = sectionSettings(bt, id);
    if (st.kind !== "backingTrack") return undefined;
    return {
      style: (part === "drums" ? st.drumsStyle : st.bassStyle).value,
      variant: st[part].value,
    };
  };

  switch (sheet.kind) {
    case "tempo": {
      const card = cardOf(sheet.section);
      return (
        <TempoSheet
          value={card ? card.tempo.value : row.tempo}
          onChange={(bpm) =>
            editDoc(card ? setSectionTempo(doc, card.id, bpm) : setTempo(doc, bpm))
          }
          onClose={onClose}
          section={forSection(
            sheet.section,
            `♩ ${row.tempo}`,
            (c) => c.tempo.from === "song",
            (id) => setSectionTempo(doc, id, undefined),
          )}
        />
      );
    }
    case "voicing": {
      const card = songCardOf(sheet.section);
      return (
        <VoicingSheet
          value={card ? card.voicing.value : row.voicing}
          onPick={(v) =>
            editDoc(song && card ? setSectionVoicing(song, card.id, v) : setVoicing(doc, v))
          }
          onClose={onClose}
          section={
            song &&
            forSection(
              sheet.section,
              VOICING_LABELS[row.voicing].name,
              (c) => c.kind === "song" && c.voicing.from === "song",
              (id) => setSectionVoicing(song, id, undefined),
            )
          }
        />
      );
    }
    case "sound": {
      const { role } = sheet;
      const card = cardOf(sheet.section);
      return (
        <SoundSheet
          role={role}
          value={card ? card.sounds[role].value : row.sounds[role]}
          options={soundOptions(doc, role)}
          onPick={(sound) =>
            editDoc(card ? setSectionSound(doc, card.id, role, sound) : setSound(doc, role, sound))
          }
          onClose={onClose}
          section={forSection(
            sheet.section,
            soundName(row.sounds[role]),
            (c) => c.sounds[role].from === "song",
            (id) => setSectionSound(doc, id, role, undefined),
          )}
        />
      );
    }
    case "groove": {
      if (!bt) return null;
      const { part } = sheet;
      const card = cardOf(sheet.section);
      return (
        <GroovePicker
          part={part}
          options={grooveOptions(part, STYLES)}
          current={(card && sectionGroove(card.id, part)) ?? trackGroove(bt, part)}
          onPart={(p) => openSheet({ kind: "groove", part: p, section: sheet.section })}
          onPick={(g) =>
            editDoc(card ? setSectionGroove(bt, card.id, part, g) : setTrackGroove(bt, part, g))
          }
          onClose={onClose}
          section={forSection(
            sheet.section,
            row.kind === "backingTrack" ? row.grooves[part].text : "",
            (c) => c.kind === "backingTrack" && c.grooves[part].from === "song",
            (id) => setSectionGroove(bt, id, part, undefined),
          )}
        />
      );
    }
    case "meter": {
      if (!song) return null;
      const card = songCardOf(sheet.section);
      const change = (m: Parameters<typeof setSongMeter>[1] | undefined) =>
        card ? setSectionMeter(song, card.id, m) : m && setSongMeter(song, m);
      return (
        <MeterSheet
          value={card ? card.meter.value : song.defaults.meter}
          cutsFor={(m) => change(m)?.cuts ?? []}
          onPick={(m) => {
            const r = change(m);
            if (r) editDoc(r.song);
          }}
          onClose={onClose}
          section={forSection(
            sheet.section,
            meterText(song.defaults.meter),
            (c) => c.kind === "song" && c.meter.from === "song",
            // The sheet asks first when going back would cut; this is never called.
            (id) => setSectionMeter(song, id, undefined).song,
          )}
        />
      );
    }
    case "swing": {
      if (!song) return null;
      const card = songCardOf(sheet.section);
      return (
        <SwingSheet
          value={card ? card.swing.value : song.defaults.swing}
          onPick={(v) => editDoc(card ? setSectionSwing(song, card.id, v) : setSwing(song, v))}
          onClose={onClose}
          section={forSection(
            sheet.section,
            swingText(song.defaults.swing),
            (c) => c.kind === "song" && c.swing.from === "song",
            (id) => setSectionSwing(song, id, undefined),
          )}
        />
      );
    }
    case "change": {
      const card = cardOf(sheet.section);
      if (!card) return null;
      return (
        <SectionChangeSheet
          name={card.name}
          options={unsetSettings(card)}
          grooves={card.kind === "backingTrack"}
          onPick={(c) => openSheet(changeSheet(c, card.id))}
          onClose={onClose}
        />
      );
    }
    case "sectionSettings": {
      const card = songCardOf(sheet.section);
      if (!card) return null;
      return (
        <SectionSettingsSheet
          name={card.name}
          rows={[
            {
              setting: "bars",
              value: `${card.bars} ${card.bars === 1 ? "bar" : "bars"}`,
              own: false,
            },
            {
              setting: "tempo",
              value: `♩ ${card.tempo.value}`,
              own: card.tempo.from === "section",
            },
            {
              setting: "meter",
              value: meterText(card.meter.value),
              own: card.meter.from === "section",
            },
            {
              setting: "swing",
              value: swingText(card.swing.value),
              own: card.swing.from === "section",
            },
            {
              setting: "voicing",
              value: VOICING_LABELS[card.voicing.value].name,
              own: card.voicing.from === "section",
            },
            {
              setting: "chords",
              value: soundName(card.sounds.chords.value),
              own: card.sounds.chords.from === "section",
            },
            {
              setting: "bass",
              value: soundName(card.sounds.bass.value),
              own: card.sounds.bass.from === "section",
            },
          ]}
          onPick={(c) =>
            openSheet(c === "bars" ? { kind: "bars", section: card.id } : changeSheet(c, card.id))
          }
          onClose={onClose}
        />
      );
    }
    case "bars": {
      const card = songCardOf(sheet.section);
      if (!song || !card) return null;
      return (
        <BarsSheet
          name={card.name}
          bars={card.bars}
          tryBars={(bars) => setSectionBars(song, card.id, bars)}
          onApply={(r) => editDoc(r.song)}
          onClose={onClose}
        />
      );
    }
    case "startOver": {
      const card = songCardOf(sheet.section);
      if (!song || !card) return null;
      const { part } = sheet;
      const seed = findSection(song, card.id).seed;
      const other = part === "drums" ? "bass" : "drums";
      return (
        <GroovePicker
          part={part}
          options={grooveOptions(part, STYLES)}
          current={seed && seedGroove(seed, part)}
          title={`Start over · ${card.name}`}
          foot={`Picking one replaces the ${part} in “${card.name}”. The chords and the ${other} stay. ↶ Undo brings it back.`}
          onPart={(p) => openSheet({ kind: "startOver", part: p, section: card.id })}
          onPick={(g) => editDoc(regeneratePart(song, card.id, part, g, STYLES))}
          onClose={onClose}
        />
      );
    }
  }
}

/** The sheet "+ change" opens for a setting. */
function changeSheet(change: SectionChange, section: SectionId): StudioSheet {
  switch (change) {
    case "tempo":
    case "meter":
    case "swing":
    case "voicing":
      return { kind: change, section };
    case "chords":
    case "bass":
      return { kind: "sound", role: change, section };
    default:
      return assertNever(change);
  }
}
