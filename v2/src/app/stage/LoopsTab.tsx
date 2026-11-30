/**
 * The ⚙ drawer's 🎙 Loops tab, for the section on stage: record a take over it, its
 * takes (on/off, name, level, delete, with warnings and load problems), and this
 * device's timing (loop offset, silence while recording). All state comes in as props.
 */

import { useState } from "react";
import type { TakeRowView } from "../../core/view";
import type { LooperState, RecordError } from "../../engine/looper";
import type { LoopTake, TakeId } from "../../model/schema";
import { assertNever } from "../../model/types";
import {
  problemText,
  recordErrorText,
  unavailableText,
  warningText,
  type LoopsAvailability,
} from "../loopsText";
import { cx, Switch, Where } from "../ui/controls";
import { NameField } from "../ui/NameField";

export type TakeChange = Partial<Pick<LoopTake, "name" | "gain" | "muted">>;

export interface LoopsTabProps {
  /** The section a recording would be over: on stage, or queued to be next. */
  section: { name: string; next: boolean };
  state: LooperState;
  /** The bar on stage (1-based) and the section's length: "bar 2 of 4" while recording. */
  bar: { now: number; of: number };
  availability: LoopsAvailability;
  error: RecordError | undefined;
  takes: TakeRowView[];
  offsetMs: number;
  silenceWhileRecording: boolean;
  /** Why the library can't be saved: a new take wouldn't be kept. */
  saveError: string | undefined;
  onRecord: () => void;
  onCancel: () => void;
  onTake: (id: TakeId, change: TakeChange) => void;
  onDelete: (id: TakeId) => void;
  onOffset: (ms: number) => void;
  onSilence: (on: boolean) => void;
}

/**
 * The loop offset's range (ms). v1 found about 50 on a laptop, 350 on a phone and over
 * 1000 on some devices; the limits only catch typos. Below 0 pads silence at the
 * front, so a take that sounds early plays later.
 */
export const OFFSET_MIN_MS = -1000;
export const OFFSET_MAX_MS = 5000;
/** The nudge buttons, in ms. */
const NUDGES = [-50, -10, 10, 50] as const;

export const clampOffset = (ms: number) =>
  Math.min(OFFSET_MAX_MS, Math.max(OFFSET_MIN_MS, Math.round(ms)));

/** Typed offset text → ms, clamped to the range; `invalid` if it isn't a number. */
export function offsetFromText(text: string): { kind: "ok"; ms: number } | { kind: "invalid" } {
  const t = text
    .trim()
    .replace(/\s*ms$/i, "")
    .replace("−", "-");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return { kind: "invalid" };
  return { kind: "ok", ms: clampOffset(Number(t)) };
}

export function LoopsTab(props: LoopsTabProps) {
  const { section, availability, takes } = props;
  return (
    <>
      <h4 className="d-h">
        {section.name} · {section.next ? "next on stage" : "the section on stage"}
      </h4>
      <RecordButton {...props} />
      <p className="d-sub">
        {availability.kind === "unavailable"
          ? unavailableText(availability.reason)
          : `Loops ${section.name} and records one pass from bar 1. Pause or stop cancels.`}
      </p>
      {props.error && (
        <p className="banner" role="alert">
          Recording failed. {recordErrorText(props.error)}
        </p>
      )}
      {props.saveError && (
        <p className="banner" role="alert">
          {props.saveError} New takes won't be kept until saving works again.
        </p>
      )}

      <h4 className="d-h">Takes · all play together</h4>
      {takes.length === 0 ? (
        <p className="d-sub">
          No takes on {section.name} yet. A take plays every time {section.name} plays.
        </p>
      ) : (
        takes.map((t) => (
          <TakeRow key={t.id} take={t} onTake={props.onTake} onDelete={props.onDelete} />
        ))
      )}

      <h4 className="d-h">Timing</h4>
      <OffsetField ms={props.offsetMs} onOffset={props.onOffset} />
      <Switch
        label="Silence while recording"
        hint="For recording without headphones"
        on={props.silenceWhileRecording}
        onChange={props.onSilence}
      />
      <Where>
        Recordings stay on this device. Shared links don't include them. Loops are off while cycling
        keys. Timing is for this device only.
      </Where>
    </>
  );
}

function RecordButton(props: LoopsTabProps) {
  const { state, section, bar } = props;
  switch (state.kind) {
    case "idle":
      return (
        <button
          type="button"
          className="rec"
          disabled={props.availability.kind !== "available"}
          onClick={props.onRecord}
        >
          ● Record over {section.name}
        </button>
      );
    case "arming":
      return (
        <button type="button" className="rec arming" onClick={props.onCancel}>
          Waiting for bar 1… · Cancel
        </button>
      );
    case "recording":
      return (
        <button type="button" className="rec on" onClick={props.onCancel}>
          ● Recording · bar {bar.now} of {bar.of} · Cancel
        </button>
      );
    case "saving":
      return (
        <button type="button" className="rec" disabled>
          Saving…
        </button>
      );
    default:
      return assertNever(state);
  }
}

