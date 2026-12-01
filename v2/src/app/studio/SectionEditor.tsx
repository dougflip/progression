/**
 * The section editor (direction A's studio "section" view): one song section note by
 * note. The mini player on top ("Chorus (looping)"), the section's name, bars and
 * meter with ⚙, the tools (✎ Draw, ⌫ Erase, the grid, ↶ Undo), the grid (a bar
 * ruler, the chords, the drums, the bass, the takes, the playhead) and the inspector
 * for the selected chord or bass note.
 *
 * It draws the core's view data (`core/grid.ts`) and makes its edits with the core's
 * functions (`core/sectionEdit.ts`); the new song goes to `onEdit`, so the app decides
 * what an edit does (autosave, undo). The tool, the grid and the selection are the
 * editor's own (not saved).
 */

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { GroovePart } from "../../core/generate";
import {
  followCell,
  gridChoices,
  GRIDS,
  gridView,
  playheadCell,
  type CellView,
  type GridKind,
} from "../../core/grid";
import type { KeypadTarget } from "../../core/progression";
import {
  addChord,
  addNote,
  clearHits,
  deleteChord,
  deleteNote,
  toggleHit,
  type EditProblem,
} from "../../core/sectionEdit";
import { STYLES } from "../../core/styles";
import { meterText } from "../../core/time";
import { sectionColor } from "../../core/view";
import type { DrumInstrument, KeyName, SectionId, Song } from "../../model/schema";
import type { DeepReadonly } from "../../model/types";
import { cx } from "../ui/controls";
import { editProblemText } from "./messages";
import { Grid } from "./SectionGrid";
import { Inspector } from "./SectionInspector";
import { MiniPlayer, type MiniPlayerProps } from "./Studio";

export { Inspector } from "./SectionInspector";

type R<T> = DeepReadonly<T>;

export type Tool = "draw" | "erase";

/** What the inspector shows: a chord (and which step its keypad changes) or a bass note. */
export type Selection =
  | { kind: "chord"; index: number; target: KeypadTarget }
  | { kind: "note"; index: number };

export interface SectionEditorProps {
  song: R<Song>;
  sectionId: SectionId;
  /** The key chord and note names are shown in (the lap's key while cycling). */
  keyName: KeyName;
  mini: MiniPlayerProps;
  /** Where playback is in this section (bar and beat, 0-based), while it plays it. */
  playhead: { bar: number; beat: number } | undefined;
  /** The chord sounding now, lit, while it plays this section. */
  sounding: number | undefined;
  canUndo: boolean;
  saveError?: string | undefined;
  onEdit: (song: Song) => void;
  onUndo: () => void;
  /** ⚙: the section's settings (tempo, meter, swing, voicing, sounds, bars). */
  onSettings: () => void;
  /** "Start over from… ▾" on a part. */
  onStartOver: (part: GroovePart) => void;
  /** A take, or "record": the stage on this section with the ⚙ Loops tab. */
  onLoops: () => void;
  /** The grid to start on (tests). */
  initialGrid?: GridKind | undefined;
  /** A problem to start with (tests). */
  initialProblem?: EditProblem | undefined;
}

/** How long the grid stops following the playhead after a hand scroll or tap. */
const FOLLOW_PAUSE_MS = 3000;

