# Progression v2 — Decisions

Latest decisions only. Rewrite in place as understanding changes; don't append history.
Background and goals: `version-2.md`.

## Modes

- Two modes, two UIs, one playback engine.
  - **Backing track**: quick. Edit a small `BackingTrack` recipe (progression, key, tempo, style).
  - **Composer**: detailed. Edit a full `Song` directly.
- The engine only plays `Song`. A `BackingTrack` is converted to a `Song` by a generator at playback time.
- "Open in composer" saves the generated `Song` as a new item, "‹title› (song)", and opens it in the studio. One-way: nothing syncs back to the recipe.
- Composer can start one part of a section (drums or bass) over from a groove ("Start over from…"), which explicitly overwrites that part. The core can also regenerate a whole section from its seed (`regenerateSection`); the UI doesn't offer it.

## Data model

- The whole app state is plain, serializable data, described by one schema.
- The schema is the single source for TS types, runtime validation, and agent-facing docs. Schema: `v2/src/model/schema.ts`; data flow and screen trace: `data-model.md`.
- The format carries a version field (`version: 2`) from day one. Within a version, changes are additive only (see `data-model.md`).
- Schema: Zod 4.
- TypeScript patterns first: discriminated unions for every "kind" (never `isX` booleans), branded ids, non-empty tuples where empty is invalid, immutable values (`DeepReadonly`), exhaustive switches. Details: `schema.ts` header.
- Clean break from v1: no v1 URL/preset import.
- Settings cascade: song defaults → section overrides (style, tempo, meter, instruments). Finer-grained overrides can come later.

## Where settings live

- **Generator inputs** (`BackingTrack`, with per-section overrides): progression, bars per chord, the drum groove and the bass groove (each a style + simple/busy; `style` is the default for both, `drumsStyle` / `bassStyle` pick another per part), and sounds (built-in patches only; custom patches are for songs). The sounds pass straight through to the generated song's `instruments` and section overrides.
  - In composer they're only the `seed` a section remembers for "Regenerate"; drums and bass are stored note by note.
- **Rendering** (`Song.defaults`, with section overrides): tempo, meter, swing, voicing, instruments.
  - Voicing is applied by the engine at play time (voice-lead-loop depends on playback order), never stored as notes.
- **Practice** (separate `Practice` object, works the same in both modes): cycle + custom keys, advance (auto/manual), channel mutes.
  - Room to grow: new practice-time settings go here, not into the song.
- **Local only**: volume levels, playback position, theme, keep-awake.
  - localStorage keys: `progression-v2-library` (`LibraryStore`), `progression-v2-mix` (`Mix`), `progression-v2-prefs` (`AppPrefs`). Each is validated on load; a library that no longer validates is copied to a backup key, never wiped, and the app starts fresh.
- Resolution: a section override always wins; otherwise the section uses the song value.
  - Changing a song-level setting affects every section without an override, from the next bar. Sections with an override are unaffected.
  - The UI labels song-level controls as "Song", and the player shows what the current section actually plays, with overrides marked.
- Mixer changes (mutes, levels) apply instantly, not at the next bar; they're channel gains, not scheduled notes. Both live in the ⚙ drawer's Mix tab despite being stored separately.

## Screens

Direction A ("Stage & Studio", `explore/a-stage.html`). Areas not built yet keep the earlier decisions until their chunk confirms the change (`m8-plan.md` → "Where direction A differs").

