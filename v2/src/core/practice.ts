/** Practice editing rules: cycle changes and custom key lists. Pure. */

import { Channel, KeyName, type Cycle, type Practice } from "../model/schema";
import type { DeepReadonly, NonEmpty } from "../model/types";

export type KeyListResult = { ok: true; keys: NonEmpty<KeyName> } | { ok: false; error: string };

/**
 * Reads a custom cycle's keys from text, e.g. "A E D G", "bb, f#", "E♭ B♭".
 * Case-insensitive; ♭/♯ are accepted; spelling is kept (F# and Gb differ).
 */
export function parseKeyList(text: string): KeyListResult {
  const tokens = text
    .replace(/♭/g, "b")
    .replace(/♯/g, "#")
    .split(/[\s,]+/)
    .filter(Boolean);
  if (tokens.length === 0) return { ok: false, error: "enter at least one key, e.g. A E D G" };
  const keys: KeyName[] = [];
  for (const t of tokens) {
    const name = t[0]!.toUpperCase() + t.slice(1).toLowerCase();
    const parsed = KeyName.safeParse(name);
    if (!parsed.success) return { ok: false, error: `"${t}" is not a key` };
    keys.push(parsed.data);
  }
  return { ok: true, keys: keys as NonEmpty<KeyName> };
}

export type CycleKind = Cycle["kind"];

/**
 * A practice with a new cycle. `custom` needs its keys (the UI remembers the list
 * while another cycle is chosen, since the saved data drops it).
 */
export function withCycle(
  practice: DeepReadonly<Practice>,
  kind: CycleKind,
  customKeys?: NonEmpty<KeyName>,
): Practice {
  const base = structuredClone(practice) as Practice;
  switch (kind) {
    case "none":
    case "fourths":
    case "fifths":
      return { ...base, cycle: { kind } };
    case "custom":
      if (!customKeys) throw new Error("a custom cycle needs its keys");
      return { ...base, cycle: { kind, keys: [...customKeys] as NonEmpty<KeyName> } };
  }
}

/**
 * A custom cycle's keys after tapping `key`: added at the end (keys play in tap
 * order), or removed if it's there. The last key can't be removed (a custom cycle
 * needs one), so the list is returned unchanged.
 */
export function toggleKey(keys: readonly KeyName[], key: KeyName): NonEmpty<KeyName> {
  if (!keys.includes(key)) return [...keys, key] as KeyName[] as NonEmpty<KeyName>;
  const rest = keys.filter((k) => k !== key);
  return (rest.length ? rest : [...keys]) as NonEmpty<KeyName>;
}

/** Whether a practice is the default one (no cycle, Go on, nothing muted). */
export function isDefaultPractice(practice: DeepReadonly<Practice>): boolean {
  return (
    practice.cycle.kind === "none" &&
    practice.advance === "auto" &&
    Channel.options.every((ch) => !practice.mutes[ch])
  );
}

/** "4ths", "5ths" or the custom keys, e.g. "A E D G". */
export function cycleText(cycle: DeepReadonly<Cycle>): string | undefined {
  switch (cycle.kind) {
    case "none":
      return undefined;
    case "fourths":
      return "4ths";
    case "fifths":
      return "5ths";
    case "custom":
      return cycle.keys.join(" ");
  }
}

/** What a practice changes from the default, in short phrases (empty = defaults). */
export function practiceSummary(practice: DeepReadonly<Practice>): string[] {
  const parts: string[] = [];
  const cycle = cycleText(practice.cycle);
  if (cycle) parts.push(`cycle ${cycle}`);
  if (practice.advance === "manual") parts.push("repeat each section");
  const muted = Channel.options.filter((ch) => practice.mutes[ch]);
  if (muted.length) parts.push(`${muted.join(" + ")} muted`);
  return parts;
}
