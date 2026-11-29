/**
 * Starters: v1's built-in presets, loaded into Scratch. They're the `starter-*`
 * fixtures (frozen and tested), so the app plays exactly what the tests check.
 */

import { validateEnvelope } from "../model/envelope";
import type { Starter } from "../storage/library";

const files = import.meta.glob<unknown>("../../fixtures/starter-*.json", {
  import: "default",
  eager: true,
});

/** Shown in this order; the first is Scratch on first run. */
const ORDER = ["12-bar-blues", "i-vi-ii-v", "otherside", "cycle-4ths", "cycle-5ths"];

export const STARTERS: readonly Starter[] = Object.entries(files)
  .map(([path, raw]): Starter => {
    const id = path.replace(/^.*\/starter-|\.json$/g, "");
    const result = validateEnvelope(raw);
    if (!result.ok) throw new Error(`starter ${id} is invalid: ${result.errors.join("; ")}`);
    const { doc, practice } = result.value;
    if (doc.kind !== "backingTrack") throw new Error(`starter ${id} isn't a backing track`);
    return practice ? { id, doc, practice } : { id, doc };
  })
  .sort((a, b) => rank(a.id) - rank(b.id));

function rank(id: string) {
  const i = ORDER.indexOf(id);
  return i === -1 ? ORDER.length : i;
}
