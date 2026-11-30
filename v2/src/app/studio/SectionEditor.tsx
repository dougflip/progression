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

import { useState, type CSSProperties } from "react";
import type { GroovePart } from "../../core/generate";
import {
  chordInspector,
  gridChoices,
  GRIDS,
  gridView,
  noteInspector,
  playheadCell,
  type CellView,
  type GridKind,
  type GridView,
  type NoteInspectorView,
} from "../../core/grid";
import { keypadPress, keypadView, type KeypadKey, type KeypadTarget } from "../../core/progression";
import {
  addChord,
  addNote,
  clearHits,
  deleteChord,
  deleteNote,
  moveChord,
  moveNote,
  pitchOfKind,
  resizeChord,
  resizeNote,
  setChord,
  setNotePitch,
  toggleHit,
  withOctave,
  type PitchKind,
} from "../../core/sectionEdit";
import { findSection } from "../../core/settings";
import { STYLES } from "../../core/styles";
import { meterText } from "../../core/time";
import { sectionColor } from "../../core/view";
import {
  type ChordTone,
  type DrumInstrument,
  type KeyName,
  type Pitch,
  type SectionId,
  type Song,
} from "../../model/schema";
import type { DeepReadonly } from "../../model/types";
import { cx } from "../ui/controls";
import { Keypad } from "./Keypad";
import { MiniPlayer, type MiniPlayerProps } from "./Studio";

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
}

const CHORD_TONES: readonly ChordTone[] = [1, 3, 5, 7, 9, 11, 13];

const PITCH_KINDS: readonly (readonly [PitchKind, string])[] = [
  ["chordTone", "Chord tone"],
  ["scaleDegree", "Scale degree"],
  ["chromatic", "Chromatic"],
];

