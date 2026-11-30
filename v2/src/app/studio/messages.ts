/** Text for the studio's typed outcomes: one exhaustive switch per type. */

import type { ProgressionProblem } from "../../core/edit";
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
