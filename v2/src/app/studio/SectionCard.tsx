/**
 * One section in the studio: its name, bars and colour, its chords as tokens, and
 * what it plays differently from the song (overrides in the accent outline). "🎙 2"
 * counts its takes. The ⋯ menu renames, duplicates or deletes it, or opens its loops.
 * A backing section's tokens are edited here (keypad, or the progression as text with
 * a draft that doesn't parse) and it shows its grooves; a song section's chords are
 * shown only (the section editor edits them) and it shows its meter, swing and
 * voicing when it has its own. Taps are callbacks.
 */

import { useState, type CSSProperties } from "react";
import type { GroovePart } from "../../core/generate";
import { soundName } from "../../core/sounds";
import { meterText, swingText } from "../../core/time";
import type { SectionCardView, Setting } from "../../core/view";
import { VOICING_LABELS } from "../../core/voicing";
import type { Role } from "../../model/schema";
import { cx } from "../ui/controls";
import { NameField } from "../ui/NameField";

/** A section setting to open: one of its chips, or "+ change". */
export type SectionSetting =
  | { kind: "groove"; part: GroovePart }
  | { kind: "tempo" }
  | { kind: "meter" }
  | { kind: "swing" }
  | { kind: "voicing" }
  | { kind: "sound"; role: Extract<Role, "chords" | "bass"> }
  | { kind: "change" }
  /** Its loops: the stage on this section, the ⚙ Loops tab open. */
  | { kind: "loops" };

export interface SectionCardProps {
  card: SectionCardView;
  /** Selected token (the keypad edits it), if it's on this card. */
  selected: number | undefined;
  /** The token sounding now, if it's on this card. */
  sounding: number | undefined;
  /** The progression as text, while it's typed instead ("type instead"). */
  text: string | undefined;
  problem: { text: string; errors: string[] } | undefined;
  /** It's the only section: it can't be deleted. */
  last: boolean;
  onToken: (index: number) => void;
  onAddToken: () => void;
  onText: (text: string) => void;
  onTextDone: () => void;
  onSetting: (setting: SectionSetting) => void;
  onRename: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** A song section: open the section editor. */
  onOpen?: (() => void) | undefined;
}

type Menu = "closed" | "open" | "rename" | "confirmDelete";

