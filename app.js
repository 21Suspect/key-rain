'use strict';
const $ = id => document.getElementById(id);

// ---------- 88-key geometry: u runs in white-key widths (0..52), v in key lengths (0 = back edge, 1 = front) ----------
const BLACK_OFFSET = { 1: -0.12, 3: 0.12, 6: -0.16, 8: 0, 10: 0.16 };
const BLACK_W = 0.58, BLACK_LEN = 0.63;
const KEYS = {};
for (let n = 21, w = 0; n <= 108; n++) {
  const pc = n % 12;
  if (pc in BLACK_OFFSET) {
    const c = w + BLACK_OFFSET[pc];
    KEYS[n] = { black: true, x0: c - BLACK_W / 2, x1: c + BLACK_W / 2 };
  } else {
    KEYS[n] = { black: false, x0: w, x1: w + 1 };
    w++;
  }
}

// ---------- calibration (stored as fractions of the projection window) ----------
// Default: lined up on the real Fantom with the beamer in place (27.12.2026), lit keys G1 to A6.
function defaultCal() {
  return {
    c: [[0.0135, 0.7072], [0.9603, 0.6342], [0.9718, 0.8708], [0.0218, 0.9423]], // key corners: back-left, back-right, front-right, front-left
    top: [[0.03, 0.0605], [0.9454, 0.0605]],                                     // where notes appear
    nudge: {},                                                                   // MIDI note -> horizontal correction in white keys
    lo: 31, hi: 93,                                                              // first and last white key the light reaches
    moved: true,                                                                 // handles have been placed by hand
  };
}
let cal = defaultCal();
try { cal = Object.assign(cal, JSON.parse(localStorage.getItem('keyrain.cal') || '{}')); } catch { /* keep defaults */ }
const saveCal = () => localStorage.setItem('keyrain.cal', JSON.stringify(cal));
const inPicture = v => Math.min(0.99, Math.max(0.01, v)); // a handle outside the picture could not be seen or grabbed
for (const p of [...cal.c, ...cal.top]) { p[0] = inPicture(p[0]); p[1] = inPicture(p[1]); }

// Projective map from the unit square onto a quad (p0=(0,0), p1=(1,0), p2=(1,1), p3=(0,1)).
function homography([p0, p1, p2, p3]) {
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dx3 = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], dy3 = p0[1] - p1[1] + p2[1] - p3[1];
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + h * p3[0];
  const d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + h * p3[1];
  return (x, y) => {
    const w = g * x + h * y + 1;
    return [(a * x + b * y + p0[0]) / w, (d * x + e * y + p0[1]) / w];
  };
}

function nudged(u) {
  const pts = [[0, 0], ...Object.entries(cal.nudge).map(([n, dx]) => [(KEYS[n].x0 + KEYS[n].x1) / 2, dx]), [52, 0]]
    .sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < pts.length; i++) {
    if (u <= pts[i][0]) {
      const [a, da] = pts[i - 1], [b, db] = pts[i];
      return u + da + (db - da) * (u - a) / (b - a || 1);
    }
  }
  return u;
}

// Returns (u, v) -> pixel. v < 0 is the runway the notes fall along; RUN is its length in key lengths.
const RUN = 4;
function makeMapper(W, H) {
  const px = p => [p[0] * W, p[1] * H];
  const c = cal.c.map(px), top = cal.top.map(px);
  const keys = homography(c);
  // notes come in at a right angle to the back edge of the keys, all in parallel lanes
  const bx = c[1][0] - c[0][0], by = c[1][1] - c[0][1], size = Math.hypot(bx, by) || 1;
  const up = [by / size, -bx / size];
  // handles 5 and 6 only set how far up the notes start
  const height = top.reduce((sum, p) => sum + (p[0] - c[0][0]) * up[0] + (p[1] - c[0][1]) * up[1], 0) / top.length;
  const u0 = KEYS[cal.lo].x0, u1 = KEYS[cal.hi].x1; // the handles sit on the outer corners of these two keys
  const map = (u, v) => {
    const x = (nudged(u) - u0) / (u1 - u0);
    if (v >= 0) return keys(x, v);
    const a = keys(x, 0), s = Math.min(1, -v / RUN) * height;
    return [a[0] + up[0] * s, a[1] + up[1] * s];
  };
  const dir = [bx / size, by / size];
  map.frame = { origin: c[0], dir, up, size, height, along: u => { const p = map(u, 0); return (p[0] - c[0][0]) * dir[0] + (p[1] - c[0][1]) * dir[1]; } };
  return map;
}

// ---------- state ----------
const state = {
  notes: [], end: 0, title: '',
  t: 0, playing: false, waiting: false, calibrating: false,
  groups: [], gi: 0,
  held: new Map(),      // note -> {ok, at}
  autoOn: new Set(),    // notes we are currently sounding on the piano
  autoIdx: 0,
  loopA: null, loopB: null,
  hits: 0, wrong: 0,
  white: false,         // plain white picture, to see how far the beamer's light reaches
  received: 0, last: null,  // every key press that arrives, for the live display
  particles: [],
  handle: null, key: null, // calibration selection
  picking: null,          // 'lo' | 'hi' while the lit keys are being pressed on the piano
};

