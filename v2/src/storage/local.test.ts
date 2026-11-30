import { describe, expect, it } from "vitest";
import { STARTERS } from "../app/starters";
import type { ItemId } from "../model/schema";
import { firstRunLibrary } from "./library";
import {
  DEFAULT_MIX,
  DEFAULT_PREFS,
  KEYS,
  loadLibrary,
  loadMix,
  loadPrefs,
  saveLibrary,
  saveMix,
  savePrefs,
  type KeyValueStore,
} from "./local";

function memory(init: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("local storage", () => {
  const store = firstRunLibrary(STARTERS[0]!, "s1" as ItemId, 1);

  it("first run has no library", () => {
    expect(loadLibrary(memory(), 0)).toEqual({ kind: "none" });
  });

  it("library round-trips", () => {
    const kv = memory();
    expect(saveLibrary(kv, store)).toEqual({ ok: true });
    expect(loadLibrary(kv, 0)).toEqual({ kind: "loaded", store });
  });

  it("a failed save says why: storage full, or anything else", () => {
    const failing = (e: unknown): KeyValueStore => ({
      getItem: () => null,
      setItem: () => {
        throw e;
      },
    });
    expect(saveLibrary(failing(new DOMException("full", "QuotaExceededError")), store)).toEqual({
      ok: false,
      error: { kind: "quotaExceeded" },
    });
    expect(saveLibrary(failing(new Error("disabled")), store)).toEqual({
      ok: false,
      error: { kind: "failed", message: "disabled" },
    });
  });

  it("an unreadable library is backed up, never wiped", () => {
    const kv = memory({ [KEYS.library]: '{"version":1,"items":[]}' });
    const r = loadLibrary(kv, 42);
    expect(r.kind).toBe("invalid");
    if (r.kind !== "invalid") return;
    expect(r.errors.length).toBeGreaterThan(0);
    expect(kv.data.get(r.backupKey)).toBe('{"version":1,"items":[]}');
    expect(kv.data.get(KEYS.library)).toBe('{"version":1,"items":[]}');
  });

  it("mix and prefs round-trip, and fall back to defaults", () => {
    const kv = memory();
    expect(loadMix(kv)).toEqual(DEFAULT_MIX);
    expect(loadPrefs(kv)).toEqual(DEFAULT_PREFS);
    const mix = { levels: { ...DEFAULT_MIX.levels, drums: 30 } };
    saveMix(kv, mix);
    savePrefs(kv, { ...DEFAULT_PREFS, theme: "light" });
    expect(loadMix(kv)).toEqual(mix);
    expect(loadPrefs(kv).theme).toBe("light");
  });

  it("prefs saved before silenceWhileRecording keep their values; it starts off", () => {
    const kv = memory({
      [KEYS.prefs]: '{"version":1,"theme":"light","keepAwake":false,"loopOffsetMs":120}',
    });
    expect(loadPrefs(kv)).toEqual({
      version: 1,
      theme: "light",
      keepAwake: false,
      loopOffsetMs: 120,
      silenceWhileRecording: false,
    });
  });

  it("prefs keep each field that still reads", () => {
    const kv = memory({ [KEYS.prefs]: '{"version":1,"theme":"light","keepAwake":"yes"}' });
    expect(loadPrefs(kv)).toEqual({ ...DEFAULT_PREFS, theme: "light" });
  });

  it("a full or disabled storage is reported, not thrown", () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    expect(saveMix(full, DEFAULT_MIX)).toEqual({ ok: false, error: { kind: "quotaExceeded" } });
  });
});
