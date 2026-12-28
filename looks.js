'use strict';
// More looks, each built around one picture you recognise at once. Same rules as styles.js.

Object.assign(SCENES, {
  blackhole: `vec3 scene(vec2 p, float y){
    vec2 q = (p - vec2(500., B.w*.60))/92.; float r = length(q);
    float st = step(.9965, h2(floor((p + normalize(q)*60./(r + .4))/3.)));
    vec2 e = vec2(q.x, q.y*4.6 + q.x*.5); float d = length(e), a = t*1.5/(.4 + d*.5);
    vec2 w = mat2(cos(a), -sin(a), sin(a), cos(a))*e;
    float n = fbm(w*2.2 + 9.), gas = smoothstep(1.35, 1.7, d)*smoothstep(4.6, 1.6, d)*(.25 + 1.5*n);
    float front = max(step(e.y, 0.), smoothstep(.98, 1.04, r));
    vec3 hot = mix(vec3(1., .32, .05), vec3(1., .9, .7), smoothstep(3.4, 1.5, d))*(1. - .32*clamp(q.x/2., -1., 1.));
    float ring = exp(-abs(r - 1.1)*13.) + .4*exp(-abs(r - 1.32)*6.)*(.5 + n);
    vec3 col = vec3(.75, .85, 1.)*st*.5*smoothstep(1., 1.3, r) + hot*ring*1.1*smoothstep(.95, 1.04, r) + hot*gas*front*1.15;
    col += vec3(.22, .07, .30)*exp(-r*.55)*.6*smoothstep(.95, 1.2, r);
    float pull = smoothstep(0., .62, y); float x = 500. + (p.x - 500.)/(1.02 - .8*pull*pull);
    vec3 h = y < .6 ? soft(x + sin(y*9. - t*2.)*18.*y, y*1.7, 9.) : vec3(0.);
    return col + h*(.35 + 1.1*n)*smoothstep(1., 1.5, r)*(1. - pull*.4); }`,

  neoncity: `vec3 scene(vec2 p, float y){
    vec3 col = mix(vec3(.34, .05, .30), vec3(.02, .02, .10), smoothstep(.0, 1., y));
    for (int k = 0; k < 2; k++) { float f = float(k), W = 62. + f*22.;
      float id = floor((p.x + f*31.)/W), fx0 = fract((p.x + f*31.)/W), top = (.62 - f*.20) + (.34 - f*.10)*h1(id*3.7 + f*11.);
      float body = step(y, top)*step(.04, fx0)*step(fx0, .96);
      vec2 c = vec2(fx0*(5. + f), p.y/(13. + f*3.)), i = floor(c), g = fract(c);
      float win = step(.22, g.x)*step(g.x, .78)*step(.25, g.y)*step(g.y, .75)*step(.6, c.x)*step(c.x, 4.4 + f);
      float on = step(.62, h2(vec2(i.x + id*7. + f*50., i.y + floor(t*.12 + h1(id)*5.))));
      vec3 lamp = mix(vec3(1., .72, .35), vec3(.35, .8, 1.), step(.6, h1(id*5.1 + f)));
      vec3 h = 1.7*soft((id + .5)*W - f*31., i.y*(13. + f*3.)/B.w*.8, W*.3);
      float edge = smoothstep(.02, .0, abs(y - top))*step(.04, fx0)*step(fx0, .96);
      vec3 neon = .5 + .5*cos(6.283*(h1(id*2.3 + f) + vec3(.0, .33, .67)));
      col = mix(col, vec3(.018, .016, .05) + f*vec3(.0, .004, .012) + win*(lamp*on*(.30 + .22*f) + h*1.5) + h*.10, body) + neon*edge*.75; }
    float rr = h2(vec2(floor(p.x/3.), floor((p.y + t*620.)/46.)));
    return col + vec3(.5, .6, .9)*step(.975, rr)*smoothstep(1., 0., fract((p.y + t*620.)/46.))*.22; }`,

  blossom: `vec3 scene(vec2 p, float y){
    vec3 sky = mix(vec3(.50, .16, .30), vec3(.07, .04, .20), smoothstep(.05, 1., y));
    float d = length(p - vec2(500., B.w*.63)); float cr = fbm(p/34.);
    sky += vec3(1., .72, .74)*exp(-max(d - 92., 0.)/75.)*.42;
    sky = mix(sky, vec3(1., .86, .80)*(.72 + .25*cr), smoothstep(94., 91., d));
    float cl = smoothstep(.52, .78, fbm(vec2(p.x/190. - t*.03, p.y/34.))); sky = mix(sky, vec3(.62, .26, .42), cl*.45);
    float m = .44 - abs(p.x - 500.)/760.; m = min(m, .405 + .012*sin(p.x/9.)) + .012*fbm(vec2(p.x/22., 1.));
    float mt = smoothstep(.006, -.006, y - m), snow = smoothstep(.27, .33, y + .07*sin(p.x/13.)*ns(vec2(p.x/17., 3.)));
    sky = mix(sky, mix(vec3(.13, .07, .22), vec3(.86, .74, .86), snow), mt*.92);
    vec3 h = 1.8*soft(p.x + (fbm(vec2(p.x/90., p.y/70. - t*.5)) - .5)*150.*y, y*2.2, 20.);
    return sky*.72 + h*(1. - y*.5)*.8; }`,

  fireflies: `vec3 scene(vec2 p, float y){
    float fog = fbm(vec2(p.x/170. + t*.06, p.y/90. - t*.03));
    vec3 col = mix(vec3(.02, .13, .10), vec3(.03, .20, .22), y)*(.5 + fog) + vec3(.35, .75, .55)*exp(-length(p - vec2(500., B.w*.85))/210.)*.6;
    for (int k = 0; k < 3; k++) { float f = float(k), W = 210. - f*38.; float x = p.x + f*77., id = floor(x/W);
      float c = (.25 + .5*h1(id*3.1 + f*9.))*W, w = (7. + 9.*h1(id + f*4.))*(.6 + .4*f)*(1. + .9*exp(-y*9.));
      float tr = smoothstep(w + 2., w - 2., abs(fract(x/W)*W - c + 7.*sin(p.y/70. + id*3.)));
      float leaf = smoothstep(.0, .05, y - (.86 - .05*f) + .34*(fbm(vec2(x/38. + f*7., p.y/38.)) - .5));
      float bush = smoothstep(.02, -.02, y - .05 - .16*fbm(vec2(x/30. + f*13., 2. + f)) + (2. - f)*-.03);
      col = mix(col, vec3(.012, .06, .055)*(2.4 - f)*(.7 + .5*fog), max(max(tr, leaf), bush)*.92); }
    vec3 h = 1.9*soft(p.x + (fog - .5)*180.*y, y*2., 26.);
    return col + h*(.25 + fog)*(1.1 - y*.7); }`,

  snowfall: `vec3 scene(vec2 p, float y){
    vec3 col = mix(vec3(.16, .30, .52), vec3(.015, .035, .13), smoothstep(.2, 1., y));
    float d = length(p - vec2(720., B.w*.83)); col += vec3(.75, .85, 1.)*(smoothstep(27., 25., d)*.9 + exp(-d/70.)*.35);
    float m1 = .36 + .36*(1. - abs(2.*fract(p.x/420. + .31) - 1.)) + .07*(ns(vec2(p.x/34., 1.)) - .5) + .03*ns(vec2(p.x/9., 4.));
    float face = smoothstep(.35, .65, fbm(vec2(p.x/26. + p.y/38., p.y/60.)));
    col = mix(col, mix(vec3(.10, .17, .33), vec3(.62, .74, .92), face*smoothstep(-.34, -.05, y - m1)), smoothstep(.004, -.004, y - m1)*.85);
    for (int k = 0; k < 2; k++) { float f = float(k), W = 46. + f*26., x = p.x + f*19., id = floor(x/W), hh = (.20 + .15*h1(id*2.9 + f*5.))*(1. - f*.12);
      float base = .16 - f*.09, q = (y - base)/hh, saw = 1. - fract(q*4.5)*.42;
      float tree = step(0., q)*step(q, 1.)*smoothstep(1., .85, abs(fract(x/W) - .5)*W/((1. - q)*hh*B.w*.30*saw + .5));
      col = mix(col, mix(vec3(.02, .07, .12), vec3(.70, .82, .95), step(.70, fract(q*4.5))*.75), tree);
      float gr = base + .02*sin(p.x/(90. + f*40.) + f*2.); col = mix(col, vec3(.46, .60, .84)*(.55 + .25*f), smoothstep(.006, -.006, y - gr)); }
    float s = 0.; for (int k = 0; k < 3; k++) { float f = float(k), z = 26. + f*17.; vec2 q = vec2(p.x + sin(t*.7 + p.y/70. + f)*9. - t*12., p.y + t*(38. + f*26.))/z, i = floor(q);
      vec2 o = .25 + .5*vec2(h2(i + f*7.), h2(i + 31. + f)); s += smoothstep(.085 + .02*f, .0, length(fract(q) - o))*step(.45, h2(i + 77.)); }
    vec3 h = 1.7*soft(p.x + sin(p.y/50. - t)*14.*y, y*2., 18.);
    return col*.72 + vec3(.9, .95, 1.)*s*.75 + h*(1. - y*.5)*.85; }`,

  disco: `vec3 scene(vec2 p, float y){
    vec3 col = vec3(.045, .012, .085); vec2 c = vec2(500., B.w*.78); float R0 = B.w*.185; vec2 q = (p - c)/R0; float r = length(q), a = atan(q.x, -q.y);
    for (int k = 0; k < 6; k++) { float f = float(k), s = (f - 2.5)*.46 + .20*sin(t*.55 + f*1.9);
      vec3 hue = .5 + .5*cos(6.283*(f/6. + vec3(.0, .33, .67))); col += hue*smoothstep(.085, .0, abs(a - s))*exp(-r*.16)*.42*step(1., r); }
    float hz = .34;
    if (y < hz) { float z = 1./(hz + .06 - y); vec2 g = vec2((p.x - 500.)*z/330., z*1.25); vec2 i = floor(g), f = abs(fract(g) - .5);
      float tile = smoothstep(.48, .43, max(f.x, f.y)); vec3 hue = .5 + .5*cos(6.283*(h2(i + 5.) + floor(t*1.6 + h2(i)*4.)*.37 + vec3(.0, .33, .67)));
      vec3 h = 1.8*soft(500. + (i.x + .5)*330./z, max(0., y*2.2), 26.);
      col += tile*(hue*.30*step(.35, h2(i + floor(t*1.6)*3.)) + .04 + h*1.5); }
    else { vec2 g = vec2(a*3.2 + t*.35, r*2.1); vec2 i = floor(g), f = fract(g) - .5; float dot0 = smoothstep(.20, .05, length(f*vec2(1., 1.)))*step(.66, h2(i + 3.));
      col += (.6 + .4*cos(6.283*(h2(i) + vec3(.0, .33, .67))))*dot0*.42*step(1.25, r); col += 1.1*soft(p.x, .05 + (y - hz)*1.1, 60.)*(1.15 - y); }
    if (r < 1.) { float zz = sqrt(1. - r*r); vec2 s = vec2(atan(q.x, zz)*4.4 + t*.45, asin(q.y)*4.4); vec2 i = floor(s), f = abs(fract(s) - .5);
      float sp = pow(h2(i + floor(t*2.2)), 3.); vec3 hue = .6 + .4*cos(6.283*(h2(i) + vec3(.0, .33, .67)));
      col = (hue*(.22 + .3*zz) + sp*1.1)*smoothstep(.5, .42, max(f.x, f.y)) + .03; }
    col += vec3(.7)*step(abs(p.x - 500.), 1.2)*step(c.y + R0, p.y);
    return col; }`,

  starrynight: `vec3 scene(vec2 p, float y){
    vec2 q = p/B.w; float glow0 = 0., rings = 0.; vec2 flow = vec2(1., .25*sin(q.x*3.));
    for (int k = 0; k < 7; k++) { float f = float(k); vec2 c = vec2(.18 + f*.34 + .08*h1(f*3.), .60 + .32*h1(f*7.1 + 2.)); if (k == 6) c = vec2(1.98, .80);
      float s = k == 6 ? .115 : .040 + .035*h1(f + 4.); vec2 d = q - c; float r = length(d);
      flow += vec2(-d.y, d.x)/(r*r + .012)*.055; glow0 += smoothstep(s, s*.55, r) + .75*exp(-max(r - s, 0.)/(s*1.1)); }
    vec2 sw = q - vec2(1.12, .62); float sr = length(sw); flow += vec2(-sw.y, sw.x)/(sr*sr + .02)*.34;
    vec2 s2 = q - vec2(1.42, .54); flow -= vec2(-s2.y, s2.x)/(dot(s2, s2) + .02)*.16;
    flow = normalize(flow); vec2 nrm = vec2(-flow.y, flow.x);
    float n = 0., amp = 0.; for (int k = -3; k <= 3; k++) { vec2 u = q + flow*float(k)*.011 - flow*fract(t*.10)*.0; n += ns(u*78. + vec2(sin(t*.5), cos(t*.4))*.7); amp += 1.; } n /= amp;
    float st = smoothstep(.36, .64, n), band = .5 + .5*sin(sr*34. - t*1.1 + 2.*n);
    float curl = exp(-sr*sr*13.);
    vec3 col = mix(vec3(.03, .08, .32), vec3(.16, .38, .72), st); col = mix(col, vec3(.55, .76, .86), curl*band*st*.8);
    col = mix(col, mix(vec3(.95, .62, .10), vec3(1., .93, .55), st), clamp(glow0, 0., 1.)*(.55 + .45*st));
    vec3 h = 1.9*soft(p.x + (n - .5)*150.*y + flow.y*26.*y, y*2.1, 15.); col = col*.70 + h*(.35 + .9*st)*(1.05 - y*.5);
    float hill = .17 + .05*sin(q.x*4.2) + .03*sin(q.x*9.); col = mix(col, mix(vec3(.02, .07, .17), vec3(.08, .20, .34), st) + h*.4, smoothstep(.008, -.008, y - hill));
    float cy = abs(q.x - .33 - .012*sin(y*22. + t*.6)) - .085*pow(max(0., 1. - y/.93), .75)*(.72 + .28*sin(y*31. + n*4.)); col = mix(col, mix(vec3(.01, .035, .04), vec3(.07, .16, .11), st), smoothstep(.006, -.004, cy));
    return col; }`,

  blueprint: `vec3 scene(vec2 p, float y){
    vec2 a = abs(fract(p/20. + .5) - .5)*20., b = abs(fract(p/100. + .5) - .5)*100.;
    float fine = smoothstep(1.3, .2, min(a.x, a.y)), bold = smoothstep(1.7, .4, min(b.x, b.y)), paper = fbm(p/45.);
    vec3 col = vec3(.015, .115, .34)*(.75 + .5*paper) + vec3(.25, .50, .85)*(fine*.16 + bold*.30);
    float hatch = smoothstep(1.6, .4, abs(fract((p.x + p.y)/11.) - .5)*11.*.7);
    vec3 h = hist(p.x, y*1.5);
    return col*.85 + h*(.18 + hatch*.85)*(1.05 - y*.6); }`,

  candy: `vec3 scene(vec2 p, float y){
    vec3 col = mix(vec3(.36, .07, .24), vec3(.13, .07, .32), y);
    vec2 g = p/62. + vec2(0., -t*.1), i = floor(g); vec2 o = fract(g) - .5; float dt0 = smoothstep(.17, .13, length(o)); col += dt0*(.5 + .5*cos(6.283*(h2(i) + vec3(.0, .33, .67))))*.16;
    for (int k = 0; k < 3; k++) { float f = float(k); vec2 c = k == 0 ? vec2(500., .64) : (k == 1 ? vec2(205., .53) : vec2(800., .55)); float R0 = k == 0 ? 105. : 68.;
      vec2 q = p - vec2(c.x, c.y*B.w); float r = length(q)/R0, a = atan(q.y, q.x);
      float stick = step(abs(q.x), R0*.055)*step(q.y, 0.); col = mix(col, vec3(.85, .80, .84), stick*.75);
      float s = sin(a*3. + r*8.5 - t*(.9 + f*.2)); vec3 A = k == 0 ? vec3(1., .16, .45) : (k == 1 ? vec3(.10, .75, .85) : vec3(.62, .30, 1.));
      vec3 pop = mix(A, vec3(1., .93, .90), smoothstep(-.12, .12, s))*(.95 - .35*r*r) + .35*smoothstep(.30, .0, length(q/R0 - vec2(-.38, .45)));
      col = mix(col, pop*.78, smoothstep(1., .975, r)); }
    vec3 h = 1.7*soft(p.x + sin(p.y/34. - t*2.)*12.*y, y*2., 16.);
    return col + h*(1. - y*.5)*.8; }`,
});

