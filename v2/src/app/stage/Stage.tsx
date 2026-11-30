/**
 * The stage (direction A's play view): what's playing, big. The title, the key,
 * the section's chord tiles, the beat, the SONG road (🎙 on sections with takes), the
 * KEY strip while cycling, and the dock (⚙, ■, ▶/❚❚, ↗). While the looper is armed or
 * recording a marker says so; while looping one section a chip leads back to the song. It renders view data and engine state; every tap is
 * a callback, so the app decides what it does.
 */

import type { ChipView, PlayerView, SectionSettings } from "../../core/view";
import { STYLE_LABELS } from "../../core/styles";
import type { Transport } from "../../model/runtime";
import type { Cycle } from "../../model/schema";
import type { DeepReadonly } from "../../model/types";
import type { NoticeView } from "../library/messages";
import { chipBarIndex, roadFill, tileSpan } from "../player/derive";
import { cx } from "../ui/controls";
import { useKeepInView } from "../ui/useKeepInView";

export interface StageProps {
  view: PlayerView;
  transport: Transport;
  cycle: DeepReadonly<Cycle>;
  /** Engine state: the sounding beat and chord while playing. */
  beat: number | undefined;
  activeChord: number | undefined;
  /** ▶ is waiting for sounds to load. */
  loading: boolean;
  /** The last playback error, if any. */
  error: string | undefined;
  /** Chips outlined as "going here instead" (a queued chord jump, or where ▶ resumes). */
  cued: ReadonlySet<number>;
  onTitle: () => void;
  onKey: () => void;
  onChip: (chip: ChipView) => void;
  onSection: (arrIdx: number) => void;
  onKeyLap: (lap: number) => void;
  onSettings: () => void;
  onPlay: () => void;
  onStop: () => void;
  onShare: () => void;
  /** Opens the studio (✎). */
  onEdit: () => void;
  /** Why the library can't be saved, if it can't. */
  saveError?: string | undefined;
  /** A one-time message (a shared link opened, an import, a reset library). */
  notice?: NoticeView | undefined;
  onDismissNotice?: () => void;
  /** The looper, while it's armed or recording (shown with the drawer closed). */
  recording?: StageRecording | undefined;
  /** Opens the ⚙ Loops tab (the recording marker). */
  onLoops?: () => void;
  /** Looping one section (after recording): leave the loop and play the song. */
  onUnloop?: () => void;
}

export type StageRecording =
  | { kind: "arming" }
  | { kind: "recording"; bar: number; of: number }
  | { kind: "saving" };

export function Stage(props: StageProps) {
  const { view, transport, loading, error } = props;
  const playing = transport.status === "playing";
  const busy = playing || loading;
  const canStop = transport.status !== "stopped" || transport.cue !== undefined || loading;
  const status = statusText(transport, loading);
  return (
    <div className="stage">
      <div className="s-top">
        <button
          type="button"
          className="s-title"
          aria-label={`${view.title}: open the library`}
          onClick={props.onTitle}
        >
          {view.title} ▾
          <Meta settings={view.settings} />
        </button>
        <span className="sp" />
        {props.recording && (
          <button type="button" className="rec-mark" role="status" onClick={props.onLoops}>
            {recordingText(props.recording)}
          </button>
        )}
        <button
          type="button"
          className="icon"
          aria-label="Edit"
          title="Edit: the studio"
          onClick={props.onEdit}
        >
          ✎
        </button>
      </div>

      {props.saveError && (
        <p className="banner" role="alert">
          {props.saveError}
        </p>
      )}

      {props.notice && <Notice notice={props.notice} onDismiss={props.onDismissNotice} />}
      {error !== undefined && (
        <p className="banner" role="alert">
          {transport.status === "paused"
            ? `Playback paused: ${error}. ▶ carries on from here.`
            : `Couldn't play: ${error}`}
        </p>
      )}

      <div className="s-main">
        <div className="status">
          <span role="status">{status && <span className="status-chip">{status}</span>}</span>
          {view.arrIdx === undefined && !props.recording && props.onUnloop && (
            <button type="button" className="chipbtn loop-chip" onClick={props.onUnloop}>
              🔁 Looping {view.section.name} · Back to the song
            </button>
          )}
        </div>
        <KeyRow {...props} />
        <Tiles {...props} />
        <div className="s-beats" aria-hidden>
          {Array.from({ length: view.meter.beatsPerBar }, (_, i) => (
            <i key={i} className={cx(playing && i === props.beat && "on")} />
          ))}
        </div>
      </div>

      <Road {...props} />
      <KeyStrip {...props} />

      <div className="s-dock">
        <div className="grp">
          <button
            type="button"
            className={cx("icon", props.cycle.kind !== "none" && "lit")}
            aria-label="Settings"
            title="Settings: practice, mix, loops, app"
            onClick={props.onSettings}
          >
            ⚙
          </button>
        </div>
        <div className="transport">
          <button
            type="button"
            className="stopbtn"
            aria-label="Stop"
            title="Stop: back to the top"
            disabled={!canStop}
            onClick={props.onStop}
          >
            ■
          </button>
          <button
            type="button"
            className="playbtn"
            aria-label={busy ? "Pause" : "Play"}
            onClick={props.onPlay}
          >
            {busy ? "❚❚" : "▶"}
          </button>
        </div>
        <div className="grp r">
          <button
            type="button"
            className="icon"
            aria-label="Share"
            title="Share a link to this"
            onClick={props.onShare}
          >
            ↗
          </button>
        </div>
      </div>
    </div>
  );
}

