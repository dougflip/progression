/**
 * The app at /progression/v2/: the stage (home) and its sheets. It owns the
 * library (autosaved), the mix levels and app preferences, and tells the engine
 * what's open. Screens get view data and callbacks; no music logic lives here.
 */

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { docTakeIds } from "../core/looper";
import { STYLES } from "../core/styles";
import { clampPosition } from "../core/transport";
import { playerView, type ChipView } from "../core/view";
import type { AppPrefs, ItemId, KeyName, LibraryStore, Mix, Practice } from "../model/schema";
import { randomId, type NonEmpty } from "../model/types";
import {
  currentItem,
  editCurrent,
  firstRunLibrary,
  loadStarter,
  scratchItem,
  starterNeedsConfirm,
  type ItemEdit,
  type Starter,
} from "../storage/library";
import { loadLibrary, loadMix, loadPrefs, saveLibrary, saveMix, savePrefs } from "../storage/local";
import { engine, setOpenItem, toSource } from "./appEngine";
import { cuedChips, shownPosition } from "./player/derive";
import { KeySheet, StarterSheet } from "./stage/Pickers";
import { SettingsDrawer, type DrawerTab } from "./stage/SettingsDrawer";
import { Stage } from "./stage/Stage";
import { STARTERS } from "./starters";
import { usePlayback } from "./usePlayback";
import { useWakeLock } from "./useWakeLock";

/** Reads the device's saved state once, at startup. */
function startup(): { library: LibraryStore; mix: Mix; prefs: AppPrefs } {
  const now = Date.now();
  const loaded = loadLibrary(localStorage, now);
  let library: LibraryStore;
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
      break;
    case "none":
      library = firstRunLibrary(STARTERS[0]!, randomId() as ItemId, now);
      break;
  }
  return { library, mix: loadMix(localStorage), prefs: loadPrefs(localStorage) };
}

const INITIAL = startup();
engine.setLevels(INITIAL.mix.levels);
setOpenItem(currentItem(INITIAL.library).doc, currentItem(INITIAL.library).practice);

type Sheet = { kind: "none" } | { kind: "settings" } | { kind: "key" } | { kind: "starters" };

export function App() {
  const [library, setLibrary] = useState(INITIAL.library);
  const [mix, setMix] = useState(INITIAL.mix);
  const [prefs, setPrefs] = useState(INITIAL.prefs);
  const [sheet, setSheet] = useState<Sheet>({ kind: "none" });
  const [tab, setTab] = useState<DrawerTab>("practice");
  // The saved practice drops custom keys when another cycle is picked; keep them here.
  const [customKeys, setCustomKeys] = useState<readonly KeyName[]>(() => {
    const c = currentItem(INITIAL.library).practice.cycle;
    return c.kind === "custom" ? c.keys : [];
  });
  const playback = usePlayback(engine);
  const { transport } = playback;

  const item = currentItem(library);
  const open = toSource(item.doc, item.practice);
  // The engine plays the open item from its next bar (mutes: at once).
  useLayoutEffect(() => void setOpenItem(item.doc, item.practice), [item.doc, item.practice]);

  useEffect(() => void saveLibrary(localStorage, library), [library]);
  useEffect(() => void saveMix(localStorage, mix), [mix]);
  useEffect(() => void savePrefs(localStorage, prefs), [prefs]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  const playing = transport.status === "playing";
  useWakeLock(playing && prefs.keepAwake);

  const edit = useCallback((e: ItemEdit) => setLibrary((l) => editCurrent(l, e, Date.now())), []);
  const onPractice = useCallback((practice: Practice) => edit({ practice }), [edit]);
  const close = useCallback(() => setSheet({ kind: "none" }), []);

  // What the stage shows: while playing, the doc the audible bar came from.
  const shown = playing && playback.source ? playback.source : open;
  const scope = transport.scope;
  const at = clampPosition(shown.song, shownPosition(transport, playback.bar?.position), scope);
  const view = playerView(shown.doc ?? shown.song, shown.practice, at, scope, STYLES);
  const loading = playback.sounds.kind === "loading";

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

  const pickStarter = (starter: Starter) => {
    setLibrary((l) => loadStarter(l, starter, Date.now()));
    const c = starter.practice?.cycle;
    setCustomKeys(c?.kind === "custom" ? c.keys : []);
    close();
  };

  return (
    <>
      <Stage
        view={view}
        transport={transport}
        cycle={item.practice.cycle}
        beat={playback.beat}
        activeChord={playback.chordIndex}
        loading={loading}
        error={playback.error}
        cued={cuedChips(transport, view)}
        onTitle={() => setSheet({ kind: "starters" })}
        onKey={() => setSheet({ kind: "key" })}
        onChip={onChip}
        onSection={onSection}
        onKeyLap={onKeyLap}
        onSettings={() => setSheet({ kind: "settings" })}
        onPlay={onPlay}
        onStop={() => engine.stop()}
      />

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
      {sheet.kind === "starters" && (
        <StarterSheet
          starters={STARTERS}
          editedTitle={starterNeedsConfirm(library) ? scratchItem(library).doc.title : undefined}
          onPick={pickStarter}
          onClose={close}
        />
      )}
    </>
  );
}
