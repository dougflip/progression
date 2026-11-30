/**
 * The app's one engine, outside React: it outlives renders (and StrictMode's
 * double mount) and pulls the open item at every bar, so edits land on the next
 * bar. The app tells it what's open with `setOpenItem`.
 */

import { generateSong } from "../core/generate";
import { STYLES } from "../core/styles";
import { makeEngine } from "../engine/engine";
import { loadDrumSamples } from "../engine/patches";
import type { EngineSource } from "../model/runtime";
import type { Doc, Practice, Song } from "../model/schema";
import type { DeepReadonly } from "../model/types";

type R<T> = DeepReadonly<T>;

/** Docs are immutable, so a backing track's song is generated once per doc value. */
const songs = new WeakMap<object, R<Song>>();
function songOf(doc: R<Doc>): R<Song> {
  if (doc.kind === "song") return doc;
  let song = songs.get(doc);
  if (!song) songs.set(doc, (song = generateSong(doc, STYLES)));
  return song;
}

export function toSource(doc: R<Doc>, practice: R<Practice>): EngineSource {
  return { song: songOf(doc), practice, doc };
}

let open: EngineSource | undefined;

export const engine = makeEngine({ sampleBaseUrl: `${import.meta.env.BASE_URL}v2/samples/` });
engine.setSource(openSource);
loadDrumSamples(`${import.meta.env.BASE_URL}samples/`);

/** What the engine plays from its next bar: the open item. */
export function openSource(): EngineSource {
  if (!open) throw new Error("nothing is open");
  return open;
}

/** What the engine plays from the next bar. Mutes apply at once. */
export function setOpenItem(doc: R<Doc>, practice: R<Practice>): void {
  const prevMutes = open?.practice.mutes;
  open = toSource(doc, practice);
  if (prevMutes !== practice.mutes) engine.setMutes(practice.mutes as Practice["mutes"]);
}