export function SectionEditor(props: SectionEditorProps) {
  const { song, sectionId: id, keyName } = props;
  const [tool, setTool] = useState<Tool>("draw");
  const [want, setWant] = useState<GridKind>(props.initialGrid ?? "sixteenth");
  const [sel, setSel] = useState<Selection>();
  const [moreDrums, setMoreDrums] = useState(false);
  const [problem, setProblem] = useState<EditProblem | undefined>(props.initialProblem);

  const view = gridView(song, id, keyName, want, STYLES);
  const grids = gridChoices(view.meter);
  const style = { "--c": `var(--sec-${sectionColor(song, id)})` } as CSSProperties;
  const playhead = props.playhead && playheadCell(view, props.playhead.bar, props.playhead.beat);
  const follow = useFollow(playhead, view.cells.length, view.cellsPerBar);

  const select = (next: Selection | undefined) => {
    setProblem(undefined);
    setSel(next);
  };
  const edit = (next: Song) => {
    setProblem(undefined);
    props.onEdit(next);
  };
  const onEvent = (
    r: { ok: true; song: Song; index: number } | { ok: false; problem: EditProblem },
    kind: "chord" | "note",
  ) => {
    if (!r.ok) return setProblem(r.problem);
    edit(r.song);
    select(kind === "chord" ? { kind, index: r.index, target: "root" } : { kind, index: r.index });
  };

  const onChordCell = (cell: CellView) => {
    if (tool !== "draw") return;
    // A new chord starts as the I; the keypad changes it.
    onEvent(addChord(song, id, cell.start, { root: { degree: 1 }, quality: "major" }), "chord");
  };
  const onChordBlock = (index: number) => {
    if (tool === "erase") {
      select(undefined);
      return edit(deleteChord(song, id, index));
    }
    select(
      sel?.kind === "chord" && sel.index === index
        ? undefined
        : { kind: "chord", index, target: "root" },
    );
  };
  const onDrumCell = (drum: DrumInstrument, cell: CellView) =>
    edit(tool === "draw" ? toggleHit(song, id, drum, cell) : clearHits(song, id, drum, cell));
  const onBassCell = (cell: CellView) => {
    if (tool !== "draw") return;
    onEvent(addNote(song, id, cell.start, view.cellTicks), "note");
  };
  const onNoteBlock = (index: number) => {
    if (tool === "erase") {
      select(undefined);
      return edit(deleteNote(song, id, index));
    }
    select(sel?.kind === "note" && sel.index === index ? undefined : { kind: "note", index });
  };

  return (
    <div className="studio">
      <MiniPlayer {...props.mini} />
      <div className="st-body ed-body" style={style}>
        {props.saveError && (
          <p className="banner" role="alert">
            {props.saveError}
          </p>
        )}
        <div className="sec-head ed-head">
          <b className="ed-name">{view.name}</b>
          <span className="muted">
            {view.bars} {view.bars === 1 ? "bar" : "bars"} · {meterText(view.meter)} · loops while
            you edit
          </span>
          <button
            type="button"
            className="chipbtn"
            aria-label={`Settings for ${view.name}`}
            onClick={props.onSettings}
          >
            ⚙
          </button>
        </div>

        <div className="tools">
          <div className="seg" role="group" aria-label="Tool">
            {(
              [
                ["draw", "✎ Draw"],
                ["erase", "⌫ Erase"],
              ] as const
            ).map(([t, text]) => (
              <button
                key={t}
                type="button"
                className={cx(tool === t && "on")}
                aria-pressed={tool === t}
                onClick={() => {
                  setProblem(undefined);
                  setTool(t);
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <span className="sp" />
          <div className="seg" role="group" aria-label="Grid">
            {grids.map((g) => (
              <button
                key={g}
                type="button"
                className={cx(view.grid === g && "on")}
                aria-pressed={view.grid === g}
                aria-label={`Grid: ${GRIDS[g].name}`}
                onClick={() => setWant(g)}
              >
                {GRIDS[g].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="chipbtn"
            disabled={!props.canUndo}
            onClick={() => {
              select(undefined);
              props.onUndo();
            }}
          >
            ↶ Undo
          </button>
        </div>

        {problem && (
          <p className="sec-problem" role="alert">
            {editProblemText(problem)}
          </p>
        )}

        <Grid
          scroller={follow.ref}
          onManualScroll={follow.pause}
          view={view}
          tool={tool}
          sel={sel}
          sounding={props.sounding}
          playhead={playhead}
          moreDrums={moreDrums}
          onMoreDrums={setMoreDrums}
          onChordCell={onChordCell}
          onChordBlock={onChordBlock}
          onDrumCell={onDrumCell}
          onBassCell={onBassCell}
          onNoteBlock={onNoteBlock}
          onStartOver={props.onStartOver}
          onLoops={props.onLoops}
        />

        <Inspector
          song={song}
          sectionId={id}
          keyName={keyName}
          onEdit={edit}
          sel={sel}
          grid={view.grid}
          name={view.name}
          onSelect={select}
          onProblem={setProblem}
        />
      </div>
    </div>
  );
}

/**
 * Keeps the playhead in view while playing: when it leaves the visible cells, the
 * grid turns to its bar (`followCell`). A scroll or tap by hand stops that for
 * `FOLLOW_PAUSE_MS`, so the grid doesn't move while you work in it.
 */
function useFollow(playhead: number | undefined, cellCount: number, cellsPerBar: number) {
  const ref = useRef<HTMLDivElement>(null);
  const pausedUntil = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || playhead === undefined || Date.now() < pausedUntil.current) return;
    const inner = el.firstElementChild as HTMLElement | null;
    const label = inner?.querySelector<HTMLElement>(".g-lbl")?.offsetWidth ?? 0;
    const cellPx = inner ? (inner.scrollWidth - label) / cellCount : 0;
    if (!(cellPx > 0)) return;
    const visible = (el.clientWidth - label) / cellPx;
    const to = followCell(playhead, el.scrollLeft / cellPx, visible, cellsPerBar);
    if (to !== undefined) el.scrollTo({ left: to * cellPx, behavior: "smooth" });
  }, [playhead, cellCount, cellsPerBar]);
  return {
    ref,
    pause: () => {
      pausedUntil.current = Date.now() + FOLLOW_PAUSE_MS;
    },
  };
}