export function SectionEditor(props: SectionEditorProps) {
  const { song, sectionId: id, keyName } = props;
  const [tool, setTool] = useState<Tool>("draw");
  const [want, setWant] = useState<GridKind>(props.initialGrid ?? "sixteenth");
  const [sel, setSel] = useState<Selection>();
  const [moreDrums, setMoreDrums] = useState(false);

  const section = findSection(song, id);
  const view = gridView(song, id, keyName, want, STYLES);
  const grids = gridChoices(view.meter);
  const style = { "--c": `var(--sec-${sectionColor(song, id)})` } as CSSProperties;

  const select = (next: Selection | undefined) => setSel(next);
  const onEvent = (
    r: { ok: true; song: Song; index: number } | { ok: false },
    kind: "chord" | "note",
  ) => {
    if (!r.ok) return;
    props.onEdit(r.song);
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
      return props.onEdit(deleteChord(song, id, index));
    }
    select(
      sel?.kind === "chord" && sel.index === index
        ? undefined
        : { kind: "chord", index, target: "root" },
    );
  };
  const onDrumCell = (drum: DrumInstrument, cell: CellView) =>
    props.onEdit(
      tool === "draw" ? toggleHit(song, id, drum, cell) : clearHits(song, id, drum, cell),
    );
  const onBassCell = (cell: CellView) => {
    if (tool !== "draw") return;
    onEvent(addNote(song, id, cell.start, view.cellTicks), "note");
  };
  const onNoteBlock = (index: number) => {
    if (tool === "erase") {
      select(undefined);
      return props.onEdit(deleteNote(song, id, index));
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
          <b className="ed-name">{section.name}</b>
          <span className="muted">
            {section.bars} {section.bars === 1 ? "bar" : "bars"} · {meterText(view.meter)} · loops
            while you edit
          </span>
          <button
            type="button"
            className="chipbtn"
            aria-label={`Settings for ${section.name}`}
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
                onClick={() => setTool(t)}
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

        <Grid
          view={view}
          tool={tool}
          sel={sel}
          sounding={props.sounding}
          playhead={props.playhead && playheadCell(view, props.playhead.bar, props.playhead.beat)}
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

        <Inspector {...props} sel={sel} grid={view.grid} onSelect={select} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// The grid
// ─────────────────────────────────────────────────────────────────────────────

interface GridProps {
  view: GridView;
  tool: Tool;
  sel: Selection | undefined;
  sounding: number | undefined;
  /** In cells. */
  playhead: number | undefined;
  moreDrums: boolean;
  onMoreDrums: (open: boolean) => void;
  onChordCell: (cell: CellView) => void;
  onChordBlock: (index: number) => void;
  onDrumCell: (drum: DrumInstrument, cell: CellView) => void;
  onBassCell: (cell: CellView) => void;
  onNoteBlock: (index: number) => void;
  onStartOver: (part: GroovePart) => void;
  onLoops: () => void;
}

/** A position in cells, for `left` / `width`. */
const cells = (n: number) => `calc(var(--cell) * ${n})`;

function Grid(props: GridProps) {
  const { view, sel } = props;
  const lineClass = (c: CellView) => cx("g-cell", c.line !== "none" && c.line);
  const verb = props.tool === "draw" ? "Draw" : "Erase";
  const drumLanes = props.moreDrums ? [...view.drums, ...view.moreDrums] : view.drums;
  return (
    <div
      className={cx("grid", props.tool === "erase" && "erasing")}
      style={{ "--cpb": view.cellsPerBar } as CSSProperties}
    >
      <div className="g-inner">
        <div className="g-lane ruler" aria-hidden="true">
          <span className="g-lbl">bar</span>
          <div className="g-cells">
            {view.cells.map((c, i) => (
              <span key={i} className={lineClass(c)}>
                {c.line === "bar" && Math.floor(i / view.cellsPerBar) + 1}
              </span>
            ))}
          </div>
        </div>

        <div className="g-lane tall" role="group" aria-label="Chords">
          <span className="g-lbl">Chords</span>
          <div className="g-cells">
            {view.cells.map((c, i) => (
              <button
                key={i}
                type="button"
                className={lineClass(c)}
                aria-label={`${verb} a chord at ${c.place}`}
                onClick={() => props.onChordCell(c)}
              />
            ))}
            {view.chords.map((b) => (
              <button
                key={b.index}
                type="button"
                className={cx(
                  "g-block",
                  sel?.kind === "chord" && sel.index === b.index && "sel",
                  props.sounding === b.index && "playing",
                )}
                style={{ left: cells(b.left), width: cells(b.width) }}
                aria-pressed={sel?.kind === "chord" && sel.index === b.index}
                aria-label={`Chord ${b.numeral} ${b.name}`}
                onClick={() => props.onChordBlock(b.index)}
              >
                {b.numeral}
                <small>{b.name}</small>
              </button>
            ))}
          </div>
        </div>

        <PartHeader icon="🥁" name="Drums" origin={view.origins.drums} part="drums" {...props} />
        {drumLanes.map((lane) => (
          <div key={lane.drum} className="g-lane" role="group" aria-label={lane.label}>
            <span className="g-lbl">{lane.label}</span>
            <div className="g-cells">
              {view.cells.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className={cx(lineClass(c), lane.hits[i] && "hit")}
                  aria-pressed={lane.hits[i]}
                  aria-label={`${lane.label} at ${c.place}`}
                  onClick={() => props.onDrumCell(lane.drum, c)}
                />
              ))}
            </div>
          </div>
        ))}
        {view.moreDrums.length > 0 && (
          <div className="g-lane g-morerow">
            <button
              type="button"
              className="g-more"
              aria-expanded={props.moreDrums}
              onClick={() => props.onMoreDrums(!props.moreDrums)}
            >
              {props.moreDrums
                ? "Fewer drums"
                : `+ more: ${view.moreDrums.map((d) => d.label).join(", ")}`}
            </button>
          </div>
        )}

        <PartHeader icon="🎸" name="Bass" origin={view.origins.bass} part="bass" {...props} />
        <div className="g-lane" role="group" aria-label="Bass notes">
          <span className="g-lbl">notes</span>
          <div className="g-cells">
            {view.cells.map((c, i) => (
              <button
                key={i}
                type="button"
                className={lineClass(c)}
                aria-label={`${verb} a bass note at ${c.place}`}
                onClick={() => props.onBassCell(c)}
              />
            ))}
            {view.bass.map((n) => (
              <button
                key={n.index}
                type="button"
                className={cx("g-note", sel?.kind === "note" && sel.index === n.index && "sel")}
                style={{ left: cells(n.left), width: cells(n.width) }}
                aria-pressed={sel?.kind === "note" && sel.index === n.index}
                aria-label={`Bass note ${n.label}`}
                onClick={() => props.onNoteBlock(n.index)}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>

        {view.takes.length === 0 ? (
          <div className="g-lane" role="group" aria-label="Loops">
            <span className="g-lbl">🎙 Loops</span>
            <div className="g-cells g-empty">
              <button type="button" className="g-more" onClick={props.onLoops}>
                Record over this section…
              </button>
            </div>
          </div>
        ) : (
          view.takes.map((t, i) => (
            <div key={t.id} className="g-lane" role="group" aria-label={`Loop ${t.name}`}>
              <span className="g-lbl">{i === 0 ? "🎙 Loops" : ""}</span>
              <div className="g-cells">
                <button
                  type="button"
                  className={cx("g-take", t.muted && "muted")}
                  style={{ width: cells(t.width) }}
                  onClick={props.onLoops}
                >
                  {t.name} · {t.bars} {t.bars === 1 ? "bar" : "bars"}
                  {t.muted && " · off"}
                </button>
              </div>
            </div>
          ))
        )}

        {props.playhead !== undefined && (
          <div
            className="g-head"
            aria-hidden="true"
            style={{ left: `calc(var(--lbl) + ${cells(props.playhead)})` }}
          />
        )}
      </div>
    </div>
  );
}

function PartHeader(
  props: GridProps & { icon: string; name: string; origin: string; part: GroovePart },
) {
  return (
    <div className="g-lane grp">
      <div className="g-grp">
        <b>
          {props.icon} {props.name}
        </b>
        <span className="muted">{props.origin}</span>
        <button
          type="button"
          className="chipbtn"
          aria-label={`Start the ${props.part} over from a groove`}
          onClick={() => props.onStartOver(props.part)}
        >
          Start over from… ▾
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// The inspector
// ─────────────────────────────────────────────────────────────────────────────

/** The inspector for the selection (a hint when nothing is selected). */
export function Inspector(
  props: SectionEditorProps & {
    sel: Selection | undefined;
    grid: GridKind;
    onSelect: (sel: Selection | undefined) => void;
  },
) {
  const { song, sectionId: id, sel, keyName, grid, onSelect } = props;
  const step = GRIDS[grid].ticks;
  const section = findSection(song, id);

  if (sel?.kind === "chord") {
    const view = chordInspector(song, id, sel.index, keyName, grid);
    const chord = section.chords[sel.index];
    if (view && chord) {
      const harmony = {
        root: chord.root,
        quality: chord.quality,
        ...(chord.bass && { bass: chord.bass }),
      };
      const onPress = (key: KeypadKey) => {
        const next = keypadPress({ chord: harmony, target: sel.target }, key);
        const { bars: _bars, ...h } = next.chord;
        props.onEdit(setChord(song, id, sel.index, h));
        onSelect({ ...sel, target: next.target });
      };
      const apply = (r: { ok: true; song: Song } | { ok: false }) => r.ok && props.onEdit(r.song);
      return (
        <div className="insp" role="group" aria-label="Chord">
          <div className="sec-head">
            <b>{view.name}</b>
            <span className="muted">
              {view.numeral} · {view.place} · {view.length}
            </span>
            <button
              type="button"
              className="chipbtn"
              onClick={() => {
                onSelect(undefined);
                props.onEdit(deleteChord(song, id, sel.index));
              }}
            >
              Delete
            </button>
          </div>
          <Steps
            label="Start"
            earlier={
              view.canEarlier
                ? () => apply(moveChord(song, id, sel.index, chord.start - step))
                : undefined
            }
            later={
              view.canLater
                ? () => apply(moveChord(song, id, sel.index, chord.start + step))
                : undefined
            }
            shorter={
              view.canShorter
                ? () => apply(resizeChord(song, id, sel.index, chord.duration - step))
                : undefined
            }
            longer={
              view.canLonger
                ? () => apply(resizeChord(song, id, sel.index, chord.duration + step))
                : undefined
            }
            grid={grid}
          />
          <Keypad
            view={keypadView({ chord: harmony, target: sel.target }, keyName, 1)}
            where={`${section.name} · ${view.place}`}
            onBass={sel.target === "bass"}
            canDelete
            bars={false}
            onPress={onPress}
            onDelete={() => {
              onSelect(undefined);
              props.onEdit(deleteChord(song, id, sel.index));
            }}
            onClose={() => onSelect(undefined)}
          />
        </div>
      );
    }
  }

  if (sel?.kind === "note") {
    const view = noteInspector(song, id, sel.index, keyName, grid);
    const note = section.parts.bass[sel.index];
    if (view && note) {
      const pitch = (p: Pitch) => props.onEdit(setNotePitch(song, id, sel.index, p));
      const move = (start: number) => {
        const r = moveNote(song, id, sel.index, start);
        if (!r.ok) return;
        props.onEdit(r.song);
        onSelect({ kind: "note", index: r.index });
      };
      const resize = (duration: number) => {
        const r = resizeNote(song, id, sel.index, duration);
        if (r.ok) props.onEdit(r.song);
      };
      return (
        <div className="insp" role="group" aria-label="Bass note">
          <div className="sec-head">
            <b>{view.label}</b>
            <span className="muted">
              bass · {view.place} · {view.length}
            </span>
            <button
              type="button"
              className="chipbtn"
              onClick={() => {
                onSelect(undefined);
                props.onEdit(deleteNote(song, id, sel.index));
              }}
            >
              Delete
            </button>
            <button type="button" className="chipbtn" onClick={() => onSelect(undefined)}>
              Close
            </button>
          </div>
          <Steps
            label="Start"
            earlier={view.canEarlier ? () => move(note.start - step) : undefined}
            later={view.canLater ? () => move(note.start + step) : undefined}
            shorter={view.canShorter ? () => resize(note.duration - step) : undefined}
            longer={view.canLonger ? () => resize(note.duration + step) : undefined}
            grid={grid}
          />
          <PitchPicker view={view} onPitch={pitch} />
        </div>
      );
    }
  }

  return (
    <p className="insp-hint muted">
      Tap a cell to draw a hit, a chord or a note. Tap a chord or a note to change it.
    </p>
  );
}

/** ◀ ▶ moves it by one grid step; − + makes it a step shorter or longer. */
function Steps(props: {
  label: string;
  earlier: (() => void) | undefined;
  later: (() => void) | undefined;
  shorter: (() => void) | undefined;
  longer: (() => void) | undefined;
  grid: GridKind;
}) {
  const by = GRIDS[props.grid].label;
  return (
    <div className="insp-steps">
      <span className="muted">Move by {by}</span>
      <button
        type="button"
        className="chipbtn"
        aria-label="Earlier"
        disabled={!props.earlier}
        onClick={props.earlier}
      >
        ◀
      </button>
      <button
        type="button"
        className="chipbtn"
        aria-label="Later"
        disabled={!props.later}
        onClick={props.later}
      >
        ▶
      </button>
      <span className="muted">Length</span>
      <button
        type="button"
        className="chipbtn"
        aria-label="Shorter"
        disabled={!props.shorter}
        onClick={props.shorter}
      >
        −
      </button>
      <button
        type="button"
        className="chipbtn"
        aria-label="Longer"
        disabled={!props.longer}
        onClick={props.longer}
      >
        +
      </button>
    </div>
  );
}

/** A bass note's pitch: its kind, its value in that kind, and its octave. */
function PitchPicker(props: { view: NoteInspectorView; onPitch: (p: Pitch) => void }) {
  const { view, onPitch } = props;
  const p = view.pitch;
  return (
    <div className="insp-pitch">
      <div className="seg" role="group" aria-label="Pitch kind">
        {PITCH_KINDS.map(([kind, text]) => (
          <button
            key={kind}
            type="button"
            className={cx(p.kind === kind && "on")}
            aria-pressed={p.kind === kind}
            onClick={() => onPitch(pitchOfKind(p, kind))}
          >
            {text}
          </button>
        ))}
      </div>
      {p.kind === "chordTone" && (
        <div className="kp-row" role="group" aria-label="Chord tone">
          {CHORD_TONES.map((tone) => (
            <button
              key={tone}
              type="button"
              className={cx(p.tone === tone && "on")}
              aria-pressed={p.tone === tone}
              onClick={() => onPitch({ ...p, tone })}
            >
              {tone === 1 ? "R" : tone}
            </button>
          ))}
        </div>
      )}
      {p.kind === "scaleDegree" && (
        <>
          <div className="kp-row" role="group" aria-label="Scale degree">
            {view.degrees.map((name, i) => {
              const degree = (i + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
              const on = p.step.degree === degree;
              return (
                <button
                  key={degree}
                  type="button"
                  className={cx(on && "on")}
                  aria-pressed={on}
                  aria-label={`Degree ${degree} ${name}`}
                  onClick={() => onPitch({ ...p, step: { degree } })}
                >
                  {degree}
                  <small>{name}</small>
                </button>
              );
            })}
          </div>
          <div className="kp-row q" role="group" aria-label="Accidental">
            {(
              [
                [-1, "♭", "Flat"],
                [1, "♯", "Sharp"],
              ] as const
            ).map(([acc, text, label]) => {
              const on = p.step.accidental === acc;
              return (
                <button
                  key={acc}
                  type="button"
                  className={cx(on && "on")}
                  aria-pressed={on}
                  aria-label={label}
                  onClick={() =>
                    onPitch({
                      ...p,
                      step: on
                        ? { degree: p.step.degree }
                        : { degree: p.step.degree, accidental: acc },
                    })
                  }
                >
                  {text}
                </button>
              );
            })}
          </div>
        </>
      )}
      {p.kind === "chromatic" && (
        <div className="kp-row chrom" role="group" aria-label="Chromatic note">
          {view.chromatic.map((name, semitones) => (
            <button
              key={semitones}
              type="button"
              className={cx(p.semitones === semitones && "on")}
              aria-pressed={p.semitones === semitones}
              onClick={() => onPitch({ ...p, semitones })}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="insp-steps">
        <span className="muted">Octave</span>
        <button
          type="button"
          className="chipbtn"
          aria-label="Octave down"
          disabled={view.octave <= -2}
          onClick={() => onPitch(withOctave(p, view.octave - 1))}
        >
          −
        </button>
        <output className="tnum">{view.octave > 0 ? `+${view.octave}` : view.octave}</output>
        <button
          type="button"
          className="chipbtn"
          aria-label="Octave up"
          disabled={view.octave >= 2}
          onClick={() => onPitch(withOctave(p, view.octave + 1))}
        >
          +
        </button>
      </div>
    </div>
  );
}
