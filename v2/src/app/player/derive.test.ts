import { describe, expect, it } from "vitest";
import otherside from "../../../fixtures/starter-otherside.json";
import { DEFAULT_PRACTICE } from "../../core/settings";
import { STYLES } from "../../core/styles";
import { playerView } from "../../core/view";
import type { Transport } from "../../model/runtime";
import { BackingTrack } from "../../model/schema";
import {
  cuedChips,
  loopsSection,
  positionText,
  roadFill,
  shownPosition,
  tileSpan,
  TOP,
} from "./derive";

const doc = BackingTrack.parse(otherside.doc);
const ARR = { kind: "arrangement" } as const;
// Chorus (arr 2): vi iii vi iii vi iii V vi:2 → 9 bars, chip 7 spans bars 7–8.
const chorus = (bar: number) =>
  playerView(doc, DEFAULT_PRACTICE, { arrIdx: 2, lap: 0, bar }, ARR, STYLES);

describe("shownPosition", () => {
  it("is the audible bar while playing, else where ▶ starts", () => {
    const at = { arrIdx: 1, lap: 0, bar: 2 };
    expect(shownPosition({ status: "playing", scope: ARR, at: TOP }, at)).toEqual(at);
    expect(shownPosition({ status: "paused", scope: ARR, at }, undefined)).toEqual(at);
    expect(shownPosition({ status: "stopped", scope: ARR, cue: at }, undefined)).toEqual(at);
    expect(shownPosition({ status: "stopped", scope: ARR }, undefined)).toEqual(TOP);
  });
});

describe("cuedChips", () => {
  it("outlines every chord in a queued chord jump's bar, in the shown entry only", () => {
    const playing = (arrIdx: number): Transport => ({
      status: "playing",
      scope: ARR,
      at: { arrIdx: 2, lap: 0, bar: 0 },
      jump: { kind: "chord", arrIdx, bar: 8, chordIndex: 7 },
    });
    expect([...cuedChips(playing(2), chorus(0))]).toEqual([7]);
    expect([...cuedChips(playing(3), chorus(0))]).toEqual([]);
  });

  it("outlines the paused or cued bar's chords", () => {
    expect([
      ...cuedChips({ status: "paused", scope: ARR, at: { arrIdx: 2, lap: 0, bar: 3 } }, chorus(3)),
    ]).toEqual([3]);
    expect([...cuedChips({ status: "stopped", scope: ARR }, chorus(0))]).toEqual([]);
  });

  it("ignores section jumps", () => {
    const t: Transport = {
      status: "playing",
      scope: ARR,
      at: TOP,
      jump: { kind: "section", arrIdx: 2 },
    };
    expect(cuedChips(t, chorus(0)).size).toBe(0);
  });
});

describe("positionText", () => {
  it.each<[Transport, string]>([
    [{ status: "playing", scope: ARR, at: TOP }, "Chorus · bar 4/9"],
    [{ status: "paused", scope: ARR, at: TOP }, "Paused · Chorus · bar 4/9"],
    [{ status: "stopped", scope: ARR, cue: TOP }, "Starts at · Chorus · bar 4/9"],
    [{ status: "stopped", scope: ARR }, "Stopped"],
  ])("%j", (t, text) => {
    expect(positionText(t, chorus(3))).toBe(text);
  });
});

describe("roadFill", () => {
  const at = (bar: number) => ({ arrIdx: 2, lap: 0, bar });
  it("fills earlier entries, the current one by bar and beat, nothing after", () => {
    const v = chorus(3); // 9 bars, 4/4
    const playing: Transport = { status: "playing", scope: ARR, at: at(3) };
    const fill = roadFill(playing, v, 1);
    expect(fill.slice(0, 2)).toEqual([1, 1]);
    expect(fill[2]).toBeCloseTo((3 + 2 / 4) / 9);
    expect(fill.slice(3).every((f) => f === 0)).toBe(true);
  });
  it("paused fills to the bar; stopped without a cue fills nothing", () => {
    const v = chorus(3);
    expect(roadFill({ status: "paused", scope: ARR, at: at(3) }, v, 2)[2]).toBeCloseTo(3 / 9);
    expect(roadFill({ status: "stopped", scope: ARR }, v, undefined).every((f) => f === 0)).toBe(
      true,
    );
  });
});

describe("tileSpan", () => {
  it("spans one column per bar, 1 to 4", () => {
    const v = chorus(0);
    expect(v.chips.map((c) => tileSpan(c, v.barLength))).toEqual([1, 1, 1, 1, 1, 1, 1, 2]);
    expect(tileSpan({ ...v.chips[0]!, duration: v.barLength * 8 }, v.barLength)).toBe(4);
    expect(tileSpan({ ...v.chips[0]!, duration: v.barLength / 2 }, v.barLength)).toBe(1);
  });
});

describe("loopsSection", () => {
  const verse = playerView(doc, DEFAULT_PRACTICE, TOP, ARR, STYLES);
  const playing = (jump?: Extract<Transport, { status: "playing" }>["jump"]): Transport => ({
    status: "playing",
    scope: ARR,
    at: TOP,
    ...(jump && { jump }),
  });

  it("is the section on stage", () => {
    expect(loopsSection(doc, playing(), verse)).toEqual({
      id: "verse",
      name: "Verse",
      next: false,
    });
  });

  it("is a queued section, marked next", () => {
    expect(loopsSection(doc, playing({ kind: "section", arrIdx: 2 }), verse)).toEqual({
      id: "chorus",
      name: "Chorus",
      next: true,
    });
    // A chord jump doesn't change the section.
    expect(
      loopsSection(doc, playing({ kind: "chord", arrIdx: 2, bar: 0, chordIndex: 0 }), verse).id,
    ).toBe("verse");
  });

  it("falls back to the first section if the shown one is gone", () => {
    const fewer = {
      ...doc,
      sections: doc.sections.slice(1),
      arrangement: ["chorus"],
    } as unknown as typeof doc;
    expect(loopsSection(fewer, playing(), verse).id).toBe("chorus");
  });
});
