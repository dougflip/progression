/**
 * Getting songs in and out: the envelope a link carries, and reading what comes
 * back in (a `?s=` link, or pasted JSON: a doc or an envelope). Every way in is
 * validated against the schema and loses its takes (their audio never travels).
 */

import { withoutTakes } from "../core/looper";
import { isDefaultPractice } from "../core/practice";
import { decodeEnvelope, encodeEnvelope, validateEnvelope, wrapDoc } from "../model/envelope";
import type { Doc, Practice, ShareEnvelope } from "../model/schema";
import type { DeepReadonly } from "../model/types";

type R<T> = DeepReadonly<T>;

/** URLs longer than this can break in some chat apps and browsers. */
export const LONG_URL = 2000;

/** The link param. */
export const SHARE_PARAM = "s";

/** What a link for this item carries: the doc without takes, and practice if asked. */
export function shareEnvelope(
  doc: R<Doc>,
  practice: R<Practice>,
  includePractice: boolean,
): ShareEnvelope {
  const env: R<ShareEnvelope> = includePractice
    ? { version: 2, doc, practice }
    : { version: 2, doc };
  return withoutTakes(env);
}

/** Practice is shared by default when it differs from the default. */
export const sharePracticeByDefault = (practice: R<Practice>) => !isDefaultPractice(practice);

/** `appUrl` is the app's address ending in `/`, e.g. https://…/progression/v2/. */
export async function shareUrl(appUrl: string, env: R<ShareEnvelope>): Promise<string> {
  return `${appUrl}?${SHARE_PARAM}=${await encodeEnvelope(env)}`;
}

export type IncomingProblem =
  | { kind: "empty" }
  | { kind: "notJson"; message: string }
  /** The link's text was cut short or isn't one of ours. */
  | { kind: "unreadableLink" }
  /** Schema or cross-field rule failures, one readable line each. */
  | { kind: "invalid"; errors: string[] };

export type Incoming =
  | { ok: true; envelope: ShareEnvelope; hadTakes: boolean }
  | { ok: false; problem: IncomingProblem };

/** Validated, takes removed. */
function accept(input: unknown): Incoming {
  const valid = validateEnvelope(input);
  if (!valid.ok) return { ok: false, problem: { kind: "invalid", errors: valid.errors } };
  const envelope = valid.value;
  const hadTakes = envelope.doc.sections.some((s) => (s.loops ?? []).length > 0);
  return { ok: true, envelope: hadTakes ? withoutTakes(envelope) : envelope, hadTakes };
}

/** Pasted JSON: an envelope, or a bare doc. */
export function readImport(text: string): Incoming {
  if (!text.trim()) return { ok: false, problem: { kind: "empty" } };
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch (e) {
    return { ok: false, problem: { kind: "notJson", message: (e as Error).message } };
  }
  return accept(wrapDoc(input));
}

/** A `?s=` param. */
export async function readLink(param: string): Promise<Incoming> {
  let input: unknown;
  try {
    input = await decodeEnvelope(param);
  } catch {
    return { ok: false, problem: { kind: "unreadableLink" } };
  }
  return accept(input);
}
