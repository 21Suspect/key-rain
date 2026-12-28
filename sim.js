'use strict';
// Real physics on the graphics card: a water surface (waves that spread, cross and bounce) and a flowing fluid (ink).
// Both share the background's WebGL context. Without WebGL 2 the looks simply do without them.
const SIM_VERTEX = 'attribute vec2 a; varying vec2 v; void main(){ v = a*.5 + .5; gl_Position = vec4(a, 0., 1.); }';
const SIM = {
  // red = height now, green = height one step ago
  wave: `uniform sampler2D a; uniform vec2 px; uniform vec4 drop[8]; uniform vec3 swell;
    void main(){ vec4 c = texture2D(a, v); float n = texture2D(a, v + vec2(px.x, 0.)).r + texture2D(a, v - vec2(px.x, 0.)).r + texture2D(a, v + vec2(0., px.y)).r + texture2D(a, v - vec2(0., px.y)).r;
      float h = (n*.5 - c.g)*.9905; for (int i = 0; i < 8; i++) { vec2 d = (v - drop[i].xy)*vec2(2., 1.); h += drop[i].w*exp(-dot(d, d)/(drop[i].z*drop[i].z)); }
      h += .0035*sin(v.x*9. + swell.x)*sin(v.y*7. - swell.x*.7)*smoothstep(.8, 1., v.y); gl_FragColor = vec4(h, c.r, 0., 1.); }`,
  splat: `uniform sampler2D a; uniform vec2 at; uniform vec3 add; uniform float size, wide; void main(){ vec2 d = (v - at)*vec2(wide, 1.); gl_FragColor = vec4(texture2D(a, v).rgb + add*exp(-dot(d, d)/size), 1.); }`,
  move: `uniform sampler2D a, vel; uniform vec2 px; uniform float dt, fade; void main(){ vec2 q = v - dt*texture2D(vel, v).xy*px; vec2 e = step(vec2(0.), q)*step(q, vec2(1.)); gl_FragColor = vec4(texture2D(a, q).rgb*fade*e.x*e.y, 1.); }`,
  swirl: `uniform sampler2D a; uniform vec2 px; uniform float dt; float w(vec2 p){ return texture2D(a, p + vec2(px.x, 0.)).y - texture2D(a, p - vec2(px.x, 0.)).y - texture2D(a, p + vec2(0., px.y)).x + texture2D(a, p - vec2(0., px.y)).x; }
    void main(){ float c = w(v); vec2 f = vec2(abs(w(v + vec2(0., px.y))) - abs(w(v - vec2(0., px.y))), abs(w(v - vec2(px.x, 0.))) - abs(w(v + vec2(px.x, 0.)))); f *= 14.*c/(length(f) + .0001); gl_FragColor = vec4(clamp(texture2D(a, v).xy + f*dt, -900., 900.), 0., 1.); }`,
  div: `uniform sampler2D a; uniform vec2 px; void main(){ gl_FragColor = vec4(.5*(texture2D(a, v + vec2(px.x, 0.)).x - texture2D(a, v - vec2(px.x, 0.)).x + texture2D(a, v + vec2(0., px.y)).y - texture2D(a, v - vec2(0., px.y)).y), 0., 0., 1.); }`,
  press: `uniform sampler2D a, d; uniform vec2 px; void main(){ gl_FragColor = vec4((texture2D(a, v + vec2(px.x, 0.)).x + texture2D(a, v - vec2(px.x, 0.)).x + texture2D(a, v + vec2(0., px.y)).x + texture2D(a, v - vec2(0., px.y)).x - texture2D(d, v).x)*.25, 0., 0., 1.); }`,
  grad: `uniform sampler2D a, d; uniform vec2 px; void main(){ vec2 g = vec2(texture2D(d, v + vec2(px.x, 0.)).x - texture2D(d, v - vec2(px.x, 0.)).x, texture2D(d, v + vec2(0., px.y)).x - texture2D(d, v - vec2(0., px.y)).x); gl_FragColor = vec4(texture2D(a, v).xy - .5*g, 0., 1.); }`,
};
const sim = {
  gl: null, ok: false, programs: {}, water: null, ink: null, drops: [], late: 0, clock: 0,
  init(gl) {
    this.gl = gl; this.ok = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); this.empty = t;
  },
  field(w, h) {
    const gl = this.gl, one = () => {
      const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const [k, x] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[x]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.ok = false;
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f };
    };
    return { w, h, a: one(), b: one(), swap() { [this.a, this.b] = [this.b, this.a]; } };
  },
  run(name, to, set) {
    const gl = this.gl; let p = this.programs[name];
    if (!p) {
      p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, SIM_VERTEX], [gl.FRAGMENT_SHADER, 'precision highp float; varying vec2 v; ' + SIM[name]]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('sim', name, gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); this.programs[name] = p; p.u = {};
    }
    gl.useProgram(p); let unit = 4;
    for (const [k, x] of Object.entries({ px: [1 / to.w, 1 / to.h], ...set })) {
      const u = p.u[k] ??= gl.getUniformLocation(p, k); if (!u) continue;
      if (x.t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(u, unit++); } else if (typeof x === 'number') gl.uniform1f(u, x); else if (x.length === 32) gl.uniform4fv(u, x); else gl['uniform' + x.length + 'fv'](u, x);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.b.f); gl.viewport(0, 0, to.w, to.h); gl.drawArrays(gl.TRIANGLES, 0, 3); to.swap();
  },
  // builds what a look needs, one small piece per picture; true while there is more to do
  warm(look) {
    if (!this.ok) return false;
    const list = [...(look.water && !this.water ? ['wave'] : []), ...(look.ink && !this.ink ? ['splat', 'swirl', 'div', 'press', 'grad', 'move'] : [])].filter(n => !this.programs[n]);
    if (list.length) { this.scrap ??= this.field(8, 8); this.run(list[0], this.scrap, { a: this.scrap.a }); this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); }
    return list.length > 0;
  },
  // x 0..1 along the keys, y 0..1 away from them
  drop(x, y, size, push) { if (this.drops.length < 24) this.drops.push([x, y, size, push]); },
  step(dt, wantWater, wantInk) {
    if (!this.ok) return; this.clock += dt;
    if (wantWater) {
      this.water ??= this.field(320, 160); if (rnd() < dt * 1.6) this.drop(rnd(), rnd(0.1, 1), 0.02, rnd(-0.12, 0.12)); // a breath of wind now and then
      this.late = Math.min(4 / 120, this.late + dt); for (; this.late > 0; this.late -= 1 / 120) { const list = new Float32Array(32).fill(0); for (let i = 0; i < 8; i++) { list[i * 4 + 2] = 1; const d = this.drops.shift(); if (d) list.set(d, i * 4); } this.run('wave', this.water, { a: this.water.a, drop: list, swell: [this.clock, 0, 0] }); }
    } else this.drops.length = 0;
    if (wantInk) this.flow(Math.min(dt, 1 / 30));
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
  },
  flow(dt) { // stable fluids: carry along, swirl, then make it incompressible
    const I = this.ink ??= { vel: this.field(192, 108), dye: this.field(640, 360), div: this.field(192, 108), p: this.field(192, 108) }, { vel, dye, div, p } = I, wide = 16 / 9;
    const splat = (x, y, vx, vy, c, size) => { this.run('splat', vel, { a: vel.a, at: [x, y], add: [vx, vy, 0], size: size * 1.6, wide }); if (c) this.run('splat', dye, { a: dye.a, at: [x, y], add: c, size, wide }); };
    for (const [n, k] of [...fx.energy].slice(0, 10)) splat(fx.x(n) / 1000, 0.02, Math.sin(this.clock * 3 + n) * 26 * k.e, 135 * k.e, k.c.map(v => v / 255 * k.e * dt * 9), 0.0007);
    for (const s of fx.inkHits?.splice(0, 6) ?? []) splat(s.x / 1000, 0.05, s.vx, 330 * s.v, s.c.map(v => v / 255 * 0.55), 0.0012);
    for (let i = 0; i < 2; i++) { // slow currents, so it is never still
      const a = this.clock * (0.23 + i * 0.09) + i * 2.4, x = 0.5 + 0.42 * Math.sin(a * 1.3 + i), y = 0.55 + 0.33 * Math.cos(a), c = STYLES.ink[i ? 'R' : 'L']; splat(x, y, Math.cos(a * 2.1) * 9, -Math.sin(a * 1.7) * 9, c.map(v => v / 255 * dt * 0.30), 0.004);
    }
    this.run('swirl', vel, { a: vel.a, dt }); this.run('div', div, { a: vel.a });
    for (let i = 0; i < 14; i++) this.run('press', p, { a: p.a, d: div.a });
    this.run('grad', vel, { a: vel.a, d: p.a }); this.run('move', vel, { a: vel.a, vel: vel.a, dt, fade: Math.exp(-dt * 0.35) });
    this.run('move', dye, { a: dye.a, vel: vel.a, dt, fade: Math.exp(-dt * 0.42), px: [1 / vel.w, 1 / vel.h] });
  },
  bind(gl) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.water?.a.t ?? this.empty); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.ink?.dye.a.t ?? this.empty); },
};
