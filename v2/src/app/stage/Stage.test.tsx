/**
 * The stage rendered to HTML (no DOM needed): for every fixture it renders the view's
 * data, and it marks the sounding tile, cued tiles, the road and the KEY strip.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_PRACTICE } from "../../core/settings";
import { STYLES } from "../../core/styles";
import { playerView } from "../../core/view";
import { validateEnvelope } from "../../model/envelope";
import type { Transport } from "../../model/runtime";
import type { ShareEnvelope } from "../../model/schema";
import { STARTERS } from "../starters";
import { Stage, type StageProps } from "./Stage";

const files = import.meta.glob<unknown>("../../../fixtures/*.json", {
  import: "default",
  eager: true,
});
const fixtures = Object.entries(files)
  .filter(([p]) => !p.endsWith("/frozen.json"))
  .map(([p, raw]) => {
    const r = validateEnvelope(raw);
    if (!r.ok) throw new Error(p);
    return { name: p.split("/").pop()!, env: r.value as ShareEnvelope };
  });

const ARR = { kind: "arrangement" } as const;
const noop = () => {};
const STOPPED: Transport = { status: "stopped", scope: ARR };

function props(env: ShareEnvelope, over: Partial<StageProps> = {}, arrIdx = 0): StageProps {
  const practice = env.practice ?? DEFAULT_PRACTICE;
  const view = playerView(env.doc, practice, { arrIdx, lap: 0, bar: 0 }, ARR, STYLES);
  return {
    view,
    transport: STOPPED,
    cycle: practice.cycle,
    beat: undefined,
    activeChord: undefined,
    loading: false,
    error: undefined,
    cued: new Set(),
    onTitle: noop,
    onKey: noop,
    onChip: noop,
    onSection: noop,
    onKeyLap: noop,
    onSettings: noop,
    onPlay: noop,
    onStop: noop,
    onShare: noop,
    onEdit: noop,
    ...over,
  };
}
const html = (p: StageProps) => renderToStaticMarkup(<Stage {...p} />);
const count = (s: string, re: RegExp) => s.match(new RegExp(re, "g"))?.length ?? 0;

describe("Stage", () => {
  it.each(fixtures)(
    "renders $name: title, key, every chip, a road entry per arrangement entry",
    ({ env }) => {
      const p = props(env);
      const out = html(p);
      expect(out).toContain(p.view.title);
      expect(out).toContain(`>${p.view.key}<`);
      for (const chip of p.view.chips)
        expect(out).toContain(`aria-label="${chip.numeral}, ${chip.name}"`);
      // The SONG road only shows when there's more than one entry to choose from.
      const entries = p.view.arrangement.length;
      expect(count(out, /title="Play this section next"/)).toBe(entries > 1 ? entries : 0);
    },
  );

  const otherside = {
    version: 2,
    doc: STARTERS.find((s) => s.id === "otherside")!.doc,
  } as ShareEnvelope;
  const blues = { version: 2, doc: STARTERS[0]!.doc } as ShareEnvelope;

  it("stopped: ▶, stop disabled, no tile lit, tap the key to change it", () => {
    const out = html(props(blues));
    expect(out).toContain('aria-label="Play"');
    expect(out).toMatch(/aria-label="Stop"[^>]*disabled/);
    expect(out).not.toContain("tile cur");
    expect(out).toContain('aria-label="Change key"');
    expect(out).toContain("<span>♩ 120</span> · <span>Rock</span>");
  });

  it("playing: ❚❚, the sounding tile lit and earlier ones dimmed, the beat dot on", () => {
    const transport: Transport = {
      status: "playing",
      scope: ARR,
      at: { arrIdx: 0, lap: 0, bar: 0 },
    };
    const out = html(props(otherside, { transport, activeChord: 2, beat: 1 }));
    expect(out).toContain('aria-label="Pause"');
    expect(count(out, /class="tile past"/)).toBe(2);
    expect(count(out, /class="tile cur"/)).toBe(1);
    expect(out).toMatch(/<i class="on"><\/i>/);
  });

  it("road: sized by bars, coloured by section, the current entry outlined, a queued one dashed", () => {
    const transport: Transport = {
      status: "playing",
      scope: ARR,
      at: { arrIdx: 0, lap: 0, bar: 0 },
      jump: { kind: "section", arrIdx: 2 },
    };
    const p = props(otherside, { transport });
    const out = html(p);
    expect(out).toContain(`flex-grow:${p.view.arrangement[0]!.bars}`);
    expect(out).toContain("var(--sec-1)");
    expect(count(out, /class="cur"/)).toBe(1);
    expect(count(out, /class="q"/)).toBe(1);
  });

  it("paused: the status says where ▶ resumes and the cued tile is dashed", () => {
    const transport: Transport = {
      status: "paused",
      scope: ARR,
      at: { arrIdx: 0, lap: 0, bar: 0 },
    };
    const out = html(props(blues, { transport, cued: new Set([0]) }));
    expect(out).toContain("Paused · ▶ resumes at the dashed chord");
    expect(out).toContain("tile jump");
  });

  it("loading sounds: says so, and ❚❚ cancels", () => {
    const out = html(props(blues, { loading: true }));
    expect(out).toContain("Loading sounds…");
    expect(out).toContain('aria-label="Pause"');
    expect(out).not.toMatch(/aria-label="Stop"[^>]*disabled/);
  });

  it("a playback error shows as an alert banner", () => {
    const transport: Transport = {
      status: "paused",
      scope: ARR,
      at: { arrIdx: 0, lap: 0, bar: 0 },
    };
    const out = html(props(blues, { transport, error: "boom" }));
    expect(out).toContain('role="alert"');
    expect(out).toContain("Playback paused: boom. ▶ carries on from here.");
  });

  it("cycling: the lap's key with the cycle, a KEY strip, ⚙ lit, no key picker", () => {
    const cycle4 = STARTERS.find((s) => s.id === "cycle-4ths")!;
    const env = { version: 2, doc: cycle4.doc, practice: cycle4.practice } as ShareEnvelope;
    const out = html(props(env));
    expect(out).not.toContain("cycling");
    expect(out).not.toContain('aria-label="Change key"');
    expect(count(out, /title="(Play|Repeat) this key next"/)).toBe(12);
    expect(out).toContain("icon lit");
  });

  it("✎ opens the studio; a save failure shows as an alert", () => {
    const env = { version: 2, doc: STARTERS[0]!.doc } as ShareEnvelope;
    expect(html(props(env))).toContain('aria-label="Edit"');
    expect(html(props(env, { saveError: "Can't save" }))).toContain('role="alert">Can&#x27;t save');
  });

  it("split grooves show both styles in the meta, each marked on its own", () => {
    const env = fixtures.find((f) => f.name === "backing-split-grooves.json")!.env;
    expect(html(props(env))).toMatch(/title="Drums">Rock<\/span> \/ <span title="Bass">Funk</);
    // The bridge overrides only its bass style.
    expect(html(props(env, {}, 1))).toMatch(
      /title="Drums">Rock<\/span> \/ <span class="ovr" title="Bass">Ballad</,
    );
    // The outro's style covers both parts: one name, marked.
    expect(html(props(env, {}, 2))).toContain('<span class="ovr">Shuffle</span>');
  });

  describe("loops", () => {
    const withTakes = (muted: boolean) => {
      const doc = structuredClone(otherside.doc);
      if (doc.kind !== "backingTrack") throw new Error("a backing track");
      doc.sections[0]!.loops = [
        {
          id: "t1",
          name: "Take 1",
          bars: 1,
          gain: 1,
          muted,
          recorded: { key: doc.key, tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
        } as never,
      ];
      return { version: 2, doc } as ShareEnvelope;
    };

    it("marks sections with unmuted takes on the road, dimmed while cycling", () => {
      const env = withTakes(false);
      const name = env.doc.sections[0]!.name;
      const out = html(props(env));
      expect(out).toContain(`aria-label="${name}, `);
      expect(out).toMatch(/, with loops"/);
      expect(out).toContain('class="mic" title="Has loops">🎙');
      const cycling = html(props(env, { cycle: { kind: "fourths" } }));
      expect(cycling).toContain('class="mic off" title="Loops are off while cycling keys"');
      expect(html(props(withTakes(true)))).not.toContain("🎙");
    });

    it("shows a recording marker near the title, with the bar", () => {
      expect(html(props(blues, { recording: { kind: "recording", bar: 2, of: 4 } }))).toContain(
        'class="rec-mark" role="status">● Recording · bar 2 of 4',
      );
      expect(html(props(blues, { recording: { kind: "arming" } }))).toContain(
        "● Recording starts at bar 1",
      );
      expect(html(props(blues))).not.toContain("rec-mark");
    });

    it("while looping one section, a chip goes back to the song", () => {
      const scope = { kind: "section", sectionId: otherside.doc.sections[0]!.id } as const;
      const practice = DEFAULT_PRACTICE;
      const view = playerView(
        otherside.doc,
        practice,
        { arrIdx: 0, lap: 0, bar: 0 },
        scope,
        STYLES,
      );
      const looping = html(props(otherside, { view, onUnloop: noop }));
      expect(looping).toContain(`🔁 Looping ${view.section.name} · Back to the song`);
      expect(html(props(otherside, { onUnloop: noop }))).not.toContain("Back to the song");
      // Not while recording: the loop is what's being recorded over.
      expect(
        html(props(otherside, { view, onUnloop: noop, recording: { kind: "arming" } })),
      ).not.toContain("Back to the song");
    });
  });
});
