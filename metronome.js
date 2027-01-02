'use strict';
// The metronome. In a song it follows the song's own beats (beats.js), also through tempo changes; in free play it keeps its own tempo.
// Clicks are handed to the sound card a little ahead of time, so they stay even when the picture is busy.
const metro = {
  beats: [], ticks: [], next: 0, planned: [], ctx: null, freeAt: 0, freeCount: 0, done: -Infinity,
  get on() { return $('metro').checked; },
  get known() { return this.beats.length > 1; },

  // ---- the beats of a song
  load(notes, title) {
    this.title = title; this.beats = notes.beats ?? (typeof BEATS === 'object' && BEATS[title] ? beatsOf(BEATS[title]) : []);
    this.moved = this.moves()[title] ?? 0; this.setup();
  },
  moves() { try { return JSON.parse(localStorage.getItem('keyrain.accents')) || {}; } catch { return {}; } },
  move() { // the accent sits on the wrong beat: one further
    const all = this.moves(), of = this.beats[0]?.of ?? 4; this.moved = (this.moved + 1) % of;
    if (this.moved) all[this.title] = this.moved; else delete all[this.title];
    localStorage.setItem('keyrain.accents', JSON.stringify(all)); this.setup();
  },
  place(b) { return (b.i - this.moved + b.of) % b.of; },
  // every click: the count-in, the beats and what lies between them
  setup() {
    const out = [], B = this.beats, div = $('metroDiv').value, parts = div === 'bar' ? 1 : +div;
    const put = (t, place, step, parts) => { for (let k = 0; k < parts; k++) { const level = k ? 0 : place === 0 ? 2 : 1; if (div !== 'bar' || level === 2) out.push({ t: t + k * step / parts, level }); } };
    this.start = null;
    if (this.known) {
      const step = B[1].t - B[0].t, bars = +$('metroCount').value, place = this.place(B[0]), n = bars ? bars * B[0].of + place : 0;
      for (let i = n; i > 0; i--) put(B[0].t - i * step, (((place - i) % B[0].of) + B[0].of) % B[0].of, step, 1);
      if (n) this.start = B[0].t - n * step;
      B.forEach((b, i) => put(b.t, this.place(b), (B[i + 1]?.t ?? b.t + step) - b.t, parts));
    }
    this.ticks = out; this.reset(); this.ui();
  },
  // where a song starts: early enough to see the first notes fall and to hear the count-in
  lead() { const t = -opt.fall * opt.speed; return this.on && this.start !== null ? Math.min(t, this.start - 0.4 * opt.speed) : t; },

  // ---- sound
  wake() {
    if (!this.on) return;
    if (!this.ctx) { this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  click(at, level) {
    const c = this.ctx, kind = $('metroSound').value, accent = level === 2 && $('metroAccent').checked, g = c.createGain(), o = c.createOscillator(), loud = level === 0 ? 0.3 : accent ? 1 : 0.65;
    const [pitch, drop, length, wave] = { wood: [accent ? 1250 : 900, 0.55, 0.055, 'triangle'], beep: [accent ? 1568 : 1047, 1, 0.07, 'sine'], click: [accent ? 3200 : 2200, 0.4, 0.022, 'square'] }[kind];
    o.type = wave; o.frequency.setValueAtTime(pitch, at); o.frequency.exponentialRampToValueAtTime(pitch * drop, at + length);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0008, at + length);
    o.connect(g).connect(this.out); o.start(at); o.stop(at + length + 0.01);
    this.planned.push({ o, at }); this.planned = this.planned.filter(p => p.at > c.currentTime - 0.2);
  },
  // the song jumped, stopped or changed its speed: take back what has not sounded yet
  reset() {
    if (this.ctx) for (const p of this.planned) if (p.at > this.ctx.currentTime + 0.002) { try { p.o.stop(0); p.o.disconnect(); } catch { /* already over */ } }
    this.planned = []; this.done = -Infinity; this.freeAt = 0;
    this.next = this.ticks.findIndex(x => x.t >= state.t - 0.004); if (this.next < 0) this.next = this.ticks.length;
  },
  tick() { // with every picture
    if (!this.on || !this.ctx || this.ctx.state !== 'running' || state.calibrating) return;
    const c = this.ctx, late = Math.min(0.4, c.outputLatency || 0), ahead = 0.12 + late; // wireless speakers: click earlier by what they lag
    this.out.gain.value = ($('metroVolume').value / 100) ** 1.6;
    if (state.free) {
      const step = 60 / $('metroBpm').value, div = $('metroDiv').value, parts = div === 'bar' ? 1 : +div, of = +$('metroBar').value;
      if (this.freeAt < c.currentTime - 0.3) { this.freeAt = c.currentTime + 0.08; this.freeCount = 0; }
      for (; this.freeAt < c.currentTime + ahead; this.freeAt += step / parts, this.freeCount++) {
        const k = this.freeCount % parts, place = Math.floor(this.freeCount / parts) % of;
        if (div !== 'bar' || place === 0) this.click(Math.max(this.freeAt, c.currentTime), k ? 0 : place ? 1 : 2);
      }
      return;
    }
    if (!state.playing) return;
    // the song may still have to wait for a key: nothing after that key can be planned yet
    let limit = Infinity;
    if (opt.wait) for (let i = state.gi; i < state.groups.length && state.groups[i].t < state.t + 1; i++) if (state.groups[i].hit.size < state.groups[i].pitches.size) { limit = state.groups[i].t + 0.004; break; }
    for (; this.next < this.ticks.length; this.next++) {
      const x = this.ticks[this.next]; if (x.t > limit || x.t > state.t + ahead * opt.speed) break;
      const at = c.currentTime + (x.t - state.t) / opt.speed - late;
      if (at > c.currentTime - 0.06) this.click(Math.max(at, c.currentTime), x.level);
    }
  },

  // ---- picture: the beats fall with the notes, and the edge of the keys lights up on each
  draw(ctx, map, W, T, speed) {
    if (!this.on || !$('metroLines').checked || !this.known || state.free) return;
    const a = KEYS[cal.lo].x0, b = KEYS[cal.hi].x1;
    for (const x of this.beats) {
      const d = (x.t - T) * speed; if (d > RUN) break; if (d < -0.18 * opt.speed * speed) continue;
      const bar = this.place(x) === 0, y = Math.max(0, d), glow = d < 0 ? 1 + d / (0.18 * opt.speed * speed) : 0;
      path(ctx, [map(a, -y), map(b, -y)]);
      ctx.lineWidth = Math.max(1, W / (bar ? 620 : 1100)) * (1 + 2.5 * glow); ctx.strokeStyle = `rgba(255,255,255,${d < 0 ? 0.95 * glow : bar ? 0.5 : 0.2})`; ctx.stroke();
    }
  },

  // ---- on the page
  ui() {
    const free = state.free, B = this.beats, near = B.findIndex(b => b.t >= Math.max(0, state.t)), i = Math.max(1, near);
    $('metroRows').hidden = !this.on; $('metroFree').hidden = !free; $('metroSong').hidden = free; $('metroMove').hidden = free || !this.known || (B[0]?.of ?? 1) < 2;
    const say = free ? '' : !this.known ? 'The beat of this song is not known, so there is no click.' : `${Math.round(60 / (B[i].t - B[i - 1].t) * opt.speed)} beats per minute, ${B[i].of} in a bar.`;
    $('metroNote').textContent = say + (this.on && !free && this.known && opt.wait ? ' The click waits whenever the song waits for you. To practise the rhythm, turn off “Wait for the right keys”.' : '');
  },
};
