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
// Everyone starts with all 88 keys across the picture. A private my-setup.js can hold a position of your own (see the README).
const SETUP = typeof MY_SETUP === 'object' ? MY_SETUP : {};
function defaultCal() {
  return structuredClone(SETUP.cal ?? {
    c: [[0.03, 0.72], [0.97, 0.72], [0.97, 0.95], [0.03, 0.95]], // key corners: back-left, back-right, front-right, front-left
    top: [[0.03, 0.06], [0.97, 0.06]],                           // where notes appear
    nudge: {},                                                   // MIDI note -> horizontal correction in white keys
    lo: 21, hi: 108,                                             // first and last white key the light reaches
    moved: false,                                                // handles have been placed by hand
  });
}
let cal = defaultCal();
try { cal = Object.assign(cal, JSON.parse(localStorage.getItem('keyrain.cal') || '{}')); } catch { /* keep defaults */ }
const saveCal = () => localStorage.setItem('keyrain.cal', JSON.stringify(cal));
// Handles may lie outside the picture, for keys the light only just reaches. While lining up, the Mac shows this much
// around the picture (as a share of its size), which is also how far they can be dragged; arrow keys go further.
const MARGIN = 0.15;
const reach = v => Math.min(3, Math.max(-2, v)); // only against losing a handle altogether
for (const p of [...cal.c, ...cal.top]) { p[0] = reach(p[0]); p[1] = reach(p[1]); }
const seen = (p, room) => p.map(v => Math.min(0.99 + room, Math.max(0.01 - room, v))); // where a far-away handle is drawn and grabbed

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
  handle: null, key: null, // calibration selection
  free: false,            // free play: no song, the light follows the player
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
  learn.stop();
  learn.fresh();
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
  learn.stop();
  state.pedal = notes.pedal ?? [];
  state.notes = notes.slice().sort((a, b) => a.t - b.t);
  state.end = Math.max(...state.notes.map(n => n.t + n.d));
  state.title = title;
  takes.ui();
  random.song(state.notes, state.end);
  state.loopA = state.loopB = null;
  updateLoopUi();
  buildGroups();
  metro.load(notes, title);
  seek(metro.lead());
}

function seek(t) {
  silence();
  state.t = t;
  state.waiting = false;
  state.gi = state.groups.findIndex(g => g.t >= t - 1e-6);
  if (state.gi < 0) state.gi = state.groups.length;
  state.groups.forEach(g => { g.hit.clear(); g.done = false; g.wrong = g.late = 0; score.forget(g); });
  learn.first = state.gi;
  state.pedalIdx = state.pedal.findIndex(p => p[0] >= t);
  if (state.pedalIdx < 0) state.pedalIdx = state.pedal.length;
  state.autoIdx = state.notes.findIndex(n => n.t >= t);
  if (state.autoIdx < 0) state.autoIdx = state.notes.length;
  if (t <= 0 && !learn.drill) { state.hits = state.wrong = 0; learn.fresh(); }
  metro.reset();
}

function setPlaying(on) {
  if (on) metro.wake();
  if (on && state.t >= state.end) seek(metro.lead());
  // switched on before the first note: start early enough for the count-in
  else if (on && !state.playing && metro.on && metro.start !== null && state.t < 0 && state.loopA === null && !learn.drill && metro.lead() < state.t) seek(metro.lead());
  state.playing = on;
  metro.reset();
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
      if (g.hit.size < g.pitches.size) { t = g.t; state.waiting = true; g.held = (g.held || 0) + dt - (t - state.t > 0 ? (g.t - state.t) / opt.speed : 0); learn.waited(g, dt, state.gi); break; }
      learn.passed(state.gi++, true);
    }
  } else {
    while (state.gi < state.groups.length && state.groups[state.gi].t < t - 0.3 * opt.speed) { const g = state.groups[state.gi]; learn.passed(state.gi++, g.hit.size >= g.pitches.size); }
  }
  state.t = t;

  // while the song waits for a key, the other hand's note of that same moment waits too, so both sound together
  const upTo = state.waiting ? t - 0.04 : t;
  for (; state.autoIdx < state.notes.length && state.notes[state.autoIdx].t <= upTo; state.autoIdx++) {
    const note = state.notes[state.autoIdx];
    if (autoPlayed(note)) sound(note);
  }
  if (opt.auto === 'all') for (; state.pedalIdx < state.pedal.length && state.pedal[state.pedalIdx][0] <= t; state.pedalIdx++) { const v = state.pedal[state.pedalIdx][1]; state.pedalOn = v > 0; state.pedalTo = [...new Set([...(v ? [] : state.pedalTo ?? []), ...receivers()])]; send([0xb0, 64, v], state.pedalTo); }
  for (const on of state.autoOn) {
    if (t >= on.off) { send([0x80, on.n, 0], on.to); state.autoOn.delete(on); }
  }

  if (state.loopB !== null && t >= state.loopB) { if (!learn.looped()) seek((state.loopA ?? 0) - 1); }
  else if (t > state.end + 1) { setPlaying(false); learn.finished(); takes.restore(); fx.finale(); }
}

