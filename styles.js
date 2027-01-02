'use strict';
// Visual styles. Everything here is drawn above the back edge of the keys; the keys themselves are lit by app.js.
//
// Local frame: x runs 0..1000 along the back edge of the lit keys, y = 0 is that edge and negative y goes up the wall,
// so notes are plain upright rectangles here and always fall at a right angle to the keys.

// ---------- background shaders ----------
// H is a scrolling record of which keys sounded: hist(x, age) = colour played at x, `age` seconds ago.
const GLSL_HEAD = `
precision highp float;
varying vec2 v;
uniform vec4 B;            // left, right, top (up is positive here), height where notes start
uniform float t, head, flash, kick;   // kick: 0..1, swells with every key press
uniform sampler2D H, G, wT, dT;   // wT: water surface, dT: ink
uniform vec3 mask;               // looks change into each other: how far, which way, on or off
uniform vec3 cR, cL;
float h1(float n){ return fract(sin(mod(n, 997.)) * 43758.5453); }
float h2(vec2 p){ p = mod(p, 289.); p = fract(p * vec2(.12334, .45621)); p += dot(p, p + 45.32); return fract(p.x * p.y * 95.43); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*ns(p); p = p*2.03 + 17.; a *= .5; } return s; }
vec3 hist(float x, float age){ age = max(age, 0.);
  return texture2D(H, vec2(x/1000., (head - .5 - age*50.)/256.)).rgb * smoothstep(4.9, 3.9, age); }
vec3 soft(float x, float age, float w){ vec3 s = vec3(0.); for (int i = -4; i <= 4; i++) { float k = float(i)/2.; s += hist(x + k*w, age)*exp(-k*k*.9); } return s*.27; }
float wh(vec2 q){ return texture2D(wT, q).r; }                       // water: x along the keys, y away from them, 0..1
vec2 wn(vec2 q){ vec2 e = vec2(1./320., 1./160.); return vec2(wh(q + vec2(e.x, 0.)) - wh(q - vec2(e.x, 0.)), wh(q + vec2(0., e.y)) - wh(q - vec2(0., e.y))); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float top3(vec3 c){ return max(c.r, max(c.g, c.b)); }
`;
const GLSL_MAIN = `
void main(){ vec2 p = vec2(mix(B.x, B.y, v.x), v.y*B.z); vec3 c = max(scene(p, p.y/B.w), 0.); c *= 1. + .3*kick; c /= 1. + .22*max(top3(c) - .6, 0.);
  float a = 1.; if (mask.z > .5) { // a soft edge sweeps through, glowing faintly
    float y = p.y/B.w, x = (p.x - 500.)/B.w, n = (fbm(vec2(x, y)*3.4 + t*.25) - .47)*.55, d = mask.y < .5 ? y/1.15 : mask.y < 1.5 ? 1. - y/1.15 : mask.y < 2.5 ? length(vec2(x, y - .5))/1.25 : .5 + n*1.5;
    a = smoothstep(0., .42, mask.x*1.6 - .02 - clamp(d + n*.6, 0., 1.)); c += (cL + cR)*.5*pow(4.*a*(1. - a), 3.)*.16; }
  gl_FragColor = vec4(min(c, 1.)*a, a); }`;

const SCENES = {
  inferno: `vec3 scene(vec2 p, float y){
    float n = fbm(vec2(p.x/70., p.y/95. - t*2.2)), m = fbm(vec2(p.x/26. + 9., p.y/48. - t*3.6));
    float wx = (n-.5)*110.*smoothstep(0., .5, y) + (m-.5)*30.;
    vec3 h = hist(p.x + wx, y*.95 + m*.12) + .5*hist(p.x + wx*1.6 + 14., y*.8) + .5*hist(p.x + wx*1.6 - 14., y*.8);
    float e = top3(h); vec3 c = h/(e + .001);
    float f = clamp(e*2.*(.15 + 1.5*m) - y*.6, 0., 1.5);
    float b = smoothstep(.34, 0., y - (n-.5)*.5)*m*1.7; b *= b;
    return c*f*1.2 + vec3(1., .9, .75)*pow(f, 3.)*.5 + vec3(1., .3, .04)*b*.6 + vec3(.13, .025, 0.)*n*(1.3-y); }`,

  thunder: `vec3 scene(vec2 p, float y){
    float c = fbm(vec2(p.x/170. + t*.05, p.y/80. - t*.03)); c *= fbm(vec2(p.x/60. - t*.09, p.y/45. + 3.))*2.2;
    float band = smoothstep(.25, 1., y);
    vec3 h = 2.*soft(p.x + (c-.4)*60., .03, 26.) + 2.6*soft(p.x + (c-.4)*160., .08, 85.);
    float r = h2(vec2(floor(p.x/4.), floor((p.y + t*760.)/60.)));
    float drop = step(.955, r)*smoothstep(1., 0., fract((p.y + t*760.)/60.));
    return vec3(.12, .15, .32)*c*(.25 + band)*1.5 + h*c*(.15 + band)*1.3 + vec3(.55, .65, 1.)*flash*c*band*1.4 + vec3(.3, .42, .75)*drop*.35; }`,

  hyperspace: `vec3 scene(vec2 p, float y){
    vec2 q = vec2(p.x - 500., p.y - B.w*.85)/380.; float r = length(q), a = 1.7*log(r + .12) + t*.07;
    q = mat2(cos(a), -sin(a), sin(a), cos(a))*q;
    float n = fbm(q*2.6 + 4.), m = fbm(q*5.5 - t*.05);
    vec3 col = cL*pow(n, 2.5)*1.1 + cR*pow(m, 3.)*1.2 + vec3(1., .85, .95)*.014/(r*r + .03);
    col *= smoothstep(2.1, .2, r);
    vec3 h = hist(p.x + (n-.5)*90.*y, y*1.1);
    return col*.75 + h*(.25 + 1.3*m)*(1.1 - y*.7); }`,

  deepsea: `vec3 scene(vec2 p, float y){
    float a = 1. - abs(2.*ns(p/62. + vec2(t*.35, -t*.2)) - 1.), b = 1. - abs(2.*ns(p/45. - vec2(t*.28, t*.16)) - 1.);
    float k = pow(a*b, 4.), ray = pow(ns(vec2(p.x/48. + t*.18, t*.12))*ns(vec2(p.x/19. - t*.1, 7.)), 1.5)*smoothstep(-.1, 1.1, y);
    float n = fbm(vec2(p.x/60., p.y/60. - t*.6));
    vec3 h = hist(p.x + sin(p.y/42. - t*2.4)*16.*y + (n-.5)*70.*y, y*2.3);
    return mix(vec3(0., .055, .13), vec3(0., .16, .22), y)*.8 + vec3(.15, .75, .85)*(k*.55 + ray*.7) + h*(.3 + 1.2*n)*1.1; }`,

  synthwave: `vec3 scene(vec2 p, float y){
    vec2 s = vec2(p.x - 500., p.y - B.w*.68); float R0 = B.w*.40, d = length(s), q = (s.y + R0)/(2.*R0);
    float cut = step(fract(p.y/(B.w*.075) + t*.22), mix(.25, 1.25, q));
    vec3 sun = mix(vec3(1., .08, .5), vec3(1., .78, .15), q)*smoothstep(R0, R0-3., d)*cut;
    float halo = exp(-max(d - R0, 0.)/70.);
    float gx = smoothstep(.055, 0., abs(fract(p.x/54.05) - .5)), gy = smoothstep(.07, 0., abs(fract(p.y/44. + t*1.1) - .5));
    vec3 h = hist(p.x, y*.7) + .5*hist(p.x-27., y*.7) + .5*hist(p.x+27., y*.7);
    float g = max(gx, gy);
    return sun*.62 + vec3(.55, .05, .5)*halo*.28 + vec3(.32, .08, .75)*g*(1.05 - y*.6)*.8 + h*(g*1.5 + .22); }`,

  coderain: `vec3 scene(vec2 p, float y){
    vec2 cs = vec2(17., 21.), cell = floor(p/cs), f = fract(p/cs);
    float sp = mix(5., 14., h1(cell.x*1.7 + 3.)), q = fract((cell.y + floor(t*sp) + floor(h1(cell.x*3.1)*40.))/27.);
    float id = floor(h2(vec2(cell.x, cell.y + floor(t*2.5 + h1(cell.x + cell.y*7.)*9.)*13.))*64.);
    float g = texture2D(G, (vec2(mod(id, 8.), floor(id/8.)) + f)/8.).r;
    float b = pow(1. - q, 3.5), hd = step(q, .036);
    vec3 h = hist((cell.x + .5)*cs.x, y*.8);
    return g*(vec3(.0, .75, .6)*b*.75 + vec3(.7, 1., .95)*hd*.8 + h*2.1) + h*.12 + vec3(0., .035, .03); }`,

  aurora: `vec3 scene(vec2 p, float y){
    float w = (fbm(vec2(p.x/260. + t*.07, y*1.1 - t*.13)) - .5)*300.*y;
    float ray = .3 + 2.2*ns(vec2((p.x+w)/12., t*.5))*ns(vec2((p.x+w)/41. + 5., t*.3));
    vec3 h = hist(p.x + w, y*1.9) + .6*hist(p.x + w - 20., y*1.9 + .05) + .6*hist(p.x + w + 20., y*1.9 + .05);
    vec3 col = h*ray*(1.25 - y*.55);
    for (int i = 0; i < 2; i++) { float k = float(i);
      float base = .38 + k*.26 + .11*sin(p.x/(170. + k*70.) + t*(.35 + k*.12) + k*2.) + .07*sin(p.x/63. - t*.5 + k);
      float d = y - base, c = smoothstep(-.02, .05, d)*exp(-max(d, 0.)*(4.2 - k));
      float s = .3 + 1.5*ns(vec2(p.x/9. + w*.03 + k*31., t*.6));
      col += mix(vec3(.05, .95, .5), vec3(.55, .15, 1.), clamp(d*2.6 + k*.35, 0., 1.))*c*s*.42; }
    float st = h2(floor(p/3.)); col += vec3(.8, .9, 1.)*step(.9975, st)*(.35 + .35*sin(t*3. + st*9000.));
    return col + vec3(.0, .015, .045); }`,

  crystal: `vec3 scene(vec2 p, float y){
    vec2 q = p/58., i = floor(q), f = fract(q); float d1 = 9., d2 = 9.; vec2 id = i;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 o = vec2(float(a), float(b)), c = i + o;
      vec2 r = o + .5 + .42*sin(t*.5 + 6.283*vec2(h2(c), h2(c + 57.))) - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = c; } else if (d < d2) d2 = d; }
    float edge = smoothstep(.09, 0., sqrt(d2) - sqrt(d1)), sh = h2(id + 3.);
    vec3 h = hist((id.x + .5)*58. + (sh-.5)*46., y*1.2 + sh*.12);
    vec3 tint = .5 + .5*cos(6.283*(sh*.35 + p.x/1500. + t*.03 + vec3(.0, .33, .67)));
    return tint*(.05 + .10*sh*sh + edge*.20) + h*(.25 + .75*sh + edge*1.2)*(1.25 - y*.6); }`,

  fireworks: `vec3 scene(vec2 p, float y){
    float n = fbm(vec2(p.x/120. + t*.06, p.y/80. - t*.08));
    vec3 h = 5.*soft(p.x + (n-.45)*160., .45, 70.) + 4.*soft(p.x + (n-.45)*160., .7, 130.);
    float st = h2(floor(p/3.));
    return mix(vec3(.05, .02, .10), vec3(.01, .01, .05), y) + h*pow(n, 1.6)*(.2 + y)*.8 + vec3(1., .95, .8)*step(.997, st)*(.3 + .3*sin(t*2.5 + st*7000.)); }`,

  ink: `vec3 scene(vec2 p, float y){
    vec2 q = p/150.; vec2 w = vec2(fbm(q + vec2(0., -t*.22)), fbm(q + vec2(5.2, 1.3 - t*.18)));
    vec2 r = vec2(fbm(q*1.7 + 3.*w + vec2(1.7, 9.2 - t*.1)), fbm(q*1.7 + 3.*w + vec2(8.3, 2.8)));
    float g = smoothstep(0., .45, y), x = p.x + (r.x - .47)*430.*g, a = y*2.7 + (r.y - .47)*1.5*g;
    vec3 h = 2.6*soft(x, a + .02, 13.);
    vec3 col = h*(.35 + 1.9*r.x*r.x)*1.15; float v2 = pow(r.y, 3.);
    return col + mix(cL, cR, smoothstep(.35, .62, w.x))*v2*.55*(.4 + y); }`,

  arcade: `vec3 scene(vec2 p, float y){
    float s = sin(p.x/70. + t*1.1) + sin(p.y/50. - t*1.7) + sin((p.x + p.y)/95. + t*.8) + sin(length(p - vec2(500., B.w*.6))/45. - t*2.2);
    float k = floor((s*.125 + .5)*6.)/6.;
    float star = step(.985, h2(vec2(floor(p.x/9.), floor((p.y + t*70.)/9.))));
    vec3 h = hist(p.x, floor(y*22.)/22.*.6);
    return mix(vec3(.03, .0, .12), vec3(.30, .02, .42), k)*.65 + vec3(.6, .8, 1.)*star*.5 + step(.12, top3(h))*h*.85*(1. - y*.8); }`,
};

