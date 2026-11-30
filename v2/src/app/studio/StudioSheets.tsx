/**
 * Sheets opened from the studio's song row or a section card: tempo, voicing, a sound
 * per role, the groove picker (drums and bass, each a style × variant drawn small),
 * a song's meter (with a confirm when it cuts) and swing, and a section's "+ change"
 * menu. Each pick edits at once; while playing it's heard from the next bar. For a
 * section, a "Song default" row removes its own setting.
 */

import { useState } from "react";

import type { GroovePart } from "../../core/generate";
import { soundLabel } from "../../core/sounds";
import {
  meterChoices,
  meterText,
  sameMeter,
  SWING_PRESETS,
  swingText,
  type SectionCut,
} from "../../core/time";
import type { Groove } from "../../core/edit";
import type { GrooveOption } from "../../core/view";
import { VOICING_LABELS } from "../../core/voicing";
import { Bpm, Voicing, type Meter, type PatchRef, type Role, type Swing } from "../../model/schema";
import type { DeepReadonly } from "../../model/types";
import { cx, Sheet, Where } from "../ui/controls";
import type { SectionChange } from "./SectionCard";
import { barsCutText, barsProblemText, meterCutText } from "./messages";
import type { BarsChange } from "../../core/sectionEdit";

const NEXT_BAR = "While playing, the change starts at the next bar.";
const SONG_WIDE = "Song setting: sections without their own play this.";

/** A sheet opened for one section: its name, and the row that goes back to the song's value. */
export interface ForSection {
  name: string;
  /** The song's value as text: "♩ 100", "Rock simple". */
  songValue: string;
  /** The section plays the song's value now. */
  usesSong: boolean;
  onSongDefault: () => void;
}

const where = (sectionName: string | undefined) =>
  sectionName ? `Only “${sectionName}”. Other sections keep theirs.` : SONG_WIDE;

const titleFor = (title: string, section: ForSection | undefined) =>
  section ? `${title} · ${section.name}` : title;

/** "Song default (♩ 100)": on when the section plays the song's value; tap to go back to it. */
function SongDefaultRow({ section }: { section: ForSection | undefined }) {
  if (!section) return null;
  return (
    <button
      type="button"
      className={cx("row", section.usesSong && "on")}
      aria-pressed={section.usesSong}
      onClick={section.onSongDefault}
    >
      <b>Song default ({section.songValue})</b>
      <small>Play what the song plays</small>
    </button>
  );
}

const MIN_BPM = Bpm.minValue ?? 40;
const MAX_BPM = Bpm.maxValue ?? 220;
const clampBpm = (n: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)));

export function TempoSheet(props: {
  value: number;
  onChange: (bpm: number) => void;
  onClose: () => void;
  section?: ForSection | undefined;
}) {
  const { value, onChange, section } = props;
  const step = (d: number) => onChange(clampBpm(value + d));
  return (
    <Sheet title={titleFor("Tempo", section)} onClose={props.onClose}>
      {section && (
        <div className="list">
          <SongDefaultRow section={section} />
        </div>
      )}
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
      <Where>{where(section?.name)}</Where>
    </Sheet>
  );
}