// ---------- MIDI ----------
let midiOut = null;
// Sound: "off" = the piano itself plays the song (headphones); otherwise the little program "Key Rain Sound" plays
// a piano on the chosen speaker. It hears the piano's keys directly, so there is no detour.
// "system" follows the Mac's own sound menu; "dev:<name>" is one device from the list the program sends.
const OUTPUTS = { off: 0, mac: 1, beamer: 2, system: 3 };
const PIANOS = { // name, and how it is tuned as standard
  'Steinway grand': {}, 'Soft Steinway': { room: 14 }, 'Bright Steinway': {}, 'Steinway in a concert hall': { room: 34 },
  'Honky-tonk': { room: 6 }, 'Electric piano': { room: 12 },
};
const TUNE = { pitch: 440, bright: 0, room: 10, touch: 0 };
let tunings = {};
try { tunings = JSON.parse(localStorage.getItem('keyrain.tunings')) || {}; } catch { /* standard */ }
const tuningOf = p => ({ ...TUNE, ...PIANOS[p], ...tunings[p] });
let speaker = null, speakerState = null, devices = [];
// A recording always goes back into the piano too, whatever the sound is set to.
const receivers = () => { const main = $('out').value !== 'off' && speaker ? speaker : midiOut; return [...new Set([main, takes.list[state.title] ? midiOut : null])].filter(Boolean); };
function send(bytes, to = receivers()) {
  // next to a wireless speaker the piano waits for as long as that one lags, so both sound together
  const late = to.includes(speaker) ? (speakerState?.delay ?? 0) * 20 : 0;
  for (const p of to) p === midiOut && late >= 60 ? p.send(bytes, performance.now() + late) : p.send(bytes);
}
const outputNumber = out => OUTPUTS[out] ?? devices.find(d => 'dev:' + d.name === out)?.slot;
function setPiano() {
  if (!speaker) return;
  const p = $('piano').value, t = tuningOf(p);
  for (const [k, v] of [[21, Object.keys(PIANOS).indexOf(p)], [23, 64 + t.bright * 6], [24, t.room], [25, 64 + t.touch * 9], [26, (t.pitch - 430) * 2]]) speaker.send([0xb0, k, Math.round(v)]);
}
function setSpeaker() {
  if (speaker) {
    setPiano();
    speaker.send([0xb0, 7, Math.round($('volume').value * 1.27)]);
    speaker.send([0xb0, 20, outputNumber($('out').value) ?? 0]); // a device that is not there: silent until it comes back
  }
  speakerNote();
}
function speakerNote() {
  const out = $('out').value, number = outputNumber(out), late = (speakerState?.delay ?? 0) * 20;
  $('outNote').textContent = out === 'off' ? '' : !speaker ? 'The sound program is not running. Open Key Rain with its “Start Key Rain” file.'
    : number === undefined ? 'Not connected. It plays as soon as it is back.'
    : speakerState?.missing ? (out === 'beamer' ? 'Beamer speaker not found. Is the beamer connected?' : 'Speaker not found.')
    : speakerState?.on !== number ? 'Starting…'
    : speakerState.noSteinway ? 'The Steinway recordings are missing on this Mac. Install GarageBand from the App Store and open it once.'
    : late >= 60 ? `Wireless: you hear the piano about ${(late / 1000).toFixed(1)} s late.` : '';
}
function outputMenu() {
  const el = $('out'), want = el.value || localStorage.getItem('keyrain.out') || 'off';
  const own = kind => devices.find(d => d.kind === kind)?.name;
  const beamerName = devices.find(d => d.kind === 2 && !/apple tv|wimius/i.test(d.name))?.name; // by cable it has its own name
  const list = [['off', 'Piano only (its own sound)'], ['system', 'Same as the Mac’s sound menu'], ['mac', own(1) ?? 'Mac speaker'],
    ...devices.filter(d => d.kind > 2).map(d => ['dev:' + d.name, d.name]), ['beamer', beamerName ? `Beamer (${beamerName})` : 'Beamer']];
  if (!list.some(([v]) => v === want)) list.push([want, want.replace(/^dev:/, '') + ' (not connected)']);
  el.replaceChildren(...list.map(([v, text]) => new Option(text, v)));
  el.value = want;
}
let incoming = null;
function fromSpeaker({ data: [s, n, v] }) {
  if ((s & 0xf0) !== 0xb0) return;
  const now = speakerState ??= {}, d = incoming?.at(-1);
  if (n === 21) now.missing = v === 1;
  else if (n === 22) now.delay = v;
  else if (n === 28) now.noSteinway = v === 1;
  else if (n === 20) now.on = v;
  else if (n === 110) { incoming = []; return; }
  else if (n === 111) { incoming?.push({ slot: v, bytes: [] }); return; }
  else if (n === 112) { if (d) d.kind = v; return; }
  else if (n === 113) { d?.bytes.push(v << 4); return; }
  else if (n === 114) { if (d) d.bytes[d.bytes.length - 1] |= v; return; }
  else if (n === 116 && incoming) {
    const before = outputNumber($('out').value);
    devices = incoming.map(x => ({ slot: x.slot, kind: x.kind, name: new TextDecoder().decode(new Uint8Array(x.bytes)) }));
    incoming = null;
    outputMenu();
    if (outputNumber($('out').value) !== before) setSpeaker();
  } else return;
  speakerNote();
}
function sound(note) {
  const v = note.v ?? 80;
  fx.hit(note.n, note.h, v, null);
  const to = receivers(); // let go of the key where it was pressed, even if the song or the sound changes meanwhile
  send([0x90, note.n, v], to);
  state.autoOn.add({ n: note.n, to, off: note.t + note.d * 0.95 });
}
function silence() {
  for (const on of state.autoOn) send([0x80, on.n, 0], on.to);
  state.autoOn.clear();
  if (state.pedalOn) { state.pedalOn = false; send([0xb0, 64, 0], state.pedalTo); }
}

