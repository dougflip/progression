/**
 * The app at /progression/v2/: the stage (home), the studio (✎) and their sheets. It owns the
 * library (autosaved), the mix levels and app preferences, and tells the engine
 * what's open. It reads a shared link (`?s=`) once at startup. Screens get view
 * data and callbacks; no music logic lives here.
 */

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { blankSong } from "../core/blank";
import { docTakeIds, recordAvailability, updateTake } from "../core/looper";
import { DEFAULT_PRACTICE } from "../core/settings";
import { STYLES } from "../core/styles";
import { clampPosition, showSection } from "../core/transport";
import { canUndo, pushUndo, undo, type UndoStack } from "../core/undo";
import { nowView, playerView, takeRowsView, type ChipView } from "../core/view";
import type {
  AppPrefs,
  Doc,
  ItemId,
  KeyName,
  LibraryStore,
  Mix,
  Origin,
  Practice,
  SectionId,
  ShareEnvelope,
} from "../model/schema";
import { randomId, type DeepReadonly, type NonEmpty } from "../model/types";
import {
  addItem,
  addRecordedTake,
  addSectionCopy,
  cleanTitle,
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
import { browserCanRecord, looper, record, setLooperItem, setLooperPrefs } from "./appLooper";
import { STUDIO_SHEETS, StudioSheets, useStudioSections, type StudioSheet } from "./appStudio";
import { LibrarySheet } from "./library/LibrarySheet";
import { noticeView, saveErrorText, storeErrorText, type AppNotice } from "./library/messages";
import { BROWSER_SHARE, ShareSheet } from "./library/ShareSheet";
import type { LoopsAvailability } from "./loopsText";
import { cuedChips, loopsSection, shownPosition } from "./player/derive";
import { KeySheet } from "./stage/Pickers";
import { SettingsDrawer, type DrawerTab } from "./stage/SettingsDrawer";
import type { LoopsTabProps } from "./stage/LoopsTab";
import { Stage, type StageRecording } from "./stage/Stage";
import { STARTERS } from "./starters";
import { SectionEditor } from "./studio/SectionEditor";
import { Studio } from "./studio/Studio";
import { deleteTake } from "./takeActions";
import { useLooper } from "./useLooper";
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
setLooperItem(INITIAL.library.currentItemId);
setLooperPrefs(INITIAL.prefs);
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
  | StudioSheet;

const isStudioSheet = (sheet: Sheet): sheet is StudioSheet =>
  (STUDIO_SHEETS as readonly string[]).includes(sheet.kind);

/**
 * Home (playing), the studio (creating), or the studio's section editor (one song
 * section, looped). Playback carries on across them.
 */
type Screen = { kind: "stage" } | { kind: "studio" } | { kind: "section"; id: SectionId };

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
  const [screen, setScreen] = useState<Screen>({ kind: "stage" });
  // The section editor's undo: its edits while it's open.
  const [undoStack, setUndoStack] = useState<UndoStack<DeepReadonly<Doc>>>([]);
  const [saveError, setSaveError] = useState<SaveError>();
  // The saved practice drops custom keys when another cycle is picked; keep them here.
  const [customKeys, setCustomKeys] = useState<readonly KeyName[]>(() =>
    customKeysOf(currentItem(INITIAL.library).practice),
  );
  const playback = usePlayback(engine);
  const { transport } = playback;
  const looperView = useLooper(looper);

  const item = currentItem(library);
  const open = toSource(item.doc, item.practice);
  // The engine plays the open item from its next bar (mutes: at once).
  useLayoutEffect(() => void setOpenItem(item.doc, item.practice), [item.doc, item.practice]);
  useLayoutEffect(() => setLooperItem(item.id), [item.id]);
  useEffect(() => setLooperPrefs(prefs), [prefs]);

  // A recorded take joins the item that was open when recording was armed. Its audio
  // is already saved.
  useEffect(
    () =>
      looper.subscribe((e) => {
        if (e.type === "recorded") setLibrary((l) => addRecordedTake(l, e, Date.now()));
      }),
    [],
  );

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
  const editDoc = (doc: DeepReadonly<Doc>) => {
    if (screen.kind === "section") setUndoStack((st) => pushUndo(st, item.doc, doc));
    edit({ doc });
  };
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
   * Playback stops and goes back to the whole song: a looped section is the old item's,
   * and the new one doesn't have it.
   */
  const leaveItem = () => {
    engine.stop();
    engine.setScope({ kind: "arrangement" });
  };

  /**
   * Every way of opening another item comes through here. `change` makes the library
   * with the new item open; `practice` is that item's, so the custom-key memory
   * follows it. Playback stops and goes back to the whole song (the new item starts
   * from its top), except for Keep, where the same music carries on under a new name.
   */
  const openWith = (
    change: (l: LibraryStore) => LibraryStore,
    practice: DeepReadonly<Practice>,
    sound: "stop" | "carryOn" = "stop",
  ) => {
    if (sound === "stop") leaveItem();
    setLibrary(change);
    setCustomKeys(customKeysOf(practice));
  };

  /** Opens what `next` has open. */
  const switchTo = (next: LibraryStore) => openWith(() => next, currentItem(next).practice);

  /** Adds a new saved item and opens it. */
  const addAndOpen = (doc: DeepReadonly<Doc>, practice: DeepReadonly<Practice>, origin: Origin) => {
    const id = randomId() as ItemId;
    openWith((l) => openItem(addItem(l, { doc, practice, origin }, id, Date.now()), id), practice);
  };

  /** A new saved item from a link or an import, opened on the stage. */
  const addIncoming = (env: ShareEnvelope, origin: "shared" | "imported", hadTakes: boolean) => {
    addAndOpen(env.doc, env.practice ?? DEFAULT_PRACTICE, origin);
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
      const scratch = scratchItem(library);
      switchTo(loadStarter(library, starter, Date.now()));
      // Scratch's recordings went with its doc.
      if (docTakeIds(scratch.doc).length > 0) deleteItemAudio(scratch.id);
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
      // A take still being recorded belongs to Scratch, which is reset: drop it.
      looper.cancel();
      // The kept item opens. If Scratch was open, the same music carries on.
      openWith(
        (l) => keepScratch(l, kept, id, STARTERS[0]!, Date.now()),
        scratch.practice,
        library.currentItemId === scratch.id ? "carryOn" : "stop",
      );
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
      addAndOpen(blankSong(), DEFAULT_PRACTICE, "created");
      go({ kind: "studio" }); // name it and set its song row
    },
    import: (text: string) => {
      const r = readImport(text);
      if (!r.ok) return r.problem;
      addIncoming(r.envelope, "imported", r.hadTakes);
      close();
      return undefined;
    },
  };

  // ── The section editor ────────────────────────────────────────────────────────
  /** Opens the section editor on `id`: it loops that section while it's open. */
  const openSection = (id: SectionId) => {
    setUndoStack([]);
    engine.queueJump(undefined);
    engine.setScope({ kind: "section", sectionId: id });
    go({ kind: "section", id });
  };
  /** The editor closes: its undo ends. */
  const leaveSection = () => setUndoStack([]);
  /** Done: back to the studio and the whole song. */
  const closeSection = () => {
    leaveSection();
    engine.setScope({ kind: "arrangement" });
    go({ kind: "studio" });
  };

  // ── Loops ───────────────────────────────────────────────────────────────────
  /** The ⚙ Loops tab, with `section` (a studio card's) put on stage first. */
  const showLoops = (section?: SectionId) => {
    if (section) {
      const how = showSection(open.song, transport, section);
      switch (how.kind) {
        case "jump":
          engine.queueJump({ kind: "section", arrIdx: how.arrIdx });
          break;
        case "loop":
          engine.setScope({ kind: "section", sectionId: section });
          break;
        case "cancelJump":
          engine.queueJump(undefined);
          break;
        case "none":
          break;
      }
    }
    leaveSection();
    go({ kind: "stage" });
    setTab("loops");
    setSheet({ kind: "settings" });
  };

  const loopsAt = loopsSection(item.doc, transport, view);
  const availability: LoopsAvailability = browserCanRecord()
    ? recordAvailability(open)
    : { kind: "unavailable", reason: "unsupported" };
  const loops: LoopsTabProps = {
    section: { name: loopsAt.name, next: loopsAt.next },
    state: looperView.state,
    bar: { now: view.section.bar + 1, of: view.section.bars },
    availability,
    error: looperView.error,
    takes: takeRowsView(open, loopsAt.id, playback.loopProblems),
    offsetMs: prefs.loopOffsetMs,
    silenceWhileRecording: prefs.silenceWhileRecording,
    saveError: saveText,
    onRecord: () => void record(loopsAt.id),
    onCancel: () => looper.cancel(),
    onTake: (id, change) => editDoc(updateTake(item.doc, loopsAt.id, id, change)),
    onDelete: (id) =>
      deleteTake(item.doc, loopsAt.id, id, {
        editDoc,
        deleteAudio: deleteTakeAudio,
        forget: (t) => engine.forgetTake(t),
      }),
    onOffset: (loopOffsetMs) => setPrefs((p) => ({ ...p, loopOffsetMs })),
    onSilence: (silenceWhileRecording) => setPrefs((p) => ({ ...p, silenceWhileRecording })),
  };
  const stageRecording = ((): StageRecording | undefined => {
    const st = looperView.state;
    switch (st.kind) {
      case "idle":
        return undefined;
      case "arming":
        return { kind: "arming" };
      case "recording":
        return { kind: "recording", bar: view.section.bar + 1, of: view.section.bars };
      case "saving":
        return { kind: "saving" };
    }
  })();

  // ── The studio ──────────────────────────────────────────────────────────────
  const studio = useStudioSections({
    doc: item.doc,
    itemId: item.id,
    keyName: view.key,
    sounding:
      playing && playback.chordIndex !== undefined
        ? { sectionId: view.section.id, chordIndex: playback.chordIndex }
        : undefined,
    editDoc,
    openSheet: setSheet,
    onLoops: (id) => showLoops(id),
    onComposed: (doc, id, from) => {
      const practice = item.practice;
      openWith(
        (l) => openItem(addItem(l, { doc, practice, origin: "created" }, id, Date.now()), id),
        practice,
      );
      setNotice({ kind: "composer", title: doc.title, from });
      window.scrollTo(0, 0);
    },
    onSectionCopy: (copy) => setLibrary((l) => addSectionCopy(l, copy, Date.now())),
    onOpenSection: openSection,
  });

  const now = nowView(
    shown.doc ?? shown.song,
    shown.practice,
    at,
    scope,
    transport.status === "playing" ? transport.jump : undefined,
    playing ? playback.chordIndex : undefined,
    STYLES,
  );
  const recordingNow = looperView.state.kind === "arming" || looperView.state.kind === "recording";
  // The editor's section, while the open doc (a song) still has it.
  const editing =
    screen.kind === "section" &&
    item.doc.kind === "song" &&
    item.doc.sections.some((s) => s.id === screen.id)
      ? { song: item.doc, id: screen.id }
      : undefined;
  const inEditing = playing && editing && playback.bar?.sectionId === editing.id;

  return (
    <>
      {editing ? (
        <SectionEditor
          key={editing.id}
          song={editing.song}
          sectionId={editing.id}
          keyName={view.key}
          mini={{
            now,
            transport,
            loading,
            onPlay,
            onStop: () => engine.stop(),
            onDone: closeSection,
            where:
              scope.kind === "section" && scope.sectionId === editing.id
                ? `${now.section} (looping)`
                : undefined,
            recording: recordingNow,
          }}
          playhead={
            inEditing && playback.bar
              ? { bar: playback.bar.position.bar, beat: playback.beat ?? 0 }
              : undefined
          }
          sounding={inEditing ? playback.chordIndex : undefined}
          canUndo={canUndo(undoStack, item.doc)}
          saveError={saveText}
          onEdit={editDoc}
          onUndo={() => {
            const r = undo(undoStack, item.doc);
            if (!r) return;
            setUndoStack(r.stack);
            edit({ doc: r.doc });
          }}
          onSettings={() => setSheet({ kind: "sectionSettings", section: editing.id })}
          onStartOver={(part) => setSheet({ kind: "startOver", part, section: editing.id })}
          onLoops={() => showLoops(editing.id)}
        />
      ) : screen.kind === "stage" ? (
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
          onEdit={() => go({ kind: "studio" })}
          saveError={saveText}
          notice={notice && noticeView(notice)}
          onDismissNotice={() => setNotice(undefined)}
          recording={stageRecording}
          onLoops={() => showLoops()}
          onUnloop={() => engine.setScope({ kind: "arrangement" })}
        />
      ) : (
        <Studio
          title={item.doc.title}
          itemKind={item.kind}
          row={studio.row}
          now={now}
          transport={transport}
          loading={loading}
          saveError={saveText}
          keepError={libraryError}
          onPlay={onPlay}
          onStop={() => engine.stop()}
          onDone={() => go({ kind: "stage" })}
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
          onMeter={() => setSheet({ kind: "meter" })}
          onSwing={() => setSheet({ kind: "swing" })}
          sections={studio.sections}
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
          loops={loops}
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
      {isStudioSheet(sheet) && (
        <StudioSheets
          sheet={sheet}
          doc={item.doc}
          wiring={studio}
          editDoc={editDoc}
          openSheet={setSheet}
          onClose={close}
        />
      )}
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
