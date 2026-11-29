import { describe, expect, it } from "vitest";
import { Practice } from "../model/schema";
import {
  cycleText,
  isDefaultPractice,
  parseKeyList,
  practiceSummary,
  toggleKey,
  withCycle,
} from "./practice";
import { DEFAULT_PRACTICE } from "./settings";

describe("parseKeyList", () => {
  it.each([
    ["A E D G", ["A", "E", "D", "G"]],
    ["bb, f#  c", ["Bb", "F#", "C"]],
    ["E♭ B♭ F♯", ["Eb", "Bb", "F#"]],
    ["Gb F#", ["Gb", "F#"]], // spelling is kept
  ])("%s", (text, keys) => {
    expect(parseKeyList(text)).toEqual({ ok: true, keys });
  });

  it.each([
    ["", "enter at least one key"],
    ["  ,  ", "enter at least one key"],
    ["A H", '"H" is not a key'],
    ["Cb", '"Cb" is not a key'],
  ])("rejects %j", (text, error) => {
    expect(parseKeyList(text)).toMatchObject({ ok: false, error: expect.stringContaining(error) });
  });
});

describe("withCycle", () => {
  it("sets the cycle and keeps the rest of the practice", () => {
    const p = { ...DEFAULT_PRACTICE, advance: "manual" as const };
    expect(withCycle(p, "fourths")).toEqual({ ...p, cycle: { kind: "fourths" } });
    const custom = withCycle(p, "custom", ["A", "E"]);
    expect(custom.cycle).toEqual({ kind: "custom", keys: ["A", "E"] });
    expect(Practice.safeParse(custom).success).toBe(true);
  });

  it("needs keys for a custom cycle", () => {
    expect(() => withCycle(DEFAULT_PRACTICE, "custom")).toThrow(/needs its keys/);
  });
});

describe("toggleKey", () => {
  it("adds keys in tap order and removes a tapped key, keeping at least one", () => {
    expect(toggleKey([], "A")).toEqual(["A"]);
    expect(toggleKey(["A"], "E")).toEqual(["A", "E"]);
    expect(toggleKey(["A", "E", "D"], "E")).toEqual(["A", "D"]);
    expect(toggleKey(["A"], "A")).toEqual(["A"]);
  });
});

describe("practice summary", () => {
  it("says what differs from the default", () => {
    expect(isDefaultPractice(DEFAULT_PRACTICE)).toBe(true);
    expect(practiceSummary(DEFAULT_PRACTICE)).toEqual([]);
    const p: Practice = {
      cycle: { kind: "custom", keys: ["A", "E", "D"] },
      advance: "manual",
      mutes: { ...DEFAULT_PRACTICE.mutes, drums: true, bass: true },
    };
    expect(isDefaultPractice(p)).toBe(false);
    expect(practiceSummary(p)).toEqual([
      "cycle A E D",
      "repeat each section",
      "bass + drums muted",
    ]);
    expect(cycleText({ kind: "fourths" })).toBe("4ths");
    expect(cycleText({ kind: "none" })).toBeUndefined();
  });
});