const opt = {
  get speed() { return $('speed').value / 100; },
  get fall() { return +$('fall').value; },
  get lag() { return $('lag').value / 1000; },
  get hands() { return $('hands').value; },
  get auto() { return { both: 'off', none: 'all' }[$('hands').value] ?? 'other'; }, // what plays itself: nothing, everything, or the other hand
  get wait() { return $('wait').checked && $('hands').value !== 'none'; },
};

const lit = n => n >= cal.lo && n <= cal.hi;
// quick ornaments, and keys the light cannot reach, are never asked for: they play themselves
const selfPlaying = note => note.auto || !lit(note.n);
const practised = note => opt.auto !== 'all' && (opt.hands === 'both' || opt.hands === note.h) && !selfPlaying(note);
const shown = note => opt.auto === 'all' || practised(note);
const autoPlayed = note => !practised(note);

function buildGroups() {
  state.groups = [];
  for (const note of state.notes) {
    if (!practised(note)) continue;
    let g = state.groups.at(-1);
    if (!g || note.t - g.t > 0.04) state.groups.push(g = { t: note.t, pitches: new Set(), hit: new Set() });
    g.pitches.add(note.n);
    (g[note.h] ??= []).push(note.n);
  }
  // a chord too wide for one hand (more than a ninth) may be rolled: its keys count one after another
  for (const g of state.groups) g.rolled = [g.L, g.R].some(v => v && Math.max(...v) - Math.min(...v) > 14);
}

function load(notes, title) {
  state.notes = notes.slice().sort((a, b) => a.t - b.t);
  state.end = Math.max(...state.notes.map(n => n.t + n.d));
  state.title = title;
  state.loopA = state.loopB = null;
  updateLoopUi();
  buildGroups();
  seek(-opt.fall * opt.speed);
}

function seek(t) {
  silence();
  state.t = t;
  state.waiting = false;
  state.gi = state.groups.findIndex(g => g.t >= t - 1e-6);
  if (state.gi < 0) state.gi = state.groups.length;
  state.groups.forEach(g => { g.hit.clear(); g.done = false; });
  state.autoIdx = state.notes.findIndex(n => n.t >= t);
  if (state.autoIdx < 0) state.autoIdx = state.notes.length;
  if (t <= 0) state.hits = state.wrong = 0;
}

function setPlaying(on) {
  if (on && state.t >= state.end) seek(-opt.fall * opt.speed);
  state.playing = on;
  if (!on) silence();
  $('play').classList.toggle('playing', on);
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
}

function step(dt) {
  if (!state.playing || state.calibrating) return;
  let t = state.t + dt * opt.speed;
  state.waiting = false;
  if (opt.wait) {
    while (state.gi < state.groups.length && t >= state.groups[state.gi].t) {
      const g = state.groups[state.gi];
      // a chord counts only when all its keys are down together: forget keys let go before that
      if (!g.done && !g.rolled) for (const n of g.hit) if (!state.held.has(n)) g.hit.delete(n);
      if (g.hit.size < g.pitches.size) { t = g.t; state.waiting = true; break; }
      state.gi++;
    }
  } else {
    while (state.gi < state.groups.length && state.groups[state.gi].t < t - 0.25) state.gi++;
  }
  state.t = t;

  // while the song waits for a key, the other hand's note of that same moment waits too, so both sound together
  const upTo = state.waiting ? t - 0.04 : t;
  for (; state.autoIdx < state.notes.length && state.notes[state.autoIdx].t <= upTo; state.autoIdx++) {
    const note = state.notes[state.autoIdx];
    if (autoPlayed(note)) sound(note);
  }
  for (const on of state.autoOn) {
    if (t >= on.off) { send([0x80, on.n, 0]); state.autoOn.delete(on); }
  }

  if (state.loopB !== null && t >= state.loopB) seek((state.loopA ?? 0) - 1);
  else if (t > state.end + 1) { setPlaying(false); fx.finale(); }
}

// ---------- MIDI ----------
let midiOut = null;
// Sound: "off" = the piano itself plays the song (headphones); otherwise the little program "Key Rain Sound" plays
// a Steinway on the Mac's or the projector's speaker. It hears the piano's keys directly, so there is no detour.
const OUTPUTS = { off: 0, mac: 1, beamer: 2 };
let speaker = null, speakerState = null;
const send = bytes => ($('out').value !== 'off' && speaker ? speaker : midiOut)?.send(bytes);
function setSpeaker() {
  if (speaker) { speaker.send([0xb0, 7, Math.round($('volume').value * 1.27)]); speaker.send([0xb0, 20, OUTPUTS[$('out').value]]); }
  speakerNote();
}
function speakerNote() {
  const el = $('outNote'), out = $('out').value;
  el.textContent = out === 'off' ? '' : !speaker ? 'The sound program is not running. Open Key Rain with its “Start Key Rain” file.'
    : speakerState?.missing ? (out === 'beamer' ? 'Beamer speaker not found. Is the beamer connected?' : 'Speaker not found.')
    : speakerState?.on === OUTPUTS[out] ? '' : 'Starting…';
}
function fromSpeaker({ data }) {
  const now = speakerState ?? {};
  if ((data[0] & 0xf0) !== 0xb0) return;
  if (data[1] === 21) now.missing = data[2] === 1;
  if (data[1] === 20) now.on = data[2];
  speakerState = now;
  speakerNote();
}
function sound(note) {
  fx.hit(note.n, note.h, 80, null);
  send([0x90, note.n, 80]);
  state.autoOn.add({ n: note.n, off: note.t + note.d * 0.95 });
}
function silence() {
  for (const on of state.autoOn) send([0x80, on.n, 0]);
  state.autoOn.clear();
}

