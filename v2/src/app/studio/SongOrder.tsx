/**
 * The song order as a road map: runs of a section folded ("Verse ×2"), each in its
 * section's colour. Tap one to move it earlier or later, or play it more or fewer
 * times in a row; the buttons below add a section at the end. Phone first: move
 * buttons, no drag.
 */

import { useState, type CSSProperties } from "react";
import type { OrderGroupView, SectionCardView } from "../../core/view";
import type { SectionId } from "../../model/schema";
import { cx } from "../ui/controls";

export interface SongOrderProps {
  groups: OrderGroupView[];
  sections: readonly Pick<SectionCardView, "id" | "name" | "color">[];
  onMove: (group: number, direction: -1 | 1) => void;
  onCount: (group: number, count: number) => void;
  onAppend: (sectionId: SectionId) => void;
}

const colour = (c: number) => ({ "--c": `var(--sec-${c})` }) as CSSProperties;

export function SongOrder(props: SongOrderProps) {
  const { groups } = props;
  const [picked, setPicked] = useState<number>();
  // A pick past the end (the order got shorter) picks nothing.
  const sel = picked !== undefined && picked < groups.length ? picked : undefined;
  const group = sel === undefined ? undefined : groups[sel];
  const total = groups.reduce((n, g) => n + g.count, 0);

  return (
    <div className="order">
      <div className="road-edit" role="group" aria-label="Song order">
        {groups.map((g, i) => (
          <span key={`${g.start}-${g.sectionId}`} className="rc-wrap">
            {i > 0 && (
              <span className="arrow" aria-hidden="true">
                →
              </span>
            )}
            <button
              type="button"
              className={cx("rc", sel === i && "sel")}
              style={colour(g.color)}
              aria-pressed={sel === i}
              aria-label={`${g.name}${g.count > 1 ? ` ×${g.count}` : ""}`}
              onClick={() => setPicked(sel === i ? undefined : i)}
            >
              {g.name}
              {g.count > 1 && <small>×{g.count}</small>}
            </button>
          </span>
        ))}
      </div>
      {group && sel !== undefined && (
        <div className="order-tools" role="group" aria-label={`Change ${group.name}`}>
          <button
            type="button"
            className="chipbtn"
            disabled={sel === 0}
            onClick={() => {
              props.onMove(sel, -1);
              setPicked(sel - 1);
            }}
          >
            ◀ Earlier
          </button>
          <button
            type="button"
            className="chipbtn"
            disabled={sel === groups.length - 1}
            onClick={() => {
              props.onMove(sel, 1);
              setPicked(sel + 1);
            }}
          >
            Later ▶
          </button>
          <button
            type="button"
            className="chipbtn"
            aria-label="Play it once less"
            disabled={total === 1}
            onClick={() => {
              props.onCount(sel, group.count - 1);
              if (group.count === 1) setPicked(undefined);
            }}
          >
            {group.count === 1 ? "Remove" : "−1"}
          </button>
          <button
            type="button"
            className="chipbtn"
            aria-label="Play it once more"
            onClick={() => props.onCount(sel, group.count + 1)}
          >
            +1
          </button>
        </div>
      )}
      <div className="order-add" role="group" aria-label="Add to the song order">
        <span className="muted">Add:</span>
        {props.sections.map((s) => (
          <button
            key={s.id}
            type="button"
            className="chipbtn rc-add"
            style={colour(s.color)}
            onClick={() => props.onAppend(s.id)}
          >
            + {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
