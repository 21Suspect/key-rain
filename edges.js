'use strict';
// The edge of the falling notes. Every look has its own; the settings scale it or replace it.
// shade: colour of the soft shadow that lifts notes off the background · line: colour of the edge · w: width · glow: light around it · r: corners
// fx: extra character (jag = crackling, twin = shifted colours, dash, brush, cross = drawn with overshoot, wave, pixel, rainbow, ember)
const EDGES = {
  original: { shade: [0, 0, 0], a: 0, r: 0, w: 0, glow: 0 },
  blueprint: { shade: [4, 26, 96], a: 0.55, r: 0, w: 1.6, line: [225, 240, 255], glow: 0, fx: 'cross' },
  zen: { shade: [30, 24, 20], a: 0.65, r: 14, w: 1.8, line: [250, 240, 220], glow: 0.1 },
  lanterns: { shade: [40, 8, 20], a: 0.5, r: 8, w: 1.4, line: [255, 214, 140], glow: 0.9 },
  fireflies: { shade: [0, 26, 18], a: 0.6, r: 14, w: 1.4, glow: 0.8 },
  snowfall: { shade: [8, 20, 58], a: 0.6, r: 6, w: 2, line: [232, 246, 255], glow: 0.35 },
  starrynight: { shade: [8, 14, 66], a: 0.65, r: 14, w: 2.2, line: [255, 232, 150], glow: 0.2, fx: 'brush' },
  blossom: { shade: [58, 6, 44], a: 0.6, r: 14, w: 1.8, line: [255, 226, 238], glow: 0.35 },
  ink: { shade: [10, 6, 26], a: 0.6, r: 14, w: 1.8, glow: 0.5, fx: 'wave' },
  aurora: { shade: [4, 14, 34], a: 0.6, r: 8, w: 1.4, line: [190, 255, 225], glow: 0.8 },
  deepsea: { shade: [0, 26, 48], a: 0.6, r: 14, w: 1.8, line: [205, 250, 255], glow: 0.4 },
  candy: { shade: [70, 10, 56], a: 0.55, r: 14, w: 2.6, line: [255, 246, 248], glow: 0.1 },
  lavalamp: { shade: [48, 4, 48], a: 0.55, r: 14, w: 1.8, line: [255, 225, 170], glow: 0.7, fx: 'wave' },
  cathedral: { shade: [12, 10, 16], a: 0.65, r: 1, w: 2.6, line: [214, 178, 104], glow: 0.15 },
  coderain: { shade: [0, 14, 8], a: 0.75, r: 0, w: 1.4, glow: 0.5 },
  crystal: { shade: [14, 10, 34], a: 0.6, r: 0, w: 1.6, line: [240, 246, 255], glow: 0.4 },
  arcade: { shade: [22, 4, 44], a: 0.65, r: 0, w: 3, line: [255, 255, 255], glow: 0, fx: 'pixel' },
  synthwave: { shade: [34, 0, 58], a: 0.7, r: 1, w: 2, line: [255, 150, 235], glow: 0.9 },
  neoncity: { shade: [12, 4, 38], a: 0.7, r: 5, w: 2, glow: 1.2 },
  disco: { shade: [22, 4, 36], a: 0.7, r: 3, w: 2.4, line: [255, 255, 255], glow: 0.4, fx: 'dash' },
  plasma: { shade: [30, 6, 66], a: 0.75, r: 14, w: 1.8, line: [240, 215, 255], glow: 1, fx: 'jag' },
  blackhole: { shade: [16, 6, 10], a: 0.7, r: 4, w: 1.8, line: [255, 206, 150], glow: 0.7 },
  volcano: { shade: [46, 6, 0], a: 0.75, r: 4, w: 2.2, glow: 0.8, fx: 'ember' },
  fractal: { shade: [10, 12, 34], a: 0.7, r: 3, w: 1.8, line: [235, 245, 255], glow: 0.5 },
  kaleidoscope: { shade: [22, 4, 44], a: 0.85, r: 4, w: 2.6, glow: 0.3, fx: 'rainbow' },
  inferno: { shade: [38, 8, 0], a: 0.75, r: 4, w: 2.2, glow: 0.9, fx: 'ember' },
  fireworks: { shade: [22, 6, 36], a: 0.7, r: 5, w: 1.8, line: [255, 232, 170], glow: 0.7 },
  thunder: { shade: [8, 10, 38], a: 0.75, r: 3, w: 1.8, line: [225, 232, 255], glow: 1, fx: 'jag' },
  laser: { shade: [10, 4, 26], a: 0.8, r: 2, w: 1.8, glow: 1.3 },
  hyperspace: { shade: [12, 8, 36], a: 0.7, r: 14, w: 1.6, line: [225, 238, 255], glow: 0.9 },
  glitch: { shade: [6, 6, 20], a: 0.8, r: 0, w: 2, line: [255, 255, 255], glow: 0, fx: 'twin' },
  wormhole: { shade: [20, 10, 46], a: 0.85, r: 14, w: 2, line: [240, 236, 255], glow: 0.7 },
  supernova: { shade: [48, 14, 34], a: 0.85, r: 5, w: 2.2, line: [255, 240, 205], glow: 0.6 },
};
const EDGE_KINDS = { line: { w: 2, glow: 0 }, glow: { w: 0.8, glow: 1.5 }, neon: { w: 2.4, glow: 1.3, line: [255, 255, 255] }, dark: { w: 2.4, glow: 0, dark: true }, none: { w: 0, glow: 0 } };

