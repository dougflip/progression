/** Keep Scratch: name it and save it as a new item. In the library and the studio. */

import { useState } from "react";

export function KeepForm(props: { title: string; onKeep: (title: string) => void }) {
  const [name, setName] = useState(props.title);
  return (
    <form
      className="lib-keep"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) props.onKeep(name);
      }}
    >
      <input
        className="text"
        aria-label="Name to keep it as"
        placeholder="Name it to keep it"
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="chipbtn" disabled={!name.trim()}>
        Keep
      </button>
    </form>
  );
}
