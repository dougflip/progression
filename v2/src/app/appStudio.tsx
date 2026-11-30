/**
 * The studio's wiring, kept out of `App.tsx`: a backing track's section props (cards,
 * song order, Open in composer) and the song-row / section sheets (tempo, voicing,
 * sound, groove, "+ change"). Edits go through `editDoc`; the app owns the library.
 */

import { useState } from "react";
import {
  addSection,
  appendToOrder,
  deleteSection,
  moveGroup,
  renameSection,
  setArrangement,
  setGroupCount,
  setProgression,
  setSectionGroove,
  setSectionSound,
  setSectionTempo,
  setSound,
  setTempo,
  setTrackGroove,
  setVoicing,
  trackGroove,
  type Groove,
} from "../core/edit";
import { generateSong, type GroovePart } from "../core/generate";
import { soundName } from "../core/sounds";
import { STYLES } from "../core/styles";
import {
  grooveOptions,
  sectionCardsView,
  sectionSettings,
  songOrderView,
  songRowView,
  type SectionCardView,
  type SongRowView,
} from "../core/view";
import type { BackingTrack, Doc, ItemId, KeyName, Role, SectionId } from "../model/schema";
import { randomId, type DeepReadonly } from "../model/types";
import { composerTitle } from "../storage/library";
import { copyDocForItem, deleteTakeAudio } from "./appLibrary";
import { storeErrorText } from "./library/messages";
import type { SectionSetting } from "./studio/SectionCard";
import type { SectionsProps } from "./studio/Studio";
import {
  GroovePicker,
  SectionChangeSheet,
  SoundSheet,
  TempoSheet,
  VoicingSheet,
  type ForSection,
  type SectionChange,
} from "./studio/StudioSheets";

type R<T> = DeepReadonly<T>;

/** The studio's sheets. `section`: the sheet sets that section's own value, not the song's. */
export type StudioSheet =
  | { kind: "tempo"; section?: SectionId | undefined }
  | { kind: "voicing" }
  | { kind: "sound"; role: Extract<Role, "chords" | "bass">; section?: SectionId | undefined }
  | { kind: "groove"; part: GroovePart; section?: SectionId | undefined }
  /** A section's "+ change": what it can set that it doesn't yet. */
  | { kind: "change"; section: SectionId };

export interface StudioWiring {
  row: SongRowView;
  cards: SectionCardView[];
  /** A backing track's sections; undefined for a song. */
  sections: SectionsProps | undefined;
}

