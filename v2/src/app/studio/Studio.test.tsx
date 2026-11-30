/** The studio and its sheets rendered to HTML: mini player, title or Keep, the song row, pickers. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankSong } from "../../core/blank";
import { trackGroove } from "../../core/edit";
import { STYLES } from "../../core/styles";
import { grooveOptions, songRowView, type NowView } from "../../core/view";
import type { Transport } from "../../model/runtime";
import { BackingTrack } from "../../model/schema";
import { saveErrorText } from "../library/messages";
import { STARTERS } from "../starters";
import { Studio, type StudioProps } from "./Studio";
import { GroovePicker, SoundSheet, TempoSheet, VoicingSheet } from "./StudioSheets";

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
