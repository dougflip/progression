/**
 * The library (📚, opened from the stage's title): Scratch and Keep, your saved
 * items (open, duplicate, delete), + New song, the starters, and Import. It
 * renders store data and calls back; the app does the work.
 */

import { useState } from "react";
import { docTakeIds } from "../../core/looper";
import { cycleText } from "../../core/practice";
import type { ItemId, LibraryItem } from "../../model/schema";
import { assertNever, type DeepReadonly } from "../../model/types";
import type { Starter } from "../../storage/library";
import type { IncomingProblem } from "../../storage/share";
import { cx, Sheet, Where } from "../ui/controls";
import { recordings, timeAgo } from "../ui/format";
import { incomingText } from "./messages";

type R<T> = DeepReadonly<T>;
type Scratch = R<Extract<LibraryItem, { kind: "scratch" }>>;
type Saved = R<Extract<LibraryItem, { kind: "saved" }>>;

export interface LibrarySheetProps {
  scratch: Scratch;
  /** Saved items, newest first. */
  items: readonly Saved[];
  currentId: ItemId;
  starters: readonly Starter[];
  now: number;
  /** A failure from the last action (e.g. copying recordings), shown at the top. */
  error: string | undefined;
  onOpen: (id: ItemId) => void;
  onKeep: (title: string) => void;
  onStarter: (starter: Starter) => void;
  onDuplicate: (id: ItemId) => void;
  onDelete: (id: ItemId) => void;
  onNewSong: () => void;
  /** Validates and adds pasted JSON; a problem comes back to show. */
  onImport: (text: string) => IncomingProblem | undefined;
  onClose: () => void;
}

type Confirm = { kind: "none" } | { kind: "delete"; id: ItemId } | { kind: "starter"; id: string };

