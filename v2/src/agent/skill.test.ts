/** The agent skill's examples pass the same checks as agent output. */
import { describe, expect, it } from "vitest";
import SKILL from "../../../.claude/skills/progression-song/SKILL.md?raw";
import { checkJson, problemText } from "./link";

const examples = [...SKILL.matchAll(/```json\n([^]*?)```/g)].map((m) => m[1]!);

describe("progression-song skill", () => {
  it("has examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
  });

  it.each(examples.map((json, i) => [i + 1, json] as const))("example %i is valid", (_, json) => {
    const checked = checkJson(json);
    if (!checked.ok) throw new Error(problemText(checked.problem));
  });
});
