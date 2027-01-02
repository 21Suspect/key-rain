'use strict';
// The score: right notes, each at the right moment, at the written tempo. 100 % needs all three.
const score = {
  ON_TIME: 0.05, TOO_LATE: 0.3, // seconds: full marks up to the first, none from the second on
  marks: new Map(), // chord number -> how it went the last time it was played

  fresh() { this.marks.clear(); },
  forget(g) { g.errors = null; g.held = 0; },
  // how far the song has really got: the picture's clock only moves with every frame
  since: () => (state.playing ? Math.min(0.1, (performance.now() - last) / 1000) : 0),
  // a right key: how many seconds too late (or, below zero, too early) was it?
  press(g, n) {
    const e = state.waiting ? (g.held || 0) + this.since() : (state.t - g.t) / opt.speed + this.since();
    (g.errors ??= new Map()).set(n, e);
  },
  credit(e) { return 1 - Math.min(1, Math.max(0, (Math.abs(e) - this.ON_TIME) / (this.TOO_LATE - this.ON_TIME))); },
  // a chord is over. The first one after a start or a jump has no beat before it, so it is never late.
  passed(i) {
    const g = state.groups[i], first = i === learn.first, before = state.groups[i - 1], m = { keys: g.pitches.size, hit: 0, credit: 0, off: 0, wrong: g.wrong || 0, song: 0, real: 0 };
    for (const n of g.pitches) {
      if (!g.hit.has(n)) continue;
      const e = first ? 0 : g.errors?.get(n) ?? 0;
      m.hit++; m.credit += this.credit(e); m.off += e;
    }
    if (before && !first) { m.song = g.t - before.t; m.real = m.song / opt.speed + Math.max(0, (g.held || 0) - this.ON_TIME); }
    this.marks.set(i, m); this.forget(g);
  },
  // a wrong key after the last chord counts too
  stray() { const m = this.marks.get(state.groups.length - 1); if (m) m.wrong++; },
  // shares from 0 to 1. "whole": everything not played counts as missed
  sum(whole = false) {
    const s = { keys: 0, hit: 0, credit: 0, off: 0, wrong: 0, song: 0, real: 0 };
    for (const m of this.marks.values()) for (const k in s) s[k] += m[k];
    if (whole) s.keys = state.groups.reduce((a, g) => a + g.pitches.size, 0);
    const notes = s.hit / (s.keys + s.wrong || 1), timing = s.credit / (s.hit || 1), tempo = s.real > 0 ? Math.min(1, s.song / s.real) : 1;
    return { notes, timing, tempo, total: notes * timing * tempo, off: s.off / (s.hit || 1), hit: s.hit, wrong: s.wrong, missed: s.keys - s.hit };
  },
  percent: x => Math.floor(x * 100 + 1e-6), // never rounded up, so 100 means 100
  parts(s) { const p = this.percent; return [['Notes', p(s.notes)], ['Timing', p(s.timing)], ['Tempo', p(s.tempo)]]; },
  // one sentence on what would help most
  advice(s) {
    if (s.total > 0.995) return '';
    const worst = Math.min(s.notes, s.timing, s.tempo), ms = Math.round(Math.abs(s.off) * 100) * 10;
    if (worst === s.tempo) return opt.speed < 0.995 ? `Speed was at ${$('speed').value} %. Only 100 % gives full marks for tempo.` : 'The song often had to wait for you. Keep going at the beat.';
    if (worst === s.timing) return ms >= 40 ? `On average you were ${ms} ms ${s.off > 0 ? 'late' : 'early'}.` : 'Some notes came early, some late. The metronome helps.';
    return [s.wrong && `${s.wrong} wrong ${s.wrong === 1 ? 'key' : 'keys'}`, s.missed && `${s.missed} missed ${s.missed === 1 ? 'note' : 'notes'}`].filter(Boolean).join(', ') + '.';
  },
};
