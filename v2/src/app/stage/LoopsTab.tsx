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
 * The offset slider's range (ms); v1 found about 50 on a laptop and 350 on a phone.
 * Below 0 pads silence at the front, so a take that sounds early plays later.
 */
export const OFFSET_MIN_MS = -200;
export const OFFSET_MAX_MS = 500;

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
      <div className="fader">
        <span />
        <span>
          Loop offset<small>adjust by ear</small>
        </span>
        <input
          type="range"
          min={OFFSET_MIN_MS}
          max={OFFSET_MAX_MS}
          step={5}
          value={props.offsetMs}
          aria-label="Loop offset"
          onChange={(e) => props.onOffset(Number(e.target.value))}
        />
        <span className="muted tnum">{props.offsetMs} ms</span>
      </div>
      <p className="d-sub">
        Slide until your takes land on the beat. It applies to every take, including ones already
        recorded.
      </p>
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
