/**
 * The ⚙ drawer: everything you adjust while playing, in tabs. Practice (cycle,
 * custom keys, what happens when a section ends), Mix (mutes and levels), Loops
 * (recording over the section on stage, its takes, the device's timing) and App
 * (device preferences).
 */

import { toggleKey, withCycle, type CycleKind } from "../../core/practice";
import { soundName } from "../../core/sounds";
import type { SectionSettings } from "../../core/view";
import { SOUND_CREDITS } from "../../model/sampleSets";
import type { AppPrefs, Channel, KeyName, Mix, MixChannel, Practice } from "../../model/schema";
import type { DeepReadonly, NonEmpty } from "../../model/types";
import { Seg, Sheet, Switch, Where } from "../ui/controls";
import { LoopsTab, type LoopsTabProps } from "./LoopsTab";

export type DrawerTab = "practice" | "mix" | "loops" | "app";

const TABS: readonly (readonly [DrawerTab, string])[] = [
  ["practice", "🔁 Practice"],
  ["mix", "🎚 Mix"],
  ["loops", "🎙 Loops"],
  ["app", "⚙ App"],
];

export interface SettingsDrawerProps {
  tab: DrawerTab;
  onTab: (tab: DrawerTab) => void;
  onClose: () => void;
  practice: DeepReadonly<Practice>;
  onPractice: (practice: Practice) => void;
  songKey: KeyName;
  /** The custom keys to offer while another cycle is on (the saved practice drops them). */
  customKeys: readonly KeyName[];
  onCustomKeys: (keys: NonEmpty<KeyName>) => void;
  /** What the section on stage plays: the Mix names each channel's sound. */
  settings: SectionSettings;
  takeCount: number;
  levels: Mix["levels"];
  onLevels: (levels: Mix["levels"]) => void;
  prefs: AppPrefs;
  onPrefs: (prefs: AppPrefs) => void;
  loops: LoopsTabProps;
}

