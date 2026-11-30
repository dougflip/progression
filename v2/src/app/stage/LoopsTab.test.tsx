/** The ⚙ Loops tab rendered to HTML: each looper state, availability, errors and take rows. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TakeRowView } from "../../core/view";
import type { TakeId } from "../../model/schema";
import { LoopsTab, offsetFromText, type LoopsTabProps } from "./LoopsTab";

const noop = () => {};
const take = (over: Partial<TakeRowView> = {}): TakeRowView => ({
  id: "t1" as TakeId,
  name: "Take 1",
  bars: 4,
  gain: 0.8,
  muted: false,
  warnings: [],
  problem: undefined,
  ...over,
});

function html(over: Partial<LoopsTabProps> = {}) {
  const p: LoopsTabProps = {
    section: { name: "Verse", next: false },
    state: { kind: "idle" },
    bar: { now: 2, of: 4 },
    availability: { kind: "available" },
    error: undefined,
    takes: [],
    offsetMs: 50,
    silenceWhileRecording: false,
    saveError: undefined,
    onRecord: noop,
    onCancel: noop,
    onTake: noop,
    onDelete: noop,
    onOffset: noop,
    onSilence: noop,
    ...over,
  };
  return renderToStaticMarkup(<LoopsTab {...p} />);
}

describe("LoopsTab", () => {
  it("idle: the section on stage, Record over it, no takes yet, timing and the footer", () => {
    const h = html();
    expect(h).toContain("Verse · the section on stage");
    expect(h).toMatch(/<button type="button" class="rec">● Record over Verse<\/button>/);
    expect(h).toContain("records one pass from bar 1. Pause or stop cancels.");
    expect(h).toContain("No takes on Verse yet.");
    expect(h).toContain('role="group" aria-label="Loop offset"');
    expect(h).toMatch(/aria-label="Loop offset in ms"[^>]*value="50"/);
    for (const n of ["−50 ms", "−10 ms", "+10 ms", "+50 ms"])
      expect(h).toContain(`aria-label="${n}"`);
    expect(h).toContain("It applies to every take, including ones already recorded.");
    expect(h).toContain("Silence while recording");
    expect(h).toContain("Recordings stay on this device. Shared links don&#x27;t include them.");
  });

  it("a queued section is the one recorded over", () => {
    expect(html({ section: { name: "Chorus", next: true } })).toContain("Chorus · next on stage");
  });

  it("arming: waiting for bar 1, tap to cancel", () => {
    const h = html({ state: { kind: "arming", sectionId: "v" as never } });
    expect(h).toContain('class="rec arming">Waiting for bar 1… · Cancel');
  });

  it("recording: the bar it's on, tap to cancel", () => {
    const h = html({ state: { kind: "recording", sectionId: "v" as never, endsAt: 9 } });
    expect(h).toContain('class="rec on">● Recording · bar 2 of 4 · Cancel');
  });

  it("saving: disabled", () => {
    expect(html({ state: { kind: "saving", sectionId: "v" as never } })).toMatch(
      /class="rec" disabled="">Saving…/,
    );
  });

  it("an error shows inline", () => {
    const h = html({ error: { kind: "micDenied" } });
    expect(h).toContain('role="alert">Recording failed. The microphone is blocked.');
    expect(h).toMatch(/class="rec">● Record over Verse/); // back to idle
  });

  it("off while cycling: Record is disabled and says why", () => {
    const h = html({ availability: { kind: "unavailable", reason: "cycle" } });
    expect(h).toMatch(/class="rec" disabled="">● Record over Verse/);
    expect(h).toContain("Loops are off while cycling keys: a take is in one key.");
  });

  it("unavailable in this browser", () => {
    const h = html({ availability: { kind: "unavailable", reason: "unsupported" } });
    expect(h).toMatch(/class="rec" disabled="">/);
    expect(h).toContain("This browser can&#x27;t record audio.");
  });

  it("says when new takes can't be saved", () => {
    expect(html({ saveError: "The device is full." })).toContain(
      "The device is full. New takes won&#x27;t be kept until saving works again.",
    );
  });

  it("a take: on/off, name (tap to rename), bars, level, delete", () => {
    const h = html({ takes: [take(), take({ id: "t2" as TakeId, name: "Harmony", muted: true })] });
    expect(h).toContain("Takes · all play together");
    expect(h).toMatch(/role="switch" aria-checked="true" aria-label="Play Take 1"/);
    expect(h).toMatch(/role="switch" aria-checked="false" aria-label="Play Harmony"/);
    expect(h).toContain('title="Rename">Take 1</button>');
    expect(h).toContain("4 bars");
    expect(h).toContain('aria-label="Take 1 level" value="80"');
    expect(h).toContain('aria-label="Delete Harmony"');
  });

  it("a take with warnings says what changed and still plays", () => {
    const h = html({
      takes: [take({ warnings: [{ kind: "tempoChanged", recorded: 96, now: 100 }] })],
    });
    expect(h).toContain('class="take2 warn"');
    expect(h).toContain("Recorded at ♩ 96; the song is now ♩ 100. It still plays, unstretched.");
    expect(h).toContain('aria-label="Take 1 level"');
  });

  it("a take with a problem is marked and offers Delete", () => {
    const missing = html({ takes: [take({ problem: { kind: "missing" } })] });
    expect(missing).toContain('class="take2 bad"');
    expect(missing).toContain("isn&#x27;t on this device");
    expect(missing).toContain('class="chipbtn">Delete</button>');
    expect(missing).not.toContain('aria-label="Take 1 level"');
    const failed = html({ takes: [take({ problem: { kind: "failed", error: "bad data" } })] });
    expect(failed).toContain("couldn&#x27;t load (bad data)");
  });

  it("the offset's nudges stop at its limits", () => {
    expect(html({ offsetMs: 5000 })).toMatch(/aria-label="\+10 ms" disabled=""/);
    expect(html({ offsetMs: -1000 })).toMatch(/aria-label="−10 ms" disabled=""/);
    expect(html({ offsetMs: 0 })).not.toContain('disabled=""');
  });
});

describe("offsetFromText", () => {
  it.each([
    ["350", 350],
    [" 1200 ms", 1200],
    ["-40", -40],
    ["−40", -40],
    ["12.6", 13],
    ["35000", 5000],
    ["-9999", -1000],
  ])("%s → %d ms", (text, ms) => {
    expect(offsetFromText(text)).toEqual({ kind: "ok", ms });
  });

  it.each(["", "abc", "1,200", "--5", "5 s"])("%s isn't a number", (text) => {
    expect(offsetFromText(text)).toEqual({ kind: "invalid" });
  });
});
