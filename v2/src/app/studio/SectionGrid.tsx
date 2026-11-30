/**
 * The section editor's grid: a bar ruler, the chords, the drum lanes (the rest under
 * "+ more"), the bass notes, the takes, and the playhead. It draws `gridView` and
 * reports taps; the editor decides what they do. It scrolls sideways (`scroller`).
 */

import type { CSSProperties, Ref } from "react";
import type { GroovePart } from "../../core/generate";
import type { CellView, GridView } from "../../core/grid";
import type { DrumInstrument } from "../../model/schema";
import { cx } from "../ui/controls";
import type { Selection, Tool } from "./SectionEditor";

export interface GridProps {
  /** The scrolling element (the editor follows the playhead with it). */
  scroller?: Ref<HTMLDivElement> | undefined;
  /** The user scrolled or touched the grid by hand. */
  onManualScroll?: (() => void) | undefined;
  view: GridView;
  tool: Tool;
  sel: Selection | undefined;
  sounding: number | undefined;
  /** In cells. */
  playhead: number | undefined;
  moreDrums: boolean;
  onMoreDrums: (open: boolean) => void;
  onChordCell: (cell: CellView) => void;
  onChordBlock: (index: number) => void;
  onDrumCell: (drum: DrumInstrument, cell: CellView) => void;
  onBassCell: (cell: CellView) => void;
  onNoteBlock: (index: number) => void;
  onStartOver: (part: GroovePart) => void;
  onLoops: () => void;
}

/** A position in cells, for `left` / `width`. */
const cells = (n: number) => `calc(var(--cell) * ${n})`;

export function Grid({ scroller, ...props }: GridProps) {
  const { view, sel } = props;
  const lineClass = (c: CellView) => cx("g-cell", c.line !== "none" && c.line);
  const verb = props.tool === "draw" ? "Draw" : "Erase";
  const drumLanes = props.moreDrums ? [...view.drums, ...view.moreDrums] : view.drums;
  return (
    <div
      ref={scroller}
      className={cx("grid", props.tool === "erase" && "erasing")}
      style={{ "--cpb": view.cellsPerBar } as CSSProperties}
      onPointerDown={props.onManualScroll}
      onWheel={props.onManualScroll}
      onTouchStart={props.onManualScroll}
    >
      <div className="g-inner">
        <div className="g-lane ruler" aria-hidden="true">
          <span className="g-lbl">bar</span>
          <div className="g-cells">
            {view.cells.map((c, i) => (
              <span key={i} className={lineClass(c)}>
                {c.line === "bar" && Math.floor(i / view.cellsPerBar) + 1}
              </span>
            ))}
          </div>
        </div>

        <div className="g-lane tall" role="group" aria-label="Chords">
          <span className="g-lbl">Chords</span>
          <div className="g-cells">
            {view.cells.map((c, i) => (
              <button
                key={i}
                type="button"
                className={lineClass(c)}
                aria-label={`${verb} a chord at ${c.place}`}
                onClick={() => props.onChordCell(c)}
              />
            ))}
            {view.chords.map((b) => (
              <button
                key={b.index}
                type="button"
                className={cx(
                  "g-block",
                  sel?.kind === "chord" && sel.index === b.index && "sel",
                  props.sounding === b.index && "playing",
                )}
                style={{ left: cells(b.left), width: cells(b.width) }}
                aria-pressed={sel?.kind === "chord" && sel.index === b.index}
                aria-label={`Chord ${b.numeral} ${b.name}`}
                onClick={() => props.onChordBlock(b.index)}
              >
                {b.numeral}
                <small>{b.name}</small>
              </button>
            ))}
          </div>
        </div>

        <PartHeader
          icon="🥁"
          name="Drums"
          origin={view.origins.drums}
          part="drums"
          onStartOver={props.onStartOver}
        />
        {drumLanes.map((lane) => (
          <div key={lane.drum} className="g-lane" role="group" aria-label={lane.label}>
            <span className="g-lbl">{lane.label}</span>
            <div className="g-cells">
              {view.cells.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className={cx(lineClass(c), lane.hits[i] && "hit")}
                  aria-pressed={lane.hits[i]}
                  aria-label={`${lane.label} at ${c.place}`}
                  onClick={() => props.onDrumCell(lane.drum, c)}
                />
              ))}
            </div>
          </div>
        ))}
        {view.moreDrums.length > 0 && (
          <div className="g-lane g-morerow">
            <button
              type="button"
              className="g-more"
              aria-expanded={props.moreDrums}
              onClick={() => props.onMoreDrums(!props.moreDrums)}
            >
              {props.moreDrums
                ? "Fewer drums"
                : `+ more: ${view.moreDrums.map((d) => d.label).join(", ")}`}
            </button>
          </div>
        )}

        <PartHeader
          icon="🎸"
          name="Bass"
          origin={view.origins.bass}
          part="bass"
          onStartOver={props.onStartOver}
        />
        <div className="g-lane" role="group" aria-label="Bass notes">
          <span className="g-lbl">notes</span>
          <div className="g-cells">
            {view.cells.map((c, i) => (
              <button
                key={i}
                type="button"
                className={lineClass(c)}
                aria-label={`${verb} a bass note at ${c.place}`}
                onClick={() => props.onBassCell(c)}
              />
            ))}
            {view.bass.map((n) => (
              <button
                key={n.index}
                type="button"
                className={cx("g-note", sel?.kind === "note" && sel.index === n.index && "sel")}
                style={{ left: cells(n.left), width: cells(n.width) }}
                aria-pressed={sel?.kind === "note" && sel.index === n.index}
                aria-label={`Bass note ${n.label}`}
                onClick={() => props.onNoteBlock(n.index)}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>

        {view.takes.length === 0 ? (
          <div className="g-lane" role="group" aria-label="Loops">
            <span className="g-lbl">🎙 Loops</span>
            <div className="g-cells g-empty">
              <button type="button" className="g-more" onClick={props.onLoops}>
                Record over this section…
              </button>
            </div>
          </div>
        ) : (
          view.takes.map((t, i) => (
            <div key={t.id} className="g-lane" role="group" aria-label={`Loop ${t.name}`}>
              <span className="g-lbl">{i === 0 ? "🎙 Loops" : ""}</span>
              <div className="g-cells">
                <button
                  type="button"
                  className={cx("g-take", t.muted && "muted")}
                  style={{ width: cells(t.width) }}
                  onClick={props.onLoops}
                >
                  {t.name} · {t.bars} {t.bars === 1 ? "bar" : "bars"}
                  {t.muted && " · off"}
                </button>
              </div>
            </div>
          ))
        )}

        {props.playhead !== undefined && (
          <div
            className="g-head"
            aria-hidden="true"
            style={{ left: `calc(var(--lbl) + ${cells(props.playhead)})` }}
          />
        )}
      </div>
    </div>
  );
}

function PartHeader(
  props: Pick<GridProps, "onStartOver"> & {
    icon: string;
    name: string;
    origin: string;
    part: GroovePart;
  },
) {
  return (
    <div className="g-lane grp">
      <div className="g-grp">
        <b>
          {props.icon} {props.name}
        </b>
        <span className="muted">{props.origin}</span>
        <button
          type="button"
          className="chipbtn"
          aria-label={`Start the ${props.part} over from a groove`}
          onClick={() => props.onStartOver(props.part)}
        >
          Start over from… ▾
        </button>
      </div>
    </div>
  );
}
