/**
 * The section editor's inspector for the selection: a chord (name, place, length,
 * ◀ ▶ − +, the keypad without bars, Delete) or a bass note (pitch kind and value,
 * octave, ◀ ▶ − +, Delete); a hint when nothing is selected. Each step's target comes
 * from the core's inspector view; the edits are the core's.
 */

import {
  GRIDS,
  chordInspector,
  noteInspector,
  type GridKind,
  type NoteInspectorView,
} from "../../core/grid";
import { keypadPress, keypadView, type KeypadKey } from "../../core/progression";
import {
  deleteChord,
  deleteNote,
  moveChord,
  moveNote,
  pitchOfKind,
  resizeChord,
  resizeNote,
  setChord,
  setNotePitch,
  withOctave,
  type EditProblem,
  type PitchKind,
} from "../../core/sectionEdit";
import type { ChordTone, Pitch, Song } from "../../model/schema";
import { cx } from "../ui/controls";
import { Keypad } from "./Keypad";
import type { SectionEditorProps, Selection } from "./SectionEditor";

const CHORD_TONES: readonly ChordTone[] = [1, 3, 5, 7, 9, 11, 13];

const PITCH_KINDS: readonly (readonly [PitchKind, string])[] = [
  ["chordTone", "Chord tone"],
  ["scaleDegree", "Scale degree"],
  ["chromatic", "Chromatic"],
];

/** What an edit made: the new song (and where the edited event is now), or why not. */
type Outcome = { ok: true; song: Song; index?: number } | { ok: false; problem: EditProblem };

/** The inspector for the selection (a hint when nothing is selected). */
export function Inspector(
  props: Pick<SectionEditorProps, "song" | "sectionId" | "keyName" | "onEdit"> & {
    sel: Selection | undefined;
    grid: GridKind;
    /** The section's name, for the keypad's heading. */
    name: string;
    onSelect: (sel: Selection | undefined) => void;
    /** An edit that couldn't be made (the editor shows why). */
    onProblem: (problem: EditProblem) => void;
  },
) {
  const { song, sectionId: id, sel, keyName, grid, onSelect } = props;
  /** Applies an edit's outcome; a moved event stays selected where it is now. */
  const apply = (r: Outcome, reselect?: (index: number) => Selection) => {
    if (!r.ok) return props.onProblem(r.problem);
    props.onEdit(r.song);
    if (reselect && r.index !== undefined) onSelect(reselect(r.index));
  };

  if (sel?.kind === "chord") {
    const view = chordInspector(song, id, sel.index, keyName, grid);
    if (view) {
      const { steps } = view;
      const onPress = (key: KeypadKey) => {
        const next = keypadPress({ chord: view.harmony, target: sel.target }, key);
        const { bars: _bars, ...h } = next.chord;
        props.onEdit(setChord(song, id, sel.index, h));
        onSelect({ ...sel, target: next.target });
      };
      const onDelete = () => {
        onSelect(undefined);
        props.onEdit(deleteChord(song, id, sel.index));
      };
      return (
        <div className="insp" role="group" aria-label="Chord">
          <div className="sec-head">
            <b>{view.name}</b>
            <span className="muted">
              {view.numeral} · {view.place} · {view.length}
            </span>
            <button type="button" className="chipbtn" onClick={onDelete}>
              Delete
            </button>
          </div>
          <Steps
            label="Start"
            earlier={step(steps.earlier, (t) => apply(moveChord(song, id, sel.index, t)))}
            later={step(steps.later, (t) => apply(moveChord(song, id, sel.index, t)))}
            shorter={step(steps.shorter, (d) => apply(resizeChord(song, id, sel.index, d)))}
            longer={step(steps.longer, (d) => apply(resizeChord(song, id, sel.index, d)))}
            grid={grid}
          />
          <Keypad
            view={keypadView({ chord: view.harmony, target: sel.target }, keyName, 1)}
            where={`${props.name} · ${view.place}`}
            onBass={sel.target === "bass"}
            canDelete
            bars={false}
            onPress={onPress}
            onDelete={onDelete}
            onClose={() => onSelect(undefined)}
          />
        </div>
      );
    }
  }

  if (sel?.kind === "note") {
    const view = noteInspector(song, id, sel.index, keyName, grid);
    if (view) {
      const { steps } = view;
      const pitch = (p: Pitch) => props.onEdit(setNotePitch(song, id, sel.index, p));
      const move = (start: number) =>
        apply(moveNote(song, id, sel.index, start), (index) => ({ kind: "note", index }));
      const resize = (duration: number) => apply(resizeNote(song, id, sel.index, duration));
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
            earlier={step(steps.earlier, move)}
            later={step(steps.later, move)}
            shorter={step(steps.shorter, resize)}
            longer={step(steps.longer, resize)}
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

/** A step's action, when it has a target. */
const step = (target: number | undefined, go: (t: number) => void) =>
  target === undefined ? undefined : () => go(target);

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
      <span className="insp-grp">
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
      </span>
      <span className="insp-grp">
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
      </span>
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
