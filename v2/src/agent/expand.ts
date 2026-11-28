/**
 * Backing track → the song it generates, as editable JSON: the style's drums and
 * bass written out note by note, so an agent can change one part and keep the rest.
 * Practice carries over. Sections keep their `seed` (what "Regenerate" rebuilds from).
 */

import { generateSong } from "../core/generate";
import { STYLES } from "../core/styles";
import type { ShareEnvelope } from "../model/schema";
import type { DeepReadonly } from "../model/types";

export function expandEnvelope(envelope: DeepReadonly<ShareEnvelope>): ShareEnvelope {
  const { $comment: _, ...rest } = structuredClone(envelope) as ShareEnvelope;
  if (rest.doc.kind === "song") return rest;
  return { ...rest, doc: structuredClone(generateSong(rest.doc, STYLES)) };
}

/**
 * JSON that stays readable for long parts: a value goes on one line when it fits
 * in `width` columns (so tick arrays and notes are one line each), else it's
 * broken over lines like `JSON.stringify(v, null, 2)`.
 */
export function compactJson(value: unknown, width = 100): string {
  return write(value, "", width);
}

function write(value: unknown, indent: string, width: number): string {
  const flat = JSON.stringify(value, null, 1)?.replace(/\n\s*/g, " ");
  if (flat === undefined) return "null";
  if (typeof value !== "object" || value === null || indent.length + flat.length <= width) {
    return flat.replace(/\[ /g, "[").replace(/ \]/g, "]");
  }
  const inner = indent + "  ";
  if (Array.isArray(value) && value.every((v) => typeof v !== "object" || v === null)) {
    // Ticks and the like: filled line by line, like a paragraph.
    const lines: string[] = [];
    let line = "";
    for (const item of value.map((v) => JSON.stringify(v))) {
      if (line && inner.length + line.length + item.length + 2 > width) {
        lines.push(line);
        line = "";
      }
      line += line ? ` ${item},` : `${item},`;
    }
    lines.push(line.slice(0, -1));
    return `[\n${lines.map((l) => inner + l).join("\n")}\n${indent}]`;
  }
  if (Array.isArray(value)) {
    return `[\n${value.map((v) => inner + write(v, inner, width)).join(",\n")}\n${indent}]`;
  }
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  return `{\n${entries
    .map(([k, v]) => `${inner}${JSON.stringify(k)}: ${write(v, inner, width)}`)
    .join(",\n")}\n${indent}}`;
}