export function Notice(props: { notice: NoticeView; onDismiss: (() => void) | undefined }) {
  const { tone, text, errors } = props.notice;
  return (
    <div
      className={cx("banner", tone === "info" && "info")}
      role={tone === "error" ? "alert" : "status"}
    >
      <span>{text}</span>
      {errors.length > 0 && (
        <ul className="errs">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {props.onDismiss && (
        <button type="button" className="chipbtn" onClick={props.onDismiss}>
          OK
        </button>
      )}
    </div>
  );
}

function recordingText(r: StageRecording): string {
  switch (r.kind) {
    case "arming":
      return "● Recording starts at bar 1";
    case "recording":
      return `● Recording · bar ${r.bar} of ${r.of}`;
    case "saving":
      return "● Saving the take…";
  }
}

function statusText(transport: Transport, loading: boolean): string | undefined {
  if (loading) return "Loading sounds…";
  switch (transport.status) {
    case "playing":
      return undefined;
    case "paused":
      return "Paused · ▶ resumes at the dashed chord";
    case "stopped":
      return transport.cue ? "▶ starts at the dashed chord" : undefined;
  }
}

/**
 * ♩ tempo · style (backing) or meter (song), for the section on stage. Overrides are marked.
 * A backing track whose drums and bass use different styles shows both: "Rock / Funk".
 */
function Meta({ settings }: { settings: SectionSettings }) {
  const tempo = settings.tempo;
  const mark = (from: "song" | "section") => cx(from === "section" && "ovr");
  return (
    <span className="s-meta">
      <span className={mark(tempo.from)}>♩ {tempo.value}</span> · <MetaSecond settings={settings} />
    </span>
  );
}

function MetaSecond({ settings }: { settings: SectionSettings }) {
  const mark = (from: "song" | "section") => cx(from === "section" && "ovr");
  switch (settings.kind) {
    case "song": {
      const { value, from } = settings.meter;
      return <span className={mark(from)}>{`${value.beatsPerBar}/${value.beatUnit}`}</span>;
    }
    case "backingTrack": {
      const { drumsStyle: d, bassStyle: b } = settings;
      if (d.value.id === b.value.id) {
        const from = d.from === "section" || b.from === "section" ? "section" : "song";
        return <span className={mark(from)}>{STYLE_LABELS[d.value.id]}</span>;
      }
      return (
        <>
          <span className={mark(d.from)} title="Drums">
            {STYLE_LABELS[d.value.id]}
          </span>
          {" / "}
          <span className={mark(b.from)} title="Bass">
            {STYLE_LABELS[b.value.id]}
          </span>
        </>
      );
    }
  }
}

/** Tap the key to change it. While cycling it shows the lap's key (the KEY strip says the rest). */
function KeyRow({ view, cycle, onKey }: StageProps) {
  return (
    <div className="keyrow">
      Key of{" "}
      {cycle.kind === "none" ? (
        <button type="button" className="keyval tap" aria-label="Change key" onClick={onKey}>
          {view.key}
        </button>
      ) : (
        <span className="keyval">{view.key}</span>
      )}
    </div>
  );
}

function Tiles({ view, transport, activeChord, cued, onChip }: StageProps) {
  const playing = transport.status === "playing";
  if (view.chips.length === 0) return <p className="muted center">No chords in this section.</p>;
  return (
    <div className="prog">
      {view.chips.map((chip) => {
        const active = playing && chip.chordIndex === activeChord;
        const past = playing && activeChord !== undefined && chip.chordIndex < activeChord;
        const span = tileSpan(chip, view.barLength);
        const barIdx = chipBarIndex(chip, view.section.bar);
        return (
          <button
            key={chip.chordIndex}
            type="button"
            className={cx(
              "tile",
              active && "cur",
              past && "past",
              cued.has(chip.chordIndex) && "jump",
            )}
            style={{ gridColumn: `span ${span}`, ["--len" as string]: chip.name.length }}
            aria-label={`${chip.numeral}, ${chip.name}`}
            aria-current={active || undefined}
            title="Jump here at the next bar"
            onClick={() => onChip(chip)}
          >
            <span className="n">{chip.numeral}</span>
            <span className="c">{chip.name}</span>
            {chip.bars.length > 1 && (
              <span className="bars">
                {chip.bars.map((b, i) => (
                  <i key={b} className={cx(active && i === barIdx && "on")} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Road({ view, transport, beat, cycle, onSection }: StageProps) {
  // Nothing to choose between with one entry, or while looping one section.
  const ref = useKeepInView(view.arrIdx);
  if (view.arrIdx === undefined || view.arrangement.length < 2) return null;
  const fill = roadFill(transport, view, beat);
  const showing = transport.status !== "stopped" || transport.cue !== undefined;
  const queued =
    transport.status === "playing" && transport.jump?.kind === "section"
      ? transport.jump.arrIdx
      : undefined;
  return (
    <div className="strip">
      <span className="strip-lbl">Song</span>
      <div className="s-road" ref={ref}>
        {view.arrangement.map((e, i) => (
          <button
            key={e.arrIdx}
            type="button"
            style={{ flexGrow: e.bars }}
            className={cx(showing && e.arrIdx === view.arrIdx && "cur", e.arrIdx === queued && "q")}
            aria-label={`${e.name}, ${e.bars} bars${e.loops ? ", with loops" : ""}`}
            aria-current={(showing && e.arrIdx === view.arrIdx) || undefined}
            title="Play this section next"
            onClick={() => onSection(e.arrIdx)}
          >
            <span
              className="fill"
              style={{ width: `${fill[i]! * 100}%`, background: `var(--sec-${e.color})` }}
            />
            <span className="swatch" style={{ background: `var(--sec-${e.color})` }} />
            <span className="lbl">
              {e.loops && (
                <span
                  className={cx("mic", cycle.kind !== "none" && "off")}
                  title={cycle.kind !== "none" ? "Loops are off while cycling keys" : "Has loops"}
                >
                  🎙
                </span>
              )}
              {e.name}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function KeyStrip({ view, transport, onKeyLap }: StageProps) {
  const showing = transport.status !== "stopped" || transport.cue !== undefined;
  const ref = useKeepInView(view.keys.length > 1 ? view.lap : undefined);
  if (view.keys.length < 2) return null;
  const queued = transport.status === "playing" ? transport.keyJump : undefined;
  return (
    <div className="strip">
      <span className="strip-lbl">Key</span>
      <div className="keystrip" ref={ref}>
        {view.keys.map((k, lap) => {
          const cur = showing && lap === view.lap;
          return (
            <button
              key={lap}
              type="button"
              className={cx(cur && "cur", lap === queued && "q")}
              aria-current={cur || undefined}
              title={cur ? "Repeat this key next" : "Play this key next"}
              onClick={() => onKeyLap(lap)}
            >
              {k}
            </button>
          );
        })}
      </div>
    </div>
  );
}