// ---------- helpers ----------
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const WHITE = [255, 255, 255], WRONG = [255, 40, 60];
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = a => a[Math.random() * a.length | 0];
const seeded = s => () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; };
const hsl = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
const GLYPHS = '♩♪♫♬♭♮♯ABCDEFGH0123456789+-*/<>=#&%?!|:~^{}[]$@♪♫♯♭♩♬∞≈∆◊○●□■▲▼';

const sprites = new Map();
function sprite(c) {
  const id = c.map(x => (x >> 3) << 3).join();
  if (!sprites.has(id)) {
    const s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, css(mixc(c, WHITE, 0.75), 1)); r.addColorStop(0.18, css(mixc(c, WHITE, 0.25), 0.75));
    r.addColorStop(0.45, css(c, 0.25)); r.addColorStop(1, css(c, 0));
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    sprites.set(id, s);
  }
  return sprites.get(id);
}
function glow(ctx, x, y, r, c, a = 1) {
  if (a <= 0.01) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(sprite(c), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function boltPoints(x0, y0, x1, y1, seed, rough) {
  const r = seeded(seed + 1);
  let pts = [[x0, y0], [x1, y1]], amp = rough;
  for (let k = 0; k < 5; k++, amp *= 0.55) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      out.push([(ax + bx) / 2 + (r() - 0.5) * amp, (ay + by) / 2 + (r() - 0.5) * amp * 0.4], pts[i]);
    }
    pts = out;
  }
  return pts;
}
function strokePts(ctx, pts, color, width) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function vgrad(ctx, y0, y1, ...stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}
const box = (ctx, q, r = 3, grow = 0) => { ctx.beginPath(); ctx.roundRect(q.x - grow, q.y - grow, q.w + 2 * grow, q.h + 2 * grow, Math.min(r, q.w / 2, q.h / 2)); };

