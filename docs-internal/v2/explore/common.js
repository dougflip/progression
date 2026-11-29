// Shared by the design explorations: fake song data, a silent playback clock and the
// review chrome (state tabs, phone/laptop frame). Nothing here makes sound.

// ── Demo song (the Otherside starter, in C) ───────────────────────────────
const SONG = {
  title: "Otherside",
  kind: "backing track",
  key: "C",
  tempo: 100,
  meter: "4/4",
  style: "Rock",
  drums: "Simple",
  bass: "Simple",
  voicing: "Lead/loop",
  chordSound: "Pad",
  bassSound: "Synth bass",
  sections: {
    verse: {
      name: "Verse",
      color: "var(--sec-1)",
      progression: "vi IV I V",
      chords: [
        ["vi", "Am", 1],
        ["IV", "F", 1],
        ["I", "C", 1],
        ["V", "G", 1],
      ],
    },
    chorus: {
      name: "Chorus",
      color: "var(--sec-2)",
      progression: "vi iii vi iii vi iii V vi:2",
      style: "Rock · busy drums",
      chords: [
        ["vi", "Am", 1],
        ["iii", "Em", 1],
        ["vi", "Am", 1],
        ["iii", "Em", 1],
        ["vi", "Am", 1],
        ["iii", "Em", 1],
        ["V", "G", 1],
        ["vi", "Am", 2],
      ],
    },
    bridge: {
      name: "Bridge",
      color: "var(--sec-3)",
      progression: "iii:2 I:2",
      tempo: 92,
      chords: [
        ["iii", "Em", 2],
        ["I", "C", 2],
      ],
    },
  },
  arrangement: ["verse", "verse", "chorus", "chorus", "verse", "verse", "bridge", "bridge"],
};

// Every bar of one pass through the arrangement.
const BARS = [];
SONG.arrangement.forEach((id, arrIdx) => {
  let barInSection = 0;
  SONG.sections[id].chords.forEach(([, , bars], chordIdx) => {
    for (let b = 0; b < bars; b++) {
      BARS.push({ arrIdx, id, chordIdx, barInChord: b, barInSection: barInSection++ });
    }
  });
});
const sectionBars = (id) => SONG.sections[id].chords.reduce((n, c) => n + c[2], 0);

// ── Silent clock: beats at the song tempo ─────────────────────────────────
const Clock = {
  playing: true,
  bar: 0,
  beat: 0,
  queued: null, // arrangement index a section jump will land on
  chordJump: null, // chord index (in the current section) a chord jump lands on at the next bar
  listeners: [],
  on(fn) {
    this.listeners.push(fn);
    fn(this.state());
  },
  emit() {
    const s = this.state();
    this.listeners.forEach((fn) => fn(s));
  },
  toggle() {
    this.playing = !this.playing;
    this.emit();
  },
  queue(arrIdx) {
    this.queued = this.queued === arrIdx ? null : arrIdx;
    this.emit();
  },
  // Tap a chip: jump to that chord at the next bar (tap again to cancel).
  jumpChord(chordIdx) {
    this.chordJump = this.chordJump === chordIdx ? null : chordIdx;
    this.emit();
  },
  tick() {
    if (!this.playing) return;
    this.beat++;
    if (this.beat === 4) {
      this.beat = 0;
      const cur = BARS[this.bar];
      if (this.chordJump != null) {
        this.bar = BARS.findIndex((b) => b.arrIdx === cur.arrIdx && b.chordIdx === this.chordJump);
        this.chordJump = null;
        this.emit();
        return;
      }
      const next = BARS[(this.bar + 1) % BARS.length];
      // A queued section jump lands when the current section ends.
      if (this.queued != null && next.arrIdx !== cur.arrIdx) {
        this.bar = BARS.findIndex((b) => b.arrIdx === this.queued);
        this.queued = null;
      } else this.bar = (this.bar + 1) % BARS.length;
    }
    this.emit();
  },
  // Everything a "now playing" view needs.
  state() {
    const b = BARS[this.bar];
    const sec = SONG.sections[b.id];
    const chord = sec.chords[b.chordIdx];
    let n = this.bar + 1;
    while (
      BARS[n % BARS.length].chordIdx === b.chordIdx &&
      BARS[n % BARS.length].arrIdx === b.arrIdx
    )
      n++;
    const nb = BARS[n % BARS.length];
    const nextSec = SONG.sections[nb.id];
    return {
      playing: this.playing,
      beat: this.beat,
      barIdx: this.bar,
      bar: b,
      section: sec,
      chord,
      next: nextSec.chords[nb.chordIdx],
      nextSection: nb.arrIdx !== b.arrIdx ? nextSec : null,
      barsLeftInSection: sectionBars(b.id) - b.barInSection,
      queued: this.queued,
      chordJump: this.chordJump,
    };
  },
};
setInterval(() => Clock.tick(), 60000 / SONG.tempo);

// ── Review chrome ─────────────────────────────────────────────────────────
// <body data-states="play:Playing,create:Creating"> + sections with data-view="play" …
// eslint-disable-next-line no-unused-vars -- called from each page
function initReview(title) {
  const states = document.body.dataset.states.split(",").map((s) => s.split(":"));
  const bar = document.createElement("div");
  bar.className = "review";
  bar.innerHTML = `
    <a href="index.html" class="r-back">← Directions</a>
    <b>${title}</b>
    <span class="r-tabs">${states.map(([id, l]) => `<button data-s="${id}">${l}</button>`).join("")}</span>
    <span class="r-sp"></span>
    <span class="r-tabs r-frame"><button data-f="phone">Phone</button><button data-f="laptop">Laptop</button></span>`;
  document.body.prepend(bar);
  const set = (key, v) => {
    document.body.dataset[key] = v;
    localStorage.setItem("explore-" + key + "-" + title, v);
    bar
      .querySelectorAll(`[data-${key[0]}]`)
      .forEach((b) => b.classList.toggle("on", b.dataset[key[0]] === v));
    if (key === "state") {
      document
        .querySelectorAll(".screen")
        .forEach((s) => s.classList.toggle("on", s.dataset.view === v));
    }
  };
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b && b.dataset.s) set("state", b.dataset.s);
    if (b && b.dataset.f) set("frame", b.dataset.f);
  });
  // ?state=…&frame=… link straight to a view.
  const q = new URLSearchParams(location.search);
  set("state", q.get("state") || localStorage.getItem("explore-state-" + title) || states[0][0]);
  set("frame", q.get("frame") || localStorage.getItem("explore-frame-" + title) || "phone");
}