export function SettingsDrawer(props: SettingsDrawerProps) {
  return (
    <Sheet title="Settings" onClose={props.onClose}>
      <div className="d-tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={id === props.tab}
            className={`chipbtn ${id === props.tab ? "on" : ""}`}
            onClick={() => props.onTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {props.tab === "practice" && <PracticeTab {...props} />}
        {props.tab === "mix" && <MixTab {...props} />}
        {props.tab === "loops" && <LoopsTab {...props.loops} />}
        {props.tab === "app" && <AppTab {...props} />}
      </div>
    </Sheet>
  );
}

const CYCLES: readonly (readonly [CycleKind, string])[] = [
  ["none", "Off"],
  ["fourths", "4ths"],
  ["fifths", "5ths"],
  ["custom", "Custom"],
];
/** The picker's keys, in the spelling most players use. */
const PICK_KEYS: readonly KeyName[] = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

function PracticeTab(props: SettingsDrawerProps) {
  const { practice, onPractice, songKey, onCustomKeys } = props;
  const cycle = practice.cycle;
  const custom = cycle.kind === "custom";
  const keys = custom ? cycle.keys : props.customKeys;
  // Keys from shared or agent-written songs may be spelled differently: show them too.
  const pick = [...PICK_KEYS, ...keys.filter((k) => !PICK_KEYS.includes(k))];
  const setCustom = (next: NonEmpty<KeyName>) => {
    onCustomKeys(next);
    onPractice(withCycle(practice, "custom", next));
  };
  const pickCycle = (kind: CycleKind) =>
    kind === "custom"
      ? setCustom(keys.length ? ([...keys] as NonEmpty<KeyName>) : [songKey])
      : onPractice(withCycle(practice, kind));

  return (
    <>
      <h4 className="d-h">Cycle keys</h4>
      <Seg label="Cycle keys" options={CYCLES} value={cycle.kind} onChange={pickCycle} />
      <p className="d-sub">
        {custom
          ? "Plays the whole song in each key you picked, in order."
          : `Plays the whole song, then moves to the next key. 4ths and 5ths start from the song key (${songKey}).`}
      </p>

      <h4 className="d-h">
        Custom keys <span className="muted lower">· in the order you tap them</span>
      </h4>
      <div className={`keypick ${custom ? "" : "dim"}`} role="group" aria-label="Custom keys">
        {pick.map((k) => {
          const order = keys.indexOf(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={order >= 0}
              className={order >= 0 ? "on" : ""}
              onClick={() => setCustom(toggleKey(keys, k))}
            >
              {k}
              {order >= 0 && <small>{order + 1}</small>}
            </button>
          );
        })}
      </div>

      <h4 className="d-h">When a section ends</h4>
      <Seg
        label="When a section ends"
        options={[
          ["auto", "Go on"],
          ["manual", "Repeat it"],
        ]}
        value={practice.advance}
        onChange={(advance) => onPractice({ ...(structuredClone(practice) as Practice), advance })}
      />
      <p className="d-sub">
        Repeat keeps playing the section until you tap another one in the SONG strip.
      </p>
      <Where>Saved with this song's practice settings, and can be shared.</Where>
    </>
  );
}

const CHANNELS: readonly { channel: Channel; icon: string; label: string }[] = [
  { channel: "chords", icon: "🎹", label: "Chords" },
  { channel: "bass", icon: "🎸", label: "Bass" },
  { channel: "drums", icon: "🥁", label: "Drums" },
  { channel: "loops", icon: "🎙", label: "Loops" },
];

function MixTab(props: SettingsDrawerProps) {
  const { practice, onPractice, levels, onLevels, settings, takeCount } = props;
  const mutes = practice.mutes;
  const note = (channel: Channel): string => {
    switch (channel) {
      case "chords":
      case "bass":
      case "drums":
        return soundName(settings.instruments[channel].value);
      case "loops":
        if (practice.cycle.kind !== "none") return "Off while cycling keys";
        return takeCount === 0 ? "No takes yet" : `${takeCount} take${takeCount > 1 ? "s" : ""}`;
    }
  };
  const level = (channel: MixChannel, v: number) => onLevels({ ...levels, [channel]: v });
  return (
    <>
      <h4 className="d-h">Channels · tap the icon to mute</h4>
      {CHANNELS.map(({ channel, icon, label }) => {
        const muted = mutes[channel];
        return (
          <div className="fader" key={channel}>
            <button
              type="button"
              className={`mute ${muted ? "off" : ""}`}
              aria-label={`Mute ${label}`}
              aria-pressed={muted}
              onClick={() =>
                onPractice({
                  ...(structuredClone(practice) as Practice),
                  mutes: { ...mutes, [channel]: !muted },
                })
              }
            >
              {icon}
            </button>
            <span>
              {label}
              <small>{note(channel)}</small>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={levels[channel]}
              aria-label={`${label} level`}
              onChange={(e) => level(channel, Number(e.target.value))}
            />
            <span className="muted tnum">{muted ? "off" : levels[channel]}</span>
          </div>
        );
      })}
      <div className="fader master">
        <span />
        <span>Master</span>
        <input
          type="range"
          min={0}
          max={100}
          value={levels.master}
          aria-label="Master level"
          onChange={(e) => level("master", Number(e.target.value))}
        />
        <span className="muted tnum">{levels.master}</span>
      </div>
      <p className="d-sub">Changes are instant.</p>
      <Where>
        Mutes are saved with practice (shared: “play without drums”). Levels stay on this device.
      </Where>
    </>
  );
}

function AppTab({ prefs, onPrefs }: SettingsDrawerProps) {
  return (
    <>
      <h4 className="d-h">Display</h4>
      <Seg
        label="Theme"
        options={[
          ["dark", "Dark"],
          ["light", "Light"],
        ]}
        value={prefs.theme}
        onChange={(theme) => onPrefs({ ...prefs, theme })}
      />
      <Switch
        label="Keep screen awake"
        hint="While playing"
        on={prefs.keepAwake}
        onChange={(keepAwake) => onPrefs({ ...prefs, keepAwake })}
      />
      <h4 className="d-h">Sounds</h4>
      <ul className="credits">
        {SOUND_CREDITS.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <Where>
        These settings are for this device only.{" "}
        <a href={`${import.meta.env.BASE_URL}v2/bench.html`}>Engine bench</a>
      </Where>
    </>
  );
}
