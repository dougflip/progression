/**
 * The studio (direction A's create view): where the open item is edited. The mini
 * player sits on top (■ ▶, what's playing, Done back to the stage); playback carries
 * on across both screens. Below it: the title (rename, or Keep for Scratch), the song
 * row, the sections and the song order (and, for a backing track, the keypad and
 * Open in composer).
 * It renders view data; doc edits are callbacks, so the app decides what they do.
 * The keypad's selection and typed drafts are the studio's own (not saved).
 */

import { useEffect, useRef, useState } from "react";
import type { ProgressionProblem } from "../../core/edit";
import type { GroovePart } from "../../core/generate";
import {
  applyKeypad,
  deleteToken,
  insertToken,
  keypadPress,
  keypadView,
  NEW_CHORD,
  tokenChord,
  type KeypadKey,
  type KeypadTarget,
} from "../../core/progression";
import { soundName } from "../../core/sounds";
import type { NowView, OrderGroupView, SectionCardView, SongRowView } from "../../core/view";
import { meterText, swingText } from "../../core/time";
import { VOICING_LABELS } from "../../core/voicing";
import type { Transport } from "../../model/runtime";
import type { KeyName, Role, SectionId } from "../../model/schema";
import { KeepForm } from "../library/KeepForm";
import type { NoticeView } from "../library/messages";
import { Notice } from "../stage/Stage";
import { cx } from "../ui/controls";
import { Keypad } from "./Keypad";
import { progressionProblemText } from "./messages";
import { SectionCard, type SectionSetting } from "./SectionCard";
import { SongOrder } from "./SongOrder";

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
  /** A song's meter and swing. */
  onMeter: () => void;
  onSwing: () => void;
  sections: SectionsProps;
  notice?: NoticeView | undefined;
  onDismissNotice?: () => void;
}

export interface SectionsProps {
  cards: SectionCardView[];
  order: OrderGroupView[];
  /** The key chord names are shown in (the lap's key while cycling). */
  keyName: KeyName;
  /** The chord sounding now (the engine's), lit on its card. */
  sounding: { sectionId: SectionId; chordIndex: number } | undefined;
  onSetting: (id: SectionId, setting: SectionSetting) => void;
  onRename: (id: SectionId, name: string) => void;
  onDuplicate: (id: SectionId) => void;
  onDelete: (id: SectionId) => void;
  onAdd: () => void;
  onMove: (group: number, direction: -1 | 1) => void;
  onCount: (group: number, count: number) => void;
  onAppend: (id: SectionId) => void;
  /** Why a section action (Duplicate, Open in composer) failed, if one did. */
  error?: string | undefined;
  /** A song section's card opens the section editor. */
  onOpen?: ((id: SectionId) => void) | undefined;
  /** What only a backing track has: chords edited on its cards, and Open in composer. */
  backing: BackingSectionsProps | undefined;
}

export interface BackingSectionsProps {
  /** Sets a progression; returns why it can't, and then nothing changed. */
  onProgression: (id: SectionId, text: string) => ProgressionProblem | undefined;
  onOpenComposer: () => void;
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
        {props.notice && <Notice notice={props.notice} onDismiss={props.onDismissNotice} />}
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
          {row.kind === "song" && (
            <>
              <button
                type="button"
                className="chipbtn"
                aria-label={`Meter ${meterText(row.meter)}`}
                onClick={props.onMeter}
              >
                {meterText(row.meter)}
              </button>
              <button type="button" className="chipbtn" onClick={props.onSwing}>
                {swingText(row.swing)}
              </button>
            </>
          )}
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

        <Sections {...props.sections} />
      </div>
    </div>
  );
}

type BackingCard = Extract<SectionCardView, { kind: "backingTrack" }>;
const backingCards = (cards: readonly SectionCardView[]): BackingCard[] =>
  cards.filter((c): c is BackingCard => c.kind === "backingTrack");

/** The keypad's chord: a token on a card, and which step its keys change. */
interface Selection {
  sectionId: SectionId;
  index: number;
  target: KeypadTarget;
}

