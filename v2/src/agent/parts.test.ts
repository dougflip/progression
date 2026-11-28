/**
 * Every pattern in the skill's parts guide is valid: each JSON snippet
 * ({ meter?, bars?, chords?, drums?, bass? }) is placed in a one-section song in C
 * and checked like agent output.
 */
import { describe, expect, it } from "vitest";
import PARTS from "../../../.claude/skills/progression-song/parts.md?raw";
import { checkJson, problemText } from "./link";
import { showParts } from "./show";

interface Snippet {
  meter?: { beatsPerBar: number; beatUnit: number };
  bars?: number;
  chords?: unknown[];
  drums?: Record<string, number[]>;
  bass?: unknown[];
}

const snippets = [...PARTS.matchAll(/```json\n([^]*?)```/g)].map(
  (m) => JSON.parse(m[1]!) as Snippet,
);

function songFor(s: Snippet) {
  const meter = s.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const bars = s.bars ?? 1;
  const length = (bars * meter.beatsPerBar * 192) / meter.beatUnit;
  return {
    version: 2,
    doc: {
      version: 2,
      kind: "song",
      title: "Pattern",
      key: "C",
      ppq: 48,
      defaults: { tempo: 100, meter, swing: 0, voicing: "voice-lead" },
      instruments: {},
      patches: {},
      sections: [
        {
          id: "a",
          name: "A",
          bars,
          overrides: {},
          chords: s.chords ?? [
            { start: 0, duration: length, root: { degree: 1 }, quality: "major" },
          ],
          drums: s.drums ?? {},
          parts: { bass: s.bass ?? [] },
          loops: [],
        },
      ],
      arrangement: ["a"],
    },
  };
}

describe("parts guide", () => {
  it("has drum and bass patterns", () => {
    expect(snippets.filter((s) => s.drums).length).toBeGreaterThanOrEqual(10);
    expect(snippets.filter((s) => s.bass).length).toBeGreaterThanOrEqual(8);
  });

  it.each(snippets.map((s, i) => [i + 1, s] as const))("pattern %i is valid", (_, snippet) => {
    const checked = checkJson(JSON.stringify(songFor(snippet)));
    if (!checked.ok) throw new Error(problemText(checked.problem));
    // Every bass note sounds (none lands where no chord does).
    expect(showParts(checked.envelope)).not.toContain("no chord sounding");
  });
});