export function VoicingSheet(props: {
  value: Voicing;
  onPick: (v: Voicing) => void;
  onClose: () => void;
  section?: ForSection | undefined;
}) {
  const { section } = props;
  const on = (v: Voicing) => !section?.usesSong && v === props.value;
  return (
    <Sheet title={titleFor("🎵 Voicing", section)} onClose={props.onClose}>
      <div className="list" role="group" aria-label="Voicing">
        <SongDefaultRow section={section} />
        {Voicing.options.map((v) => (
          <button
            key={v}
            type="button"
            className={cx("row", on(v) && "on")}
            aria-pressed={on(v)}
            onClick={() => props.onPick(v)}
          >
            <b>{VOICING_LABELS[v].name}</b>
            <small>{VOICING_LABELS[v].hint}</small>
          </button>
        ))}
      </div>
      <Where>{where(section?.name)}</Where>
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
  /** What can be picked: the built-ins, then a song's own sounds (`soundOptions`). */
  options: readonly DeepReadonly<PatchRef>[];
  onPick: (sound: DeepReadonly<PatchRef>) => void;
  onClose: () => void;
  section?: ForSection | undefined;
}) {
  const { section } = props;
  const on = (r: DeepReadonly<PatchRef>) =>
    !section?.usesSong && props.value.kind === r.kind && props.value.id === r.id;
  return (
    <Sheet title={titleFor(SOUND_TITLES[props.role], section)} onClose={props.onClose}>
      <div className="list" role="group" aria-label={SOUND_TITLES[props.role]}>
        <SongDefaultRow section={section} />
        {props.options.map((r) => (
          <button
            key={`${r.kind}-${r.id}`}
            type="button"
            className={cx("row", on(r) && "on")}
            aria-pressed={on(r)}
            onClick={() => props.onPick(r)}
          >
            <b>{soundLabel(r).name}</b>
            <small>{soundLabel(r).description}</small>
          </button>
        ))}
      </div>
      <p className="d-sub">Sampled sounds load the first time they play. {NEXT_BAR}</p>
      <Where>{where(section?.name)}</Where>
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
  /** The groove marked as picked (none: nothing is marked). */
  current: Groove | undefined;
  /** The sheet's title (default "Grooves"). */
  title?: string | undefined;
  /** What picking does, in place of where it's saved. */
  foot?: string | undefined;
  onPart: (part: GroovePart) => void;
  onPick: (groove: Groove) => void;
  onClose: () => void;
  section?: ForSection | undefined;
}

/** One tab per part; a grid of every style × variant, the current one marked. */
export function GroovePicker(props: GroovePickerProps) {
  const { part, current, section } = props;
  const isOn = (o: GrooveOption) =>
    !section?.usesSong &&
    current !== undefined &&
    o.style.id === current.style.id &&
    o.variant === current.variant;
  return (
    <Sheet title={props.title ?? titleFor("Grooves", section)} onClose={props.onClose}>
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
      {section && (
        <div className="list">
          <SongDefaultRow section={section} />
        </div>
      )}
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
      {props.foot ? <p className="d-sub">{props.foot}</p> : <Where>{where(section?.name)}</Where>}
    </Sheet>
  );
}

const CHANGES: Record<SectionChange, { label: string; hint: string }> = {
  tempo: { label: "♩ Tempo", hint: "A faster or slower section" },
  meter: { label: "Meter", hint: "Another time signature, like 3/4" },
  swing: { label: "Swing", hint: "Straight or swung eighths" },
  voicing: { label: "🎵 Voicing", hint: "How the chords move" },
  chords: { label: "🎹 Chord sound", hint: "Another sound for the chords" },
  bass: { label: "🎸 Bass sound", hint: "Another sound for the bass" },
};

/** A section's "+ change": the settings it doesn't set yet. Picking one opens its sheet. */
export function SectionChangeSheet(props: {
  name: string;
  options: readonly SectionChange[];
  /** A backing section's grooves are on its card. */
  grooves: boolean;
  onPick: (change: SectionChange) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={`Change · ${props.name}`} onClose={props.onClose}>
      <p className="d-sub">
        {props.grooves && "Drums and bass grooves are on the card. "}Pick what to change.
      </p>
      <div className="list" role="group" aria-label="Settings">
        {props.options.map((c) => (
          <button key={c} type="button" className="row" onClick={() => props.onPick(c)}>
            <b>{CHANGES[c].label}</b>
            <small>{CHANGES[c].hint}</small>
          </button>
        ))}
      </div>
      <Where>{where(props.name)}</Where>
    </Sheet>
  );
}

/** A meter to change to (`undefined`: the section's back to the song's) and what it cuts. */
interface PendingMeter {
  meter: Meter | undefined;
  text: string;
  cuts: SectionCut[];
}

/**
 * A song's meter, or a section's. Sections keep their bars; a meter with shorter bars
 * cuts what's past each bar's new end, so a pick that would cut asks first, naming
 * what goes.
 */
export function MeterSheet(props: {
  value: DeepReadonly<Meter>;
  /** What picking `meter` would cut (nothing: it's applied at once). */
  cutsFor: (meter: Meter | undefined) => SectionCut[];
  onPick: (meter: Meter | undefined) => void;
  onClose: () => void;
  section?: ForSection | undefined;
}) {
  const { section } = props;
  const [pending, setPending] = useState<PendingMeter>();
  const ask = (meter: Meter | undefined, text: string) => {
    const cuts = props.cutsFor(meter);
    if (cuts.length === 0) {
      setPending(undefined);
      props.onPick(meter);
    } else setPending({ meter, text, cuts });
  };
  const on = (m: Meter) => !section?.usesSong && sameMeter(m, props.value);
  return (
    <Sheet title={titleFor("Meter", section)} onClose={props.onClose}>
      {pending && (
        <div className="confirm" role="group" aria-label="Confirm meter">
          <span className="sp">{meterCutText(pending.text, pending.cuts)}</span>
          <button
            type="button"
            className="chipbtn danger"
            onClick={() => {
              props.onPick(pending.meter);
              setPending(undefined);
            }}
          >
            Change to {pending.text}
          </button>
          <button type="button" className="chipbtn" onClick={() => setPending(undefined)}>
            Cancel
          </button>
        </div>
      )}
      <div className="list" role="group" aria-label="Meter">
        <SongDefaultRow
          section={
            section && { ...section, onSongDefault: () => ask(undefined, section.songValue) }
          }
        />
      </div>
      <div className="meters" role="group" aria-label="Meters">
        {meterChoices(props.value).map((m) => (
          <button
            key={meterText(m)}
            type="button"
            className={cx("chipbtn", on(m) && "on")}
            aria-pressed={on(m)}
            onClick={() => ask(m, meterText(m))}
          >
            {meterText(m)}
          </button>
        ))}
      </div>
      <p className="d-sub">
        Sections keep their bars. Shorter bars drop what's past each bar's new end. {NEXT_BAR}
      </p>
      <Where>{where(section?.name)}</Where>
    </Sheet>
  );
}

/** A song's swing, or a section's: the presets, and a slider for any amount. */
export function SwingSheet(props: {
  value: Swing;
  onPick: (swing: Swing) => void;
  onClose: () => void;
  section?: ForSection | undefined;
}) {
  const { section } = props;
  const on = (amount: Swing) => !section?.usesSong && amount === props.value;
  return (
    <Sheet title={titleFor("Swing", section)} onClose={props.onClose}>
      <div className="list" role="group" aria-label="Swing">
        <SongDefaultRow section={section} />
        {SWING_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            className={cx("row", on(p.amount) && "on")}
            aria-pressed={on(p.amount)}
            onClick={() => props.onPick(p.amount)}
          >
            <b>{p.name}</b>
            <small>{p.amount === 0 ? "Even eighths" : `${Math.round(p.amount * 100)}%`}</small>
          </button>
        ))}
      </div>
      <output className="tempo-val tnum" aria-live="polite">
        {swingText(props.value)}
      </output>
      <input
        type="range"
        className="tempo-range"
        aria-label="Swing amount"
        min={0}
        max={100}
        value={Math.round(props.value * 100)}
        onChange={(e) => props.onPick(Number(e.target.value) / 100)}
      />
      <p className="d-sub">Swing delays the off-beat eighths: 100% is a triplet feel. {NEXT_BAR}</p>
      <Where>{where(section?.name)}</Where>
    </Sheet>
  );
}