/** The studio's section props for the open doc. */
export function useStudioSections(args: {
  doc: R<Doc>;
  /** The key chord names are shown in (the lap's key while cycling). */
  keyName: KeyName;
  sounding: SectionsProps["sounding"];
  editDoc: (doc: R<Doc>) => void;
  openSheet: (sheet: StudioSheet) => void;
  /** Opens a section's loops (the stage on it, the ⚙ Loops tab). */
  onLoops: (id: SectionId) => void;
  /** Open in composer made `doc` (its audio copied for `id`): add it and open it. */
  onComposed: (doc: R<Doc>, id: ItemId, from: string) => void;
}): StudioWiring {
  const { doc, editDoc, openSheet } = args;
  const [composerError, setComposerError] = useState<string>();
  const bt = doc.kind === "backingTrack" ? doc : undefined;
  const row = songRowView(doc);
  const cards = bt ? sectionCardsView(bt, args.keyName) : [];

  /** "Open in composer": the backing track as a new song item. */
  const openComposer = async (bt: R<BackingTrack>) => {
    const id = randomId() as ItemId;
    const song = { ...generateSong(bt, STYLES), title: composerTitle(bt.title) };
    const copied = await copyDocForItem(song, id);
    if (!copied.ok)
      return setComposerError(`Couldn't open in composer. ${storeErrorText(copied.error)}`);
    setComposerError(undefined);
    args.onComposed(copied.doc, id, bt.title);
  };

  const onSetting = (section: SectionId, s: SectionSetting) => {
    switch (s.kind) {
      case "groove":
        return openSheet({ kind: "groove", part: s.part, section });
      case "tempo":
        return openSheet({ kind: "tempo", section });
      case "sound":
        return openSheet({ kind: "sound", role: s.role, section });
      case "change":
        return openSheet({ kind: "change", section });
      case "loops":
        return args.onLoops(section);
    }
  };

  const sections: SectionsProps | undefined = bt && {
    cards,
    order: songOrderView(bt),
    keyName: args.keyName,
    sounding: args.sounding,
    onProgression: (id, text) => {
      const r = setProgression(bt, id, text);
      if (!r.ok) return r.problem;
      editDoc(r.doc);
      return undefined;
    },
    onSetting,
    onRename: (id, name) => editDoc(renameSection(bt, id, name)),
    onDelete: (id) => {
      const takes = bt.sections.find((s) => s.id === id)?.loops?.map((t) => t.id) ?? [];
      editDoc(deleteSection(bt, id));
      deleteTakeAudio(takes);
    },
    onAdd: () => editDoc(addSection(bt, randomId() as SectionId)),
    onMove: (group, dir) => editDoc(setArrangement(bt, moveGroup(bt.arrangement, group, dir))),
    onCount: (group, n) => editDoc(setArrangement(bt, setGroupCount(bt.arrangement, group, n))),
    onAppend: (id) => editDoc(setArrangement(bt, appendToOrder(bt.arrangement, id))),
    onOpenComposer: () => void openComposer(bt),
    composerError,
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
  const cardOf = (id: SectionId | undefined) => cards.find((c) => c.id === id);

  /** A section sheet's "Song default" row. */
  const forSection = (
    id: SectionId | undefined,
    songValue: string,
    usesSong: (c: SectionCardView) => boolean,
    onSongDefault: (bt: R<BackingTrack>, id: SectionId) => Doc,
  ): ForSection | undefined => {
    const card = cardOf(id);
    if (!card || !bt || !id) return undefined;
    return {
      name: card.name,
      songValue,
      usesSong: usesSong(card),
      onSongDefault: () => editDoc(onSongDefault(bt, id)),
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
            editDoc(bt && card ? setSectionTempo(bt, card.id, bpm) : setTempo(doc, bpm))
          }
          onClose={onClose}
          section={forSection(
            sheet.section,
            `♩ ${row.tempo}`,
            (c) => c.tempo.from === "song",
            (b, id) => setSectionTempo(b, id, undefined),
          )}
        />
      );
    }
    case "voicing":
      return (
        <VoicingSheet
          value={row.voicing}
          onPick={(v) => editDoc(setVoicing(doc, v))}
          onClose={onClose}
        />
      );
    case "sound": {
      const { role } = sheet;
      const card = cardOf(sheet.section);
      return (
        <SoundSheet
          role={role}
          value={card ? card.sounds[role].value : row.sounds[role]}
          onPick={(sound) =>
            editDoc(
              bt && card ? setSectionSound(bt, card.id, role, sound) : setSound(doc, role, sound),
            )
          }
          onClose={onClose}
          section={forSection(
            sheet.section,
            soundName(row.sounds[role]),
            (c) => c.sounds[role].from === "song",
            (b, id) => setSectionSound(b, id, role, undefined),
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
            (c) => c.grooves[part].from === "song",
            (b, id) => setSectionGroove(b, id, part, undefined),
          )}
        />
      );
    }
    case "change": {
      const card = cardOf(sheet.section);
      if (!card) return null;
      const options: SectionChange[] = [];
      if (card.tempo.from === "song") options.push("tempo");
      if (card.sounds.chords.from === "song") options.push("chords");
      if (card.sounds.bass.from === "song") options.push("bass");
      return (
        <SectionChangeSheet
          name={card.name}
          options={options}
          onPick={(c) =>
            openSheet(
              c === "tempo"
                ? { kind: "tempo", section: card.id }
                : { kind: "sound", role: c, section: card.id },
            )
          }
          onClose={onClose}
        />
      );
    }
  }
}
