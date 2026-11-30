import { describe, expect, it } from "vitest";
import { BackingTrack, Song, type SectionId } from "../model/schema";
import { blankSong } from "./blank";
import {
  addSection,
  appendToOrder,
  deleteSection,
  moveGroup,
  orderGroups,
  renameSection,
  setArrangement,
  setGroupCount,
  setProgression,
  setSectionGroove,
  setSectionSound,
  setSectionTempo,
  setSound,
  setTempo,
  setTrackGroove,
  setVoicing,
  trackGroove,
} from "./edit";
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

const sid = (id: string) => id as SectionId;
const valid = (doc: unknown) => expect(BackingTrack.safeParse(doc).error).toBeUndefined();

describe("setProgression", () => {
  it("sets a tidied progression", () => {
    const r = setProgression(bt, sid("a"), "  ii7   V7 ");
    expect(r.ok && r.doc.sections[0].progression).toBe("ii7 V7");
    if (r.ok) valid(r.doc);
  });

  it("says why it can't, and changes nothing", () => {
    expect(setProgression(bt, sid("a"), "I Q")).toMatchObject({
      ok: false,
      problem: { kind: "unreadable", errors: [expect.stringContaining('"Q"')] },
    });
    expect(setProgression(bt, sid("a"), "   ")).toMatchObject({
      ok: false,
      problem: { kind: "unreadable" },
    });
    expect(setProgression(bt, sid("a"), "I:16 IV:16 V:16 I:16 V")).toEqual({
      ok: false,
      problem: { kind: "tooLong", bars: 65, max: 64 },
    });
    const take = {
      id: "t1",
      name: "Take 1",
      bars: 2,
      gain: 1,
      recorded: { key: "C", tempo: 100, meter: { beatsPerBar: 4, beatUnit: 4 } },
    };
    const withTake = BackingTrack.parse({
      ...bt,
      sections: [{ ...bt.sections[0], loops: [take] }, bt.sections[1]],
    });
    expect(setProgression(withTake, sid("a"), "I")).toEqual({
      ok: false,
      problem: { kind: "shorterThanTake", bars: 1, takeBars: 2 },
    });
    expect(setProgression(withTake, sid("a"), "I V").ok).toBe(true);
  });
});