/**
 * The loop offset: a number field (applied on Enter or leaving it) and nudge buttons.
 * Values are clamped to the range; text that isn't a number keeps the last good value.
 */
function OffsetField(props: { ms: number; onOffset: (ms: number) => void }) {
  const [text, setText] = useState(String(props.ms));
  const [invalid, setInvalid] = useState(false);
  // A nudge (or the bench) changed it: show the new value. Not a remount, so a tap on a
  // nudge button right after typing still lands on the same button.
  const [shown, setShown] = useState(props.ms);
  if (shown !== props.ms) {
    setShown(props.ms);
    setText(String(props.ms));
    setInvalid(false);
  }
  const commit = () => {
    const r = offsetFromText(text);
    if (r.kind === "invalid") return setInvalid(true);
    setInvalid(false);
    setText(String(r.ms));
    if (r.ms !== props.ms) props.onOffset(r.ms);
  };
  const nudge = (d: number) => props.onOffset(clampOffset(props.ms + d));
  const label = (d: number) => (d < 0 ? `−${-d}` : `+${d}`);
  return (
    <>
      <div className="offset">
        <span className="offset-name">
          Loop offset<small>adjust by ear</small>
        </span>
        <div className="offset-ctl" role="group" aria-label="Loop offset">
          {NUDGES.filter((d) => d < 0).map((d) => (
            <button
              key={d}
              type="button"
              className="chipbtn"
              aria-label={`${label(d)} ms`}
              disabled={props.ms <= OFFSET_MIN_MS}
              onClick={() => nudge(d)}
            >
              {label(d)}
            </button>
          ))}
          <input
            className="text tnum"
            inputMode="numeric"
            aria-label="Loop offset in ms"
            aria-invalid={invalid}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <span className="muted">ms</span>
          {NUDGES.filter((d) => d > 0).map((d) => (
            <button
              key={d}
              type="button"
              className="chipbtn"
              aria-label={`${label(d)} ms`}
              disabled={props.ms >= OFFSET_MAX_MS}
              onClick={() => nudge(d)}
            >
              {label(d)}
            </button>
          ))}
        </div>
      </div>
      {invalid ? (
        <p className="d-sub err" role="alert">
          “{text}” isn't a number of ms. Still using {props.ms} ms.
        </p>
      ) : (
        <p className="d-sub">
          Nudge until your takes land on the beat, or type a value ({OFFSET_MIN_MS} to{" "}
          {OFFSET_MAX_MS} ms). It applies to every take, including ones already recorded.
        </p>
      )}
    </>
  );
}

type RowMode = "view" | "rename" | "confirmDelete";

function TakeRow(props: {
  take: TakeRowView;
  onTake: (id: TakeId, change: TakeChange) => void;
  onDelete: (id: TakeId) => void;
}) {
  const { take } = props;
  const [mode, setMode] = useState<RowMode>("view");
  const { problem } = take;
  return (
    <>
      <div
        className={cx("take2", take.warnings.length > 0 && "warn", problem && "bad")}
        role="group"
        aria-label={take.name}
      >
        <div className="tk-row">
          <button
            type="button"
            role="switch"
            aria-checked={!take.muted}
            aria-label={`Play ${take.name}`}
            className="tk-sw"
            onClick={() => props.onTake(take.id, { muted: !take.muted })}
          >
            <span className={cx("sw", !take.muted && "on")}>
              <i />
            </span>
          </button>
          {mode === "rename" ? (
            <NameField
              label="Take name"
              name={take.name}
              onDone={(name) => {
                if (name !== undefined) props.onTake(take.id, { name: name.trim() });
                setMode("view");
              }}
            />
          ) : (
            <button
              type="button"
              className="tk-name"
              title="Rename"
              onClick={() => setMode("rename")}
            >
              {take.name}
            </button>
          )}
          <span className="muted">
            {take.bars} {take.bars === 1 ? "bar" : "bars"}
          </span>
          <span className="sp" />
          {problem ? (
            <button type="button" className="chipbtn" onClick={() => setMode("confirmDelete")}>
              Delete
            </button>
          ) : (
            <button
              type="button"
              className="x"
              aria-label={`Delete ${take.name}`}
              onClick={() => setMode("confirmDelete")}
            >
              ✕
            </button>
          )}
        </div>
        {problem && <p className="tk-warn">{problemText(problem)}</p>}
        {take.warnings.map((w) => (
          <p key={w.kind} className="tk-warn">
            {warningText(w)}
          </p>
        ))}
        {!problem && (
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(take.gain * 100)}
            aria-label={`${take.name} level`}
            onChange={(e) => props.onTake(take.id, { gain: Number(e.target.value) / 100 })}
          />
        )}
      </div>
      {mode === "confirmDelete" && (
        <div className="confirm" role="group" aria-label="Confirm delete">
          <span className="sp">Delete “{take.name}”? Its recording is lost.</span>
          <button type="button" className="chipbtn" onClick={() => setMode("view")}>
            Cancel
          </button>
          <button
            type="button"
            className="chipbtn danger"
            onClick={() => {
              setMode("view");
              props.onDelete(take.id);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </>
  );
}
