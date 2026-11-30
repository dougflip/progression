# Progression v2 — Data Model

Schema: `v2/src/model/schema.ts` (Zod 4; persisted types are inferred from it). Runtime-only types and the engine contract: `v2/src/model/runtime.ts`. Decisions behind it: `decisions.md`.

## Layers

| Layer    | Types                                                                     | Persisted         | Shared in links                 |
| -------- | ------------------------------------------------------------------------- | ----------------- | ------------------------------- |
| Doc      | `BackingTrack` \| `Song`                                                  | library           | ✅ `envelope.doc`               |
| Practice | `Practice`                                                                | library, per item | ✅ optional `envelope.practice` |
| Device   | `LibraryStore`, `Mix`, `AppPrefs` (localStorage); `LoopAudio` (IndexedDB) | ✅                | ❌                              |
| Runtime  | `Transport`, `Position`, `Jump`, `ScheduledBar`, `EngineEvent`            | ❌                | ❌                              |

- Only `ShareEnvelope` crosses the device boundary. The schema validates it on every way in: links, imports, agent output.
- A `Song` is the only thing the engine plays. A `BackingTrack` reaches the engine through `generateSong`.
- Docs and practice are immutable values. Edits create new objects, which the library autosaves.

## How data moves

**Editing.** UI → new doc/practice object → saved into the open `LibraryItem`. The engine isn't told; it pulls.

**Playing.** At each bar boundary the engine calls the `EngineSource` getter it was given (`setSource`), so edits land on the next bar. All steps are pure until the last:

1. Source: `song = item.doc` (a `Song`), or `generateSong(item.doc, styles)` (a `BackingTrack`), plus `item.practice`. With immutable values this is a reference, not a copy.
2. `effectiveSettings(song, sectionId)`: section override ?? song default.
3. `key = lapKeys(song, practice)[lap % n]`.
4. `scheduleBar(source, position, scope, prevVoicing)` → `ScheduledBar`: numerals, chord tones, scale degrees and chromatic notes become MIDI (see Semantics), voicing and swing are applied. The bar's `voicing` is the next bar's `prevVoicing`. **Mutes are not applied here.**
5. `nextPosition(source, transport)`: advance mode, a queued `Jump` (next bar), a queued key jump (end of lap).
6. Engine: hands the whole bar to Web Audio 0.2 s before it starts. Each note's `PatchRef` resolves to an `InstrumentSpec` (`core/instruments.ts`), keyed by what it sounds like, so an edited patch is a new instrument from the next bar. Instruments live for the play session; one the song no longer uses is disposed once its last note and tail are over (`instrumentsToDispose`). Channels live for the engine; only events are scheduled. Emits `EngineEvent`s at audible time (`Tone.Draw`) for the UI; each `bar` event carries the `EngineSource` it was scheduled from (including the `doc`), so the player shows what is actually playing, even right after a swap.

Mixer levels and mutes bypass the loop: `setLevels` / `setMutes` change channel gains instantly.

**Recording a take.** `makeLooper` (engine/looper.ts): arm → the engine loops the section → at its bar 1 (`bar` event, with its context `start`) one pass is recorded (`takeShape`) → the audio is saved (`LoopStore.put`, a `LoopAudio` with `bar1Ms` and `takeMs`) → a `recorded` event carries the `LoopTake` and the item that was open when it was armed (`itemId`); the app adds it to that item (`addRecordedTake` → `addTake`), open or not. Failures are `RecordError`s; nothing is added. The app's looper lives beside its engine (`app/appLooper.ts`); deleting a take goes doc first, then audio, then `engine.forgetTake` (`app/takeActions.ts`).

**Playing takes.** `scheduleBar` lists the takes sounding in each bar (`barInTake`; none while a cycle is on). The engine reads each from a `TakeLibrary` (`unloaded | loading | ready | missing | failed`): the store's audio, decoded once and aligned with the device's offset (`alignTake`). A pass starts at the take's bar 1 (or mid-take on a fresh start) and stops at the next bar if the take stops being scheduled.

**Samples.** ▶ first loads the song's sample sets (`songSampleSets`), waiting up to 1.5 s (`loadingSounds` event; pause or stop cancels). Sets load once per session into a `SampleLibrary` (status: `unloaded | loading | ready | failed`), fetched through the Cache API. Each bar also starts loading any set an edit added.