function noteOn(n, vel = 90) {
  if (!KEYS[n]) return;
  state.received++;
  state.last = n;
  if (state.picking) return pickKey(n);
  if (state.calibrating) { state.key = n; state.handle = null; state.held.set(n, { ok: true }); return; }
  let ok = null;
  if (state.playing && opt.wait) {
    const g = state.groups[state.gi];
    if (g && g.t - state.t <= 0.35 && g.pitches.has(n)) {
      if (!g.done && !g.rolled) for (const k of g.hit) if (!state.held.has(k)) g.hit.delete(k);
      g.hit.add(n);
      g.done = g.done || g.hit.size === g.pitches.size; // complete: letting go is fine from here on
      ok = true;
    } else ok = false;
  } else if (state.playing && opt.auto !== 'all') {
    // the player hears the song as the picture shows it, so judge against the displayed time
    const g = state.groups.find(x => Math.abs(x.t - state.t) < 0.3 && x.pitches.has(n) && !x.hit.has(n));
    if (g) g.hit.add(n);
    ok = !!g;
  }
  // pressing along with a note that plays itself is not a mistake
  if (ok === false && (!lit(n) || state.notes.some(x => x.n === n && !practised(x) && Math.abs(x.t - state.t) < 0.4))) ok = null;
  state.held.set(n, { ok });
  if (ok === true) { state.hits++; if (fx.id === 'original') burst(n); }
  const written = ok && state.notes.find(x => x.n === n && Math.abs(x.t - state.t) < 0.4);
  fx.hit(n, written ? written.h : fx.hand(n), vel, ok);
  if (ok === false) state.wrong++;
}
const noteOff = n => state.held.delete(n);

async function initMidi() {
  const el = $('midiStatus');
  if (!navigator.requestMIDIAccess) { el.textContent = 'Open this page in Google Chrome'; return; }
  try {
    const access = await navigator.requestMIDIAccess();
    const connect = () => {
      const ours = p => /key rain/i.test(p.name);
      const inputs = [...access.inputs.values()].filter(i => i.state === 'connected' && !ours(i));
      for (const i of access.inputs.values()) if (ours(i) && i.state === 'connected') i.onmidimessage = fromSpeaker;
      const found = [...access.outputs.values()].find(o => o.state === 'connected' && ours(o)) ?? null;
      if (found?.id !== speaker?.id) { speaker = found; speakerState = null; setSpeaker(); }
      for (const input of inputs) {
        input.onmidimessage = ({ data: [s, n, v] }) => {
          const kind = s & 0xf0;
          if (kind === 0x90 && v > 0) noteOn(n, v);
          else if (kind === 0x80 || kind === 0x90) noteOff(n);
        };
      }
      const outs = [...access.outputs.values()].filter(o => o.state === 'connected' && !ours(o));
      midiOut = outs.find(o => /fantom/i.test(o.name) && !/daw|ctrl/i.test(o.name)) || outs.find(o => /roland/i.test(o.name)) || outs[0] || null;
      el.textContent = inputs.length ? 'Piano connected' : 'No piano found. Check the USB cable.';
      el.title = inputs.map(i => i.name).join(', ');
      el.classList.toggle('ok', inputs.length > 0);
    };
    access.onstatechange = connect;
    connect();
  } catch {
    el.textContent = 'Chrome may not use the piano. Allow MIDI for this page.';
  }
}

// ---------- drawing ----------
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

