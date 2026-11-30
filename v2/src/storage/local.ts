/**
 * The app's device storage (localStorage): the library, the mix levels and app
 * preferences, one key each. Every read is validated against the schema. A stored
 * library that no longer validates is kept under a backup key (never wiped) and the
 * app starts fresh. Storage is passed in, so tests use a plain map.
 */

import { z } from "zod";
import { AppPrefs, DEFAULT_LEVELS, LibraryStore, Mix } from "../model/schema";
import { freezeInDev } from "../model/types";

/** The bit of `Storage` this module uses. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const KEYS = {
  library: "progression-v2-library",
  mix: "progression-v2-mix",
  prefs: "progression-v2-prefs",
} as const;

export const DEFAULT_PREFS: AppPrefs = {
  version: 1,
  theme: "dark",
  keepAwake: true,
  loopOffsetMs: 0,
  silenceWhileRecording: false,
};
export const DEFAULT_MIX: Mix = { levels: { ...DEFAULT_LEVELS } };

export type LibraryLoad =
  | { kind: "none" } // first run
  | { kind: "loaded"; store: LibraryStore }
  /** Unreadable: the raw text was copied to `backupKey`. */
  | { kind: "invalid"; errors: string[]; backupKey: string };

export function loadLibrary(kv: KeyValueStore, now: number): LibraryLoad {
  const text = safeGet(kv, KEYS.library);
  if (text === null) return { kind: "none" };
  const parsed = LibraryStore.safeParse(parseJson(text));
  if (parsed.success) return { kind: "loaded", store: freezeInDev(parsed.data) };
  const backupKey = `${KEYS.library}-unreadable-${now}`;
  safeSet(kv, backupKey, text);
  return {
    kind: "invalid",
    errors: parsed.error.issues.map((i) => `${z.core.toDotPath(i.path)}: ${i.message}`),
    backupKey,
  };
}

/** Mix levels; anything unreadable falls back to the defaults (they're only levels). */
export function loadMix(kv: KeyValueStore): Mix {
  const parsed = Mix.safeParse(parseJson(safeGet(kv, KEYS.mix)));
  return parsed.success ? parsed.data : DEFAULT_MIX;
}

/** App preferences; each field that doesn't read falls back to its default. */
export function loadPrefs(kv: KeyValueStore): AppPrefs {
  const raw = parseJson(safeGet(kv, KEYS.prefs));
  const whole = AppPrefs.safeParse(raw);
  if (whole.success) return whole.data;
  if (typeof raw !== "object" || raw === null) return DEFAULT_PREFS;
  const fields = Object.fromEntries(
    Object.entries(DEFAULT_PREFS).map(([k, fallback]) => {
      const one = AppPrefs.shape[k as keyof AppPrefs].safeParse(
        (raw as Record<string, unknown>)[k],
      );
      return [k, one.success ? one.data : fallback];
    }),
  );
  return fields as AppPrefs;
}

/** Why a save didn't happen. Firefox calls a full store `NS_ERROR_DOM_QUOTA_REACHED`. */
export type SaveError =
  /** The browser refused to store more (storage full). */
  | { kind: "quotaExceeded" }
  /** Anything else: storage disabled, a private mode that refuses writes. */
  | { kind: "failed"; message: string };

export type SaveResult = { ok: true } | { ok: false; error: SaveError };

export const saveLibrary = (kv: KeyValueStore, store: LibraryStore) =>
  safeSet(kv, KEYS.library, JSON.stringify(store));
export const saveMix = (kv: KeyValueStore, mix: Mix) => safeSet(kv, KEYS.mix, JSON.stringify(mix));
export const savePrefs = (kv: KeyValueStore, prefs: AppPrefs) =>
  safeSet(kv, KEYS.prefs, JSON.stringify(prefs));

function parseJson(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
function safeGet(kv: KeyValueStore, key: string): string | null {
  try {
    return kv.getItem(key);
  } catch {
    return null; // storage disabled
  }
}
function safeSet(kv: KeyValueStore, key: string, value: string): SaveResult {
  try {
    kv.setItem(key, value);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: toSaveError(e) };
  }
}

function toSaveError(e: unknown): SaveError {
  const name = e instanceof DOMException || e instanceof Error ? e.name : "";
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED") {
    return { kind: "quotaExceeded" };
  }
  return { kind: "failed", message: e instanceof Error ? e.message : String(e) };
}
