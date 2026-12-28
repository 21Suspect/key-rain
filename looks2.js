'use strict';
// Twelve more looks, and at the end the order of all looks from calm to extreme. Same rules as styles.js.

Object.assign(SCENES, {
  zen: `vec3 scene(vec2 p, float y){
    vec2 a = (p - vec2(235., B.w*.52))*vec2(1., 1.3), b = (p - vec2(780., B.w*.70))*vec2(.85, 1.25), c = (p - vec2(850., B.w*.40))*vec2(1., 1.3);
    float d = min(min(length(a) - 44., length(b) - 62.), length(c) - 22.), n = fbm(p/7.);
    float ph = d < 74. ? d : p.y + 13.*sin(p.x/105. + p.y/160.), g = .5 + .5*sin(ph*.62);
    vec3 col = mix(vec3(.10, .10, .17), vec3(.34, .31, .34), g*.8 + .2*n)*(.75 + .35*smoothstep(0., 1., y));
    float l = clamp((a.x + a.y + 60.)/150., 0., 1.); if (length(b) < 64.) l = clamp((b.x + b.y + 90.)/200., 0., 1.);
    col = mix(col, vec3(.05, .07, .07) + vec3(.26, .30, .32)*l*(.6 + .8*n), smoothstep(2., -1., d)); col *= .55 + .45*smoothstep(-2., 14., abs(d));
    return col*.8 + 1.9*soft(p.x, y*2.4, 15.)*(.25 + g)*(1. - y*.4)*smoothstep(-1., 3., d); }`,

  lanterns: `vec3 scene(vec2 p, float y){
    vec3 col = mix(vec3(.13, .07, .17), vec3(.012, .02, .075), smoothstep(.12, .9, y));
    float st = h2(floor(p/3.)); col += vec3(1., .9, .75)*step(.9975, st)*(.35 + .3*sin(t*2. + st*8000.))*smoothstep(.35, .7, y);
    float hill = .23 + .06*sin(p.x/160.) + .035*sin(p.x/61. + 1.) + .015*ns(vec2(p.x/13., 2.)); col = mix(col, vec3(.02, .02, .05), smoothstep(.006, -.006, y - hill));
    float w = smoothstep(.135, .125, y), rip = ns(vec2(p.x/34. + sin(p.y/4. + t*2.)*.35, p.y/3.2 - t*1.3));
    vec3 h = 2.*soft(p.x + (rip - .5)*46.*w, y*2.2, 24.); col += w*(vec3(.40, .19, .07)*pow(rip, 2.5)*1.1 + h*rip*1.2) + (1. - w)*h*(1. - y)*.55;
    return col + vec3(.5, .22, .06)*exp(-abs(y - .14)*16.)*.35; }`,

  lavalamp: `vec3 scene(vec2 p, float y){
    vec2 q = p/B.w; float f = 0., g = 0.;
    for (int i = 0; i < 9; i++) { float k = float(i), s = .055 + .05*h1(k*3.3), ph = h1(k*7.7)*6.28; vec2 c = vec2(.16 + k*.262 + .07*sin(t*.31 + ph), .5 + .46*sin(t*(.17 + .13*h1(k)) + ph));
      vec2 d = (q - c)*vec2(1., .8 + .15*sin(t*.4 + k)); float e = s*s/(dot(d, d) + .0012); f += e; g += e*mod(k, 2.); }
    vec3 h = 1.9*soft(p.x + 18.*sin(p.y/45. + t), y*2.1, 26.); float e = top3(h); f += e*.9 + smoothstep(.13, .0, y + .02*sin(p.x/45. + t))*1.1;
    vec3 wax = mix(cL, cR, clamp(g/(f + .01), 0., 1.)); wax = mix(wax, h/(e + .001), smoothstep(.2, .7, e));
    float body = smoothstep(.93, 1.03, f), rim = smoothstep(.75, 1., f)*(1. - smoothstep(1., 1.9, f));
    return mix(vec3(.13, .02, .16), vec3(.05, .01, .13), y) + wax*f*.10 + wax*body*(.34 + .22*smoothstep(1., 3., f)) + (wax*.5 + .2)*rim*body*.5; }`,

  cathedral: `vec3 scene(vec2 p, float y){
    float W = 166., id = floor((p.x + 83.)/W), x = (fract((p.x + 83.)/W) - .5)*W, hw = 62., sp = B.w*(.56 + .10*step(.5, mod(id, 2.))), Y = p.y - B.w*.10;
    float in0 = Y < sp ? hw - abs(x) : hw*2. - length(vec2(abs(x) + hw, Y - sp)); in0 = min(in0, Y);
    vec2 g = vec2(x, Y)/19.; vec2 i = floor(g), f = fract(g); float d1 = 9., d2 = 9.; vec2 c0 = i;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 o = vec2(float(a), float(b)), r = o + .15 + .7*vec2(h2(i + o + id*17.), h2(i + o + 41. + id*5.)) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; c0 = i + o; } else if (d < d2) d2 = d; }
    float lead = smoothstep(.03, .10, sqrt(d2) - sqrt(d1))*smoothstep(0., 4., in0)*smoothstep(1.2, 2.4, abs(x)), r0 = h2(c0 + id*17.);
    vec3 jewel = .5 + .5*cos(6.283*(r0*.55 + y*.35 + id*.13 + vec3(.0, .36, .62))); jewel *= jewel;
    vec3 h = 2.3*soft((id*W) + x*.8, max(0., y*1.5 + (r0 - .5)*.35), 24.), stone = vec3(.075, .065, .095)*(.6 + .7*fbm(p/16.));
    stone *= .7 + .5*step(.06, fract(p.y/24.))*step(.04, fract(p.x/52. + .5*floor(p.y/24.)));
    float shaft = pow(ns(vec2((p.x - p.y*.5)/55. + t*.05, t*.07)), 3.)*smoothstep(0., .8, y);
    return in0 > 0. ? lead*(jewel*(.42 + .14*sin(t*.7 + r0*20.)) + h*(.5 + r0)) + h*.12 : stone + jewel*.05 + vec3(.9, .7, .45)*shaft*.18 + h*.16*exp(in0/20.); }`,

  plasma: `vec3 scene(vec2 p, float y){
    vec2 q = (p - vec2(500., B.w*.58))/B.w; float r = length(q); vec2 u = q/(r + .001); vec3 col = vec3(.035, .0, .075) + vec3(.16, .04, .30)*exp(-r*2.2);
    for (int i = 0; i < 4; i++) { float k = float(i); float n = fbm(u*(1.5 + k*.45) + vec2(k*7.3 + t*.16, r*2.3 - t*(.9 + k*.2))) - .47; float w = .010 + .012*r;
      col += mix(cL, cR, fract(k*.5 + .25))*(w/(abs(n) + w*.55))*exp(-r*1.0)*.42*smoothstep(.055, .1, r) + vec3(1., .9, 1.)*pow(w*.35/(abs(n) + w*.35), 2.)*.7*exp(-r*1.3); }
    vec3 h = 2.*soft(p.x + (fbm(vec2(p.x/50., p.y/60. - t*2.)) - .5)*130.*y, y*1.5, 14.); float bz = abs(fbm(vec2(p.x/42., p.y/85. - t*2.4)) - .47);
    col += h*(.22 + .035/(bz + .025))*(1.1 - y*.6); col += vec3(1., .8, 1.)*smoothstep(.085, .05, r)*(.8 + kick*.6) + vec3(.7, .3, 1.)*exp(-max(r - .07, 0.)*13.)*(.5 + kick*.7); return col; }`,

  kaleidoscope: `vec3 scene(vec2 p, float y){
    vec2 q = (p - vec2(500., B.w*.52))/B.w; float r = length(q), a = atan(q.y, q.x) + t*.10, s = 6.28318/12.; a = abs(mod(a, s) - s*.5); vec2 z = r*vec2(cos(a), sin(a));
    vec2 g = z*7. - vec2(t*.45, 0.); float n = fbm(g + fbm(g*.7 + t*.2)*2.), tri = abs(fract(g.x + g.y*.6) - .5), fac = smoothstep(.06, .0, min(tri, abs(fract(g.x - g.y*1.1) - .5)));
    vec3 col = .5 + .5*cos(6.283*(n*1.3 + r*.9 - t*.08 + vec3(.0, .33, .67))); col = col*col*(.18 + .5*n*n*2.) + col*fac*.34;
    vec3 h = 1.7*soft(500. + (z.x*1.1 - .45)*820., r*1.1, 34.) + 1.7*soft(500. - (z.x*1.1 - .45)*820., r*1.1 + .05, 34.);
    return col*(1. - .35*r)*(.9 + kick*.4) + h*(.45 + n + fac)*.9 + soft(p.x, y*1.2, 14.)*.9*(1. - y*.6); }`,

  fractal: `vec3 scene(vec2 p, float y){
    vec2 z = (p - vec2(500., B.w*.55))/B.w*(1.75 + .25*sin(t*.11)); float co = cos(t*.05), si = sin(t*.05); z = mat2(co, -si, si, co)*z; vec2 c = .7885*vec2(cos(2.25 + .55*sin(t*.083)), sin(2.25 + .55*sin(t*.083)));
    float n = 0., tr = 9.; for (int i = 0; i < 42; i++) { if (dot(z, z) > 16.) break; z = vec2(z.x*z.x - z.y*z.y, 2.*z.x*z.y) + c; tr = min(tr, abs(z.x*z.y) + .2*length(z)); n += 1.; }
    float m = n >= 42. ? 0. : (n - log2(log2(dot(z, z) + 1.01) + .01))/42.; m = clamp(m, 0., 1.); vec3 h = 2.*soft(p.x + (m - .2)*150.*y, y*1.7, 18.);
    vec3 pal = mix(cL, cR, .5 + .5*sin(m*17. - t*.6)); vec3 col = pal*pow(m, .75)*1.25 + vec3(1., .95, .9)*pow(m, 3.)*1.1 + pal.zxy*exp(-tr*9.)*.32*step(41.5, n);
    return col*(.8 + kick*.45) + h*(.3 + 2.4*m)*(1.1 - y*.5); }`,

  volcano: `vec3 scene(vec2 p, float y){
    float sx = p.x - 500., n = fbm(vec2(p.x/80. + t*.05, p.y/60. - t*.35)), m = fbm(vec2(p.x/34., p.y/30. - t*.9));
    vec3 col = mix(vec3(.30, .05, .03), vec3(.04, .015, .05), smoothstep(.1, 1., y)); float plume = exp(-pow(sx/(55. + 260.*max(0., y - .5)), 2.))*smoothstep(.48, .6, y);
    col += vec3(1., .33, .06)*plume*(m*1.6)*exp(-max(0., y - .52)*4.)*(1.3 + kick) + vec3(.22, .10, .10)*plume*n; col += vec3(.8, .16, .03)*exp(-length(vec2(sx*.7, p.y - B.w*.55))/150.)*.6;
    float side = .56 - abs(sx)/620. - .05*pow(abs(sx)/200., .5) + .03*(fbm(vec2(p.x/26., 1.)) - .5); side = min(side, .505 + .012*sin(p.x/7.)); float mt = smoothstep(.006, -.006, y - side);
    float ridge = fbm(vec2(p.x/22. + p.y/50., p.y/45.)); vec3 rock = vec3(.05, .03, .045)*(.6 + 1.3*ridge);
    float fl = 0.; for (int i = 0; i < 5; i++) { float k = float(i) - 2., x0 = k*22. + k*(1. - y/.5)*62. + 22.*sin(p.y/27. + k*2.); fl += smoothstep(10. + 7.*(1. - y), 0., abs(sx - x0)); }
    fl *= .55 + .9*fbm(vec2(p.x/11., p.y/20. + t*1.4)); rock += vec3(1., .32, .04)*fl*.95 + vec3(1., .8, .35)*pow(clamp(fl, 0., 1.), 4.)*.45; col = mix(col, rock, mt);
    vec3 h = 1.9*soft(p.x + (m - .5)*90.*y, y*1.8, 16.); return col + h*(.3 + 1.2*m)*(1.1 - y*.6); }`,

  laser: `vec3 scene(vec2 p, float y){
    float fog = .35 + 1.1*fbm(vec2(p.x/150. - t*.25, p.y/85. + t*.1)); vec3 col = vec3(.02, .008, .045)*(1. + fog);
    for (int i = 0; i < 12; i++) { float k = float(i), side = mod(k, 2.)*2. - 1., f = floor(k/2.); vec2 o = vec2(500. + side*(330. - f*40.), B.w*1.06), q = p - o;
      float a = side*(-.15 - .13*f) + .55*sin(t*(.55 + .09*f) + f*.75)*cos(t*.21 + side), d = abs(q.x*cos(a) + q.y*sin(a)); float down = step(q.y, 0.);
      vec3 hue = .5 + .5*cos(6.283*(f/6. + t*.045 + side*.12 + vec3(.0, .33, .67))); col += (hue*exp(-d/5.5)*.75 + hue*exp(-d/26.)*.16 + exp(-d/1.5)*.5)*fog*down*(.75 + kick*.6); }
    float bar = floor(p.x/20.), seg = step(.18, fract(p.x/20.))*step(.25, fract(p.y/11.)); vec3 h = 2.4*soft((bar + .5)*20., .02, 26.); float e = top3(h);
    col += h/(e + .01)*seg*step(y, e*.62)*.55 + 1.6*soft(p.x, y*1.1, 30.)*fog*(1. - y*.5); return col; }`,

  glitch: `vec3 scene(vec2 p, float y){
    float tk = floor(t*7.), row = floor(p.y/17.), j = h2(vec2(row, tk)), sh = (h2(vec2(row, tk + 9.)) - .5)*190.*step(.86 - kick*.16, j); vec2 q = vec2(p.x + sh, p.y);
    vec2 c = floor(q/vec2(34., 17.)); float r = h2(c + floor(t*1.5 + h2(c)*4.)); vec3 col = vec3(.02, .025, .05);
    col += mix(vec3(.0, .75, .85), vec3(.95, .0, .45), step(.5, h2(c + 3.)))*step(.80, r)*(.12 + .5*step(.95, r)); float s = 9. + 26.*kick + abs(sh)*.12;
    vec3 A = 1.5*soft(q.x - s, y*1.3, 9.), Z = 1.5*soft(q.x, y*1.3, 9.), C = 1.5*soft(q.x + s, y*1.3, 9.); vec3 h = vec3(top3(A), top3(Z)*.75, top3(C)); h = h*.65 + Z*.7;
    float code = texture2D(G, (vec2(mod(floor(r*64.), 8.), floor(r*8.)) + fract(q/vec2(17., 17.)))/8.).r; col += code*vec3(.1, .9, .7)*step(.55, h2(c + 21.))*.20 + h*(.45 + .9*step(.35, r) + code);
    float tear = smoothstep(.02, .0, abs(y - fract(t*.23)))*.5; col += tear*vec3(.4, .9, 1.)*h2(vec2(floor(p.x/6.), tk)); return col*(.72 + .28*step(.4, fract(p.y/4.5))); }`,

  wormhole: `vec3 scene(vec2 p, float y){
    vec2 q = (p - vec2(500. + 60.*sin(t*.4), B.w*(.60 + .07*sin(t*.53))))/B.w; float r = length(q) + .002; vec2 u = q/r; float z = .34/r, tw = z*.55 + t*.35; u = mat2(cos(tw), -sin(tw), sin(tw), cos(tw))*u;
    float a = atan(u.y, u.x), n = fbm(vec2(u.x*2.4, u.y*2.4 + z*1.3 + t*2.2)), rib = smoothstep(.72, 1., sin(z*9. + t*9.)*.5 + .5), arm = smoothstep(.35, 1., sin(a*5. + z*2.2 + t*1.2)*.5 + .5);
    float fade = smoothstep(.03, .22, r)*(1. - .25*r); vec3 pal = mix(cL, cR, .5 + .5*sin(a*2. + z*1.5 - t)); vec3 col = pal*(n*n*1.15 + arm*n*.95 + rib*.30)*fade;
    vec3 h = 2.2*soft(500. + 480.*q.x/r*min(1., r*1.6), max(0., .95 - r)*1.5, 40.); col += h*(.35 + n + rib*.8)*fade;
    col += vec3(1., .95, 1.)*exp(-r*r*70.)*(1. + kick*.7) + pal*exp(-r*7.)*.55; return col + 1.2*soft(p.x, y*1.1, 12.)*(1. - y)*.8; }`,

  supernova: `vec3 scene(vec2 p, float y){
    vec2 q = (p - vec2(500., B.w*.60))/B.w; float r = length(q) + .001; vec2 u = q/r; float n = fbm(u*3.1 + vec2(t*.12, -r*1.6 + t*.45)), m = fbm(q*5. - u*t*.55 + 7.);
    float ray = pow(fbm(u*6.5 + vec2(t*.10, 3.)), 3.)*3.6, breathe = 1. + .08*sin(t*1.7) + kick*.55; vec3 col = vec3(.02, .01, .05);
    float sh = 0.; for (int i = 0; i < 3; i++) { float ph = fract(t*.16 + float(i)/3.), R0 = ph*1.5; sh += exp(-abs(r - R0 - (m - .5)*.16)*17.)*(1. - ph); }
    col += mix(vec3(1., .35, .08), vec3(.45, .25, 1.), smoothstep(.1, .9, r))*(sh*(.35 + m*1.3)*.85 + n*n*exp(-r*1.5)*1.5 + ray*exp(-r*1.8)*.8*breathe);
    float ax = 500. + 490.*u.x*min(1., r*1.4); vec3 h = 2.3*soft(ax, r*1.05, 34.); col += h*(.35 + 1.5*m)*smoothstep(1.3, .2, r); col += vec3(1., .93, .8)*(.012/(r*r + .006))*.55*breathe;
    float fl = exp(-abs(q.y)*60.)*exp(-abs(q.x)*1.5) + exp(-abs(q.x)*60.)*exp(-abs(q.y)*3.); return col + vec3(.6, .75, 1.)*fl*.45*breathe + soft(p.x, y*1.2, 12.)*(1. - y)*.9; }`,
});

