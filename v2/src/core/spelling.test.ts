import { describe, expect, it } from "vitest";
import type { ChordQuality, KeyName, ScaleStep } from "../model/schema";
import { chordName, keyAccidentals, midiName, noteNameText, spellStep } from "./spelling";

const step = (degree: ScaleStep["degree"], accidental?: -1 | 1): ScaleStep =>
  accidental ? { degree, accidental } : { degree };
const chord = (root: ScaleStep, quality: ChordQuality = "major", bass?: ScaleStep) =>
  bass ? { root, quality, bass } : { root, quality };

describe("spellStep", () => {
  it.each<[KeyName, ScaleStep, string]>([
    // Borrowed chords in common keys: v1 showed A#, D#, G# in C.
    ["C", step(7, -1), "Bb"],
    ["C", step(3, -1), "Eb"],
    ["C", step(6, -1), "Ab"],
    ["G", step(7, -1), "F"],
    ["E", step(6, -1), "C"],
    // The agent's report: ♭VI in Eb.
    ["Eb", step(6, -1), "Cb"],
    ["Ab", step(3, -1), "Cb"],
    ["Ab", step(6, -1), "Fb"],
    // Diatonic notes in keys at the edge of the circle.
    ["Gb", step(4), "Cb"],
    ["F#", step(7), "E#"],
    ["C#", step(3), "E#"],
    ["C#", step(7), "B#"],
    // Raised steps.
    ["C", step(4, 1), "F#"],
    ["F", step(4, 1), "B"],
    ["Bb", step(1, 1), "B"],
  ])("in %s, %j is %s", (key, s, name) => {
    expect(noteNameText(spellStep(key, s))).toBe(name);
  });

  it.each<[KeyName, ScaleStep, string]>([
    ["Db", step(6, -1), "A"], // Bbb
    ["Gb", step(3, -1), "A"], // Bbb
    ["D#", step(3), "G"], // F##
    ["G#", step(7), "G"], // F##
  ])("avoids double accidentals: in %s, %j is %s", (key, s, name) => {
    expect(noteNameText(spellStep(key, s))).toBe(name);
  });
});

describe("chordName", () => {
  it.each<[KeyName, ReturnType<typeof chord>, string]>([
    ["C", chord(step(7, -1)), "Bb"],
    ["Eb", chord(step(6, -1), "maj7"), "Cbmaj7"],
    ["Gb", chord(step(4)), "Cb"],
    ["F#", chord(step(7), "dim"), "E#dim"],
    ["C", chord(step(4), "major", step(1)), "F/C"],
    ["Gb", chord(step(1), "major", step(4)), "Gb/Cb"],
    ["Eb", chord(step(7, -1), "dom7"), "Db7"],
  ])("in %s: %j → %s", (key, c, name) => {
    expect(chordName(c, key)).toBe(name);
  });
});

describe("note names", () => {
  it("keys pick a side, and MIDI names use it", () => {
    expect(keyAccidentals("Eb")).toBe("flats");
    expect(keyAccidentals("C")).toBe("sharps");
    expect(midiName(61, "flats")).toBe("Db4");
    expect(midiName(61)).toBe("C#4");
  });
});