// ---------- engine ----------
const fx = {
  id: 'original', parts: [], energy: new Map(), queue: [], streak: 0, flash: 0, kick: 0, kickShown: 0, recent: [], lastWave: -9, banners: null, lastFlash: -9, clock: 0, titleAt: -9, shuffleAt: 0,
  height: 420, wave: new Float32Array(161), waveV: new Float32Array(161), rowClock: 0,
  hist: new Uint8Array(256 * 4), gl: null, programs: {}, boost: 1,

  get style() { return STYLES[this.id]; },
  get power() { return $('power').value / 100; },

  // colour of a note: hands always stay two clearly different colour families
  color(n, h) {
    const own = this.tone(this.style, n, h), c = this.from ? mixc(this.tone(STYLES[this.from.id], n, h), own, this.mix) : own, tint = state.free && performance.now() - free.chordAt < 6000 && free.tint();
    return tint ? mixc(c, tint, 0.7) : c; // free play: the chord gives the colour
  },
  get wild() { return Math.floor(this.style.wild); },
  hand(n) { return n < 60 ? 'L' : 'R'; },

  // chosen by hand: a look, or "random"
  set(id) {
    if (id !== 'random' && !STYLES[id]) return;
    localStorage.setItem('keyrain.style', id);
    if (id === 'random') random.start(); else { random.on = false; this.banners = null; this.titleAt = this.clock; this.blend(id, 0.9); }
    document.querySelectorAll('#styles button').forEach(b => { b.classList.toggle('on', b.dataset.id === id); b.setAttribute('aria-pressed', b.dataset.id === id); });
  },
  get chosen() { return random.on ? 'random' : this.target; },
  get target() { return this.pending?.id ?? this.id; }, // the look that shows or is about to
  // one look turns into another: the backgrounds melt into each other, the notes change from the top down, the colours glide
  blend(id, seconds) {
    this.pending = null; if (id === this.id) return;
    if (this.X && this.gl && !this.programs[id]?.warm) { this.pending = { id, seconds, since: this.clock }; return; } // first get it ready, then change without a hitch
    this.from = this.X ? { id: this.id, k: 0, seconds, way: Math.random() * 4 | 0 } : null; this.id = id; this.queue = [];
    if (this.id === 'original') this.parts = [];
  },
  get mix() { const k = this.from?.k ?? 1; return k * k * (3 - 2 * k); },
  tone(st, n, h) { return st.pitch ? st.pitch(n, h) : st[h]; },
  next(d = 1) { if (random.on) return random.skip(); const ids = Object.keys(STYLES); this.set(ids[(ids.indexOf(this.target) + d + ids.length) % ids.length]); },

  x(n) { const k = KEYS[n]; return this.X ? this.X((k.x0 + k.x1) / 2) : 500; },

  // a key was struck (by you, or by the piano when it plays by itself)
  hit(n, h, vel = 90, ok = true) {
    if (!lit(n) || this.id === 'original') return;
    const hard = vel / 127, c = ok === false ? WRONG : this.color(n, h), v = state.free ? 0.3 + 1.15 * hard * hard : 0.55 + 0.6 * hard; // free play answers to the touch much more
    this.energy.set(n, { c, e: v, v });
    if (ok === false) { this.streak = 0; this.sparks(this.x(n), WRONG, 10, 120); return; }
    if (ok) { this.streak++; if (this.streak % 25 === 0) this.finale(0.8); }
    const x = this.x(n), wild = this.wild, w = v * this.boost;
    this.style.hit?.(x, c, w, n);
    if (this.style.water && this.gl) sim.drop(x / 1000, 0.03, 0.022, -0.55 * v);
    this.add({ k: 'flash', x, y: 0, r: (52 + 16 * wild) * v, c, decay: 4 });
    this.kick = Math.min(1, this.kick + 0.32 * v);
    if (wild >= 2) { // light that shoots along the edge of the keys
      for (const d of [-1, 1]) this.add({ k: 'glow', x, y: -3, vx: d * (260 + 150 * wild) * w, drag: 2.4, decay: 1.9, size: 6 + 3 * wild, c });
      if (this.style.wild !== 3.5) this.add({ k: 'column', x, y: 0, w: (6 + 3 * wild) * w, h: (0.25 + 0.17 * wild) * w, c, decay: 2.6 });
    }
    if (wild >= 3) this.sparks(x, mixc(c, WHITE, 0.35), 7 * (wild - 1), 520 * w, { g: 150, decay: 1.3 });
    if (wild >= 4 && (hard > 0.72 || ok) && this.parts.length < 900) this.add({ k: 'shock', x, r: 170 * w, c, decay: 2.3 });
    this.recent = this.recent.filter(r => this.clock - r.at < 0.08); this.recent.push({ at: this.clock, x, c });
    if (this.recent.length >= 3 && this.clock - this.lastWave > 0.35 && wild >= 2) { // a chord: one big wave
      this.lastWave = this.clock; const mid = this.recent.reduce((sum, r) => sum + r.x, 0) / this.recent.length;
      this.add({ k: 'shock', x: mid, r: (190 + 130 * wild) * w, c: mixc(c, this.recent[0].c, 0.5), decay: 1.35 });
    }
  },
  // free play: a chord was recognised
  chord(c, keys, vel) {
    if (this.id === 'original' || !this.X) return;
    const xs = keys.filter(lit).map(n => this.x(n)); if (!xs.length) return; const mid = xs.reduce((a, b) => a + b) / xs.length, v = 0.5 + 0.9 * vel / 127;
    this.add({ k: 'shock', x: mid, r: 620 * v, c, decay: 0.95 });
    for (let i = 0; i < 40 * v * this.power; i++) this.add({ k: 'glow', x: rnd(0, 1000), y: -rnd(2, 30), vy: rnd(-260, -60) * v, vx: rnd(-20, 20), drag: 0.5, decay: rnd(0.35, 0.7), size: rnd(4, 12), c: mixc(c, WHITE, rnd(0.4)) });
  },
  banner(text, seconds = 3.2) { this.banners = { text, at: this.clock, seconds }; },
  // a run of hits across the whole keyboard: every 25 right notes, and at the end of a song
  finale(seconds = 2.2) {
    if (this.id === 'original') return;
    const count = Math.round(12 * seconds) + 4;
    for (let i = 0; i < count; i++) {
      const p = i / (count - 1), right = i % 2;
      this.queue.push({ at: this.clock + p * seconds, x: 500 + (right ? 1 : -1) * p * 470, h: right ? 'R' : 'L' });
    }
  },

  add(p) { if (this.parts.length < 1800) this.parts.push({ vx: 0, vy: 0, g: 0, drag: 0, life: 1, decay: 1, ...p }); },
  sparks(x, c, count, speed, extra = {}) {
    for (let i = 0; i < count * this.power; i++) {
      const a = -Math.PI * rnd(0.12, 0.88), s = speed * rnd(0.3, 1.2);
      this.add({ k: 'spark', x, y: -2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 260, drag: 0.8, decay: rnd(0.9, 2), size: rnd(1.5, 3), c: rnd() < 0.3 ? mixc(c, WHITE, 0.6) : c, ...extra });
    }
  },

  update(dt) {
    this.clock += dt; this.dt = dt; this.frame = (this.frame || 0) + 1;
    random.tick(dt);
    if (this.pending) { const p = this.pending; this.prepare(p.id); if (this.clock - p.since > 4) this.programs[p.id].warm = true; if (this.programs[p.id].warm) this.blend(p.id, p.seconds); }
    if (this.from && (this.from.k += dt / this.from.seconds) >= 1) this.from = null;
    const now2 = [this.style, this.from && STYLES[this.from.id]];
    if (this.gl) sim.step(dt, now2.some(s => s?.water), now2.some(s => s?.ink));
    if (this.id === 'original') { this.energy.clear(); this.record(dt); return; }
    this.boost = (1 + Math.min(this.streak, 40) / 80);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.kick = Math.max(0, this.kick - dt * 1.8); this.kickShown += (this.kick - this.kickShown) * Math.min(1, dt * 7); // swells softly, never a strobe
    this.queue = this.queue.filter(q => {
      if (q.at > this.clock) return true;
      if (q.run) { q.run(); return false; }
      this.style.hit?.(q.x, this.style[q.h] || this.color(q.h === 'R' ? 76 : 48, q.h), 1.1, 60);
      return false;
    });
    const sounding = new Set([...state.held.keys(), ...[...state.autoOn].map(o => o.n)]);
    for (const [n, k] of this.energy) {
      const down = sounding.has(n), rings = !down && state.free && free.pedal && k.e > 0.06; // the pedal keeps the light ringing
      if (rings) { k.e -= k.e * dt * 0.45; if (rnd() < dt * 5) this.style.sustain?.(this.x(n), k.c, k.e * 0.6, 0.02, n); continue; }
      const goal = down ? 0.6 * k.v : 0;
      k.e += (goal - k.e) * Math.min(1, dt * (goal ? 5 : 9));
      if (!goal && k.e < 0.02) { this.energy.delete(n); continue; }
      if (goal) this.style.sustain?.(this.x(n), k.c, k.e, dt, n);
    }
    for (const p of this.parts) {
      p.vy += p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
      if (p.vr) p.rot = (p.rot || 0) + p.vr * dt;
      if (p.y > 0 && p.vy > 0) { if (p.bounce && p.vy > 40) { p.y = 0; p.vy *= -0.45; } else p.life = 0; } // keep the keys clean
      if (p.life <= 0 && p.end) p.end(p);
    }
    this.parts = this.parts.filter(p => p.life > 0);
    if (this.id === 'deepsea' || this.from?.id === 'deepsea') this.stepWave(dt);
    this.record(dt);
  },

  stepWave(dt) {
    const w = this.wave, v = this.waveV, steps = Math.max(1, Math.min(6, Math.round(dt * 240)));
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < 160; i++) v[i] += ((w[i - 1] + w[i + 1] - 2 * w[i]) * 0.22 - w[i] * 0.0012);
      for (let i = 1; i < 160; i++) { v[i] *= 0.992; w[i] += v[i]; }
    }
  },

  // ---- WebGL background ----
  initGl() {
    const canvas = document.createElement('canvas');
    const gl = ['webgl2', 'webgl'].reduce((g, kind) => g || canvas.getContext(kind, { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }), null);
    if (!gl) { this.gl = false; return; }
    this.gl = gl; this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const texture = (unit, repeatY) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeatY ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    };
    texture(1, false);
    const a = document.createElement('canvas'); a.width = a.height = 512;
    const g = a.getContext('2d'); g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff'; g.font = '600 46px Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 64; i++) g.fillText(GLYPHS[i % GLYPHS.length], (i % 8) * 64 + 32, (i >> 3) * 64 + 34);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    texture(0, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(256 * 256 * 4));
    sim.init(gl);
  },
  // starts building a look's shader in the background and warms it up, so that switching to it costs no frame
  prepare(id) {
    if (!this.gl || this.programs[id]?.warm) return; const e = this.programs[id] ?? this.build(id), gl = this.gl;
    if (this.parallel && !gl.getProgramParameter(e.p, this.parallel.COMPLETION_STATUS_KHR)) return;
    this.finish(id); if (sim.warm(STYLES[id])) return; e.warm = true; this.shade(id, 8, 8, { left: 0, right: 1000, top: 500 }, null); this.drawn = null;
  },
  build(id) {
    const gl = this.gl, p = gl.createProgram(), list = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, SIM_VERTEX], [gl.FRAGMENT_SHADER, GLSL_HEAD + (!sim.ok && SCENES[id + 'Flat'] || SCENES[id]) + GLSL_MAIN]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); list.push(s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return (this.programs[id] = { p, list });
  },
  finish(id) {
    const gl = this.gl, e = this.programs[id] ?? this.build(id); if (e.u) return e;
    if (!gl.getProgramParameter(e.p, gl.LINK_STATUS)) console.error('shader', id, ...e.list.map(s => gl.getShaderInfoLog(s)));
    gl.useProgram(e.p); e.u = {}; for (const k of ['B', 't', 'head', 'flash', 'kick', 'H', 'G', 'cR', 'cL', 'wT', 'dT', 'mask']) e.u[k] = gl.getUniformLocation(e.p, k);
    ['H', 'G', 'wT', 'dT'].forEach((k, i) => gl.uniform1i(e.u[k], i)); return e;
  },
  // write what is sounding now into the scrolling record, 50 rows a second
  record(dt) {
    if (this.gl === null) this.initGl();
    if (!this.gl || !this.X) return;
    const from = Math.floor(this.rowClock); this.rowClock += dt * 50;
    const to = Math.floor(this.rowClock); if (to === from) return;
    const row = this.hist; row.fill(0);
    for (const [n, k] of this.energy) {
      const key = KEYS[n], a = this.X(key.x0) * 0.256, b = this.X(key.x1) * 0.256;
      for (let i = Math.max(1, Math.floor(a)); i <= Math.min(254, Math.ceil(b)); i++) {
        const cover = Math.min(1, Math.max(0, Math.min(i + 1, b) - Math.max(i, a)));
        for (let j = 0; j < 3; j++) row[i * 4 + j] = Math.min(255, row[i * 4 + j] + k.c[j] * k.e * cover);
      }
    }
    const gl = this.gl; gl.activeTexture(gl.TEXTURE0);
    for (let r = Math.max(from + 1, to - 20); r <= to; r++) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r % 256, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
  },