// ---------- drawn particles ----------
const flat = c => css(c);
const BLOSSOM = [[232, 112, 160], [245, 165, 195], [214, 84, 140]];
const SPRINKLE = [[255, 90, 150], [90, 225, 235], [255, 220, 80], [175, 120, 255], [255, 255, 255], [130, 240, 140]];
function petal(ctx, x, y, size, rot, c, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, 0.55 + 0.45 * Math.sin(rot * 1.7)); ctx.globalAlpha = a;
  ctx.beginPath(); ctx.moveTo(0, size); ctx.bezierCurveTo(-size * 1.1, size * 0.2, -size * 0.7, -size, 0, -size * 0.65); ctx.bezierCurveTo(size * 0.7, -size, size * 1.1, size * 0.2, 0, size);
  ctx.fillStyle = flat(c); ctx.fill(); ctx.restore();
}
function flower(ctx, x, y, r, rot = 0) {
  for (let i = 0; i < 5; i++) { const a = rot + i * Math.PI * 2 / 5; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.4, a, 0, 7); ctx.fillStyle = flat(BLOSSOM[i % 2]); ctx.fill(); }
  ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, 7); ctx.fillStyle = '#ffd9a0'; ctx.fill();
}
function flakeShape(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + i * Math.PI / 3, dx = Math.cos(a), dy = Math.sin(a); ctx.moveTo(x, y); ctx.lineTo(x + dx * r, y + dy * r);
    for (const s of [-1, 1]) { const b = a + s * 0.8; ctx.moveTo(x + dx * r * 0.55, y + dy * r * 0.55); ctx.lineTo(x + dx * r * 0.55 + Math.cos(b) * r * 0.38, y + dy * r * 0.55 + Math.sin(b) * r * 0.38); }
  }
  ctx.stroke();
}
// little drawings for Blueprint, in a box one unit wide, origin at the bottom centre: [kind, ...points] in drawing order
const PLANS = [
  g => { g.rect(-0.5, -1, 1, 1); g.moveTo(0, 0); g.lineTo(0, -1); g.moveTo(-0.5, -0.5); g.lineTo(0.5, -0.5); g.moveTo(-0.6, 0); g.lineTo(0.6, 0); },              // window
  g => { g.moveTo(-0.5, 0); g.lineTo(-0.5, -1); g.arc(-0.5, 0, 1, -Math.PI / 2, 0); g.lineTo(-0.5, 0); },                                                      // door in plan
  g => { for (let i = 0; i < 6; i++) { g.moveTo(-0.6 + i * 0.2, -i / 6); g.lineTo(-0.6 + i * 0.2, -(i + 1) / 6); g.lineTo(-0.4 + i * 0.2, -(i + 1) / 6); } g.moveTo(-0.6, -0.5); g.lineTo(0.6, -1.5); }, // stairs
  g => { g.moveTo(-0.5, 0); g.lineTo(-0.5, -0.7); g.lineTo(0, -1.15); g.lineTo(0.5, -0.7); g.lineTo(0.5, 0); g.closePath(); g.rect(-0.14, -0.4, 0.28, 0.4); g.moveTo(-0.65, -0.565); g.lineTo(0, -1.15); g.lineTo(0.65, -0.565); }, // house
  g => { g.moveTo(-0.5, 0); g.lineTo(-0.5, -0.6); g.arc(0, -0.6, 0.5, Math.PI, 0); g.lineTo(0.5, 0); g.moveTo(-0.35, 0); g.lineTo(-0.35, -0.6); g.arc(0, -0.6, 0.35, Math.PI, 0); g.lineTo(0.35, 0); }, // arch
  g => { g.moveTo(0.5, -0.6); g.arc(0, -0.6, 0.5, 0, Math.PI * 2); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(0, -0.6); g.lineTo(Math.cos(a) * 0.42, -0.6 + Math.sin(a) * 0.42); } }, // tree in plan
];

