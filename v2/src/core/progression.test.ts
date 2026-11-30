import { describe, expect, it } from "vitest";
import type { Practice, Song } from "../model/schema";
import { parseProgression } from "./numerals";
import {
  applyKeypad,
  deleteToken,
  formatToken,
  insertToken,
  keypadPress,
  keypadView,
  NEW_CHORD,
  progressionTokens,
  replaceToken,
  setTokenBars,
  tokenChord,
  type KeypadKey,
  type KeypadState,
} from "./progression";
import { DEFAULT_PRACTICE, lapKeys } from "./settings";

const ii7 = { root: { degree: 2 }, quality: "m7" } as const;

describe("token edits", () => {
  it("splits on any whitespace", () => {
    expect(progressionTokens("  I  IV\tV ")).toEqual(["I", "IV", "V"]);
  });

  it("replace, insert and delete keep the other tokens' own text", () => {
    const p = "Imaj7 bVII:2 IV/I";
    expect(replaceToken(p, 1, ii7)).toBe("Imaj7 ii7 IV/I");
    expect(insertToken(p, 0, ii7)).toBe("ii7 Imaj7 bVII:2 IV/I");
    expect(insertToken(p, 3, NEW_CHORD)).toBe("Imaj7 bVII:2 IV/I I");
    expect(deleteToken(p, 1)).toBe("Imaj7 IV/I");
  });

  it("never empties a progression and rejects bad indexes", () => {
    expect(() => deleteToken("I", 0)).toThrow(/at least one/);
    expect(() => replaceToken("I IV", 2, ii7)).toThrow();
    expect(() => insertToken("I IV", 3, ii7)).toThrow();
  });

  it("sets a token's bars; the section's bars-per-chord drops its own", () => {
    expect(setTokenBars("I IV", 1, 4, 1)).toBe("I IV:4");
    expect(setTokenBars("I IV:4", 1, 1, 1)).toBe("I IV");
    expect(setTokenBars("I IV:4", 1, undefined, 2)).toBe("I IV");
    expect(applyKeypad("I IV", 0, { ...ii7, bars: 2 }, 2)).toBe("ii7 IV");
    expect(applyKeypad("I IV", 0, { ...ii7, bars: 2 }, 1)).toBe("ii7:2 IV");
  });

  it("formats tokens that parse back to the same chord", () => {
    for (const t of ["I", "ii7", "bVII7:2", "#iv°", "IV/I", "V7sus4/bVII:16", "iiø"]) {
      const chord = tokenChord(t, 0)!;
      expect(parseProgression(formatToken(chord))).toEqual({ ok: true, chords: [chord] });
    }
    expect(tokenChord("I nope", 1)).toBeUndefined();
  });
});

describe("keypad", () => {
  const start: KeypadState = { chord: { root: { degree: 1 }, quality: "major" }, target: "root" };
  const press = (...keys: KeypadKey[]) => keys.reduce(keypadPress, start);
  const token = (s: KeypadState) => formatToken(s.chord);

  it("a degree gives its chord in the key; a quality changes it", () => {
    expect(token(press({ kind: "degree", degree: 2 }))).toBe("ii");
    expect(token(press({ kind: "degree", degree: 7 }))).toBe("vii°");
    expect(token(press({ kind: "degree", degree: 5 }, { kind: "quality", quality: "dom7" }))).toBe(
      "V7",
    );
  });

  it("♭ ♯ toggle on the root, and a new degree is natural again", () => {
    const flat7 = press({ kind: "degree", degree: 7 }, { kind: "accidental", accidental: -1 });
    expect(token(flat7)).toBe("bvii°");
    expect(token(keypadPress(flat7, { kind: "accidental", accidental: -1 }))).toBe("vii°");
    expect(token(keypadPress(flat7, { kind: "accidental", accidental: 1 }))).toBe("#vii°");
    expect(token(keypadPress(flat7, { kind: "degree", degree: 4 }))).toBe("IV");
  });

  it("/bass: the next degree is the bass, ♭ ♯ change it, /bass again goes back", () => {
    const slash = press({ kind: "degree", degree: 4 }, { kind: "slash" });
    expect(slash.target).toBe("bass");
    const onI = keypadPress(slash, { kind: "degree", degree: 1 });
    expect(token(onI)).toBe("IV/I");
    const onFlat7 = keypadPress(keypadPress(onI, { kind: "degree", degree: 7 }), {
      kind: "accidental",
      accidental: -1,
    });
    expect(token(onFlat7)).toBe("IV/bVII");
    const back = keypadPress(onFlat7, { kind: "slash" });
    expect(back.target).toBe("root");
    expect(token(keypadPress(back, { kind: "degree", degree: 5 }))).toBe("V/bVII");
    // With a bass and on the root, /bass removes it.
    expect(token(keypadPress(back, { kind: "slash" }))).toBe("IV");
    // A quality goes back to the root.
    expect(keypadPress(onI, { kind: "quality", quality: "maj7" }).target).toBe("root");
  });

  it("bars set the chord's own length", () => {
    expect(token(press({ kind: "bars", bars: 2 }))).toBe("I:2");
  });

  it("shows names in the key and lights what the chord is", () => {
    const s = press({ kind: "degree", degree: 2 }, { kind: "quality", quality: "m7" });
    const v = keypadView(s, "Eb", 1);
    expect(v.degrees.map((d) => `${d.numeral} ${d.name}`)).toEqual([
      "I Eb",
      "ii Fm",
      "iii Gm",
      "IV Ab",
      "V Bb",
      "vi Cm",
      "vii° Ddim",
    ]);
    expect(v.degrees.filter((d) => d.on).map((d) => d.degree)).toEqual([2]);
    expect(v.qualities.filter((q) => q.on).map((q) => q.label)).toEqual(["m7"]);
    expect(v.bars.filter((b) => b.on).map((b) => b.bars)).toEqual([1]);
    expect(v).toMatchObject({ numeral: "ii7", name: "Fm7", flat: false, slash: false });
    // On the bass, the bass step is lit.
    const bass = keypadPress(keypadPress(s, { kind: "slash" }), { kind: "degree", degree: 5 });
    const bv = keypadView(bass, "C", 2);
    expect(bv.degrees.filter((d) => d.on).map((d) => d.degree)).toEqual([5]);
    expect(bv).toMatchObject({ slash: true, name: "Dm7/G" });
    expect(bv.bars.filter((b) => b.on).map((b) => b.bars)).toEqual([2]);
  });
});

describe("lapKeys", () => {
  const song = { key: "Eb" } as Song;
  const cycle = (kind: "fourths" | "fifths"): Practice => ({
    ...DEFAULT_PRACTICE,
    cycle: { kind },
  });

  it("the first lap keeps the song key's spelling; later laps follow v1", () => {
    expect(lapKeys(song, cycle("fifths")).slice(0, 3)).toEqual(["Eb", "A#", "F"]);
    expect(lapKeys(song, cycle("fourths")).slice(0, 3)).toEqual(["Eb", "Ab", "Db"]);
    expect(lapKeys({ key: "F#" } as Song, cycle("fourths"))[0]).toBe("F#");
  });
});
