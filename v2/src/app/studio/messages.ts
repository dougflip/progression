/** Text for the studio's typed outcomes: one exhaustive switch per type. */

import type { ProgressionProblem } from "../../core/edit";
import type { Cut, SectionCut } from "../../core/time";
import { assertNever } from "../../model/types";

/** Why a progression wasn't used. The section keeps playing its last good one. */
export function progressionProblemText(problem: ProgressionProblem): {
  text: string;
  errors: string[];
} {
  switch (problem.kind) {
    case "unreadable":
      return { text: "Not a progression yet:", errors: problem.errors };
    case "tooLong":
      return {
        text: `That's ${problem.bars} bars; a section can have up to ${problem.max}.`,
        errors: [],
      };
    case "shorterThanTake":
      return {
        text: `That's ${problem.bars} bars, shorter than this section's ${problem.takeBars}-bar recording. Delete the recording first, or keep the section at least that long.`,
        errors: [],
      };
    case "invalid":
      return { text: "That progression can't be used:", errors: problem.errors };
    default:
      return assertNever(problem);
  }
}

/** "2 chords, 8 drum hits and 3 bass notes". */
function cutList(cut: Cut): string {
  const parts = [
    cut.chords && `${cut.chords} ${cut.chords === 1 ? "chord" : "chords"}`,
    cut.hits && `${cut.hits} drum ${cut.hits === 1 ? "hit" : "hits"}`,
    cut.notes && `${cut.notes} bass ${cut.notes === 1 ? "note" : "notes"}`,
  ].filter((p): p is string => Boolean(p));
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]!;
}

/**
 * What a meter change would lose, for its confirm: "3/4 drops 2 chords and 8 drum
 * hits from the end of each bar in “Verse”, and 4 drum hits in “Chorus”."
 */
export function meterCutText(meter: string, cuts: readonly SectionCut[]): string {
  const each = cuts.map(
    (c, i) => `${cutList(c.cut)} ${i === 0 ? "from the end of each bar " : ""}in “${c.name}”`,
  );
  const list = each.length > 1 ? `${each.slice(0, -1).join(", ")} and ${each.at(-1)}` : each[0];
  return `${meter} drops ${list}.`;
}
