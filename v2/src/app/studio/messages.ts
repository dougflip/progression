/** Text for the studio's typed outcomes: one exhaustive switch per type. */

import type { ProgressionProblem } from "../../core/edit";
import type { BarsProblem, EditProblem } from "../../core/sectionEdit";
import { isEmptyCut, type Cut, type SectionCut } from "../../core/time";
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

/** "a, b and c". */
function andList(parts: readonly string[]): string {
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]!;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "drops 8 drum hits and shortens 1 bass note" (a non-empty cut). */
function cutVerbs(cut: Cut): string {
  const dropped = [
    cut.chords && count(cut.chords, "chord", "chords"),
    cut.hits && count(cut.hits, "drum hit", "drum hits"),
    cut.notes && count(cut.notes, "bass note", "bass notes"),
  ].filter((p): p is string => Boolean(p));
  const shorter = [
    cut.shortChords && count(cut.shortChords, "chord", "chords"),
    cut.shortNotes && count(cut.shortNotes, "bass note", "bass notes"),
  ].filter((p): p is string => Boolean(p));
  return [
    dropped.length > 0 && `drops ${andList(dropped)}`,
    shorter.length > 0 && `shortens ${andList(shorter)}`,
  ]
    .filter((p): p is string => Boolean(p))
    .join(dropped.length > 1 ? ", and " : " and ");
}

/**
 * What a meter change would lose, for its confirm: "3/4 drops 8 drum hits and
 * shortens 2 chords at the end of each bar in “Verse”, and drops 4 drum hits in
 * “Chorus”."
 */
export function meterCutText(meter: string, cuts: readonly SectionCut[]): string {
  const each = cuts.map(
    (c, i) => `${cutVerbs(c.cut)} ${i === 0 ? "at the end of each bar " : ""}in “${c.name}”`,
  );
  const list = each.length > 1 ? `${each.slice(0, -1).join(", ")}, and ${each.at(-1)}` : each[0];
  return `${meter} ${list}.`;
}

/** What fewer bars would lose, for its confirm (undefined: nothing). */
export function barsCutText(bars: number, cut: Cut, name: string): string | undefined {
  if (isEmptyCut(cut)) return undefined;
  return `${count(bars, "bar", "bars")} ${cutVerbs(cut)} at the end of “${name}”.`;
}

/** Why an edit in the section editor wasn't made. Nothing changed. */
export function editProblemText(problem: EditProblem): string {
  switch (problem.kind) {
    case "occupied":
      return "Something already starts there. Pick an empty cell, or tap what's there to change it.";
    case "outside":
      return "That would go past the end of the section.";
    case "overlaps":
      return "That would run into another chord. Make room first.";
    default:
      return assertNever(problem);
  }
}

/** Why a section can't have that many bars. */
export function barsProblemText(problem: BarsProblem, name: string): string {
  switch (problem.kind) {
    case "range":
      return `A section has ${problem.min} to ${problem.max} bars.`;
    case "shorterThanTake":
      return `“${name}” has a ${problem.takeBars}-bar recording, so it can't be shorter. Delete the recording first.`;
    default:
      return assertNever(problem);
  }
}
