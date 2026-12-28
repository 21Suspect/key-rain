'use strict';
// The Random look: changes by itself. In a song it changes where the music does; in free play at a musical moment.

// Where does a song change? For every moment the seconds before are compared with the seconds after:
// harmony, rhythm, how busy it is, how high it lies, and whether there is a breath in between.
function songSections(notes, end) {
  if (!notes.length) return [];
  const at = []; // chords: time, highest and lowest key
  for (const n of notes) { const g = at.at(-1); if (g && n.t - g.t < 0.04) { g.hi = Math.max(g.hi, n.n); g.lo = Math.min(g.lo, n.n); g.off = Math.max(g.off, n.t + n.d); g.count++; } else at.push({ t: n.t, hi: n.n, lo: n.n, off: n.t + n.d, count: 1 }); }
  const span = Math.max(2.5, Math.min(6, end / 9)), least = Math.max(6, Math.min(12, end / 5)), most = Math.max(20, least * 2.4);
  const look = (from, to) => {
    const f = { chroma: Array(12).fill(0), beat: Array(8).fill(0), hi: 0, lo: 0, many: 0, count: 0 }; let last = null;
    let lo = 0, up = at.length; while (lo < up) { const m = (lo + up) >> 1; if (at[m].t < from - 1e-6) lo = m + 1; else up = m; }
    for (let i = lo; i < at.length && at[i].t < to - 1e-6; i++) { const g = at[i]; f.hi += g.hi; f.lo += g.lo; f.many++; f.count += g.count; if (last !== null) f.beat[Math.max(0, Math.min(7, Math.round(Math.log2((g.t - last) / 0.06) * 1.6)))]++; last = g.t; }
    return f;
  };
  const chroma = Array.from({ length: Math.ceil(end) + 8 }, () => Array(12).fill(0)); // weight of every note name, second by second
  for (const n of notes) for (let s = Math.floor(n.t); s <= Math.min(n.t + n.d, end); s++) chroma[s][n.n % 12] += Math.min(n.t + n.d, s + 1) - Math.max(n.t, s);
  const names = (a, b) => { const v = Array(12).fill(0); for (let s = Math.max(0, Math.round(a)); s < b && s < chroma.length; s++) for (let i = 0; i < 12; i++) v[i] += chroma[s][i]; return v; };
  const far = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return x && y ? 1 - d / Math.sqrt(x * y) : 0; };
  const usual = at.slice(1).map((g, i) => g.t - at[i].t).sort((a, b) => a - b)[at.length >> 1] || 0.5;
  const marks = [];
  for (let i = 1; i < at.length; i++) {
    const t = at[i].t; if (t < least * 0.8 || t > end - least * 0.6) continue;
    const a = look(t - span, t), b = look(t, t + span); if (!a.many || !b.many) continue;
    const breath = Math.min(1, Math.max(0, (t - at[i - 1].t) / usual - 1.4) / 2) * 0.35 + Math.min(1, Math.max(0, t - at[i - 1].off) / 0.4) * 0.12;
    const score = far(names(t - span, t), names(t, t + span)) * 0.9 + far(a.beat, b.beat) * 0.7 + Math.min(1, Math.abs(Math.log2(b.count / a.count))) * 0.7
      + Math.min(1, Math.abs(a.hi / a.many - b.hi / b.many) / 12) * 0.6 + Math.min(1, Math.abs(a.lo / a.many - b.lo / b.many) / 12) * 0.35 + breath;
    marks.push({ t, score });
  }
  const mean = marks.reduce((s, m) => s + m.score, 0) / (marks.length || 1), cuts = [];
  for (const m of [...marks].sort((a, b) => b.score - a.score)) if (m.score > mean * 1.15 && cuts.every(c => Math.abs(c - m.t) >= least)) cuts.push(m.t);
  for (let again = true; again;) { // no stretch may stay the same for too long: use its best moment
    again = false; const all = [0, ...cuts, end].sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++) if (all[i] - all[i - 1] > most) { const best = marks.filter(m => m.t > all[i - 1] + least * 0.7 && m.t < all[i] - least * 0.7).sort((a, b) => b.score - a.score)[0]; if (best) { cuts.push(best.t); again = true; break; } }
  }
  const starts = [0, ...cuts.sort((a, b) => a - b)];
  const parts = starts.map((t, i) => {
    const to = starts[i + 1] ?? end, own = at.filter(g => g.t >= t - 1e-6 && g.t < to), tune = own.slice(0, 11);
    return { t, tune: tune.slice(1).map((g, k) => g.hi - tune[k].hi), push: own.reduce((s, g) => s + g.count, 0) / Math.max(1, to - t) + (own.length ? own.reduce((s, g) => s + g.hi - g.lo, 0) / own.length / 12 : 0) };
  });
  // the same melody again gets the same letter
  let letters = 0;
  parts.forEach((p, i) => {
    const twin = p.tune.length >= 5 && parts.slice(0, i).find(o => { const n = Math.min(o.tune.length, p.tune.length); return n >= 5 && p.tune.slice(0, n).filter((v, k) => v === o.tune[k]).length / n >= 0.75; });
    p.letter = twin ? twin.letter : letters++;
  });
  const push = parts.map(p => p.push), low = Math.min(...push), high = Math.max(...push);
  for (const p of parts) p.push = high > low ? (p.push - low) / (high - low) : 0.5; // 0 = quietest part, 1 = most intense
  return parts;
}

