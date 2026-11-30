/**
 * Sheets opened from the studio's song row: tempo, voicing, a sound per role, and
 * the groove picker (drums and bass, each a style × variant drawn small). Each
 * pick edits the song at once; while playing it's heard from the next bar.
 */

import type { GroovePart } from "../../core/generate";
import { builtinSounds, SOUND_LABELS } from "../../core/sounds";
import type { Groove } from "../../core/edit";
import type { GrooveOption } from "../../core/view";
import { VOICING_LABELS } from "../../core/voicing";
import { Bpm, Voicing, type BuiltinPatchRef, type PatchRef, type Role } from "../../model/schema";
import type { DeepReadonly } from "../../model/types";
import { cx, Sheet, Where } from "../ui/controls";

const NEXT_BAR = "While playing, the change starts at the next bar.";
const SONG_WIDE = "Song setting: sections without their own play this.";

const MIN_BPM = Bpm.minValue ?? 40;
const MAX_BPM = Bpm.maxValue ?? 220;
const clampBpm = (n: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)));

export function TempoSheet(props: {
  value: number;
  onChange: (bpm: number) => void;
  onClose: () => void;
}) {
  const { value, onChange } = props;
  const step = (d: number) => onChange(clampBpm(value + d));
  return (
    <Sheet title="Tempo" onClose={props.onClose}>
      <div className="tempo">
        <button type="button" className="icon" aria-label="Slower by 5" onClick={() => step(-5)}>
          −5
        </button>
        <button type="button" className="icon" aria-label="Slower by 1" onClick={() => step(-1)}>
          −1
        </button>
        <output className="tempo-val tnum" aria-live="polite">
          ♩ {value}
        </output>
        <button type="button" className="icon" aria-label="Faster by 1" onClick={() => step(1)}>
          +1
        </button>
        <button type="button" className="icon" aria-label="Faster by 5" onClick={() => step(5)}>
          +5
        </button>
      </div>
      <input
        type="range"
        className="tempo-range"
        aria-label="Tempo"
        min={MIN_BPM}
        max={MAX_BPM}
        value={value}
        onChange={(e) => onChange(clampBpm(Number(e.target.value)))}
      />
      <p className="d-sub">
        Beats per minute, {MIN_BPM}–{MAX_BPM}. {NEXT_BAR}
      </p>
      <Where>{SONG_WIDE}</Where>
    </Sheet>
  );
}

export function VoicingSheet(props: {
  value: Voicing;
  onPick: (v: Voicing) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="🎵 Voicing" onClose={props.onClose}>
      <div className="list" role="group" aria-label="Voicing">
        {Voicing.options.map((v) => (
          <button
            key={v}
            type="button"
            className={cx("row", v === props.value && "on")}
            aria-pressed={v === props.value}
            onClick={() => props.onPick(v)}
          >
            <b>{VOICING_LABELS[v].name}</b>
            <small>{VOICING_LABELS[v].hint}</small>
          </button>
        ))}
      </div>
      <Where>{SONG_WIDE}</Where>
    </Sheet>
  );
}

const SOUND_TITLES: Record<Extract<Role, "chords" | "bass">, string> = {
  chords: "🎹 Chord sound",
  bass: "🎸 Bass sound",
};

export function SoundSheet(props: {
  role: Extract<Role, "chords" | "bass">;
  value: DeepReadonly<PatchRef>;
  onPick: (sound: BuiltinPatchRef) => void;
  onClose: () => void;
}) {
  const on = (r: BuiltinPatchRef) => props.value.kind === "builtin" && props.value.id === r.id;
  return (
    <Sheet title={SOUND_TITLES[props.role]} onClose={props.onClose}>
      <div className="list" role="group" aria-label={SOUND_TITLES[props.role]}>
        {builtinSounds(props.role).map((r) => (
          <button
            key={r.id}
            type="button"
            className={cx("row", on(r) && "on")}
            aria-pressed={on(r)}
            onClick={() => props.onPick(r)}
          >
            <b>{SOUND_LABELS[r.id].name}</b>
            <small>{SOUND_LABELS[r.id].description}</small>
          </button>
        ))}
      </div>
      <p className="d-sub">Sampled sounds load the first time they play. {NEXT_BAR}</p>
      <Where>{SONG_WIDE}</Where>
    </Sheet>
  );
}

const PART_TABS: readonly (readonly [GroovePart, string])[] = [
  ["drums", "🥁 Drums"],
  ["bass", "🎸 Bass"],
];

export interface GroovePickerProps {
  part: GroovePart;
  options: readonly GrooveOption[];
  current: Groove;
  onPart: (part: GroovePart) => void;
  onPick: (groove: Groove) => void;
  onClose: () => void;
}

/** One tab per part; a grid of every style × variant, the current one marked. */
export function GroovePicker(props: GroovePickerProps) {
  const { part, current } = props;
  const isOn = (o: GrooveOption) =>
    o.style.id === current.style.id && o.variant === current.variant;
  return (
    <Sheet title="Grooves" onClose={props.onClose}>
      <div className="d-tabs" role="tablist" aria-label="Part">
        {PART_TABS.map(([p, text]) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={p === part}
            className={cx("chipbtn", p === part && "on")}
            onClick={() => props.onPart(p)}
          >
            {text}
          </button>
        ))}
      </div>
      <div
        className="pgrid"
        role="group"
        aria-label={part === "drums" ? "Drum grooves" : "Bass grooves"}
      >
        {props.options.map((o) => (
          <button
            key={`${o.style.id}-${o.variant}`}
            type="button"
            className={cx("preset", isOn(o) && "on")}
            aria-pressed={isOn(o)}
            aria-label={`${o.name} ${o.variantName.toLowerCase()}`}
            onClick={() => props.onPick({ style: o.style, variant: o.variant })}
          >
            <span className="pn">
              {o.name}
              <small>{o.variantName}</small>
            </span>
            {o.rows.map((r) => (
              <span
                key={r.label}
                className={cx("mini-grid", part === "bass" && "bass")}
                title={r.label}
              >
                {r.steps.map((hit, i) => (
                  <i key={i} className={cx(hit && "h", i % 4 === 0 && "beat")} />
                ))}
              </span>
            ))}
          </button>
        ))}
      </div>
      <p className="d-sub">
        {part === "drums"
          ? "Each drawing is one bar: cymbals, snare, kick."
          : "Each drawing is one bar: the line over a major chord, then a minor one."}{" "}
        {NEXT_BAR} Pick while playing to hear it.
      </p>
      <Where>{SONG_WIDE}</Where>
    </Sheet>
  );
}
