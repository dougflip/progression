# Progression v2 — M8 plan (UI)

M8 is built screen by screen, as working React, one PR per chunk and one fresh session per chunk. Each screen is used on a real phone and tuned until it's about 80–90% right, then the next one starts. The UI will keep changing after M8; what has to hold from the start is the skeleton and the consistency rules below.

The user checks back with a coordinator session between chunks to keep the pieces fitting together. Rewrite this file as chunks finish; don't append history.

## References

- **Look and layout:** `explore/a-stage.html` (direction A, "Stage & Studio"), with its tokens in `explore/common.css`. Playing is a **stage**; creating is a **studio**. The other two directions (`b-chart`, `c-tracks`) are discarded; mixing an idea in from them is fine if the user asks.
- **Behaviour:** `decisions.md` and `data-model.md`. A sketch never overrides them silently.
- **`mockup.html` is frozen.** It's no longer maintained. Use it for flows and states direction A doesn't draw (library, share, confirms, composer details). The code is the spec for every screen that has been built.

### Where direction A differs from `decisions.md`

The chunk that builds each area confirms these with the user, then rewrites `decisions.md` to match:

- **"While you play" controls** live in one ⚙ drawer with tabs. Built in chunks 2 (Practice, Mix, App) and 5 (Loops); in `decisions.md`.
- **No action bar on every screen.** The stage's dock (chunk 2) and the studio's mini player (chunk 4a) are built.
- **Song-level settings move to the studio** (the row under the title), and the stage shows only tempo and style in the title meta. Built (chunks 2 and 4a); section overrides on the cards in 4b.
- **Grooves split into a drum part and a bass part**, each picked from presets. Built in 4a (`drumsStyle` / `bassStyle`, `style` stays the default for both); in `decisions.md`.
- **Chord entry by numeral keypad**, which shows each chord's name in the current key. Built in 4b; in `decisions.md`.

## How a chunk session works

1. Read `decisions.md`, `data-model.md`, `milestones.md` (as AGENTS.md says), then this file, then the parts of `explore/a-stage.html` your chunk builds.
2. Agree the scope with the user, then build. Iterate with the user on their phone and laptop until they're happy enough to move on. The user does all manual testing, so give them a short numbered list of what to try.
3. Stay in scope. Anything outside it goes under **Open questions** here, not into the code.
4. Ship it as one PR: `npm run check` and `npm run test:quiet` pass; component tests; e2e tests for the chunk's flows (ask the user before running e2e, per AGENTS.md).
5. Before finishing:
   - Rewrite `decisions.md` / `data-model.md` for whatever this chunk decided or changed.
   - Update this file: your chunk's status, the next chunk's brief if your work changed it, and the open questions.
   - Give the user a short report for the coordinator: what shipped, decisions made, deviations from the brief, open questions, anything the next chunk must know.

## Consistency checklist

Every chunk keeps to these. The coordinator checks them between chunks.

**Structure**

- **Stage** (playing) is home. ✎ opens the **studio** (creating); **Done** returns to the stage. No automatic switching; playback continues across both.
- The stage shows what's playing, big: the key, the chord tiles (current and next), the beat, the SONG road and the KEY strip while cycling. Nothing for editing the song.
- The studio always has the mini player on top.
- Drawers and sheets slide up from the bottom, with Close at the top right. A control lives in one place.

**Data and logic**

- Components hold no music logic. What a section plays, names, colours and positions come from the core's view functions (`core/view.ts`) or engine events. New derived data means a new pure, tested view function.
- The doc and practice are immutable values. Edits make new ones and autosave.
- Say where data lives when it matters: "saved with practice (shared)" vs "this device only".

**Words and icons**

- One icon per concept, everywhere: ⭐ style · 🥁 drums · 🎸 bass (the groove and the sound; a word says which: "🎸 Bass · Rock simple" vs "🎸 Synth bass") · 🎹 chord sound · 🎵 voicing · ♩ tempo · 🔁 cycle · 🎙 loops · 🎚 Mix · ⚙ settings · ✎ create · ↗ share · 📚 library.
- Sound names come from one label map (made in chunk 2), never from patch ids.
- Song-level values are labelled **Song** where a section could override them. A section override is marked (direction A: the accent outline) wherever its value shows.
- Short, plain sentences.

**Actions and errors**

- Destructive actions use an inline confirm that names what's lost ("Delete “Blues” and its 3 recordings?"). No browser `confirm()`/`alert()`.
- Errors are typed unions turned into text by one exhaustive switch per type (as `app/player/Looper.tsx` does). Errors never stop playback unless the engine says so; banners use `role="alert"`.
- Empty states say what to do next.

**Platform**

- Phone first: works at 360 px wide, touch targets ≥ 44 px, no hover-only controls. Then laptop (direction A uses the extra width for side panels).
- Dark theme first. Light comes with the App tab.

## Chunks

| #   | Chunk                                    | Status |
| --- | ---------------------------------------- | ------ |
| 1   | Mockup sync                              | done   |
| 2   | Skeleton + the stage                     | done   |
| 3   | Library, links, import, Share            | done   |
| 4   | Studio: backing-track editing            | done   |
| 5   | Loops                                    | done   |
| 6   | Composer: 6a studio for songs, 6b editor | done   |
| 7   | Polish: checklist audit, fixes, e2e gaps | done   |

### 1. Mockup sync (done)

The mockup's data layer was ported from the real code, and its starters are the fixtures. Every Data-sheet object validates against the schema. The mockup is now frozen (see References).

### 2. Skeleton + the stage (done)

**Result.** `/progression/v2/` is the app; the bench moved to `/progression/v2/bench.html` (`app/benchMain.tsx`), and `?s=` links are forwarded to it until chunk 3. Built:

- Tuned with the user: key and tiles at a fixed place near the top; the SONG road hidden for one entry and scrolling (current entry kept in view) when long; no cycle text by the key; "Repeat it" + a cycle plays each repeat in the next key (`core/transport.ts`). Tempo stays off the stage (it's seldom changed while playing; the studio has it).
- Storage: `storage/library.ts` (pure: first run, `editCurrent`, `loadStarter`, `starterNeedsConfirm`) and `storage/local.ts` (validated localStorage for library, `Mix`, `AppPrefs`; an unreadable library is backed up, never wiped). Starters are the `starter-*` fixtures (`app/starters.ts`); first run puts the 12-bar blues in Scratch.
- `app/appEngine.ts` (one engine, pulls the open item; a backing track's song is generated once per doc value), `app/App.tsx` (state, autosave, sheets), `app/stage/Stage.tsx`, `SettingsDrawer.tsx`, `Pickers.tsx` (key sheet, starter list with inline confirm), `ui/controls.tsx` (Sheet, Seg, Switch, `cx`), `useWakeLock.ts`, `app.css` (tokens, dark and light).
- View data: `playerView` arrangement entries carry `bars` and `color` (`sectionColor`); `derive.ts` adds `roadFill` and `tileSpan`; `core/practice.ts` adds `toggleKey`; `core/sounds.ts` is the label map.
- Engine: pausing while waiting for sounds now emits a `transport` event, so "Loading sounds…" clears.
- `silenceWhileRecording` is left for chunk 5. The bench keeps its own state and looper prefs.

The brief as written:

The first real app at `/progression/v2/`. Everything later chunks build on, plus the stage, tuned until it feels right.

**Skeleton**

- App shell at `/progression/v2/`. The bench stays reachable for engine work as a second entry (e.g. `/progression/v2/bench.html`).
- Design tokens from `explore/common.css` in the app's CSS (dark first).
- Persistence: `LibraryStore` (localStorage) with Scratch. On first run Scratch holds a starter. It autosaves the current item's doc and practice. `Mix` levels and `AppPrefs` are saved too. `silenceWhileRecording` joins `AppPrefs` here or in chunk 5; it's local storage, so a version bump or an optional field, not a doc change.
- A drawer/sheet component, and the sound label map.
- Reuse the bench's pieces (`usePlayback`, `app/player/*`, `derive.ts`) and restyle them rather than rewrite. The bench keeps working.

**The stage** (`a-stage.html`: play, cycle and paused states)

- Top: title ▾ (for now opens a simple starter list that loads into Scratch; chunk 3 turns it into the library), meta (♩ tempo · style), ✎. Until chunk 4, ✎ is hidden or disabled.
- Key row: tap to change the key (edits `doc.key`). While cycling it shows the lap's key and the cycle.
- Chord tiles: current and next, numeral and name, bar dots. Tap to jump (cued outline). Paused chip.
- Beat dots. SONG road (sections sized by bars, section colours, progress fill, tap to queue a jump). KEY strip while cycling (tap to repeat or skip a key).
- Dock: ⚙, ■, ▶/❚❚, ↗. Share can stay hidden until chunk 3.
- Runtime states: "Loading sounds…" after ▶, the playback-error banner, keep-awake while playing.
- ⚙ drawer with tabs: **Practice** (cycle, custom keys picked in tap order, Go on / Repeat it), **Mix** (mute and level per channel with the sound's name; loops channel shown), **App** (theme, keep-awake, sound credits). The Loops tab comes in chunk 5.

**Tests:** component tests for the stage and drawer. e2e: first run plays a starter; play, pause, resume, stop; tap a section to queue a jump; turn a cycle on and see the KEY strip; a mute and a level survive a reload.

**Out of scope:** the library, links, Share, editing and loops.

### 3. Library, links, import, Share (done)

**Result.** `?s=` links open in the app (the bench forward is gone). Built:

- `storage/library.ts`: `savedItems`, `openItem`, `addItem`, `keepScratch`, `deleteItem`, `copyTitle`, `cleanTitle`. `storage/share.ts`: `shareEnvelope`, `shareUrl`, `readLink`, `readImport` (typed `IncomingProblem`). `storage/itemAudio.ts`: `copyTakeAudio`. `core/looper.ts`: `copyTakes`. `core/practice.ts`: `isDefaultPractice`, `cycleText`, `practiceSummary`. `core/blank.ts`: `blankSong`. `wrapDoc` moved to `model/envelope.ts`.
- `app/library/LibrarySheet.tsx` (replaces the starter list), `ShareSheet.tsx` (clipboard and Web Share passed in as `ShareDevice`), `messages.ts` (one switch per outcome type, plus stage notices). `app/appLibrary.ts`: the app's loop store, startup sweep, audio copy and delete.
- Stage: ↗ in the dock; a one-time notice banner (link opened or unreadable, import, library reset).
- The bench has its own database (`progression-v2-bench`). The app sweeps at startup; the persistent-storage request waits for chunk 5.
- Decided here (in `decisions.md`): opening another item stops playback; Keep prefills the name and resets Scratch to the first starter; Duplicate isn't opened; a long link offers Copy JSON.

The brief as written:

Everything about getting songs in and out: the library, links, import and Share. Rules: `decisions.md` → Library and URL state. The frozen `mockup.html` draws the library and Share sheets (flows, confirms, wording). Restyle them in direction A.

**Start from:**

- `storage/library.ts`: pure store rules. Add each new rule there as a pure, tested function: keep Scratch, add an item from an envelope, duplicate, delete, new song.
- `stage/Pickers.tsx`: the starter list the library replaces.
- `app/main.tsx`: remove the `?s=` forward to the bench.
- `Stage.tsx`: ↗ goes in the dock's empty right slot.

**Library** (title ▾ opens it)

- Scratch at the top, with its state.
- **Keep**: names Scratch into a new saved item (`origin: "created"`) and resets Scratch.
- Starters load into Scratch. If Scratch is edited, confirm first (as chunk 2 does).
- **Yours**: newest first, with badges (song / backing track, shared / imported, cycling). Tapping an item opens it on the stage.
- **Duplicate**: copies the doc under new take ids and copies their audio (`decisions.md` → Looper). Save the audio before the doc, so a doc never names audio that failed to copy.
- **Delete**: an inline confirm that names the recordings ("…and its 3 recordings"), then `loopStore.deleteItem`.
- **+ New song**: a minimal valid `Song` (one empty 4-bar section) as a pure core function. It opens on the stage until the studio exists (chunk 4).
- No rename yet; renaming lives in the studio (chunk 4).
- An unreadable saved library (backed up by chunk 2) gets a one-time notice saying a backup was kept.

**Links and import**

- **On load with `?s=`:** decode → validate → strip takes (`withoutTakes`) → a new saved item (`origin: "shared"`, its practice or the default) → open it. Then `history.replaceState` drops the param, so a refresh doesn't add it again. Opening the same link twice adds two items; that's fine for now.
- **An unreadable or invalid link** shows a readable message with the errors. The app opens normally and nothing is lost.
- **Import**: in the library, paste JSON (a doc or an envelope). Same path, with `origin: "imported"` and the errors listed.

**Share (↗)**

- A sheet showing the link for the open item: the envelope, no takes, and the practice toggle with its summary (on by default when it differs from the default practice).
- Show the URL length, with a warning when it's long (about 2,000+ characters).
- **Copy**, plus **Share** via the Web Share API where it's available.
- A line saying what's never included. When the item has takes: "Recordings stay on this device".

**Must fix: the bench and the app share loop audio.** Both use IndexedDB `progression-v2` / `loopAudio`. The bench's startup sweep (`Bench.tsx`, `savedTakeIds`) deletes every take its own entries don't name, so once the app has takes, opening the bench would wipe the app's recordings, and an app sweep would wipe the bench's. Give the bench its own database name (`progression-v2-bench`; it's a dev tool, so losing its old takes is fine). The app's startup sweep and persistent-storage request can then come here or in chunk 5.

**Tests**

- Unit tests for every new `storage/library.ts` function, and the link and import paths, with invalid input.
- Component tests for the library and Share sheets.
- e2e:
  1. Open a share link: the item is added, the param is gone and the item plays.
  2. Open an invalid link: a message, and the app still works.
  3. Keep Scratch.
  4. Replace an edited Scratch with a starter, after the confirm.
  5. Duplicate, then delete.
  6. Share from one browser context and open the link in another, with the same song and practice.
  7. Import pasted JSON.

**Out of scope:** the studio, renaming, and the Loops UI. Duplicate and Delete must still handle audio correctly.

### 4. Studio: backing-track editing

The studio from `a-stage.html` (create state; the presets picker) for backing tracks. ✎ on the stage opens it and **Done** returns. It's big, so ship it as two PRs: **4a** (model change, studio shell, song row, grooves and sounds) and **4b** (sections, keypad, song order, Open in composer).

**4a result (done).** Built:

- Model (own commit): optional `drumsStyle` / `bassStyle` on `BackingTrack`, `BackingSection` and `SectionSeed`. A part's style: the section's part style → its `style` → the same on the track (`partStyle`, `ownPartStyle` in `core/generate.ts`). Seeds add a part style only when it differs from `style`, so old docs generate identical songs (scheduled goldens unchanged). `sectionSettings` has `drumsStyle` / `bassStyle` (no `style`). Fixture `backing-split-grooves.json`. Skill and `data-model.md` updated.
- Core: `core/edit.ts` (`trackGroove`, `setTrackGroove` writing one form, `setTempo`, `setVoicing`, `setSound`, for both doc kinds where it applies); `core/view.ts` adds `grooveText`, `songRowView`, `grooveOptions`, `nowView`; `VARIANT_LABELS` (`styles.ts`), `VOICING_LABELS` (`voicing.ts`), `builtinSounds(role)` (`sounds.ts`).
- UI: `app/studio/Studio.tsx` (mini player, title or Keep, song row), `StudioSheets.tsx` (tempo, voicing, sound, groove picker). `KeepForm` moved to `app/library/KeepForm.tsx`. ✎ on the stage. `App.tsx` has a `screen` (`stage | studio`).
- Autosave failures: `saveLibrary` returns a typed `SaveError`; a banner on the stage and the studio until a save works.
- Decided with the user: field names `drumsStyle` / `bassStyle`; part words on the groove chips ("🥁 Drums · Rock simple", "🎸 Bass · Rock simple") so 🎸 can mean bass for both groove and sound; the stage meta shows "Rock / Funk" when the parts differ.
- Deviation: songs open the studio too, with the same row minus grooves (title, key, tempo, voicing, sounds), so every item can be renamed.

**4a brief as written: model first: split grooves (decided).** The drum groove and the bass groove are picked separately, each a style + variant.

- Make the change **additively** in its own commit, before any UI.
  - Add optional per-part styles to `BackingTrack` and `BackingSection` (and `SectionSeed`, so Regenerate can reproduce them).
  - `style` stays as the default for both parts, so old docs are unchanged.
  - Pick the field names with the user and keep them consistent with `drums` / `bass` (the variants).
- Update everything that reads styles:
  - `generateSong` and `regenerateSection`
  - `sectionSettings` (each part's style, with its source)
  - the stage meta (it shows one style today)
  - `data-model.md`, the agent skill (`SKILL.md`, the JSON Schema via `npm run agent -- schema`)
  - a new fixture (frozen rules: add one, never edit an old one)

**4a: the studio shell and song row**

- **Mini player on top**: ■ ▶, what's playing (chord, section, bar → next chord), Done. The stage's engine keeps running across both screens.
- **Title**: rename in place (it's `doc.title`). Scratch shows its Keep flow here too, reusing the library's.
- **Song row**: key, ♩ tempo, 🥁 drum groove, bass groove, 🎵 voicing, 🎹 chord sound, bass sound.
  - Sounds are built-ins only, filtered by role, named via `core/sounds.ts`.
  - Direction A uses 🎸 for both the bass groove and the bass sound. Settle the labels with the user and update the checklist's icon list.
- **Groove picker** (a sheet): one tab per part, a grid of every style × variant with its pattern drawn small (from the real `STYLES` data, through a view function), and the current pick marked. Picking while playing lands at the next bar, which is "hear while picking" for free.
- **Must-do: autosave failures are visible.** `App.tsx` ignores `saveLibrary`'s result today. Show a banner when saving fails (storage full is the likely case) and clear it once a save succeeds. A typed error goes through one text function. This matters before chunk 5: audio is saved before the doc, and a doc that never saved loses its takes at the next startup sweep.

**4b result (done).** Built:

- Core: `core/progression.ts` (token edits: `replaceToken`, `insertToken`, `deleteToken`, `setTokenBars`, `formatToken`; the keypad: `keypadPress`, `keypadView`, `applyKeypad`). `core/edit.ts`: `setProgression` (typed `ProgressionProblem`: unreadable, too long, shorter than a take, invalid), `renameSection`, `addSection`, `deleteSection`, `setSectionGroove` (per-part fields only; an old `style` is expanded first), `setSectionTempo`, `setSectionSound`, and the song order as groups (`orderGroups`, `moveGroup`, `setGroupCount`, `appendToOrder`, `setArrangement`). `core/view.ts`: `sectionCardsView`, `songOrderView`. `lapKeys`: the first lap keeps the song key's spelling (no goldens changed: no fixture cycles from a flat key).
- UI: `studio/SectionCard.tsx` (tokens or text draft, overrides, ⋯ rename/delete with inline confirm), `Keypad.tsx`, `SongOrder.tsx`, `messages.ts` (`progressionProblemText`). `StudioSheets.tsx`: the tempo, sound and groove sheets take an optional section (`ForSection`: title "Tempo · Chorus", a "Song default (value)" row, "Only “Chorus”"), plus `SectionChangeSheet` for "+ change". `storage/library.ts`: `composerTitle`. `appLibrary.ts`: `deleteTakeAudio` (a deleted section's recordings).
- New items open in the studio: + New song, and Open in composer (with a one-time notice, `AppNotice` kind `composer`, shown in the studio and on the stage).
- Decided with the user: unparsable text stays an unsaved draft on the card with the error inline while the last good progression plays (the rule for every text field); + Section appends to the song order; Open in composer names the song "‹title› (song)".
- Keypad rules (mine; tune on the phone): a degree gives its diatonic chord and keeps the chord's bars; ♭ ♯ toggle; /bass makes the next degree the bass (♭ ♯ then change the bass), /bass again goes back, /bass on a chord with a bass removes it; a quality returns to the root; bars equal to the section's bars-per-chord aren't stored. + inserts the I after the selected chord (or at the end). The quality row shows all 13 qualities (two rows).
- Deviations: grooves on cards keep the part word ("🥁 Drums · Rock simple") rather than the sketch's bare "🥁 Rock simple", so 🎸 stays unambiguous; on laptop the side panel says "Tap a chord…" when nothing is selected. The song order doesn't light the playing entry (the stage's road does).

**4b brief as written**

Know from 4a:

- **Section grooves (decided by the coordinator):** add `setSectionGroove` beside `setTrackGroove` in `core/edit.ts`. A section only ever writes per-part fields (`drumsStyle` + `drums`, or `bassStyle` + `bass`), so each part is overridden or not on its own; "Song default" removes that part's fields. If a section has an old `style`, expand it into per-part fields for the parts that lack one, then drop it. An override equal to the track's groove is still kept (the user set it).
- `sectionSettings` already reports each part with its source.
- The studio's placeholder line ("Editing sections … comes next") goes.
- The mini player's `nowView` takes the engine's chord index; the lit token uses the same one.
- **New items open in the studio (decided):** "+ New song" and "Open in composer" both open the new item in the studio (a song's studio is the song row until chunk 6). Update `decisions.md` (Library and Screens).

- **Section cards**: name, bars, section colour, and the chord tokens (numeral and name in the key, a bars badge). The token sounding now is lit, from the engine's `chord` event.
- **Card overrides**: the grooves, ♩ tempo and sounds, in the accent outline when set. "+ change" adds one; "Song default (_value_)" removes it.
- **⋯ menu per card**: rename, delete. Delete gets an inline confirm, and can't delete the last section. Deleting also removes the section from the song order. If the section has takes, the confirm names them.
- **Numeral keypad** for the selected token, with a caret:
  - degree row (showing each chord's name in the key), quality row, ♭ ♯ and /bass, 1 / 2 / 4 bars, ⌫
  - "type instead" falls back to the text field
  - On phone it docks at the bottom; on laptop it's a side panel.
- **Pure, tested core functions** edit the progression string: replace, insert or delete a token, set a token's bars, and build a token from keypad input. Use the grammar in `core/numerals.ts`. Components never touch the string themselves.
- **Text that doesn't parse**: keep it as a draft on the card, show the error inline, and keep playing the last good progression. (This was open since chunk 1; confirm it with the user as the rule for every field that takes text.)
- **Song order**: the arrangement as a road map, repeats folded ("Verse ×2", from a view function), with add, remove and reorder. On a phone use move buttons; drag is optional on laptop.
- **+ Section.**
- **Open in composer**: `generateSong` → a new song item (`origin: "created"`), with its recordings copied by `copyDocForItem` (`app/appLibrary.ts`). It opens in the studio.

**Also in 4b (decided; moved from 4a):** the first lap of a fourths or fifths cycle keeps the song key's own spelling (Eb, not D#). Later laps keep v1's spelling. Change `lapKeys` (`core/settings.ts`) and update its tests and any goldens deliberately.

**Tests**

- Unit tests for the groove split (generator, settings, schema, old fixtures unchanged), the progression edits, folding the song order, and `lapKeys`.
- Component tests for the studio, the keypad and the groove picker.
- e2e:
  1. ✎ → change a chord with the keypad while playing; the stage shows it from the next bar.
  2. Add a section and put it in the song order.
  3. Change the drum groove only; the bass is unchanged.
  4. Change the chord sound.
  5. Rename, then reload.
  6. Open in composer adds a song item.

**Out of scope:** editing songs (the composer, chunk 6) and the Loops UI (chunk 5).

### 5. Loops (done)

**Result.** Recording works in the app. Built:

- First commit: `App.tsx` slimmed (no behaviour change): the studio's section props, Open in composer and the song-row / section sheets moved to `app/appStudio.tsx`.
- Device: `AppPrefs.silenceWhileRecording` (old prefs read it as off); the bench uses the app's `AppPrefs` (`LooperPrefs` is gone). `app/appLooper.ts`: the app's looper, its open item, its prefs (offset applied at startup and on change), persistent storage asked at the first recording.
- Engine (small, no features): `makeLooper` takes `itemId` as a getter read at arming; `recorded` carries `itemId`; the take is named against the doc as its pass started (it used to read the source at save time, which could be another item).
- Core: `takeRowsView`, `arrangement[].loops` (`core/view.ts`); `showSection` (`core/transport.ts`); `addRecordedTake` (`storage/library.ts`); `loopsSection` (`player/derive.ts`); `deleteTake` order (`app/takeActions.ts`).
- UI: `stage/LoopsTab.tsx` (the ⚙ 🎙 Loops tab), `app/loopsText.ts` (texts, shared with the bench), `ui/NameField.tsx` (moved from the section card; take names use it). Stage: the recording marker, 🎙 on road entries, the loop chip. Studio cards: "🎙 2" and ⋯ → 🎙 Loops.
- Closed: (3) the starter-replace confirm names Scratch's recordings, and replacing Scratch deletes their audio; (4b) the section-delete confirm already reads "Delete “Verse” and its 2 recordings? It comes out of the song order (once)."; (2) one loop offset per device.
- Decided here (mine; tune on the phone): the tab records over the queued section when one is queued ("Chorus · next on stage"), else the one on stage; the recording marker sits in the title row so the key row doesn't move; Keep cancels a recording under way (Scratch is reset); the loop offset is a number field with −50 −10 +10 +50 nudges, clamped to −1000…5000 ms (a slider couldn't cover that range precisely on a phone). The iPhone's numeric keypad has no minus key: negatives come from the − nudges.
- Deviation: **"🔁 Looping Verse · Back to the song"** on the stage's status line. Recording leaves the section looping (for overdubs), and nothing else in the app leaves a loop. Hidden while armed or recording.
- e2e (`e2e/tests/v2-loops.spec.ts`) uses Chromium's fake mic (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, set per spec): record a take on a short section reached from its card, reload, delete; another item opened while armed adds nothing; off while cycling; offset and silence survive a reload.

**Chunk 6 must know:** the Loops tab is the only recording UI. A section editor that wants loops calls the app's `showLoops(sectionId)` path (`showSection`), or adds a "loop this section" toggle that uses `engine.setScope` (the stage's loop chip leaves it).

The brief as written:

Recording in the app: the ⚙ drawer's 🎙 Loops tab (`a-stage.html`: d-loops), takes on the stage and the studio cards, and the device settings. One PR. The engine, the looper state machine, the loop store and the take edits are built and tested (M6). This chunk wires them into the app; it adds no engine features.

**Already there (read first)**

- `engine/looper.ts`: `makeBrowserLooper` (states, typed `RecordError`, the `recorded` event), `browserMic`.
- `core/looper.ts`: `recordAvailability`, `takeWarnings`, `addTake` / `updateTake` / `removeTake`, `nextTakeName`, `copyTakes`.
- `storage/loopStore.ts`: `openLoopStore`, `requestPersistence`.
- The app's engine already plays takes from the device store (`progression-v2`), and `loopProblem` events report missing or failed audio.
- `app/useLooper.ts` (React view of the looper). The bench's `app/player/Looper.tsx` has the states, errors and texts. It's bench UI: reuse its texts and logic, not its layout.
- From 4b:
  - `SectionCardView.takes` counts a section's takes.
  - Deleting a section deletes its takes' audio (`deleteTakeAudio`).
  - `setProgression` refuses to make a section shorter than a take.

**First commit: slim `App.tsx` (no behaviour change).** It's about 700 lines. Move the studio wiring into its own module or hook before adding the looper:

- the section props
- `forSection`, `sectionGroove`, `openComposer`

The looper's wiring then goes in its own module beside `appEngine.ts` (e.g. `appLooper.ts`), not in `App.tsx`.

**Decided (with the user)**

- **Loops is a ⚙ drawer tab**, not a separate sheet. Rewrite `decisions.md` → Looper "UI: one Loops sheet" to match.
- **Loop offset and "Silence while recording" live in the Loops tab only**, under "Timing". The App tab doesn't repeat them. Fix `decisions.md` → Screens, which says they join App.
- **Studio cards:**
  - A card shows "🎙 2" when its section has takes.
  - Tapping it, or ⋯ → Loops, puts the stage on that section and opens the ⚙ Loops tab. If playing, use the queued section jump; if stopped, set the position.
  - Recording happens only in the Loops tab.

**Device settings**

- Add `silenceWhileRecording` to `AppPrefs` additively, defaulting to off. `loadPrefs` already falls back field by field.
- Apply `loopOffsetMs` to the engine at startup and on every change.
- **The bench reads and writes the same `AppPrefs`**, because the offset is one device setting. Remove `benchStore.ts`'s `LooperPrefs`. The bench keeps its own loop store.
- **Ask for persistent storage** (`requestPersistence`) at the first recording, not at startup: Firefox shows a prompt.

**The Loops tab** (the section on stage)

- **Header:** "Verse · the section on stage".
- **Record button:** "● Record over Verse".
  - Its states come from the looper: idle, arming, recording (with the bar it's on), saving.
  - Pause or stop cancels.
  - When recording isn't possible, `recordAvailability` says why, in plain words. Cases: cycling ("Loops are off while cycling keys"), no mic or unsupported.
- **Errors:** recording errors use the bench's texts (`RecordError`; mic denied or missing, empty recording, save failed or disk full). They show inline, and the looper returns to idle.
- **Takes** ("all play together"), one row per take:
  - an on/off switch (`muted`)
  - the name; tap to rename, with the same rule as titles
  - bars
  - a gain slider
  - ✕, with an inline confirm naming the take
- **Warnings** come from `takeWarnings`, in the sketch's words ("Recorded at ♩ 96; the song is now ♩ 100. It still plays, unstretched.").
- **Problems:** a `loopProblem` from the engine marks the row (missing: "isn't on this device"; failed: "couldn't load") and offers Delete.
- **Footer:** "Recordings stay on this device. Shared links don't include them. Loops are off while cycling keys."

**The `recorded` event → the doc**

- The take goes into the item that was open when recording started, through `addTake` (and `editCurrent`).
- Opening another item stops playback, which cancels a recording. Keep that true, and test it.
- **Order:** audio is saved before the doc names it (the looper already does this). Deleting a take removes it from the doc, then its audio.
- If the library can't save (the 4a banner), say so in the tab as well. The next startup sweep would drop the new take's audio.

**On the stage**

- **While arming or recording**, the stage shows it with the drawer closed: a "● Recording · bar 2 of 4" marker near the title.
- **Sections with unmuted takes** get a small 🎙 on their SONG road entry.
- **While cycling**, the road's 🎙 marks are dimmed. The Loops tab explains why.

**Close these open questions**

- **(3)** The Scratch starter-replace confirm names Scratch's takes.
- **(4b)** Check the section-delete confirm wording against real recordings.
- **(2)** Separate loop offsets: removed by the shared `AppPrefs` above.

**Tests**

- Component tests for the Loops tab in each looper state: idle, arming, recording, error, off while cycling, unavailable. Also take rows with warnings and problems, and the card's 🎙 count.
- Unit tests:
  - prefs migration (old prefs without `silenceWhileRecording`)
  - the `recorded` → `addTake` path landing on the item open at arming
  - take delete order
- e2e: if Chromium's fake mic works with the v1 Playwright setup (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`), record one take, see its row, reload, see it again, and delete it. If it doesn't, cover the tab without the mic and say so in the report.
- Listen checks for the user:
  - record and overdub on phone and laptop
  - set the offset by ear
  - reload keeps takes
  - delete
  - mic denied
  - cycling turns loops off
  - Keep and Open in composer carry takes

**Out of scope:** export, take trimming, take offset within the section, time-stretch, and loops in the composer's section editor (chunk 6).

### 6. Composer (done)

Editing a `Song` note by note: the studio for songs (6a), then the section editor (6b). Direction A's studio "section" view (`a-stage.html`: section; grid, tools, inspector) is the look. Two PRs.

**Read first**

- **Data:** the schema's `Section` holds `bars`, `overrides`, `chords`, `drums`, `parts`, `loops` and `seed`.
  - `chords` are `ChordEvent`s in ticks (PPQ 48), sorted and non-overlapping, with gaps for no chord.
  - `drums` are `DrumHits` (instrument → ticks), 10 instruments.
  - `parts` are monophonic notes with a `Pitch`: chordTone, scaleDegree or chromatic.
  - The cross-field rules are in `checkSection`.
- **Core:** `regenerateSection` (all parts from a seed). 4a/4b's `core/edit.ts` and `core/view.ts` functions, many written for `BackingTrack` only.
- **From chunk 5:**
  - Use `showSection` (`core/transport.ts`) for putting a section on stage.
  - Opening another item must stop playback and go back to whole-song scope (`leaveItem` in `App.tsx`), because the engine keeps its scope across `stop()`.
  - **First commit:** route every way of opening an item through one function. `addIncoming` repeats `switchTo`'s steps today. A new path can't then forget `leaveItem`.

**Decided (with the user)**

- **Meter change:** the section keeps its bars. Chords, hits and notes past a bar's new end are dropped, after an inline confirm that says what will be lost. A pure core function returns the new section and what it dropped, so the confirm can name it.
- **"Start over from… ▾"** on the drum part and the bass part opens the 4a groove picker and regenerates **only that part** of the section from the pick. Chords and the other part stay. This needs a new pure core function next to `regenerateSection`, and it records the pick in the section's `seed`. It replaces "Swap groove", which isn't built.
- **The section editor loops its section:** opening it loops that section (the Loops tab's section loop). **Done** goes back to the whole song.
- **Swing:** Straight / Light (0.33) / Heavy (0.66), defined once in core, plus a slider for anything else. A value that isn't a preset shows as a percentage.
- **The song's default meter and swing** are chips on a song's song row (coordinator's call; there's no other song-level place).

**6a result (done).** Built:

- First commit: every way of opening an item goes through `openWith` in `App.tsx` (stops playback and leaves a section loop, or carries on for Keep).
- Core: `core/time.ts` (`METERS`, `meterChoices`, `meterText`, `SWING_PRESETS`, `swingText`, `remeterSection` with a typed `Cut`). `core/edit.ts`: the section functions take either doc kind (`DocOf<D>` keeps the input's kind): `renameSection`, `addSection` (songs: empty, 4 bars), `duplicateSection` (new), `deleteSection`, `setSectionTempo`, `setSectionSound` and `setSound` (songs may pick custom patches; backing tracks throw on one). Songs only: `setSongMeter` / `setSectionMeter` (return `{ song, cuts }`), `setSwing`, `setSectionSwing`, `setSectionVoicing`. `core/view.ts`: `SectionCardView` is a union on `kind` (song cards: tokens from `ChordEvent`s with a `length` text, meter, `ownMeter`, swing, voicing); `songRowView` adds a song's meter and swing; `soundOptions`. `core/sounds.ts`: `soundLabel`. `storage/library.ts`: `addSectionCopy`. `copyTakeAudio` now removes only the copies it made on a failure (an item that owns other audio keeps it). `app/appLibrary.ts`: `copySectionAudio`.
- UI: one `SectionCard` for both kinds (song tokens are shown, not buttons; ⋯ → Duplicate), `Sections` without the keypad dock or Open in composer for songs (a "note by note comes next" line). `StudioSheets.tsx`: `MeterSheet` (common meters, inline confirm naming the cut via `meterCutText`), `SwingSheet` (presets + 0–100 % slider), `VoicingSheet` and `SoundSheet` take a section; "+ change" offers tempo, meter, swing, voicing and sounds for songs.
- Decided with the user: a meter change keeps each bar's place (a 4/4 → 3/4 change drops beat 4 of every bar, not the section's tail); Duplicate puts "‹name› copy" right after the original and not in the song order.
- Deviation: Duplicate is offered on backing-track cards too (same function).

**6a brief as written**

- **Song row** for songs adds the meter and swing chips (with sheets), next to key, tempo, voicing and sounds. Sounds for songs also list the song's custom patches by name; picking one is fine, but editing patches isn't in scope.
- **Section cards** for songs:
  - name, bars and meter when it differs
  - the chords as tokens (numeral and name in the key, from `ChordEvent`s; the sounding one lit)
  - overrides: tempo, meter, swing, voicing, sounds, with the accent outline and "Song default (value)"
  - 🎙 N
  - ⋯: Rename, Duplicate (new id, takes copied as in chunk 3), Delete (same confirm as 4b)
  - Tapping a card opens the section editor (6b; until then nothing, or a "coming next" line).
- **Song order and + Section** work for songs too. + Section adds an empty section in the song meter, 4 bars.
- **Generalise rather than fork.** Make 4b's section functions take a `Doc` where the logic is the same (rename, delete, order, tempo, sound), with a `switch` on `kind` where it isn't. One card component, with a song variant of its view data.

**6b result (done).** Built:

- Core (own commit): `core/sectionEdit.ts` (hits, chords, notes added, moved, resized, removed with typed `EditProblem`s; `setSectionBars` with a `Cut` and a typed `BarsProblem`; `regeneratePart`, `partFromGroove`, `seedProgression`, `partOrigin`; `pitchOfKind`, `withOctave`), `core/grid.ts` (`GRIDS`, `gridChoices`, `gridView`, `chordInspector`, `noteInspector`, `placeText`, `lengthText`, `pitchLabel`, `playheadCell`), `core/undo.ts` (`pushUndo`, `canUndo`, `undo`).
- UI: `studio/SectionEditor.tsx` (header, tools, grid, inspector), `MiniPlayer` exported from `Studio.tsx` (with "Chorus (looping)" and ●), `Keypad` without bars or Type instead. `StudioSheets.tsx`: `SectionSettingsSheet` (the editor's ⚙), `BarsSheet`, and `GroovePicker` with a title, words and no current pick for Start over. `messages.ts`: `barsCutText`, `barsProblemText`. `appStudio.tsx`: sheets `sectionSettings`, `bars`, `startOver`; a song card's chords open the editor; `sectionTakes` for a deleted section's takes. `App.tsx`: `Screen` is a union with `section`; `openSection` / `closeSection`; edits while the editor is open go on its undo stack.
- Decided with the user: one PR; Draw toggles drum hits (no drum selection or inspector); Start over on a section without a seed writes one, its progression from the chords; the 🎙 lane goes to the stage's Loops tab (the editor closes, the section stays looped).
- Mine (tune on the phone): a drawn chord is the I up to the bar's end or the next chord; a drawn note is a root one cell long; ◀ ▶ − + step by one grid cell; the drum lanes are kick, snare, hat, open hat, crash, plus any other with hits, the rest under "+ more"; part headers say "from Rock busy · edited", "your own" or "empty"; undo covers the sheets opened from the editor and ends when something else changes the item (a recording); a grid a meter can't divide (⅛ triplets in 7/8) isn't offered.
- e2e: `e2e/tests/v2-editor.spec.ts` (the brief's five flows).

**6b brief as written**

Know from 6a:

- Already built:
  - `remeterSection` / `setSectionMeter` (with a typed `Cut`), the swing presets (`core/time.ts`), `MeterSheet` with `meterCutText`
  - the section sheets: `StudioSheets` taking a section
- The editor's ⚙ reuses those sheets, and its bars change follows the meter's pattern: a pure function returns the cut, and the sheet confirms it.
- Wire the song card's tap to open the editor, and remove the "note by note comes next" line.
- Use `openWith` for anything that opens an item.
- Small clean-up: `appStudio.tsx` collects a deleted section's take ids by hand; use `sectionTakes` (`core/looper.ts`).

- **Header:**
  - the mini player, showing "Chorus (looping)" and a ● marker while recording (closes open question 5)
  - the section name, bars, meter, ⚙ (the card's settings) and Done
- **Grid** (horizontal scroll, one bar per screen width on a phone):
  - a bar ruler
  - a **Chords** lane: blocks with numeral and name, tap to select
  - the **Drums** group: the 10 instruments as lanes, the common five first and the rest under "more"
  - the **Bass** group: a notes lane
  - a **🎙 Loops** lane: the takes as bars; tapping one opens the ⚙ Loops tab
  - The playhead follows the engine.
  - Each part's group header says where it came from ("from Rock busy · edited", from `seed` and whether it was changed) and has "Start over from… ▾".
- **Tools:** ✎ Draw and ⌫ Erase. **Grid:** ⅛, 1/16 and ⅛ triplet. A hit off the current grid shows in the cell it starts in, and tapping that cell clears it (as before). Select / copy-paste is out of scope.
- **Inspector** for the selection:
  - **chord:** the 4b keypad, start, length, Delete
  - **bass note:** pitch kind (chord tone / scale degree / chromatic) with its value, octave, length, Delete
  - **drum hit:** Delete
- **Undo:** ↶ undoes the editor's last edit, from a stack of docs that lasts while the editor is open. Autosave still saves every edit.
- **Pure, tested core:** add or remove hits, add, move and resize chords and notes (keeping `checkSection`'s rules), set the meter (with the dropped list), regenerate one part, swing presets. Use the same draft and typed-problem pattern as `setProgression` where an edit can fail. The grid's view data (cells, blocks, labels) comes from a view function; the components draw it.
- **Bars:** change a section's bars (longer adds empty bars; shorter drops content and confirms like the meter, and is refused below a take's length as in 4b).

**Tests:** unit tests for every core edit, including meter and bar cuts, part regeneration, swing presets and the grid view. Component tests for the song cards, the grid and the inspector. e2e:

1. New song → add a section → draw a kick and a bass note → hear it (the stage shows the chords).
2. Open in composer → start the drums over from another groove; the bass is unchanged.
3. Change the meter to 3/4 with the confirm.
4. Undo.
5. Done returns to the whole song.

Listen checks for the user, phone and laptop.

**Out of scope:** custom patch editing, select / copy-paste, time-stretch, and take offsets.

### 7. Polish (done)

**Result.** Built:

- Core: `SectionSeed.parts?` (additive; decided with the user): a seed made by Start over on a section without one covers only that part, so the other stays "your own" (`regeneratePart`, `partOrigin`, `seedCovers`, `seedPartGroove`; `generateSong` never writes it). `Cut` counts what gets shorter (`shortChords`, `shortNotes`) in `remeterSection` and `setSectionBars`, and `meterCutText` / `barsCutText` say it. Song cards have gap tokens (`SongTokenView`). The inspector views give the harmony and each step's target (`StepTargets`). `followCell` (grid), `chordTap` / `sectionTap` / `keyTap` (transport), `hasSection` (settings).
- UI: `editProblemText`, shown above the grid. The grid follows the playhead a bar at a time and holds for 3 s after a scroll or tap on it (decided with the user). The keypad shows a failed press's problem, and on a phone the selected chord scrolls up above it. Touch targets 44 px (chips, tabs, the editor's tools, song order chips, "+ more"); the inspector runs edge to edge on a phone so its keypad keys stay 44 px.
- Split, no behaviour change: `SectionEditor.tsx` → `SectionGrid.tsx`, `SectionInspector.tsx`; `App.tsx` → `appStartup.ts`, `appLibraryActions.ts`.
- e2e: light theme saved and used by the studio and editor; no screen wider than the window; a take survives Keep and Open in composer with its own audio; Start over on a section you wrote; gap tokens. Already covered before: every spec runs on a phone viewport (Pixel 5) too, and a shared link carrying practice (`v2-library`).

**Audit** (stage, ⚙ tabs, library, share, studio for both kinds, section editor; 360 px, dark and light):

- Fixed: the edit-problem gap; touch targets under 44 px; the inspector's steps wrapping mid-group at 360 px; the grid's tool buttons overflowing; a notice ("… is a new song in your library") staying up after opening another item; App's tap-to-cancel rules and section lookup (now core); `appStudio`'s seed lookup for Start over (now `seedPartGroove`).
- Checked, nothing to fix: no browser `confirm()`/`alert()` outside the bench; every typed problem has one exhaustive text switch; the empty library, an empty song, an empty section and no takes say what to do; no page wider than 360 px; the light theme is readable on every screen; sound names all go through `soundName`.
- Moved to UX notes (below), not fixed.

**Brief as written**

The last M8 chunk: make the first pass sound. **Fixes, not redesigns.** It covers a whole-app check against the consistency checklist, the fixes below, and e2e gaps. One PR, or two if the audit turns up a lot.

**Not in this chunk (decided with the user)**

- **Cutover:** v2 stays at `/progression/v2/`. A separate step after M8 (M9, after you've used v2 for a while) makes v2 the app at `/progression/`. That step also decides v1's fate and its saved data, the service worker, the 2.0.0 bump and `docs.html`.
- **`docs.html`** is rewritten for v2 at the cutover. Chunk 7 leaves it alone.
- **No version bump** in chunk 7.
- **UX redesigns:** the remaining open questions and the UX notes wait for UX passes after real use. Don't act on them here.

**1. Audit against the consistency checklist** (every screen: stage, ⚙ drawer tabs, library, share, studio for both kinds, section editor):

- **Icons and words:** one icon per concept, and sound names from the label map. Overrides are marked everywhere they show. Plain sentences.
- **Destructive actions:** each has an inline confirm that names what's lost.
- **Errors:**
  - Every typed problem has text from one exhaustive switch and shows somewhere.
  - Known gap: the section editor drops `EditProblem`s (`if (!r.ok) return`). A draw on an occupied cell or a move that doesn't fit does nothing silently. Add `editProblemText` and show it inline.
- **Empty states** say what to do next: an empty song, an empty section, no takes, an empty library.
- **Phone:** works at 360 px, every touch target ≥ 44 px, nothing hover-only.
- **Light theme:** every screen is readable in it (it was built in chunk 2 and new screens may have missed it).
- **Logic leaks:** components and `App.tsx` / `appStudio.tsx` hold no music logic. Move any lookup or derivation into a core view function, e.g. `SectionEditor` reading `section.parts.bass[i]`. `App.tsx` (~680 lines) and `SectionEditor.tsx` (~790): split them where it makes them easier to read, with no behaviour change.
- Write what you found and fixed in the report. List anything bigger as UX notes, not fixes.

**2. Fixes (decided)**

- **The grid follows the playhead while playing**, and stops following while the user scrolls by hand. The view data says where the playhead is.
- **The keypad:**
  - scrolls the selected chord into view when it docks over it on a phone
  - shows a failed edit's problem in the keypad itself (as well as on the card)
- **Song cards show gaps:** a bar with no chord gets a gap token, from `sectionCardsView`.
- **Start over on a section without a seed:**
  - The new seed names the picked groove for that part only. The other part is "your own".
  - Its header must not read "from X · edited".
  - This probably needs `partOrigin` to know which parts the seed covers. Check whether the model needs an additive field, and ask the user before changing the schema.
- **The meter confirm counts what gets shorter** as well as what's dropped (`remeterSection`'s `Cut`, `meterCutText`).

**3. e2e gaps**

- List the flows each spec covers against the chunk briefs' e2e lists, and fill what's missing. Likely gaps:
  - the light theme
  - the library on a phone viewport
  - a shared link carrying practice
  - a recording surviving Keep and Open in composer
- Keep specs fast: one flow per test, no sleeps.

**Tests:** unit tests for every core change (gap tokens, the seed fix, the meter cut counts, `editProblemText`), and component tests for the inspector and keypad errors.

**Listen checks** for the user, phone and laptop: a full session start to finish.

- open a starter
- edit in the studio
- record a take
- Open in composer
- edit a section
- share a link and open it on the other device

**Report:** the audit findings (fixed, and moved to UX notes), plus the final state of the open questions.

## UX notes

The first pass ships every screen with a solid core behind it. Then UX passes rework one area at a time, each its own small chunk (brief, session, PR), starting from real use. Note anything that feels off while using the app here: one line each, with the area. Chunk sessions don't act on these unless their brief says so.

- (editor) Grid cells are narrower than 44 px (a 1/16 cell is ~16 px on a phone); drawing needs care. Zoom, or ⅛ as the phone default?
- (editor) Delete and ⌫ on a chord, and Erase, have no confirm; ↶ Undo covers them. The chord inspector has two deletes (Delete and the keypad's ⌫).
- (editor) The mini player's "A (looping) · bar 3 → F" truncates at 360 px.
- (⚙ drawer) The Practice tab borrows 🔁 (cycle) for practice as a whole, and the App tab ⚙ (settings).

## Open questions

Add questions found during a chunk here, with the chunk number. "(UX pass)" means it waits for a UX pass after real use (see UX notes); chunk 7 doesn't act on it.

- (2) The custom-key picker offers 12 keys (C Db D Eb E F F# G Ab A Bb B) plus any other spelling already in the list; the key sheet offers all 17. Enough?
- (2) Long sections (12+ chords) make several rows of tiles; on a phone the road and dock may need the page to scroll. Page or shrink tiles? Decide with real songs. (UX pass)
- (3) Library rows show Duplicate and Delete all the time. Move them into a ⋯ menu if the list feels busy on a phone. (UX pass)
- (4a) The tempo sheet has −5 −1 +1 +5 and a slider; no tap tempo. Decide after using it on a phone. (UX pass)
- (4b) A section's bars-per-chord (1/2/4) has no control; the keypad sets each chord's bars and "type instead" can write `:bars`. Add it to the card's ⋯ menu if it's missed. (UX pass)
- (4b) Drag to reorder the song order on laptop (optional in the brief) isn't built. (UX pass)
- (6a) The song row's meter and swing chips have no icon ("4/4", "Straight"). Tune the words on a phone. (UX pass)
- (6b) Moving and resizing are ◀ ▶ − + by one grid step; there's no drag. Fine for small moves; long ones take many taps. (UX pass)
- (6b) A drawn chord is always the I; starting from the previous chord might be quicker. (UX pass)
- (6b) On laptop the inspector sits under the grid, not in a side panel; the grid's bar is capped at 520 px. (UX pass)
- (6b) The keypad's degree keys on a song chord work as in 4b (a degree gives its diatonic chord). Song chords never had a bars key, so length is only in the inspector. (UX pass)
- (7) The grid follows the playhead a bar (page) at a time; scrolling smoothly under it might read better on a laptop. (UX pass)
- (7) The Start over picker marks the seed's groove for a part the seed made (6b's report said no mark). Keep the mark, or drop it? (UX pass)
- (5) A take's level is a 0–100 slider (gain 0–1); there's no boost above 1 or per-take timing nudge (`nudgeMs`, deferred in `data-model.md`). Decide after real overdubs. (UX pass)
- (5) A take that finishes saving after its section was deleted is dropped (its audio waits for the startup sweep). Fine unless it shows up. (UX pass)