shade(id, w, h, b, mask) {
    const gl = this.gl, { p, u } = this.finish(id), s = STYLES[id], three = c => c.map(x => x / 255);
    if (mask !== undefined && w > 8 && (gl.canvas.width !== w || gl.canvas.height !== h)) { gl.canvas.width = w; gl.canvas.height = h; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(p); sim.bind(gl);
    gl.uniform4f(u.B, b.left, b.right, b.top, this.height); gl.uniform1f(u.t, this.clock % 3600);
    gl.uniform1f(u.head, this.rowClock % 256); gl.uniform1f(u.flash, this.flash); gl.uniform1f(u.kick, this.kickShown * Math.min(1, this.power));
    gl.uniform3fv(u.cR, three(s.R)); gl.uniform3fv(u.cL, three(s.L)); gl.uniform3f(u.mask, mask?.k ?? 1, mask?.way ?? 0, mask ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
  fine: 960, // width of the background picture; goes down by itself if the computer cannot keep up
  background(ctx, b) {
    if (!this.gl) return;
    const put = (id, mask, fade = 1) => {
      const low = STYLES[id].pixels, w = low || this.fine, h = Math.max(8, Math.round(w * b.top / (b.right - b.left))), sign = `${id} ${this.frame} ${w} ${h} ${mask?.k}`;
      if (this.drawn !== sign) { this.shade(id, w, h, b, mask); this.drawn = sign; } // a key pressed between two frames reuses the picture
      ctx.imageSmoothingEnabled = !low; ctx.globalAlpha = Math.min(1, 0.85 * this.power) * fade; ctx.drawImage(this.gl.canvas, b.left, -b.top, b.right - b.left, b.top);
    };
    if (this.from) put(this.from.id, null, 1 - Math.pow(this.mix, 3)); // nothing of the old look is left at the end
    put(this.id, this.from && { k: this.mix, way: this.from.way });
    ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
  },
  // too slow for some seconds: a coarser background, so notes and keys stay instant
  pace(dt) {
    if (document.hidden || dt > 0.09) { this.slow = 0; return; }
    this.best = Math.min(dt, (this.best ?? 0.1) * 1.0004); // what this screen can do, 60 or 120 pictures a second or only 30
    this.slow = Math.max(0, (this.slow || 0) + (dt > Math.max(0.019, this.best * 1.45) ? dt : -dt * 0.7)); if (this.slow > 1.5 && this.fine > 320) { this.fine = this.fine > 640 ? 640 : this.fine > 480 ? 480 : 320; this.slow = 0; }
  },
  // extra drawings of a look; while changing, the old ones fade out and the new ones in
  extras(name, ctx, s) {
    const mine = this.style[name], old = this.from && STYLES[this.from.id][name];
    if (!this.from || mine === old) { mine?.call(this.style, ctx, s); return; }
    const W = ctx.canvas.width, H = ctx.canvas.height, l = this.layer ??= document.createElement('canvas').getContext('2d'); if (l.canvas.width !== W || l.canvas.height !== H) { l.canvas.width = W; l.canvas.height = H; }
    for (const [f, st, a] of [[old, STYLES[this.from.id], 1 - this.mix], [mine, this.style, this.mix]]) {
      if (!f) continue;
      l.setTransform(1, 0, 0, 1, 0, 0); l.globalAlpha = 1; l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, W, H); l.save(); l.setTransform(ctx.getTransform()); l.lineCap = l.lineJoin = 'round'; l.globalCompositeOperation = name === 'over' ? 'lighter' : 'source-over'; f.call(st, l, s); l.restore();
      const op = ctx.globalCompositeOperation; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = name === 'over' ? 'lighter' : 'source-over'; ctx.globalAlpha = a; ctx.drawImage(l.canvas, 0, 0); ctx.restore(); ctx.globalCompositeOperation = op;
    }
  },

  // ---- one frame ----
  space(ctx, W, H, map) {
    const f = map.frame, k = f.size / 1000;
    this.X = u => f.along(u) / k;
    this.height = f.height / k;
    const inv = ([x, y]) => { const dx = x - f.origin[0], dy = y - f.origin[1]; return [(dx * f.dir[0] + dy * f.dir[1]) / k, (dx * f.up[0] + dy * f.up[1]) / k]; };
    const corners = [[0, 0], [W, 0], [W, H], [0, H]].map(inv);
    const b = { left: Math.min(...corners.map(c => c[0])), right: Math.max(...corners.map(c => c[0])), top: Math.max(...corners.map(c => c[1])) };
    ctx.save();
    ctx.setTransform(f.dir[0] * k, f.dir[1] * k, -f.up[0] * k, -f.up[1] * k, f.origin[0], f.origin[1]);
    ctx.beginPath(); ctx.rect(b.left, -b.top, b.right - b.left, b.top); ctx.clip();
    return b;
  },
  // Original has no picture behind its notes, only the look it replaces while that fades out
  backdrop(ctx, W, H, map) { if (this.gl === null) this.initGl(); this.background(ctx, this.space(ctx, W, H, map)); this.extras('over', ctx, this.clock); ctx.restore(); },
  paint(ctx, W, H, map, notes, T, speed, now) {
    const f = map.frame, k = f.size / 1000, b = this.space(ctx, W, H, map);
    this.background(ctx, b);
    ctx.lineCap = ctx.lineJoin = 'round';
    const calm = this.wild < 3; if (!calm) this.echoes(ctx, W, H, f, k);
    ctx.globalCompositeOperation = 'lighter'; ctx.save(); this.extras('under', ctx, now / 1000); ctx.restore(); ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) if (BEHIND.has(p.k)) DRAW[p.k](ctx, p); // big shapes stay behind the notes
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const quads = []; edges.read();

    const perUnit = speed * this.height / RUN;
    for (const note of notes) {
      const key = KEYS[note.n], inset = key.black ? 0.02 : 0.09;
      const gap = Math.min(0.07, note.d * 0.2);
      const bottom = Math.min(0, -(note.t - T) * perUnit), top = Math.max(-this.height, -(note.t + note.d - gap - T) * perUnit);
      if (top >= bottom - 0.5) continue;
      const x = this.X(key.x0 + inset), w = this.X(key.x1 - inset) - x;
      const q = { x, w, y: top, h: bottom - top, bottom, mid: x + w / 2, n: note.n, black: key.black, c: note.c ?? this.color(note.n, note.h), seed: note.seed ?? (note.t * 977 + note.n * 31) | 0, up: note.up, sounding: bottom >= 0 };
      quads.push(q);
      const old = this.from && STYLES[this.from.id], st = old?.note && -bottom / this.height < 1 - 1.15 * this.mix ? old : this.style;
      q.look = st === old ? this.from.id : this.id; edges.under(ctx, q, q.look);
      ctx.save(); (st.note ? st : this.style).note(ctx, q, now / 1000); ctx.restore();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalCompositeOperation = 'lighter';
    this.extras('over', ctx, now / 1000);
    for (const p of this.parts) if (!BEHIND.has(p.k)) DRAW[p.k](ctx, p);
    ctx.globalAlpha = 1;
    this.bloom(ctx, W, H);
    ctx.globalCompositeOperation = 'source-over';

    // whatever sparkles in front, every note keeps its outline and a bright edge that says where and when to press
    ctx.lineJoin = 'round';
    for (const q of quads) {
      if (q.h < 4) continue;
      if (q.up) { ctx.fillStyle = '#fff'; ctx.fillRect(q.x, q.y, q.w, 3); continue; }
      if (!calm) { ctx.fillStyle = css(q.c, 0.72); box(ctx, q, edges.of(q.look).r); ctx.fill(); }
      edges.over(ctx, q, q.look, now / 1000, !calm);
      ctx.save(); box(ctx, q, edges.of(q.look).r); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(q.x, q.bottom - 5, q.w, 5); ctx.restore();
    }
    ctx.restore();
  },
  // the sparks of the last moments, growing upwards and fading: drawn behind the notes
  echoes(ctx, W, H, f, k) {
    const w = Math.ceil(W / 3), h = Math.ceil(H / 3);
    if (!this.echo || this.echo.canvas.width !== w || this.echo.canvas.height !== h) { const c = document.createElement('canvas'); c.width = w; c.height = h; this.echo = c.getContext('2d'); }
    const e = this.echo, cx = (f.origin[0] + f.dir[0] * f.size / 2) / 3, cy = (f.origin[1] + f.dir[1] * f.size / 2) / 3, z = 1 + 1.1 * this.dt;
    e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'copy'; e.globalAlpha = Math.exp(-this.dt * (this.wild > 3 ? 4 : 5.5));
    e.drawImage(e.canvas, cx - cx * z, cy - cy * z, w * z, h * z);
    e.globalCompositeOperation = 'lighter'; e.lineCap = e.lineJoin = 'round'; e.setTransform(f.dir[0] * k / 3, f.dir[1] * k / 3, -f.up[0] * k / 3, -f.up[1] * k / 3, f.origin[0] / 3, f.origin[1] / 3);
    for (const p of this.parts) if (p.k !== 'glyph' && p.k !== 'slice' && p.life < 0.97) DRAW[p.k](e, p);
    e.globalAlpha = 1; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(0.6, 0.34 * this.power); ctx.drawImage(e.canvas, 0, 0, W, H); ctx.restore();
  },
  // name of a look, or how the practice goes, for a moment
  drawBanner(ctx, map, W) {
    const own = this.banners && this.clock - this.banners.at < this.banners.seconds, age = this.clock - (own ? this.banners.at : this.titleAt), long = own ? this.banners.seconds : 2; if (age >= long) return;
    const text = own ? this.banners.text : this.style.name.toUpperCase(), [x, y] = map((KEYS[cal.lo].x0 + KEYS[cal.hi].x1) / 2, -RUN * 0.55), d = map.frame.dir, size = W / (own ? 30 : 24);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(d[1], d[0])); ctx.globalAlpha = Math.max(0, Math.min(1, age * 5, (long - age) * 2)); ctx.textAlign = 'center'; ctx.font = `800 ${size}px system-ui`; ctx.lineJoin = 'round'; ctx.lineWidth = size / 5; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(text, 0, 0, W * 0.8); ctx.fillStyle = '#fff'; ctx.fillText(text, 0, 0, W * 0.8); ctx.restore();
  },
  // bright areas glow: shrink the picture, square it so only highlights stay, add it back enlarged
  bloom(ctx, W, H) {
    const make = d => { const c = document.createElement('canvas'); c.width = Math.ceil(W / d); c.height = Math.ceil(H / d); return c.getContext('2d'); };
    if (!this.b1 || this.bw !== W || this.bh !== H) { this.b1 = make(4); this.b2 = make(16); this.bw = W; this.bh = H; }
    const { b1, b2 } = this, c1 = b1.canvas, c2 = b2.canvas;
    b1.globalCompositeOperation = 'copy'; b1.drawImage(ctx.canvas, 0, 0, c1.width, c1.height);
    b1.globalCompositeOperation = 'multiply'; b1.drawImage(c1, 0, 0);
    b2.globalCompositeOperation = 'copy'; b2.drawImage(c1, 0, 0, c2.width, c2.height);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.45; ctx.drawImage(c1, 0, 0, W, H);
    ctx.globalAlpha = 0.6; ctx.drawImage(c2, 0, 0, W, H);
    ctx.restore();
  },
};