describe("sections", () => {
  it("rename: trimmed, at most 40; blank changes nothing", () => {
    expect(renameSection(bt, sid("a"), "  Verse ").sections[0].name).toBe("Verse");
    expect(renameSection(bt, sid("a"), "   ").sections[0].name).toBe("A");
    expect(renameSection(bt, sid("a"), "x".repeat(50)).sections[0].name).toHaveLength(40);
  });

  it("add: four bars of I IV V I, a free name, at the end of the song order", () => {
    const next = addSection(bt, sid("new1"));
    valid(next);
    expect(next.sections[2]).toEqual({
      id: "new1",
      name: "Section 3",
      progression: "I IV V I",
      barsPerChord: 1,
    });
    expect(next.arrangement).toEqual(["a", "b", "new1"]);
    const named = renameSection(next, sid("new1"), "Section 4");
    expect(addSection(named, sid("new2")).sections[3]!.name).toBe("Section 5");
    expect(() => addSection(bt, sid("a"))).toThrow(/taken/);
  });

  it("delete: removes it from the song order; never the last section", () => {
    const twice = BackingTrack.parse({ ...bt, arrangement: ["a", "b", "a"] });
    expect(deleteSection(twice, sid("a"))).toMatchObject({ arrangement: ["b"] });
    const onlyB = BackingTrack.parse({ ...bt, arrangement: ["b"] });
    const left = deleteSection(onlyB, sid("b"));
    valid(left);
    expect(left.arrangement).toEqual(["a"]);
    expect(() => deleteSection(left, sid("a"))).toThrow(/at least one/);
  });

  it("groove: per-part fields only; Song default removes that part's", () => {
    const rock = { style: builtin("rock"), variant: "busy" } as const;
    const a = setSectionGroove(bt, sid("a"), "drums", rock);
    valid(a);
    expect(a.sections[0]).toMatchObject({ drumsStyle: builtin("rock"), drums: "busy" });
    expect(a.sections[0].bassStyle).toBeUndefined();
    expect(setSectionGroove(a, sid("a"), "drums", undefined).sections[0]).toEqual(bt.sections[0]);
    // Equal to the track's groove: still kept.
    const same = setSectionGroove(bt, sid("a"), "bass", trackGroove(bt, "bass"));
    expect(same.sections[0]).toMatchObject({ bassStyle: builtin("pop"), bass: "busy" });
  });

  it("groove: an old `style` is expanded into the other part, so it plays the same", () => {
    // Section b has style: funk for both parts.
    const next = setSectionGroove(bt, sid("b"), "drums", undefined);
    expect(next.sections[1]).toEqual({
      id: "b",
      name: "B",
      progression: "V",
      barsPerChord: 1,
      bassStyle: builtin("funk"),
    });
    const bass = (doc: BackingTrack) => generateSong(doc, STYLES).sections[1]!.parts;
    expect(bass(next)).toEqual(bass(bt));
    // The drums play the song's groove now: section a's first bar (a is 2 bars).
    const songBar = Object.fromEntries(
      Object.entries(generateSong(bt, STYLES).sections[0].drums).map(([d, hits]) => [
        d,
        hits.filter((t) => t < 192),
      ]),
    );
    expect(generateSong(next, STYLES).sections[1]!.drums).toEqual(songBar);
  });

  it("tempo and sounds: set, then back to the song's", () => {
    const t = setSectionTempo(bt, sid("a"), 140);
    expect(t.sections[0].tempo).toBe(140);
    expect(setSectionTempo(t, sid("a"), undefined).sections[0]).toEqual(bt.sections[0]);
    const piano = { kind: "builtin", id: "piano-v1" } as const;
    const s = setSectionSound(bt, sid("a"), "chords", piano);
    valid(s);
    expect(s.sections[0].instruments).toEqual({ chords: piano });
    expect(setSectionSound(s, sid("a"), "chords", undefined).sections[0]).toEqual(bt.sections[0]);
  });
});

describe("song order", () => {
  const order = ["v", "v", "c", "v", "b", "b"].map(sid);

  it("folds repeats", () => {
    expect(orderGroups(order)).toEqual([
      { sectionId: "v", count: 2, start: 0 },
      { sectionId: "c", count: 1, start: 2 },
      { sectionId: "v", count: 1, start: 3 },
      { sectionId: "b", count: 2, start: 4 },
    ]);
    expect(orderGroups([])).toEqual([]);
  });

  it("moves a group past its neighbour; neighbours of one section merge", () => {
    expect(moveGroup(order, 2, 1)).toEqual(["v", "v", "c", "b", "b", "v"]);
    expect(orderGroups(moveGroup(order, 1, -1))).toEqual([
      { sectionId: "c", count: 1, start: 0 },
      { sectionId: "v", count: 3, start: 1 },
      { sectionId: "b", count: 2, start: 4 },
    ]);
    expect(() => moveGroup(order, 0, -1)).toThrow();
    expect(() => moveGroup(order, 3, 1)).toThrow();
  });

  it("sets a group's repeats; 0 removes it, but never the last", () => {
    expect(setGroupCount(order, 1, 3)).toEqual(["v", "v", "c", "c", "c", "v", "b", "b"]);
    expect(setGroupCount(order, 1, 0)).toEqual(["v", "v", "v", "b", "b"]);
    expect(() => setGroupCount([sid("v")], 0, 0)).toThrow(/at least one/);
  });

  it("appends, and sets the order on any doc", () => {
    expect(appendToOrder(order, sid("c")).at(-1)).toBe("c");
    expect(setArrangement(bt, [sid("b"), sid("a"), sid("b")]).arrangement).toEqual(["b", "a", "b"]);
    expect(() => setArrangement(bt, [sid("zz")])).toThrow();
  });
});