/** One of a section's settings in the editor's ⚙: what it plays, and whether it's its own. */
export interface SectionSettingRow {
  setting: SectionChange | "bars";
  value: string;
  own: boolean;
}

const ROW_LABELS: Record<SectionSettingRow["setting"], string> = {
  bars: "Bars",
  tempo: "♩ Tempo",
  meter: "Meter",
  swing: "Swing",
  voicing: "🎵 Voicing",
  chords: "🎹 Chord sound",
  bass: "🎸 Bass sound",
};

/** The section editor's ⚙: every setting of the section; each opens its sheet. */
export function SectionSettingsSheet(props: {
  name: string;
  rows: readonly SectionSettingRow[];
  onPick: (setting: SectionSettingRow["setting"]) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={`Settings · ${props.name}`} onClose={props.onClose}>
      <div className="list" role="group" aria-label="Settings">
        {props.rows.map((r) => (
          <button
            key={r.setting}
            type="button"
            className="row"
            onClick={() => props.onPick(r.setting)}
          >
            <b>{ROW_LABELS[r.setting]}</b>
            <small className={cx(r.own && "ovr")}>
              {r.value}
              {!r.own && r.setting !== "bars" && " · song"}
            </small>
          </button>
        ))}
      </div>
      <Where>{where(props.name)}</Where>
    </Sheet>
  );
}