// ---------- particles ----------
const BEHIND = new Set(['flake', 'beam', 'column', 'shock', 'lantern', 'star5', 'plan', 'slice', 'laser', 'mirror', 'branch', 'ray', 'ripple']);
const DRAW = {
  flash(ctx, p) { glow(ctx, p.x, p.y, p.r * (1.6 - p.life * 0.6), p.c, p.life); },
  spark(ctx, p) {
    ctx.globalAlpha = Math.min(1, p.life * 1.6); ctx.strokeStyle = css(p.c); ctx.lineWidth = p.size;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
  },
  glow(ctx, p) { glow(ctx, p.x, p.y, p.size * (p.grow ? 1 + (1 - p.life) * p.grow : 1), p.c, p.life * (p.a || 1)); },
  ring(ctx, p) {
    const r = p.r * (1 - p.life * p.life); ctx.globalAlpha = p.life; ctx.strokeStyle = css(p.c); ctx.lineWidth = 1 + 7 * p.life;
    ctx.beginPath(); ctx.arc(p.x, 0, r, Math.PI, 0); ctx.stroke();
  },
  bubble(ctx, p) {
    ctx.globalAlpha = Math.min(1, p.life * 2) * 0.9; ctx.strokeStyle = css(p.c); ctx.lineWidth = 1.4;
    const x = p.x + Math.sin(p.y / 14 + p.size) * 4;
    ctx.beginPath(); ctx.arc(x, p.y, p.size, 0, 7); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - p.size * 0.35, p.y - p.size * 0.35, p.size * 0.22, 0, 7); ctx.fill();
  },
  beam(ctx, p) {
    const w = p.w * (0.25 + 0.75 * p.life), g = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
    g.addColorStop(0, css(p.c, 0)); g.addColorStop(0.35, css(p.c, 0.55)); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(0.65, css(p.c, 0.55)); g.addColorStop(1, css(p.c, 0));
    ctx.globalAlpha = p.life * (p.a || 1); ctx.fillStyle = g; ctx.fillRect(p.x - w, -fx.height * 1.3, w * 2, fx.height * 1.3);
  },
  column(ctx, p) { // a flame of light standing on the key
    const w = p.w * (0.4 + 0.6 * p.life), h = fx.height * p.h * (1.15 - p.life * 0.4); ctx.globalAlpha = p.life; ctx.fillStyle = vgrad(ctx, -h, 0, [0, css(p.c, 0)], [0.6, css(p.c, 0.45)], [1, css(mixc(p.c, WHITE, 0.7), 0.95)]);
    ctx.beginPath(); ctx.moveTo(p.x - w, 0); ctx.quadraticCurveTo(p.x - w * 0.35, -h * 0.5, p.x, -h); ctx.quadraticCurveTo(p.x + w * 0.35, -h * 0.5, p.x + w, 0); ctx.fill();
  },
  shard(ctx, p) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0); ctx.scale(Math.cos(p.rot * 1.7) || 0.1, 1);
    ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(p.size * 0.7, p.size * 0.6); ctx.lineTo(-p.size * 0.6, p.size * 0.35); ctx.closePath();
    ctx.fillStyle = css(p.c, 0.75); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  },
  glyph(ctx, p) {
    ctx.globalAlpha = Math.min(1, p.life * 1.4); ctx.fillStyle = css(p.c); ctx.font = `700 ${p.size}px Menlo, monospace`; ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y);
  },
  pixel(ctx, p) {
    ctx.globalAlpha = p.life > 0.35 ? 1 : 0.5; ctx.fillStyle = css(p.c);
    ctx.fillRect(Math.round(p.x / 5) * 5, Math.round(p.y / 5) * 5, p.size, p.size);
  },
  bolt(ctx, p) {
    const seed = p.seed + Math.floor(p.life * 9) * 131, a = p.life;
    const pts = boltPoints(p.x, 0, p.x2, p.y2, seed, p.rough);
    ctx.globalAlpha = a; strokePts(ctx, pts, css(p.c, 0.3), 14 * p.size); strokePts(ctx, pts, css(p.c, 0.85), 5 * p.size); strokePts(ctx, pts, '#fff', 2 * p.size);
    for (let i = 0; i < (p.branches || 0); i++) {
      const r = seeded(seed + i * 77 + 5), from = pts[6 + Math.floor(r() * 20)], side = r() < 0.5 ? -1 : 1;
      const fork = boltPoints(from[0], from[1], from[0] + side * (30 + r() * 80), from[1] - 30 - r() * 70, seed + i, 34);
      strokePts(ctx, fork, css(p.c, 0.7), 2.6 * p.size); strokePts(ctx, fork, 'rgba(255,255,255,0.9)', 1.1 * p.size);
    }
  },
  rocket(ctx, p) {
    glow(ctx, p.x, p.y, 13, p.c, 1); ctx.globalAlpha = 0.9; ctx.strokeStyle = css(mixc(p.c, WHITE, 0.4)); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, Math.min(0, p.y + 46)); ctx.stroke();
    if (rnd() < 0.7) fx.add({ k: 'spark', x: p.x, y: p.y, vx: rnd(-30, 30), vy: rnd(20, 90), g: 120, decay: 2.4, size: 1.6, c: [255, 210, 130] });
  },
};

