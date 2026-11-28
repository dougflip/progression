# Writing parts: drums and bass

How to turn a described beat or bass line ("four on the floor with open hats on
the off-beats", "a walking bass", "root–fifth in a two-feel") into a song section's
`drums` and `parts.bass`. Everything here is for songs; backing tracks get their
parts from a style.

Check every part you write with `npm run agent -- show <file>`. It prints a drum
grid per section and the bass as note names with their counts. Compare it with
what was asked before you send the link.

## Counting in ticks

48 ticks per quarter note. In 4/4 (a bar is 192 ticks):

| count | 1   | e   | +   | a   | 2   | e   | +   | a   | 3   | e   | +   | a   | 4   | e   | +   | a   |
| ----- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| tick  | 0   | 12  | 24  | 36  | 48  | 60  | 72  | 84  | 96  | 108 | 120 | 132 | 144 | 156 | 168 | 180 |

- **Triplets:** 8th-note triplets in a beat are beat + 0, 16 and 32 (beat 2:
  48, 64, 80). Quarter-note triplets are 32 apart.
- **Later bars:** add `(bar − 1) × bar length` (4/4: bar 2 starts at 192, bar 3 at
  384). Ticks are counted from the start of the section, and a section's `drums`
  list every hit of every bar, so an 8-bar groove repeats its one-bar pattern 8
  times.
- **Other meters:** 3/4 is 144 ticks (beats at 0, 48, 96). 6/8 is 144 ticks: six
  8ths at 0, 24, 48, 72, 96 and 120, felt as two beats at 0 and 72. 12/8 is
  `{ "beatsPerBar": 12, "beatUnit": 8 }`, 288 ticks. 5/4 is 240 and 7/8 is 168.
- **Lengths:** a whole note is 192, half 96, dotted quarter 72, quarter 48, 8th
  24, 16th 12, 8th triplet 16.

## Drums

`"drums": { "<drum>": [ticks…] }`. Each list is sorted and unique, and every tick
is inside the section. Leave out drums that don't play.

| drum          | sound                                                          |
| ------------- | -------------------------------------------------------------- |
| `kick`        | bass drum                                                      |
| `snare`       | snare (the only snare sound: no rimshot or cross-stick)        |
| `hat`         | closed hi-hat                                                  |
| `hatOpen`     | open hi-hat; it rings and isn't cut off by the next closed hat |
| `crash`       | crash cymbal, for downbeats and section starts                 |
| `ride`        | ride cymbal                                                    |
| `rideBell`    | the ride's bell                                                |
| `tom`, `tom2` | two toms, for fills                                            |
| `clap`        | a synth hand clap, also usable as a rim or side-stick stand-in |

There's no velocity yet: every hit has the same loudness, so ghost notes, accents
and crescendos can't be written. If the request depends on them, say so and write
the closest pattern without them.

Patterns are one bar of 4/4 unless they say otherwise.

**Rock backbeat** (8th hats, kick on 1 and 3, snare on 2 and 4):

```json
{
  "drums": {
    "kick": [0, 96],
    "snare": [48, 144],
    "hat": [0, 24, 48, 72, 96, 120, 144, 168]
  }
}
```

**Four on the floor** (dance, disco: a kick every beat, clap on 2 and 4, open hats
on the off-beats):

```json
{
  "drums": {
    "kick": [0, 48, 96, 144],
    "clap": [48, 144],
    "hatOpen": [24, 72, 120, 168]
  }
}
```

**Half-time** (the snare only on 3, so it feels half as fast):

```json
{
  "drums": {
    "kick": [0, 72],
    "snare": [96],
    "hat": [0, 24, 48, 72, 96, 120, 144, 168]
  }
}
```

**Funk, 16th hats** (a syncopated kick on 1, the "a" of 1 and the "+" of 3):

```json
{
  "drums": {
    "kick": [0, 36, 120],
    "snare": [48, 144],
    "hat": [0, 12, 24, 36, 48, 60, 72, 84, 96, 108, 120, 132, 144, 156, 168, 180]
  }
}
```

**Shuffle** (triplet feel written as ticks: the 1st and 3rd of each triplet). An
alternative is straight 8ths with the section's `swing` at 1, since swing moves
off-beat 8ths to the third triplet.

```json
{
  "drums": {
    "kick": [0, 96],
    "snare": [48, 144],
    "hat": [0, 32, 48, 80, 96, 128, 144, 176]
  }
}
```

**Jazz ride** (the "ding, ding-da" pattern, with the hat foot on 2 and 4). It
pairs with a walking bass.

```json
{
  "drums": {
    "ride": [0, 48, 80, 96, 144, 176],
    "hat": [48, 144]
  }
}
```

**Bossa nova** (two bars, 384 ticks). The kick is on 1 and 3 with pickups on "2+"
and "4+", and the clap plays a rim-style clave: 1, 2+ and 4, then 2 and 3+.

```json
{
  "bars": 2,
  "drums": {
    "kick": [0, 72, 96, 168, 192, 264, 288, 360],
    "clap": [0, 72, 144, 240, 312],
    "hat": [0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336, 360]
  }
}
```

**Reggae one-drop** (nothing on 1; kick and snare together on 3; hats on the
off-beats):

```json
{
  "drums": {
    "kick": [96],
    "snare": [96],
    "hat": [24, 72, 120, 168]
  }
}
```

**6/8** (two felt beats: kick on 1, snare on 4):

```json
{
  "meter": { "beatsPerBar": 6, "beatUnit": 8 },
  "drums": {
    "kick": [0],
    "snare": [72],
    "hat": [0, 24, 48, 72, 96, 120]
  }
}
```

**3/4 waltz** (kick on 1, snare on 2 and 3):

```json
{
  "meter": { "beatsPerBar": 3, "beatUnit": 4 },
  "drums": {
    "kick": [0],
    "snare": [48, 96],
    "hat": [0, 48, 96]
  }
}
```

**Crash in and a fill out** (two bars: crash on the downbeat; the hats stop for a
snare and tom fill on beat 4 of the last bar):

```json
{
  "bars": 2,
  "drums": {
    "kick": [0, 96, 192, 288],
    "snare": [48, 144, 240, 336, 348],
    "hat": [24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312],
    "crash": [0],
    "tom": [360],
    "tom2": [372]
  }
}
```

**Variation across bars.** Write the pattern bar by bar: a fill in the last bar of
a section and a crash on bar 1 of the next section. A one-bar section holding only
a fill can also go in the arrangement.

## Bass

`"parts": { "bass": [notes…] }`. A note is `{ "start", "duration", "pitch" }`.

**How it plays:**

- **One note at a time:** notes are sorted by `start`, one per start. A new note
  cuts off the previous one.
- **Length:** `duration` is how long the note sounds. A gap before the next note is
  a rest, so short durations give a staccato, funky line and full ones give a
  legato line.
- **Ending:** a note must start inside the section, but it may ring past the end.

**Pitches** are relative, so the line follows the chords and transposes with the
key:

| pitch                                                | means                                                                                                                 | use it for                                             |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `{ "kind": "chordTone", "tone": 1 }`                 | the root of the chord sounding at that moment; `3`, `5`, `7` are its 3rd, 5th and 7th; `9`, `11`, `13` its extensions | almost everything: root, fifth, arpeggios              |
| `{ "kind": "scaleDegree", "step": { "degree": 5 } }` | a degree of the key (`accidental: -1` flattens it)                                                                    | pedal tones, lines that stay put while the chords move |
| `{ "kind": "chromatic", "semitones": 6 }`            | that many semitones above the key's tonic (0–11)                                                                      | chromatic approach notes, blue notes                   |

- **Octaves:** add `"octave": -1` (or −2…2) to any pitch. `+1` gives octave pops,
  and `-1` reaches the low register.
- **Register:**
  - A chord's root (`chordTone` 1) lands in a fixed range whatever the key:
    A#1–A2 for triads and G1–F#2 for 7th chords. So G is G2 under a G triad but
    G1 under G7.
  - `scaleDegree` and `chromatic` notes sit near the tonic's root instead.
  - So an approach or pedal note can land an octave away from the chord tone
    beside it. Check the note names in `show`, and fix any jump with `octave`.
- **Chord-tone details:**
  - `chordTone` follows slash chords: tone 1 of `IV/I` is the tonic.
  - On a plain triad, tone 7 is the major 7th of a major chord and the ♭7 of the
    others.
  - With no chord sounding (a gap in `chords`), a `chordTone` note is skipped.
  - `show` prints "no chord sounding" for those notes.
- **Approach notes:**
  - `chromatic` counts from the key's tonic, not the chord, so to approach a chord
    a half step below, work out its root in semitones above the tonic.
  - In C, the V root (G) is 7, so its approach is `semitones: 6` (F#) from below,
    or 8 (Ab) from above.
  - Then check the octave in `show`: the approach should sit a half step from the
    target note, not a major 7th away.

Patterns are one bar of 4/4 over one chord unless they say otherwise.

**Roots, whole notes:**

```json
{ "bass": [{ "start": 0, "duration": 192, "pitch": { "kind": "chordTone", "tone": 1 } }] }
```

**Root–fifth two-feel** (country, folk, a ballad in 2: the root on 1 and the fifth
below on 3):

```json
{
  "bass": [
    { "start": 0, "duration": 96, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 96, "duration": 96, "pitch": { "kind": "chordTone", "tone": 5, "octave": -1 } }
  ]
}
```

**Driving 8ths** (rock, punk: the root on every 8th, slightly short so the notes
pulse):

```json
{
  "bass": [
    { "start": 0, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 24, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 48, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 72, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 96, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 120, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 144, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 168, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } }
  ]
}
```

**Octave disco** (root and octave alternating in 8ths):

```json
{
  "bass": [
    { "start": 0, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 24, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1, "octave": 1 } },
    { "start": 48, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 72, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1, "octave": 1 } },
    { "start": 96, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 120, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1, "octave": 1 } },
    { "start": 144, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 168, "duration": 20, "pitch": { "kind": "chordTone", "tone": 1, "octave": 1 } }
  ]
}
```

**Walking bass** (quarter notes stepping through chord tones, then a chromatic
approach into the next chord's root). The two bars here are ii7 to V7 in C (Dm7 to
G7). Bar 1 walks down through D, C and A, and Ab approaches G from a half step
above (`semitones: 8`, `octave: -1`, since G7's root is G1). Bar 2 walks up G B D F.
`show` prints D2 C2 A1 G#1 | G1 B1 D2 F2 (sharps, because C is spelled with sharps). Swing the section, or pair it with the jazz ride.

```json
{
  "bars": 2,
  "chords": [
    { "start": 0, "duration": 192, "root": { "degree": 2 }, "quality": "m7" },
    { "start": 192, "duration": 192, "root": { "degree": 5 }, "quality": "dom7" }
  ],
  "bass": [
    { "start": 0, "duration": 48, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 48, "duration": 48, "pitch": { "kind": "chordTone", "tone": 7, "octave": -1 } },
    { "start": 96, "duration": 48, "pitch": { "kind": "chordTone", "tone": 5, "octave": -1 } },
    {
      "start": 144,
      "duration": 48,
      "pitch": { "kind": "chromatic", "semitones": 8, "octave": -1 }
    },
    { "start": 192, "duration": 48, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 240, "duration": 48, "pitch": { "kind": "chordTone", "tone": 3 } },
    { "start": 288, "duration": 48, "pitch": { "kind": "chordTone", "tone": 5 } },
    { "start": 336, "duration": 48, "pitch": { "kind": "chordTone", "tone": 7 } }
  ]
}
```

**Syncopated funk 16ths** (short notes, an octave pop and the 7th). Write the chord
as `dom7` or `m7` so tone 7 is the ♭7 (on a plain major triad it's the major 7th).
Pair it with the 16th-hat funk beat.

```json
{
  "chords": [{ "start": 0, "duration": 192, "root": { "degree": 1 }, "quality": "dom7" }],
  "bass": [
    { "start": 0, "duration": 10, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 36, "duration": 10, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 60, "duration": 10, "pitch": { "kind": "chordTone", "tone": 1, "octave": 1 } },
    { "start": 72, "duration": 10, "pitch": { "kind": "chordTone", "tone": 7 } },
    { "start": 96, "duration": 10, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 120, "duration": 10, "pitch": { "kind": "chordTone", "tone": 5 } },
    { "start": 156, "duration": 10, "pitch": { "kind": "chordTone", "tone": 1, "octave": 1 } },
    { "start": 168, "duration": 10, "pitch": { "kind": "chordTone", "tone": 7 } }
  ]
}
```

**Reggae** (a rest on 1, then a melodic figure that lands on 3):

```json
{
  "bass": [
    { "start": 24, "duration": 24, "pitch": { "kind": "chordTone", "tone": 1 } },
    { "start": 48, "duration": 24, "pitch": { "kind": "chordTone", "tone": 3 } },
    { "start": 96, "duration": 72, "pitch": { "kind": "chordTone", "tone": 5 } }
  ]
}
```

**Pedal tone** (the tonic held under changing chords, using `scaleDegree` so it
stays put):

```json
{
  "bars": 2,
  "chords": [
    { "start": 0, "duration": 192, "root": { "degree": 1 }, "quality": "major" },
    {
      "start": 192,
      "duration": 192,
      "root": { "degree": 4 },
      "quality": "major",
      "bass": { "degree": 1 }
    }
  ],
  "bass": [
    { "start": 0, "duration": 192, "pitch": { "kind": "scaleDegree", "step": { "degree": 1 } } },
    { "start": 192, "duration": 192, "pitch": { "kind": "scaleDegree", "step": { "degree": 1 } } }
  ]
}
```

## Starting from a style

To get "the funk groove, but with this bass line in the chorus", write a backing
track with that style, then run `npm run agent -- expand <file>`. It prints the
song the style generates, with every drum hit and bass note written out. Save it,
change only the part that was described, and check it with `show` and `link`.
Expanded sections keep a `seed` (what the app's Regenerate rebuilds from), so leave
it in.

## What can't be written yet

| request                                                  | instead                                                                |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| accents, ghost notes, dynamics (no velocity)             | an even pattern; say that accents aren't supported yet                 |
| a melody or a second line (only `bass` exists)           | not possible yet; say so                                               |
| rimshot, cowbell, shaker, other percussion               | `clap` for a rim or side-stick; otherwise leave it out                 |
| a different drum kit (only `kit-v1`)                     | not possible yet                                                       |
| 16th-note swing (swing moves 8ths)                       | write the 16ths with triplet ticks                                     |
| per-part swing (swing applies to all parts in a section) | write the swung part with triplet ticks and leave the section straight |

Say plainly when a request hits one of these, and describe what you wrote instead.