Object.assign(DRAW, {
  petal(ctx, p) { petal(ctx, p.x + Math.sin(p.life * 7 + p.size) * 9, p.y, p.size, p.rot || 0, p.c, Math.min(1, p.life * 2)); },
  flake(ctx, p) { ctx.globalAlpha = Math.min(1, p.life * 1.8); ctx.strokeStyle = css(mixc(p.c, WHITE, 0.6)); ctx.lineWidth = 1.7; flakeShape(ctx, p.x, p.y, p.size, p.rot || 0); },
  sprinkle(ctx, p) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0); ctx.globalAlpha = Math.min(1, p.life * 2); ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath(); ctx.moveTo(-p.size, 0); ctx.lineTo(p.size, 0); ctx.strokeStyle = css(p.c); ctx.lineWidth = p.size * 0.75; ctx.stroke(); ctx.restore();
  },
  firefly(ctx, p) { glow(ctx, p.x + Math.sin(p.life * 9 + p.size * 5) * 16, p.y + Math.cos(p.life * 7 + p.size) * 6, p.size * (1.2 + 0.5 * Math.sin(p.life * 20 + p.size * 9)), p.c, Math.min(1, p.life * 2)); },
  orbit(ctx, p) { // debris spiralling into the hole
    const cx = 500, cy = -fx.height * 0.6, q = 1 - p.life, e = q * q * (3 - 2 * q), dx = p.x0 - cx, dy = -cy, a = e * p.turn, s = 1 - 0.86 * e;
    const at = b => { const f = Math.max(0, e - b), k = 1 - 0.86 * f, c = Math.cos(f * p.turn), n = Math.sin(f * p.turn); return [cx + (dx * c - dy * n) * k, cy + (dx * n + dy * c) * k]; };
    const A = at(0), Z = at(0.03); if (A[1] > 0 && Z[1] > 0) return;
    ctx.globalAlpha = Math.min(1, p.life * 3, 0.95); ctx.strokeStyle = css(mixc(p.c, WHITE, e * 0.5)); ctx.lineWidth = p.size * (0.4 + s); ctx.beginPath(); ctx.moveTo(...Z); ctx.lineTo(...A); ctx.stroke();
  },
  star5(ctx, p) { // a painted star with rings
    glow(ctx, p.x, p.y, p.size * 2.1, p.c, p.life * 0.9); ctx.strokeStyle = css(mixc(p.c, WHITE, 0.4)); ctx.lineCap = 'round';
    for (let r = 1; r <= 3; r++) { ctx.globalAlpha = p.life * (1.1 - r * 0.28); ctx.lineWidth = 3.4 - r * 0.6; ctx.setLineDash([p.size * 0.32, p.size * 0.22]); ctx.lineDashOffset = p.life * 30 * (r % 2 ? 1 : -1); ctx.beginPath(); ctx.arc(p.x, p.y, p.size * r * 0.42, 0, 7); ctx.stroke(); }
    ctx.setLineDash([]);
  },
  plan(ctx, p) { // a drawing that draws itself
    const q = 1 - p.life; ctx.save(); ctx.translate(p.x, p.y); ctx.beginPath(); ctx.save(); ctx.scale(p.size, p.size); PLANS[p.i](ctx); ctx.restore();
    ctx.setLineDash([p.size * 7]); ctx.lineDashOffset = p.size * 7 * Math.max(0, 1 - q * 3.2); ctx.globalAlpha = Math.min(1, p.life * 2.2);
    ctx.strokeStyle = css(mixc(p.c, WHITE, 0.55)); ctx.lineWidth = 2.2; ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 1.1; const w = p.size * 0.6; ctx.beginPath(); ctx.moveTo(-w, 9); ctx.lineTo(w, 9); for (const s of [-w, w]) { ctx.moveTo(s - 3, 12); ctx.lineTo(s + 3, 6); } ctx.stroke(); // dimension line
    ctx.fillStyle = '#fff'; ctx.font = '600 11px Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText(p.text, 0, 22); ctx.restore();
  },
});

