# Progression v2 — M8 plan (UI)

M8 is built in chunks, one session per chunk. This file holds them together: the order, a brief for each, and the checklist that keeps them consistent. Rewrite it as chunks finish; don't append history.

## How a chunk session works

1. Read `decisions.md`, `data-model.md`, `milestones.md` (as AGENTS.md says), then this file, then `mockup.html` for the screens your chunk touches.
2. Work only on your chunk's scope. If you find something outside it (a gap, a contradiction, a better idea), note it under **Open questions** below instead of fixing it.
3. Design chunks change `mockup.html`. The user reviews it in a browser; iterate with them until they're happy.
4. Before finishing:
   - Record new decisions in `decisions.md` / `data-model.md` (rewrite in place).
   - Update your chunk's **Status** line here, and the next chunk's brief if your work changed it.
   - Give the user a short report for the coordinator session: what changed, decisions made, deviations from the brief, open questions.

## Consistency checklist

Every chunk, design or build, keeps to these. A review checkpoint checks them across the whole app.

**Structure**

- The play view is home. ✎ Edit → edit screens → **Done** returns to it. No automatic view switching; playback continues across navigation.
- Screens are for editing a doc. Everything else is a **sheet** (bottom sheet, Close at top right): Library, Mix, Share, Loops, Settings, Instruments, Section settings.
- The action bar (scrubbers, Mix, ■ ▶, position, Share) is on every screen.
- A control lives in one place. Song-level pills are only on the play view.

**Settings and overrides**

- Song-level controls are labelled **Song**. A section override is visibly marked wherever its value shows (player header, section cards).
- Override pickers offer "Song default (_value_)" first; choosing it removes the override (an override is a present field).
- What a section plays comes from the core's view functions (`core/view.ts`), never worked out in components. If the UI needs new derived data, add a pure, tested view function.

**Words and icons**

- One icon per concept, everywhere: ⭐ style · 🥁 drums · 🎸 bass · 🎹 chord sound · 🎵 voicing · ♩ tempo · 🔁 cycle · ⏭️ advance · 🎙 loops · 🎚 Mix · 📚 Library · ⚙ Settings.
- Sound names come from one label map (chunk 2 defines it), never from patch ids.
- Short, plain sentences. Say where data lives when it matters: "saved with practice (shared)" vs "this device only".

**Actions and errors**

- Destructive actions use an inline confirm that names what's lost ("Delete “Blues” and its 3 recordings?"). No browser `confirm()`/`alert()`.
- Errors are typed unions turned into text by one exhaustive switch per type (as `Looper.tsx` does). Errors never stop playback unless the engine says so; banners use `role="alert"`.
- Empty states say what to do next.

**Platform**

- Phone first: works at 360 px wide, touch targets ≥ 40 px, no hover-only controls. Then laptop.
- The mockup is the spec: a build chunk matches it, or updates it in the same PR when reality differs.

## Chunks

| #   | Chunk                                                           | Kind   | Status      |
| --- | --------------------------------------------------------------- | ------ | ----------- |
| 1   | Mockup sync                                                     | design | done        |
| 2   | Sound pickers, runtime states, Settings                         | design | not started |
| 3   | Loops sheet                                                     | design | not started |
| 4   | Links, import, library                                          | design | not started |
| 5   | Review: design                                                  | review | not started |
| 6   | Build A: shell, play view, library, Mix, Share, Settings, links | build  | not started |
| 7   | Build B: backing editing, sound pickers, Loops sheet            | build  | not started |
| 8   | Design: composer                                                | design | not started |
| 9   | Build C: composer                                               | build  | not started |
| 10  | Review: final + e2e                                             | review | not started |

### 1. Mockup sync

Make the mockup match what's built, without designing anything new. Replace the mockup's stand-in data with the real values:

