/** The studio and its sheets rendered to HTML: mini player, title or Keep, the song row, pickers. */
import { emptyCut } from "../../core/time";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankSong } from "../../core/blank";
import {
  addSection,
  setSectionGroove,
  setSectionMeter,
  setSectionSwing,
  setSectionTempo,
  setSwing,
  trackGroove,
} from "../../core/edit";
import { generateSong } from "../../core/generate";
import { keypadView } from "../../core/progression";
import { STYLES } from "../../core/styles";
import {
  grooveOptions,
  sectionCardsView,
  songOrderView,
  songRowView,
  soundOptions,
  type NowView,
  type SectionCardView,
} from "../../core/view";
import type { Transport } from "../../model/runtime";
import { BackingTrack, Song, type PatchId, type SectionId } from "../../model/schema";
import { saveErrorText } from "../library/messages";
import { STARTERS } from "../starters";
import { Keypad } from "./Keypad";
import { meterCutText, progressionProblemText } from "./messages";
import { SectionCard, unsetSettings, type SectionCardProps } from "./SectionCard";
import { SongOrder } from "./SongOrder";
import { Studio, type SectionsProps, type StudioProps } from "./Studio";
import {
  GroovePicker,
  MeterSheet,
  SectionChangeSheet,
  SoundSheet,
  SwingSheet,
  TempoSheet,
  VoicingSheet,
} from "./StudioSheets";

const noop = () => {};
const STOPPED: Transport = { status: "stopped", scope: { kind: "arrangement" } };
const NOW: NowView = { chord: "C7", section: "Verse", bar: 3, next: "F7" };
const blues = BackingTrack.parse(STARTERS[0]!.doc);
const split = BackingTrack.parse({ ...blues, bassStyle: { kind: "builtin", id: "funk" } });

function html(over: Partial<StudioProps> = {}) {
  const p: StudioProps = {
    title: "Blues",
    itemKind: "saved",
    row: songRowView(split),
    now: NOW,
    transport: STOPPED,
    loading: false,
    onPlay: noop,
    onStop: noop,
    onDone: noop,
    onRename: noop,
    onKeep: noop,
    onKey: noop,
    onTempo: noop,
    onGroove: noop,
    onVoicing: noop,
    onSound: noop,
    onMeter: noop,
    onSwing: noop,
    sections: sectionsProps(),
    ...over,
  };
  return renderToStaticMarkup(<Studio {...p} />);
}

describe("Studio", () => {
  it("has the mini player on top: ■ ▶, what's playing, Done", () => {
    const h = html();
    expect(h.indexOf('class="mini"')).toBeLessThan(h.indexOf('class="st-body"'));
    expect(h).toContain('aria-label="Play"');
    expect(h).toContain("<b>C7</b> Verse · bar 3 → F7");
    expect(h).toContain(">Done</button>");
    // Stopped with nothing cued: nothing to stop.
    expect(h).toMatch(/aria-label="Stop"[^>]*disabled/);
  });

  it("while playing or loading, ▶ pauses; loading says so", () => {
    const playing: Transport = {
      status: "playing",
      scope: { kind: "arrangement" },
      at: { arrIdx: 0, lap: 0, bar: 2 },
    };
    expect(html({ transport: playing })).toContain('aria-label="Pause"');
    const loading = html({ loading: true });
    expect(loading).toContain('aria-label="Pause"');
    expect(loading).toContain("Loading sounds…");
  });

  it("a saved item is renamed in place; Scratch shows Keep instead", () => {
    expect(html()).toContain('aria-label="Name" maxLength="80" value="Blues"');
    const scratch = html({ itemKind: "scratch" });
    expect(scratch).not.toContain('aria-label="Name"');
    expect(scratch).toContain('aria-label="Name to keep it as"');
    expect(scratch).toContain(">Keep</button>");
    expect(html({ itemKind: "scratch", keepError: "Couldn't keep" })).toContain(
      'role="alert">Couldn&#x27;t keep',
    );
  });

  it("the song row: key, tempo, each groove with its part word, voicing, sounds", () => {
    const h = html();
    for (const text of [
      "Key C",
      "♩ 120",
      "🥁 Drums · Rock simple ▾",
      "🎸 Bass · Funk busy ▾",
      "🎵 Lead/loop",
      "🎹 Pad",
      "🎸 Synth bass",
    ]) {
      expect(h).toContain(text);
    }
    expect(h).toContain("Song <span");
  });

  it("a song has no grooves in its row", () => {
    const h = html({ row: songRowView(blankSong()), sections: songSections() });
    expect(h).not.toContain("🥁 Drums");
    expect(h).toContain("🎹 Pad");
  });

  it("shows a save failure", () => {
    const text = saveErrorText({ kind: "quotaExceeded" });
    expect(html({ saveError: text })).toContain(`role="alert">${text.replace(/'/g, "&#x27;")}`);
  });
});

