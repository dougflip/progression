import { useState } from "react";

/**
 * A name renamed in place (a section, a take): Enter or leaving the field saves, Escape
 * or blank text puts the old name back. `onDone(undefined)`: nothing changed.
 */
export function NameField(props: {
  label: string;
  name: string;
  onDone: (name: string | undefined) => void;
}) {
  const [text, setText] = useState(props.name);
  return (
    <input
      className="text sec-name"
      aria-label={props.label}
      maxLength={40}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- opened by tapping Rename
      autoFocus
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => props.onDone(text.trim() && text !== props.name ? text : undefined)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(props.name);
          props.onDone(undefined);
        }
      }}
    />
  );
}
