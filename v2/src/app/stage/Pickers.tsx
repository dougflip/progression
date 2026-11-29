/** Small sheets opened from the stage: the key picker (tap the key). */

import { KEY_NAMES, type KeyName } from "../../model/schema";
import { Sheet } from "../ui/controls";

export function KeySheet(props: {
  value: KeyName;
  onPick: (key: KeyName) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Key" onClose={props.onClose}>
      <div className="keypick" role="group" aria-label="Key">
        {KEY_NAMES.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === props.value}
            className={k === props.value ? "on" : ""}
            onClick={() => props.onPick(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <p className="d-sub">While playing, the new key starts at the next bar.</p>
    </Sheet>
  );
}