function Sections(props: SectionsProps) {
  const { cards } = props;
  const [sel, setSel] = useState<Selection>();
  /** Progressions being typed, by section (present = shown as text). */
  const [texts, setTexts] = useState<Partial<Record<SectionId, string>>>({});
  const [problems, setProblems] = useState<Partial<Record<SectionId, ProgressionProblem>>>({});

  const { backing } = props;

  const setProblem = (id: SectionId, problem: ProgressionProblem | undefined) =>
    setProblems((p) => ({ ...p, [id]: problem }));
  /** Sets a progression; a problem is shown on its card. True if it was used. */
  const commit = (id: SectionId, text: string): boolean => {
    if (!backing) return false;
    const problem = backing.onProgression(id, text);
    setProblem(id, problem);
    return problem === undefined;
  };

  // The selection, if its card and token still exist (backing cards only).
  const selCard = sel && backingCards(cards).find((c) => c.id === sel.sectionId);
  const selChord = sel && selCard && tokenChord(selCard.progression, sel.index);
  const active = sel && selCard && selChord ? { sel, card: selCard, chord: selChord } : undefined;
  const dock = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  useEffect(() => keepAboveDock(main.current, dock.current), [sel?.sectionId, sel?.index]);

  const onPress = (key: KeypadKey) => {
    if (!active) return;
    const { sel, card, chord } = active;
    const next = keypadPress({ chord, target: sel.target }, key);
    const text = applyKeypad(card.progression, sel.index, next.chord, card.barsPerChord);
    if (text !== card.progression) commit(card.id, text);
    setSel({ ...sel, target: next.target });
  };
  const onDeleteChord = () => {
    if (!active || active.card.tokens.length < 2) return;
    const { sel, card } = active;
    if (commit(card.id, deleteToken(card.progression, sel.index)))
      setSel({ ...sel, index: Math.max(0, sel.index - 1), target: "root" });
  };
  const onAddToken = (card: BackingCard) => {
    const at = sel?.sectionId === card.id ? sel.index + 1 : card.tokens.length;
    if (commit(card.id, insertToken(card.progression, at, NEW_CHORD)))
      setSel({ sectionId: card.id, index: at, target: "root" });
  };
  const typeInstead = (card: BackingCard) => {
    setSel(undefined);
    setTexts((t) => ({ ...t, [card.id]: card.progression }));
  };
  const onText = (card: BackingCard, text: string) => {
    setTexts((t) => ({ ...t, [card.id]: text }));
    commit(card.id, text);
  };
  const onTextDone = (card: BackingCard) => {
    // A draft that doesn't parse stays on the card with its problem.
    if (problems[card.id]) return;
    setTexts(({ [card.id]: _done, ...rest }) => rest as typeof texts);
  };

  return (
    <div className={cx("st-sections", !backing && "no-dock")}>
      <div className="st-main" ref={main}>
        <div className="h2">Sections</div>
        {props.onOpen && (
          <p className="d-sub">Tap a section to edit its chords, drums and bass note by note.</p>
        )}
        {cards.map((card) => {
          const problem = problems[card.id];
          return (
            <SectionCard
              key={card.id}
              card={card}
              selected={active?.sel.sectionId === card.id ? active.sel.index : undefined}
              sounding={
                props.sounding?.sectionId === card.id ? props.sounding.chordIndex : undefined
              }
              text={texts[card.id]}
              problem={problem && progressionProblemText(problem)}
              last={cards.length === 1}
              onToken={(index) =>
                card.kind === "backingTrack" &&
                setSel(
                  active?.sel.sectionId === card.id && active.sel.index === index
                    ? undefined
                    : { sectionId: card.id, index, target: "root" },
                )
              }
              onAddToken={() => card.kind === "backingTrack" && onAddToken(card)}
              onText={(text) => card.kind === "backingTrack" && onText(card, text)}
              onTextDone={() => card.kind === "backingTrack" && onTextDone(card)}
              onSetting={(setting) => props.onSetting(card.id, setting)}
              onRename={(name) => props.onRename(card.id, name)}
              onDuplicate={() => props.onDuplicate(card.id)}
              onOpen={props.onOpen && (() => props.onOpen?.(card.id))}
              onDelete={() => {
                if (sel?.sectionId === card.id) setSel(undefined);
                props.onDelete(card.id);
              }}
            />
          );
        })}
        <button type="button" className="chipbtn" onClick={props.onAdd}>
          + Section
        </button>

        <div className="h2">
          Song order <span className="muted">· tap one to move it or repeat it</span>
        </div>
        <SongOrder
          groups={props.order}
          sections={cards}
          onMove={props.onMove}
          onCount={props.onCount}
          onAppend={props.onAppend}
        />

        {backing && (
          <div className="promote">
            <span className="sp">
              Change single hits and notes: copy this into a song you edit in detail. Your grooves
              come along as the starting point. This backing track stays as it is.
            </span>
            <button type="button" onClick={backing.onOpenComposer}>
              Open in composer
            </button>
          </div>
        )}
        {props.error && (
          <p className="banner" role="alert">
            {props.error}
          </p>
        )}
      </div>
      {backing && (
        <aside className="kp-dock" ref={dock}>
          {active ? (
            <Keypad
              problem={
                problems[active.card.id] && progressionProblemText(problems[active.card.id]!).text
              }
              view={keypadView(
                { chord: active.chord, target: active.sel.target },
                props.keyName,
                active.card.barsPerChord,
              )}
              where={`${active.card.name} · chord ${active.sel.index + 1} of ${active.card.tokens.length}`}
              onBass={active.sel.target === "bass"}
              canDelete={active.card.tokens.length > 1}
              onPress={onPress}
              onDelete={onDeleteChord}
              onType={() => typeInstead(active.card)}
              onClose={() => setSel(undefined)}
            />
          ) : (
            <p className="kp-hint">Tap a chord to change it with the keypad, or + to add one.</p>
          )}
        </aside>
      )}
    </div>
  );
}

/**
 * On a phone the keypad docks over the bottom of the screen: scroll the selected
 * chord up above it, so you see what you're changing.
 */
function keepAboveDock(main: HTMLElement | null, dock: HTMLElement | null) {
  const tok = main?.querySelector<HTMLElement>(".tok.sel");
  if (!tok || !dock) return;
  const t = tok.getBoundingClientRect();
  const d = dock.getBoundingClientRect();
  const covered = t.bottom > d.top && t.top < d.bottom && t.right > d.left && t.left < d.right;
  if (!covered) return;
  tok.style.scrollMarginBottom = `${d.height + 12}px`;
  tok.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

export interface MiniPlayerProps {
  now: NowView;
  transport: Transport;
  loading: boolean;
  onPlay: () => void;
  onStop: () => void;
  onDone: () => void;
  /** What the section part says instead of the section's name: "Chorus (looping)". */
  where?: string | undefined;
  /** The looper is waiting for bar 1 or recording. */
  recording?: boolean | undefined;
}

/** The studio's mini player: ■ ▶, what's playing, Done. */
export function MiniPlayer(props: MiniPlayerProps) {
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
            {props.recording && (
              <span className="rec-dot" aria-label="Recording">
                ●{" "}
              </span>
            )}
            {now.chord && <b>{now.chord}</b>} {props.where ?? now.section} · bar {now.bar}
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
