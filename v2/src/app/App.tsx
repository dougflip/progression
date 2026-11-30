/**
 * The app at /progression/v2/: the stage (home), the studio (✎) and their sheets. It owns the
 * library (autosaved), the mix levels and app preferences, and tells the engine
 * what's open. It reads a shared link (`?s=`) once at startup. Screens get view
 * data and callbacks; no music logic lives here.
 */

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { blankSong } from "../core/blank";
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
import { docTakeIds } from "../core/looper";
import { DEFAULT_PRACTICE } from "../core/settings";
import { soundName } from "../core/sounds";
import { STYLES } from "../core/styles";
import { clampPosition } from "../core/transport";
import {
  grooveOptions,
  nowView,
  playerView,
  sectionCardsView,
  sectionSettings,
  songOrderView,
  songRowView,
  type ChipView,
} from "../core/view";
import type {
  AppPrefs,
  BackingTrack,
  Doc,
  ItemId,
  KeyName,
  LibraryStore,
  Mix,
  Practice,
  Role,
  SectionId,
  ShareEnvelope,
} from "../model/schema";
import { randomId, type DeepReadonly, type NonEmpty } from "../model/types";
import {
  addItem,
  cleanTitle,
  composerTitle,
  copyTitle,
  currentItem,
  deleteItem,
  editCurrent,
  firstRunLibrary,
  keepScratch,
  loadStarter,
  openItem,
  savedItems,
  scratchItem,
  type ItemEdit,
  type Starter,
} from "../storage/library";
import {
  loadLibrary,
  loadMix,
  loadPrefs,
  saveLibrary,
  saveMix,
  savePrefs,
  type SaveError,
} from "../storage/local";
import { readImport, readLink, SHARE_PARAM, type Incoming } from "../storage/share";
import { engine, setOpenItem, toSource } from "./appEngine";
import { copyDocForItem, deleteItemAudio, deleteTakeAudio, sweepLoopAudio } from "./appLibrary";
import { LibrarySheet } from "./library/LibrarySheet";
import { noticeView, saveErrorText, storeErrorText, type AppNotice } from "./library/messages";
import { BROWSER_SHARE, ShareSheet } from "./library/ShareSheet";
import { cuedChips, shownPosition } from "./player/derive";
import { KeySheet } from "./stage/Pickers";
import { SettingsDrawer, type DrawerTab } from "./stage/SettingsDrawer";
import { Stage } from "./stage/Stage";
import { STARTERS } from "./starters";
import { Studio } from "./studio/Studio";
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
import { usePlayback } from "./usePlayback";
import { useWakeLock } from "./useWakeLock";

/** Reads the device's saved state once, at startup. */
function startup(): {
  library: LibraryStore;
  mix: Mix;
  prefs: AppPrefs;
  notice: AppNotice | undefined;
} {
  const now = Date.now();
  const loaded = loadLibrary(localStorage, now);
  let library: LibraryStore;
  let notice: AppNotice | undefined;
  switch (loaded.kind) {
    case "loaded":
      library = loaded.store;
      break;
    case "invalid":
      console.warn(
        `library: the saved library doesn't read (kept as ${loaded.backupKey}); starting fresh`,
        loaded.errors,
      );
      library = firstRunLibrary(STARTERS[0]!, randomId() as ItemId, now);
      notice = { kind: "libraryReset", backupKey: loaded.backupKey };
      break;
    case "none":
      library = firstRunLibrary(STARTERS[0]!, randomId() as ItemId, now);
      break;
  }
  return { library, mix: loadMix(localStorage), prefs: loadPrefs(localStorage), notice };
}

/** A shared link's param, taken out of the address at once so a refresh doesn't add it again. */
function takeLinkParam(): string | undefined {
  const url = new URL(location.href);
  const param = url.searchParams.get(SHARE_PARAM);
  if (param === null) return undefined;
  url.searchParams.delete(SHARE_PARAM);
  history.replaceState(history.state, "", url);
  return param;
}

const INITIAL = startup();
const LINK_PARAM = takeLinkParam();
let incomingLink: Promise<Incoming> | undefined =
  LINK_PARAM === undefined ? undefined : readLink(LINK_PARAM);
engine.setLevels(INITIAL.mix.levels);
setOpenItem(currentItem(INITIAL.library).doc, currentItem(INITIAL.library).practice);
sweepLoopAudio(INITIAL.library);