/**
 * A section's bars. More adds empty bars at the end; fewer drops what's past the new
 * end, after a confirm naming it, and can't go below a recording's length.
 */
export function BarsSheet(props: {
  name: string;
  bars: number;
  /** What `bars` would do (nothing is applied). */
  tryBars: (bars: number) => BarsChange;
  onApply: (change: Extract<BarsChange, { ok: true }>) => void;
  onClose: () => void;
}) {
  const [pending, setPending] = useState<{ bars: number; text: string }>();
  const [problem, setProblem] = useState<string>();
  const ask = (bars: number) => {
    const r = props.tryBars(bars);
    setPending(undefined);
    if (!r.ok) return setProblem(barsProblemText(r.problem, props.name));
    setProblem(undefined);
    const cut = barsCutText(bars, r.cut, props.name);
    if (cut) setPending({ bars, text: cut });
    else props.onApply(r);
  };
  const confirm = () => {
    if (!pending) return;
    const r = props.tryBars(pending.bars);
    if (r.ok) props.onApply(r);
    setPending(undefined);
  };
  return (
    <Sheet title={`Bars · ${props.name}`} onClose={props.onClose}>
      {pending && (
        <div className="confirm" role="group" aria-label="Confirm bars">
          <span className="sp">{pending.text}</span>
          <button type="button" className="chipbtn danger" onClick={confirm}>
            Make it {pending.bars}
          </button>
          <button type="button" className="chipbtn" onClick={() => setPending(undefined)}>
            Cancel
          </button>
        </div>
      )}
      <div className="tempo">
        {[-4, -1].map((d) => (
          <button
            key={d}
            type="button"
            className="icon"
            aria-label={`${-d} fewer`}
            disabled={props.bars + d < 1}
            onClick={() => ask(props.bars + d)}
          >
            {d}
          </button>
        ))}
        <output className="tempo-val tnum" aria-live="polite">
          {props.bars} {props.bars === 1 ? "bar" : "bars"}
        </output>
        {[1, 4].map((d) => (
          <button
            key={d}
            type="button"
            className="icon"
            aria-label={`${d} more`}
            onClick={() => ask(props.bars + d)}
          >
            +{d}
          </button>
        ))}
      </div>
      {problem && (
        <p className="banner" role="alert">
          {problem}
        </p>
      )}
      <p className="d-sub">
        More bars are empty, at the end. Fewer bars drop what's past the new end. {NEXT_BAR}
      </p>
      <Where>{where(props.name)}</Where>
    </Sheet>
  );
}
