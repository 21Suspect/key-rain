'use strict';
// Learn mode: remembers how every chord went, finds the hard parts and drills them, slowly at first.
const learn = {
  results: new Map(), // chord number -> { cost, bad } of the last time it was played
  drill: null, text: '', first: -1, version: 0,

  fresh() { this.results.clear(); score.fresh(); this.version++; if (!this.drill) this.text = ''; this.ended = null; },
  // ---- called while playing
  waited(g, dt, i) { if (i !== this.first) g.late = (g.late || 0) + dt; }, // the first chord after a jump may take its time
  passed(i, full) {
    score.passed(i);
    const g = state.groups[i], wrong = g.wrong || 0, late = Math.min(3, g.late || 0);
    this.results.set(i, { bad: wrong > 0 || late > 0.45 || !full, wrong, cost: Math.min(4, wrong) + (late > 0.45 ? late : 0) + (full ? 0 : 1.5) });
    g.wrong = g.late = 0; this.version++;
  },
  share(list = [...this.results.keys()]) { const r = list.map(i => this.results.get(i)).filter(Boolean); return r.length ? r.filter(x => !x.bad).length / r.length : 0; },

  // the worst stretches of about six seconds, at most three, not overlapping
  parts() {
    const G = state.groups, found = [], cost = i => this.results.get(i)?.cost ?? 0;
    for (let i = 0; i < G.length; i++) {
      if (!cost(i)) continue;
      let a = i; while (a > 0 && G[i].t - G[a - 1].t < 1.5) a--; // start a little before the slip
      let b = a, sum = 0; while (b < G.length && (G[b].t - G[a].t < 6 || b - a < 4) && G[b].t - G[a].t < 14) sum += cost(b++);
      if (b - a > 1 && sum >= 1) found.push({ i0: a, i1: b - 1, sum });
    }
    const out = [];
    for (const p of found.sort((x, y) => y.sum - x.sum)) { if (out.length < 3 && !out.some(o => p.i0 <= o.i1 && o.i0 <= p.i1)) out.push(p); }
    return out.map(p => ({ ...p, a: G[p.i0].t, b: G[p.i1 + 1] ? G[p.i1 + 1].t - 0.01 : Math.min(state.end, G[p.i1].t + 1.5) }));
  },

  start(parts = this.parts()) {
    if (!parts.length || opt.auto === 'all') return;
    this.stop(false);
    const target = +$('speed').value;
    this.drill = { parts, k: 0, target, speed: 0, passes: 0 };
    this.part();
  },
  part() {
    const d = this.drill, p = d.parts[d.k];
    d.speed = Math.max(35, Math.round(d.target * 0.6 / 5) * 5); d.passes = 0;
    state.loopA = p.a; state.loopB = p.b; updateLoopUi();
    this.tempo(); this.say(`Hard part ${d.k + 1} of ${d.parts.length}, at ${d.speed} %`);
    if (state.calibrating) toggleCalibration();
    seek(p.a - 1); setPlaying(true);
  },
  tempo() { $('speed').value = this.drill.speed; labels(); },
  // the end of the part was reached once more
  looped() {
    const d = this.drill; if (!d) return;
    const p = d.parts[d.k]; while (state.gi <= p.i1) { const g = state.groups[state.gi]; this.passed(state.gi++, g.hit.size >= g.pitches.size); }
    const list = []; for (let i = p.i0; i <= p.i1; i++) list.push(i);
    const share = this.share(list); d.passes++;
    if (share >= 0.9 && d.speed >= d.target) {
      if (++d.k < d.parts.length) { fx.finale(0.8); this.part(); return true; }
      const n = d.parts.length; this.stop(true); setPlaying(false); fx.finale();
      this.say(n > 1 ? `All ${n} hard parts are clean at full speed. Now try the whole song.` : 'Clean at full speed. Now try the whole song.'); return true;
    }
    const before = d.speed;
    if (share >= 0.9) d.speed = Math.min(d.target, d.speed + 15); else if (share < 0.6) d.speed = Math.max(35, d.speed - 10);
    this.tempo();
    this.say(d.speed > before ? `Clean! Now at ${d.speed} %` : d.speed < before ? `A bit slower: ${d.speed} %` : `${Math.round(share * 100)} % clean. Once more`);
  },
  stop(done) {
    const d = this.drill; if (!d) return;
    this.drill = null; $('speed').value = d.target; labels();
    state.loopA = state.loopB = null; updateLoopUi(); if (!done) this.text = '';
  },
  say(text) { this.text = text; this.ended = null; this.version++; fx.banner(text); },

  // the song was played to its end
  finished() {
    const n = this.results.size; if (opt.auto === 'all' || n < Math.max(4, state.groups.length * 0.9)) return;
    const s = score.sum(true), total = score.percent(s.total), id = `${state.title}|${opt.hands}`; let best = {};
    try { best = JSON.parse(localStorage.getItem('keyrain.scores')) || {}; } catch { /* none yet */ }
    const old = best[id] ?? 0; if (total > old) { best[id] = total; localStorage.setItem('keyrain.scores', JSON.stringify(best)); }
    this.ended = s; this.text = `Score ${total} %${total > old && old ? ', a new best!' : old > total ? ` (best ${old} %)` : ''}`; this.version++;
    fx.banner(`${total} %  ·  ${score.parts(s).map(p => p.join(' ')).join('  ')}`, 9);
  },

  // ---- on the page
  shownVersion: -1,
  ui() {
    if (this.version === this.shownVersion) return; this.shownVersion = this.version;
    const can = opt.auto !== 'all' && !state.free, parts = can && !this.drill && this.results.size > 3 ? this.parts() : [];
    this.hard = parts;
    $('learn').hidden = !can || (!this.drill && this.results.size < 4 && !this.text);
    const s = this.ended ?? score.sum();
    $('learnText').textContent = this.text || (this.results.size ? `Score so far ${score.percent(s.total)} %` : '');
    $('scoreParts').hidden = !!this.drill || !score.marks.size;
    score.parts(s).forEach(([name, v], i) => { const el = $('scoreParts').children[i]; el.textContent = `${name} ${v} %`; el.style.setProperty('--v', v + '%'); });
    $('scoreAdvice').textContent = this.ended ? score.advice(s) : '';
    $('drill').hidden = !this.drill && !parts.length; $('drill').textContent = this.drill ? 'Stop the drill' : 'Practise the hard parts';
    const time = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    $('hardList').replaceChildren(...parts.map(p => { const b = document.createElement('button'); let slips = 0; for (let i = p.i0; i <= p.i1; i++) slips += this.results.get(i)?.bad ? 1 : 0; b.textContent = `${time(p.a)}–${time(p.b)} · ${slips} ${slips === 1 ? 'slip' : 'slips'}`; b.onclick = () => { this.start([p]); b.blur(); }; return b; }));
    const c = $('heat'), W = c.width = 600, g = c.getContext('2d'); // where it went wrong, along the time line
    for (const [i, r] of this.results) { g.fillStyle = r.bad ? (r.cost > 1.5 ? '#ff5a6a' : '#ffb454') : '#56d98a'; g.globalAlpha = r.bad ? 1 : 0.55; g.fillRect(state.groups[i].t / state.end * W, 0, r.bad ? 3 : 2, 4); }
  },
};

