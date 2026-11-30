/** The section editor rendered to HTML: header, tools, grid, inspector, and its sheets. */
import { emptyCut } from "../../core/time";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankSong } from "../../core/blank";
import { setSectionBars } from "../../core/sectionEdit";
import { generateSong } from "../../core/generate";
import { grooveOptions } from "../../core/view";
import { STYLES } from "../../core/styles";
import type { Transport } from "../../model/runtime";
import { BackingTrack, Song, type SectionId, type TakeId } from "../../model/schema";
import { barsCutText, barsProblemText, editProblemText } from "./messages";
import { Inspector, SectionEditor, type SectionEditorProps } from "./SectionEditor";
import { BarsSheet, GroovePicker, SectionSettingsSheet } from "./StudioSheets";

const noop = () => {};
const A = "a" as SectionId;
const STOPPED: Transport = { status: "stopped", scope: { kind: "section", sectionId: A } };
const I = { root: { degree: 1 }, quality: "major" } as const;

const take = {
  id: "t1" as TakeId,
  name: "Take 1",
  bars: 2,
  gain: 1,
  recorded: { key: "C", tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
} as const;

function songWith(section: Partial<Song["sections"][number]> = {}): Song {
  const s = blankSong();
  return Song.parse({ ...s, sections: [{ ...s.sections[0], name: "Chorus", ...section }] });
}

const full = songWith({
  chords: [{ ...I, start: 0, duration: 192 }],
  drums: { kick: [0, 96], clap: [48] },
  parts: { bass: [{ start: 0, duration: 24, pitch: { kind: "chordTone", tone: 1 } }] },
  loops: [take],
});

function props(over: Partial<SectionEditorProps> = {}): SectionEditorProps {
  return {
    song: full,
    sectionId: A,
    keyName: "C",
    mini: {
      now: { chord: "C", section: "Chorus", bar: 1, next: undefined },
      transport: STOPPED,
      loading: false,
      onPlay: noop,
      onStop: noop,
      onDone: noop,
      where: "Chorus (looping)",
    },
    playhead: undefined,
    sounding: undefined,
    canUndo: false,
    onEdit: noop,
    onUndo: noop,
    onSettings: noop,
    onStartOver: noop,
    onLoops: noop,
    ...over,
  };
}
const html = (over: Partial<SectionEditorProps> = {}) =>
  renderToStaticMarkup(<SectionEditor {...props(over)} />);

describe("SectionEditor", () => {
  it("has the mini player (looping), the section's name, bars, meter and ⚙", () => {
    const h = html({ mini: { ...props().mini, recording: true } });
    expect(h.indexOf('class="mini"')).toBeLessThan(h.indexOf("ed-body"));
    expect(h).toContain("Chorus (looping)");
    expect(h).toContain('aria-label="Recording"');
    expect(h).toContain("4 bars · 4/4 · loops while you edit");
    expect(h).toContain('aria-label="Settings for Chorus"');
  });

  it("has the tools: Draw on, the grids the meter allows, Undo when it can", () => {
    const h = html();
    expect(h).toContain('aria-pressed="true">✎ Draw');
    expect(h).toContain('aria-label="Grid: Sixteenths"');
    expect(h).toContain('aria-label="Grid: Eighth triplets"');
    expect(h).toMatch(/disabled="">↶ Undo/);
    expect(html({ canUndo: true })).not.toMatch(/disabled="">↶ Undo/);
    const seven = Song.parse({
      ...full,
      defaults: { ...full.defaults, meter: { beatsPerBar: 7, beatUnit: 8 } },
      sections: [{ ...full.sections[0], loops: [], chords: [], drums: {}, parts: { bass: [] } }],
    });
    expect(html({ song: seven })).not.toContain("Eighth triplets");
  });

  it("draws the grid: chords, drum lanes, more, bass, takes, the playhead", () => {
    const h = html({ initialGrid: "eighth", playhead: { bar: 1, beat: 2 } });
    expect(h).toContain('aria-label="Chord I C"');
    expect(h).toContain('aria-label="Draw a chord at bar 1 · beat 2"');
    // 4 bars of eighths: 32 kick cells, two of them hits.
    expect(h.match(/aria-label="kick at /g)).toHaveLength(32);
    expect(h.match(/aria-pressed="true" aria-label="kick at /g)).toHaveLength(2);
    // Clap has a hit, so its lane shows; the other extras are under "more".
    expect(h).toContain('aria-label="clap"');
    expect(h).toContain("+ more: ride, ride bell, tom, low tom");
    expect(h).toContain('aria-label="Bass note R"');
    expect(h).toContain("Take 1 · 2 bars");
    expect(h).toContain('class="g-head"');
    expect(h).toContain("your own");
    expect(h).toContain('aria-label="Start the drums over from a groove"');
  });

  it("an empty section offers recording on the stage, and no playhead when not playing it", () => {
    const h = html({ song: songWith() });
    expect(h).toContain("Record over this section…");
    expect(h).not.toContain('class="g-head"');
    expect(h).toContain("empty");
    expect(h).toContain("Tap a cell to draw");
  });

  it("says where a generated part came from", () => {
    const gen = generateSong(
      BackingTrack.parse({
        version: 2,
        kind: "backingTrack",
        title: "G",
        key: "C",
        tempo: 100,
        style: { kind: "builtin", id: "rock" },
        drums: "busy",
        bass: "simple",
        voicing: "root",
        sections: [{ id: "a", name: "Verse", progression: "I IV", barsPerChord: 1 }],
        arrangement: ["a"],
      }),
      STYLES,
    );
    const h = html({ song: gen });
    expect(h).toContain("from Rock busy");
    expect(h).toContain("from Rock simple");
  });

  it("says why an edit wasn't made, inline", () => {
    expect(html()).not.toContain('class="sec-problem"');
    const h = html({ initialProblem: { kind: "occupied" } });
    expect(h).toMatch(/class="sec-problem" role="alert">Something already starts there/);
  });
});

describe("editProblemText", () => {
  it("has words for every edit problem", () => {
    expect(editProblemText({ kind: "occupied" })).toContain("already starts there");
    expect(editProblemText({ kind: "outside" })).toContain("past the end of the section");
    expect(editProblemText({ kind: "overlaps" })).toContain("run into another chord");
  });
});

describe("Inspector", () => {
  const inspector = (sel: Parameters<typeof Inspector>[0]["sel"]) =>
    renderToStaticMarkup(
      <Inspector
        {...props()}
        sel={sel}
        grid="eighth"
        name="Chorus"
        onSelect={noop}
        onProblem={noop}
      />,
    );

  it("a chord: its name, place and length, steps, and the keypad without bars", () => {
    const h = inspector({ kind: "chord", index: 0, target: "root" });
    expect(h).toContain('aria-label="Chord"');
    expect(h).toContain("I · bar 1 · 1 bar");
    expect(h).toMatch(/aria-label="Earlier" disabled=""/);
    // Nothing follows it: it can move later and grow.
    expect(h).not.toMatch(/aria-label="Later" disabled=""/);
    expect(h).not.toMatch(/aria-label="Longer" disabled=""/);
    expect(h).toContain('aria-label="Chord keypad"');
    expect(h).not.toContain("Type instead");
    expect(h).not.toContain(">2 bars<");
  });

  it("a bass note: pitch kind, the chord tones, octave", () => {
    const h = inspector({ kind: "note", index: 0 });
    expect(h).toContain('aria-label="Bass note"');
    expect(h).toContain('aria-pressed="true">Chord tone');
    expect(h).toContain('aria-label="Chord tone"');
    expect(h).toContain('aria-label="Octave up"');
  });

  it("a stale selection shows the hint", () => {
    expect(inspector({ kind: "note", index: 9 })).toContain("Tap a cell to draw");
  });
});

describe("editor sheets", () => {
  it("⚙ lists every setting, own ones marked", () => {
    const h = renderToStaticMarkup(
      <SectionSettingsSheet
        name="Chorus"
        rows={[
          { setting: "bars", value: "4 bars", own: false },
          { setting: "tempo", value: "♩ 132", own: true },
          { setting: "meter", value: "4/4", own: false },
        ]}
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("Settings · Chorus");
    expect(h).toContain('<small class="ovr">♩ 132</small>');
    expect(h).toContain("4/4 · song");
    expect(h).toContain(">4 bars<");
  });

  it("bars: steppers and words", () => {
    const h = renderToStaticMarkup(
      <BarsSheet
        name="Chorus"
        bars={1}
        tryBars={(n) => setSectionBars(full, A, n)}
        onApply={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("1 bar");
    expect(h).toMatch(/aria-label="1 fewer" disabled=""/);
    expect(barsCutText(1, { ...emptyCut(), chords: 1, hits: 3 }, "Chorus")).toBe(
      "1 bar drops 1 chord and 3 drum hits at the end of “Chorus”.",
    );
    expect(barsCutText(1, { ...emptyCut(), hits: 3, shortChords: 1 }, "Chorus")).toBe(
      "1 bar drops 3 drum hits and shortens 1 chord at the end of “Chorus”.",
    );
    expect(barsCutText(2, emptyCut(), "Chorus")).toBeUndefined();
    expect(barsProblemText({ kind: "shorterThanTake", takeBars: 2 }, "Chorus")).toContain(
      "2-bar recording",
    );
  });

  it("Start over: the groove picker with its own title and words, nothing marked", () => {
    const h = renderToStaticMarkup(
      <GroovePicker
        part="drums"
        options={grooveOptions("drums", STYLES)}
        current={undefined}
        title="Start over · Chorus"
        foot="Picking one replaces the drums in “Chorus”."
        onPart={noop}
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("Start over · Chorus");
    expect(h).toContain("replaces the drums");
    expect(h).not.toContain('aria-pressed="true" aria-label="Rock');
  });
});