function path(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

// Outline of one key; white keys are notched where black keys overlap them.
function keyShape(map, n) {
  const k = KEYS[n];
  if (k.black) return [map(k.x0, 0), map(k.x1, 0), map(k.x1, BLACK_LEN), map(k.x0, BLACK_LEN)];
  const l = KEYS[n - 1]?.black ? KEYS[n - 1].x1 : k.x0;
  const r = KEYS[n + 1]?.black ? KEYS[n + 1].x0 : k.x1;
  return [map(l, 0), map(r, 0), map(r, BLACK_LEN), map(k.x1, BLACK_LEN), map(k.x1, 1), map(k.x0, 1), map(k.x0, BLACK_LEN), map(l, BLACK_LEN)];
}

function fillKey(ctx, map, n, color, alpha) {
  path(ctx, keyShape(map, n));
  ctx.fillStyle = rgba(color, alpha);
  ctx.fill();
}

function burst(n) {
  if (!lit(n)) return;
  const k = KEYS[n];
  for (let i = 0; i < 26; i++) {
    state.particles.push({
      u: (k.x0 + k.x1) / 2, v: 0, du: (Math.random() - 0.5) * 3, dv: -Math.random() * 1.6,
      life: 1, color: i % 3 ? [255, 255, 255] : [120, 255, 160],
    });
  }
}

const NAMES = { en: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], de: ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'] };

function draw(ctx, W, H, now) {
  const white = state.white || state.picking; // picking keys needs the light on, to see what it reaches
  ctx.fillStyle = white ? '#fff' : '#000'; // black = the beamer adds no light
  ctx.fillRect(0, 0, W, H);
  if (white) return;
  const map = makeMapper(W, H);
  if (state.calibrating) return drawCalibration(ctx, map, W, H, now);

  // the picture reaches the wall late, so draw slightly ahead, but never past a note we still wait for
  let T = state.t + (state.playing ? opt.lag * opt.speed : 0);
  const due = state.groups[state.gi];
  if (opt.wait && due && due.hit.size < due.pitches.size) T = Math.min(T, due.t);
  const speed = RUN / (opt.fall * opt.speed); // key lengths per song second
  const visible = state.notes.filter(n => shown(n) && n.t + n.d > T - 0.05 && (n.t - T) * speed < RUN);
  visible.sort((a, b) => KEYS[a.n].black - KEYS[b.n].black);
  const original = fx.id === 'original';
  if (!original) fx.paint(ctx, W, H, map, visible.filter(n => lit(n.n)), T, speed, now);

  ctx.lineWidth = Math.max(1, W / 1400);
  ctx.strokeStyle = original ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)';
  for (let n = 24; n <= 108; n += 12) { // faint guide at every C
    path(ctx, [map(KEYS[n].x0, -RUN), map(KEYS[n].x0, 0)]);
    ctx.stroke();
  }
  path(ctx, [map(0, 0), map(52, 0)]);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();

  for (const note of visible) {
    if (!lit(note.n)) continue;
    const k = KEYS[note.n], color = fx.color(note.n, note.h);
    const gap = Math.min(0.07, note.d * 0.2);
    const bottom = Math.min(0, -(note.t - T) * speed);
    const top = Math.max(-RUN, -(note.t + note.d - gap - T) * speed);
    if (original && top < bottom) {
      const inset = k.black ? 0.02 : 0.09;
      const quad = [map(k.x0 + inset, top), map(k.x1 - inset, top), map(k.x1 - inset, bottom), map(k.x0 + inset, bottom)];
      const from = map((k.x0 + k.x1) / 2, top), to = map((k.x0 + k.x1) / 2, bottom);
      const grad = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
      const shade = k.black ? color.map(c => Math.round(c * 0.6)) : color;
      grad.addColorStop(0, rgba(shade, 0.45));
      grad.addColorStop(1, rgba(shade, 1));
      ctx.save();
      ctx.shadowColor = rgba(color, 0.9);
      ctx.shadowBlur = W / 90;
      ctx.lineJoin = 'round';
      path(ctx, quad);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = k.black ? '#fff' : rgba(color, 1);
      ctx.lineWidth = Math.max(1.5, W / 700);
      ctx.stroke();
      ctx.restore();
      path(ctx, [quad[3], quad[2]]); // bright leading edge
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(2, W / 450);
      ctx.stroke();
    }

    const wait = note.t - T;
    if (wait > 0.045 && wait < 0.7 * opt.speed) { // key warms up just before it is due
      const a = 1 - wait / (0.7 * opt.speed);
      path(ctx, keyShape(map, note.n));
      ctx.strokeStyle = rgba(color, a);
      ctx.lineWidth = Math.max(2, W / 450);
      ctx.stroke();
      fillKey(ctx, map, note.n, color, a * 0.25);
    } else if (wait <= 0.045 && T < note.t + note.d - gap) { // press it: solid colour
      const pulse = state.waiting && practised(note) ? 0.93 + 0.07 * Math.sin(now / 130) : 1;
      fillKey(ctx, map, note.n, color, pulse);
    }
  }

  // notes on keys the light cannot reach: name them at that edge, falling like the others
  const outside = new Map();
  for (const note of visible) {
    if (lit(note.n)) continue;
    const below = note.n < cal.lo, id = `${below}:${note.t}`;
    if (!outside.has(id)) outside.set(id, { below, t: note.t, h: note.h, names: [] });
    outside.get(id).names.push(keyName(note.n));
  }
  ctx.font = `700 ${Math.max(11, W / 55)}px system-ui`;
  for (const m of outside.values()) {
    const v = Math.max(-RUN + 0.3, Math.min(-0.1, -(m.t - T) * speed));
    const [x, y] = map(m.below ? KEYS[cal.lo].x0 + 0.2 : KEYS[cal.hi].x1 - 0.2, v);
    ctx.textAlign = m.below ? 'left' : 'right';
    ctx.fillStyle = rgba(fx.color(m.below ? cal.lo : cal.hi, m.h), 1);
    ctx.fillText(m.below ? `\u25c0 ${m.names.join(' ')}` : `${m.names.join(' ')} \u25b6`, x, y);
  }

  for (const [n, h] of state.held) {
    if (!lit(n)) continue;
    const color = h.ok === false ? [255, 40, 60] : h.ok ? [90, 255, 140] : [255, 255, 255];
    fillKey(ctx, map, n, color, 0.9);
  }

  for (const p of state.particles) {
    const [x, y] = map(p.u, p.v);
    ctx.fillStyle = rgba(p.color, p.life);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, W / 420) * (0.5 + p.life), 0, Math.PI * 2);
    ctx.fill();
  }

  const names = NAMES[$('names').value];
  if (names) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.max(8, W / 110)}px system-ui`;
    for (const note of visible) {
      if (!lit(note.n) || note.t - T > opt.fall * opt.speed * 0.5 || T > note.t + note.d) continue;
      const k = KEYS[note.n];
      const [x, y] = map((k.x0 + k.x1) / 2, k.black ? 0.45 : 0.85);
      ctx.fillText(names[note.n % 12], x, y);
    }
  }
}

function drawCalibration(ctx, map, W, H, now) {
  ctx.lineWidth = Math.max(1, W / 900);
  for (let n = cal.lo; n <= cal.hi; n++) {
    path(ctx, keyShape(map, n));
    ctx.strokeStyle = KEYS[n].black ? '#28dcff' : '#fff';
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd23f';
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.max(9, W / 100)}px system-ui`;
  for (let n = 24; n <= 108; n += 12) {
    if (n < cal.lo || n > cal.hi) continue;
    const [x, y] = map((KEYS[n].x0 + KEYS[n].x1) / 2, 0.88);
    ctx.fillText('C' + (n / 12 - 1), x, y);
    path(ctx, [map(KEYS[n].x0, -RUN), map(KEYS[n].x0, 0)]);
    ctx.strokeStyle = 'rgba(255,210,63,0.5)';
    ctx.stroke();
  }
  if (state.key) fillKey(ctx, map, state.key, [255, 210, 63], 0.6 + 0.3 * Math.sin(now / 150));
  [...cal.c, ...cal.top].forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p[0] * W, p[1] * H, W / 75, 0, Math.PI * 2);
    ctx.fillStyle = state.handle === i ? '#ffd23f' : '#ff3d7f';
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.fillText(String(i + 1), p[0] * W, p[1] * H + W / 260);
  });
}

