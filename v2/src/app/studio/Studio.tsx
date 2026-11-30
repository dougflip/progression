/**
 * The studio (direction A's create view): where the open item is edited. The mini
 * player sits on top (■ ▶, what's playing, Done back to the stage); playback carries
 * on across both screens. Below it: the title (rename, or Keep for Scratch) and the
 * song row. It renders view data; every tap is a callback, so the app decides what
 * it does.
 */

import { useState } from "react";
import { soundName } from "../../core/sounds";
import type { NowView, SongRowView } from "../../core/view";
import { VOICING_LABELS } from "../../core/voicing";
import type { GroovePart } from "../../core/generate";
import type { Transport } from "../../model/runtime";
import type { Role } from "../../model/schema";
import { KeepForm } from "../library/KeepForm";

export interface StudioProps {
  title: string;
  /** Scratch is renamed by keeping it; a saved item is renamed in place. */
  itemKind: "scratch" | "saved";
  row: SongRowView;
  now: NowView;
  transport: Transport;
  /** ▶ is waiting for sounds to load. */
  loading: boolean;
  /** Why the library can't be saved, if it can't. */
  saveError?: string | undefined;
  /** Why Keep failed, if it did. */
  keepError?: string | undefined;
  onPlay: () => void;
  onStop: () => void;
  onDone: () => void;
  onRename: (title: string) => void;
  onKeep: (title: string) => void;
  onKey: () => void;
  onTempo: () => void;
  onGroove: (part: GroovePart) => void;
  onVoicing: () => void;
  onSound: (role: Extract<Role, "chords" | "bass">) => void;
}

export function Studio(props: StudioProps) {
  const { row } = props;
  return (
    <div className="studio">
      <MiniPlayer {...props} />
      <div className="st-body">
        {props.saveError && (
          <p className="banner" role="alert">
            {props.saveError}
          </p>
        )}
        {props.itemKind === "scratch" ? (
          <div className="st-scratch">
            <p className="d-sub">
              Scratch is for quick jams; a starter replaces it. Name it to keep it.
            </p>
            <KeepForm key={props.title} title={props.title} onKeep={props.onKeep} />
            {props.keepError && (
              <p className="banner" role="alert">
                {props.keepError}
              </p>
            )}
          </div>
        ) : (
          <TitleField key={props.title} title={props.title} onRename={props.onRename} />
        )}

        <div className="h2">
          Song <span className="muted">· sections without their own setting play these</span>
        </div>
        <div className="st-song">
          <button type="button" className="chipbtn" onClick={props.onKey}>
            Key {row.key}
          </button>
          <button type="button" className="chipbtn" aria-label="Tempo" onClick={props.onTempo}>
            ♩ {row.tempo}
          </button>
          {row.kind === "backingTrack" && (
            <>
              <button type="button" className="chipbtn" onClick={() => props.onGroove("drums")}>
                🥁 Drums · {row.grooves.drums.text} ▾
              </button>
              <button type="button" className="chipbtn" onClick={() => props.onGroove("bass")}>
                🎸 Bass · {row.grooves.bass.text} ▾
              </button>
            </>
          )}
          <button
            type="button"
            className="chipbtn"
            aria-label={`Voicing: ${VOICING_LABELS[row.voicing].name}`}
            onClick={props.onVoicing}
          >
            🎵 {VOICING_LABELS[row.voicing].name}
          </button>
          <button
            type="button"
            className="chipbtn"
            aria-label={`Chord sound: ${soundName(row.sounds.chords)}`}
            onClick={() => props.onSound("chords")}
          >
            🎹 {soundName(row.sounds.chords)}
          </button>
          <button
            type="button"
            className="chipbtn"
            aria-label={`Bass sound: ${soundName(row.sounds.bass)}`}
            onClick={() => props.onSound("bass")}
          >
            🎸 {soundName(row.sounds.bass)}
          </button>
        </div>

        <p className="d-sub">
          {row.kind === "backingTrack"
            ? "Editing sections, chords and the song order comes next."
            : "Sections and parts are edited in the composer, which comes later."}
        </p>
      </div>
    </div>
  );
}

function MiniPlayer(props: StudioProps) {
  const { transport, loading, now } = props;
  const busy = transport.status === "playing" || loading;
  const canStop = transport.status !== "stopped" || transport.cue !== undefined || loading;
  return (
    <div className="mini">
      <button
        type="button"
        className="ms"
        aria-label="Stop"
        title="Stop: back to the top"
        disabled={!canStop}
        onClick={props.onStop}
      >
        ■
      </button>
      <button
        type="button"
        className="mp"
        aria-label={busy ? "Pause" : "Play"}
        onClick={props.onPlay}
      >
        {busy ? "❚❚" : "▶"}
      </button>
      <div className="now" role="status">
        {loading ? (
          "Loading sounds…"
        ) : (
          <>
            {now.chord && <b>{now.chord}</b>} {now.section} · bar {now.bar}
            {now.next && ` → ${now.next}`}
          </>
        )}
      </div>
      <button type="button" className="done" onClick={props.onDone}>
        Done
      </button>
    </div>
  );
}

/** The item's name, renamed in place. Empty or blank text puts the old name back. */
function TitleField(props: { title: string; onRename: (title: string) => void }) {
  const [text, setText] = useState(props.title);
  const commit = () => {
    if (text.trim() && text !== props.title) props.onRename(text);
    else setText(props.title);
  };
  return (
    <input
      className="st-title"
      aria-label="Name"
      maxLength={80}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(props.title);
          e.currentTarget.blur();
        }
      }}
    />
  );
}