/** The app's address (…/progression/v2/), where links open. */
const APP_URL = new URL(`${import.meta.env.BASE_URL}v2/`, location.origin).href;

type Sheet =
  | { kind: "none" }
  | { kind: "settings" }
  | { kind: "key" }
  /** `now`: when it opened, for "edited 5 min ago". */
  | { kind: "library"; now: number }
  | { kind: "share" }
  /** `section`: the sheet sets that section's own value, not the song's. */
  | { kind: "tempo"; section?: SectionId | undefined }
  | { kind: "voicing" }
  | { kind: "sound"; role: Extract<Role, "chords" | "bass">; section?: SectionId | undefined }
  | { kind: "groove"; part: GroovePart; section?: SectionId | undefined }
  /** A section's "+ change": what it can set that it doesn't yet. */
  | { kind: "change"; section: SectionId };

/** Home (playing) or the studio (creating). Playback carries on across both. */
type Screen = "stage" | "studio";

const customKeysOf = (practice: DeepReadonly<Practice>): readonly KeyName[] =>
  practice.cycle.kind === "custom" ? practice.cycle.keys : [];

export function App() {
  const [library, setLibrary] = useState(INITIAL.library);
  const [mix, setMix] = useState(INITIAL.mix);
  const [prefs, setPrefs] = useState(INITIAL.prefs);
  const [sheet, setSheet] = useState<Sheet>({ kind: "none" });
  const [tab, setTab] = useState<DrawerTab>("practice");
  const [notice, setNotice] = useState<AppNotice | undefined>(INITIAL.notice);
  const [libraryError, setLibraryError] = useState<string>();
  const [screen, setScreen] = useState<Screen>("stage");
  const [saveError, setSaveError] = useState<SaveError>();
  const [composerError, setComposerError] = useState<string>();
  // The saved practice drops custom keys when another cycle is picked; keep them here.
  const [customKeys, setCustomKeys] = useState<readonly KeyName[]>(() =>
    customKeysOf(currentItem(INITIAL.library).practice),
  );
  const playback = usePlayback(engine);
  const { transport } = playback;

  const item = currentItem(library);
  const open = toSource(item.doc, item.practice);
  // The engine plays the open item from its next bar (mutes: at once).
  useLayoutEffect(() => void setOpenItem(item.doc, item.practice), [item.doc, item.practice]);

  // Autosave. A failure shows a banner until a save works again. Storage is the
  // external system here, and its answer is only known after writing.
  useEffect(() => {
    const r = saveLibrary(localStorage, library);
    setSaveError(r.ok ? undefined : r.error); // oxlint-disable-line react/set-state-in-effect -- the save's result
  }, [library]);
  useEffect(() => void saveMix(localStorage, mix), [mix]);
  useEffect(() => void savePrefs(localStorage, prefs), [prefs]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  const playing = transport.status === "playing";
  useWakeLock(playing && prefs.keepAwake);

  const edit = useCallback((e: ItemEdit) => setLibrary((l) => editCurrent(l, e, Date.now())), []);
  const onPractice = useCallback((practice: Practice) => edit({ practice }), [edit]);
  const editDoc = (doc: DeepReadonly<Doc>) => edit({ doc });
  const close = useCallback(() => setSheet({ kind: "none" }), []);

  // What the stage shows: while playing, the doc the audible bar came from.
  const shown = playing && playback.source ? playback.source : open;
  const scope = transport.scope;
  const at = clampPosition(shown.song, shownPosition(transport, playback.bar?.position), scope);
  const view = playerView(shown.doc ?? shown.song, shown.practice, at, scope, STYLES);
  const loading = playback.sounds.kind === "loading";
  const saveText = saveError && saveErrorText(saveError);

  const onChip = (chip: ChipView) => {
    const j = transport.status === "playing" ? transport.jump : undefined;
    const again =
      j?.kind === "chord" && j.chordIndex === chip.chordIndex && j.arrIdx === view.arrIdx;
    engine.queueJump(
      again
        ? undefined
        : {
            kind: "chord",
            arrIdx: view.arrIdx ?? at.arrIdx,
            bar: chip.bars[0]!,
            chordIndex: chip.chordIndex,
          },
    );
  };
  const onSection = (arrIdx: number) => {
    const j = transport.status === "playing" ? transport.jump : undefined;
    engine.queueJump(
      j?.kind === "section" && j.arrIdx === arrIdx ? undefined : { kind: "section", arrIdx },
    );
  };
  const onKeyLap = (lap: number) => {
    const queued = transport.status === "playing" ? transport.keyJump : undefined;
    engine.queueKeyJump(queued === lap ? undefined : lap);
  };
  // A failed ▶ is reported through the engine's `error` event (the stage's banner).
  const onPlay = () => (playing || loading ? engine.pause() : void engine.play().catch(() => {}));

  const go = (next: Screen) => {
    setSheet({ kind: "none" });
    setLibraryError(undefined);
    setScreen(next);
    window.scrollTo(0, 0);
  };

  /**
   * Opens something else: playback stops (the new item starts from its top) and the
   * custom-key memory follows the new item's practice.
   */
  const switchTo = (next: LibraryStore) => {
    engine.stop();
    setLibrary(next);
    setCustomKeys(customKeysOf(currentItem(next).practice));
  };

  /** A new saved item from a link or an import, opened on the stage. */
  const addIncoming = (env: ShareEnvelope, origin: "shared" | "imported", hadTakes: boolean) => {
    const id = randomId() as ItemId;
    const practice = env.practice ?? DEFAULT_PRACTICE;
    setLibrary((l) => openItem(addItem(l, { doc: env.doc, practice, origin }, id, Date.now()), id));
    engine.stop();
    setCustomKeys(customKeysOf(practice));
    setNotice({ kind: "added", title: env.doc.title, origin, hadTakes });
  };

  // A shared link, once (StrictMode runs effects twice).
  useEffect(() => {
    const pending = incomingLink;
    if (!pending) return;
    incomingLink = undefined;
    void pending.then((r) =>
      r.ok
        ? addIncoming(r.envelope, "shared", r.hadTakes)
        : setNotice({ kind: "linkProblem", problem: r.problem }),
    );
  }, []); // once, at startup

  const library$ = {
    open: (id: ItemId) => {
      if (id !== library.currentItemId) switchTo(openItem(library, id));
      close();
    },
    starter: (starter: Starter) => {
      switchTo(loadStarter(library, starter, Date.now()));
      close();
    },
    keep: async (text: string) => {
      const title = cleanTitle(text);
      if (!title) return;
      const scratch = scratchItem(library);
      const id = randomId() as ItemId;
      const copied = await copyDocForItem({ ...scratch.doc, title }, id);
      if (!copied.ok)
        return setLibraryError(`Couldn't keep Scratch. ${storeErrorText(copied.error)}`);
      if (copied.doc.kind !== "backingTrack") throw new Error("Scratch holds a backing track");
      const kept = copied.doc;
      setLibraryError(undefined);
      // The kept item opens. If Scratch was playing, the same music carries on.
      if (library.currentItemId !== scratch.id) engine.stop();
      setLibrary((l) => keepScratch(l, kept, id, STARTERS[0]!, Date.now()));
      setCustomKeys(customKeysOf(scratch.practice));
      deleteItemAudio(scratch.id);
      close();
    },
    duplicate: async (sourceId: ItemId) => {
      const source = library.items.find((it) => it.id === sourceId);
      if (!source) return;
      const id = randomId() as ItemId;
      const copied = await copyDocForItem(
        { ...source.doc, title: copyTitle(source.doc.title) },
        id,
      );
      if (!copied.ok) return setLibraryError(`Couldn't duplicate. ${storeErrorText(copied.error)}`);
      setLibraryError(undefined);
      setLibrary((l) =>
        addItem(
          l,
          { doc: copied.doc, practice: source.practice, origin: "created" },
          id,
          Date.now(),
        ),
      );
    },
    delete: (id: ItemId) => {
      setLibraryError(undefined);
      if (id === library.currentItemId) switchTo(deleteItem(library, id));
      else setLibrary((l) => deleteItem(l, id));
      deleteItemAudio(id);
    },
    newSong: () => {
      const id = randomId() as ItemId;
      const doc = blankSong();
      switchTo(
        openItem(
          addItem(library, { doc, practice: DEFAULT_PRACTICE, origin: "created" }, id, Date.now()),
          id,
        ),
      );
      go("studio"); // name it and set its song row
    },
    import: (text: string) => {
      const r = readImport(text);
      if (!r.ok) return r.problem;
      addIncoming(r.envelope, "imported", r.hadTakes);
      close();
      return undefined;
    },
  };

  // ── The studio's sections (backing tracks) ──────────────────────────────────
  const bt = item.doc.kind === "backingTrack" ? item.doc : undefined;
  const row = songRowView(item.doc);
  const cards = bt ? sectionCardsView(bt, view.key) : [];
  const cardOf = (id: SectionId | undefined) => cards.find((c) => c.id === id);

  /** "Open in composer": the backing track as a new song item, opened in the studio. */
  const openComposer = async () => {
    if (!bt) return;
    const id = randomId() as ItemId;
    const song = { ...generateSong(bt, STYLES), title: composerTitle(bt.title) };
    const copied = await copyDocForItem(song, id);
    if (!copied.ok)
      return setComposerError(`Couldn't open in composer. ${storeErrorText(copied.error)}`);
    setComposerError(undefined);
    const practice = item.practice;
    engine.stop();
    setLibrary((l) =>
      openItem(addItem(l, { doc: copied.doc, practice, origin: "created" }, id, Date.now()), id),
    );
    setCustomKeys(customKeysOf(practice));
    setNotice({ kind: "composer", title: song.title, from: bt.title });
    window.scrollTo(0, 0);
  };

  const onSectionSetting = (section: SectionId, s: SectionSetting) => {
    switch (s.kind) {
      case "groove":
        return setSheet({ kind: "groove", part: s.part, section });
      case "tempo":
        return setSheet({ kind: "tempo", section });
      case "sound":
        return setSheet({ kind: "sound", role: s.role, section });
      case "change":
        return setSheet({ kind: "change", section });
    }
  };

  const sections: SectionsProps | undefined = bt && {
    cards,
    order: songOrderView(bt),
    keyName: view.key,
    sounding:
      playing && playback.chordIndex !== undefined
        ? { sectionId: view.section.id, chordIndex: playback.chordIndex }
        : undefined,
    onProgression: (id, text) => {
      const r = setProgression(bt, id, text);
      if (!r.ok) return r.problem;
      editDoc(r.doc);
      return undefined;
    },
    onSetting: onSectionSetting,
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
    onOpenComposer: () => void openComposer(),
    composerError,
  };

  /** A section sheet's "Song default" row. */
  const forSection = (
    id: SectionId | undefined,
    songValue: string,
    usesSong: (c: NonNullable<ReturnType<typeof cardOf>>) => boolean,
    onSongDefault: (bt: DeepReadonly<BackingTrack>, id: SectionId) => Doc,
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

  return (
    <>
      {screen === "stage" ? (
        <Stage
          view={view}
          transport={transport}
          cycle={item.practice.cycle}
          beat={playback.beat}
          activeChord={playback.chordIndex}
          loading={loading}
          error={playback.error}
          cued={cuedChips(transport, view)}
          onTitle={() => {
            setLibraryError(undefined);
            setSheet({ kind: "library", now: Date.now() });
          }}
          onKey={() => setSheet({ kind: "key" })}
          onChip={onChip}
          onSection={onSection}
          onKeyLap={onKeyLap}
          onSettings={() => setSheet({ kind: "settings" })}
          onPlay={onPlay}
          onStop={() => engine.stop()}
          onShare={() => setSheet({ kind: "share" })}
          onEdit={() => go("studio")}
          saveError={saveText}
          notice={notice && noticeView(notice)}
          onDismissNotice={() => setNotice(undefined)}
        />
      ) : (
        <Studio
          title={item.doc.title}
          itemKind={item.kind}
          row={row}
          now={nowView(
            shown.doc ?? shown.song,
            shown.practice,
            at,
            scope,
            transport.status === "playing" ? transport.jump : undefined,
            playing ? playback.chordIndex : undefined,
            STYLES,
          )}
          transport={transport}
          loading={loading}
          saveError={saveText}
          keepError={libraryError}
          onPlay={onPlay}
          onStop={() => engine.stop()}
          onDone={() => go("stage")}
          onRename={(text) => {
            const title = cleanTitle(text);
            if (title) editDoc({ ...item.doc, title });
          }}
          onKeep={(t) => void library$.keep(t)}
          onKey={() => setSheet({ kind: "key" })}
          onTempo={() => setSheet({ kind: "tempo" })}
          onGroove={(part) => setSheet({ kind: "groove", part })}
          onVoicing={() => setSheet({ kind: "voicing" })}
          onSound={(role) => setSheet({ kind: "sound", role })}
          sections={sections}
          notice={notice && noticeView(notice)}
          onDismissNotice={() => setNotice(undefined)}
        />
      )}

      {sheet.kind === "settings" && (
        <SettingsDrawer
          tab={tab}
          onTab={setTab}
          onClose={close}
          practice={item.practice}
          onPractice={onPractice}
          songKey={item.doc.key}
          customKeys={customKeys}
          onCustomKeys={(keys: NonEmpty<KeyName>) => setCustomKeys(keys)}
          settings={view.settings}
          takeCount={docTakeIds(item.doc).length}
          levels={mix.levels}
          onLevels={(levels) => {
            engine.setLevels(levels);
            setMix({ levels });
          }}
          prefs={prefs}
          onPrefs={setPrefs}
        />
      )}
      {sheet.kind === "key" && (
        <KeySheet
          value={item.doc.key}
          onPick={(key) => {
            edit({ doc: { ...item.doc, key } });
            close();
          }}
          onClose={close}
        />
      )}
      {sheet.kind === "library" && (
        <LibrarySheet
          scratch={scratchItem(library)}
          items={savedItems(library)}
          currentId={library.currentItemId}
          starters={STARTERS}
          now={sheet.now}
          error={libraryError}
          onOpen={library$.open}
          onKeep={(t) => void library$.keep(t)}
          onStarter={library$.starter}
          onDuplicate={(id) => void library$.duplicate(id)}
          onDelete={library$.delete}
          onNewSong={library$.newSong}
          onImport={library$.import}
          onClose={close}
        />
      )}
      {sheet.kind === "tempo" &&
        (() => {
          const card = cardOf(sheet.section);
          const section = forSection(
            sheet.section,
            `♩ ${row.tempo}`,
            (c) => c.tempo.from === "song",
            (b, id) => setSectionTempo(b, id, undefined),
          );
          return (
            <TempoSheet
              value={card ? card.tempo.value : row.tempo}
              onChange={(bpm) =>
                editDoc(bt && card ? setSectionTempo(bt, card.id, bpm) : setTempo(item.doc, bpm))
              }
              onClose={close}
              section={section}
            />
          );
        })()}
      {sheet.kind === "voicing" && (
        <VoicingSheet
          value={songRowView(item.doc).voicing}
          onPick={(v) => editDoc(setVoicing(item.doc, v))}
          onClose={close}
        />
      )}
      {sheet.kind === "sound" &&
        (() => {
          const { role } = sheet;
          const card = cardOf(sheet.section);
          const section = forSection(
            sheet.section,
            soundName(row.sounds[role]),
            (c) => c.sounds[role].from === "song",
            (b, id) => setSectionSound(b, id, role, undefined),
          );
          return (
            <SoundSheet
              role={role}
              value={card ? card.sounds[role].value : row.sounds[role]}
              onPick={(sound) =>
                editDoc(
                  bt && card
                    ? setSectionSound(bt, card.id, role, sound)
                    : setSound(item.doc, role, sound),
                )
              }
              onClose={close}
              section={section}
            />
          );
        })()}
      {sheet.kind === "groove" &&
        bt &&
        (() => {
          const { part } = sheet;
          const card = cardOf(sheet.section);
          const section = forSection(
            sheet.section,
            row.kind === "backingTrack" ? row.grooves[part].text : "",
            (c) => c.grooves[part].from === "song",
            (b, id) => setSectionGroove(b, id, part, undefined),
          );
          return (
            <GroovePicker
              part={part}
              options={grooveOptions(part, STYLES)}
              current={(card && sectionGroove(card.id, part)) ?? trackGroove(bt, part)}
              onPart={(p) => setSheet({ kind: "groove", part: p, section: sheet.section })}
              onPick={(g) =>
                editDoc(card ? setSectionGroove(bt, card.id, part, g) : setTrackGroove(bt, part, g))
              }
              onClose={close}
              section={section}
            />
          );
        })()}
      {sheet.kind === "change" &&
        (() => {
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
                setSheet(
                  c === "tempo"
                    ? { kind: "tempo", section: card.id }
                    : { kind: "sound", role: c, section: card.id },
                )
              }
              onClose={close}
            />
          );
        })()}
      {sheet.kind === "share" && (
        <ShareSheet
          doc={item.doc}
          practice={item.practice}
          takeCount={docTakeIds(item.doc).length}
          appUrl={APP_URL}
          device={BROWSER_SHARE}
          onClose={close}
        />
      )}
    </>
  );
}