// ---------- calibration input, shared by preview and beamer window ----------
const handlePoint = i => (i < 4 ? cal.c[i] : cal.top[i - 4]);

function bindPointer(canvas) {
  let drag = null;
  const at = e => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    return canvas !== preview && $('flip').checked ? [1 - x, 1 - y] : [x, y]; // the beamer picture is turned
  };
  canvas.addEventListener('pointerdown', e => {
    const p = at(e), aspect = canvas.height / canvas.width;
    if (!state.calibrating) return;
    let best = -1, dist = 0.025;
    for (let i = 0; i < 6; i++) {
      const q = handlePoint(i), d = Math.hypot(p[0] - q[0], (p[1] - q[1]) * aspect);
      if (d < dist) { best = i; dist = d; }
    }
    state.handle = best >= 0 ? best : null;
    state.key = null;
    drag = { i: best, last: p };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = at(e), dx = p[0] - drag.last[0], dy = p[1] - drag.last[1];
    const moving = drag.i >= 0 ? [handlePoint(drag.i)] : [...cal.c, ...cal.top];
    const limit = (d, i) => Math.max(0.01 - Math.min(...moving.map(q => q[i])), Math.min(d, 0.99 - Math.max(...moving.map(q => q[i]))));
    const mx = limit(dx, 0), my = limit(dy, 1);
    for (const q of moving) { q[0] += mx; q[1] += my; }
    cal.moved = true;
    drag.last = p;
  });
  const stop = () => { if (drag) saveCal(); drag = null; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
}

function onKey(e) {
  if (['INPUT', 'SELECT'].includes(e.target.tagName) && e.key !== 'Escape') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ' && (e.target.tagName === 'BUTTON' || e.target.id === 'fileBtn')) return; // the focused button takes it
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (e.key === 'c' || e.key === 'C') toggleCalibration();
  else if (e.key === 'w' || e.key === 'W') toggleWhite();
  else if (e.key === 's' || e.key === 'S') fx.next(e.shiftKey ? -1 : 1);
  else if (e.key === 'Escape') { if (state.calibrating) toggleCalibration(); else showSettings(false); }
  else if (e.key === ' ') setPlaying(!state.playing);
  else if (e.key === 'r' || e.key === 'R') seek(-opt.fall * opt.speed);
  else if (arrows && state.calibrating) {
    const k = e.shiftKey ? 8 : 1;
    if (state.key) {
      cal.nudge[state.key] = (cal.nudge[state.key] || 0) + arrows[0] * 0.03 * k;
    } else if (state.handle !== null) {
      const q = handlePoint(state.handle);
      q[0] = inPicture(q[0] + arrows[0] * k / 1152);
      q[1] = inPicture(q[1] + arrows[1] * k / 810);
      cal.moved = true;
    }
    saveCal();
  } else return;
  e.preventDefault();
}

function toggleWhite() {
  state.white = !state.white;
  $('white').checked = state.white;
}

function toggleCalibration() {
  state.calibrating = !state.calibrating;
  if (state.calibrating) setPlaying(false);
  state.handle = state.key = state.picking = null;
  state.held.clear();
  rangeUi();
  document.body.classList.toggle('calibrating', state.calibrating);
  $('help').hidden = !state.calibrating;
  showSettings(false);
}
// the right side shows one thing at a time: practice, settings or lining up
function showSettings(on) {
  $('settings').hidden = !on;
  $('panel').hidden = on || state.calibrating;
  $('settingsBtn').hidden = state.calibrating;
  $('settingsBtn').setAttribute('aria-expanded', on);
  $('settingsBtn').classList.toggle('on', on);
}