export function SectionCard(props: SectionCardProps) {
  const { card } = props;
  const [menu, setMenu] = useState<Menu>("closed");
  const style = { "--c": `var(--sec-${card.color})` } as CSSProperties;
  const ovr = (from: "song" | "section") => cx("chipbtn", from === "section" && "ovr");
  const songTag = (from: "song" | "section") =>
    from === "song" && <small className="muted"> song</small>;

  return (
    <section
      className={cx("sec-card", props.selected !== undefined && "focus")}
      style={style}
      aria-label={card.name}
    >
      <div className="sec-head">
        {menu === "rename" ? (
          <NameField
            label="Section name"
            name={card.name}
            onDone={(name) => {
              if (name !== undefined) props.onRename(name);
              setMenu("closed");
            }}
          />
        ) : (
          <b>{card.name}</b>
        )}
        <span className="muted">
          {card.bars} {card.bars === 1 ? "bar" : "bars"}
          {card.kind === "song" && card.ownMeter && ` · ${meterText(card.meter.value)}`}
          {card.plays === 0
            ? " · not in the song order"
            : card.plays > 1 && ` · plays ×${card.plays}`}
        </span>
        <button
          type="button"
          className="chipbtn sec-more"
          aria-label={`More for ${card.name}`}
          aria-expanded={menu !== "closed"}
          onClick={() => setMenu(menu === "closed" ? "open" : "closed")}
        >
          ⋯
        </button>
      </div>

      {menu === "open" && (
        <div className="sec-menu">
          <button type="button" className="chipbtn" onClick={() => setMenu("rename")}>
            Rename
          </button>
          <button
            type="button"
            className="chipbtn"
            onClick={() => {
              setMenu("closed");
              props.onSetting({ kind: "loops" });
            }}
          >
            🎙 Loops
          </button>
          <button
            type="button"
            className="chipbtn"
            onClick={() => {
              setMenu("closed");
              props.onDuplicate();
            }}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="chipbtn"
            disabled={props.last}
            onClick={() => setMenu("confirmDelete")}
          >
            Delete
          </button>
          {props.last && <span className="muted">The only section can't be deleted.</span>}
        </div>
      )}
      {menu === "confirmDelete" && (
        <div className="confirm" role="group" aria-label="Confirm delete">
          <span className="sp">{deleteText(card)}</span>
          <button type="button" className="chipbtn danger" onClick={props.onDelete}>
            Delete
          </button>
          <button type="button" className="chipbtn" onClick={() => setMenu("closed")}>
            Cancel
          </button>
        </div>
      )}

      {card.kind === "song" ? (
        <SongTokens card={card} sounding={props.sounding} onOpen={props.onOpen} />
      ) : (
        <>
          {props.text === undefined ? (
            <div className="tokens" role="group" aria-label={`${card.name} chords`}>
              {card.tokens.map((t, i) => (
                <span key={i} className="tok-wrap">
                  <button
                    type="button"
                    className={cx(
                      "tok",
                      t.bars > 1 && "w2",
                      props.selected === i && "sel",
                      props.sounding === i && "playing",
                    )}
                    aria-pressed={props.selected === i}
                    aria-label={`${t.numeral} ${t.name}${t.length ? `, ${t.length}` : ""}`}
                    onClick={() => props.onToken(i)}
                  >
                    <span className="n">
                      {t.numeral}
                      {t.length && ` · ${t.length}`}
                    </span>
                    <span className="c">{t.name}</span>
                  </button>
                  {props.selected === i && <span className="caret" aria-hidden="true" />}
                </span>
              ))}
              <button
                type="button"
                className="tok add"
                aria-label={
                  props.selected === undefined
                    ? "Add a chord at the end"
                    : "Add a chord after this one"
                }
                onClick={props.onAddToken}
              >
                +
              </button>
            </div>
          ) : (
            <div className="sec-text">
              <input
                className="text code-ish"
                aria-label={`${card.name} progression`}
                aria-invalid={props.problem !== undefined}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="I IV V vi"
                value={props.text}
                onChange={(e) => props.onText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && props.onTextDone()}
              />
              <button type="button" className="chipbtn" onClick={props.onTextDone}>
                Done
              </button>
            </div>
          )}
          {props.problem && (
            <div className="sec-problem" role="alert">
              {props.problem.text}
              {props.problem.errors.length > 0 && (
                <ul>
                  {props.problem.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
              {card.kind === "backingTrack" && (
                <span className="muted">Still playing “{card.progression}”.</span>
              )}
            </div>
          )}
        </>
      )}

      <div className="groove" role="group" aria-label={`${card.name} settings`}>
        {card.kind === "backingTrack" && (
          <>
            <button
              type="button"
              className={ovr(card.grooves.drums.from)}
              onClick={() => props.onSetting({ kind: "groove", part: "drums" })}
            >
              🥁 Drums · {card.grooves.drums.text}
              {songTag(card.grooves.drums.from)} ▾
            </button>
            <button
              type="button"
              className={ovr(card.grooves.bass.from)}
              onClick={() => props.onSetting({ kind: "groove", part: "bass" })}
            >
              🎸 Bass · {card.grooves.bass.text}
              {songTag(card.grooves.bass.from)} ▾
            </button>
          </>
        )}
        {own(card.tempo) && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Tempo ${card.tempo.value}`}
            onClick={() => props.onSetting({ kind: "tempo" })}
          >
            ♩ {card.tempo.value}
          </button>
        )}
        {card.kind === "song" && own(card.meter) && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Meter ${meterText(card.meter.value)}`}
            onClick={() => props.onSetting({ kind: "meter" })}
          >
            {meterText(card.meter.value)}
          </button>
        )}
        {card.kind === "song" && own(card.swing) && (
          <button
            type="button"
            className="chipbtn ovr"
            onClick={() => props.onSetting({ kind: "swing" })}
          >
            {swingText(card.swing.value)}
          </button>
        )}
        {card.kind === "song" && own(card.voicing) && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Voicing: ${VOICING_LABELS[card.voicing.value].name}`}
            onClick={() => props.onSetting({ kind: "voicing" })}
          >
            🎵 {VOICING_LABELS[card.voicing.value].name}
          </button>
        )}
        {own(card.sounds.chords) && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Chord sound: ${soundName(card.sounds.chords.value)}`}
            onClick={() => props.onSetting({ kind: "sound", role: "chords" })}
          >
            🎹 {soundName(card.sounds.chords.value)}
          </button>
        )}
        {own(card.sounds.bass) && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Bass sound: ${soundName(card.sounds.bass.value)}`}
            onClick={() => props.onSetting({ kind: "sound", role: "bass" })}
          >
            🎸 {soundName(card.sounds.bass.value)}
          </button>
        )}
        {card.takes > 0 && (
          <button
            type="button"
            className="chipbtn"
            aria-label={`Loops: ${card.takes} ${card.takes === 1 ? "take" : "takes"}`}
            onClick={() => props.onSetting({ kind: "loops" })}
          >
            🎙 {card.takes}
          </button>
        )}
        {unsetSettings(card).length > 0 && (
          <button
            type="button"
            className="chipbtn"
            onClick={() => props.onSetting({ kind: "change" })}
          >
            + change
          </button>
        )}
      </div>
    </section>
  );
}

const own = (s: Setting<unknown>) => s.from === "section";

/** What a card's "+ change" can give the section its own of. */
export type SectionChange = "tempo" | "meter" | "swing" | "voicing" | "chords" | "bass";

/** The settings the section plays the song's value for (what "+ change" offers). */
export function unsetSettings(card: SectionCardView): SectionChange[] {
  const settings: [SectionChange, Setting<unknown>][] =
    card.kind === "song"
      ? [
          ["tempo", card.tempo],
          ["meter", card.meter],
          ["swing", card.swing],
          ["voicing", card.voicing],
          ["chords", card.sounds.chords],
          ["bass", card.sounds.bass],
        ]
      : [
          ["tempo", card.tempo],
          ["chords", card.sounds.chords],
          ["bass", card.sounds.bass],
        ];
  return settings.filter(([, s]) => !own(s)).map(([c]) => c);
}

/**
 * A song section's chords, shown (the section editor edits them); the sounding one lit.
 * Tapping them opens the editor.
 */
function SongTokens(props: {
  card: Extract<SectionCardView, { kind: "song" }>;
  sounding: number | undefined;
  onOpen: (() => void) | undefined;
}) {
  const { card } = props;
  return (
    <button
      type="button"
      className="sec-open"
      aria-label={`Edit ${card.name}`}
      disabled={!props.onOpen}
      onClick={props.onOpen}
    >
      {card.tokens.length === 0 ? (
        <span className="muted">No chords yet. Tap to edit.</span>
      ) : (
        <SongTokenList card={card} sounding={props.sounding} />
      )}
      <span className="sec-open-go" aria-hidden="true">
        ✎ Edit ›
      </span>
    </button>
  );
}

function SongTokenList(props: {
  card: Extract<SectionCardView, { kind: "song" }>;
  sounding: number | undefined;
}) {
  const { card } = props;
  return (
    <div className="tokens" aria-label={`${card.name} chords`}>
      {card.tokens.map((t, i) =>
        t.kind === "gap" ? (
          <span
            key={i}
            className={cx("tok gap", t.bars > 1 && "w2")}
            aria-label={`No chord${t.length ? `, ${t.length}` : ", 1 bar"}`}
          >
            <span className="n">–{t.length && ` · ${t.length}`}</span>
            <span className="c">no chord</span>
          </span>
        ) : (
          <span
            key={i}
            className={cx("tok", t.bars > 1 && "w2", props.sounding === t.index && "playing")}
            aria-label={`${t.numeral} ${t.name}${t.length ? `, ${t.length}` : ""}`}
          >
            <span className="n">
              {t.numeral}
              {t.length && ` · ${t.length}`}
            </span>
            <span className="c">{t.name}</span>
          </span>
        ),
      )}
    </div>
  );
}

function deleteText(card: SectionCardView): string {
  const plays =
    card.plays === 0
      ? ""
      : ` It comes out of the song order (${card.plays === 1 ? "once" : `${card.plays} times`}).`;
  const takes =
    card.takes === 0
      ? ""
      : ` and its ${card.takes === 1 ? "recording" : `${card.takes} recordings`}`;
  return `Delete “${card.name}”${takes}?${plays}`;
}
