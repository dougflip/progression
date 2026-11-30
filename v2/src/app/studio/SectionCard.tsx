/**
 * One backing section in the studio: its name, bars and colour, its chords as tokens
 * (or the progression as text, with a draft that doesn't parse), and what it plays
 * differently from the song (grooves, tempo, sounds; overrides in the accent
 * outline). "🎙 2" counts its takes. The ⋯ menu renames or deletes it, or opens its
 * loops. Taps are callbacks.
 */

import { useState, type CSSProperties } from "react";
import type { GroovePart } from "../../core/generate";
import { soundName } from "../../core/sounds";
import type { SectionCardView } from "../../core/view";
import type { Role } from "../../model/schema";
import { cx } from "../ui/controls";
import { NameField } from "../ui/NameField";

/** A section setting to open: one of its chips, or "+ change". */
export type SectionSetting =
  | { kind: "groove"; part: GroovePart }
  | { kind: "tempo" }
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
  onDelete: () => void;
}

type Menu = "closed" | "open" | "rename" | "confirmDelete";

export function SectionCard(props: SectionCardProps) {
  const { card } = props;
  const [menu, setMenu] = useState<Menu>("closed");
  const style = { "--c": `var(--sec-${card.color})` } as CSSProperties;
  const ovr = (from: "song" | "section") => cx("chipbtn", from === "section" && "ovr");
  const songTag = (from: "song" | "section") =>
    from === "song" && <small className="muted"> song</small>;
  const unset = [
    card.tempo.from === "song",
    card.sounds.chords.from === "song",
    card.sounds.bass.from === "song",
  ].some(Boolean);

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
                aria-label={`${t.numeral} ${t.name}${t.bars > 1 ? `, ${t.bars} bars` : ""}`}
                onClick={() => props.onToken(i)}
              >
                <span className="n">
                  {t.numeral}
                  {t.bars > 1 && ` · ${t.bars} bars`}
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
              props.selected === undefined ? "Add a chord at the end" : "Add a chord after this one"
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
          <span className="muted">Still playing “{card.progression}”.</span>
        </div>
      )}

      <div className="groove" role="group" aria-label={`${card.name} settings`}>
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
        {card.tempo.from === "section" && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Tempo ${card.tempo.value}`}
            onClick={() => props.onSetting({ kind: "tempo" })}
          >
            ♩ {card.tempo.value}
          </button>
        )}
        {card.sounds.chords.from === "section" && (
          <button
            type="button"
            className="chipbtn ovr"
            aria-label={`Chord sound: ${soundName(card.sounds.chords.value)}`}
            onClick={() => props.onSetting({ kind: "sound", role: "chords" })}
          >
            🎹 {soundName(card.sounds.chords.value)}
          </button>
        )}
        {card.sounds.bass.from === "section" && (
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
        {unset && (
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
