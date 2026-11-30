/** The ⚙ drawer rendered to HTML: each tab shows the right data and labels. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_PRACTICE } from "../../core/settings";
import { sectionSettings } from "../../core/view";
import { SOUND_CREDITS } from "../../model/sampleSets";
import { DEFAULT_LEVELS, type Practice } from "../../model/schema";
import { DEFAULT_PREFS } from "../../storage/local";
import { STARTERS } from "../starters";
import { SettingsDrawer, type SettingsDrawerProps } from "./SettingsDrawer";

const noop = () => {};
const doc = STARTERS[0]!.doc;

function html(over: Partial<SettingsDrawerProps>) {
  const p: SettingsDrawerProps = {
    tab: "practice",
    onTab: noop,
    onClose: noop,
    practice: DEFAULT_PRACTICE,
    onPractice: noop,
    songKey: "C",
    customKeys: [],
    onCustomKeys: noop,
    settings: sectionSettings(doc, doc.sections[0]!.id),
    takeCount: 0,
    levels: DEFAULT_LEVELS,
    onLevels: noop,
    prefs: DEFAULT_PREFS,
    onPrefs: noop,
    loops: {
      section: { name: "Verse", next: false },
      state: { kind: "idle" },
      bar: { now: 1, of: 4 },
      availability: { kind: "available" },
      error: undefined,
      takes: [],
      offsetMs: 0,
      silenceWhileRecording: false,
      saveError: undefined,
      onRecord: noop,
      onCancel: noop,
      onTake: noop,
      onDelete: noop,
      onOffset: noop,
      onSilence: noop,
    },
    ...over,
  };
  return renderToStaticMarkup(<SettingsDrawer {...p} />);
}

describe("SettingsDrawer", () => {
  it("is a dialog with Close and four tabs, the open one selected", () => {
    const out = html({ tab: "mix" });
    expect(out).toContain('role="dialog" aria-label="Settings"');
    expect(out).toContain(">Close<");
    expect(out.match(/role="tab"/g)).toHaveLength(4);
    expect(out).toContain(">🎙 Loops<");
    expect(out).toMatch(/aria-selected="true"[^>]*>🎚 Mix/);
  });

  it("practice: the cycle, custom keys numbered in tap order, Go on / Repeat it", () => {
    const practice: Practice = {
      ...DEFAULT_PRACTICE,
      cycle: { kind: "custom", keys: ["A", "E", "D"] },
    };
    const out = html({ practice });
    expect(out).toMatch(/aria-pressed="true"[^>]*>Custom/);
    expect(out).toContain("A<small>1</small>");
    expect(out).toContain("E<small>2</small>");
    expect(out).toContain("D<small>3</small>");
    expect(out).toContain(">Go on<");
    expect(out).toContain(">Repeat it<");
    expect(out).toContain("can be shared");
  });

  it("practice: custom keys dim while another cycle is on; odd spellings still show", () => {
    const out = html({ customKeys: ["G#"] });
    expect(out).toContain("keypick dim");
    expect(out).toContain("G#<small>1</small>");
  });

  it("mix: every channel with its sound's name (never a patch id), loops shown, mutes marked", () => {
    const practice: Practice = {
      ...DEFAULT_PRACTICE,
      mutes: { ...DEFAULT_PRACTICE.mutes, drums: true },
    };
    const out = html({ tab: "mix", practice, takeCount: 2 });
    for (const name of ["Chords", "Bass", "Drums", "Loops", "Master"]) {
      expect(out).toContain(`aria-label="${name} level"`);
    }
    expect(out).toContain("<small>Pad</small>");
    expect(out).toContain("<small>Synth bass</small>");
    expect(out).toContain("<small>Kit</small>");
    expect(out).toContain("<small>2 takes</small>");
    expect(out).not.toMatch(/-v1/);
    expect(out).toMatch(/aria-label="Mute Drums" aria-pressed="true"/);
    expect(out).toContain("Levels stay on this device");
  });

  it("app: theme, keep-awake and every sound credit", () => {
    const out = html({ tab: "app" });
    expect(out).toMatch(/aria-pressed="true"[^>]*>Dark/);
    expect(out).toMatch(/role="switch" aria-checked="true"/);
    for (const credit of SOUND_CREDITS) expect(out).toContain(credit);
    expect(out).toContain("this device only");
    // The loop offset and silence live in the Loops tab only.
    expect(out).not.toContain("Loop offset");
    expect(out).not.toContain("Silence while recording");
  });

  it("loops: the Loops tab for the section on stage", () => {
    const out = html({ tab: "loops" });
    expect(out).toMatch(/aria-selected="true"[^>]*>🎙 Loops/);
    expect(out).toContain("● Record over Verse");
  });
});
