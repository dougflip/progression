/**
 * Small sheets opened from the stage: the key picker (tap the key) and the
 * starter list (tap the title; chunk 3 turns it into the library).
 */

import { useState } from "react";
import { KEY_NAMES, type KeyName } from "../../model/schema";
import type { Starter } from "../../storage/library";
import { Sheet } from "../ui/controls";

export function KeySheet(props: {
  value: KeyName;
  onPick: (key: KeyName) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Key" onClose={props.onClose}>
      <div className="keypick" role="group" aria-label="Key">
        {KEY_NAMES.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === props.value}
            className={k === props.value ? "on" : ""}
            onClick={() => props.onPick(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <p className="d-sub">While playing, the new key starts at the next bar.</p>
    </Sheet>
  );
}

export function StarterSheet(props: {
  starters: readonly Starter[];
  /** The title of what Scratch holds, when it has edits a starter would replace. */
  editedTitle: string | undefined;
  onPick: (starter: Starter) => void;
  onClose: () => void;
}) {
  const { starters, editedTitle, onPick, onClose } = props;
  const [confirming, setConfirming] = useState<Starter>();
  return (
    <Sheet title="Starters" onClose={onClose}>
      <p className="d-sub">Pick one to play. It opens in Scratch, your quick-jam space.</p>
      <ul className="list">
        {starters.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className="row"
              onClick={() => (editedTitle === undefined ? onPick(s) : setConfirming(s))}
            >
              <b>{s.doc.title}</b>
              <small>
                {s.doc.key} · ♩ {s.doc.tempo}
                {s.practice && s.practice.cycle.kind !== "none" ? " · cycles keys" : ""}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {confirming && editedTitle !== undefined && (
        <div className="confirm" role="alert">
          <span>
            Replace “{editedTitle}” with “{confirming.doc.title}”? Your changes to Scratch are lost.
          </span>
          <span className="sp" />
          <button type="button" className="chipbtn" onClick={() => setConfirming(undefined)}>
            Cancel
          </button>
          <button type="button" className="chipbtn danger" onClick={() => onPick(confirming)}>
            Replace
          </button>
        </div>
      )}
    </Sheet>
  );
}
