import { describe, expect, it } from "vitest";
import { BuiltinPatchId, type PatchId } from "../model/schema";
import { builtinSounds, SOUND_LABELS, soundName } from "./sounds";

describe("sound labels", () => {
  it("names every built-in patch, without its id", () => {
    for (const id of BuiltinPatchId.options) {
      const label = SOUND_LABELS[id];
      expect(label.name).toBeTruthy();
      expect(label.description).toBeTruthy();
      expect(label.name).not.toContain("-v1");
    }
  });

  it("names refs: built-ins by label, custom patches by their key", () => {
    expect(soundName({ kind: "builtin", id: "epiano-fm-v1" })).toBe("Electric piano");
    expect(soundName({ kind: "custom", id: "warm-keys" as PatchId })).toBe("warm-keys (custom)");
  });

  it("offers each role only its own built-ins", () => {
    const ids = (role: "chords" | "bass" | "drums") => builtinSounds(role).map((r) => r.id);
    expect(ids("chords")).toEqual(["pad-v1", "piano-v1", "epiano-fm-v1", "crunch-v1"]);
    expect(ids("bass")).toEqual(["bass-v1", "bass-electric-v1"]);
    expect(ids("drums")).toEqual(["kit-v1"]);
  });
});
