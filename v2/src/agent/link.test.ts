import { describe, expect, it } from "vitest";
import { decodeEnvelope, validateEnvelope } from "../model/envelope";
import type { ShareEnvelope } from "../model/schema";
import { APP_URLS, checkJson, formatSummary, makeLink, problemText, wrapDoc } from "./link";

const fixtures = import.meta.glob<ShareEnvelope>(["../../fixtures/*.json", "!**/frozen.json"], {
  import: "default",
  eager: true,
});
const fixture = (name: string) => fixtures[`../../fixtures/${name}.json`]!;
const text = (value: unknown) => JSON.stringify(value);

async function paramOf(url: string) {
  return decodeEnvelope(new URL(url).searchParams.get("s")!);
}

describe("makeLink", () => {
  it.each(Object.keys(fixtures))("round-trips %s", async (path) => {
    const env = fixtures[path]!;
    const result = await makeLink(text(env), APP_URLS.deployed);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.url.startsWith(`${APP_URLS.deployed}?s=`)).toBe(true);
    const { $comment: _, ...withoutNote } = env;
    const decoded = await paramOf(result.url);
    expect(decoded).toEqual(withoutNote);
    expect(validateEnvelope(decoded).ok).toBe(true);
  });

  it("accepts a bare doc and wraps it in an envelope", async () => {
    const doc = fixture("starter-i-vi-ii-v").doc;
    const result = await makeLink(text(doc), APP_URLS.local);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.url.startsWith(APP_URLS.local)).toBe(true);
      expect(await paramOf(result.url)).toEqual({ version: 2, doc });
    }
  });
});

describe("checkJson problems", () => {
  it("reports JSON that doesn't parse", () => {
    const checked = checkJson("{ nope");
    expect(checked.ok || checked.problem.kind).toBe("notJson");
  });

  it("reports every schema and cross-field problem, one line each", () => {
    const env = structuredClone(fixture("starter-i-vi-ii-v")) as ShareEnvelope;
    if (env.doc.kind !== "backingTrack") throw new Error("expected a backing track");
    env.doc.tempo = 999;
    env.doc.arrangement = ["a" as never, "chorus" as never];
    env.doc.sections[0]!.progression = "I vi ii Q";
    const checked = checkJson(text(env));
    expect(checked.ok).toBe(false);
    if (checked.ok || checked.problem.kind !== "invalid") throw new Error("expected invalid");
    expect(checked.problem.errors).toEqual([
      expect.stringMatching(/^doc\.tempo: /),
      expect.stringMatching(/^doc\.sections\[0\]\.progression: .*Q/),
      'doc.arrangement[1]: no section with id "chorus"',
    ]);
    expect(problemText(checked.problem)).toMatch(/^Doesn't match the schema:\n {2}doc\.tempo/);
  });

  it("refuses takes: their audio can't travel in a link", () => {
    const song = structuredClone(fixture("song-swing")) as ShareEnvelope;
    if (song.doc.kind !== "song") throw new Error("expected a song");
    const section = song.doc.sections[0]!;
    section.loops = [
      {
        id: "t1" as never,
        name: "Take 1",
        bars: 1,
        gain: 1,
        recorded: { key: "C", tempo: 100, meter: { beatsPerBar: 4, beatUnit: 4 } },
      },
    ];
    const checked = checkJson(text(song));
    expect(checked).toEqual({ ok: false, problem: { kind: "hasTakes", sections: [section.id] } });
  });
});

describe("summary", () => {
  it("lists sections in the order they're first played, with chord names in the key", () => {
    const checked = checkJson(text(fixture("song-overrides-slash-pitches")));
    if (!checked.ok) throw new Error(problemText(checked.problem));
    expect(formatSummary(checked.summary)).toBe(
      [
        'Song "Overrides, slash chords and pitches" in Eb · 10 bars · 0:24',
        "Sounds: chords pad-v1, bass bass-v1, drums kit-v1",
        "  Verse (4 bars, 92 bpm, 4/4): Ebmaj7 Bb/D Cm7 Db7 Ab/Eb  [Imaj7 V/VII vi7 bVII7 IV/I]",
        "  Bridge (2 bars, 100 bpm, 3/4): Fm7 Bb7sus4  [ii7 V7sus4] · sounds: chords pad-v1",
        "Arrangement: Verse → Bridge → Verse",
        "Practice: cycle custom (Eb Ab F#), advance manual, muted drums",
      ].join("\n"),
    );
  });

  it("lists the sounds, and a section's own", () => {
    const checked = checkJson(text(fixture("backing-instruments")));
    if (!checked.ok) throw new Error(problemText(checked.problem));
    const lines = formatSummary(checked.summary).split("\n");
    expect(lines[1]).toBe("Sounds: chords piano-v1, bass bass-electric-v1, drums kit-v1");
    expect(lines[3]).toMatch(/^ {2}Chorus .* · sounds: chords epiano-fm-v1$/);
  });

  it("names sections that aren't in the arrangement", () => {
    const env = structuredClone(fixture("starter-i-vi-ii-v")) as ShareEnvelope;
    if (env.doc.kind !== "backingTrack") throw new Error("expected a backing track");
    env.doc.sections.push({ id: "b" as never, name: "B", progression: "IV V", barsPerChord: 1 });
    const checked = checkJson(text(env));
    if (!checked.ok) throw new Error(problemText(checked.problem));
    expect(checked.summary.unused).toEqual(["B"]);
    expect(formatSummary(checked.summary)).toContain("Not in the arrangement: B");
  });
});

describe("wrapDoc", () => {
  it("leaves envelopes and non-objects alone", () => {
    const env = { version: 2, doc: {} };
    expect(wrapDoc(env)).toBe(env);
    expect(wrapDoc([1])).toEqual([1]);
    expect(wrapDoc(null)).toBe(null);
  });
});