// things that drift through the picture all the time
function drift(key, count, make, step) {
  const list = (fx[key] ||= Array.from({ length: count }, () => make(true)));
  for (let i = 0; i < list.length; i++) { step(list[i]); if (list[i].dead) list[i] = make(false); }
  return list;
}
// a drawing that never changes is painted once and reused
function cached(key, w, h, paint) {
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); g.scale(2, 2); paint(g); return (fx[key] = c);
}
const solid = (ctx, q, r, ...stops) => { ctx.fillStyle = vgrad(ctx, q.y, q.bottom, ...stops); box(ctx, q, r); ctx.fill(); };

Object.assign(STYLES, {
  blackhole: {
    name: 'Black Hole', R: [110, 195, 255], L: [255, 145, 40],
    note(ctx, q, s) {
      solid(ctx, q, 4, [0, css(mixc(q.c, [40, 0, 70], 0.75))], [0.65, css(q.c)], [1, css(mixc(q.c, WHITE, 0.7))]);
      ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.6; // light bending along the note
      for (let y = q.bottom - ((s * 40) % 24); y > q.y - 12; y -= 24) { ctx.beginPath(); ctx.ellipse(q.mid, y, q.w * 0.7, 8, 0, 0, Math.PI); ctx.stroke(); }
      ctx.restore();
    },
    hit(x, c, v) {
      for (let i = 0; i < 40 * v * fx.power; i++) fx.add({ k: 'orbit', x, y: -1, x0: x + rnd(-26, 26), turn: (x < 500 ? 1 : -1) * rnd(1.8, 4.4), decay: rnd(0.42, 0.85), size: rnd(1.4, 3.6), c: rnd() < 0.25 ? WHITE : c });
      fx.add({ k: 'ring', x, r: 90 * v, c, decay: 2.4 });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 28) fx.add({ k: 'orbit', x, y: -1, x0: x + rnd(-12, 12), turn: (x < 500 ? 1 : -1) * rnd(2, 3.4), decay: 0.6, size: 2, c }); },
  },

  neoncity: {
    name: 'Neon City', R: [0, 240, 255], L: [255, 60, 170],
    note(ctx, q, s) {
      solid(ctx, q, 5, [0, css(mixc(q.c, [10, 0, 40], 0.6))], [1, css(mixc(q.c, [10, 0, 40], 0.22))]);
      const flicker = 0.85 + 0.15 * Math.sin(s * 40 + q.seed) * (Math.sin(s * 1.3 + q.seed) > 0.9 ? 1 : 0);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = flicker; // a neon tube bent around the note
      ctx.strokeStyle = css(q.c, 0.4); ctx.lineWidth = 9; box(ctx, q, 5); ctx.stroke(); ctx.strokeStyle = css(q.c); ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    },
    hit(x, c, v) {
      fx.add({ k: 'beam', x, w: 20 * v, c, decay: 2.2 }); fx.sparks(x, c, 18, 360 * v);
      for (const d of [-1, 1]) for (let i = 0; i < 4; i++) fx.add({ k: 'spark', x, y: -3 - i * 5, vx: d * rnd(300, 640), drag: 0.8, decay: 1.5, size: 3, c: d < 0 ? [255, 50, 60] : [255, 245, 220] }); // tail lights and headlights
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 10) fx.add({ k: 'spark', x: x + rnd(-8, 8), y: 0, vy: rnd(-380, -200), decay: 1.7, size: 2, c }); },
    over(ctx) { // traffic in the sky
      for (const p of drift('cars', 16, () => ({ x: rnd(-40, 1040), y: pick([0.93, 0.80, 0.42, 0.30]) + rnd(-0.02, 0.02), v: rnd(50, 130) }), p => { p.d = Math.round(p.y * 20) % 2 ? 1 : -1; p.x += p.d * p.v * fx.dt; if (p.x < -60) p.x = 1050; if (p.x > 1060) p.x = -50; })) {
        const c = p.d > 0 ? [255, 235, 190] : [255, 60, 70], y = -p.y * fx.height; ctx.globalAlpha = 0.8; ctx.strokeStyle = css(c, 0.6); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(p.x, y); ctx.lineTo(p.x - p.d * 24, y); ctx.stroke(); glow(ctx, p.x, y, 6, c, 0.9);
      }
    },
  },

  blossom: {
    name: 'Cherry Blossom', R: [255, 120, 175], L: [110, 225, 175],
    note(ctx, q, s) {
      solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [60, 0, 50], 0.45))], [1, css(q.c)]);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.save(); ctx.clip();
      for (let y = q.bottom - 15, i = 0; y > q.y + 4 && i < 14; y -= 30, i++) flower(ctx, q.mid + (i % 2 ? 2 : -2), y, Math.min(9, q.w * 0.48), s * 0.5 + i + q.seed);
      ctx.restore();
    },
    hit(x, c, v) {
      for (let i = 0; i < 26 * v * fx.power; i++) fx.add({ k: 'petal', x: x + rnd(-10, 10), y: -4, vx: rnd(-190, 190), vy: rnd(-420, -110) * v, g: 170, drag: 1.6, decay: rnd(0.35, 0.65), size: rnd(4, 9), rot: rnd(6), vr: rnd(-4, 4), c: rnd() < 0.55 ? c : pick(BLOSSOM) });
      fx.add({ k: 'ring', x, r: 80 * v, c, decay: 2.2 });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 9) fx.add({ k: 'petal', x: x + rnd(-10, 10), y: -4, vx: rnd(-40, 40), vy: rnd(-190, -110), drag: 0.4, decay: 0.45, size: rnd(4, 7), rot: rnd(6), vr: rnd(-3, 3), c }); },
    under(ctx) {
      ctx.globalCompositeOperation = 'source-over';
      const H = fx.height, tree = fx.tree || cached('tree', 1000, 300, g => { // flowering branches from both upper corners
        const r = seeded(77); g.lineCap = 'round';
        const grow = (x, y, a, len, w) => {
          if (w < 1.1) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
          g.strokeStyle = '#6a3a48'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + r() * 10 - 5, (y + y2) / 2 - 7, x2, y2); g.stroke();
          if (w < 7) for (let i = 0; i < 5; i++) flower(g, x + (x2 - x) * r() + r() * 22 - 11, y + (y2 - y) * r() + r() * 22 - 11, 6 + r() * 5, r() * 6);
          grow(x2, y2, a + (r() - 0.5) * 0.5, len * 0.86, w * 0.76); if (r() < 0.8) grow(x2, y2, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), len * 0.68, w * 0.55);
        };
        grow(-30, 60, 0.12, 78, 17); grow(1030, 36, Math.PI - 0.22, 70, 14);
      });
      ctx.globalAlpha = 0.95; ctx.drawImage(tree, 0, -H * 1.02, 1000, 300);
      for (const p of drift('petals', 46, first => ({ x: rnd(-60, 1000), y: first ? rnd(-H, 0) : -H, v: rnd(24, 62), s: rnd(3.5, 7.5), r: rnd(6), w: rnd(0.6, 1.8), c: pick(BLOSSOM) }), p => { p.y += p.v * fx.dt; p.x += (14 + 26 * Math.sin(p.r)) * fx.dt; p.r += p.w * fx.dt; p.dead = p.y > -4; })) petal(ctx, p.x, p.y, p.s, p.r, p.c, Math.min(0.9, -p.y / 40));
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1;
    },
  },

  fireflies: {
    name: 'Fireflies', R: [235, 255, 90], L: [70, 235, 190],
    note(ctx, q, s) {
      solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [0, 40, 25], 0.6))], [1, css(q.c)]); ctx.strokeStyle = css(mixc(q.c, WHITE, 0.6)); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalCompositeOperation = 'lighter'; const r = seeded(q.seed + 9);
      for (let i = 0; i < Math.min(9, q.h / 13); i++) glow(ctx, q.mid + Math.sin(s * (1 + r()) + r() * 9) * q.w * 0.75, q.y + r() * q.h, 7, mixc(q.c, WHITE, 0.4), 0.55 + 0.45 * Math.sin(s * 4 + r() * 9));
    },
    hit(x, c, v) { for (let i = 0; i < 30 * v * fx.power; i++) fx.add({ k: 'firefly', x: x + rnd(-12, 12), y: -5, vx: rnd(-120, 120), vy: rnd(-300, -50) * v, drag: 0.9, decay: rnd(0.22, 0.5), size: rnd(4, 11), c: mixc(c, WHITE, rnd(0.3)) }); },
    sustain(x, c, e, dt) { if (rnd() < dt * 12) fx.add({ k: 'firefly', x: x + rnd(-12, 12), y: -5, vx: rnd(-20, 20), vy: rnd(-130, -60), decay: 0.4, size: rnd(4, 8), c }); },
    over(ctx, s) {
      const H = fx.height;
      for (const p of drift('flies', 60, () => ({ x: rnd(0, 1000), y: -rnd(0.04, 0.9) * H, a: rnd(7), f: rnd(0.6, 1.7), s: rnd(4, 9) }), p => { p.a += rnd(-2, 2) * fx.dt * 3; p.x += Math.cos(p.a) * 22 * fx.dt; p.y += Math.sin(p.a) * 15 * fx.dt; if (p.x < 0 || p.x > 1000 || p.y > -12 || p.y < -H) p.dead = true; })) glow(ctx, p.x, p.y, p.s, [220, 255, 110], Math.max(0, Math.sin(s * p.f + p.s * 9)) * 0.95);
    },
  },

  snowfall: {
    name: 'Snowfall', R: [125, 215, 255], L: [255, 95, 95],
    note(ctx, q, s) {
      solid(ctx, q, 6, [0, css(mixc(q.c, [0, 10, 50], 0.5))], [1, css(q.c)]); ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4;
      for (let y = q.bottom - 17, i = 0; y > q.y + 10 && i < 12; y -= 34, i++) flakeShape(ctx, q.mid, y, q.w * 0.40, s * 0.2 + i);
      ctx.restore(); ctx.fillStyle = '#fff'; ctx.beginPath(); // a cap of snow on top
      ctx.moveTo(q.x - 2, q.y + 7); for (let i = 0; i <= 3; i++) ctx.arc(q.x + q.w * (i / 3), q.y + 4, q.w * 0.2, Math.PI, 0); ctx.closePath(); ctx.fill();
    },
    hit(x, c, v) {
      for (let i = 0; i < 7 * v * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-12, 12), y: -3, vx: rnd(-80, 80), vy: rnd(-150, -35) * v, g: 90, drag: 0.9, decay: rnd(0.5, 0.9), size: rnd(3, 8), a: 0.6, c: mixc(c, WHITE, 0.45) });
      for (let i = 0; i < 4 * fx.power; i++) fx.add({ k: 'flake', x: x + rnd(-10, 10), y: -6, vx: rnd(-55, 55), vy: rnd(-150, -60) * v, drag: 0.9, g: 24, decay: rnd(0.25, 0.42), size: rnd(8, 17), rot: rnd(6), vr: rnd(-0.7, 0.7), c });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 2) fx.add({ k: 'flake', x: x + rnd(-10, 10), y: -6, vx: rnd(-14, 14), vy: rnd(-80, -45), decay: 0.32, size: rnd(6, 11), rot: rnd(6), vr: rnd(-0.7, 0.7), c }); },
  },

  disco: {
    name: 'Disco', R: [70, 225, 255], L: [255, 70, 200],
    note(ctx, q, s) {
      solid(ctx, q, 3, [0, css(mixc(q.c, [0, 0, 0], 0.4))], [1, css(q.c)]); ctx.save(); ctx.clip();
      const z = q.w / 2; for (let y = q.bottom, j = 0; y > q.y; y -= z, j++) for (let i = 0; i < 2; i++) { // sequins
        const k = Math.sin(s * 5 + j * 1.7 + i * 2.3 + q.seed); ctx.fillStyle = k > 0.55 ? `rgba(255,255,255,${(k - 0.4) * 1.3})` : `rgba(0,0,0,${0.16 - k * 0.12})`; ctx.fillRect(q.x + i * z + 1, y - z + 1, z - 2, z - 2);
      }
      ctx.restore(); ctx.strokeStyle = css(mixc(q.c, WHITE, 0.6)); ctx.lineWidth = 1.8; box(ctx, q, 3); ctx.stroke();
    },
    hit(x, c, v) {
      fx.add({ k: 'beam', x, w: 34 * v, c, decay: 1.9, a: 0.75 });
      for (let i = 0; i < 26 * v * fx.power; i++) fx.add({ k: 'sprinkle', x: x + rnd(-8, 8), y: -6, vx: rnd(-210, 210), vy: rnd(-520, -140) * v, g: 420, drag: 0.7, decay: rnd(0.5, 0.9), size: rnd(3, 5), rot: rnd(6), vr: rnd(-12, 12), c: pick([c, c, [255, 225, 90], WHITE]) });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 16) fx.sparks(x, c, 2, 260); },
  },

  starrynight: {
    name: 'Starry Night', R: [255, 205, 50], L: [90, 200, 255],
    note(ctx, q, s) {
      solid(ctx, q, q.w / 2, [0, css(mixc(q.c, [10, 20, 90], 0.45))], [1, css(q.c)]); ctx.save(); ctx.clip(); ctx.lineCap = 'round'; // brush strokes
      const r = seeded(q.seed + 5); for (let i = 0; i < Math.min(40, q.h / 5); i++) {
        const x = q.x + r() * q.w, y = q.y + r() * q.h, l = 7 + r() * 9; ctx.strokeStyle = css(r() < 0.5 ? mixc(q.c, WHITE, 0.55) : mixc(q.c, [20, 30, 110], 0.4), 0.75); ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4 * Math.sin(s * 1.5 + i), y + l / 2, x, y + l); ctx.stroke();
      }
      ctx.restore();
    },
    hit(x, c, v) {
      fx.add({ k: 'star5', x: x + rnd(-14, 14), y: -30, vy: rnd(-250, -120), drag: 1.1, decay: 0.55, size: 26 * v, c });
      for (let i = 0; i < 16 * fx.power; i++) fx.add({ k: 'spark', x, y: -4, vx: rnd(-170, 170), vy: rnd(-330, -90) * v, drag: 1.4, decay: rnd(0.7, 1.2), size: rnd(3, 5), c: rnd() < 0.4 ? [255, 225, 120] : c });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 4) fx.add({ k: 'star5', x: x + rnd(-16, 16), y: -14, vy: rnd(-130, -70), decay: 0.7, size: 11, c }); },
  },

  blueprint: {
    name: 'Blueprint', R: [255, 255, 255], L: [255, 205, 70],
    note(ctx, q) {
      ctx.fillStyle = css(mixc(q.c, [20, 80, 190], 0.35)); ctx.fillRect(q.x, q.y, q.w, q.h);
      ctx.save(); ctx.beginPath(); ctx.rect(q.x, q.y, q.w, q.h); ctx.clip(); ctx.strokeStyle = 'rgba(6,40,120,0.55)'; ctx.lineWidth = 1.5; // hatched like a cut wall
      ctx.beginPath(); for (let y = q.bottom + q.w; y > q.y - q.w; y -= 8) { ctx.moveTo(q.x, y); ctx.lineTo(q.x + q.w, y - q.w); } ctx.stroke(); ctx.restore();
      ctx.strokeStyle = css(q.c); ctx.lineWidth = 2.6; ctx.strokeRect(q.x, q.y, q.w, q.h);
      ctx.lineWidth = 1; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(q.x - 9, q.y); ctx.lineTo(q.x + q.w + 9, q.y); ctx.stroke();
    },
    hit(x, c, v, n) {
      const k = KEYS[n], size = rnd(48, 78) * v;
      fx.add({ k: 'plan', x: x + rnd(-14, 14), y: -rnd(0.12, 0.72) * fx.height, vy: -9, decay: 0.42, size, i: Math.random() * PLANS.length | 0, text: (size / 30).toFixed(2).replace('.', ',') + ' m', c: k ? c : WHITE });
      fx.sparks(x, c, 9, 260 * v, { g: 60 });
    },
    over(ctx) { // measuring line over the keys that sound
      const on = [...fx.energy.keys()].sort((a, b) => a - b); if (on.length < 2) return;
      const a = fx.x(on[0]), b = fx.x(on.at(-1)); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a, -26); ctx.lineTo(b, -26); for (const n of on) { const x = fx.x(n); ctx.moveTo(x, -6); ctx.lineTo(x, -34); ctx.moveTo(x - 5, -21); ctx.lineTo(x + 5, -31); } ctx.stroke();
    },
  },

  candy: {
    name: 'Candy', R: [80, 230, 225], L: [255, 75, 130],
    note(ctx, q, s) {
      ctx.fillStyle = '#fff'; box(ctx, q, q.w / 2); ctx.fill(); ctx.save(); ctx.clip(); ctx.strokeStyle = css(q.c); ctx.lineWidth = 11; // candy cane
      for (let y = q.bottom + 22 - ((s * 14) % 20); y > q.y - 24; y -= 20) { ctx.beginPath(); ctx.moveTo(q.x - 4, y); ctx.lineTo(q.x + q.w + 4, y - q.w * 0.9); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(q.x + q.w * 0.18, q.y, q.w * 0.15, q.h); ctx.restore();
      ctx.strokeStyle = css(q.c); ctx.lineWidth = 2.4; box(ctx, q, q.w / 2); ctx.stroke();
    },
    hit(x, c, v) {
      for (let i = 0; i < 34 * v * fx.power; i++) fx.add({ k: 'sprinkle', x: x + rnd(-8, 8), y: -6, vx: rnd(-240, 240), vy: rnd(-520, -130) * v, g: 640, decay: rnd(0.45, 0.8), size: rnd(4, 7), rot: rnd(6), vr: rnd(-9, 9), bounce: true, c: rnd() < 0.35 ? c : pick(SPRINKLE) });
      fx.add({ k: 'ring', x, r: 85 * v, c, decay: 2.3 });
    },
    sustain(x, c, e, dt) { if (rnd() < dt * 9) fx.add({ k: 'bubble', x: x + rnd(-10, 10), y: -6, vy: rnd(-150, -80), decay: 0.5, size: rnd(4, 10), c }); },
  },
});