- **The stage is home** in both modes, stopped or playing: what's playing, big. No automatic view switching; playback continues across screens.
  - Top: the title ▾ (opens the library) with "♩ tempo · style" (songs: meter; "Rock / Funk" when drums and bass differ) for the section on stage, overrides in the accent colour. ✎ opens the studio.
  - The key ("Key of C", tap to change `doc.key`; while cycling it shows the lap's key, and the KEY strip says the rest), the section's chord tiles, beat dots, the SONG road, the KEY strip while cycling.
  - The dock: ⚙, ■, ▶/❚❚, ↗ Share. It replaces the action bar on the stage.
  - While the looper is armed or recording, a "● Recording · bar 2 of 4" marker sits in the title row (tap: the Loops tab), so the key row doesn't move.
  - While looping one section (recording leaves it looping, for overdubs), the status line has "🔁 Looping Verse · Back to the song", which returns to the arrangement (`changeScope`). Hidden while armed or recording.
  - One-time notices (a shared link or import opened, a link that couldn't be read, a library that had to be reset) show as a banner under the title, dismissed with OK. Opening another item clears one: it's about the item it came with.
- **⚙ drawer** (one sheet, tabs) holds everything you adjust while playing: **Practice** (cycle, custom keys, "When a section ends: Go on / Repeat it"), **Mix** (mute and level per channel, named by the sound playing), **🎙 Loops** (see Looper), **App** (theme, keep-awake, sound credits). It replaces the separate Mix, Loops and Settings sheets.
- Sheets slide up from the bottom with Close at the top right (a side panel on wide screens). Escape or the backdrop also closes them.
- **The studio** (✎) edits the open item; **Done** returns to the stage. Playback carries on across both.
  - The mini player on top: ■, ▶/❚❚, the sounding chord, section and bar → the next chord (`nowView`, following advance, loops and a queued jump), Done.
  - Title: renamed in place (Enter or leaving the field saves; blank puts the old name back). Scratch shows its Keep form instead.
  - The song row, labelled **Song** (sections without their own setting play these): Key, ♩ tempo, "🥁 Drums · Rock simple", "🎸 Bass · Rock simple", 🎵 voicing, 🎹 chord sound, 🎸 bass sound. 🎸 means bass everywhere; the word says groove vs sound. Each opens a sheet; a change is heard from the next bar. The Key chip works while cycling too: it sets the key the cycle starts from (the stage hides its key picker then). Sounds offer the role's built-ins, and a song's own (custom) patches by name. A song's row has no grooves (its parts are notes, edited in the composer); it has the meter ("4/4") and swing ("Straight") instead.
  - The groove picker: a tab per part, every style × simple/busy drawn small from the style data (drums: cymbals, snare, kick; bass: its line over a major and a minor chord), the current one marked. Setting a track's groove writes one form: `style` is the drums' style, `bassStyle` only when the bass differs.
- **Autosave failures** (storage full, storage refused) show an alert banner on the stage and in the studio until a save works again. Text: `saveErrorText`.
  - **Sections** (backing tracks): a card per section in its colour: name, bars, "plays ×2" or "not in the song order", and the chords as tokens (numeral and name in the key shown, a bars badge; the chord sounding now is lit). Under them the grooves ("🥁 Drums · Rock simple song" when inherited, accent outline when the section sets its own), any own ♩ tempo or sound, and "+ change" for the rest. Each opens the song row's sheet for that section, with a "Song default (value)" row that removes the override. A section's groove is per part: `drumsStyle` + `drums` or `bassStyle` + `bass`, never `style`.
  - **Sections** (songs): the same cards, from the same functions (`core/edit.ts` takes either doc kind where the logic is the same). The chords show as tokens from the section's `ChordEvent`s (a length other than one bar says so: "2 bars", "2 beats"), lit while sounding, and a gap token ("– no chord") wherever no chord sounds; tapping them opens the section editor. The bars show the meter when it isn't the song's ("2 bars · 3/4"). Overrides on the card: ♩ tempo, meter, swing, 🎵 voicing, sounds; "+ change" offers the rest. An empty section says "No chords yet."
  - ⋯ on a card: Rename, 🎙 Loops, Duplicate, Delete (an inline confirm naming its recordings and how often it plays; the only section can't go). Deleting takes it out of the song order. **Duplicate** adds "‹name› copy" right after it, not in the song order; its takes are copied under new ids with their audio (the audio first, then the copy joins the item as it is by then).
  - A card with takes shows "🎙 2". It, or ⋯ → 🎙 Loops, puts that section on stage and opens the ⚙ Loops tab (`showSection`: a queued section jump, or a cue when stopped; while looping another section, or for a section not in the song order, it loops this one). Recording happens only in the Loops tab.
  - **+ Section** adds "Section N" at the end of the song order: I IV V I (one bar per chord) in a backing track, an empty 4-bar section in the song's meter in a song.
  - **Numeral keypad**: tap a token to select it (a caret marks where + inserts). Degrees with each chord's name in the key (a degree gives its diatonic chord), every quality, ♭ ♯ (toggle), /bass (the next degree is the bass note), 1 / 2 / 4 bars, ⌫. Each press edits at once (heard from the next bar); a press that can't be used says why on the card and in the keypad. It docks at the bottom on a phone (the selected chord scrolls up above it) and is a side panel on wide screens. "⌨ Type instead" swaps the card's tokens for the progression as text.
  - **Song order**: the arrangement with repeats folded ("Verse ×2"). Tap one for ◀ Earlier, Later ▶, −1 (Remove at one) and +1; an Add row puts any section at the end. Move buttons, no drag.
  - **Open in composer** at the bottom, with a one-time notice in the studio.
- **The section editor** (songs; a card's chords open it): one section note by note. Opening it loops that section (`setScope`; a queued jump is cancelled); **Done** goes back to the studio and the whole song.
  - Header: the mini player ("Chorus (looping)", ● while the looper waits or records), the section's name, bars and meter, ⚙ (every section setting, each opening its studio sheet, plus **Bars**).
  - Tools: ✎ Draw / ⌫ Erase, the grid (⅛, 1/16, ⅛ triplet; only grids that divide the bar, so 7/8 has no triplets), ↶ Undo.
  - The grid scrolls sideways, about one bar per phone width: a bar ruler; **Chords** (blocks; Draw on an empty cell adds the I up to the bar's end or the next chord); **🥁 Drums** (kick, snare, hat, open hat, crash, any other lane with hits, the rest under "+ more"; Draw toggles a hit, and a cell with an off-grid hit clears it); **🎸 Bass** (notes labelled R/3/5 or by name; Draw adds a root note one cell long); **🎙 Loops** (one row per take; tapping one, or "Record over this section…", goes to the stage's ⚙ Loops tab with the section still looping, which ends the editor). The playhead follows the audible beat, and the grid follows the playhead, a bar at a time; a scroll or tap on the grid stops that for 3 s. Erase removes what's tapped. An edit that can't be made (a stale tap) says why above the grid (`editProblemText`).
  - Each part's header says where it came from ("from Rock busy · edited", "your own", "empty") and has **Start over from… ▾**: the groove picker for that part; a pick replaces only that part (chords and the other part stay) and is recorded in the section's `seed`. A section without a seed gets one, its progression from its chords (one token per bar), that covers only the part started over (`seed.parts`): the other part stays "your own" until it's started over too. The picker marks the seed's groove only for a part the seed made. "edited" means the part no longer matches what that groove plays over the section's chords now, in its meter.
  - Inspector for the selection: a **chord** (name, place, length; ◀ ▶ moves it and − + resizes it by one grid step within its neighbours; the 4b keypad without bars; Delete) or a **bass note** (chord tone / scale degree / chromatic with its value, octave −2…+2, ◀ ▶ − +, Delete). Drums have no selection.
  - **Bars** (⚙): more adds empty bars; fewer drops what starts past the new end and shortens a chord that ran past it, after a confirm naming both ("2 bars drops 4 drum hits and shortens 1 chord at the end of “A”."), and is refused below a recording's length.
  - **Undo**: a stack of the editor's own edits (sheets opened from it included) while it's open. It only steps back while the doc is still the one its last edit made; anything else that changed the item (a take recorded) ends it, so undo never removes a recording.
- **Touch targets** are at least 44 px everywhere except the grid's cells (a 1/16 cell is about 16 px wide on a phone). On a phone the section editor's inspector runs edge to edge so its keypad keys keep 44 px.
- **Text that doesn't parse** (every text field): it stays an unsaved draft on its card with the error inline, and the doc keeps the last good value, so playback carries on ("Still playing …"). The same holds for keypad edits that would make a section too long or shorter than its recording.

## Player UI

- Chord tiles: the shown section's chords, numeral and name in the current key, one grid column per bar (1–4). The sounding chord is lit, earlier ones dimmed; a chord longer than a bar shows bar dots.
- **Dashed means "going here instead"**: a tapped chord (lands at the next bar; tap again to cancel), a queued section in the SONG road, a queued key in the KEY strip, or where ▶ resumes when paused. A status line says "Paused · ▶ resumes at the dashed chord" or "Loading sounds…".
- The key row and the tiles start at a fixed place near the top, so they don't move as sections change.
- **SONG road**: the arrangement, each entry sized by its bars (never narrower than a readable label) and coloured by its section, filled as it plays. A section with an unmuted take has a small 🎙, dimmed while cycling. A long arrangement scrolls sideways and keeps the current entry in view; so does the KEY strip. Tap to queue a section (tap again to cancel). Hidden when the arrangement has one entry, and while looping one section.
- **Section colours** come from the section's place in the doc's section list (`sectionColor`, six colours, wrapping), so a section keeps its colour wherever it appears. Never stored.
- **Sound names** come from one label map (`core/sounds.ts`), never from patch ids. A custom patch is named by its key.
- While ▶ waits for sounds, ❚❚ or ■ cancels. A playback error shows a banner (`role="alert"`); the engine has paused on a bar and ▶ carries on.
- Keep-awake (on by default) holds a screen wake lock while playing.

## Practice

- `cycle`: `none | fourths | fifths | custom` (a tagged union; `custom` carries its non-empty key list). Fourths/fifths start from the song key, and the first lap keeps its spelling (Eb stays Eb); later laps are spelled with flats for fourths and sharps for fifths (v1), so Eb in fifths goes Eb, A#, F.
- `custom` plays its keys as given (absolute keys). The song key is ignored while cycling, so v1's "key must equal `customCycleKeys[0]`" invariant goes away.
- A cycle lap ends when the arrangement completes (in manual advance, or looping one section: when the section ends); the engine picks the next lap's key at that boundary (just-in-time, no lap bookkeeping).
- `advance: manual` repeats the current arrangement position until a jump is queued. The UI calls it "When a section ends: Go on (auto) / Repeat it (manual)". A section jump lands when the current pass of the section ends; a chord jump at the next bar.
- While cycling, every repeat in manual advance is a lap: "Repeat it" + a cycle plays the section in each key in turn. Tap the current key in the KEY strip to stay in it for one more pass.
- Mutes are intent ("play without drums"), so they're shareable. Levels are device-specific, so they aren't.

## Time

- Model supports any meter; build 4/4 straight first.
- Meter lives on the section (`beatsPerBar`, `beatUnit`).
- All positions and lengths are integer ticks at a fixed PPQ (48 per quarter: divisible by 2, 3, 4, 6 → 8ths, 16ths, triplets).
- Chords are `{ start, duration }` in ticks, not grid slots. The section editor snaps to the grid picked (⅛ = 24, 1/16 = 12, ⅛ triplet = 16 ticks); anything off it shows in the cell it starts in.
- Swing is a playback setting applied at schedule time; the stored data stays straight. It swings 8th notes, amount 0–1 (1 = triplet feel). Presets (`core/time.ts`): Straight (0), Light (0.33), Heavy (0.66), plus a slider; any other amount shows as a percentage ("Swing 50%").
- **Changing a meter** (the song's, or a section's own) keeps each section's bars, and each bar keeps its place: content at an offset in bar 2 stays at that offset in bar 2. Shorter bars drop chords, hits and notes that start past a bar's new end (chords and notes running past it end there); longer bars add empty time at each bar's end (a chord that filled a bar still does). When something would be dropped or cut short, the meter sheet confirms first, naming what and where ("3/4 drops 4 drum hits and shortens 2 chords at the end of each bar in “A”."). The song's meter and swing are chips on a song's song row.
- Tempo (BPM) always counts quarter notes, also in 6/8.
- Registers are fixed per role (v1 parity: chords from C3, bass two octaves below the chord root). Not stored in docs.

## Pitch

- Songs stay key-agnostic: Roman numerals for chords, no absolute pitches stored.
- A note's pitch is a tagged union, resolved to MIDI by the engine:
  - chord tone (root, 3rd, 5th, 7th, …) — what v1 bass uses
  - scale degree (relative to the key)
  - chromatic semitone offset (relative to the key)
- The UI may expose only chord tones at first; the model and engine support all three.
- Resolution rules (details in `data-model.md` → Semantics):
  - Chord tones are the chord's real tones: "5" is the fifth on 7th chords too (v1's bass played the 7th there).
  - A slash chord's bass note is the one nearest the chord's bass root.
  - Scale-degree and chromatic notes are measured from the tonic, not the chord.
- Parts are monophonic: a new note cuts the previous one.

## Sound

- Instruments are data: a `Patch` is either a `synth` (oscillator, envelope, optional filter, effects) or a `sampler` (a sample set by id). Shape: `schema.ts`; semantics: `data-model.md`.
- A patch's `role` decides how it plays: chords polyphonic, bass monophonic. Registers stay fixed per role.
- v1's pad and bass are built-in patches written as data, with v1's exact settings (proven by rendering both). The drum kit stays code; custom kits are deferred.
- Built-ins are frozen: a new sound gets a new id (`piano-v1`), so saved songs never change how they sound.
- Sample sets are referenced by id; audio never goes in a song or a link. Sets are added to the app (with licence and credit), never removed.
  - Each set is built reproducibly from its original download (`scripts/build-sample-sets.mjs`): one velocity layer, sparse notes, leading silence trimmed, faded, Ogg Vorbis (like v1's drums). Built-in sampler volumes are matched to v1's synths by measured loudness.
  - Credits for shipped sounds (`SOUND_CREDITS`) are shown in the app.
- Samples are fetched on first use and cached with the Cache API in app code (v1's service worker is untouched). A sampler plays its role's default synth until its set has loaded, or if loading fails.
- Effects: reverb only for now; more kinds widen the union.
- Synth patches are meant to be authored mostly by an agent ("natural language → patch"), with user controls optional.

## Playback engine

- **Lesson from v1:** pre-scheduling many events with Tone (pre-baked multi-lap `Tone.Part`/`Sequence`) made the app sluggish (see `e8c63c5`).
- Schedule just-in-time: each bar is computed from the current source `lookahead` (0.2 s) before it starts and handed to Web Audio whole. Bar start times are summed from each bar's tempo and length, never read from a timer, so nothing drifts.
- Edits, jumps and scope changes take effect at the next bar boundary; one made in the last `lookahead` of a bar lands a bar later. Instant updates aren't required.
- **Late bars** (the main thread stalled longer than `lookahead`): the bar starts just after it's computed, never in the past, so it's one hiccup instead of a burst of overdue notes. The timeline shifts by the lost time. Counted in the engine's stats; the bench shows them.
- **Errors** while computing a bar pause playback on the audible bar and emit an `error` event; ▶ resumes there once fixed. A failing `play()` rejects and leaves the transport as it was. Listener exceptions never stop the engine.
  - This replaces v1's rebuild/teardown complexity. There's nothing to cancel and rebuild; the next bar just reads new data.
- Instrument nodes (synths, samplers) live for a play session and survive edits; only events are rescheduled. Channels (levels, mutes) live as long as the engine.
  - Instruments are keyed by patch content: an edited patch builds a new one at the next bar, and the old one is disposed once the song no longer uses it and its tail has finished (so slider drags don't pile up nodes).
  - v1 lesson: disposing the synth on rebuild cut off ringing notes (`c43e200`).
  - Pause and stop fade the session out and dispose it: that's how notes already handed to Web Audio are cancelled.
- The engine captures Tone's context once and takes its instruments and UI-event scheduler as options, so tests render offline on Node (`node-web-audio-api`) with recording instruments.
- Tone caveats found: a Tone source can't start twice at the same instant, so drums never share a synth (v1's ride bell did); `MetalSynth` can't hold more than one future trigger (v1's fallback closed hat is now filtered noise); `Tone.Reverb` renders its impulse with `Tone.Offline`, which swaps the global context (the pad reverb builds its impulse synchronously instead).
- Don't use Tone containers that snapshot data at construction (`Tone.Sequence` captures step values once).
- Timing logic (song + position → events for a bar) is a pure function, unit-tested without Tone.

## Transport

- Playback position is always a bar: `{ arrIdx, lap, bar }`. Pause, resume and every jump land on a bar start.
- **Pause** stops sound and keeps the position; ▶ resumes from the start of that bar.
- **Stop** stops sound and clears the position; ▶ starts from the top.
- **Jumps:** tap a chord chip (→ that chord's bar) or a section in the SONG scrubber / arrangement (→ its first bar).
  - While playing, a **section jump** is queued and lands when the current section finishes (cue "chorus next" mid-verse, play into it). It stays outlined until then; a new tap replaces it.
  - While playing, a **chord jump** lands at the next bar (precise navigation within what you hear).
  - Section and chord jumps share one queued slot: the last tap wins, so there's only ever one dashed target.
  - While paused/stopped: moves where ▶ starts.
  - A chord jump lands on its bar, so the cue outlines every chord in that bar. Later option (engine-only): land on the chord's own beat by switching mid-bar at the same in-bar offset.
- **Key jumps** (KEY scrubber, shown whenever a cycle is on) are the one exception: they land at the end of the current lap (end of the section in manual advance).
  - Tapping the current key repeats it; any other key skips to it.
- SONG and KEY scrubbers sit above the transport, as in v1; the SONG scrubber is hidden while looping a single section.
- Edits that make a saved position invalid clamp it (missing section → first, bar past the end → bar 1) rather than discarding it.
- **Looping a section and back** (`changeScope`): entering a loop keeps the bar; leaving returns to the arrangement entry you were on if it's that section, else its first entry.
- **Voice-leading** carries across pause (resume sounds continuous) and resets on stop.
- Position is local playback state: never shared, never stored in the song.

## Looper

- Loops belong to sections, in songs and backing tracks alike (the generator carries a backing section's takes into its song). A section holds a list of takes; overdub = add a take. Every unmuted take plays together, from the section's bar 1, every time the section plays.
- Loops are off while a key cycle is on (a take is in one key): no recording, no playback. Pitch-shifting may come later.
- A take records what the section was (`recorded`: key, tempo, meter). Later changes are shown as warnings; the take still plays, unstretched.
- Recording (v1's flow): arming loops the section; the recording runs one pass from its bar 1 (it starts at arming, so bar 1 is always inside it). Optional "silence while recording" for no headphones. Pause or stop cancels.
- The loop offset (mic and output latency) is one device setting, adjusted by ear (v1 found ~50 ms on a laptop, ~350 ms on a phone). It's a cut, not a delayed start (as in v1): a take keeps its raw recording and where bar 1 fell in it (`bar1Ms`); each pass plays a section-long slice cut from `bar1Ms + offset`, started exactly on the section's bar 1. A new offset recuts every take from its next pass, without re-recording. Below 0 pads silence at the front (the take plays later).
- **UI: the ⚙ drawer's 🎙 Loops tab**, the same in both modes, for the section on stage (or the section queued next, "Chorus · next on stage"): "● Record over Verse" (its states: idle, waiting for bar 1, recording with the bar, saving; tap to cancel), why it can't record (cycling, a browser without recording), recording errors inline, the takes ("all play together": on/off, name renamed in place, bars, level, ✕ with an inline confirm; warnings from `takeWarnings`; a `missing`/`failed` take is marked and offers Delete), and **Timing**: the loop offset (a number field with −50 −10 +10 +50 nudges, clamped to −1000…5000 ms; some v1 devices needed over a second; text that isn't a number keeps the last good value) and "Silence while recording". Those two live only here, not in the App tab. Texts: `app/loopsText.ts`. The section editor's 🎙 lane opens it too (on the stage, the section still looping).
- A take goes into the item open when recording was armed (`recorded.itemId`, `addRecordedTake`), even if another is open by then; if that item or section is gone it's dropped and the sweep removes its audio. Opening another item stops playback, which cancels a recording; Keep cancels one too (Scratch is reset). If the library can't save, the tab says new takes won't be kept.
- The device settings are `AppPrefs.loopOffsetMs` and `silenceWhileRecording` (off by default), shared with the bench. The first recording of a session asks for persistent storage (not at startup: Firefox prompts).
- Copying an item ("Open in composer", Duplicate, Keep) copies its take audio under new take ids, so each item owns its audio and deleting one never silences the other. A take with no audio on this device stays missing in the copy; any other failure cancels the copy (partial audio removed) and says why.
- **Storage**: IndexedDB `progression-v2`, store `loopAudio` (key = take id, indexed by owning item); the bench uses its own `progression-v2-bench`, so neither's sweep sees the other's takes. Versioned upgrades, append only; recorded audio is never wiped. The audio is saved before the take is added to the doc, so a doc never names audio that failed to save. Deleting a take removes it from the doc, then its audio; deleting an item deletes its audio; a sweep at startup removes audio no saved doc references (copies wait for it). Replacing Scratch with a starter deletes Scratch's audio (the confirm names its recordings).
- **Errors never stop playback.** A take with no audio on this device (`missing`) or that failed to load (`failed`) is silent and reported once per play session; the UI marks it and offers delete. Recording failures (mic denied or missing, unsupported, empty recording, save failed incl. a full disk) are typed; the looper returns to idle and nothing is added.
- Audio never goes in the song data or the URL. Shared links drop takes (`withoutTakes`).
- Deferred (additive later): per-take cleanup effects (v1's high-pass, compressor, limiter), take offset within the section, time-stretch for tempo changes.
- Export is deferred. The model must not block either option:
  - **Share a recording**: `Tone.Recorder` on the master output → audio file. Likely first.
  - **Share the project**: one file bundling song JSON + loop audio, imported by the recipient.
  - On mobile, both go through the Web Share API (file sharing).

## UI

- A framework renders the UI from the state data (React likely; Preact if bytes matter).
- Keep v1's headless pattern: core state + engine have no framework dependency.
- **The core exposes view data.** Pure functions (`core/view.ts`, e.g. `playerView`) return what screens show: names, numerals, bar spans, and where each setting comes from (song or section override). Views take the doc, not the generated song, since a backing track's overrides only live in the recipe. The UI renders these and holds no music logic, so it can change freely.
- Docs are immutable values; dev builds deep-freeze them as they enter (validation, generation) so in-place edits fail loudly.

## Agent workflow

- The agent is an outside tool (Claude with the `progression-song` skill in `.claude/skills/`), not an in-app feature. No backend, no API keys.
- The skill writes `Song` / `BackingTrack` JSON from a guide (`SKILL.md`) and the JSON Schema, generated from the Zod schema (`npm run agent -- schema`; each `$defs` name is the TypeScript name).
- `npm run agent -- link <file>` checks the JSON and prints a link (`--local` for the dev server). Checks: schema and cross-field rules, no takes, and one pass played through the pure core. It also prints a summary (sections, chord names in the key, length) that the agent reads back to confirm it wrote what was asked.
- Hand-written parts: `parts.md` (beside `SKILL.md`) covers counting in ticks, the kit, how bass pitches resolve and where they land, tested patterns, and what can't be written yet (no velocity, no melody, one kit). `npm run agent -- show` prints a drum grid and the bass as note names so the agent can check a part it can't hear; `expand` turns a backing track into its song so the agent can start from a style and change one part.
- The command runs the TypeScript source through Vite's module loader (`scripts/agent.mjs`): no build step and nothing generated to commit, so it can't go stale. The skill therefore runs in this repo; a self-contained bundle (for claude.ai) would be an additive build step later.
- The app also accepts pasted/imported JSON as a fallback for long URLs.

## Library and URL state

- Working state lives in a local library of items (survives refresh). Per device; no sync. Moving work between devices = share link (or project file later).
- An item = one doc (`BackingTrack` or `Song`, which carries its `title`) + its own `Practice`. A song item owns its loop takes.
- The item's kind decides the mode; there are no mode tabs. The library (tap the title on the stage) is how you switch: Scratch with Keep, Yours (newest first; badges for kind, shared/imported, cycle), + New song, Starters, Import.
- Opening something else (an item, a starter, a new song, a link, an import) stops playback; it starts from its top. Keep while Scratch plays carries on (same music, new name).
- Everything autosaves. Rename an item from its ✎ Edit screen (the doc's `title` is the item name); there's no separate rename in the library.
- **Scratch**: one reusable backing-track item for quick jams. "Keep" (name prefilled with Scratch's title) saves it as a new item (`origin: "created"`), opens it, and resets Scratch to the first starter.
- **Duplicate** adds "‹title› copy" (not opened). **Delete** confirms inline, naming the recordings; deleting the open item opens Scratch. Scratch can't be deleted.
- **+ New song**: one empty 4-bar section in C, ♩ 120 (`core/blank.ts`). Opens in the studio (name it, set its song row, tap the section to fill it).
- **Starters** (v1's built-in presets) load a copy into Scratch, with an inline confirm if Scratch has edits. First run opens Scratch pre-filled, so the app is never empty.
- "Open in composer" and "New song" create new song items and open them in the studio; the source recipe is untouched.
- The URL is for sharing only: generated on Share, read on open. It doesn't mirror state while you edit. The `?s=` param is removed from the address at startup, before it's read, so a refresh never adds the item twice (opening the same link twice adds two items).
- Opening a link adds a new library item (marked "shared with you"); it never overwrites what you were working on.
- Pasted agent JSON (a doc or an envelope) takes the same path: validate against the schema, add, open (`origin: "imported"`). Takes in a link or import are dropped, with a note. Problems are typed (`storage/share.ts`) and shown with the schema's errors; nothing is lost.
- A link carries a versioned envelope: `{ version, doc, practice? }`.
  - `practice` is optional; the Share sheet shows a summary and a toggle (on by default when it differs from defaults).
  - The Share sheet shows the link and its length; over 2,000 characters it warns and offers Copy JSON (for Import). Copy link, plus Share… where the Web Share API exists.
  - New blocks (e.g. `mix`) can be added to the envelope later without touching the song format.
- Encoding: one param, JSON → deflate (`CompressionStream`) → base64url.
- Never shared: loop audio, cached samples, volume levels, playback position, app preferences.

## Deployment

- v2 lives on `main` in its own source folder, served at `/progression/v2/` via a second Vite entry point.
  - GitHub Pages only deploys `main`, and a long-lived branch would drift from v1 fixes and dependabot updates.
- The v1 service worker (scope `/progression/`) also covers `/progression/v2/`.
  - Exclude v2 from v1's navigation fallback (`navigateFallbackDenylist`), or give v2 its own scope or manifest.

## Open questions

- Export format and order (recording vs project bundle).
- Practical URL size limit and when to fall back to JSON import.
- Where an edit takes effect (next bar vs next downbeat vs next section) for each kind of change.
- Custom styles (reusable drum + bass patterns) in v2: kept for backing tracks? How do they relate to composer sections?