// ---------- the styles ----------
const STYLES = {
  original: { name: 'Original', R: [40, 220, 255], L: [255, 150, 30] },

  inferno: {
    name: 'Inferno', R: [60, 150, 255], L: [255, 120, 15],
    note(ctx, q, s) {
      ctx.fillStyle = vgrad(ctx, q.y, q.bottom, [0, css(mixc(q.c, [0, 0, 0], 0.65))], [0.6, css(q.c)], [1, css(mixc(q.c, WHITE, 0.55))]);
      box(ctx, q, 4); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) { // flames trailing up from the leading edge
        const p = ((s * 1.5 + i / 9 + q.seed * 0.13) % 1 + 1) % 1, y = q.bottom - p * Math.min(q.h + 34, 105);
        glow(ctx, q.mid + Math.sin(s * 9 + i * 2.1 + q.seed) * q.w * 0.36, y, (1 - p) * q.w * 0.95 + 4, q.c, (1 - p) * 0.8);
      }
      if (rnd() < fx.dt * 9 * fx.power) fx.add({ k: 'glow', x: q.mid + rnd(-8, 8), y: q.y, vx: rnd(-18, 18), vy: rnd(-70, -25), decay: 1.3, size: rnd(3, 6), c: q.c });
    },
    hit(x, c, v) {
      for (let i = 0; i < 52 * v * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-11, 11), y: -3, vx: rnd(-120, 120), vy: rnd(-620, -90) * v, drag: 1.5, decay: rnd(0.8, 1.8), size: rnd(5, 17), c });
      fx.sparks(x, mixc(c, [255, 220, 140], 0.5), 18, 380 * v, { g: 120 });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 45) fx.add({ k: 'glow', x: x + rnd(-10, 10), y: -2, vx: rnd(-20, 20), vy: rnd(-260, -110), drag: 0.8, decay: 1.7, size: rnd(6, 15), c }); },
  },

  thunder: {
    name: 'Thunder', R: [90, 190, 255], L: [205, 95, 255],
    note(ctx, q, s) {
      ctx.fillStyle = vgrad(ctx, q.y, q.bottom, [0, css(q.c, 0.25)], [1, css(q.c, 0.85)]); box(ctx, q, 3); ctx.fill();
      ctx.strokeStyle = css(mixc(q.c, WHITE, 0.35)); ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.rect(q.x, q.y, q.w, q.h); ctx.clip();
      const pts = boltPoints(q.mid, q.bottom, q.mid, q.y, q.seed + Math.floor(s * 14) * 37, q.w * 1.5);
      strokePts(ctx, pts, css(mixc(q.c, WHITE, 0.5), 0.6), 5); strokePts(ctx, pts, '#fff', 1.8);
    },
    hit(x, c, v) {
      fx.add({ k: 'bolt', x, x2: x + rnd(-70, 70), y2: -fx.height * 1.15, c, decay: 2.6, seed: rnd(1e6) | 0, rough: 130, size: 1.25 * v, branches: 5 });
      for (const d of [-1, 1]) fx.add({ k: 'bolt', x, x2: x + d * rnd(90, 260), y2: -rnd(0.35, 0.8) * fx.height, c, decay: 3.4, seed: rnd(1e6) | 0, rough: 90, size: 0.55 * v, branches: 1 });
      fx.sparks(x, c, 22, 420 * v);
      if (fx.clock - fx.lastFlash > 0.5) { fx.flash = 0.6 * Math.min(1, fx.power); fx.lastFlash = fx.clock; } // gentle sky glow, never a strobe
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 7) fx.add({ k: 'bolt', x, x2: x + rnd(-50, 50), y2: -rnd(0.3, 0.75) * fx.height, c, decay: 5, seed: rnd(1e6) | 0, rough: 70, size: 0.55 * e + 0.2, branches: 1 }); },
    over(ctx, s) { // arcs between keys held together
      const on = [...fx.energy].filter(([, k]) => k.e > 0.25).map(([n, k]) => [fx.x(n), k.c]).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < on.length; i++) {
        const [ax, c] = on[i - 1], [bx] = on[i], r = seeded(i + 1), lift = 22 + Math.min(70, (bx - ax) * 0.3);
        const mid = [(ax + bx) / 2, -lift], seed = Math.floor(s * 16) * 53 + i * 7 + r();
        for (const [a, b] of [[[ax, -4], mid], [mid, [bx, -4]]]) {
          const pts = boltPoints(a[0], a[1], b[0], b[1], seed | 0, 26);
          strokePts(ctx, pts, css(c, 0.6), 5); strokePts(ctx, pts, '#fff', 1.6);
        }
      }
    },
  },

  hyperspace: {
    name: 'Hyperspace', R: [80, 215, 255], L: [255, 80, 190],
    note(ctx, q, s) {
      ctx.fillStyle = vgrad(ctx, q.y, q.bottom, [0, css(q.c, 0.18)], [0.7, css(q.c, 0.8)], [1, css(mixc(q.c, WHITE, 0.6))]); box(ctx, q, q.w / 2); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, q.mid, q.bottom - 6, q.w * 1.5, q.c, 0.75);
      const r = seeded(q.seed + 3);
      for (let i = 0; i < Math.min(12, q.h / 9); i++) glow(ctx, q.x + r() * q.w, q.y + r() * q.h, 5, WHITE, 0.5 + 0.5 * Math.sin(s * 8 + r() * 9));
    },
    hit(x, c, v) {
      fx.add({ k: 'ring', x, r: 190 * v, c, decay: 1.5 }); fx.add({ k: 'ring', x, r: 105 * v, c: WHITE, decay: 2.2 });
      fx.sparks(x, c, 34, 470 * v, { g: 0, drag: 1.8 }); fx.warp = 1;
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 30) fx.add({ k: 'spark', x: x + rnd(-10, 10), y: 0, vy: rnd(-520, -260), decay: 1.6, size: 2, c }); },
    over(ctx) { // stars rushing out of the centre
      fx.warp = Math.max(0, (fx.warp || 0) - fx.dt * 1.2);
      fx.stars ||= Array.from({ length: 230 }, () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(0.05, 1) }));
      const cy = -fx.height * 0.85, v = (0.16 + 0.75 * fx.warp) * fx.dt;
      ctx.strokeStyle = '#cfe6ff';
      for (const s of fx.stars) {
        const z0 = s.z; s.z -= v; if (s.z < 0.04) { s.z = 1; s.x = rnd(-1, 1); s.y = rnd(-1, 1); continue; }
        const trail = Math.min(1, z0 + 0.012 + 0.06 * fx.warp);
        ctx.globalAlpha = (1 - s.z) * 0.8; ctx.lineWidth = 0.6 + (1 - s.z) * 2.2;
        ctx.beginPath(); ctx.moveTo(500 + s.x * 130 / s.z, cy + s.y * 130 / s.z); ctx.lineTo(500 + s.x * 130 / trail, cy + s.y * 130 / trail); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  },

  deepsea: {
    name: 'Deep Sea', R: [40, 235, 225], L: [255, 135, 95],
    note(ctx, q, s) {
      ctx.fillStyle = vgrad(ctx, q.y, q.bottom, [0, css(q.c, 0.4)], [1, css(q.c, 0.95)]); box(ctx, q, q.w / 2); ctx.fill();
      ctx.strokeStyle = css(mixc(q.c, WHITE, 0.6)); ctx.lineWidth = 2; ctx.stroke(); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(q.x + q.w * 0.16, q.y + 5, q.w * 0.13, q.h);
      for (let i = 0; i < Math.ceil(q.h / 26); i++) { // bubbles inside the glass
        const p = (s * 0.35 + i * 0.37 + q.seed * 0.01) % 1; ctx.beginPath();
        ctx.arc(q.x + q.w * (0.35 + 0.4 * ((i * 0.618) % 1)), q.bottom - p * q.h, 2 + (i % 3), 0, 7); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1; ctx.stroke();
      }
    },
    hit(x, c, v) {
      const i = Math.round(x * 0.16); for (let d = -3; d <= 3; d++) if (i + d > 0 && i + d < 160) fx.waveV[i + d] += 15 * v * Math.exp(-d * d / 3);
      for (let j = 0; j < 26 * fx.power; j++) fx.add({ k: 'glow', x: x + rnd(-6, 6), y: -26, vx: rnd(-150, 150), vy: rnd(-420, -140) * v, g: 720, decay: 0.7, size: rnd(4, 9), c: mixc(c, WHITE, 0.3) });
      for (let j = 0; j < 9; j++) fx.add({ k: 'bubble', x: x + rnd(-14, 14), y: -8, vy: rnd(-130, -50), decay: rnd(0.25, 0.5), size: rnd(3, 9), c });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 11) fx.add({ k: 'bubble', x: x + rnd(-10, 10), y: -6, vy: rnd(-150, -70), decay: 0.4, size: rnd(2, 7), c }); },
    over(ctx, s) { // the water surface: a real wave simulation that your key strokes push
      const y = i => -26 - fx.wave[i] - Math.sin(i / 7 + s * 1.7) * 2.5 - Math.sin(i / 3.1 - s * 2.3) * 1.2;
      ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(-60, y(0));
      for (let i = 0; i <= 160; i++) ctx.lineTo(i * 6.25, y(i));
      ctx.lineTo(1060, y(160)); ctx.lineTo(1060, 0); ctx.closePath();
      ctx.fillStyle = vgrad(ctx, -70, 0, [0, 'rgba(60,200,230,0.42)'], [1, 'rgba(0,60,130,0.25)']); ctx.fill();
      ctx.beginPath(); for (let i = 0; i <= 160; i++) ctx.lineTo(i * 6.25, y(i));
      ctx.strokeStyle = 'rgba(190,250,255,0.95)'; ctx.lineWidth = 2.6; ctx.stroke();
    },
  },

  synthwave: {
    name: 'Synthwave', R: [0, 235, 255], L: [255, 175, 40],
    note(ctx, q) {
      ctx.fillStyle = vgrad(ctx, q.y, q.bottom, [0, css(mixc(q.c, [70, 0, 120], 0.6))], [1, css(q.c)]); ctx.fillRect(q.x, q.y, q.w, q.h);
      ctx.fillStyle = 'rgba(0,0,0,0.42)'; for (let y = q.bottom - 9; y > q.y; y -= 9) ctx.fillRect(q.x, y, q.w, 2.4);
      ctx.strokeStyle = css(mixc(q.c, WHITE, 0.55)); ctx.lineWidth = 2.4; ctx.strokeRect(q.x, q.y, q.w, q.h);
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = css(q.c, 0.35); ctx.lineWidth = 8; ctx.strokeRect(q.x, q.y, q.w, q.h);
    },
    hit(x, c, v) {
      fx.add({ k: 'beam', x, w: 26 * v, c, decay: 2.4 });
      for (const d of [-1, 1]) for (let i = 0; i < 7; i++) fx.add({ k: 'spark', x, y: -4 - i * 3, vx: d * rnd(260, 720) * v, drag: 1.2, decay: 1.8, size: 2.4, c });
    },
    over(ctx) { // level meters climbing from every sounding key
      for (const [n, k] of fx.energy) {
        const x = fx.x(n), bars = Math.round(k.e * 17);
        for (let i = 0; i < bars; i++) { ctx.fillStyle = css(mixc(k.c, [255, 40, 160], i / 17), 0.75); ctx.fillRect(x - 11, -10 - i * 12, 22, 7); }
      }
    },
  },

  coderain: {
    name: 'Note Rain', R: [70, 235, 255], L: [255, 190, 50],
    note(ctx, q, s) {
      ctx.fillStyle = css(q.c, 0.30); ctx.fillRect(q.x, q.y, q.w, q.h);
      ctx.strokeStyle = css(q.c, 0.95); ctx.lineWidth = 1.6; ctx.strokeRect(q.x, q.y, q.w, q.h);
      ctx.beginPath(); ctx.rect(q.x, q.y, q.w, q.h); ctx.clip(); ctx.font = '800 19px Menlo, monospace'; ctx.textAlign = 'center';
      for (let i = 0, y = q.bottom - 6; y > q.y - 4; i++, y -= 18) {
        const g = GLYPHS[(q.seed + i * 7 + Math.floor(s * 6 + i * 0.7)) % GLYPHS.length];
        ctx.fillStyle = i === 0 ? '#fff' : css(mixc(q.c, WHITE, 0.45), Math.max(0.55, 1 - i * 0.05)); ctx.fillText(g, q.mid, y);
      }
    },
    hit(x, c, v) {
      for (let i = 0; i < 22 * fx.power; i++) fx.add({ k: 'glyph', x: x + rnd(-14, 14), y: -6, vx: rnd(-110, 110), vy: rnd(-460, -120) * v, drag: 1.2, decay: rnd(0.7, 1.3), size: rnd(13, 27), text: pick([...GLYPHS]), c: rnd() < 0.3 ? WHITE : c });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 14) fx.add({ k: 'glyph', x: x + rnd(-6, 6), y: -4, vy: rnd(-300, -190), decay: 0.8, size: 17, text: pick([...GLYPHS]), c }); },
  },

  aurora: {
    name: 'Aurora', R: [255, 95, 205], L: [80, 165, 255],
    note(ctx, q, s) {
      const g = ctx.createLinearGradient(q.x - 5, 0, q.x + q.w + 5, 0), k = 0.5 + 0.22 * Math.sin(s * 2 + q.seed);
      g.addColorStop(0, css(q.c, 0.1)); g.addColorStop(0.2, css(q.c, 0.9)); g.addColorStop(k, css(mixc(q.c, WHITE, 0.75))); g.addColorStop(0.8, css(q.c, 0.9)); g.addColorStop(1, css(q.c, 0.1));
      ctx.fillStyle = g; box(ctx, q, 8, 2); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, q.mid, q.bottom - 4, q.w * 1.3, q.c, 0.6);
    },
    hit(x, c, v) {
      fx.add({ k: 'beam', x, w: 60 * v, c, decay: 1.1, a: 0.6 });
      for (let i = 0; i < 24 * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-28, 28), y: -4, vx: rnd(-26, 26), vy: rnd(-230, -50), drag: 0.5, decay: rnd(0.4, 0.8), size: rnd(3, 8), c: rnd() < 0.4 ? [130, 255, 210] : c });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 12) fx.add({ k: 'glow', x: x + rnd(-16, 16), y: -4, vy: rnd(-150, -70), decay: 0.5, size: rnd(3, 6), c }); },
  },

  crystal: {
    name: 'Crystal', R: [120, 130, 255], L: [255, 150, 60],
    pitch(n, h) { const p = (n - 21) / 87; return h === 'R' ? hsl(178 + p * 125, 1, 0.71) : hsl(12 + p * 62, 1, 0.58); },
    note(ctx, q, s) {
      const cut = Math.min(q.w * 0.5, q.h * 0.4), m = q.mid, r = q.x + q.w, b = q.bottom;
      const face = (c, ...pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); };
      face(css(mixc(q.c, WHITE, 0.45)), [q.x, q.y], [m, q.y + cut], [m, b - cut], [q.x, b]);
      face(css(mixc(q.c, [0, 0, 0], 0.35)), [r, q.y], [m, q.y + cut], [m, b - cut], [r, b]);
      face(css(mixc(q.c, WHITE, 0.7)), [q.x, q.y], [r, q.y], [m, q.y + cut]);
      face(css(q.c), [q.x, b], [r, b], [m, b - cut]);
      ctx.beginPath(); ctx.rect(q.x, q.y, q.w, q.h); ctx.clip(); // a glint that runs along the crystal
      const y = q.y + ((s * 0.6 + q.seed * 0.17) % 1) * (q.h + 60) - 30;
      face('rgba(255,255,255,0.75)', [q.x, y], [r, y - 16], [r, y - 5], [q.x, y + 11]);
    },
    hit(x, c, v) {
      for (let i = 0; i < 30 * fx.power; i++) fx.add({ k: 'shard', x: x + rnd(-10, 10), y: -rnd(4, 40), vx: rnd(-230, 230) * v, vy: rnd(-460, -80) * v, g: 620, decay: rnd(0.45, 0.8), size: rnd(5, 15), rot: rnd(6), vr: rnd(-11, 11), bounce: true, c: mixc(c, WHITE, rnd(0.45)) });
      fx.add({ k: 'ring', x, r: 110 * v, c: WHITE, decay: 2.6 });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 9) fx.add({ k: 'shard', x: x + rnd(-9, 9), y: -4, vy: rnd(-240, -140), vx: rnd(-25, 25), decay: 0.9, size: rnd(4, 8), rot: rnd(6), vr: rnd(-6, 6), c }); },
  },

  fireworks: {
    name: 'Fireworks', R: [255, 210, 80], L: [255, 80, 165],
    note(ctx, q, s) {
      ctx.fillStyle = vgrad(ctx, q.y, q.bottom, [0, css(mixc(q.c, [0, 0, 0], 0.55))], [1, css(q.c)]); box(ctx, q, 5); ctx.fill();
      ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 5; // rocket stripes
      for (let y = q.bottom + 10; y > q.y - q.w; y -= 21) { ctx.beginPath(); ctx.moveTo(q.x - 2, y); ctx.lineTo(q.x + q.w + 2, y - q.w * 0.8); ctx.stroke(); }
      ctx.restore(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,235,180,0.95)';
      const r = seeded(q.seed + Math.floor(s * 24)); ctx.beginPath(); // sparkler on the tail
      for (let i = 0; i < 11; i++) { const a = -Math.PI * r(), l = 6 + r() * 20; ctx.moveTo(q.mid, q.y); ctx.lineTo(q.mid + Math.cos(a) * l, q.y + Math.sin(a) * l); }
      ctx.stroke(); glow(ctx, q.mid, q.y, 12, [255, 210, 130], 0.9);
    },
    hit(x, c, v) {
      const y = -fx.height * rnd(0.5, 0.95), time = 0.38;
      fx.sparks(x, c, 14, 260 * v);
      fx.add({ k: 'rocket', x, y: 0, vy: y / time, decay: 1 / time, c, end: p => {
        const count = Math.round(84 * v * Math.min(1.2, fx.power)), willow = rnd() < 0.3, c2 = rnd() < 0.5 ? WHITE : fx.style[rnd() < 0.5 ? 'R' : 'L'];
        fx.add({ k: 'flash', x: p.x, y: p.y, r: 95, c, decay: 3.4 });
        for (let i = 0; i < count; i++) {
          const a = i / count * Math.PI * 2, inner = i % 3 === 0, s = (inner ? 170 : 350) * rnd(0.88, 1.08) * v;
          fx.add({ k: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: willow ? 190 : 90, drag: 1.5, decay: willow ? 0.6 : rnd(0.75, 1.15), size: inner ? 2 : 3, c: inner ? c2 : c });
        }
      } });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 26) fx.sparks(x, mixc(c, [255, 230, 170], 0.5), 2, 270); },
  },

  ink: {
    name: 'Liquid Ink', R: [255, 60, 150], L: [45, 140, 255],
    note(ctx, q, s) {
      ctx.fillStyle = css(mixc(q.c, [0, 0, 0], 0.25)); box(ctx, q, q.w / 2); ctx.fill(); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < Math.min(12, Math.ceil(q.h / 16) + 1); i++) {
        const r = seeded(q.seed + i * 19), p = (r() + s * 0.12 * (0.5 + r())) % 1;
        glow(ctx, q.mid + Math.sin(s * 1.6 + i * 1.9) * q.w * 0.35, q.bottom - p * q.h, q.w * (0.6 + r() * 0.5), mixc(q.c, WHITE, r() * 0.35), 0.75);
      }
    },
    hit(x, c, v) {
      for (let i = 0; i < 16 * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-8, 8), y: -5, vx: rnd(-90, 90), vy: rnd(-270, -40) * v, drag: 1.7, decay: rnd(0.5, 0.9), size: rnd(10, 26), grow: 1.6, a: 0.6, c });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 12) fx.add({ k: 'glow', x: x + rnd(-6, 6), y: -3, vx: rnd(-22, 22), vy: rnd(-150, -80), decay: 0.7, size: rnd(9, 18), grow: 1.8, a: 0.45, c }); },
  },

  arcade: {
    name: 'Arcade', R: [70, 200, 255], L: [255, 200, 0], pixels: 118,
    note(ctx, q) {
      const b = 13;
      for (let y = q.bottom; y > q.y + 1; y -= b) {
        const h = Math.min(b - 1.6, y - q.y);
        ctx.fillStyle = css(q.c); ctx.fillRect(q.x, y - h, q.w, h);
        ctx.fillStyle = css(mixc(q.c, WHITE, 0.65)); ctx.fillRect(q.x, y - h, q.w, 2.6); ctx.fillRect(q.x, y - h, 2.6, h);
        ctx.fillStyle = css(mixc(q.c, [0, 0, 0], 0.5)); ctx.fillRect(q.x + q.w - 2.6, y - h, 2.6, h); ctx.fillRect(q.x, y - 2.6, q.w, 2.6);
      }
    },
    hit(x, c, v) {
      for (let i = 0; i < 26 * fx.power; i++) fx.add({ k: 'pixel', x, y: -6, vx: rnd(-240, 240) * v, vy: rnd(-440, -70) * v, g: 560, decay: rnd(0.8, 1.4), size: pick([5, 5, 10]), bounce: true, c: pick([c, c, WHITE, [255, 60, 200]]) });
      fx.add({ k: 'glyph', x, y: -46, vy: -95, decay: 1.1, size: 21, text: '+' + 100 * (1 + Math.floor(fx.streak / 10)), c: WHITE });
    },
    over(ctx) {
      for (const [n, k] of fx.energy) { const x = Math.round(fx.x(n) / 5) * 5; ctx.fillStyle = css(k.c, 0.8); for (let i = 0; i < k.e * 9; i++) ctx.fillRect(x - 10 + (i % 2) * 5, -14 - i * 10, 15, 5); }
      if (fx.streak >= 5) {
        ctx.globalCompositeOperation = 'source-over'; ctx.textAlign = 'center'; ctx.font = '900 40px Menlo, monospace';
        ctx.fillStyle = '#000'; ctx.fillText(`COMBO x${fx.streak}`, 503, -fx.height * 0.88 + 3); ctx.fillStyle = '#ffe14a'; ctx.fillText(`COMBO x${fx.streak}`, 500, -fx.height * 0.88);
        ctx.globalCompositeOperation = 'lighter';
      }
    },
  },
};
