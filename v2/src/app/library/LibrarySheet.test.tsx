/** The library rendered to HTML: Scratch and Keep, saved items with badges, starters, import. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankSong } from "../../core/blank";
import { addTake } from "../../core/looper";
import { DEFAULT_PRACTICE } from "../../core/settings";
import type { ItemId, LibraryItem, LoopTake, SectionId, TakeId } from "../../model/schema";
import type { DeepReadonly } from "../../model/types";
import { STARTERS } from "../starters";
import { LibrarySheet, type LibrarySheetProps } from "./LibrarySheet";
import { incomingText, noticeView, storeErrorText } from "./messages";

const noop = () => {};
const NOW = 1_000_000_000;
const scratch: DeepReadonly<Extract<LibraryItem, { kind: "scratch" }>> = {
  kind: "scratch",
  id: "scratch" as ItemId,
  doc: STARTERS[0]!.doc,
  practice: DEFAULT_PRACTICE,
  updated: NOW - 5 * 60_000,
  state: "edited",
};
const take: LoopTake = {
  id: "t1" as TakeId,
  name: "Take 1",
  bars: 1,
  gain: 1,
  recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
};
const song: DeepReadonly<Extract<LibraryItem, { kind: "saved" }>> = {
  kind: "saved",
  id: "s1" as ItemId,
  doc: { ...addTake(blankSong(), "a" as SectionId, take), title: "My song" },
  practice: { ...DEFAULT_PRACTICE, cycle: { kind: "fourths" } },
  updated: NOW - 3 * 3600_000,
  origin: "shared",
};
const backing: DeepReadonly<Extract<LibraryItem, { kind: "saved" }>> = {
  kind: "saved",
  id: "s2" as ItemId,
  doc: STARTERS[2]!.doc,
  practice: DEFAULT_PRACTICE,
  updated: NOW,
  origin: "imported",
};

function html(over: Partial<LibrarySheetProps> = {}) {
  const p: LibrarySheetProps = {
    scratch,
    items: [backing, song],
    currentId: song.id,
    starters: STARTERS,
    now: NOW,
    error: undefined,
    onOpen: noop,
    onKeep: noop,
    onStarter: noop,
    onDuplicate: noop,
    onDelete: noop,
    onNewSong: noop,
    onImport: () => undefined,
    onClose: noop,
    ...over,
  };
  return renderToStaticMarkup(<LibrarySheet {...p} />);
}

describe("LibrarySheet", () => {
  it("is a dialog with Close", () => {
    const out = html();
    expect(out).toContain('role="dialog" aria-label="Library"');
    expect(out).toContain(">Close<");
  });

  it("shows Scratch with its state and a Keep form named after it", () => {
    const out = html();
    expect(out).toContain("edited 5 min ago");
    expect(out).toContain(`value="${STARTERS[0]!.doc.title}"`);
    expect(out).toContain(">Keep<");
    expect(html({ scratch: { ...scratch, state: "pristine" } })).toContain("unchanged");
  });

  it("lists saved items with kind, origin and cycle badges, the open one marked", () => {
    const out = html();
    expect(out.indexOf("Otherside")).toBeLessThan(out.indexOf("My song"));
    expect(out).toContain(">song<");
    expect(out).toContain(">backing track<");
    expect(out).toContain(">shared with you<");
    expect(out).toContain(">imported<");
    expect(out).toContain("🔁 4ths");
    expect(out).toContain("3 h ago");
    expect(out.match(/aria-current="true"/g)).toHaveLength(1);
    expect(out.match(/>Duplicate</g)).toHaveLength(2);
    expect(out.match(/>Delete</g)).toHaveLength(2);
  });

  it("says what to do when nothing is saved", () => {
    const out = html({ items: [], currentId: scratch.id });
    expect(out).toContain("Nothing saved yet.");
    expect(out).toContain("+ New song");
  });

  it("lists every starter and an import box", () => {
    const out = html();
    for (const s of STARTERS) expect(out).toContain(`<b>${s.doc.title}</b>`);
    expect(out).toContain('aria-label="JSON to import"');
    expect(out).toContain(">Import<");
    expect(out).toContain("Saved on this device only.");
  });

  it("shows an action's failure as an alert", () => {
    expect(html({ error: "Couldn't duplicate." })).toMatch(/role="alert">Couldn&#x27;t duplicate/);
  });
});

describe("messages", () => {
  it("turns every incoming problem, notice and store error into text", () => {
    expect(incomingText({ kind: "invalid", errors: ["doc.tempo: too big"] })).toEqual({
      text: expect.stringContaining("isn't a song"),
      errors: ["doc.tempo: too big"],
    });
    expect(incomingText({ kind: "unreadableLink" }).text).toContain("cut short");
    expect(noticeView({ kind: "libraryReset", backupKey: "k" }).text).toContain("backup");
    expect(noticeView({ kind: "added", title: "X", origin: "shared", hadTakes: true })).toEqual({
      tone: "info",
      text: "Opened a shared link: “X” is now in your library. Its recordings weren't included.",
      errors: [],
    });
    expect(noticeView({ kind: "linkProblem", problem: { kind: "unreadableLink" } }).tone).toBe(
      "error",
    );
    expect(storeErrorText({ kind: "quotaExceeded" })).toContain("out of space");
  });
});