// ---------- recording what you play ----------
const takes = {
  now: null, list: {}, before: null, last: null,
  init() { try { this.list = JSON.parse(localStorage.getItem('keyrain.takes')) || {}; } catch { /* none yet */ } for (const name in this.list) this.add(name); },
  add(name) { SONGS[name] = () => { const { notes, pedal } = this.list[name], out = []; let at = -9; for (const [t, d, n, v] of notes) { if (t - at > 0.05) at = t; out.push({ t: at, d, n, v, h: n < 60 ? 'L' : 'R' }); } out.pedal = pedal; return out; }; },
  save() { try { localStorage.setItem('keyrain.takes', JSON.stringify(this.list)); return true; } catch { return false; } },
  start() { this.now = { t0: null, notes: [], open: new Map(), pedal: [] }; this.ui(); },
  time() { this.now.t0 ??= performance.now(); return +((performance.now() - this.now.t0) / 1000).toFixed(3); }, // counts from the first key
  on(n, v) { if (!this.now) return; this.off(n); const note = [this.time(), 0, n, v]; this.now.notes.push(note); this.now.open.set(n, note); },
  off(n) { const o = this.now?.open.get(n); if (o) { o[1] = Math.max(0.05, +(this.time() - o[0]).toFixed(3)); this.now.open.delete(n); } },
  pedal(v) { if (this.now && (this.now.t0 !== null || v)) this.now.pedal.push([this.time(), v]); },
  stop() {
    const r = this.now; if (!r) return; for (const n of [...r.open.keys()]) this.off(n); this.now = null;
    if (!r.notes.length) { this.ui('Nothing was played.'); return; }
    const d = new Date(), two = x => String(x).padStart(2, '0'); let name = `Recording ${two(d.getDate())}.${two(d.getMonth() + 1)}., ${two(d.getHours())}:${two(d.getMinutes())}`;
    for (let i = 2, base = name; SONGS[name]; i++) name = `${base} (${i})`;
    this.list[name] = { notes: r.notes, pedal: r.pedal }; this.add(name); this.last = name; const kept = this.save();
    songMenu(); $('song').value = state.title; this.ui(kept ? '' : 'Saved only until this page is closed: the browser has no room left.');
  },
  // plays by itself; afterwards the hand you practise is set as before
  replay(name = this.last) { if (!SONGS[name]) return; setFree(false); choose(name); this.before = $('hands').value; $('hands').value = 'none'; labels(); buildGroups(); seek(-1); setPlaying(true); },
  restore() { if (!this.before) return; $('hands').value = this.before; this.before = null; labels(); buildGroups(); state.gi = state.groups.length; },
  rename(to) { const from = state.title; to = to.trim().slice(0, 60); if (!this.list[from] || !to || to === from || SONGS[to]) return this.ui(); this.list = Object.fromEntries(Object.entries(this.list).map(([k, v]) => [k === from ? to : k, v])); delete SONGS[from]; this.add(to); if (this.last === from) this.last = to; this.save(); state.title = to; localStorage.setItem('keyrain.song', to); songMenu(); $('song').value = to; this.ui(); },
  remove() { const name = state.title; if (!this.list[name]) return; delete this.list[name]; delete SONGS[name]; if (this.last === name) this.last = null; this.save(); songMenu(); choose('Ode to Joy (Beethoven)'); this.ui('Recording deleted.'); },
  ui(text) {
    $('record').textContent = this.now ? 'Stop recording' : 'Record what I play'; $('record').classList.toggle('rec', !!this.now);
    $('replay').hidden = !!this.now || !this.last; $('recNote').textContent = text ?? (this.now ? 'Recording starts with your first key.' : this.last ? `Saved as “${this.last}”, under “Your recordings”.` : '');
    const own = !!this.list[state.title] && !state.free; $('ownTake').hidden = !own; if (own && document.activeElement !== $('takeName')) $('takeName').value = state.title; $('takeDelete').textContent = 'Delete this recording'; this.sure = false;
  },
};

