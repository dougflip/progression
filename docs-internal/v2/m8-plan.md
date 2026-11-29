# Progression v2 — M8 plan (UI)

M8 is built screen by screen, as working React, one PR per chunk and one fresh session per chunk. Each screen is used on a real phone and tuned until it's about 80–90% right, then the next one starts. The UI will keep changing after M8; what has to hold from the start is the skeleton and the consistency rules below.

The user checks back with a coordinator session between chunks to keep the pieces fitting together. Rewrite this file as chunks finish; don't append history.

## References

- **Look and layout:** `explore/a-stage.html` (direction A, "Stage & Studio"), with its tokens in `explore/common.css`. Playing is a **stage**; creating is a **studio**. The other two directions (`b-chart`, `c-tracks`) are discarded; mixing an idea in from them is fine if the user asks.
- **Behaviour:** `decisions.md` and `data-model.md`. A sketch never overrides them silently.
- **`mockup.html` is frozen.** It's no longer maintained. Use it for flows and states direction A doesn't draw (library, share, confirms, composer details). The code is the spec for every screen that has been built.

### Where direction A differs from `decisions.md`

The chunk that builds each area confirms these with the user, then rewrites `decisions.md` to match:

- **"While you play" controls** live in one ⚙ drawer with tabs. Built in chunk 2 (Practice, Mix, App) and in `decisions.md`; the Loops tab replaces the Loops sheet in chunk 5.
- **No action bar on every screen.** The stage's dock is built (chunk 2); the studio's mini player (■ ▶, what's playing, Done) comes in chunk 4.
- **Song-level settings move to the studio** (the row under the title), and the stage shows only tempo and style in the title meta. This replaces "pills live only on the play view". (Chunks 2 and 4.)
- **Grooves split into a drum part and a bass part**, each picked from presets. That may be a model change for backing tracks (today one `style` drives both, plus a simple/busy variant each). (Chunk 4.)
- **Chord entry by numeral keypad**, which shows each chord's name in the current key. (Chunk 4.)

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

- One icon per concept, everywhere: ⭐ style · 🥁 drums · 🎸 bass · 🎹 chord sound · 🎵 voicing · ♩ tempo · 🔁 cycle · 🎙 loops · 🎚 Mix · ⚙ settings · ✎ create · ↗ share · 📚 library.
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

| #   | Chunk                                          | Status      |
| --- | ---------------------------------------------- | ----------- |
| 1   | Mockup sync                                    | done        |
| 2   | Skeleton + the stage                           | done        |
| 3   | Library, links, import, Share                  | done        |
| 4   | Studio: backing-track editing                  | not started |
| 5   | Loops                                          | not started |
| 6   | Composer (may split: overview, section editor) | not started |
| 7   | Polish: review, e2e gaps, `docs.html`, version | not started |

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

Brief written after chunk 3. Known scope: the studio from `a-stage.html` for backing tracks. That means the title, the song row (key, tempo, grooves, voicing, sounds: built-ins only), section cards with the numeral keypad and per-section overrides, song order, and Open in composer (with loop-audio copy). Settle the groove split (drums and bass presets) against the model first.

### 5. Loops

Brief written after chunk 4. Known scope: the Loops tab in the ⚙ drawer (`a-stage.html`: d-loops), plus how the stage shows takes and "loops are off while cycling". The bench's `app/player/Looper.tsx` has the states, errors and texts.

### 6. Composer

Brief written after chunk 5. Direction A's studio "section" view (grid, tools, inspector) is the starting point. It must cover 10 drum lanes, any meter, every bass pitch kind, Regenerate, instruments and section settings. Expect to split it into two PRs.

### 7. Polish

A whole-app pass against the checklist, the e2e flows still missing, `docs.html` and a version bump (per AGENTS.md).

## Open questions

Add questions found during a chunk here, with the chunk number.

- (1) An unreadable progression isn't saved: the mockup keeps the text as a draft, shows the parse error inline, and the section keeps playing its last good progression. Confirm this as the rule for every field whose text can be invalid. (chunk 4)
- (1) Where is a song's default meter edited? (chunk 6)
- (1) Changing a section's meter keeps its bars and cuts anything past the new end (mockup). Rescale instead, or confirm first? (chunk 6)
- (1) Swing presets (Straight / Light 0.33 / Heavy 0.66) exist only in the mockup; any other value shows as a percentage. Define them in code, or use a slider? (chunk 6)
- (1) "Swap groove" (new drums and bass, chords kept) isn't built; core only has Regenerate. Direction A's groove presets may replace it. (chunks 4 and 6)
- (1) Drum cells show triplet hits in the 16th they start in; tapping such a cell clears every hit in it. (chunk 6)
- (2) The custom-key picker offers 12 keys (C Db D Eb E F F# G Ab A Bb B) plus any other spelling already in the list; the key sheet offers all 17. Enough?
- (2) Long sections (12+ chords) make several rows of tiles; on a phone the road and dock may need the page to scroll. Page or shrink tiles? Decide in chunk 7 with real songs.
- (3) Opening another item stops playback. Keep playing into the new item from the next bar instead?
- (3) Keep resets Scratch to the first starter. Reset to the starter Scratch came from instead (needs a field)?
- (3) Opening the same link twice adds two items. Notice duplicates (same doc) later?
- (3) Replacing Scratch with a starter drops its takes (the sweep removes the audio); the confirm should name them once Scratch can record. (chunk 5)
- (3) Library rows show Duplicate and Delete all the time. Move them into a ⋯ menu if the list feels busy on a phone. (chunk 7)
- (3) A fifths cycle spells every lap key with sharps (v1), so a song in Eb shows its first lap as D#. Keep the song's own spelling for the first lap, or spell each lap from the song key's side? (`lapKeys` in `core/settings.ts`)
- (2) The app and the bench keep separate loop offsets (`AppPrefs.loopOffsetMs` vs the bench's key). Chunk 5 moves the looper to `AppPrefs` (and adds `silenceWhileRecording`).
