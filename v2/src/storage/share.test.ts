import { describe, expect, it } from "vitest";
import { STARTERS } from "../app/starters";
import { blankSong } from "../core/blank";
import { addTake } from "../core/looper";
import { DEFAULT_PRACTICE } from "../core/settings";
import { decodeEnvelope } from "../model/envelope";
import type { LoopTake, SectionId, TakeId } from "../model/schema";
import {
  readImport,
  readLink,
  shareEnvelope,
  sharePracticeByDefault,
  shareUrl,
  SHARE_PARAM,
} from "./share";

const blues = STARTERS[0]!;
const cycle4 = STARTERS.find((s) => s.id === "cycle-4ths")!;
const take: LoopTake = {
  id: "t1" as TakeId,
  name: "Take 1",
  bars: 2,
  gain: 1,
  recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
};
const songWithTake = addTake(blankSong(), "a" as SectionId, take);
const APP = "https://example.test/progression/v2/";

describe("share envelope", () => {
  it("carries the doc without takes, and practice only when asked", () => {
    const env = shareEnvelope(songWithTake, DEFAULT_PRACTICE, false);
    expect(env).toEqual({ version: 2, doc: { ...blankSong() } });
    expect(songWithTake.sections[0].loops).toHaveLength(1); // the item keeps its take
    expect(shareEnvelope(blues.doc, cycle4.practice!, true).practice).toEqual(cycle4.practice);
  });

  it("shares practice by default only when it differs from the default", () => {
    expect(sharePracticeByDefault(DEFAULT_PRACTICE)).toBe(false);
    expect(sharePracticeByDefault(cycle4.practice!)).toBe(true);
    const muted = { ...DEFAULT_PRACTICE, mutes: { ...DEFAULT_PRACTICE.mutes, drums: true } };
    expect(sharePracticeByDefault(muted)).toBe(true);
  });

  it("a link round-trips through readLink", async () => {
    const env = shareEnvelope(cycle4.doc, cycle4.practice!, true);
    const url = await shareUrl(APP, env);
    expect(url.startsWith(`${APP}?${SHARE_PARAM}=`)).toBe(true);
    const param = new URL(url).searchParams.get(SHARE_PARAM)!;
    expect(await decodeEnvelope(param)).toEqual(env);
    expect(await readLink(param)).toEqual({ ok: true, envelope: env, hadTakes: false });
  });
});

describe("incoming", () => {
  it("a cut-short or foreign link is unreadable", async () => {
    expect(await readLink("not base64!")).toEqual({
      ok: false,
      problem: { kind: "unreadableLink" },
    });
    expect(await readLink("abc")).toEqual({ ok: false, problem: { kind: "unreadableLink" } });
  });

  it("a link that decodes but isn't valid lists the errors", async () => {
    const url = await shareUrl(APP, { version: 2, doc: { kind: "song" } } as never);
    const r = await readLink(new URL(url).searchParams.get(SHARE_PARAM)!);
    expect(r.ok).toBe(false);
    if (!r.ok && r.problem.kind === "invalid") expect(r.problem.errors.length).toBeGreaterThan(0);
    else throw new Error("expected invalid");
  });

  it("imports an envelope or a bare doc", () => {
    const env = { version: 2, doc: blues.doc, practice: cycle4.practice };
    expect(readImport(JSON.stringify(env))).toEqual({ ok: true, envelope: env, hadTakes: false });
    const bare = readImport(JSON.stringify(blues.doc));
    expect(bare.ok && bare.envelope).toEqual({ version: 2, doc: blues.doc });
  });

  it("drops takes from what comes in, and says so", () => {
    const r = readImport(JSON.stringify(songWithTake));
    expect(r.ok && r.hadTakes).toBe(true);
    expect(r.ok && r.envelope.doc.sections[0].loops).toEqual([]);
  });

  it("explains empty, non-JSON and invalid input", () => {
    expect(readImport("  ")).toEqual({ ok: false, problem: { kind: "empty" } });
    const notJson = readImport("{ nope");
    expect(!notJson.ok && notJson.problem.kind).toBe("notJson");
    const invalid = readImport(JSON.stringify({ ...blues.doc, tempo: 999 }));
    expect(!invalid.ok && invalid.problem.kind === "invalid" && invalid.problem.errors).toEqual([
      expect.stringMatching(/^doc\.tempo: /),
    ]);
  });
});
