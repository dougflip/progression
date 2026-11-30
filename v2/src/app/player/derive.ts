/**
 * Small pure rules the player components share: which position to show, which
 * chips are cued, the position line. Kept out of the components so they're tested.
 */

import type { ChipView, PlayerView } from "../../core/view";
import type { Position, Transport } from "../../model/runtime";
import type { Doc, SectionId } from "../../model/schema";
import type { DeepReadonly } from "../../model/types";

export const TOP: Position = { arrIdx: 0, lap: 0, bar: 0 };

/** The position the player shows: the audible bar while playing, else where ▶ starts. */
export function shownPosition(transport: Transport, audible: Position | undefined): Position {
  switch (transport.status) {
    case "playing":
      return audible ?? transport.at;
    case "paused":
      return transport.at;
    case "stopped":
      return transport.cue ?? TOP;
  }
}

/** The bar a jump or cue will land on in the shown section, if any. */
export function cuedBar(transport: Transport, view: PlayerView): number | undefined {
  switch (transport.status) {
    case "playing": {
      const j = transport.jump;
      if (j?.kind !== "chord") return undefined;
      return view.arrIdx === undefined || j.arrIdx === view.arrIdx ? j.bar : undefined;
    }
    case "paused":
      return transport.at.bar;
    case "stopped":
      return transport.cue?.bar;
  }
}

/** Jumps land on a bar, so every chord sounding in that bar is outlined. */
export function cuedChips(transport: Transport, view: PlayerView): Set<number> {
  const bar = cuedBar(transport, view);
  return new Set(
    bar === undefined
      ? []
      : view.chips.filter((c) => c.bars.includes(bar)).map((c) => c.chordIndex),
  );
}

/** Which of a chip's bar-progress dots is current (−1 when the bar isn't in the chip). */
export function chipBarIndex(chip: ChipView, bar: number): number {
  return chip.bars.indexOf(bar);
}

/** The action bar's position line, e.g. "Paused · Verse · bar 3". */
export function positionText(transport: Transport, view: PlayerView): string {
  const where = `${view.section.name} · bar ${view.section.bar + 1}/${view.section.bars}`;
  switch (transport.status) {
    case "playing":
      return where;
    case "paused":
      return `Paused · ${where}`;
    case "stopped":
      return transport.cue ? `Starts at · ${where}` : "Stopped";
  }
}

/**
 * How much of each SONG road segment is filled (0–1): entries before the current one
 * are full, later ones empty, and the current one fills bar by bar (and beat by beat
 * while playing). Nothing is filled while stopped without a cue.
 */
export function roadFill(
  transport: Transport,
  view: PlayerView,
  beat: number | undefined,
): number[] {
  const current = view.arrIdx;
  const showing = transport.status !== "stopped" || transport.cue !== undefined;
  return view.arrangement.map((e) => {
    if (!showing || current === undefined) return 0;
    if (e.arrIdx < current) return 1;
    if (e.arrIdx > current) return 0;
    const inBar =
      transport.status === "playing" && beat !== undefined
        ? (beat + 1) / view.meter.beatsPerBar
        : 0;
    return Math.min(1, (view.section.bar + inBar) / view.section.bars);
  });
}

/** Columns a chord tile spans on the stage's 4-column grid: one per bar, 1–4. */
export function tileSpan(chip: ChipView, barLength: number): number {
  return Math.min(4, Math.max(1, Math.round(chip.duration / barLength)));
}

/**
 * The section the ⚙ Loops tab records over: a queued section jump's target (`next`),
 * else the section on stage. Falls back to the doc's first section if an edit just
 * removed the one shown.
 */
export function loopsSection(
  doc: DeepReadonly<Doc>,
  transport: Transport,
  view: PlayerView,
): { id: SectionId; name: string; next: boolean } {
  const jump = transport.status === "playing" ? transport.jump : undefined;
  const queued = jump?.kind === "section" ? doc.arrangement[jump.arrIdx] : undefined;
  const want = queued ?? view.section.id;
  const sections = doc.sections as DeepReadonly<{ id: SectionId; name: string }[]>;
  const s = sections.find((x) => x.id === want) ?? sections[0]!;
  return { id: s.id, name: s.name, next: s.id === queued && queued !== view.section.id };
}
