---
name: progression-song
description: >
  Turn a plain-English request for a chord progression, backing track or song
  into JSON for Progression v2 and a link that opens it in the app. Use when the
  user asks for something to practice or play along with in Progression ("a slow
  minor blues in A", "ii–V–I in all keys", "a song with a 3/4 bridge").
---

# Progression song

Write a Progression v2 doc as JSON, check it with the link script, read the
summary back, and give the user the link.

To write drum beats or bass lines by hand (a song), also read
[parts.md](parts.md). It has the tick counts for each beat, what each drum sounds
like, how the bass resolves its notes, tested patterns for common grooves, and
what can't be written yet.

## Workflow

1. Pick the doc kind (below) and write the JSON to a file in your scratchpad (not
   in the repo).
2. Run `npm run agent -- link <file>` from the repo root. Add `--local` if the user
   is running the dev server (`npm run dev`).
3. If it fails, the output names each problem by path (`doc.sections[0].progression: …`).
   Fix them and run it again.
4. Read the summary it prints: the sections, the chord names in the key, the
   arrangement and the length. Check that they're what the user asked for (a "ii–V–I
   in Bb" should read `Cm7 F7 Bbmaj7`).
   The `Sounds:` line lists the instrument per role.
   If you wrote drums or bass by hand, run `npm run agent -- show <file>` too. It
   prints a drum grid per section (`1e+a2e+a…`, one column per 16th) and the bass
   as note names with their counts. Check them against the request: that the kick
   lands where it was asked and the bass line moves as described, without octave
   jumps.
5. Give the user the summary and the link. Offer to adjust the tempo, style, key and
   so on.

Other commands:

- `npm run agent -- check <file>` checks without making a link.
- `npm run agent -- expand <file>` turns a backing track into the song it
  generates. Use it to start from a style and change one part.
- `npm run agent -- schema` prints the full JSON Schema; each `$defs` name matches
  a type below. The fixtures in
  `v2/fixtures/*.json` are more examples, each exercising a feature; their
  `$comment` says which.

## Pick the doc kind

- **Backing track** (`"kind": "backingTrack"`): sections are numeral strings, and
  the drums and bass come from a built-in style. Use this for most requests: a
  progression to practice over, a standard form, "in all keys". It's always 4/4,
  with no swing. It can pick the built-in sounds (see Sounds).
- **Song** (`"kind": "song"`): every chord, drum hit and bass note is placed on a
  timeline. Use it when the request needs what a backing track can't do: another
  meter (3/4, 6/8), swing, chords that change mid-bar, a written bass line or drum
  pattern, per-section meter, or a custom synth sound.

Both kinds go in an envelope: `{ "version": 2, "doc": {…}, "practice": {…} }`.
`practice` is optional. A bare doc is wrapped for you.

## Sounds

Both kinds take `instruments: { chords?, bass?, drums? }`, at the doc level and as
a per-section override. A role you leave out plays the default. Each entry is
`{ "kind": "builtin", "id": … }`, and a patch only plays its own role:

- chords: `pad-v1` (the default: a soft synth pad), `piano-v1` (a sampled acoustic
  piano), `epiano-fm-v1` (an electric piano, Rhodes-like), `crunch-v1` (a gritty,
  amp-like sawtooth stab: rock, punk, funk rhythm parts)
- bass: `bass-v1` (the default: a synth bass), `bass-electric-v1` (a sampled
  electric bass)
- drums: `kit-v1`

Pick sounds that fit the request: piano for a ballad or jazz standard, electric
piano for soul, funk or "Rhodes", electric bass for most band styles. When the user
names no sound, choosing one is fine; say which in your reply.

In a backing track, sections put their override directly on the section
(`"instruments": {…}` beside `progression`). In a song it goes in
`overrides.instruments`. Only songs can use `{ "kind": "custom", "id": "…" }` to name
a patch defined in `patches`. Look up `Patch` in the schema: a synth patch is an
oscillator, an envelope, an optional filter and effects (reverb), plus a volume in
dB. Only add one when the user describes a sound the built-ins don't cover.

## Harmony: numerals, not chord names

Docs are key-agnostic: chords are Roman numerals against `key`, so the app can
transpose them. Never write absolute chord names (C7) in a doc.

- `key`: one of `C C# Db D D# Eb E F F# Gb G G# Ab A A# Bb B`. The spelling picks
  sharps or flats for the chord names shown. For a minor tune, use the relative
  major's degrees with lower-case numerals (A minor: `key: "C"`, `vi iv v vi`), or
  the tonic as `key` with `i`, `bIII`, `bVI` and `bVII`.
- **Progression strings** (backing tracks): space-separated tokens
  `[b|#]NUMERAL[suffix][/[b|#]NUMERAL][:bars]`.
  - Upper case is major and lower case is minor: `I`, `vi`. `bVII` and `#iv` alter
    the root.
  - Suffixes: `m maj7 m7 7 dim ° aug + sus2 sus4 m7b5 ø dim7 °7 mMaj7 7sus4`. `7`
    is dom7 on upper case and m7 on lower case.
  - `/NUMERAL` gives a slash chord: `IV/I` is IV over the tonic.
  - `:bars` (1–16) sets that chord's length, overriding the section's `barsPerChord`
    (1, 2 or 4). For example: `"I7:4 IV7:2 I7:2 V7 IV7 I7 V7"` with `barsPerChord: 1`
    is a 12-bar blues.
- **Chord events** (songs): `{ "start", "duration", "root": { "degree": 1–7,
  "accidental"?: -1|0|1 }, "quality", "bass"? }`. The qualities are `major minor
  maj7 m7 dom7 dim aug sus2 sus4 m7b5 dim7 mMaj7 dom7sus4`.

## Time: ticks (songs)

- 48 ticks per quarter note (`ppq: 48`). An 8th is 24, a 16th is 12, an 8th-note
  triplet is 16.
- A bar is `beatsPerBar × 192 / beatUnit` ticks: 4/4 is 192, 3/4 and 6/8 are 144.
- `start` is relative to the section. Each section is `bars` long (1–64).
- Tempo always counts quarter notes per minute, also in 6/8.
- Swing is 0–1 and delays off-beat 8ths (1 is a full triplet feel). Write the notes
  straight.

## Songs in detail

- `defaults`: `tempo` (40–220), `meter`, `swing`, `voicing` (`root`, `voice-lead`
  or `voice-lead-loop`; use `voice-lead` unless asked).
- **Section** fields:
  - `id`: 1–40 of `A–Z a–z 0–9 _ -`, unique.
  - `name`, `bars`.
  - `overrides`: `{}`, or any of `tempo`, `meter`, `swing`, `voicing`,
    `instruments`.
  - `chords`, `drums`, `parts: { "bass": [...] }`.
  - `loops: []`.
- **Rules** (the script reports these):
  - Chords are sorted by start, don't overlap and end within the section. A gap
    means no chord sounds.
  - Drums are `{ instrument: [ticks] }`, sorted and unique, each tick `<` the section
    length. The instruments are `kick snare hat hatOpen crash ride rideBell tom tom2
    clap`.
  - The bass is monophonic: notes are sorted by start, one per start, and each
    starts within the section.
  - The arrangement lists section ids in play order. Repeats are fine.
- **Bass pitches** are relative: `chordTone` (a tone of the chord sounding at that
  moment), `scaleDegree` (a degree of the key) or `chromatic` (semitones above the
  tonic), each with an optional `octave`. [parts.md](parts.md) explains how each
  resolves and where the notes land.
- `instruments` (every role is optional) and `patches` (`{}` unless you define a
  custom one): see Sounds.

## Backing tracks in detail

- **Track** fields:
  - `title`, `key`, `tempo`.
  - `style: { "kind": "builtin", "id": … }`. The ids are `pop`, `funk`, `ballad`,
    `rock`, `shuffle`, `funk16` and `britpop`.
  - `drums` and `bass`: `simple` or `busy`.
  - Optional `drumsStyle` / `bassStyle` (same shape as `style`): a different style
    for just that part, e.g. rock drums under a funk bass line. Left out, the part
    plays `style`.
  - `voicing`: `voice-lead-loop` is v1's feel.
  - Optional `instruments` (built-ins only): see Sounds.
- **Section** fields:
  - `id`, `name`, `progression`, `barsPerChord`.
  - Optional overrides: `style`, `drums`, `bass`, `drumsStyle`, `bassStyle`,
    `tempo`, `instruments`. A part's style is the section's `drumsStyle`/`bassStyle`,
    else its `style`, else the same on the track.
  - A generated section is at most 64 bars.

## Practice (optional)

`{ "cycle", "advance", "mutes" }`:

- `cycle` runs the song through keys, one lap each:
  - `{ "kind": "none" }`
  - `{ "kind": "fourths" }` or `{ "kind": "fifths" }`: all 12 keys, starting from
    the song's key
  - `{ "kind": "custom", "keys": ["C", "Eb", "F#"] }`
- `advance`: `auto`, or `manual` (the current section repeats until the user moves
  on; with a cycle, each repeat is in the next key).
- `mutes`: `{ "chords"?, "bass"?, "drums"?, "loops"? }`. Use it for requests like
  "practice without the bass".

Use practice for "in all keys" (a cycle) and "without drums" (a mute) rather than
changing the doc.

## Never

- Never fill in `loops`. Takes are recorded in the app and their audio stays on the
  device; the script refuses them. Songs need `"loops": []` on every section.
- Never guess a field. Objects are strict, so an unknown key is an error. Check the
  schema.

## Examples

A backing track: a jazz ii–V–I in Bb on piano, through all keys by fourths.

```json
{
  "version": 2,
  "doc": {
    "version": 2,
    "kind": "backingTrack",
    "title": "ii–V–I in Bb",
    "key": "Bb",
    "tempo": 120,
    "style": { "kind": "builtin", "id": "ballad" },
    "drums": "simple",
    "bass": "simple",
    "voicing": "voice-lead",
    "instruments": { "chords": { "kind": "builtin", "id": "piano-v1" } },
    "sections": [
      { "id": "a", "name": "ii–V–I", "progression": "ii7 V7 Imaj7:2", "barsPerChord": 1 }
    ],
    "arrangement": ["a"]
  },
  "practice": { "cycle": { "kind": "fourths" }, "advance": "auto", "mutes": {} }
}
```

A song: a swung two-chord vamp with a walking bass and an electric piano. The B on
beat 4 approaches C7's root from a half step below; it needs `octave: -1` because
C7's root sits at C2 (see "Register" in parts.md).

```json
{
  "version": 2,
  "doc": {
    "version": 2,
    "kind": "song",
    "title": "Swing vamp",
    "key": "F",
    "ppq": 48,
    "defaults": {
      "tempo": 132,
      "meter": { "beatsPerBar": 4, "beatUnit": 4 },
      "swing": 0.6,
      "voicing": "voice-lead"
    },
    "instruments": { "chords": { "kind": "builtin", "id": "epiano-fm-v1" } },
    "patches": {},
    "sections": [
      {
        "id": "vamp",
        "name": "Vamp",
        "bars": 2,
        "overrides": {},
        "chords": [
          { "start": 0, "duration": 192, "root": { "degree": 2 }, "quality": "m7" },
          { "start": 192, "duration": 192, "root": { "degree": 5 }, "quality": "dom7" }
        ],
        "drums": {
          "ride": [0, 48, 72, 96, 144, 168, 192, 240, 264, 288, 336, 360],
          "hat": [48, 144, 240, 336],
          "kick": [0, 192]
        },
        "parts": {
          "bass": [
            { "start": 0, "duration": 48, "pitch": { "kind": "chordTone", "tone": 1 } },
            { "start": 48, "duration": 48, "pitch": { "kind": "chordTone", "tone": 3 } },
            { "start": 96, "duration": 48, "pitch": { "kind": "chordTone", "tone": 5 } },
            {
              "start": 144,
              "duration": 48,
              "pitch": { "kind": "chromatic", "semitones": 6, "octave": -1 }
            },
            { "start": 192, "duration": 48, "pitch": { "kind": "chordTone", "tone": 1 } },
            { "start": 240, "duration": 48, "pitch": { "kind": "chordTone", "tone": 3 } },
            { "start": 288, "duration": 48, "pitch": { "kind": "chordTone", "tone": 5 } },
            { "start": 336, "duration": 48, "pitch": { "kind": "chordTone", "tone": 7 } }
          ]
        },
        "loops": []
      }
    ],
    "arrangement": ["vamp"]
  }
}
```