// ---------- drawn particles ----------
function lantern(ctx, x, y, s, c, a) {
  glow(ctx, x, y, s * 3.1, c, a * 0.55); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath(); ctx.moveTo(x - s * 0.62, y + s * 0.9); ctx.quadraticCurveTo(x - s * 1.25, y - s * 0.7, x - s * 0.5, y - s); ctx.quadraticCurveTo(x, y - s * 1.22, x + s * 0.5, y - s); ctx.quadraticCurveTo(x + s * 1.25, y - s * 0.7, x + s * 0.62, y + s * 0.9); ctx.closePath();
  ctx.fillStyle = vgrad(ctx, y - s * 1.1, y + s * 0.9, [0, css(mixc(c, [120, 20, 20], 0.55))], [0.65, css(c)], [1, css(mixc(c, WHITE, 0.7))]); ctx.fill();
  ctx.strokeStyle = css(mixc(c, [80, 10, 0], 0.6)); ctx.lineWidth = Math.max(0.8, s * 0.07); ctx.beginPath(); for (const k of [-0.35, 0.35]) { ctx.moveTo(x + k * s * 1.3, y + s * 0.9); ctx.quadraticCurveTo(x + k * s * 2.2, y - s * 0.5, x + k * s, y - s); } ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1;
}
Object.assign(DRAW, {
  lantern(ctx, p) { lantern(ctx, p.x + Math.sin(p.life * 6 + p.size) * 12, p.y, p.size, p.c, Math.min(1, p.life * 2.5)); },
  ripple(ctx, p) { // rings in the sand, flattened, spreading from the key
    ctx.strokeStyle = css(mixc(p.c, WHITE, 0.25)); ctx.lineWidth = 2.6;
    for (let i = 0; i < 4; i++) { const r = p.r * (1 - p.life) - i * 15; if (r <= 2) continue; ctx.globalAlpha = p.life * (1 - i * 0.2); ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.72, 0, Math.PI, 0); ctx.stroke(); }
  },
  shock(ctx, p) { // a wide wave of light that runs outwards along the keys and up the wall
    const q = 1 - p.life, r = p.r * (1 - p.life ** 3); ctx.globalAlpha = p.life * 0.9; ctx.strokeStyle = css(p.c); ctx.lineWidth = 2 + 20 * p.life * p.life; ctx.beginPath(); ctx.ellipse(p.x, 0, r, r * (0.5 + 0.2 * q), 0, Math.PI, 0); ctx.stroke();
    ctx.globalAlpha = p.life; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1 + 4 * p.life * p.life; ctx.stroke();
  },
  laser(ctx, p) { // a fan of beams out of the key
    const L = fx.height * 1.5, a0 = p.sweep * (1 - p.life); ctx.lineCap = 'butt';
    for (let i = 0; i < p.n; i++) { const a = -Math.PI / 2 + (i - (p.n - 1) / 2) * p.fan + a0, x2 = p.x + Math.cos(a) * L, y2 = Math.sin(a) * L; for (const [w, c, k] of [[9, p.c, 0.28], [3.4, p.c, 0.9], [1.3, WHITE, 1]]) { ctx.globalAlpha = p.life * k; ctx.strokeStyle = css(c); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p.x, 0); ctx.lineTo(x2, y2); ctx.stroke(); } }
  },
  slice(ctx, p) { // shifted colour bars
    if (Math.sin(p.life * 40 + p.w) < -0.3) return; ctx.globalAlpha = Math.min(1, p.life * 1.6) * 0.85; const j = Math.round(Math.sin(p.life * 23) * 3) * 7;
    ctx.fillStyle = 'rgba(255,0,90,0.75)'; ctx.fillRect(p.x + j - 6, p.y, p.w, p.h); ctx.fillStyle = 'rgba(0,235,255,0.75)'; ctx.fillRect(p.x + j + 6, p.y, p.w, p.h); ctx.fillStyle = css(p.c); ctx.fillRect(p.x + j, p.y, p.w, p.h);
  },
  ray(ctx, p) { // a spike of light from the key
    const L = p.r * (1 - p.life * p.life), x2 = p.x + Math.cos(p.a) * L, y2 = Math.sin(p.a) * L, w = p.size * p.life, nx = -Math.sin(p.a) * w, ny = Math.cos(p.a) * w;
    ctx.globalAlpha = p.life * 0.9; ctx.fillStyle = css(p.c); ctx.beginPath(); ctx.moveTo(p.x + nx, ny); ctx.lineTo(x2, y2); ctx.lineTo(p.x - nx, -ny); ctx.fill();
  },
  mirror(ctx, p) { // the same shape six times around a centre
    const cx = 500, cy = -fx.height * 0.52, dx = p.x - cx, dy = p.y - cy; ctx.fillStyle = css(p.c, 0.85); ctx.globalAlpha = Math.min(1, p.life * 1.6);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), x = cx + dx * c - dy * s, y = cy + dx * s + dy * c; if (y > -4) continue; ctx.save(); ctx.translate(x, y); ctx.rotate(a + (p.rot || 0)); ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(p.size * 0.6, 0); ctx.lineTo(0, p.size); ctx.lineTo(-p.size * 0.6, 0); ctx.fill(); ctx.restore(); }
  },
});
const sat = (c, k) => { const g = (c[0] + c[1] + c[2]) / 3; return c.map(v => Math.max(0, Math.min(255, g + (v - g) * k))); };

