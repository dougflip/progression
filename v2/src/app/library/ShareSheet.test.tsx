/** The Share sheet rendered to HTML: the practice toggle, the actions, what's never included. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankSong } from "../../core/blank";
import { addTake } from "../../core/looper";
import { DEFAULT_PRACTICE } from "../../core/settings";
import type { LoopTake, SectionId, TakeId } from "../../model/schema";
import { STARTERS } from "../starters";
import { ShareSheet, type ShareSheetProps } from "./ShareSheet";

const noop = () => {};
const cycle4 = STARTERS.find((s) => s.id === "cycle-4ths")!;
const device = { copy: () => Promise.resolve(), share: undefined };

function html(over: Partial<ShareSheetProps> = {}) {
  const p: ShareSheetProps = {
    doc: STARTERS[0]!.doc,
    practice: DEFAULT_PRACTICE,
    takeCount: 0,
    appUrl: "https://example.test/progression/v2/",
    device,
    onClose: noop,
    ...over,
  };
  return renderToStaticMarkup(<ShareSheet {...p} />);
}

describe("ShareSheet", () => {
  it("default practice: the toggle is off and says there's nothing to include", () => {
    const out = html();
    expect(out).toContain('role="dialog" aria-label="Share"');
    expect(out).toMatch(/role="switch" aria-checked="false"/);
    expect(out).toContain("Defaults: nothing to include");
    expect(out).toContain("Copy link");
    expect(out).not.toContain("Share…"); // no Web Share API
  });

  it("a practice that differs is included by default, with its summary", () => {
    const out = html({ doc: cycle4.doc, practice: cycle4.practice! });
    expect(out).toMatch(/role="switch" aria-checked="true"/);
    expect(out).toContain("cycle 4ths");
  });

  it("offers the system share sheet where there is one", () => {
    expect(html({ device: { ...device, share: () => Promise.resolve() } })).toContain("Share…");
  });

  it("says what's never included, and that recordings stay here", () => {
    expect(html()).toContain("Never included: recordings");
    expect(html()).not.toContain("Recordings stay on this device");
    const take: LoopTake = {
      id: "t" as TakeId,
      name: "Take 1",
      bars: 1,
      gain: 1,
      recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
    };
    const doc = addTake(blankSong(), "a" as SectionId, take);
    expect(html({ doc, takeCount: 3 })).toContain("Recordings stay on this device (3 recordings).");
  });
});
