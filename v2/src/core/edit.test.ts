import { describe, expect, it } from "vitest";
import { BackingTrack, Song } from "../model/schema";
import { blankSong } from "./blank";
import { setSound, setTempo, setTrackGroove, setVoicing, trackGroove } from "./edit";
import { generateSong } from "./generate";
import { STYLES } from "./styles";

const builtin = (id: "pop" | "rock" | "funk") => ({ kind: "builtin", id }) as const;

const bt = BackingTrack.parse({
  version: 2,
  kind: "backingTrack",
  title: "Edit me",
  key: "C",
  tempo: 100,
  style: builtin("pop"),
  drums: "simple",
  bass: "busy",
  voicing: "voice-lead-loop",
  sections: [
    { id: "a", name: "A", progression: "I IV", barsPerChord: 1 },
    { id: "b", name: "B", progression: "V", barsPerChord: 1, style: builtin("funk") },
  ],
  arrangement: ["a", "b"],
});

describe("setTrackGroove", () => {
  it("changes one part; the other plays what it did", () => {
    const next = setTrackGroove(bt, "drums", { style: builtin("rock"), variant: "busy" });
    expect(BackingTrack.safeParse(next).error).toBeUndefined();
    expect(trackGroove(next, "drums")).toEqual({ style: builtin("rock"), variant: "busy" });
    expect(trackGroove(next, "bass")).toEqual({ style: builtin("pop"), variant: "busy" });
    // The bass part sounds the same; the drums don't.
    const [a0] = generateSong(bt, STYLES).sections;
    const [a1] = generateSong(next, STYLES).sections;
    expect(a1.parts).toEqual(a0.parts);
    expect(a1.drums).not.toEqual(a0.drums);
  });

  it("writes one form: style = the drums', bassStyle only when the bass differs", () => {
    const split = setTrackGroove(bt, "bass", { style: builtin("funk"), variant: "simple" });
    expect(split).toMatchObject({ style: builtin("pop"), bassStyle: builtin("funk") });
    expect(split.drumsStyle).toBeUndefined();

    const back = setTrackGroove(split, "bass", { style: builtin("pop"), variant: "simple" });
    expect(back.bassStyle).toBeUndefined();
    expect(back.style).toEqual(builtin("pop"));

    // A doc written with drumsStyle is rewritten without changing what plays.
    const odd = BackingTrack.parse({ ...bt, style: builtin("funk"), drumsStyle: builtin("rock") });
    const tidy = setTrackGroove(odd, "bass", trackGroove(odd, "bass"));
    expect(tidy).toMatchObject({ style: builtin("rock"), bassStyle: builtin("funk") });
    expect(tidy.drumsStyle).toBeUndefined();
    const music = (doc: BackingTrack) =>
      generateSong(doc, STYLES).sections.map((x) => ({ drums: x.drums, parts: x.parts }));
    expect(music(tidy)).toEqual(music(odd));
  });

  it("leaves section overrides alone and never changes its input", () => {
    const before = structuredClone(bt);
    const next = setTrackGroove(bt, "drums", { style: builtin("rock"), variant: "simple" });
    expect(next.sections[1]).toEqual(bt.sections[1]);
    expect(bt).toEqual(before);
  });
});

describe("song-level settings", () => {
  it("tempo and voicing: the track's own, or the song's defaults", () => {
    expect(setTempo(bt, 132)).toMatchObject({ tempo: 132 });
    expect(setVoicing(bt, "root")).toMatchObject({ voicing: "root" });
    const song = blankSong();
    const s = setVoicing(setTempo(song, 90), "voice-lead");
    expect(Song.safeParse(s).error).toBeUndefined();
    expect(s.kind === "song" && s.defaults).toMatchObject({ tempo: 90, voicing: "voice-lead" });
  });

  it("sounds: set per role, others kept", () => {
    const withPiano = setSound(bt, "chords", { kind: "builtin", id: "piano-v1" });
    expect(BackingTrack.safeParse(withPiano).error).toBeUndefined();
    expect(withPiano.instruments).toEqual({ chords: { kind: "builtin", id: "piano-v1" } });
    const both = setSound(withPiano, "bass", { kind: "builtin", id: "bass-electric-v1" });
    expect(both.instruments).toEqual({
      chords: { kind: "builtin", id: "piano-v1" },
      bass: { kind: "builtin", id: "bass-electric-v1" },
    });
  });
});
