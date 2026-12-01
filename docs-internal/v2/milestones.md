# Progression v2 — Milestones

Engine first. Build only the UI needed to **see and hear** the engine; songs come from hand-written fixtures (written by agents or by hand), not editing screens. Editing UI comes last, once the engine is full-featured. The UI is built screen by screen as working React (`m8-plan.md`); `mockup.html` is frozen as a reference.

Related: `decisions.md`, `data-model.md`, `v2/src/model/schema.ts`.

## Status

- **Done (merged):** 1 Foundation (#55), 2 Pure core (#56), 3 Engine + bench (#57), 4 Engine complete (#59), 5 Sound (#60), 6 Looper (#61), 7 Agent skill (#62; plus the `crunch-v1` patch, #63), 8 UI (#64–#75, seven chunks: `m8-plan.md`).
- **Now:** using v2 at `/progression/v2/`. Note what feels off in `m8-plan.md` → UX notes; UX passes rework one area at a time.
- **Next:** 9 Cutover, after using v2 for a while.
- Update this section when a milestone merges.

## Ground rules (every milestone)

- **Fixtures are the input.** `v2/fixtures/*.json` are `ShareEnvelope`s. Every fixture is validated by the Zod schema in tests, and each one says what it exercises (a top-level `"$comment"` the schema ignores). Fixtures are frozen once committed (hash in `v2/fixtures/frozen.json`): add a new one rather than editing an old one.
  - Adding one: write the JSON (check it with `validateEnvelope`), add its hash to `frozen.json` (the failing test prints the line to add), then write its goldens with `npx vitest run -u`, read them, and commit them. Tests that loop over fixtures (validation, goldens, engine timing, player rendering) pick it up automatically.
- **Pure first.** Anything that turns data into data (generator, `scheduleBar`, transport rules) is a pure function with unit tests, before it is wired to Tone.
- **Golden tests.** Each fixture has stored expected output (e.g. the `ScheduledBar`s for its first N bars). A change that alters them must be deliberate.
- **Timing tests.** Engine timing is verified by rendering offline (faster than real time) on `node-web-audio-api` (`v2/src/engine/offline.ts`; `Tone.Offline` itself fails on Node) and measuring when notes actually start: no drift over long runs, edits land on the next bar.
- **Listen checks.** Tests can't judge sound. Each milestone ends with a short numbered list for you to listen to (per AGENTS.md: you do manual testing).
- **Performance budget.** The engine bench shows how much is scheduled ahead and how long each bar takes to schedule. Target: each bar scheduled 0.2 s ahead with no late bars, and scheduling a bar costs a few ms on a phone (measured: well under 1 ms).
- **Player UI is real.** The chips, scrubbers and transport built for the bench are the play view's components, not throwaway.
- **Shipping.** Each milestone is a PR into `main`. v2 lives in `v2/` and is served at `/progression/v2/`, so v1 is unaffected. `npm run check` and `npm run test:quiet` pass before every commit.

## 1. Foundation

**Goal:** v2 exists, deploys next to v1, and has a validated data format.

- `v2/index.html` as a second Vite entry → `/progression/v2/`. v1's service worker excludes `/v2/` (`navigateFallbackDenylist`).
- React + TypeScript (strict, same settings as v1), sharing v1's tooling (Vite, Vitest, oxlint, oxfmt).
- Zod 4 schema (`v2/src/model/schema.ts`); types inferred from it. Runtime-only types in `runtime.ts`. `model.ts` is retired.
- `encodeEnvelope` / `decodeEnvelope` / `validateEnvelope`.
- First fixtures: v1's five starters, plus a song with overrides, slash chords and every pitch kind.

**Tests:** every fixture validates; invalid docs are rejected with readable errors; encode → decode round-trips; additive-evolution guard (old fixtures must keep validating).
**You'll check:** `/progression/v2/` loads on GitHub Pages while v1 still works and still installs as an app.

## 2. Pure core

**Goal:** everything between "a doc" and "a bar of notes" works, with no audio.

- Numeral parsing (v1 syntax, all 13 qualities, slash chords), chord naming per key spelling.
- `generateSong` / `regenerateSection` (styles, simple/busy variants).
- `effectiveSettings`, `lapKeys`, voicings (root, voice-lead, voice-lead-loop).
- `scheduleBar`: chords, chord-tone / scale-degree / chromatic notes, drums, loops → `ScheduledBar` (mutes stay out: they're channel gains).
- Transport rules: `nextPosition`, `clampPosition`, `changeScope`, queued jumps (next bar), key jumps (end of lap), manual advance.
- View data for the UI (`playerView`, `sectionSettings`): everything the player shows, with override sources.

**Tests:** golden `ScheduledBar`s and player views for every fixture (`v2/fixtures/golden/`); parity checks against v1 where behaviour should match (chord names, voicings, bass patterns); transport rules as small, table-driven tests.
**You'll check:** nothing to hear yet. A short review of the golden output for one fixture.

## 3. Engine + bench

**Goal:** hear a fixture play, bar by bar, rock solid.

- Tone engine: schedules one bar at a time from current data; long-lived synths and channels; the data snapshot refreshes only at bar boundaries.
- Transport: play, pause (keeps the bar), stop, chord and section jumps, key jumps.
- **Engine bench** page: fixture picker, player header (key, chips, beat dots), SONG/KEY scrubbers, transport, a JSON panel, **"swap to fixture B at the next bar"** (stands in for a live edit), performance readout.
- v1's current synth sounds as defaults.

**Tests:** offline-render timing (onsets on the grid, no drift over 100+ bars, a swap lands exactly at the next bar, pause/resume lands on the bar start); scheduled-ahead stays about one bar.
**You'll check:** each starter plays and sounds like v1; swap mid-song; pause/resume; jumps; a long run on your phone with the screen on.

## 4. Engine complete

**Goal:** every engine feature from the decisions, driven by fixtures.

- Practice: cycle (4ths, 5ths, custom), advance auto/manual, mutes.
- Mixer: levels and mutes apply instantly.
- Per-section overrides: tempo changes, voicing, instruments.
- Swing; 8th-note and sub-bar chord changes; triplets; meters other than 4/4.

**Tests:** fixtures for each feature with golden output; timing tests for tempo changes, swing and odd meters.
**You'll check:** the one-chord drill in 4ths with repeat/skip; a song with a tempo change; swing; a 3/4 and a 6/8 fixture.

## 5. Sound

**Goal:** instruments are data, and the engine can play sampled instruments.

- `Patch` (synth, sampler) in the schema; v1's pad and bass rewritten as built-in patch data.
- One builder for built-in and custom patches. Instruments for patches no longer in the song are disposed once their sound has finished.
- Sampler support: sample-set registry (files, sampled notes, licence, credit), fetched on first use and cached (Cache API), fallback synth while loading. ▶ waits briefly for the current song's sets.
- Three sampled built-ins from FreePats: `piano-v1` (Salamander Grand, CC BY 3.0), `epiano-fm-v1` (DX7-style FM piano, CC0), `bass-electric-v1` (Finger Bass YR, CC0). Built by `scripts/build-sample-sets.mjs` into `public/v2/samples/` (1.6 MB, Ogg Vorbis); credits shown in the app.

**Tests:** every built-in patch validates and builds; the data-built pad and bass render the same as v1's code; sampler loading and fallback (with a test set); a patch change takes effect at the next bar; replaced instruments are disposed.
**You'll check:** the starters still sound like v1; a fixture with custom patches.

## 6. Looper

**Goal:** first-class looper on the v2 engine.

- No spike: v1's looper (record a pass from the section's bar 1, adjustable offset) already works; the focus is the model, storage and error handling.
- Takes per section in songs and backing tracks, stacked (overdub), with recording facts for warnings. Off while a cycle is on.
- Loop store (IndexedDB, versioned, sweep), take library (decode once, offset re-trims), engine playback on the loops channel, looper state machine with typed errors.
- Bench: looper panel (record, takes with gain/mute/delete, warnings and problems, offset, silence while recording); bench entries saved locally so takes survive reloads.

**Tests:** pure take edits, alignment, warnings; loop store on `fake-indexeddb` (round trip, missing, sweep, item delete, unavailable, full disk); take library states; engine passes rendered offline (bar 1, mid-take resume, mute at next bar, missing reported once, off while cycling, ▶ waits); looper flow and every error.
**You'll check:** record, overdub and play back on phone and laptop; offset by ear; reload keeps takes; delete; mic denied.

## 7. Agent skill

**Goal:** natural language → a song that opens in the app.

- `npm run agent -- schema`: the JSON Schema, generated from Zod (`z.toJSONSchema()`), one `$defs` entry per named type.
- `npm run agent -- link <file>`: validate (schema, cross-field rules, no takes, one pass through the core) → summary (sections, chord names, length) → the `/progression/v2/?s=…` link. Runs the TS source via Vite; nothing generated.
- `npm run agent -- show <file>` (drum grid + bass note names, for checking parts) and `expand <file>` (a backing track as editable song JSON).
- The `progression-song` skill (`.claude/skills/`), plus `parts.md` for writing drums and bass by hand (tick counts, the kit, bass registers, tested patterns, limits): when to use a backing track vs a song, numerals, ticks, instruments, practice, two examples; the fixtures as further examples.

**Tests:** every fixture round-trips through the script; the skill's examples and every pattern in `parts.md` validate; every backing fixture expands to a valid song.
**You'll check:** ask for a few songs in plain English and open the links.

## 8. UI

**Goal:** the app, built screen by screen on the finished engine, in direction A ("Stage & Studio", `explore/a-stage.html`). One chunk per PR, each tuned on a phone before the next: `m8-plan.md` has the chunks, briefs and consistency checklist.

- Skeleton + the stage (play view, ⚙ drawer: practice, mix, app).
- Library, links, import, Share.
- Studio: backing-track editing (sounds, grooves, numeral keypad).
- Loops.
- Composer.

**Tests:** component tests per screen; e2e tests for each chunk's flows (v1's Playwright setup).
**You'll check:** each chunk on phone and laptop before the next starts.

## 9. Cutover

**Goal:** v2 becomes the app. Starts after M8, once you've used v2 for a while.

- v2 is served at `/progression/`. Decide v1's fate: retire it, or keep it at a fixed path for a while. Decide whether v1's saved data is imported or simply left behind.
- Service worker and installed-app behaviour move to v2.
- `docs.html` is rewritten for v2 (the `docs-authoring` skill).
- Version 2.0.0 (`npm version major`).

**You'll check:** an installed v1 updates cleanly; v2 installs as an app; old links still go somewhere sensible.