const edges = {
  own: [255, 255, 255],
  read() { // once per picture
    const v = id => +$(id).value / 100, c = $('edgeOwn').value; this.kind = $('edgeKind').value; this.tint = $('edgeColor').value;
    this.w = v('edgeWidth'); this.glow = v('edgeGlow'); this.dark = v('edgeShade'); this.own = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  },
  of(id) { const e = EDGES[id] ?? EDGES.original, k = EDGE_KINDS[this.kind]; return k ? { shade: e.shade, a: e.a, r: e.r, ...k } : e; },
  color(e, q) { return this.tint === 'note' ? mixc(q.c, WHITE, 0.35) : this.tint === 'white' ? WHITE : this.tint === 'own' ? this.own : e.dark ? mixc(e.shade, [0, 0, 0], 0.4) : e.line ?? mixc(q.c, WHITE, 0.55); },
  // a soft blur around a note, made once per colour and size and then reused: smooth, and no work for the next pictures
  soft: new Map(),
  halo(ctx, q, c, r, grow, blur, alpha) {
    if (alpha < 0.02) return;
    const w = Math.round(q.w), long = q.h > w + 8, h = long ? w + 8 : Math.max(2, Math.round(q.h)), C = c.map(v => Math.min(255, Math.round(v / 10) * 10)), m = grow + Math.ceil(blur * 1.25), key = `${C} ${w} ${h} ${r} ${grow} ${blur}`;
    let s = this.soft.get(key);
    if (!s) {
      s = document.createElement('canvas'); s.width = (w + 2 * m) * 2; s.height = (h + 2 * m) * 2; const g = s.getContext('2d'); g.scale(2, 2);
      g.shadowColor = css(C); g.shadowBlur = blur * 2; g.shadowOffsetX = 4000; g.fillStyle = '#000'; box(g, { x: m - 2000, y: m, w, h }, r + grow, grow); g.fill(); // only the blur lands on the picture
      g.shadowColor = 'transparent'; g.globalCompositeOperation = 'destination-out'; box(g, { x: m, y: m, w, h }, r); g.fill(); // the note itself stays clear
      if (this.soft.size > 240) this.soft.delete(this.soft.keys().next().value); this.soft.set(key, s);
    }
    const x = q.x - m, W = q.w + 2 * m, cap = m + (w + 4) / 2;
    for (ctx.globalAlpha = Math.min(1, alpha); alpha > 0.02; alpha -= 1, ctx.globalAlpha = Math.max(0, Math.min(1, alpha))) {
      if (!long) { ctx.drawImage(s, x, q.y - m, W, q.h + 2 * m); continue; }
      ctx.drawImage(s, 0, 0, s.width, cap * 2, x, q.y - m, W, cap); ctx.drawImage(s, 0, s.height - cap * 2, s.width, cap * 2, x, q.bottom + m - cap, W, cap);
      ctx.drawImage(s, 0, cap * 2, s.width, s.height - cap * 4, x, q.y - m + cap, W, q.h + 2 * m - 2 * cap);
    }
    ctx.globalAlpha = 1;
  },
  // before the note is drawn: a shadow that fades out softly in the colour of the look, then the light around the note
  under(ctx, q, id) {
    const e = this.of(id), a = Math.min(1, e.a * this.dark);
    if (a > 0.01) { ctx.fillStyle = css(e.shade, a); box(ctx, q, e.r); ctx.fill(); this.halo(ctx, q, e.shade, e.r, 3, 10, a * 1.25); }
    const g = e.glow * this.glow; if (g < 0.02) return;
    ctx.globalCompositeOperation = 'lighter'; this.halo(ctx, q, this.tint === 'look' && !EDGE_KINDS[this.kind] ? q.c : this.color(e, q), e.r, 1, 9, g * 0.75); ctx.globalCompositeOperation = 'source-over';
  },
  // after all sparks: the edge itself, so a note never drowns
  over(ctx, q, id, s, busy) {
    const e = this.of(id), w = e.w * this.w, c = this.color(e, q), look = this.tint === 'look';
    if (busy) this.halo(ctx, q, e.shade, e.r, 2, 5, Math.min(0.8, 0.55 * this.dark));
    if (w < 0.1) return;
    ctx.lineWidth = w; ctx.strokeStyle = css(q.black && !e.dark && look ? mixc(c, WHITE, 0.5) : c, 0.95);
    const { x, y, bottom } = q, r = x + q.w;
    if (e.fx === 'rainbow' && look) { const g = ctx.createLinearGradient(0, bottom, 0, bottom - 170); for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 60 + s * 70 + q.n * 25) % 360} 100% 74%)`); ctx.strokeStyle = g; }
    if (e.fx === 'ember' && look) ctx.strokeStyle = vgrad(ctx, y, bottom, [0, css(mixc(q.c, [120, 10, 0], 0.5))], [0.6, css(mixc(q.c, [255, 170, 60], 0.5))], [1, 'rgb(255,240,190)']);
    if (e.fx === 'twin') for (const [d, t] of [[-1, [255, 40, 90]], [1, [40, 235, 255]]]) { const at = d * (1.6 + (Math.sin(s * 9 + q.seed) > 0.8 ? 3 : 0)); ctx.save(); ctx.translate(at, 0); box(ctx, q, 0); ctx.strokeStyle = css(look ? t : c, 0.85); ctx.stroke(); ctx.restore(); }
    else if (e.fx === 'cross') { const o = 5; ctx.beginPath(); for (const Y of [y, bottom]) { ctx.moveTo(x - o, Y); ctx.lineTo(r + o, Y); } for (const X of [x, r]) { ctx.moveTo(X, y - o); ctx.lineTo(X, bottom + o); } ctx.stroke(); }
    else if (e.fx === 'pixel') { ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(x, y - w, q.w, w); ctx.fillRect(x - w, y, w, q.h); ctx.fillRect(r, y, w, q.h); } // open corners, as in old games
    else if (e.fx === 'jag' || e.fx === 'wave') { // the sides crackle or ripple, the ends stay exact
      const jag = e.fx === 'jag', R = seeded(q.seed + Math.floor(s * 18)), n = Math.max(1, Math.min(40, Math.round(q.h / (jag ? 9 : 7)))), k = Math.min(e.r, q.w / 2, q.h / 2), off = i => (i === 0 || i === n ? 0 : jag ? (R() - 0.5) * 4.5 : Math.sin(i * 0.9 + s * 3 + q.seed) * 1.5);
      ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(r - k, y); ctx.quadraticCurveTo(r, y, r, y + k);
      for (let i = 1; i < n; i++) ctx.lineTo(r + off(i), y + k + (q.h - 2 * k) * i / n); ctx.lineTo(r, bottom - k); ctx.quadraticCurveTo(r, bottom, r - k, bottom); ctx.lineTo(x + k, bottom); ctx.quadraticCurveTo(x, bottom, x, bottom - k);
      for (let i = n - 1; i > 0; i--) ctx.lineTo(x + off(i), y + k + (q.h - 2 * k) * i / n); ctx.lineTo(x, y + k); ctx.quadraticCurveTo(x, y, x + k, y); ctx.stroke();
    } else {
      if (e.fx === 'dash') { ctx.setLineDash([w * 0.1, w * 2.6]); ctx.lineCap = 'round'; ctx.lineDashOffset = -s * 14; ctx.lineWidth = w * 1.5; } // a chain of little lamps
      box(ctx, q, e.r); ctx.stroke(); ctx.setLineDash([]);
      if (e.fx === 'brush') { ctx.lineWidth = w * 0.55; ctx.strokeStyle = css(look ? [40, 80, 190] : c, 0.8); ctx.save(); ctx.translate(1.6, -1.4); box(ctx, q, e.r - 2, 1.2); ctx.stroke(); ctx.restore(); }
    }
  },
};