// ---------- which keys the light reaches ----------
function setRange(lo, hi) {
  if (hi <= lo) return rangeUi();
  if (cal.moved) keepInPlace(lo, hi);
  else {
    // not lined up yet: handles near the picture's sides, ready to be dragged onto the two keys
    cal.c[0][0] = cal.c[3][0] = cal.top[0][0] = 0.03;
    cal.c[1][0] = cal.c[2][0] = cal.top[1][0] = 0.97;
  }
  cal.lo = lo; cal.hi = hi;
  saveCal();
  rangeUi();
}
// Move the handles to the new end keys using the current alignment, so every key stays where it is.
function keepInPlace(lo, hi) {
  const map = homography(cal.c), u0 = KEYS[cal.lo].x0, u1 = KEYS[cal.hi].x1;
  const xa = (KEYS[lo].x0 - u0) / (u1 - u0), xb = (KEYS[hi].x1 - u0) / (u1 - u0);
  const [a, b] = cal.c, [tl, tr] = cal.top, dx = b[0] - a[0], dy = b[1] - a[1];
  const top = x => {
    const p = map(x, 0), f = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
    return [tl[0] + (tr[0] - tl[0]) * f, tl[1] + (tr[1] - tl[1]) * f].map(inPicture);
  };
  const corners = [map(xa, 0), map(xb, 0), map(xb, 1), map(xa, 1)].map(p => p.map(inPicture));
  cal.top = [top(xa), top(xb)];
  cal.c = corners;
}
function pickKey(n) {
  if (state.picking === 'lo') {
    state.pickedLo = KEYS[n].black ? n + 1 : n;
    state.picking = 'hi';
    rangeUi();
    return;
  }
  const hi = KEYS[n].black ? n - 1 : n;
  if (hi <= state.pickedLo) return;
  state.picking = null;
  setRange(state.pickedLo, hi);
}
function rangeUi() {
  $('lo').value = cal.lo;
  $('hi').value = cal.hi;
  $('pickHint').textContent = state.picking === 'lo' ? 'Now press the LOWEST key that is fully in the light.'
    : state.picking === 'hi' ? `Lowest: ${keyName(state.pickedLo)}. Now press the HIGHEST key that is fully in the light.` : '';
}

// ---------- beamer window ----------
let beamer = null, beamerCanvas = null;
let beamerBlocked = false;
function beamerUi() {
  const open = beamer && !beamer.closed, full = open && !!beamer.document.fullscreenElement;
  const text = full ? 'Beamer is on' : open ? 'Make beamer full screen' : beamerBlocked ? 'Click again to open' : 'Open on beamer';
  const b = $('openBeamer');
  if (b.textContent === text) return;
  b.textContent = text;
  b.classList.toggle('live', full);
  b.classList.toggle('primary', !full);
}
async function openBeamer() {
  // already open: hand this click to the beamer window so it may go full screen
  if (beamer && !beamer.closed && !beamer.document.fullscreenElement) {
    beamer.postMessage('fullscreen', { targetOrigin: location.origin, delegate: 'fullscreen' });
    return;
  }
  let screen2 = null;
  try {
    if (window.getScreenDetails) screen2 = (await window.getScreenDetails()).screens.find(s => !s.isPrimary);
  } catch { /* permission refused: open a normal window */ }
  const where = screen2
    ? `left=${screen2.availLeft},top=${screen2.availTop},width=${screen2.availWidth},height=${screen2.availHeight}`
    : 'width=1152,height=810';
  beamer = window.open('', 'keyrain-beamer', 'popup,' + where);
  // Chrome can swallow the first click while it asks for permission; say so on the button instead of a blocking dialog
  beamerBlocked = !beamer;
  if (!beamer) return;
  const doc = beamer.document;
  doc.title = 'Key Rain (beamer)';
  doc.body.style.cssText = 'margin:0;background:#000;overflow:hidden;cursor:crosshair';
  doc.body.innerHTML = '<canvas style="display:block;width:100vw;height:100vh;touch-action:none"></canvas>' +
    '<div style="position:fixed;top:10px;left:0;right:0;text-align:center;color:#888;font:14px system-ui;pointer-events:none">Click once for full screen</div>';
  beamerCanvas = doc.querySelector('canvas');
  const hint = doc.querySelector('div');
  bindPointer(beamerCanvas);
  beamerCanvas.addEventListener('click', () => doc.documentElement.requestFullscreen?.());
  doc.addEventListener('fullscreenchange', () => { hint.hidden = !!doc.fullscreenElement; });
  beamer.addEventListener('keydown', onKey);
  beamer.addEventListener('message', () => doc.documentElement.requestFullscreen().catch(() => {}));
  startLoop();
}
addEventListener('beforeunload', () => { silence(); speaker?.send([0xb0, 20, 0]); beamer?.close(); });