- Built-in sounds: chords `pad-v1`, `piano-v1`, `epiano-fm-v1`, `crunch-v1`; bass `bass-v1`, `bass-electric-v1`; drums `kit-v1` only. Refs are `{ kind, id }` (`PatchRef`).
- Styles: all 7 (`core/styles.ts`). Keys: all 17 `KEY_NAMES`. Tempo 40–220.
- Practice: `Cycle` union (custom carries its keys); mutes include `loops`; the loops channel shows in Mix in both modes and can be muted.
- Library items: `kind` scratch/saved, `state` pristine/edited, `origin` created/shared/imported.
- Swing: show an agent-written value that isn't a preset (e.g. "Swing 50%").
- Remove "major" from the key row (there's no mode; minor tunes use `i`).
- Instruments sheet: drop "Simulate agent"; custom patches are ones the song already has (from agent JSON).
- Section settings: chord and bass sound overrides; meter options as built (songs: any meter; backing: 4/4).
- Section editor: only make it not wrong (show the lanes a song uses; don't lose non-chord-tone bass notes). Its redesign is chunk 8.

Done when: the Data sheet's JSON for every mode would validate against `schema.ts`.

Result: the mockup's data layer is ported from the real code (numerals, spelling, styles, generator, `lapKeys`, patches) and its starters and "shared link" song are the fixtures. Checked by running the mockup headlessly through backing, composer, shared-link and library flows and validating every Data-sheet object with the Zod schema (132 checks, all valid). The "shared link" song is `song-overrides-slash-pitches` plus two custom patches and swing 50%.

### 2. Sound pickers, runtime states, Settings

- **Sound label map**: a display name (and short description) for every built-in patch, in one place the app will import. The mockup's `BUILTIN_PATCHES` labels (Pad, Piano, …) are stand-ins to replace.
- **Backing-track sounds**: a 🎹 chord-sound pill on the play view (and 🎸 bass sound: decide pill vs combined "Sounds" pill); per-section overrides on backing Edit section cards. Built-ins only. The player header shows the section's sound, marked when overridden.
- **Runtime states**: "Loading sounds…" after ▶ (and cancel), the playback-error banner (paused on a bar; ▶ resumes), a sampler that failed to load (falls back to the synth: say so or not?).
- **⚙ Settings sheet**: theme, keep-awake, loop offset, silence while recording, sound credits (`SOUND_CREDITS`). Replaces the ◐ button.

### 3. Loops sheet

One sheet, both modes, for the section shown in the player (see `decisions.md` → Looper). Start from the bench's `app/player/Looper.tsx`, which has the states, errors and texts already.

- Opened by 🎙 on the play view and from the section editor. How does the play view show a section has takes, and that loops are off while cycling?
- Record: idle → waiting for bar 1 → recording → saving; cancel; every `RecordError`. Arming loops the section: how is that shown, and what happens to the scope when the sheet closes?
- Take rows: on/off, level, delete (inline confirm), warnings (`TakeWarning`), problems (`LoopProblem`), names.
- Loop offset and silence-while-recording (also in Settings).
- Where else takes show: song overview cards, Mix (loops channel), Share ("recordings stay on this device"), delete confirms.

### 4. Links, import, library

- Opening a `?s=` link: added as a new item (`origin: "shared"`) and opened on its play view; what the user sees; the param is removed from the address bar so a refresh doesn't add it again. Invalid or unreadable link: readable errors, nothing lost, app still opens.
- Import (pasted JSON, doc or envelope): validation errors shown readably; `origin: "imported"`.
- Library: Scratch, Keep, starters (confirm if Scratch is edited), Yours (badges, Duplicate, Delete with recordings named), + New song. First run.
- Share sheet: link, practice toggle with summary, length warning, copy / Web Share.

### 5. Review: design

A fresh session reads the whole mockup against this checklist and the decisions. Lists inconsistencies; the user decides fixes. No new features.

### 6–7. Build A and B

Briefs are written after chunk 5, from the finished mockup. Known scope:

- **A**: app shell replacing the bench as `/progression/v2/` (keep the bench reachable for engine work), `LibraryStore` and `AppPrefs` persistence (add `silenceWhileRecording`), autosave, play view, Mix, Share, Settings, library, links and import, loop-audio copy for Duplicate.
- **B**: backing Edit (sections, overrides, sound pickers, arrangement, Open in composer with audio copy), Loops sheet.
- Tests: component tests for the screens; e2e flows (v1's Playwright setup) listed in each brief.

### 8–9. Composer

Design pass first (section editor with 10 drum lanes, any meter, every bass pitch kind, Regenerate, Instruments, Section settings), then build.

### 10. Review: final + e2e

Whole-app review against this checklist; e2e coverage of the main flows; docs (`docs.html`) and version bump per AGENTS.md.

## Open questions

Add questions found during a chunk here, with the chunk number.

- (1) An unreadable progression isn't saved: the mockup keeps the text as a draft, shows the parse error inline, and the section keeps playing its last good progression. Confirm this as the rule for every field whose text can be invalid.
- (1) Where is a song's default meter edited? The play view shows it read-only; decisions list only tempo, swing and voicing as composer pills.
- (1) Changing a section's meter keeps its bars and cuts anything past the new end (mockup). Rescale instead, or confirm first? (chunk 8)
- (1) Swing presets (Straight / Light 0.33 / Heavy 0.66) exist only in the mockup; any other value shows as a percentage. Define them in code, or use a slider? (chunk 2 or 8)
- (1) The section editor's "Swap groove" (new drums and bass, chords kept) isn't built; core only has Regenerate. Keep it? (chunk 8)
- (1) Drum cells show triplet hits in the 16th they start in; tapping such a cell clears every hit in it. (chunk 8)
- (1) Backing section-card override pickers still read "Song default" without the value; the composer's Section settings now use "Song default (_value_)". (chunk 2)
- (1) 🎛 Instruments isn't in the checklist's icon list. (chunk 5)