**Editing a progression.** The keypad and the token edits (`core/progression.ts`) build a new progression string; `setProgression` checks it (parses, ≤ 64 bars, not shorter than a take) and returns the new doc or a typed `ProgressionProblem`. On a problem the doc is unchanged, so playback keeps the last good progression.

**Opening in composer.** `generateSong(recipe, styles)`, titled "‹title› (song)" (`composerTitle`) → new saved `LibraryItem` (`origin: "created"`). Nothing links back. Its takes get new ids (`copyTakes`) and a copy of their audio, owned by the new item (`copyTakeAudio`, before the doc is saved). Duplicate and Keep do the same.

**Changing a meter.** `setSongMeter(song, meter)` / `setSectionMeter(song, id, meter?)` → `{ song, cuts }`: each section whose meter changed goes through `remeterSection` (`core/time.ts`; bars kept, each bar keeps its place, content past a bar's new end dropped), and `cuts` lists what each section lost (a `Cut`: chords, hits and notes dropped, chords and notes made shorter), so the UI confirms before applying.

**Duplicating a section.** `duplicateSection(doc, id, newId, takeId)` → the copy after the original (not in the order) and the takes' `TakeCopy`s. The app copies the audio (`copySectionAudio`), then `addSectionCopy` adds the copy to that item's doc as it is by then (a take with no copied audio is left out; a gone item or section changes nothing).

**Editing a section note by note.** The section editor's edits (`core/sectionEdit.ts`) take the song and a section id and return a new `Song`, keeping `checkSection`'s rules: `toggleHit` / `clearHits` (a grid cell's span), `addChord` / `setChord` / `moveChord` / `resizeChord` / `deleteChord` (within the neighbouring chords), `addNote` / `setNotePitch` / `moveNote` / `resizeNote` / `deleteNote` (one note per start), and `setSectionBars` (→ `{ song, cut }`, or a typed `BarsProblem` below a take's length). An edit that can't be made returns a typed `EditProblem` (shown with `editProblemText`) and nothing changes. What the grid shows comes from `gridView` (`core/grid.ts`), in cells of the grid picked; the inspectors (`chordInspector`, `noteInspector`) give the selection's harmony and where each ◀ ▶ − + step goes (`StepTargets`), and `followCell` where the grid scrolls to keep the playhead in view. Undo (`core/undo.ts`) is a stack of `{ before, after }` docs kept by the app while the editor is open; it steps back only while the open doc is still the last `after` (compared by identity), so a recorded take is never undone.

**Starting a part over.** `regeneratePart(song, sectionId, part, groove, styles)` → new `Song`: that part (drums or bass) made again from a groove, bar by bar in the section's meter (`partFromGroove`: the drum pattern each bar; the bass phrase for the chord at each bar's start, none where there's no chord; a pattern in a shorter or longer bar is what `remeterSection` would make of it). The pick goes into the section's `seed` (a part's own style only when it differs from `style`); a section without a seed gets one, its progression from its chords (`seedProgression`, one token per bar), with `parts: [part]`, since the other part wasn't made by it. Starting the other part over adds it, and `parts` goes once both are covered (absent = both, so generated seeds never carry it). `partOrigin` compares a part with what its seed's groove plays over the section now: `empty`, `own` (no seed, or a seed that didn't make it), or `groove` with `edited`. `seedPartGroove` is the groove the picker marks.

**Regenerate.** `regenerateSection(song, sectionId, seed, styles)` → new `Song`. Keeps the section's id, name, overrides and loops; replaces chords, drums and `parts`. The result is 4/4 (a meter override is set or dropped to match), and takes longer than the new section are shortened to fit.

**Showing.** Screens read view functions (`core/view.ts`): `playerView(doc, practice, position, scope, styles)` gives the key, laps, arrangement, section, settings with their source (`song` or `section`), and chips (numeral, name, bars). They take the doc because a generated song can't tell which backing-track settings were overridden.

**Library.** Pure rules on `LibraryStore` (`storage/library.ts`): `addItem`, `openItem`, `keepScratch`, `deleteItem`, `loadStarter`, `editCurrent`. Audio is handled around them by the app (`app/appLibrary.ts`).

**Sharing.** `shareEnvelope(doc, practice, include)` (takes removed) → `encodeEnvelope` → `…/v2/?s=`. On open: `readLink` (`decodeEnvelope` → `wrapDoc` → `validateEnvelope` → `withoutTakes`) → new saved `LibraryItem` (`origin: "shared"`). Pasted JSON goes through `readImport`, with `origin: "imported"`. Both return a typed `IncomingProblem` instead of throwing.

## Semantics

- **Bar length** in ticks = `beatsPerBar × 48 × 4 / beatUnit` (4/4 → 192, 3/4 and 6/8 → 144).
- **Tempo** always counts quarter notes per minute, also in 6/8 or 2/2. Seconds per tick = `60 / (bpm × 48)`.
- **Swing** (0–1) delays off-beat 8th notes: 0 = straight, 1 = triplet feel (off-beat at tick 32 of each beat, not 24). Events between the beat and the off-beat scale proportionally. Applied in `scheduleBar`; `ScheduledBar` times may be fractional ticks.
- **Registers** (fixed, v1 parity):
  - Chords: root at or above MIDI 48 (C3), lowered by octaves until the top note is ≤ 76 (E5) for triads / ≤ 72 (C5) for 4-note chords. Voice-leading picks the inversion closest to the previous chord.
  - Chord notes = the register root an octave down, plus the upper voicing. 7th chords are shell voicings (no 5th), as in v1.
  - Bass: two octaves below that chord root. `chordTone` resolves relative to it. `scaleDegree` / `chromatic` resolve relative to the tonic in the bass register (where tone 1 of a I chord lands), so they don't move with the chord. `octave` shifts by 12 per step.
  - Cycle laps stay within a tritone of the first lap's key (−5…+6 semitones), as in v1.
- **Chord tones**: 1/3/5/7 come from the quality (sus chords: 3 = the suspended note; triads: 7 = maj7 for major, ♭7 for minor/aug/sus, °7 for dim); 9/11/13 are natural extensions. A `chordTone` note where no chord sounds is skipped. _Differs from v1:_ v1's bass read "5" from the shell voicing, so it played the 7th on maj7/m7/dom7 chords; v2 plays the fifth.
- **Chord names** (display only; `core/spelling.ts`) are spelled by letter: a step's letter is the key's letter + (degree − 1), so ♭VII in C is Bb, ♭VI in Eb is Cb, IV in Gb is Cb. A name that would need a double flat/sharp falls back to the simpler enharmonic (♭VI in Db → A). _Differs from v1:_ v1 named roots from a sharp or flat table by pitch class (♭VII in C → A#). Note names with no scale step behind them (MIDI notes, lap keys) still use the tables.
- **Slash chords** (`ChordEvent.bass`): bass tone 1 becomes the slash note, the nearest one to the chord's bass root (−5…+6 semitones); other tones and the chord voicing are unchanged.
- **Held chords**: a chord is struck once and rings for its duration. A bar it continues into lists it with `continued: true`; the engine strikes it only when playback starts or jumps into that bar.
- **Voicing modes**: `root` never voice-leads; `voice-lead` leads from the previous chord across laps; `voice-lead-loop` starts fresh on the first bar of each lap (v1).
- **Bass phrases** in styles use `major` or `minor` by the sounding chord: minor, m7, dim, m7b5, dim7, mMaj7 → `minor`; everything else → `major`.
- **Cycle laps**: `fourths` / `fifths` start from the song key (12 laps); the first lap keeps the song key's spelling, later laps are spelled with flats for fourths and sharps for fifths (v1); `custom` plays its keys as given. Chord names follow the lap key's spelling. A lap ends when the arrangement completes, or when the section ends while looping one section or in manual advance (so "Repeat it" with a cycle plays each repeat in the next key). A queued section jump lands when the current section ends; a chord jump at the next bar. If that bar also ended a lap, the lap still advances.
- **Patches**: `chords` patches play polyphonically, `bass` monophonically (a new note cuts the previous one). A synth's filter is 12 dB/octave; with an envelope its cutoff sweeps from `frequency` up `octaves` at the envelope's peak. Effects run in order after the source; reverb is v1's (a synchronous noise impulse with 10 ms pre-delay, equal-power wet/dry). A sampler pitches each note from the nearest sampled note; until its set loads (or if it fails) it plays the role's default patch.
- **Generator**: a section's chords last their `:bars` or bars-per-chord; each bar repeats the drum style's one-bar drums and the bass style's phrase for the chord sounding in that bar. The track's `instruments` (any subset of roles) become the song's, over the defaults; a section's become its `overrides.instruments`.
- **Split grooves**: drums and bass each have a style (`partStyle`): the section's `drumsStyle` / `bassStyle`, else its `style`, else the same on the track (`style` is required there). The seed keeps `style` as before and adds `drumsStyle` / `bassStyle` only for a part whose style differs, so docs written before the split make the same seeds and the same music.

## Validation rules

Field-level ranges are in `schema.ts`. Objects are strict (unknown keys are rejected, so agent typos fail loudly). Cross-field rules the Zod schema enforces (`.superRefine`):

- **Ids**: unique within their collection (section ids per doc, take ids per section).
- **Arrangement**: every entry references an existing section.
- **Chords**: sorted by `start`; no overlaps; `start + duration ≤` section length (`bars ×` bar length of the section's effective meter).
- **Drums**: per instrument, sorted, unique, every tick `<` section length.
- **Parts**: sorted by `start`, one note per start (parts are monophonic: a note is cut where the next starts); every note `start <` section length (a note may ring past the end).
- **Loops**: take ids unique per section; `take.bars ≤ section.bars` (a backing section's bars come from its progression).
- **Instruments**: a built-in patch is only used for its own role (`pad-v1` chords, `bass-v1` bass, `kit-v1` drums), in songs and backing tracks alike; backing tracks take built-ins only (`BuiltinPatchRef`); every `PatchRef` with `kind: "custom"` resolves to a key in `song.patches` whose `role` matches. Custom patches can't play drums.
- **Patches**: parameter ranges in `schema.ts` (times 0–10 s, volume −40…+6 dB, filter 20–20000 Hz, ≤ 4 effects); a sampler's `set` must be a known sample set.
- **Seeds**: `parts`, when present, lists each of `drums` / `bass` at most once.
- **Progressions** (`BackingSection`, `SectionSeed`): every token parses (`[b#]NUMERAL[suffix][/[b#]NUMERAL][:bars]`, grammar in `core/numerals.ts`), `:bars` is 1–16, and the generated section is ≤ 64 bars.
- **Ticks** are integers ≥ 0; durations > 0. Any tick is valid (the UI snaps; triplets need e.g. 16).
- **Strings** are trimmed and non-empty.
- **LibraryStore**: exactly one `scratch` item; `currentItemId` exists.

## Screen → data trace

| UI                                | Fields                                                                                                                                                                                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stage: title, meta, key, tiles    | `playerView(...)`: `title`, `settings` (`from: "section"` → accent), `key`, `chips`; key tap → `doc.key`                                                                                                                                          |
| Stage: sounding tile / bar / beat | engine events: `chord` (`chordIndex`), `bar`, `beat`; bar dots = `chip.bars`, `meter`                                                                                                                                                             |
| Tile cue (dashed)                 | `Transport.jump` (`kind: "chord"`) or `Transport.cue` / paused `at` → every chord in that bar; a tap queues `chordTap` (tapping the queued one again cancels; `sectionTap`, `keyTap` likewise)                                                    |
| SONG road                         | `arrangement[]` (`bars` → width, `color` → `sectionColor`); current = `arrIdx`; dashed = `Transport.jump` (section)                                                                                                                               |
| KEY strip                         | `lapKeys(...)` (`keys`, `lap`); dashed = `Transport.keyJump`                                                                                                                                                                                      |
| Dock ■ / ▶ / ❚❚, status line      | `Transport.status`, `at` / `cue`; "Loading sounds…" = `loadingSounds` event until the next `transport` event                                                                                                                                      |
| ⚙ Practice                        | `Practice.cycle` (custom keys inside it), `Practice.advance`                                                                                                                                                                                      |
| ⚙ Mix                             | mute buttons → `Practice.mutes`; sliders → `Mix.levels`; sound names = `soundName(settings.instruments[role])`                                                                                                                                    |
| ⚙ Loops                           | `loopsSection` (shown or queued section); `takeRowsView(source, id, loopProblems)`; looper state; `AppPrefs.loopOffsetMs/silenceWhileRecording`; edits `updateTake`, `deleteTake`                                                                 |
| Stage: 🎙 on the road, marker      | `arrangement[].loops` (an unmuted take); looper state + `section.bar`                                                                                                                                                                             |
| Studio card 🎙 → Loops             | `SectionCardView.takes`; `showSection(song, transport, id)` → jump, loop, cancel the queued jump, or nothing                                                                                                                                      |
| ⚙ App                             | `AppPrefs.theme`, `AppPrefs.keepAwake`; `SOUND_CREDITS`                                                                                                                                                                                           |
| Library: starters                 | starters (the `starter-*` fixtures) → Scratch (`loadStarter`); confirm when Scratch is `edited`                                                                                                                                                   |
| Song-level settings (studio)      | backing: `BackingTrack.style/drumsStyle/bassStyle/drums/bass/voicing/tempo/instruments`; song: `Song.defaults.tempo/meter/swing/voicing`, `Song.instruments`                                                                                      |
| Studio: mini player               | `nowView(...)`: sounding chord (engine `chord` event), section, bar, next chord                                                                                                                                                                   |
| Studio: title                     | `doc.title` (Scratch: Keep → new item)                                                                                                                                                                                                            |
| Studio: song row                  | `songRowView(doc)`; sounds offered = `soundOptions(doc, role)`; edits `setTempo`, `setVoicing`, `setSound`, `setTrackGroove`; songs: `setSongMeter` (`cuts` → confirm), `setSwing`                                                                |
| Groove picker                     | `grooveOptions(part, STYLES)`; current = `trackGroove(doc, part)`                                                                                                                                                                                 |
| Autosave banner                   | `saveLibrary` → `SaveError` → `saveErrorText`                                                                                                                                                                                                     |
| Studio: section cards             | `sectionCardsView(doc, key)` (`kind` per doc; song tokens are chords or gaps); edits `setProgression`, `renameSection`, `addSection`, `duplicateSection`, `deleteSection`, `setSectionGroove/Tempo/Sound`; songs: `setSectionMeter/Swing/Voicing` |
| Studio: keypad                    | `keypadView`, `keypadPress`, token edits (`core/progression.ts`) → `setProgression`; drafts and selection are UI state, not saved                                                                                                                 |
| Studio: song order                | `songOrderView(doc)` (`orderGroups`); edits `moveGroup`, `setGroupCount`, `appendToOrder` → `setArrangement`                                                                                                                                      |
| Open in composer                  | `generateSong` → `composerTitle` → `copyDocForItem` → new item (`origin: "created"`)                                                                                                                                                              |
| Instruments sheet                 | `Song.instruments` (`PatchRef`s), `Song.patches`                                                                                                                                                                                                  |
| Section editor: grid              | `gridView(song, id, key, grid, styles)`: cells, chord blocks, drum lanes, bass notes, takes, part origins; playhead = `playheadCell` from the `bar` and `beat` events; scroll = `followCell`                                                      |
| Section editor: chords            | `Section.chords[]` (ticks); `addChord`, `moveChord`, `resizeChord`, `setChord` (keypad), `deleteChord`; inspector = `chordInspector`                                                                                                              |
| Section editor: drums             | `Section.drums[instrument]` (ticks); `toggleHit`, `clearHits`                                                                                                                                                                                     |
| Section editor: bass              | `Section.parts.bass[]` (any `Pitch` kind); `addNote`, `moveNote`, `resizeNote`, `setNotePitch`, `deleteNote`; inspector = `noteInspector`                                                                                                         |
| Section editor: loops             | `Section.loops[]` → the stage's ⚙ Loops tab (`showSection`)                                                                                                                                                                                       |
| Section editor: Start over        | `regeneratePart` → `Section.drums` or `parts.bass`, and `Section.seed` (`parts` for a new seed); header = `partOrigin`; marked = `seedPartGroove`                                                                                                 |
| Section editor: ⚙, bars           | `Section.overrides` (the studio's section sheets); `setSectionBars` (`cut` → confirm)                                                                                                                                                             |
| Section editor: looping, undo     | `Transport.scope` (`kind: "section"`) while open; undo = the app's `UndoStack` (not saved)                                                                                                                                                        |
| Section settings                  | `Section.overrides`                                                                                                                                                                                                                               |
| Library (title ▾)                 | `savedItems(...)`; name = `doc.title`; badges = `doc.kind`, `origin`, `practice.cycle`; Delete names `docTakeIds`                                                                                                                                 |
| Scratch "replace?" confirm        | `LibraryItem.state` (`kind: "scratch"`)                                                                                                                                                                                                           |
| Share sheet (↗)                   | `shareEnvelope(...)`; toggle includes `practice` (default: `!isDefaultPractice`), summary = `practiceSummary`                                                                                                                                     |

## Choices made in the model

- **Zod 4 is the schema.** Types are inferred from it (no drift), it validates at runtime, and `z.toJSONSchema()` produces the agent skill's docs.
- **Maps keyed by role or channel** (`Song.instruments`, `Practice.mutes`, `Mix.levels`) accept any subset of keys: a missing key takes its default (`DEFAULT_INSTRUMENTS`, `DEFAULT_MUTES`, `DEFAULT_LEVELS`), an unknown key is rejected, and parsed values always have every key. That's what keeps adding a role or channel additive: docs saved before it lack the key.
- **Additive-only evolution within version 2:** add optional fields or widen unions; never rename, remove or narrow. Planned additions that already fit this rule:
  - `NoteEvent.velocity?`
  - drum hits widen from `Tick` to `Tick | { start, velocity }`
  - new keys in `Section.parts` (melody, second line), widening `Role`
  - `LoopTake.offset?`; `BackingTrack.meter?` / `swing?`; `register?`; swing widening to `{ amount, subdivision }`
- **TypeScript patterns** (see the header of `schema.ts`): discriminated unions for every "kind" (`LibraryItem.kind`, `PatchRef`, `StyleRef`, `Cycle`, `Jump`, `PlayScope`, `Transport.status`, `Pitch`); branded ids; `NonEmpty` where empty is invalid; `DeepReadonly` inputs; exhaustive switches.
- **`Cycle` carries its custom keys**, so "custom with no keys" can't exist. Trade-off: switching the cycle away from custom drops the list from the saved data; the editing UI can remember it for the session.
- **`Transport` is a union on `status`**: paused always has a position, playing may have queued jumps, stopped may have a cue. `scope` (whole arrangement vs one section) survives pause/stop.
- **The engine pulls** its source at bar boundaries rather than being pushed edits.
- **Optional = inherit.** No `null`s, so an override is simply a field that's present.
- **Chord qualities are v1's full set** (13). Keys keep their spelling (`F#` vs `Gb`). No `mode` field: `i`, `♭III`, `♭VI` cover minor tunes.
- **`ppq` is in the song** even though it's always 48, so an agent reading the JSON knows the unit.
- **Storage is versioned** (`LibraryStore.version`, `AppPrefs.version`) separately from docs, so local formats can migrate. A new `AppPrefs` field needs no version bump: `loadPrefs` falls back field by field, so prefs saved before `silenceWhileRecording` read it as off.

## Deferred (don't guess; defined in the named milestone)

- **More sounds:** a real Rhodes (samples with a clear licence, or an FM oscillator kind for a synth one), upright bass, organ.
- **Per-take timing nudge:** an optional `nudgeMs` on `LoopTake` (default 0), beside `gain`/`muted`, added to the device's loop offset (not replacing it, so device-offset changes still move every take). Takes keep the untrimmed recording, so it re-trims without re-recording; the take library would align per take instead of per device offset. (Not the planned `offset?`, which is where in the section a take starts.)
- **Custom drum kits** (a `PatchRole` of `drums`), and more effect and oscillator kinds: additive widenings.
- **Open question:** custom styles (v1's user-authored patterns). `StyleRef` only has `kind: "builtin"` today; a `kind: "custom"` member would be an additive widening.