Object.assign(STYLES, {
  zen: {
    name: 'Zen Garden', R: [150, 215, 190], L: [245, 175, 110],
    note(ctx, q, s) { solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [30, 30, 40], 0.35))], [1, css(q.c)]); ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; for (let i = 1; i < 4; i++) { ctx.beginPath(); for (let y = q.y; y <= q.bottom; y += 8) ctx.lineTo(q.x + q.w * i / 4 + Math.sin(y / 18 + q.seed) * 2, y); ctx.stroke(); } ctx.restore(); },
    hit(x, c, v) { fx.add({ k: 'ripple', x, y: 0, r: 190 * v, c, decay: 0.55 }); for (let i = 0; i < 6; i++) fx.add({ k: 'petal', x: x + rnd(-8, 8), y: -4, vx: rnd(-60, 60), vy: rnd(-190, -70), drag: 0.8, decay: 0.4, size: rnd(3, 6), rot: rnd(6), vr: rnd(-2, 2), c }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 1.5) fx.add({ k: 'ripple', x, y: 0, r: 110, c, decay: 0.6 }); },
  },
  lanterns: {
    name: 'Sky Lanterns', R: [255, 190, 70], L: [255, 90, 80],
    note(ctx, q, s) { solid(ctx, q, q.w * 0.35, [0, css(mixc(q.c, [110, 20, 20], 0.55))], [1, css(mixc(q.c, WHITE, 0.25))]); ctx.strokeStyle = css(mixc(q.c, [90, 10, 0], 0.5)); ctx.lineWidth = 1.5; ctx.beginPath(); for (let y = q.bottom - 13; y > q.y + 4; y -= 13) { ctx.moveTo(q.x + 1, y); ctx.lineTo(q.x + q.w - 1, y); } ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, q.mid, q.bottom - 8, q.w * (1 + 0.12 * Math.sin(s * 11 + q.seed)), [255, 220, 150], 0.8); },
    hit(x, c, v) { fx.add({ k: 'lantern', x, y: -14, vy: rnd(-95, -60) * (0.6 + v), vx: rnd(-16, 16), decay: 0.24, size: 9 + 7 * v, c: mixc(c, [255, 150, 60], 0.5) }); for (let i = 0; i < 12 * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-10, 10), y: -4, vx: rnd(-40, 40), vy: rnd(-200, -50), drag: 0.8, decay: rnd(0.5, 0.9), size: rnd(3, 6), c: [255, 200, 110] }); },
    under(ctx) { const H = fx.height; for (const p of drift('lamps', 22, f => ({ x: rnd(-20, 1020), y: f ? rnd(-H, -H * 0.2) : -H * 0.2, s: rnd(4, 11), a: rnd(6), born: f ? 1 : 0 }), p => { p.a += fx.dt; p.born = Math.min(1, p.born + fx.dt * 0.4); p.y -= (3 + p.s * 1.3) * fx.dt; p.x += Math.sin(p.a * 0.5) * 5 * fx.dt; p.dead = p.y < -H * 1.15; })) lantern(ctx, p.x, p.y, p.s, [255, 150, 60], p.born * 0.85); },
  },
  lavalamp: {
    name: 'Lava Lamp', R: [255, 90, 190], L: [255, 160, 30],
    note(ctx, q, s) { solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [60, 0, 60], 0.35))], [1, css(q.c)]); ctx.save(); ctx.clip(); for (let i = 0; i < Math.min(8, q.h / 22 + 1); i++) { const p = ((s * 0.16 + i * 0.37 + q.seed * 0.013) % 1 + 1) % 1, r = q.w * (0.2 + 0.14 * (i % 3)); ctx.beginPath(); ctx.ellipse(q.mid + Math.sin(s + i * 2) * q.w * 0.2, q.bottom - p * q.h, r, r * 1.25, 0, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.33)'; ctx.fill(); } ctx.restore(); },
    hit(x, c, v) { for (let i = 0; i < 9 * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-14, 14), y: -8, vx: rnd(-55, 55), vy: rnd(-260, -70) * v, drag: 0.9, decay: rnd(0.28, 0.5), size: rnd(16, 38), c, a: 0.9 }); for (let i = 0; i < 6; i++) fx.add({ k: 'bubble', x: x + rnd(-14, 14), y: -8, vy: rnd(-170, -70), decay: 0.4, size: rnd(5, 13), c }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 6) fx.add({ k: 'glow', x: x + rnd(-8, 8), y: -6, vy: rnd(-120, -60), decay: 0.4, size: rnd(14, 26), c, a: 0.8 }); },
  },
  cathedral: {
    name: 'Cathedral', R: [90, 160, 255], L: [255, 95, 70],
    note(ctx, q, s) { solid(ctx, q, 3, [0, css(mixc(q.c, [0, 0, 0], 0.25))], [1, css(q.c)]); ctx.save(); ctx.clip(); const r = seeded(q.seed + 4); for (let y = q.bottom, i = 0; y > q.y && i < 24; y -= 22, i++) { ctx.fillStyle = css(mixc(q.c, r() < 0.5 ? WHITE : [255, 220, 80], 0.2 + 0.4 * r()), 0.8); ctx.beginPath(); ctx.moveTo(q.mid, y - 22); ctx.lineTo(q.x + q.w, y - 11); ctx.lineTo(q.mid, y); ctx.lineTo(q.x, y - 11); ctx.fill(); ctx.strokeStyle = '#14101c'; ctx.lineWidth = 2; ctx.stroke(); } ctx.restore(); ctx.strokeStyle = css(mixc(q.c, WHITE, 0.5)); ctx.lineWidth = 2; box(ctx, q, 3); ctx.stroke(); },
    hit(x, c, v) { fx.add({ k: 'beam', x, w: 44 * v, c, decay: 1.0, a: 0.6 }); for (let i = 0; i < 22 * v * fx.power; i++) fx.add({ k: 'shard', x: x + rnd(-16, 16), y: -rnd(4, 60), vx: rnd(-80, 80), vy: rnd(-300, -70) * v, drag: 0.7, decay: rnd(0.4, 0.7), size: rnd(4, 11), rot: rnd(6), vr: rnd(-4, 4), c: pick([c, c, [255, 215, 90], [90, 220, 140], [170, 90, 255]]) }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 9) fx.add({ k: 'glow', x: x + rnd(-14, 14), y: -4, vy: rnd(-140, -60), decay: 0.45, size: rnd(3, 6), c: mixc(c, [255, 230, 160], 0.5) }); },
  },
  plasma: {
    name: 'Plasma Ball', R: [70, 190, 255], L: [255, 70, 210],
    note(ctx, q, s) { solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [20, 0, 60], 0.6))], [1, css(mixc(q.c, WHITE, 0.15))]); ctx.save(); ctx.clip(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 2; i++) { const pts = boltPoints(q.mid, q.bottom, q.mid, q.y, q.seed + i * 99 + Math.floor(s * 11) * 41, q.w * 1.8); strokePts(ctx, pts, css(mixc(q.c, WHITE, 0.6), 0.8), 2.4); } ctx.restore(); ctx.strokeStyle = css(mixc(q.c, WHITE, 0.6)); ctx.lineWidth = 2; box(ctx, q, q.w / 2); ctx.stroke(); },
    hit(x, c, v) { fx.add({ k: 'bolt', x, x2: 500 + rnd(-24, 24), y2: -fx.height * 0.58, c, decay: 2, seed: rnd(1e6) | 0, rough: 110, size: 0.9 * v, branches: 2 }); fx.sparks(x, c, 24, 400 * v); fx.add({ k: 'ring', x, r: 130 * v, c, decay: 2 }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 9) fx.add({ k: 'bolt', x, x2: 500 + rnd(-40, 40), y2: -fx.height * 0.56, c, decay: 4.5, seed: rnd(1e6) | 0, rough: 80, size: 0.35 + 0.4 * e, branches: 1 }); },
  },
  kaleidoscope: {
    name: 'Kaleidoscope', R: [60, 235, 230], L: [255, 80, 160],
    note(ctx, q, s) { solid(ctx, q, 4, [0, css(mixc(q.c, [30, 0, 60], 0.4))], [1, css(q.c)]); ctx.save(); ctx.clip(); for (let y = q.bottom - 12, i = 0; y > q.y && i < 26; y -= 24, i++) { ctx.save(); ctx.translate(q.mid, y); ctx.rotate(s * (i % 2 ? 1 : -1) + i); ctx.fillStyle = css(hsl((s * 60 + i * 50 + q.seed) % 360 + 360, 1, 0.75), 0.85); const r = q.w * 0.42; ctx.beginPath(); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, l = k % 2 ? r * 0.42 : r; ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); } ctx.fill(); ctx.restore(); } ctx.restore(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; box(ctx, q, 4); ctx.stroke(); },
    hit(x, c, v) { for (let i = 0; i < 16 * v * fx.power; i++) fx.add({ k: 'mirror', x: x + rnd(-10, 10), y: -6, vx: rnd(-170, 170), vy: rnd(-400, -90) * v, drag: 0.8, decay: rnd(0.45, 0.8), size: rnd(5, 14), rot: rnd(6), vr: rnd(-5, 5), c: pick([c, c, hsl(rnd(360), 1, 0.65)]) }); fx.add({ k: 'ring', x, r: 150 * v, c, decay: 1.8 }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 12) fx.add({ k: 'mirror', x: x + rnd(-8, 8), y: -6, vy: rnd(-260, -140), vx: rnd(-30, 30), decay: 0.7, size: rnd(4, 8), vr: 3, c }); },
  },
  fractal: {
    name: 'Fractal', R: [70, 170, 255], L: [255, 150, 40],
    note(ctx, q, s) { solid(ctx, q, 4, [0, css(mixc(q.c, [10, 0, 50], 0.55))], [1, css(mixc(q.c, WHITE, 0.2))]); ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.3; ctx.beginPath(); for (let y = q.bottom, l = q.w * 0.5, i = 0; y > q.y && i < 30; y -= 14, i++) { const a = 0.7 + 0.25 * Math.sin(s * 2 + i * 0.6); for (const d of [-1, 1]) { ctx.moveTo(q.mid, y); ctx.lineTo(q.mid + d * Math.sin(a) * l, y - Math.cos(a) * l); ctx.lineTo(q.mid + d * Math.sin(a * 0.2) * l * 1.2, y - Math.cos(a) * l - 6); } } ctx.moveTo(q.mid, q.bottom); ctx.lineTo(q.mid, q.y); ctx.stroke(); ctx.restore(); },
    hit(x, c, v) { // a tree that grows out of the key
      const grow = (x0, a, l, d, at) => { if (!d) return; fx.queue.push({ at: fx.clock + at, run() { fx.add({ k: 'branch', x: x0[0], y: x0[1], x2: x0[0] + Math.cos(a) * l, y2: x0[1] + Math.sin(a) * l, c: mixc(c, WHITE, (6 - d) * 0.12), size: d * 1.1, decay: 1.05 }); } }); const e = [x0[0] + Math.cos(a) * l, x0[1] + Math.sin(a) * l]; for (const s of [-1, 1]) grow(e, a + s * (0.42 + 0.1 * v), l * 0.76, d - 1, at + 0.045); };
      grow([x, 0], -Math.PI / 2, 74 * v, fx.power > 0.7 ? 6 : 5, 0); fx.sparks(x, c, 12, 300 * v); },
    sustain(x, c, e, dt) { if (rnd() < dt * 20) fx.add({ k: 'spark', x: x + rnd(-8, 8), y: 0, vy: rnd(-420, -200), decay: 1.7, size: 2, c }); },
  },
  volcano: {
    name: 'Volcano', R: [255, 215, 70], L: [255, 70, 35],
    note(ctx, q, s) { solid(ctx, q, 5, [0, css(mixc(q.c, [30, 0, 0], 0.55))], [1, css(q.c)]); ctx.save(); ctx.clip(); const r = seeded(q.seed + 2); ctx.fillStyle = 'rgba(25,8,10,0.6)'; for (let i = 0; i < Math.min(18, q.h / 12); i++) { const x = q.x + r() * q.w, y = q.y + ((r() + s * 0.05) % 1) * q.h, w = 4 + r() * 8; ctx.beginPath(); for (let k = 0; k < 5; k++) ctx.lineTo(x + Math.cos(k * 1.26 + i) * w, y + Math.sin(k * 1.26 + i) * w * 0.7); ctx.fill(); } ctx.restore(); ctx.strokeStyle = css(mixc(q.c, WHITE, 0.4)); ctx.lineWidth = 2; box(ctx, q, 5); ctx.stroke(); },
    hit(x, c, v) { for (let i = 0; i < 34 * v * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-7, 7), y: -4, vx: rnd(-160, 160), vy: rnd(-560, -160) * v, g: 620, decay: rnd(0.5, 0.9), size: rnd(4, 12), c: rnd() < 0.3 ? [255, 230, 140] : c, bounce: true }); fx.erupt = Math.min(1.5, (fx.erupt || 0) + 0.5 * v); },
    sustain(x, c, e, dt) { if (rnd() < dt * 30) fx.add({ k: 'glow', x: x + rnd(-7, 7), y: -4, vx: rnd(-40, 40), vy: rnd(-330, -160), g: 420, decay: 0.9, size: rnd(4, 9), c }); },
    over() { fx.erupt = Math.max(0, (fx.erupt || 0) - fx.dt * 0.8); const n = (8 + 95 * fx.erupt) * fx.power * fx.dt; for (let i = 0; i < n; i++) if (n > 1 || rnd() < n) fx.add({ k: 'spark', x: 500 + rnd(-22, 22), y: -fx.height * 0.5, vx: rnd(-150, 150) * (0.6 + fx.erupt), vy: -rnd(140, 330) * (0.8 + 0.5 * fx.erupt), g: 330, decay: rnd(0.5, 0.8), size: rnd(2, 4.5), c: pick([[255, 90, 20], [255, 170, 50], [255, 235, 150]]) }); },
  },
  laser: {
    name: 'Laser Show', R: [40, 255, 170], L: [255, 50, 120],
    note(ctx, q, s) { solid(ctx, q, 4, [0, css(mixc(q.c, [0, 0, 0], 0.55))], [1, css(mixc(q.c, [0, 0, 0], 0.1))]); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = css(q.c, 0.45); ctx.lineWidth = 8; box(ctx, q, 4); ctx.stroke(); ctx.strokeStyle = css(mixc(q.c, WHITE, 0.5)); ctx.lineWidth = 2.4; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; const y = q.bottom - ((s * 1.4 + q.seed * 0.1) % 1 + 1) % 1 * q.h; ctx.fillRect(q.x, y, q.w, Math.min(5, q.bottom - y)); },
    hit(x, c, v) { fx.add({ k: 'laser', x, c, n: 5, fan: 0.16 + rnd(0.1), sweep: rnd(-0.6, 0.6), decay: 1.5 }); fx.sparks(x, c, 20, 480 * v); },
    sustain(x, c, e, dt) { if (rnd() < dt * 5) fx.add({ k: 'laser', x, c, n: 1, fan: 0, sweep: rnd(-0.9, 0.9), decay: 2.4 }); },
  },
  glitch: {
    name: 'Glitch', R: [0, 245, 255], L: [255, 230, 0],
    note(ctx, q, s) {
      const j = Math.sin(s * 31 + q.seed) > 0.86 ? 5 : 2.5; ctx.fillStyle = 'rgba(255,0,90,0.8)'; ctx.fillRect(q.x - j, q.y, q.w, q.h); ctx.fillStyle = 'rgba(0,120,255,0.8)'; ctx.fillRect(q.x + j, q.y, q.w, q.h); ctx.fillStyle = css(q.c); ctx.fillRect(q.x, q.y, q.w, q.h);
      const r = seeded(q.seed + Math.floor(s * 9) * 13); for (let i = 0; i < Math.min(7, q.h / 22); i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.7)'; ctx.fillRect(q.x, q.y + r() * q.h * 0.95, q.w * (0.3 + r() * 0.7), 3 + r() * 4); } },
    hit(x, c, v) { for (let i = 0; i < 12 * fx.power; i++) fx.add({ k: 'slice', x: x + rnd(-150, 90) * v, y: -rnd(6, fx.height * 0.9), w: rnd(24, 130), h: pick([4, 7, 12, 18]), decay: rnd(1.4, 3.2), c }); for (let i = 0; i < 20 * fx.power; i++) fx.add({ k: 'pixel', x, y: -6, vx: rnd(-330, 330) * v, vy: rnd(-520, -80) * v, g: 420, decay: rnd(0.8, 1.5), size: pick([5, 10, 15]), c: pick([c, WHITE, [255, 0, 90], [0, 235, 255]]) }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 14) fx.add({ k: 'slice', x: x + rnd(-50, 10), y: -rnd(6, 220), w: rnd(20, 60), h: pick([3, 6, 10]), decay: 4, c }); },
  },
  wormhole: {
    name: 'Wormhole', R: [90, 130, 255], L: [255, 90, 60],
    note(ctx, q, s) { solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [30, 0, 60], 0.6))], [0.7, css(q.c)], [1, css(mixc(q.c, WHITE, 0.55))]); ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2.2; for (let y = q.bottom + 10 - ((s * 60) % 20); y > q.y - 10; y -= 20) { ctx.beginPath(); ctx.moveTo(q.x, y - 7); ctx.lineTo(q.mid, y); ctx.lineTo(q.x + q.w, y - 7); ctx.stroke(); } ctx.restore(); },
    hit(x, c, v) { for (let i = 0; i < 46 * v * fx.power; i++) fx.add({ k: 'orbit', x, y: -1, x0: x + rnd(-40, 40), turn: (rnd() < 0.5 ? 1 : -1) * rnd(3, 7), decay: rnd(0.5, 1), size: rnd(1.6, 4.4), c: rnd() < 0.3 ? WHITE : c }); fx.add({ k: 'shock', x, r: 260 * v, c, decay: 1.9 }); fx.warp = 1; },
    sustain(x, c, e, dt) { if (rnd() < dt * 40) fx.add({ k: 'orbit', x, y: -1, x0: x + rnd(-14, 14), turn: rnd(3, 6), decay: 0.8, size: 2.4, c }); },
    over(ctx) { STYLES.hyperspace.over(ctx); },
  },
  supernova: {
    name: 'Supernova', R: [120, 190, 255], L: [255, 130, 40],
    note(ctx, q, s) { solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [50, 0, 40], 0.5))], [0.75, css(q.c)], [1, css(mixc(q.c, WHITE, 0.75))]); ctx.globalCompositeOperation = 'lighter'; glow(ctx, q.mid, q.bottom - 5, q.w * (1.9 + 0.3 * Math.sin(s * 17 + q.seed)), q.c, 0.9); const r = seeded(q.seed + 6); for (let i = 0; i < Math.min(10, q.h / 12); i++) glow(ctx, q.x + r() * q.w, q.y + ((r() + s * 0.4) % 1) * q.h, 6, WHITE, 0.7); },
    hit(x, c, v) { const n = Math.round(11 * v * fx.power); for (let i = 0; i < n; i++) fx.add({ k: 'ray', x, a: -Math.PI * rnd(0.06, 0.94), r: rnd(170, 480) * v, size: rnd(4, 11), c: rnd() < 0.35 ? WHITE : c, decay: rnd(1.3, 2.4) }); fx.add({ k: 'shock', x, r: 330 * v, c, decay: 1.7 }); fx.sparks(x, mixc(c, [255, 230, 170], 0.4), 42, 640 * v, { g: 60, drag: 1.4 }); fx.add({ k: 'flash', x, y: 0, r: 170 * v, c, decay: 2.6 }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 36) fx.add({ k: 'spark', x: x + rnd(-10, 10), y: 0, vx: rnd(-90, 90), vy: rnd(-680, -320), decay: 1.5, size: 3, c }); },
  },
});
DRAW.branch = (ctx, p) => { ctx.globalAlpha = Math.min(1, p.life * 1.5); const k = Math.min(1, (1 - p.life) * 14); for (const [w, c] of [[p.size * 2.4, css(p.c, 0.3)], [p.size, css(p.c)]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (p.x2 - p.x) * k, p.y + (p.y2 - p.y) * k); ctx.stroke(); } };

// ---------- all looks, from calm (1) to extreme (4) ----------
{
  const order = { original: 1, blueprint: 1.1, zen: 1.2, lanterns: 1.3, fireflies: 1.4, snowfall: 1.5, starrynight: 1.6, blossom: 1.7, ink: 2, aurora: 2.1, deepsea: 2.2, candy: 2.3, lavalamp: 2.4, cathedral: 2.5, coderain: 2.6, crystal: 2.7, arcade: 2.8,
    synthwave: 3, neoncity: 3.1, disco: 3.2, plasma: 3.3, blackhole: 3.4, volcano: 3.5, fractal: 3.6, kaleidoscope: 3.7, inferno: 4, fireworks: 4.1, thunder: 4.2, laser: 4.3, hyperspace: 4.4, glitch: 4.5, wormhole: 4.6, supernova: 4.7 };
  const all = Object.entries(STYLES).sort((a, b) => order[a[0]] - order[b[0]]);
  for (const id in STYLES) delete STYLES[id];
  for (const [id, s] of all) STYLES[id] = Object.assign(s, { wild: order[id] });
}