// ---------- main loop: runs on the beamer window's frames so it stays smooth when this tab is hidden ----------
let generation = 0, last = performance.now();
function startLoop() {
  const mine = ++generation;
  const host = () => (beamer && !beamer.closed ? beamer : window);
  const frame = () => {
    if (mine !== generation) return;
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    step(dt);
    for (const p of state.particles) { p.u += p.du * dt; p.v += p.dv * dt; p.dv += 1.8 * dt; p.life -= dt * 1.4; }
    state.particles = state.particles.filter(p => p.life > 0);
    fx.update(dt);
    render(now);
    host().requestAnimationFrame(frame);
  };
  host().requestAnimationFrame(frame);
}
setInterval(() => { if (performance.now() - last > 500) startLoop(); }, 500);

function fit(canvas, w, h) {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return canvas.getContext('2d');
}

const keyName = n => NAMES[$('names').value === 'de' ? 'de' : 'en'][n % 12] + (Math.floor(n / 12) - 1);
function drawLive() {
  const el = $('live'), W = Math.round(el.clientWidth * devicePixelRatio), H = Math.round(el.clientHeight * devicePixelRatio);
  const ctx = fit(el, W, H), flat = (u, v) => [u * W / 52, v * H];
  ctx.clearRect(0, 0, W, H);
  for (const black of [false, true]) {
    for (let n = 21; n <= 108; n++) {
      if (KEYS[n].black !== black) continue;
      path(ctx, keyShape(flat, n));
      ctx.fillStyle = state.held.has(n) ? '#3dff8b' : black ? '#16181d' : '#e9e9ec';
      ctx.fill();
      ctx.strokeStyle = '#555';
      ctx.stroke();
    }
  }
  if (state.last === null) return;
  const held = [...state.held.keys()].sort((a, b) => a - b).map(keyName).join('  ');
  put('liveText', held || 'Last key ' + keyName(state.last));
}

const preview = $('preview');
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function render(now) {
  const live = beamer && !beamer.closed && beamerCanvas;
  // In full screen the picture is pinned to the screen, not the window: a browser banner that appears
  // at the top (Chrome shows one while an extension controls the tab) covers it instead of moving it.
  const full = live && beamer.document.fullscreenElement;
  const bw = !live ? 1152 : full ? beamer.screen.width : beamer.innerWidth;
  const bh = !live ? 810 : full ? beamer.screen.height : beamer.innerHeight;
  if (live) {
    Object.assign(beamerCanvas.style, { position: 'fixed', left: '0', bottom: '0', width: bw + 'px', height: bh + 'px' });
    const dpr = beamer.devicePixelRatio || 1;
    // only the beamer picture is turned; the preview stays the way you see the keys
    beamerCanvas.style.transform = beamer.document.querySelector('div').style.transform = $('flip').checked ? 'rotate(180deg)' : '';
    draw(fit(beamerCanvas, Math.round(bw * dpr), Math.round(bh * dpr)), beamerCanvas.width, beamerCanvas.height, now);
  }
  const w = Math.round(preview.clientWidth * devicePixelRatio) || 800;
  const h = Math.round(w * bh / bw), ctx = fit(preview, w, h);
  if (live) ctx.drawImage(beamerCanvas, 0, 0, w, h); // draw once, show twice
  else draw(ctx, w, h, now);
  drawLive();

  const t = Math.max(0, state.t);
const clock = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  put('time', `${clock(Math.min(t, state.end))} / ${clock(state.end)}`);
  if (document.activeElement !== $('seek')) $('seek').value = Math.round(t / (state.end || 1) * 1000);
  put('title', state.title);
  const score = typeof CLASSICAL === 'object' && CLASSICAL[state.title];
  $('title').title = score ? `Score: ${score.by}, Mutopia Project, ${score.licence}` : '';
  const due = state.waiting && state.groups[state.gi];
  put('now', due ? 'Press ' + [...due.pitches].sort((a, b) => a - b).map(keyName).join(' + ') : '');
  put('score', state.hits + state.wrong ? `${state.hits} right · ${state.wrong} wrong` : '');
  beamerUi();
}

// ---------- controls ----------
function updateLoopUi() {
  const { loopA: a, loopB: b, end } = state;
  $('loop').textContent = a === null ? 'Repeat a part' : b === null ? 'Set the end here' : 'Stop repeating';
  $('loop').classList.toggle('on', a !== null);
  $('loopMark').hidden = a === null;
  if (a !== null) Object.assign($('loopMark').style, { left: a / end * 100 + '%', width: Math.max(0.6, ((b ?? a) - a) / end * 100) + '%' });
}
function labels() {
  $('speedOut').textContent = $('speed').value + ' %';
  $('fallOut').textContent = $('fall').value + ' s';
  $('lagOut').textContent = $('lag').value + ' ms';
  $('volumeOut').textContent = $('volume').value + ' %';
  $('powerOut').textContent = $('power').value + ' %';
  $('volumeRow').hidden = $('out').value === 'off';
  $('waitRow').hidden = $('hands').value === 'none';
  document.querySelectorAll('select[data-segments]').forEach(s => s.showChoice?.());
}