const random = {
  on: false, parts: [], part: -1, looks: new Map(), bag: [], next: null, since: 0, quiet: 0,
  start() { this.on = true; this.deal(); fx.blend(this.pick(0.4), 1.2); this.show('Random'); this.ahead(); },
  show(text) { fx.banner(text); },
  song(notes, end) { this.parts = songSections(notes, end); this.deal(); },
  deal() { this.looks.clear(); this.part = -1; this.next = null; },
  // calm music gets calm looks, busy music flashy ones; nothing comes back before the others had their turn
  pick(push, not = fx.target) {
    const all = Object.keys(STYLES).filter(id => id !== 'original'); if (this.bag.length < 6) this.bag = all.slice();
    const goal = 1.2 + 3.3 * push, list = this.bag.filter(id => id !== not).map(id => [id, Math.abs(STYLES[id].wild - goal) + rnd(1.1)]).sort((a, b) => a[1] - b[1]);
    const id = list[0][0]; this.bag = this.bag.filter(x => x !== id); return id;
  },
  lookOf(i) {
    const p = this.parts[i], before = i > 0 ? this.looks.get(i - 1) : null; if (this.looks.has(i)) return this.looks.get(i);
    const twin = this.parts.findIndex((o, k) => k < i && o.letter === p.letter && this.looks.has(k)); // a melody that returns brings its look back
    const id = twin >= 0 && this.looks.get(twin) !== before ? this.looks.get(twin) : this.pick(p.push, before ?? fx.target); this.looks.set(i, id); return id;
  },
  ahead() { // have the next look ready, so that changing never makes the picture stumble
    if (state.free || !this.parts.length) this.next ??= this.pick(rnd()); else { const i = this.part + 1; if (i < this.parts.length) { if (this.part >= 0) this.next = this.lookOf(i); } }
    if (this.next) fx.prepare(this.next);
  },
  change(id, seconds = 1.8) { this.since = 0; if (id !== fx.target) fx.blend(id, seconds); this.next = null; },
  skip() { const id = this.next && state.free ? this.next : this.pick(rnd()); if (this.part >= 0) this.looks.set(this.part, id); this.change(id, 1); },
  tick(dt) {
    if (!this.on || state.calibrating) return;
    this.since += dt; this.quiet = state.held.size || state.autoOn.size ? 0 : this.quiet + dt;
    if (!fx.from) this.ahead();
    if (state.free || !state.playing) { // free play: at a new chord or after a breath; otherwise after a while
      const moment = state.free && fx.clock - fx.lastWave < 0.1; if (this.since > (moment ? 22 : 38) && (state.free || !state.waiting)) this.change(this.next ?? this.pick(rnd()));
      return;
    }
    let i = 0; const t = state.t + 0.25 * opt.speed; while (i + 1 < this.parts.length && this.parts[i + 1].t <= t) i++;
    if (i === this.part || !this.parts.length) return;
    const first = this.part < 0; this.part = i;
    if (first) { this.looks.set(i, fx.target); return; } // starts with the look that is showing
    this.change(this.lookOf(i));
  },
};
