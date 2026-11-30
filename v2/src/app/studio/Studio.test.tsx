/** The studio and its sheets rendered to HTML: mini player, title or Keep, the song row, pickers. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankSong } from "../../core/blank";
import { setSectionGroove, setSectionTempo, trackGroove } from "../../core/edit";
import { keypadView } from "../../core/progression";
import { STYLES } from "../../core/styles";
import {
  grooveOptions,
  sectionCardsView,
  songOrderView,
  songRowView,
  type NowView,
} from "../../core/view";
import type { Transport } from "../../model/runtime";
import { BackingTrack, type SectionId } from "../../model/schema";
import { saveErrorText } from "../library/messages";
import { STARTERS } from "../starters";
import { Keypad } from "./Keypad";
import { progressionProblemText } from "./messages";
import { SectionCard, type SectionCardProps } from "./SectionCard";
import { SongOrder } from "./SongOrder";
import { Studio, type SectionsProps, type StudioProps } from "./Studio";
import {
  GroovePicker,
  SectionChangeSheet,
  SoundSheet,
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
    const h = html({ row: songRowView(blankSong()) });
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
    onProgression: () => undefined,
    onSetting: noop,
    onRename: noop,
    onDelete: noop,
    onAdd: noop,
    onMove: noop,
    onCount: noop,
    onAppend: noop,
    onOpenComposer: noop,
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

  it("a song keeps the composer note", () => {
    expect(html({ row: songRowView(blankSong()) })).toContain("edited in the composer");
  });

  it("shows a composer failure", () => {
    expect(html({ sections: sectionsProps({ composerError: "Couldn't open" }) })).toContain(
      'role="alert">Couldn&#x27;t open',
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
      <SectionChangeSheet name="Verse" options={["tempo", "bass"]} onPick={noop} onClose={noop} />,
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