// show a short menu as a row of buttons; the menu itself stays the one place that holds the choice
function segments(select) {
  const row = document.createElement('div'), hint = document.createElement('small');
  row.className = 'segments';
  row.setAttribute('role', 'radiogroup');
  row.setAttribute('aria-label', select.closest('section').querySelector('h2').textContent);
  const pick = o => { select.value = o.value; select.dispatchEvent(new Event('input')); };
  const buttons = [...select.options].map((o, i, all) => {
    const b = document.createElement('button');
    b.textContent = o.text;
    b.setAttribute('role', 'radio');
    b.onclick = () => { if (select.value !== o.value) pick(o); };
    b.onkeydown = e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      const k = (i + d + all.length) % all.length;
      pick(all[k]); buttons[k].focus();
    };
    row.append(b);
    return b;
  });
  select.showChoice = () => {
    buttons.forEach((b, i) => { const on = select.options[i].selected; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
    hint.textContent = select.selectedOptions[0].dataset.hint ?? '';
  };
  select.hidden = true;
  select.after(row, hint);
}
document.querySelectorAll('select[data-segments]').forEach(segments);

function songMenu() {
  $('song').replaceChildren();
  const listed = Object.values(GROUPS).flat(), more = Object.keys(SONGS).filter(n => !listed.includes(n));
  for (const [label, names] of [['Your files', more], ...Object.entries(GROUPS)]) {
    if (!names.length) continue;
    const g = document.createElement('optgroup');
    g.label = label;
    for (const name of names) g.append(new Option(name, name));
    $('song').append(g);
  }
}
songMenu();
const lastSong = localStorage.getItem('keyrain.song');
$('song').value = SONGS[lastSong] ? lastSong : 'Ode to Joy (Beethoven)';
for (const id of ['speed', 'fall', 'lag', 'hands', 'names', 'wait', 'flip', 'power', 'shuffle', 'volume', 'out']) {
  const el = $(id), prop = el.type === 'checkbox' ? 'checked' : 'value';
  const stored = localStorage.getItem('keyrain.' + id);
  if (stored !== null) el[prop] = prop === 'checked' ? stored === 'true' : stored;
  el.addEventListener('input', () => {
    if (id === 'out') for (const on of state.autoOn) for (const p of [midiOut, speaker]) p?.send([0x80, on.n, 0]);
    localStorage.setItem('keyrain.' + id, el[prop]);
    labels();
    if (id === 'out' || id === 'volume') setSpeaker();
    if (['hands', 'wait'].includes(id)) { buildGroups(); seek(state.t); }
  });
}
$('song').onchange = () => { localStorage.setItem('keyrain.song', $('song').value); setPlaying(false); load(SONGS[$('song').value](), $('song').value); };
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    const notes = parseMidi(await file.arrayBuffer()), name = file.name.replace(/\.midi?$/i, '');
    SONGS[name] = () => notes; // stays in the song menu until the page is closed
    songMenu();
    $('song').value = name;
    setPlaying(false);
    load(notes, name);
  } catch (err) { alert(err.message); }
  $('file').value = '';
};
$('play').onclick = () => { if (state.calibrating) toggleCalibration(); setPlaying(!state.playing); };
$('restart').onclick = () => seek(-opt.fall * opt.speed);
$('seek').oninput = () => seek($('seek').value / 1000 * state.end);
$('seek').onchange = () => $('seek').blur();
$('loop').onclick = () => {
  if (state.loopA === null) state.loopA = Math.max(0, state.t);
  else if (state.loopB !== null) state.loopA = state.loopB = null;
  else if (state.t > state.loopA + 0.5) state.loopB = state.t;
  updateLoopUi();
};
$('settingsBtn').onclick = () => showSettings($('settings').hidden);
$('settingsClose').onclick = () => showSettings(false);
$('calDone').onclick = toggleCalibration;
$('fileBtn').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } };
// after using a slider or menu with the mouse, the space bar should play again
addEventListener('pointerup', () => { if (document.activeElement?.type === 'range' || document.activeElement?.type === 'checkbox') setTimeout(() => document.activeElement?.blur()); });
document.querySelectorAll('select').forEach(el => el.addEventListener('change', () => el.blur()));
$('calibrate').onclick = toggleCalibration;
$('white').onchange = toggleWhite;
$('resetCal').onclick = () => { cal = defaultCal(); saveCal(); rangeUi(); };
$('pickRange').onclick = () => { state.picking = state.picking ? null : 'lo'; rangeUi(); };
for (const id of ['lo', 'hi']) {
  for (let n = 21; n <= 108; n++) if (!KEYS[n].black) $(id).add(new Option(keyName(n), n));
  $(id).onchange = () => { state.picking = null; setRange(+$('lo').value, +$('hi').value); $(id).blur(); };
}
rangeUi();
$('openBeamer').onclick = openBeamer;
document.querySelectorAll('button').forEach(b => b.addEventListener('click', e => { if (e.detail) b.blur(); }));
addEventListener('keydown', onKey);

for (const [id, st] of Object.entries(STYLES)) {
  const b = document.createElement('button');
  b.dataset.id = id;
  b.style.backgroundImage = `url(looks/${id}.webp)`; // a real frame of the look
  b.append(Object.assign(document.createElement('span'), { textContent: st.name }));
  b.onclick = e => { fx.set(id); if (e.detail) b.blur(); };
  $('styles').append(b);
}
fx.set(STYLES[localStorage.getItem('keyrain.style')] ? localStorage.getItem('keyrain.style') : 'inferno');
labels();
bindPointer(preview);
load(SONGS[$('song').value](), $('song').value);
initMidi();
startLoop();

window.keyRain = { state, noteOn, noteOff }; // handy for testing without a piano
