/**
 * Shared controls: the sheet (slides up from the bottom, Close at top right; a side
 * panel on wide screens), a segmented picker and an on/off switch.
 */

import { useEffect, type ReactNode } from "react";

/** Joins the class names that are set: `cx("tile", active && "cur")`. */
export function cx(...names: (string | false | undefined)[]): string | undefined {
  return names.filter(Boolean).join(" ") || undefined;
}

export function Sheet(props: { title: string; children: ReactNode; onClose: () => void }) {
  const { title, children, onClose } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="grab" />
        <div className="sheet-top">
          <b>{title}</b>
          <button type="button" className="chipbtn" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

export function Seg<T extends string>(props: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={props.label}>
      {props.options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === props.value}
          className={value === props.value ? "on" : ""}
          onClick={() => props.onChange(value)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Switch(props: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      className="tgl"
      onClick={() => props.onChange(!props.on)}
    >
      <span>
        <b>{props.label}</b>
        <small>{props.hint}</small>
      </span>
      <span className={`sw ${props.on ? "on" : ""}`}>
        <i />
      </span>
    </button>
  );
}

/** Where a setting is saved: "this device only" vs "saved with practice". */
export function Where({ children }: { children: ReactNode }) {
  return <p className="where">{children}</p>;
}
