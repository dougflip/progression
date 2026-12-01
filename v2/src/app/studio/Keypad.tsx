/**
 * The numeral keypad for the selected chord: degrees (with each chord's name in the
 * key), qualities, ♭ ♯ /bass, bars, ⌫. It renders `keypadView` and reports presses;
 * the studio turns them into progression edits through the core.
 */

import type { KeypadKey, KeypadView } from "../../core/progression";
import { cx } from "../ui/controls";

export interface KeypadProps {
  view: KeypadView;
  /** "Chorus · chord 4 of 8" */
  where: string;
  /** Picking the slash chord's bass note. */
  onBass: boolean;
  canDelete: boolean;
  onPress: (key: KeypadKey) => void;
  onDelete: () => void;
  /** "⌨ Type instead" (a backing track's progression as text); omitted: not offered. */
  onType?: (() => void) | undefined;
  onClose: () => void;
  /** Show the 1 / 2 / 4 bars keys (a song's chords set their length in the inspector). */
  bars?: boolean | undefined;
  /** Why the last press wasn't used (the card says so too). */
  problem?: string | undefined;
}

export function Keypad(props: KeypadProps) {
  const { view, onPress } = props;
  const label = (n: number) => (n === 1 ? "1 bar" : `${n} bars`);
  return (
    <div className="keypad" role="group" aria-label="Chord keypad">
      <div className="kp-head">
        <span className="kp-where">
          {props.where} ·{" "}
          <b>
            {view.numeral} <span className="muted">{view.name}</span>
          </b>
          {props.onBass && <span className="ovr"> · pick the bass note</span>}
        </span>
        {props.onType && (
          <button type="button" className="chipbtn kp-small" onClick={props.onType}>
            ⌨ Type instead
          </button>
        )}
        <button type="button" className="chipbtn kp-small" onClick={props.onClose}>
          Close
        </button>
      </div>
      {props.problem && (
        // Not an alert: the card's copy of it is.
        <p className="sec-problem kp-problem">{props.problem}</p>
      )}
      <div className="kp-row" role="group" aria-label={props.onBass ? "Bass note" : "Degree"}>
        {view.degrees.map((d) => (
          <button
            key={d.degree}
            type="button"
            className={cx(d.on && "on")}
            aria-pressed={d.on}
            aria-label={`${d.numeral} ${d.name}`}
            onClick={() => onPress({ kind: "degree", degree: d.degree })}
          >
            {d.numeral}
            <small>{d.name}</small>
          </button>
        ))}
      </div>
      <div className="kp-row q" role="group" aria-label="Quality">
        {view.qualities.map((q) => (
          <button
            key={q.quality}
            type="button"
            className={cx(q.on && "on")}
            aria-pressed={q.on}
            onClick={() => onPress({ kind: "quality", quality: q.quality })}
          >
            {q.label}
          </button>
        ))}
      </div>
      <div className="kp-row q" role="group" aria-label="Change">
        <button
          type="button"
          className={cx(view.flat && "on")}
          aria-pressed={view.flat}
          aria-label="Flat"
          onClick={() => onPress({ kind: "accidental", accidental: -1 })}
        >
          ♭
        </button>
        <button
          type="button"
          className={cx(view.sharp && "on")}
          aria-pressed={view.sharp}
          aria-label="Sharp"
          onClick={() => onPress({ kind: "accidental", accidental: 1 })}
        >
          ♯
        </button>
        <button
          type="button"
          className={cx(view.slash && "on")}
          aria-pressed={view.slash}
          aria-label="Slash bass"
          onClick={() => onPress({ kind: "slash" })}
        >
          /bass
        </button>
        {(props.bars ?? true) &&
          view.bars.map((b) => (
            <button
              key={b.bars}
              type="button"
              className={cx(b.on && "on")}
              aria-pressed={b.on}
              onClick={() => onPress({ kind: "bars", bars: b.bars })}
            >
              {label(b.bars)}
            </button>
          ))}
        <button
          type="button"
          aria-label="Delete chord"
          disabled={!props.canDelete}
          onClick={props.onDelete}
        >
          ⌫
        </button>
      </div>
    </div>
  );
}