describe("studio sheets", () => {
  it("groove picker: a tab per part, every style × variant, the current one marked", () => {
    const h = renderToStaticMarkup(
      <GroovePicker
        part="bass"
        options={grooveOptions("bass", STYLES)}
        current={trackGroove(split, "bass")}
        onPart={noop}
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h).toMatch(/aria-selected="true"[^>]*>🎸 Bass/);
    expect(h).toMatch(/aria-selected="false"[^>]*>🥁 Drums/);
    expect(h.match(/class="preset/g)).toHaveLength(14);
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(h).toMatch(/aria-pressed="true" aria-label="Funk busy"/);
    // Each bass groove draws two rows of 16 steps.
    expect(h.match(/class="mini-grid bass"/g)).toHaveLength(28);
  });

  it("sound sheet: only the role's built-ins, by name, the current one marked", () => {
    const h = renderToStaticMarkup(
      <SoundSheet
        role="bass"
        value={{ kind: "builtin", id: "bass-electric-v1" }}
        options={soundOptions(blues, "bass")}
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("Synth bass");
    expect(h).toContain("Electric bass");
    expect(h).not.toContain("Piano");
    expect(h).not.toContain("-v1");
    expect(h).toMatch(/aria-pressed="true"><b>Electric bass/);
  });

  it("tempo and voicing sheets show the current value", () => {
    const tempo = renderToStaticMarkup(<TempoSheet value={96} onChange={noop} onClose={noop} />);
    expect(tempo).toContain("♩ 96");
    expect(tempo).toContain('min="40" max="220" value="96"');
    const voicing = renderToStaticMarkup(
      <VoicingSheet value="root" onPick={noop} onClose={noop} />,
    );
    expect(voicing).toMatch(/aria-pressed="true"><b>Root/);
  });
});

const sid = (id: string) => id as SectionId;

// A song from a backing track, with a custom bass patch, a 3/4 section and a swung one.
const song = (() => {
  const s = Song.parse({
    ...generateSong(
      BackingTrack.parse({
        ...blues,
        sections: [
          { id: "v", name: "Verse", progression: "I IV:2 V7", barsPerChord: 1 },
          { id: "c", name: "Chorus", progression: "vi IV", barsPerChord: 1 },
        ],
        arrangement: ["v", "c"],
      }),
      STYLES,
    ),
    patches: {
      thump: {
        kind: "synth",
        role: "bass",
        oscillator: { type: "square" },
        envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.3 },
        volume: -6,
      },
    },
  });
  const three = setSectionMeter(s, sid("c"), { beatsPerBar: 3, beatUnit: 4 }).song;
  return setSectionSwing(three, sid("c"), 0.5);
})();

function songSections(over: Partial<SectionsProps> = {}): SectionsProps {
  return sectionsProps({
    cards: sectionCardsView(song, "C"),
    order: songOrderView(song),
    backing: undefined,
    onOpen: noop,
    ...over,
  });
}
const twoParts = BackingTrack.parse({
  ...blues,
  sections: [
    { id: "v", name: "Verse", progression: "I IV:2 V7", barsPerChord: 1 },
    { id: "c", name: "Chorus", progression: "vi IV", barsPerChord: 1, tempo: 132 },
    { id: "s", name: "Spare", progression: "I", barsPerChord: 1 },
  ],
  arrangement: ["v", "v", "c"],
});

function sectionsProps(over: Partial<SectionsProps> = {}): SectionsProps {
  return {
    cards: sectionCardsView(twoParts, "C"),
    order: songOrderView(twoParts),
    keyName: "C",
    sounding: undefined,
    onSetting: noop,
    onRename: noop,
    onDuplicate: noop,
    onDelete: noop,
    onAdd: noop,
    onMove: noop,
    onCount: noop,
    onAppend: noop,
    backing: { onProgression: () => undefined, onOpenComposer: noop },
    ...over,
  };
}

describe("studio sections", () => {
  it("a backing track: cards, + Section, the song order and Open in composer", () => {
    const h = html({ sections: sectionsProps() });
    expect(h).not.toContain("comes next");
    expect(h).toContain('aria-label="Verse"');
    expect(h).toContain(">+ Section</button>");
    expect(h).toContain('aria-label="Song order"');
    expect(h).toContain(">Open in composer</button>");
    // Nothing selected: the laptop side panel says what to do.
    expect(h).toContain('class="kp-hint"');
    expect(h).not.toContain('aria-label="Chord keypad"');
    // The chord sounding now is lit on its card.
    const lit = html({
      sections: sectionsProps({ sounding: { sectionId: sid("c"), chordIndex: 1 } }),
    });
    expect(lit.match(/tok[^"]*playing/g)).toHaveLength(1);
    expect(lit).toMatch(/class="tok playing"[^>]*aria-label="IV F"/);
  });

  it("a card shows 🎙 and its take count; ⋯ offers Loops", () => {
    const withTake = structuredClone(twoParts);
    withTake.sections[1]!.loops = [
      {
        id: "t1",
        name: "Take 1",
        bars: 2,
        gain: 1,
        recorded: { key: "C", tempo: 132, meter: { beatsPerBar: 4, beatUnit: 4 } },
      },
      {
        id: "t2",
        name: "Take 2",
        bars: 2,
        gain: 1,
        recorded: { key: "C", tempo: 132, meter: { beatsPerBar: 4, beatUnit: 4 } },
      },
    ] as never;
    const h = html({ sections: sectionsProps({ cards: sectionCardsView(withTake, "C") }) });
    expect(h).toContain('aria-label="Loops: 2 takes">🎙 2</button>');
    expect(h.match(/🎙 \d/g)).toHaveLength(1); // only the Chorus has takes
  });

  it("a song: cards open the section editor; no keypad and no Open in composer", () => {
    const h = html({ row: songRowView(song), sections: songSections() });
    expect(h).toContain("Tap a section to edit its chords, drums and bass");
    expect(h).toContain('aria-label="Edit Verse"');
    expect(h).not.toContain("comes next");
    expect(h).toContain('aria-label="Verse"');
    expect(h).toContain(">+ Section</button>");
    expect(h).toContain('aria-label="Song order"');
    expect(h).not.toContain("Open in composer");
    expect(h).not.toContain("kp-dock");
    expect(h).toContain("st-sections no-dock");
  });

  it("shows a section action's failure", () => {
    expect(html({ sections: sectionsProps({ error: "Couldn't duplicate" }) })).toContain(
      'role="alert">Couldn&#x27;t duplicate',
    );
  });
});

describe("section card", () => {
  const [verse, chorus, spare] = sectionCardsView(twoParts, "C");
  const card = (over: Partial<SectionCardProps>) =>
    renderToStaticMarkup(
      <SectionCard
        card={verse!}
        selected={undefined}
        sounding={undefined}
        text={undefined}
        problem={undefined}
        last={false}
        onToken={noop}
        onAddToken={noop}
        onText={noop}
        onTextDone={noop}
        onSetting={noop}
        onRename={noop}
        onDuplicate={noop}
        onDelete={noop}
        {...over}
      />,
    );

  it("name, bars, plays and the chords as tokens, in the section colour", () => {
    const h = card({});
    expect(h).toContain("--c:var(--sec-0)");
    expect(h).toContain("<b>Verse</b>");
    expect(h).toContain("4 bars · plays ×2");
    expect(h).toMatch(/aria-label="IV F, 2 bars"/);
    expect(h).toContain('class="tok w2"');
    expect(h).toContain('aria-label="Add a chord at the end"');
    expect(card({ card: spare! })).toContain("1 bar · not in the song order");
  });

  it("the selected token has the caret, and + adds after it", () => {
    const h = card({ selected: 1 });
    expect(h).toContain("sec-card focus");
    expect(h).toMatch(/class="tok w2 sel" aria-pressed="true"/);
    expect(h).toContain('class="caret"');
    expect(h).toContain('aria-label="Add a chord after this one"');
  });

  it("grooves say song or are outlined; set settings show; + change offers the rest", () => {
    const v = card({});
    expect(v).toMatch(/class="chipbtn">🥁 Drums · Rock simple<small class="muted"> song/);
    expect(v).toContain("+ change");
    expect(v).not.toContain("♩");
    const c = card({ card: chorus! });
    expect(c).toMatch(/class="chipbtn ovr" aria-label="Tempo 132">♩ 132/);
    const own = sectionCardsView(
      setSectionGroove(twoParts, sid("v"), "bass", {
        style: { kind: "builtin", id: "funk" },
        variant: "busy",
      }),
      "C",
    )[0]!;
    expect(card({ card: own })).toMatch(/class="chipbtn ovr">🎸 Bass · Funk busy ▾/);
  });

  it("typed text that doesn't parse: a draft, its problem and what still plays", () => {
    const problem = progressionProblemText({ kind: "unreadable", errors: ['"Q" is not a chord'] });
    const h = card({ text: "I Q", problem });
    expect(h).toMatch(/aria-label="Verse progression" aria-invalid="true"/);
    expect(h).toContain('value="I Q"');
    expect(h).toContain('role="alert">Not a progression yet:');
    expect(h).toContain("Still playing “I IV:2 V7”");
    expect(h).not.toContain('class="tok ');
  });
});

describe("keypad and song order", () => {
  it("keypad: names in the key, the chord's keys lit, ⌫ off on the last chord", () => {
    const view = keypadView(
      { chord: { root: { degree: 5 }, quality: "dom7" }, target: "root" },
      "G",
      1,
    );
    const h = renderToStaticMarkup(
      <Keypad
        view={view}
        where="Verse · chord 3 of 3"
        onBass={false}
        canDelete={false}
        onPress={noop}
        onDelete={noop}
        onType={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("Verse · chord 3 of 3");
    expect(h).toMatch(/aria-pressed="true" aria-label="V D">V<small>D</);
    expect(h).toMatch(/aria-pressed="true">7</);
    expect(h).toMatch(/aria-pressed="true">1 bar</);
    expect(h).toMatch(/aria-label="Delete chord" disabled/);
    expect(h).toContain("⌨ Type instead");
    expect(h.match(/aria-label="Quality"/g)).toHaveLength(1);
    expect(h).not.toContain("kp-problem");
  });

  it("keypad: shows why the last press wasn't used", () => {
    const view = keypadView(
      { chord: { root: { degree: 1 }, quality: "major" }, target: "root" },
      "C",
      4,
    );
    const h = renderToStaticMarkup(
      <Keypad
        view={view}
        where="Verse · chord 1 of 1"
        onBass={false}
        canDelete={false}
        problem={progressionProblemText({ kind: "tooLong", bars: 68, max: 64 }).text}
        onPress={noop}
        onDelete={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain(
      'class="sec-problem kp-problem">That&#x27;s 68 bars; a section can have up to 64.',
    );
  });

  it("song order: repeats folded, in colour, with an add button per section", () => {
    const h = renderToStaticMarkup(
      <SongOrder
        groups={songOrderView(twoParts)}
        sections={sectionCardsView(twoParts, "C")}
        onMove={noop}
        onCount={noop}
        onAppend={noop}
      />,
    );
    expect(h).toMatch(/aria-label="Verse ×2">Verse<small>×2</);
    expect(h).toContain('aria-label="Chorus">Chorus');
    expect(h).toContain(">+ Spare</button>");
  });
});

describe("section sheets", () => {
  const section = (usesSong: boolean) => ({
    name: "Chorus",
    songValue: "♩ 120",
    usesSong,
    onSongDefault: noop,
  });

  it("a Song default row, on while the section plays the song's value", () => {
    const own = renderToStaticMarkup(
      <TempoSheet value={132} onChange={noop} onClose={noop} section={section(false)} />,
    );
    expect(own).toContain('aria-label="Tempo · Chorus"');
    expect(own).toMatch(/aria-pressed="false"><b>Song default \(♩ 120\)/);
    expect(own).toContain("Only “Chorus”");
    const inherits = renderToStaticMarkup(
      <GroovePicker
        part="drums"
        options={grooveOptions("drums", STYLES)}
        current={trackGroove(split, "drums")}
        onPart={noop}
        onPick={noop}
        onClose={noop}
        section={{ ...section(true), songValue: "Rock simple" }}
      />,
    );
    // Only the Song default row is marked, not the grid entry it equals.
    expect(inherits.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(inherits).toMatch(/aria-pressed="true"><b>Song default \(Rock simple\)/);
  });

  it("+ change lists what the section doesn't set yet", () => {
    const h = renderToStaticMarkup(
      <SectionChangeSheet
        name="Verse"
        options={["tempo", "bass"]}
        grooves
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("♩ Tempo");
    expect(h).toContain("🎸 Bass sound");
    expect(h).not.toContain("🎹 Chord sound");
  });

  it("a section's own tempo is a set override", () => {
    expect(sectionCardsView(setSectionTempo(twoParts, sid("v"), 90), "C")[0]!.tempo).toEqual({
      value: 90,
      from: "section",
    });
  });
});

describe("songs in the studio", () => {
  it("the song row adds the meter and swing, and no grooves", () => {
    const h = html({ row: songRowView(setSwing(song, 0.33)), sections: songSections() });
    expect(h).toContain('aria-label="Meter 4/4">4/4</button>');
    expect(h).toContain(">Light swing</button>");
    expect(h).not.toContain("🥁 Drums");
  });

  it("a song card: chords shown (not edited), its own meter by the bars, overrides outlined", () => {
    const [verse, chorus] = sectionCardsView(song, "C");
    const card = (c: SectionCardView, sounding?: number) =>
      renderToStaticMarkup(
        <SectionCard
          card={c}
          selected={undefined}
          sounding={sounding}
          text={undefined}
          problem={undefined}
          last={false}
          onToken={noop}
          onAddToken={noop}
          onText={noop}
          onTextDone={noop}
          onSetting={noop}
          onRename={noop}
          onDuplicate={noop}
          onDelete={noop}
        />,
      );
    const v = card(verse!, 1);
    expect(v).toContain("4 bars");
    expect(v).not.toContain("4/4");
    expect(v).toMatch(/<span class="tok w2 playing" aria-label="IV F, 2 bars">/);
    expect(v).not.toContain('<button type="button" class="tok');
    expect(v).not.toContain("Add a chord");
    expect(v).not.toContain("🥁");
    expect(v).toContain("+ change");
    const c = card(chorus!);
    expect(c).toContain("2 bars · 3/4");
    expect(c).toMatch(/class="chipbtn ovr" aria-label="Meter 3\/4">3\/4/);
    expect(c).toMatch(/class="chipbtn ovr">Swing 50%/);
    // An empty section says so.
    const empty = sectionCardsView(addSection(song, sid("n")), "C").at(-1)!;
    expect(card(empty)).toContain("No chords yet.");
    // A stretch with no chord shows as a gap token; the sounding chord is still lit by index.
    const gappy = Song.parse({
      ...song,
      sections: song.sections.map((s, i) =>
        i === 0 ? { ...s, chords: s.chords.filter((_, j) => j !== 0) } : s,
      ),
    });
    const g = card(sectionCardsView(gappy, "C")[0]!, 0);
    expect(g).toMatch(/class="tok gap[^"]*" aria-label="No chord/);
    expect(g).toContain("no chord");
    expect(g.indexOf("no chord")).toBeLessThan(g.indexOf("playing"));
  });

  it("+ change offers a song section's meter, swing and voicing too", () => {
    const [verse, chorus] = sectionCardsView(song, "C");
    expect(unsetSettings(verse!)).toEqual(["tempo", "meter", "swing", "voicing", "chords", "bass"]);
    expect(unsetSettings(chorus!)).toEqual(["tempo", "voicing", "chords", "bass"]);
    const h = renderToStaticMarkup(
      <SectionChangeSheet
        name="Verse"
        options={unsetSettings(verse!)}
        grooves={false}
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h).toContain("Meter");
    expect(h).toContain("Swing");
    expect(h).not.toContain("grooves are on the card");
  });

  it("sound sheet for a song lists its own patches after the built-ins", () => {
    const h = renderToStaticMarkup(
      <SoundSheet
        role="bass"
        value={{ kind: "custom", id: "thump" as PatchId }}
        options={soundOptions(song, "bass")}
        onPick={noop}
        onClose={noop}
      />,
    );
    expect(h.indexOf("Electric bass")).toBeLessThan(h.indexOf("thump (custom)"));
    expect(h).toMatch(/aria-pressed="true"><b>thump \(custom\)/);
    expect(soundOptions(song, "chords").some((r) => r.kind === "custom")).toBe(false);
  });

  it("meter sheet: every common meter, the current one marked, and a Song default for a section", () => {
    const h = renderToStaticMarkup(
      <MeterSheet
        value={{ beatsPerBar: 3, beatUnit: 4 }}
        cutsFor={() => []}
        onPick={noop}
        onClose={noop}
        section={{ name: "Chorus", songValue: "4/4", usesSong: false, onSongDefault: noop }}
      />,
    );
    expect(h).toContain('aria-label="Meter · Chorus"');
    expect(h).toMatch(/aria-pressed="true">3\/4</);
    expect(h).toContain(">6/8</button>");
    expect(h).toMatch(/Song default \(4\/4\)/);
    expect(h).toContain("Sections keep their bars");
  });

  it("swing sheet: presets, the slider, and a value that isn't a preset as a percentage", () => {
    const h = renderToStaticMarkup(<SwingSheet value={0.5} onPick={noop} onClose={noop} />);
    expect(h).toContain("<b>Straight</b>");
    expect(h).toContain("<b>Light</b>");
    expect(h).toContain("<b>Heavy</b>");
    expect(h).not.toContain('aria-pressed="true"');
    expect(h).toContain("Swing 50%");
    expect(h).toContain('min="0" max="100" value="50"');
  });

  it("names what a meter change cuts", () => {
    expect(
      meterCutText("3/4", [
        { sectionId: sid("v"), name: "Verse", cut: { ...emptyCut(), chords: 2, hits: 8 } },
        { sectionId: sid("c"), name: "Chorus", cut: { ...emptyCut(), hits: 1, notes: 1 } },
      ]),
    ).toBe(
      "3/4 drops 2 chords and 8 drum hits at the end of each bar in “Verse”, and drops 1 drum hit and 1 bass note in “Chorus”.",
    );
  });

  it("names what a meter change makes shorter", () => {
    expect(
      meterCutText("3/4", [
        { sectionId: sid("v"), name: "Verse", cut: { ...emptyCut(), shortChords: 2 } },
      ]),
    ).toBe("3/4 shortens 2 chords at the end of each bar in “Verse”.");
    expect(
      meterCutText("3/4", [
        {
          sectionId: sid("v"),
          name: "Verse",
          cut: { ...emptyCut(), chords: 1, hits: 4, shortNotes: 1 },
        },
      ]),
    ).toBe(
      "3/4 drops 1 chord and 4 drum hits, and shortens 1 bass note at the end of each bar in “Verse”.",
    );
  });
});