// ---------- free play ----------
const CHORDS = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]], ['dim7', [0, 3, 6, 9]], ['m7♭5', [0, 3, 6, 10]], ['add9', [0, 2, 4, 7]], ['9', [0, 2, 4, 7, 10]], ['m9', [0, 2, 3, 7, 10]], ['maj9', [0, 2, 4, 7, 11]]];
function chordOf(keys) { // name of the chord that is held, root and colour included
  const list = [...keys].sort((a, b) => a - b), set = new Set(list.map(n => n % 12)); if (set.size < 3) return null;
  const roots = [...set].sort((a, b) => (b === list[0] % 12) - (a === list[0] % 12));
  for (const root of roots) for (const [name, form] of CHORDS) if (form.length === set.size && form.every(i => set.has((root + i) % 12))) {
    const low = list[0] % 12, N = NAMES[$('names').value === 'de' ? 'de' : 'en'];
    return { root, minor: name.startsWith('m') && !name.startsWith('maj') || name.startsWith('dim'), text: N[root] + name + (low === root ? '' : '/' + N[low]) };
  }
  return null;
}
const free = {
  trails: [], chord: null, chordAt: -9, pedal: false,
  on(n, vel) { this.off(n); this.trails.push({ n, h: fx.hand(n), vel, from: performance.now(), to: null }); if (this.trails.length > 260) this.trails.shift(); const c = chordOf(state.held.keys()); if (c && (c.text !== this.chord?.text || performance.now() - this.chordAt > 700)) { this.chord = c; fx.chord(this.tint(), [...state.held.keys()], vel); } if (c) this.chordAt = performance.now(); this.trails.at(-1).c = fx.color(n, fx.hand(n)); },
  // every chord has its own colour: neighbours in the circle of fifths look alike, minor chords are cooler and deeper
  tint() { const c = this.chord; return c && hsl((c.root * 7 % 12 * 30 + (c.minor ? 215 : 0)) % 360, c.minor ? 0.8 : 1, c.minor ? 0.58 : 0.6); },
  drawChord(ctx, map, W, now) {
    const age = (now - this.chordAt) / 1000; if (!this.chord || age > 3) return;
    const [x, y] = map((KEYS[cal.lo].x0 + KEYS[cal.hi].x1) / 2, -RUN * 0.84), d = map.frame.dir; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(d[1], d[0]));
    ctx.globalAlpha = Math.min(1, 3 - age); ctx.textAlign = 'center'; ctx.font = `800 ${W / 22}px system-ui`; ctx.lineWidth = W / 160; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.strokeText(this.chord.text, 0, 0); ctx.fillStyle = css(mixc(this.tint(), WHITE, 0.55)); ctx.fillText(this.chord.text, 0, 0); ctx.restore();
  },
  off(n) { for (const t of this.trails) if (t.n === n && t.to === null) t.to = performance.now(); },
  // bars rising from the keys, as long as they were held: [note, how far its lower and upper end are up, in seconds]
  bars(now) { const span = opt.fall * 1000; this.trails = this.trails.filter(t => t.to === null || now - t.to < span); return this.trails.map(t => ({ ...t, lo: t.to === null ? 0 : (now - t.to) / 1000, hi: Math.max(0.03, (now - t.from) / 1000) })); },
};
function setFree(on) {
  if (state.free === on) return;
  state.free = on; free.trails = []; free.chord = null; learn.stop(); learn.version++; setPlaying(false); fx.streak = 0;
  if ($('mode').value !== (on ? 'free' : 'song')) $('mode').value = on ? 'free' : 'song';
  labels(); takes.ui(); if (on) fx.banner('Free play');
}