export function LibrarySheet(props: LibrarySheetProps) {
  const { scratch, items, currentId, now } = props;
  const [confirm, setConfirm] = useState<Confirm>({ kind: "none" });
  const cancel = () => setConfirm({ kind: "none" });
  return (
    <Sheet title="Library" onClose={props.onClose}>
      {props.error !== undefined && (
        <p className="banner" role="alert">
          {props.error}
        </p>
      )}

      <h3 className="d-h">Scratch</h3>
      <ul className="list" aria-label="Scratch">
        <li className={cx("lib-item", scratch.id === currentId && "on")}>
          <button
            type="button"
            className="row"
            aria-current={scratch.id === currentId || undefined}
            onClick={() => props.onOpen(scratch.id)}
          >
            <b>{scratch.doc.title}</b>
            <small>
              Your quick jam ·{" "}
              {scratch.state === "edited" ? `edited ${timeAgo(scratch.updated, now)}` : "unchanged"}
            </small>
          </button>
          <KeepForm key={scratch.doc.title} title={scratch.doc.title} onKeep={props.onKeep} />
        </li>
      </ul>

      <h3 className="d-h">Yours</h3>
      {items.length === 0 ? (
        <p className="d-sub">
          Nothing saved yet. Keep your Scratch, start a new song, or import one.
        </p>
      ) : (
        <ul className="list" aria-label="Yours">
          {items.map((it) => (
            <li key={it.id} className={cx("lib-item", it.id === currentId && "on")}>
              <button
                type="button"
                className="row"
                aria-current={it.id === currentId || undefined}
                onClick={() => props.onOpen(it.id)}
              >
                <b>{it.doc.title}</b>
                <Badges item={it} now={now} />
              </button>
              {confirm.kind === "delete" && confirm.id === it.id ? (
                <DeleteConfirm
                  item={it}
                  onCancel={cancel}
                  onDelete={() => {
                    cancel();
                    props.onDelete(it.id);
                  }}
                />
              ) : (
                <div className="lib-acts">
                  <button
                    type="button"
                    className="chipbtn"
                    onClick={() => props.onDuplicate(it.id)}
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="chipbtn"
                    onClick={() => setConfirm({ kind: "delete", id: it.id })}
                  >
                    Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="chipbtn lib-new" onClick={props.onNewSong}>
        + New song
      </button>

      <h3 className="d-h">Starters</h3>
      <p className="d-sub">Opens a copy in Scratch.</p>
      <ul className="list" aria-label="Starters">
        {props.starters.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className="row"
              onClick={() =>
                scratch.state === "edited"
                  ? setConfirm({ kind: "starter", id: s.id })
                  : props.onStarter(s)
              }
            >
              <b>{s.doc.title}</b>
              <small>
                {s.doc.key} · ♩ {s.doc.tempo}
                {s.practice &&
                  cycleText(s.practice.cycle) &&
                  ` · 🔁 ${cycleText(s.practice.cycle)}`}
              </small>
            </button>
            {confirm.kind === "starter" && confirm.id === s.id && (
              <div className="confirm" role="alert">
                <span>
                  Replace “{scratch.doc.title}” in Scratch with “{s.doc.title}”? Your changes are
                  lost. Keep Scratch first to save them.
                </span>
                <span className="sp" />
                <button type="button" className="chipbtn" onClick={cancel}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="chipbtn danger"
                  onClick={() => {
                    cancel();
                    props.onStarter(s);
                  }}
                >
                  Replace
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h3 className="d-h">Import</h3>
      <ImportForm onImport={props.onImport} />

      <Where>
        Saved on this device only. Everything saves as you go; practice is saved per item.
      </Where>
    </Sheet>
  );
}

const ORIGIN: Record<Saved["origin"], string | undefined> = {
  created: undefined,
  shared: "shared with you",
  imported: "imported",
};

function Badges({ item, now }: { item: Saved; now: number }) {
  const kind = item.doc.kind;
  const cycle = cycleText(item.practice.cycle);
  const origin = ORIGIN[item.origin];
  return (
    <small>
      <span className="badge">{kindText(kind)}</span>
      {origin && <span className="badge">{origin}</span>}
      {cycle && <span className="badge">🔁 {cycle}</span>} {timeAgo(item.updated, now)}
    </small>
  );
}

function kindText(kind: Saved["doc"]["kind"]): string {
  switch (kind) {
    case "song":
      return "song";
    case "backingTrack":
      return "backing track";
    default:
      return assertNever(kind);
  }
}

function DeleteConfirm(props: { item: Saved; onCancel: () => void; onDelete: () => void }) {
  const takes = docTakeIds(props.item.doc).length;
  return (
    <div className="confirm" role="alert">
      <span>
        Delete “{props.item.doc.title}”{takes > 0 && ` and its ${recordings(takes)}`}? This can't be
        undone.
      </span>
      <span className="sp" />
      <button type="button" className="chipbtn" onClick={props.onCancel}>
        Cancel
      </button>
      <button type="button" className="chipbtn danger" onClick={props.onDelete}>
        Delete
      </button>
    </div>
  );
}

function KeepForm(props: { title: string; onKeep: (title: string) => void }) {
  const [name, setName] = useState(props.title);
  return (
    <form
      className="lib-keep"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) props.onKeep(name);
      }}
    >
      <input
        className="text"
        aria-label="Name to keep it as"
        placeholder="Name it to keep it"
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="chipbtn" disabled={!name.trim()}>
        Keep
      </button>
    </form>
  );
}

function ImportForm(props: { onImport: (text: string) => IncomingProblem | undefined }) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<IncomingProblem>();
  const shown = problem && incomingText(problem);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const p = props.onImport(text);
        setProblem(p);
        if (!p) setText("");
      }}
    >
      <p className="d-sub">
        Paste JSON from an agent or a friend: a song, a backing track, or a share envelope. It's
        checked, then added to Yours.
      </p>
      <textarea
        className="text code"
        aria-label="JSON to import"
        rows={4}
        placeholder='{ "version": 2, "doc": { "kind": "backingTrack", … } }'
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {shown && (
        <div className="banner" role="alert">
          {shown.text}
          {shown.errors.length > 0 && (
            <ul className="errs">
              {shown.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <button type="submit" className="chipbtn">
        Import
      </button>
    </form>
  );
}