function noteOn(n, vel = 90) {
  if (!KEYS[n]) return;
  state.received++;
  state.last = n;
  if (state.picking) return pickKey(n);
  if (phone.step === 'press') return phonePressed(n);
  if (state.calibrating) { state.key = n; state.handle = null; state.held.set(n, { ok: true }); return; }
  takes.on(n, vel);
  if (state.free) { state.held.set(n, { ok: null, v: vel }); free.on(n, vel); fx.hit(n, fx.hand(n), vel, null); return; }
  let ok = null;
  if (state.playing && opt.wait) {
    const g = state.groups[state.gi];
    if (g && g.t - state.t <= 0.35 && g.pitches.has(n)) {
      if (!g.done && !g.rolled) for (const k of g.hit) if (!state.held.has(k)) g.hit.delete(k);
      if (!g.hit.has(n)) score.press(g, n);
      g.hit.add(n);
      g.done = g.done || g.hit.size === g.pitches.size; // complete: letting go is fine from here on
      ok = true;
    } else ok = false;
  } else if (state.playing && opt.auto !== 'all') {
    // the player hears the song as the picture shows it, so judge against the displayed time
    const now = state.t + score.since() * opt.speed, far = x => Math.abs(x.t - now);
    const g = state.groups.filter(x => far(x) < 0.3 * opt.speed && x.pitches.has(n) && !x.hit.has(n)).sort((a, b) => far(a) - far(b))[0];
    if (g) { score.press(g, n); g.hit.add(n); }
    ok = !!g;
  }
  // pressing along with a note that plays itself is not a mistake
  if (ok === false && (!lit(n) || state.notes.some(x => x.n === n && !practised(x) && Math.abs(x.t - state.t) < 0.4))) ok = null;
  state.held.set(n, { ok });
  if (ok === true) { state.hits++; }
  const written = ok && state.notes.find(x => x.n === n && Math.abs(x.t - state.t) < 0.4);
  fx.hit(n, written ? written.h : fx.hand(n), vel, ok);
  if (ok === false) { state.wrong++; const g = state.groups[state.gi]; if (g) g.wrong = (g.wrong || 0) + 1; else score.stray(); }
}
const noteOff = n => { state.held.delete(n); takes.off(n); if (state.free) free.off(n); };
const pedal = v => { free.pedal = v >= 32; takes.pedal(v); };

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
      if (found?.id !== speaker?.id) { speaker = found; speakerState = null; speaker?.send([0xb0, 19, 0]); setSpeaker(); }
      for (const input of inputs) {
        input.onmidimessage = ({ data: [s, n, v] }) => {
          const kind = s & 0xf0;
          if (kind === 0x90 && v > 0) noteOn(n, v);
          else if (kind === 0x80 || kind === 0x90) noteOff(n);
          else if (kind === 0xb0 && n === 64) return pedal(v);
          else return;
          showNow();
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


const NAMES = { en: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], de: ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'] };

const SOFT = Array.from({ length: 12 }, (_, i) => [0.028 * (1 - i / 12), 0.018 + 0.006 * i]); // widths and strengths of the glow in Original
function draw(ctx, W, H, now) {
  const white = state.white || state.picking; // picking keys needs the light on, to see what it reaches
  ctx.fillStyle = white ? '#fff' : '#000'; // black = the beamer adds no light
  ctx.fillRect(0, 0, W, H);
  if (white) return;
  if (phone.step === 'look') return drawDotPicture(ctx, W, H);
  const map = makeMapper(W, H);
  if (state.calibrating) return drawCalibration(ctx, map, W, H, now);

  // the picture reaches the wall late, so draw slightly ahead, but never past a note we still wait for
  const isFree = state.free;
  let T = isFree ? 0 : state.t + (state.playing ? opt.lag * opt.speed : 0);
  const due = state.groups[state.gi];
  if (!isFree && opt.wait && due && due.hit.size < due.pitches.size) T = Math.min(T, due.t);
  const speed = RUN / (isFree ? opt.fall : opt.fall * opt.speed); // key lengths per song second
  const visible = isFree ? free.bars(now).map(b => ({ n: b.n, h: b.h, t: b.lo, d: b.hi - b.lo, seed: b.from | 0, c: b.c, up: true })) : state.notes.filter(n => shown(n) && n.t + n.d > T - 0.05 && (n.t - T) * speed < RUN);
  visible.sort((a, b) => KEYS[a.n].black - KEYS[b.n].black);
  const original = fx.id === 'original'; edges.read();
  if (original) { if (fx.from) fx.backdrop(ctx, W, H, map); } else fx.paint(ctx, W, H, map, visible.filter(n => lit(n.n)), T, speed, now);

  ctx.lineWidth = Math.max(1, W / 1400);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let n = 24; n <= 108; n += 12) { // faint guide at every C
    path(ctx, [map(KEYS[n].x0, -RUN), map(KEYS[n].x0, 0)]);
    ctx.stroke();
  }
  path(ctx, [map(0, 0), map(52, 0)]);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();
  metro.draw(ctx, map, W, T, speed);

  for (const note of visible) {
    if (!lit(note.n)) continue;
    const k = KEYS[note.n], color = note.c ?? fx.color(note.n, note.h);
    const gap = Math.min(0.07, note.d * 0.2);
    const bottom = Math.min(0, -(note.t - T) * speed);
    const top = Math.max(-RUN, -(note.t + note.d - gap - T) * speed);
    if (original && top < bottom) {
      const inset = k.black ? 0.02 : 0.09;
      const end = Math.min(top, bottom - 0.13), quad = [map(k.x0 + inset, end), map(k.x1 - inset, end), map(k.x1 - inset, bottom), map(k.x0 + inset, bottom)];
      path(ctx, quad); // one flat colour and nothing else: the calm look for learning
      ctx.lineJoin = 'round';
      if (EDGE_KINDS[edges.kind]) { // only if an edge was chosen in the settings
        const form = edges.of('original'), edge = edges.color(form, { c: color });
        for (const [w, a] of SOFT) if (form.glow * edges.glow) { ctx.strokeStyle = rgba(edge, Math.min(1, a * form.glow * edges.glow)); ctx.lineWidth = W * w; ctx.stroke(); }
        ctx.strokeStyle = rgba(edge, 1); ctx.lineWidth = W / 1000 * form.w * edges.w; if (form.w * edges.w) ctx.stroke();
      } else if (k.black) { ctx.strokeStyle = rgba(color, 1); ctx.lineWidth = Math.max(2, W / 480); ctx.stroke(); }
      ctx.fillStyle = rgba(k.black ? color.map(c => Math.round(c * 0.5)) : color, 1);
      ctx.fill();
      path(ctx, [quad[3], quad[2]]); // white edge: this end reaches the key first
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(2, W / 600);
      ctx.stroke();
    }

    if (isFree) continue;
    const wait = note.t - T;
    if (wait > 0.045 && wait < 0.7 * opt.speed) { // key warms up just before it is due
      const a = 1 - wait / (0.7 * opt.speed);
      path(ctx, keyShape(map, note.n));
      ctx.strokeStyle = rgba(color, a);
      ctx.lineWidth = Math.max(2, W / 450);
      ctx.stroke();
      fillKey(ctx, map, note.n, color, a * 0.25);
    } else if (wait <= 0.045 && T < note.t + note.d - gap) { // press it: solid colour
      const pulse = !original && state.waiting && practised(note) ? 0.93 + 0.07 * Math.sin(now / 130) : 1;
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
    const color = h.ok === false ? [255, 40, 60] : h.ok ? [90, 255, 140] : isFree ? mixc(fx.color(n, fx.hand(n)), WHITE, 0.25) : [255, 255, 255];
    fillKey(ctx, map, n, color, isFree ? 0.35 + 0.6 * h.v / 127 : 0.9);
  }

  const names = NAMES[$('names').value];
  if (names && !isFree) {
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
  fx.drawBanner(ctx, map, W);
  if (isFree) free.drawChord(ctx, map, W, now);
}

function drawCalibration(ctx, map, W, H, now) {
  const room = ctx.canvas === preview ? MARGIN : 0;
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
  if (phone.step === 'press') return fillKey(ctx, map, phone.key, [80, 255, 140], 0.75 + 0.25 * Math.sin(now / 200));
  if (state.key) fillKey(ctx, map, state.key, [255, 210, 63], 0.6 + 0.3 * Math.sin(now / 150));
  [...cal.c, ...cal.top].forEach((p, i) => {
    ctx.beginPath();
    const [x, y] = seen(p, room), color = state.handle === i ? '#ffd23f' : '#ff3d7f', away = x !== p[0] || y !== p[1];
    ctx.arc(x * W, y * H, W / 75, 0, Math.PI * 2);
    ctx.fillStyle = away ? '#000' : color; // a ring: the real point is further out
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = away ? color : '#000';
    ctx.fillText(String(i + 1), x * W, y * H + W / 260);
  });
}

// ---------- calibration input, shared by preview and beamer window ----------
const handlePoint = i => (i < 4 ? cal.c[i] : cal.top[i - 4]);

function bindPointer(canvas) {
  let drag = null;
  const at = e => {
    const r = canvas.getBoundingClientRect();
    let x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (canvas === preview && state.calibrating) [x, y] = [x, y].map(v => v * (1 + 2 * MARGIN) - MARGIN);
    return canvas !== preview && $('flip').checked ? [1 - x, 1 - y] : [x, y]; // the beamer picture is turned
  };
  canvas.addEventListener('pointerdown', e => {
    const p = at(e), aspect = canvas.height / canvas.width;
    if (!state.calibrating) return;
    let best = -1, dist = 0.025;
    for (let i = 0; i < 6; i++) {
      const q = seen(handlePoint(i), canvas === preview ? MARGIN : 0), d = Math.hypot(p[0] - q[0], (p[1] - q[1]) * aspect);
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
    if (drag.i >= 0) moving[0].splice(0, 2, ...seen(moving[0], canvas === preview ? MARGIN : 0)); // a far-away point comes to the ring you grab
    const limit = (d, i) => { // up to the margin; whatever is already further out can still come back
      const v = moving.map(q => q[i]), low = Math.min(0, -MARGIN - Math.min(...v)), high = Math.max(0, 1 + MARGIN - Math.max(...v));
      return Math.max(low, Math.min(d, high));
    };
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
  else if (e.key === 'f' || e.key === 'F') { if (!e.repeat) toggleFull(e.view); }
  else if (e.key === 's' || e.key === 'S') fx.next(e.shiftKey ? -1 : 1);
  else if (e.key === 'Escape') { if (state.calibrating) toggleCalibration(); else showSettings(false); }
  else if (e.key === ' ') { if (!state.free) setPlaying(!state.playing); }
  else if (e.key === 'm' || e.key === 'M') { if (!e.repeat) $('metro').click(); }
  else if (e.key === 'r' || e.key === 'R') $('restart').click();
  else if (arrows && state.calibrating) {
    const k = e.shiftKey ? 8 : 1;
    if (state.key) {
      cal.nudge[state.key] = (cal.nudge[state.key] || 0) + arrows[0] * 0.03 * k;
    } else if (state.handle !== null) {
      const q = handlePoint(state.handle);
      q[0] = reach(q[0] + arrows[0] * k / 1152);
      q[1] = reach(q[1] + arrows[1] * k / 810);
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
  if (state.calibrating) phoneStop();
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

// ---------- lining up with the phone's camera ----------
// The beamer shows dots, the phone (the same address, opened on a phone) finds them and the keys, and sends where the keys are.
// They talk through link.php on a web space of your own: the one this page is on, or the one named in my-setup.js.
// Without either there is no phone part, and Key Rain contacts nobody.
const LOCAL = location.protocol !== 'https:' || /^(localhost|127\.|\[::1\])/.test(location.hostname);
const ONLINE = LOCAL ? SETUP.link ?? '' : new URL('.', location.href).href;
const ROOM = typeof LINK_KEY === 'string' ? LINK_KEY : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const phone = { step: null, turn: 0, session: 0, level: 1, seen: 0, found: null, key: 0, octave: 0, before: null };
let dotPicture = null;
function drawDotPicture(ctx, W, H) {
  if (!dotPicture || dotPicture.width !== W || dotPicture.height !== H || dotPicture.level !== phone.level) { dotPicture = document.createElement('canvas'); dotPicture.width = W; dotPicture.height = H; dotPicture.level = phone.level; Detect.drawDots(dotPicture.getContext('2d'), W, H, phone.level); }
  ctx.drawImage(dotPicture, 0, 0);
}
const beamerAspect = () => (beamer && !beamer.closed && beamerCanvas ? beamerCanvas.height / beamerCanvas.width : 0);
const phoneSay = note => fetch(`${ONLINE}link.php?room=${ROOM}&who=mac`, { method: 'POST', body: JSON.stringify({ aspect: beamerAspect(), session: phone.session, level: phone.level, for: phone.seen, ...note }) }).then(r => { if (!r.ok) throw new Error('link'); });
function phoneUi(text, warn = false) {
  const on = !!phone.step;
  $('phoneStart').hidden = on; $('phoneBox').hidden = !on; $('byHand').hidden = on;
  $('phoneQr').hidden = phone.step !== 'look' || phone.seen > 0; // once the phone is there, its code is done
  $('phoneText').textContent = text ?? ''; $('phoneText').classList.toggle('warn', warn);
  $('phoneOctaves').hidden = !phone.found || phone.step === 'look'; $('phoneRight').hidden = phone.step !== 'press';
  $('phoneUndo').hidden = !phone.before || on;
}
async function phoneStart() {
  if (!beamerAspect()) { $('phoneHint').textContent = 'First click “Open on beamer” at the top.'; return; }
  $('phoneHint').textContent = '';
  if (state.white) toggleWhite();
  state.picking = null; rangeUi();
  Object.assign(phone, { step: 'look', session: Date.now(), level: 1, seen: 0, found: null, before: null });
  const mine = ++phone.turn, url = ONLINE + (typeof LINK_KEY === 'string' ? '' : `?r=${ROOM}`), code = qrCode(url), n = code.length + 8, c = $('phoneQr'), g = c.getContext('2d');
  c.width = c.height = n * 8; g.fillStyle = '#fff'; g.fillRect(0, 0, n * 8, n * 8); g.fillStyle = '#000';
  code.forEach((row, y) => row.forEach((v, x) => { if (v) g.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8); }));
  phoneUi(phone.remote ? 'Point your phone at the keys.' : `Open ${new URL(ONLINE).host + new URL(ONLINE).pathname.replace(/\/$/, '')} on your phone, or scan this, and point the phone at the keys.`);
  let told = 0;
  while (mine === phone.turn && phone.step) {
    const start = Date.now();
    try {
      if (!beamerAspect()) { phoneStop('The beamer picture was closed.'); return; }
      if (Date.now() - told > 8000) { told = Date.now(); await phoneSay({ step: phone.step }); } // still here
      const note = await (await fetch(`${ONLINE}link.php?room=${ROOM}&who=phone`, { cache: 'no-store' })).json();
      if (mine !== phone.turn) return;
      if (note && note.session === phone.session && number(note.at, phone.seen + 1, 1e15)) {
        phone.seen = note.at;
        if (note.quad) phoneFound(note);
        else if (phone.step === 'look') { if (number(note.level, 0.2, 1)) phone.level = note.level; phoneUi(note.level < 1 ? 'Your phone is looking. The beamer light is turned down, because the camera saw too much glare.' : 'Your phone is looking at the keys…'); await phoneSay({ step: 'look' }); told = Date.now(); }
      }
    } catch { if (mine === phone.turn && phone.step === 'look') $('phoneText').textContent = `No connection to ${new URL(ONLINE).host}. Trying again…`; told = 0; }
    await new Promise(r => setTimeout(r, Math.max(60, (phone.seen ? 220 : 600) - (Date.now() - start))));
  }
}
function phoneStop(text) {
  if (phone.step && phone.step !== 'done') phoneSay({ step: 'off' }).catch(() => {});
  phone.turn++; phone.step = null; phoneUi(); $('phoneHint').textContent = text ?? '';
}
const number = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
// note: four corners of two octaves from some C (shares of the picture), and small sideways corrections
function calFromPhone(note, octave) {
  const turned = !!note.turned, place = Detect.fitHomography([[0, 0], [14, 0], [14, 1], [0, 1]].map((p, i) => [...p, ...note.quad[i].map(v => (turned ? 1 - v : v))]));
  const at = (u, v) => Detect.apply(place, u - 2 - 7 * octave, v), bend = new Map(note.bends.map(([k, d]) => [k + 2 + 7 * octave, d])); // key C1 starts at 2
  const inside = n => [KEYS[n].x0 + 0.2, KEYS[n].x1 - 0.2].every(u => [0.4, 0.95].every(v => { const [x, y] = at(u, v); return x > -0.004 && x < 1.004 && y > -0.02 && y < 1.02; }));
  const whites = Object.keys(KEYS).map(Number).filter(n => !KEYS[n].black && inside(n)); if (whites.length < 8) return null;
  const lo = whites[0], hi = whites.at(-1), a = KEYS[lo].x0, b = KEYS[hi].x1, nudge = {};
  for (const n of whites) { const d = [KEYS[n].x0, KEYS[n].x1].map(u => bend.get(u)).filter(v => v !== undefined); if (d.length) nudge[n] = d.reduce((x, y) => x + y, 0) / d.length; }
  const c = [at(a, 0), at(b, 0), at(b, 1), at(a, 1)]; if (c.flat().some(v => !number(v, -2, 3))) return null;
  return { c, top: [[c[0][0], 0.06], [c[1][0], 0.06]], nudge, lo, hi, moved: true };
}
function phoneFound(note) {
  const ok = Array.isArray(note.quad) && note.quad.length === 4 && note.quad.every(p => Array.isArray(p) && p.length === 2 && p.every(v => number(v, -20, 20)))
    && Array.isArray(note.bends) && note.bends.length < 100 && note.bends.every(p => Array.isArray(p) && Number.isInteger(p[0]) && number(p[1], -1, 1));
  // Every octave looks alike, so take the one nearest to the old position. Only when that is not clear, ask for a key.
  const old = cal, all = ok ? [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(octave => ({ octave, c: calFromPhone(note, octave) })).filter(x => x.c) : [];
  const width = x => x.c.hi - x.c.lo, most = Math.max(...all.map(width)), fits = all.filter(x => width(x) >= most - 2);
  if (!fits.length) { phoneSay({ step: 'failed', text: 'Too few keys are in the light.' }).catch(() => {}); return; }
  const mid = x => { const u = (KEYS[old.lo].x0 + KEYS[old.hi].x1) / 2, p = Detect.apply(calPlace(old), u, 0.9); return Math.abs(Detect.apply(Detect.invert(calPlace(x.c)), ...p)[0] - u); }; // white keys between old and new
  const best = fits.reduce((a, b) => (mid(b) < mid(a) ? b : a)), sure = old.moved && !note.turned && mid(best) < 2.6;
  phone.before = { cal: structuredClone(cal), flip: $('flip').checked };
  phone.found = note; phone.step = 'press';
  if (note.turned) { $('flip').checked = !$('flip').checked; $('flip').dispatchEvent(new Event('input')); }
  phoneOctave(best.octave);
  if (sure) phoneDone(); else phoneSay({ step: 'press' }).catch(() => {});
}
const calPlace = c => Detect.fitHomography([[KEYS[c.lo].x0, 0], [KEYS[c.hi].x1, 0], [KEYS[c.hi].x1, 1], [KEYS[c.lo].x0, 1]].map((p, i) => [...p, ...c.c[i]]));
function phoneOctave(octave) {
  const next = calFromPhone(phone.found, octave); if (!next) return false;
  phone.octave = octave; cal = next; saveCal(); rangeUi();
  let c = null; for (let n = 24; n <= 108; n += 12) if (lit(n) && (c === null || Math.abs(n - (cal.lo + cal.hi) / 2) < Math.abs(c - (cal.lo + cal.hi) / 2))) c = n;
  phone.key = c ?? cal.lo;
  if (phone.step === 'press') phoneUi('Press the glowing key on the piano. That tells Key Rain which octave it is.');
  return true;
}
function phonePressed(n) {
  const shift = (n - phone.key) / 12;
  if (!Number.isInteger(shift)) return phoneUi(`That was ${keyName(n)}. Press the key that glows green.`, true);
  if (shift && !phoneOctave(phone.octave + shift)) return phoneUi('That octave does not fit the picture. Press the key that glows green.', true);
  phoneDone();
}
function phoneDone() {
  phone.step = 'done'; phoneSay({ step: 'done' }).catch(() => {});
  phoneStop('Lined up. If the names on the keys are an octave off, use the buttons below. You can still move the points by hand.');
  if (phone.remote) { phone.remote = false; if (state.calibrating) toggleCalibration(); }
}
$('phoneStart').onclick = phoneStart;
if (!ONLINE) { $('phoneStart').hidden = true; $('phoneHint').textContent = 'Lining up with a phone needs a web space of your own. The README explains how.'; $('byHand').querySelector('h3').textContent = 'By hand'; }
if (!SETUP.cal) $('resetCal').textContent = 'Back to the start position';
$('phoneCancel').onclick = () => phoneStop();
$('phoneLower').onclick = () => phoneOctave(phone.octave - 1);
$('phoneHigher').onclick = () => phoneOctave(phone.octave + 1);
$('phoneRight').onclick = phoneDone;
$('phoneUndo').onclick = () => { cal = phone.before.cal; saveCal(); if ($('flip').checked !== phone.before.flip) { $('flip').checked = phone.before.flip; $('flip').dispatchEvent(new Event('input')); } phone.before = phone.found = null; rangeUi(); phoneUi(); $('phoneHint').textContent = 'The earlier position is back.'; };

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
    return [tl[0] + (tr[0] - tl[0]) * f, tl[1] + (tr[1] - tl[1]) * f].map(reach);
  };
  const corners = [map(xa, 0), map(xb, 0), map(xb, 1), map(xa, 1)].map(p => p.map(reach));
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
// F: in the beamer window that window, otherwise the picture on this screen
function toggleFull(where) {
  const inBeamer = beamer && !beamer.closed && where === beamer, doc = inBeamer ? beamer.document : document;
  if (doc.fullscreenElement) doc.exitFullscreen();
  else (inBeamer ? doc.documentElement : $('stage')).requestFullscreen().catch(() => {});
}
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
  beamerCanvas.getContext('2d', { alpha: false, desynchronized: true }); // straight to the screen, without waiting in the browser's queue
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
    metro.tick();
    fx.update(dt);
    fx.pace(dt);
    render(now);
    remote.tick(now);
    awake.tick(now);
    host().requestAnimationFrame(frame);
  };
  host().requestAnimationFrame(frame);
}
// A key press goes to the beamer right away instead of with the next frame. Keys of one chord share a picture.
let showing = false;
function showNow() {
  if (showing || !beamer || beamer.closed || !beamerCanvas) return;
  showing = true;
  queueMicrotask(() => { showing = false; render(performance.now(), true); });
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
let metroShown = 0;
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
const picture = document.createElement('canvas');
function render(now, beamerOnly = false) {
  const live = beamer && !beamer.closed && beamerCanvas;
  // In full screen the picture is pinned to the screen, not the window: a browser banner that appears
  // at the top (Chrome shows one while an extension controls the tab) covers it instead of moving it.
  const full = live && beamer.document.fullscreenElement;
  const bw = !live ? 1152 : full ? beamer.screen.width : beamer.innerWidth;
  const bh = !live ? 810 : full ? beamer.screen.height : beamer.innerHeight;
  if (live) {
    Object.assign(beamerCanvas.style, { position: 'fixed', left: '0', bottom: '0', width: bw + 'px', height: bh + 'px' });
    const dpr = beamer.devicePixelRatio || 1;
    // Drawn out of sight first: the beamer shows its canvas at once, so it must only ever get finished pictures.
    // Only the beamer picture is turned; the preview stays the way you see the keys.
    const W = Math.round(bw * dpr), H = Math.round(bh * dpr), turned = $('flip').checked, out = fit(beamerCanvas, W, H);
    draw(fit(picture, W, H), W, H, now);
    out.setTransform(turned ? -1 : 1, 0, 0, turned ? -1 : 1, turned ? W : 0, turned ? H : 0);
    out.drawImage(picture, 0, 0);
    beamer.document.querySelector('div').style.transform = turned ? 'rotate(180deg)' : '';
    if (beamerOnly) return;
  }
  preview.style.width = document.fullscreenElement === $('stage') ? Math.min(innerWidth, innerHeight * bw / bh) + 'px' : '';
  const w = Math.round(preview.clientWidth * devicePixelRatio) || 800;
  const h = Math.round(w * bh / bw), ctx = fit(preview, w, h);
  if (state.calibrating && !state.white && !state.picking) { // smaller, with room for points outside the picture
    const s = 1 / (1 + 2 * MARGIN);
    ctx.fillStyle = '#15181d';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(s, 0, 0, s, w * MARGIN * s, h * MARGIN * s);
    draw(ctx, w, h, now);
    ctx.strokeStyle = '#8b94a1';
    ctx.lineWidth = devicePixelRatio;
    ctx.setLineDash([6 * devicePixelRatio, 5 * devicePixelRatio]);
    ctx.strokeRect(0, 0, w, h);
    ctx.setLineDash([]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (live) ctx.drawImage(picture, 0, 0, w, h); // draw once, show twice
  else draw(ctx, w, h, now);
  drawLive();

  learn.ui();
  const t = Math.max(0, state.t);
  const clock = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  put('time', `${clock(Math.min(t, state.end))} / ${clock(state.end)}`);
  if (document.activeElement !== $('seek')) $('seek').value = Math.round(t / (state.end || 1) * 1000);
  put('title', state.free ? 'Free play' : state.title);
  const source = typeof CLASSICAL === 'object' && CLASSICAL[state.title];
  $('title').title = source ? `Sheet music: ${source.by}, Mutopia Project, ${source.licence}` : '';
  const due = state.waiting && state.groups[state.gi];
  put('now', due ? 'Press ' + [...due.pitches].sort((a, b) => a - b).map(keyName).join(' + ') : '');
  put('score', state.hits + state.wrong ? `${state.hits} right · ${state.wrong} wrong` : '');
  if (now - metroShown > 500) { metroShown = now; metro.ui(); }
  beamerUi();
}

// ---------- controls ----------
function updateLoopUi() {
  const { loopA: a, loopB: b, end } = state;
  $('loop').textContent = a === null ? 'Repeat a part' : b === null ? 'Set the end here' : 'Stop repeating';
  $('loop').classList.toggle('on', a !== null);
  if (learn.drill) $('loop').textContent = 'Stop the drill';
  $('loopMark').hidden = a === null;
  if (a !== null) Object.assign($('loopMark').style, { left: a / end * 100 + '%', width: Math.max(0.6, ((b ?? a) - a) / end * 100) + '%' });
}
function labels() {
  $('speedOut').textContent = $('speed').value + ' %';
  $('fallOut').textContent = $('fall').value + ' s';
  $('lagOut').textContent = $('lag').value + ' ms';
  $('volumeOut').textContent = $('volume').value + ' %';
  $('metroVolumeOut').textContent = $('metroVolume').value + ' %';
  $('metroBpmOut').textContent = $('metroBpm').value;
  $('powerOut').textContent = $('power').value + ' %';
  for (const id of ['edgeWidth', 'edgeGlow', 'edgeShade']) $(id + 'Out').textContent = $(id).value + ' %';
  $('edgeOwnRow').hidden = $('edgeColor').value !== 'own';
  $('soundRows').hidden = $('out').value === 'off';
  const t = tuningOf($('piano').value), signed = x => (x > 0 ? '+' : '') + x;
  for (const k in TUNE) $(k).value = t[k];
  $('pitchOut').textContent = `A = ${t.pitch} Hz`;
  $('brightOut').textContent = signed(t.bright);
  $('roomOut').textContent = t.room + ' %';
  $('touchOut').textContent = t.touch ? signed(t.touch) + (t.touch < 0 ? ' lighter' : ' heavier') : 'normal';
  $('tuneReset').disabled = !tunings[$('piano').value];
  $('waitRow').hidden = $('hands').value === 'none';
  document.body.classList.toggle('free', state.free);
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
  const mine = Object.keys(takes.list), files = more.filter(n => !takes.list[n]);
  for (const [label, names] of [['Your recordings', mine], ['Your files', files], ...Object.entries(GROUPS)]) {
    if (!names.length) continue;
    const g = document.createElement('optgroup');
    g.label = label;
    for (const name of names) g.append(new Option(name, name));
    $('song').append(g);
  }
  remote.touch();
}
takes.init();
songMenu();
function choose(name) {
  takes.restore();
  $('song').value = name;
  localStorage.setItem('keyrain.song', name);
  setPlaying(false);
  load(SONGS[name](), name);
}
for (const p in PIANOS) $('piano').add(new Option(p, p));
outputMenu();
const lastSong = localStorage.getItem('keyrain.song');
$('song').value = SONGS[lastSong] ? lastSong : 'Ode to Joy (Beethoven)';
if (SETUP.flip !== undefined) $('flip').checked = SETUP.flip;
for (const id of ['speed', 'fall', 'lag', 'hands', 'names', 'wait', 'flip', 'power', 'edgeKind', 'edgeColor', 'edgeOwn', 'edgeWidth', 'edgeGlow', 'edgeShade', 'volume', 'out', 'piano', 'metro', 'metroVolume', 'metroSound', 'metroDiv', 'metroAccent', 'metroCount', 'metroLines', 'metroBpm', 'metroBar']) {
  const el = $(id), prop = el.type === 'checkbox' ? 'checked' : 'value';
  const stored = localStorage.getItem('keyrain.' + id);
  if (stored !== null) el[prop] = prop === 'checked' ? stored === 'true' : stored;
  el.addEventListener('input', () => {
    if (id === 'out') silence();
    localStorage.setItem('keyrain.' + id, el[prop]);
    labels();
    if (id === 'out' || id === 'volume') setSpeaker();
    if (id === 'piano') setPiano();
    if (id === 'metro') metro.wake();
    if (['metro', 'metroDiv', 'metroCount'].includes(id)) metro.setup();
    else if (id === 'speed' || id.startsWith('metro')) { metro.reset(); metro.ui(); }
    if (id === 'hands') takes.before = null;
    if (id === 'speed' && learn.drill) { learn.drill.speed = +el.value; learn.drill.target = Math.max(learn.drill.target, +el.value); }
    if (['hands', 'wait'].includes(id)) { buildGroups(); seek(state.t); }
  });
}
$('edgeReset').onclick = () => {
  for (const [id, v] of Object.entries({ edgeKind: 'look', edgeColor: 'look', edgeOwn: '#ffffff', edgeWidth: 100, edgeGlow: 100, edgeShade: 100 })) { $(id).value = v; localStorage.removeItem('keyrain.' + id); }
  labels();
};
function tune(change) { // every piano keeps its own tuning
  const p = $('piano').value;
  if (change) tunings[p] = { ...tunings[p], ...change }; else delete tunings[p];
  localStorage.setItem('keyrain.tunings', JSON.stringify(tunings));
  labels();
  setPiano();
}
for (const k in TUNE) $(k).oninput = () => tune({ [k]: +$(k).value });
$('tuneReset').onclick = () => tune(null);
$('metroMove').onclick = () => metro.move();
$('song').onchange = () => choose($('song').value);
$('mode').addEventListener('input', () => setFree($('mode').value === 'free'));
$('drill').onclick = () => { if (learn.drill) { learn.stop(); setPlaying(false); } else learn.start(); };
$('record').onclick = () => { if (takes.now) takes.stop(); else takes.start(); };
$('replay').onclick = () => takes.replay();
$('takeName').onchange = () => takes.rename($('takeName').value);
$('takeDelete').onclick = () => { if (takes.sure) takes.remove(); else { takes.sure = true; $('takeDelete').textContent = 'Really delete? Click again'; } };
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
$('full').onclick = () => toggleFull(window);
let still = 0;
$('stage').addEventListener('pointermove', () => { $('stage').classList.remove('idle'); clearTimeout(still); still = setTimeout(() => $('stage').classList.add('idle'), 2000); });
$('restart').onclick = () => { learn.stop(); seek(metro.lead()); };
$('seek').oninput = () => { learn.stop(); seek($('seek').value / 1000 * state.end); };
$('seek').onchange = () => $('seek').blur();
$('loop').onclick = () => {
  if (learn.drill) { learn.stop(); setPlaying(false); return; }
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

// from calm to extreme
const LEVELS = ['', 'Calm', 'Lively', 'Flashy', 'Extreme'];
let group = 0;
function lookButton(id, name) {
  const b = document.createElement('button');
  b.dataset.id = id;
  if (id === 'random') b.title = 'Changes by itself: in a song where the melody or rhythm changes, otherwise after a while';
  b.style.backgroundImage = `url(looks/${id}.webp?v=17)`; // a real frame of the look
  b.append(Object.assign(document.createElement('span'), { textContent: name }));
  b.onclick = e => { fx.set(id); if (e.detail) b.blur(); };
  $('styles').append(b);
}
for (const [id, st] of Object.entries(STYLES)) {
  const level = Math.floor(st.wild);
  if (level !== group) { group = level; $('styles').append(Object.assign(document.createElement('h3'), { textContent: LEVELS[level] })); }
  lookButton(id, st.name);
  if (id === 'original') lookButton('random', 'Random');
}
fx.set(STYLES[localStorage.getItem('keyrain.style')] || localStorage.getItem('keyrain.style') === 'random' ? localStorage.getItem('keyrain.style') : 'inferno');
labels();
bindPointer(preview);
load(SONGS[$('song').value](), $('song').value);
initMidi();
startLoop();

window.keyRain = { state, noteOn, noteOff, pedal, learn, takes, free, fx, remote, score, metro }; // handy for testing without a piano
