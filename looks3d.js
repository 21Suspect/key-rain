'use strict';
// Depth and physics for the backgrounds: ray-traced scenes, lakes on a real wave simulation, flowing ink,
// a drifting camera, fish that flock, jellyfish with hanging tentacles, a building turning in space.
{
  const change = (id, ...pairs) => { for (const [from, to] of pairs) { if (!SCENES[id].includes(from)) console.error('scene', id, from); SCENES[id] = SCENES[id].replaceAll(from, to); } };
  // puts a lake under a scene: it mirrors what is above, bent by the waves that every key sends out
  const lake = (id, level, tint, light) => {
    SCENES[id] = SCENES[id].replace('vec3 scene(', 'vec3 sky(') + `
    vec3 scene(vec2 p, float y){ const float wl = ${level}; if (y > wl) return sky(p, y);
      float d = (wl - y)/wl; vec2 q = vec2(p.x/1000., 1. - d); vec2 g = wn(q); float far = .35 + .65*d;
      g += vec2(ns(vec2(p.x/38. + t*.5, d*13./far - t*1.2)) - .5, ns(vec2(p.x/70. - t*.3, d*20./far + t*1.5)) - .5)*vec2(.022, .035)*far;
      float Y = wl + d*wl*1.5 + g.y*1.5; vec3 c = sky(vec2(p.x + g.x*900., Y*B.w), Y)*${tint}*(.92 - .3*d);
      c += ${light}*pow(clamp(g.y*7. + g.x*3.5, 0., 1.), 2.)*.85; c += 1.5*soft(p.x + g.x*700., d*.35, 17.)*(.35 + clamp(g.y*9. + .3, 0., 1.4));
      return c + ${light}*exp(-abs(y - wl)*190.)*.16; }`; STYLES[id].water = true;
  };

  SCENES.original = `vec3 scene(vec2 p, float y){ return vec3(0.); }`; // black: only the other look fades out over it

  SCENES.zen = `float ph(vec2 p){ vec2 a = (p - vec2(235., B.w*.58))*vec2(1., 1.3), b = (p - vec2(780., B.w*.72))*vec2(.85, 1.25), c = (p - vec2(560., B.w*.46))*vec2(1., 1.3); float d = min(min(length(a) - 44., length(b) - 62.), length(c) - 24.); return d < 74. ? d : p.y + 13.*sin(p.x/105. + p.y/160.); }
    float sand(vec2 p){ return sin(ph(p)*.62) + .5*ns(p/3.); }
    vec4 stone(vec2 q, float r){ float l = dot(q, q)/(r*r); return l < 1. ? vec4(q/r, sqrt(1. - l), 1.) : vec4(0.); }
    vec3 scene(vec2 p, float y){
      float shore = .235 + .04*sin(p.x/150. + 1.) + .022*sin(p.x/57.); vec3 L = normalize(vec3(.8*cos(t*.11), .55, .55 + .2*sin(t*.09))), h = 1.9*soft(p.x, y*2.4, 15.);
      float leaf = smoothstep(.42, .62, fbm(vec2(p.x/75. + p.y/140. + .35*sin(t*.5), p.y/150. + .22*sin(t*.37)))); 
      if (y < shore) { float d = (shore - y)/shore; vec2 g = wn(vec2(p.x/1000., clamp(y/.26, 0., 1.))); vec2 u = p/vec2(52., 40.) + g*9.; float c = (1. - abs(2.*ns(u + t*.3) - 1.))*(1. - abs(2.*ns(u*1.3 - t*.24) - 1.));
        vec3 col = mix(vec3(.03, .13, .13), vec3(.01, .05, .08), d) + vec3(.35, .75, .62)*pow(c, 4.)*.30 + vec3(1., .93, .8)*pow(clamp(g.y*8. + g.x*4., 0., 1.), 2.)*.8; col *= .72 + .28*leaf; return col + h*(.35 + clamp(g.y*10. + .3, 0., 1.5)) + vec3(.55, .5, .42)*smoothstep(.035, .0, shore - y)*.45; }
      float e = 1.1, s0 = sand(p); vec3 n = normalize(vec3(s0 - sand(p + vec2(e, 0.)), s0 - sand(p + vec2(0., e)), 1.25)); vec3 col = vec3(.50, .45, .43)*(.13 + .75*max(0., dot(n, L)))*(.55 + .45*leaf);
      for (int k = 0; k < 3; k++) { vec2 c = k == 0 ? vec2(235., .58) : k == 1 ? vec2(780., .72) : vec2(560., .46); float r = k == 0 ? 43. : k == 1 ? 61. : 23.; vec2 q = (p - vec2(c.x, c.y*B.w))*(k == 1 ? vec2(.85, 1.25) : vec2(1., 1.3));
        col *= 1. - .62*smoothstep(r*1.25, r*.75, length(q + L.xy*r*.42)); vec4 s = stone(q, r); if (s.w > .5) { float m = fbm(q/9. + 5.); vec3 N = normalize(s.xyz + (m - .5)*.55); col = mix(vec3(.17, .19, .22), vec3(.12, .20, .10), smoothstep(.5, .7, m)*step(0., N.y))*(.22 + 1.5*max(0., dot(N, L))) + vec3(.9, .95, 1.)*pow(max(0., dot(reflect(-L, N), vec3(0., 0., 1.))), 22.)*.22 + h*.25; } }
      return col*.95 + h*(.18 + .6*max(0., dot(n, L)))*(1. - y*.4); }`;
  STYLES.zen.water = true;

  // far away a town celebrates too: shells climb, burst and fall as gravity wants, smoke drifts through their light
  change('fireworks', ['float st = h2(', `vec3 far = vec3(0.), lit = vec3(0.); vec2 u = vec2(p.x/B.w, y);
    for (int k = 0; k < 4; k++) { float f = float(k), T = t*.21 + f*.27, id = floor(T), a = fract(T)*4.6, s = h2(vec2(id, f + 3.)); vec2 c = vec2((.08 + .84*h2(vec2(id, f + 21.)))*1000./B.w, .56 + .34*s); vec3 col = .55 + .45*cos(6.283*(h2(vec2(id, f + 9.)) + vec3(.0, .33, .67)));
      if (a < 1.) { float e = 1. - (1. - a)*(1. - a); vec2 q = u - vec2(c.x + .006*sin(a*30.), c.y*e); far += vec3(1., .8, .5)*smoothstep(.005, .0, abs(q.x))*smoothstep(-.10*(1. - a), 0., q.y)*step(q.y, 0.)*.7; }
      else { float b = a - 1., R0 = .23*(1. - exp(-b*2.2)), fade = exp(-b*1.25); lit += col*exp(-length(u - c)*4.)*fade; vec2 q = u - c + vec2(0., .035*b*b); float l = length(q), an = atan(q.y, q.x)/6.2832*26., m = abs(fract(an) - .5)*l*.2416, w = .0035 + .002*fade; far += col*fade*(smoothstep(w, 0., .5*l*.2416 - m)*smoothstep(R0*.55, R0, l)*smoothstep(R0 + .008, R0, l)*1.1 + exp(-l*60.)*exp(-b*9.)*3.); float an2 = fract(an*.5 + .25); far += (col*.5 + .4)*fade*smoothstep(w, 0., abs(an2 - .5)*l*.483)*smoothstep(R0*.3, R0*.55, l)*smoothstep(R0*.6, R0*.55, l)*(.5 + .5*sin(t*30. + an*9.)); } }
    h += lit*.9; float roof = .20 + .055*h1(floor((p.x + 3.)/26.)) + .05*step(.8, h1(floor(p.x/41.) + 7.)); if (y < roof) { vec2 g = p/vec2(6.5, 8.), w = floor(g); vec2 fr = fract(g); return vec3(.012, .010, .028) + lit*.05 + vec3(1., .75, .4)*step(.80, h2(w + floor(t*.12 + h2(w)*7.)))*step(.3, fr.x)*step(.35, fr.y)*step(y, roof - .012)*.38 + h*.05; }
    float st = h2(`], ['*(.2 + y)*.8 +', '*(.2 + y)*.8 + far +']);


  lake('lanterns', '.17', 'vec3(.80, .78, .90)', 'vec3(1., .62, .28)');
  change('lanterns', ['float w = smoothstep(.135, .125, y)', 'float w = 0.'], ['sin(p.x/160.) + .035*sin(p.x/61. + 1.) + .015*ns(vec2(p.x/13., 2.))', 'sin((p.x + t*4.)/160.) + .035*sin((p.x + t*4.)/61. + 1.) + .015*ns(vec2((p.x + t*4.)/13., 2.))']);
  lake('blossom', '.13', 'vec3(.82, .80, .95)', 'vec3(1., .80, .82)'); lake('aurora', '.18', 'vec3(.78, .88, .98)', 'vec3(.55, 1., .85)'); lake('fireworks', '.15', 'vec3(.85)', 'vec3(1., .85, .6)');
  change('aurora', ['return col + vec3(.0, .015, .045);', 'float hl = .215 + .10*pow(ns(vec2((p.x + t*3.)/120., 4.)), 1.5) + .05*ns(vec2((p.x + t*3.)/31., 9.)); return mix(col + vec3(.0, .015, .045), vec3(.008, .016, .032) + h*.10, smoothstep(.006, -.006, y - hl));']);

  // the camera glides sideways: near things pass faster than far ones
  change('snowfall', ['p.x/420. + .31', '(p.x + t*.8)/420. + .31'], ['vec2(p.x/34., 1.)', 'vec2((p.x + t*.8)/34., 1.)'], ['vec2(p.x/9., 4.)', 'vec2((p.x + t*.8)/9., 4.)'], ['vec2(p.x/26. + p.y/38.', 'vec2((p.x + t*.8)/26. + p.y/38.'], ['x = p.x + f*19.,', 'x = p.x + f*19. + t*(1.5 + f*2.) + (y - .1)*10.*sin(t*.5 + p.x/210.),'], ['p.x/(90. + f*40.)', '(p.x + t*(1.5 + f*2.))/(90. + f*40.)'], ['t*12., p.y', '(t*4. + 16.*sin(t*.13)), p.y'], ['p.y + t*(38. + f*26.)', 'p.y + t*(13. + f*9.)'], ['sin(t*.7 + p.y/70. + f)*9.', 'sin(t*.35 + p.y/70. + f)*8.']);
  change('fireflies', ['float x = p.x + f*77.', 'float x = p.x + f*77. + t*(3. + f*5.) + 9.*y*sin(t*.6 + f)'], ['return col + h', 'float ray = pow(ns(vec2((p.x + p.y*.55)/46. + t*.06, t*.09)), 2.5)*smoothstep(.05, 1., y); return col + vec3(.45, .8, .5)*ray*.35 + h']);
  lake('fireflies', '.09', 'vec3(.80, .95, .90)', 'vec3(.75, 1., .7)');
  change('starrynight', ['float n = 0., amp = 0.;', 'float n = 0., amp = 0., pa = fract(t*.14), pb = fract(t*.14 + .5), pm = abs(2.*pa - 1.);'], ['- flow*fract(t*.10)*.0; n += ns(u*78. + vec2(sin(t*.5), cos(t*.4))*.7); amp += 1.;', '; n += mix(ns((u - flow*pa*.10)*78. + 3.), ns((u - flow*pb*.10)*78. + 40.), pm); amp += 1.;']);
  change('cathedral', ['vec2 g = vec2(x, Y)/19.;', 'float sun = 500. + 470.*sin(t*.16), warm = exp(-pow((p.x - sun)/230., 2.)); vec2 g = vec2(x + 5.*sin(t*.16), Y)/19.;'], ['(.42 + .14*sin(t*.7 + r0*20.))', '(.24 + .62*warm + .12*sin(t*.7 + r0*20.))'], ['vec3(.9, .7, .45)*shaft*.18', '(.5 + .5*cos(6.283*(p.x/420. + y*.8 + vec3(.0, .36, .62))))*(shaft*.30 + warm*fbm(vec2(p.x/30. - t*.3, p.y/42.))*.16)']);

  SCENES.deepsea = SCENES.deepsea.replace('vec3 scene(vec2 p, float y){', 'vec3 scene(vec2 p, float y){ vec2 g = wn(vec2(p.x/1000., clamp(y/1.1, 0., 1.))); p += g*420.;').replace('return mix(', 'h += vec3(.6, 1., 1.)*pow(clamp(g.y*7. + g.x*4., 0., 1.), 2.)*.7; float bed = .10 + .035*sin(p.x/120. + 1.) + .02*fbm(vec2(p.x/40., 3.)); if (y < bed) h += vec3(.30, .27, .17)*(.35 + 1.1*k)*(.7 + .3*sin((p.y - bed*B.w)*1.1 + 3.*sin(p.x/40.))); return mix('); STYLES.deepsea.water = true;

  SCENES.inkFlat = SCENES.ink;
  SCENES.ink = `vec3 dye(vec2 q){ return texture2D(dT, q).rgb; }
    vec3 scene(vec2 p, float y){ vec2 q = vec2(p.x/1000., y/1.12), e = vec2(1./640., 1./360.)*1.5; float edge = smoothstep(-.03, .01, q.x)*smoothstep(1.03, .99, q.x); vec3 c = dye(q)*edge, a = dye(q + vec2(e.x, 0.)) - dye(q - vec2(e.x, 0.)), b = dye(q + vec2(0., e.y)) - dye(q - vec2(0., e.y));
      vec3 n = normalize(vec3(-dot(a, vec3(1.)), -dot(b, vec3(1.)), .55)), L = normalize(vec3(.5*sin(t*.3), .7, .6)); float s = pow(max(0., dot(reflect(-L, n), vec3(0., 0., 1.))), 18.)*smoothstep(.03, .35, top3(c)); // wet shine
      float fog = fbm(p/170. + t*.03); return vec3(.018, .014, .035)*(.5 + fog) + c*(.62 + .6*max(0., dot(n, L)))*1.35 + s*edge*.5; }`; STYLES.ink.ink = true;
  STYLES.ink.hit = (x, c, v) => { (fx.inkHits ??= []).push({ x, c, v, vx: rnd(-130, 130) }); if (fx.inkHits.length > 12) fx.inkHits.shift(); for (let i = 0; i < 9 * fx.power; i++) fx.add({ k: 'glow', x: x + rnd(-7, 7), y: -5, vx: rnd(-80, 80), vy: rnd(-260, -60) * v, drag: 1.4, decay: rnd(0.8, 1.3), size: rnd(4, 11), c }); };

  // a flight through a city at night: streets, lit windows, wet asphalt, all with real perspective
  SCENES.neoncity = `float tall(vec2 c){ if (abs(c.x + .5) < 1.) return 0.; if (mod(c.y, 5.) < 1.) return 0.; float r = h2(c + 11.); return 1.2 + 8.*r*r + 2.*step(.9, r)*r; }
    vec3 night(vec3 rd){ vec3 c = mix(vec3(.42, .07, .34), vec3(.02, .02, .11), smoothstep(-.02, .5, rd.y)); vec2 m = rd.xy/rd.z - vec2(.42, .36); return c + vec3(1., .75, .85)*(smoothstep(.075, .07, length(m))*.8 + exp(-length(m)*7.)*.25); }
    vec3 trace(vec3 ro, vec3 rd, float px, out float dist){ vec2 c = floor(ro.xz/2.), st = sign(rd.xz), inv = 1./(abs(rd.xz) + 1e-4), dd = 2.*inv, sd = abs((c + max(st, 0.))*2. - ro.xz)*inv; float tt = 0., side = 0.;
      for (int i = 0; i < 46; i++) { float hh = tall(c), tn = min(sd.x, sd.y);
        if (ro.y + rd.y*tt < hh && tt > 0.) { vec3 q = ro + rd*tt; dist = tt; float u = side < .5 ? q.z : q.x; vec2 w = vec2(u*2.5, q.y*2.6), id = floor(w), f = fract(w); float win = step(.2, f.x)*step(f.x, .8)*step(.25, f.y)*step(f.y, .78), on = step(.55, h2(id + c*7. + floor(t*.10 + h2(c)*9.)));
          vec3 lamp = mix(vec3(1., .70, .34), vec3(.35, .8, 1.), step(.62, h2(c + 3.))), tint = .5 + .5*cos(6.283*(h2(c + 5.) + vec3(.0, .33, .67))); vec3 h = 1.9*soft(px, q.y*.10 + .02, 40.);
          float rim = smoothstep(.10, .0, hh - q.y); return vec3(.02, .018, .05) + win*(lamp*on*.75 + h*1.2) + h*.12 + tint*rim*1.1 + tint*.05*(1. - q.y/hh); }
        float tr = (hh - ro.y)/rd.y; if (rd.y < 0. && tr > tt && tr < tn) { vec3 q = ro + rd*tr; dist = tr; vec2 f = abs(fract(q.xz/2.) - .5); if (hh > 0.) { vec3 tint = .5 + .5*cos(6.283*(h2(c + 5.) + vec3(.0, .33, .67))); return vec3(.02, .02, .045) + tint*smoothstep(.44, .5, max(f.x, f.y))*.9; } dist = -tr; return vec3(0.); }
        tt = tn; if (sd.x < sd.y) { sd.x += dd.x; c.x += st.x; side = 0.; } else { sd.y += dd.y; c.y += st.y; side = 1.; } if (tt > 70.) break; }
      dist = 1e3; return night(rd); }
    vec3 scene(vec2 p, float y){ vec2 s = (p - vec2(500., B.w*.5))/B.w; s = rot(.05*sin(t*.17))*s; vec3 ro = vec3(.5*sin(t*.21), 3.1 + .7*sin(t*.13), mod(t*1.7, 2000.)), rd = normalize(vec3(s.x + .10*sin(t*.11), s.y - .02, 1.05));
      float d; vec3 col = trace(ro, rd, p.x, d);
      if (d < 0.) { d = -d; vec3 q = ro + rd*d; float e; float wet = ns(q.xz*2.2)*.5 + ns(q.xz*9.)*.12; vec3 r = normalize(vec3(rd.x + (wet - .3)*.10, -rd.y, rd.z)); col = trace(vec3(q.x, .02, q.z), r, p.x, e)*(.25 + .55*wet) + vec3(.012, .012, .03);
        float lane = abs(abs(q.x) - .55); float dir = q.x > 0. ? 1. : -1., car = fract(q.z/7. + dir*-t*.35 + h1(floor(dir + 3.))); vec3 lc = dir > 0. ? vec3(1., .10, .14) : vec3(1., .92, .75); if (abs(q.x) < 1.9) col += lc*smoothstep(.16, .0, lane)*pow(car, 14.)*2.2 + vec3(.8, .7, .3)*smoothstep(.05, .0, abs(q.x))*step(.5, fract(q.z*.7))*.25; col += 1.4*soft(p.x, y*1.4, 26.)*(.4 + wet); }
      float fog = 1. - exp(-d*.038); if (d < 900.) col = mix(col, vec3(.30, .06, .30), fog*.85); float rr = h2(vec2(floor(p.x/3.), floor((p.y + t*620.)/46.))); return col + vec3(.5, .6, .9)*step(.98, rr)*smoothstep(1., 0., fract((p.y + t*620.)/46.))*.2; }`;
  delete STYLES.neoncity.over;

  // crystals floating in space, cut faces with reflections and rainbow light
  SCENES.crystal = `float hs;
    float map(vec3 p){ vec2 c = floor(p.xy/1.7 + .5); vec3 q = p; q.xy -= c*1.7; float r = h2(c + 40.); hs = r; q.z -= (r - .5)*1.5; q.y += .14*sin(t*.6 + r*20.); q.xz = rot(t*(.22 + .3*r) + r*9.)*q.xz; q.xy = rot(.5*sin(t*.3 + r*30.) + r*3.)*q.xy; q = abs(q); float s = .40 + .24*fract(r*7.); return max((q.x + q.y*.55 + q.z - s)*.62, max(max(q.x, q.z), (q.x + q.z)*.7071) - s*.60); }
    vec3 rainbow(vec3 d){ return .5 + .5*cos(6.283*(dot(d, vec3(.45, .7, .3)) + t*.04 + vec3(.0, .33, .67))); }
    vec3 scene(vec2 p, float y){ vec2 s = (p - vec2(500., B.w*.5))/B.w; vec3 ro = vec3(t*.10, t*.06 + 3., -3.7), rd = normalize(vec3(s, 1.5)); float d = 2., m = 1.; for (int i = 0; i < 44; i++) { m = map(ro + rd*d); if (m < .004 || d > 7.) break; d += m*.75; }
      vec3 h = 1.7*soft(p.x, y*1.3, 22.), col = mix(vec3(.03, .02, .07), vec3(.05, .09, .16), y) + .10*pow(fbm(s*3. + t*.05), 2.)*rainbow(vec3(s, 0.)) + h*.35*(1. - y*.5);
      if (m < .03) { vec3 q = ro + rd*d; float r = 0.; map(q); r = hs; vec2 e = vec2(.004, 0.); vec3 n = normalize(vec3(map(q + e.xyy) - map(q - e.xyy), map(q + e.yxy) - map(q - e.yxy), map(q + e.yyx) - map(q - e.yyx))), f = reflect(rd, n), g = refract(rd, n, .68); float fr = pow(1. + dot(rd, n), 3.);
        vec3 inside = rainbow(g*2.6 + r*3.); float cut = abs(fract(dot(g, vec3(5., 7., 3.)) + r) - .5); vec3 tint = .55 + .45*cos(6.283*(r + vec3(.0, .33, .67))); col = tint*(.10 + .30*inside*inside + .22*smoothstep(.10, .0, cut)) + rainbow(f)*fr*.8 + vec3(1.)*pow(max(0., dot(f, normalize(vec3(.4, .8, -.45)))), 28.)*.9 + h*(.45 + .9*inside + fr); }
      return col; }`;

  // glowing wax, melted together and lit from below
  SCENES.lavalamp = `vec4 C[9]; float wx;
    float map(vec3 p){ float d = p.y + .02 - .05*sin(p.x*3. + t*.7) - .05*sin(p.x*5.3 - t*.5 + p.z*3.); wx = .5 + .5*sin(p.x*1.7); for (int i = 0; i < 9; i++) { float e = length((p - C[i].xyz)*vec3(1., .82, 1.)) - C[i].w, k = .17, h = clamp(.5 + .5*(d - e)/k, 0., 1.); wx = mix(wx, mod(float(i), 2.), h); d = mix(d, e, h) - k*h*(1. - h); } return d; }
    vec3 scene(vec2 p, float y){ for (int i = 0; i < 9; i++) { float k = float(i), a = h1(k*7.7)*6.28; C[i] = vec4((k - 4.)*.245 + .07*sin(t*.31 + a), .5 + .52*sin(t*(.19 + .13*h1(k)) + a), .12*sin(t*.23 + a*2.), .075 + .075*h1(k*3.3)); }
      vec3 ro = vec3((p.x - 500.)/B.w, y, -1.6), rd = normalize(vec3((p.x - 500.)/B.w*.10, (y - .5)*.10, 1.)); float d = .9, m = 1.; for (int i = 0; i < 34; i++) { m = map(ro + rd*d); if (m < .003 || d > 2.7) break; d += m; }
      vec3 h = 1.9*soft(p.x + 18.*sin(p.y/45. + t), y*2.1, 26.), col = mix(vec3(.24, .03, .20), vec3(.05, .01, .14), y) + mix(cL, cR, y)*.10*exp(-m*4.) + h*.30; if (m > .02) return col;
      vec3 q = ro + rd*d; vec2 e = vec2(.004, 0.); map(q); float w0 = wx; vec3 n = normalize(vec3(map(q + e.xyy) - map(q - e.xyy), map(q + e.yxy) - map(q - e.yxy), map(q + e.yyx) - map(q - e.yyx))); vec3 wax = mix(cL, cR, w0); float under = .5 - .5*n.y, rim = pow(1. + dot(rd, n), 2.);
      return wax*(.20 + .75*under*(1.15 - y*.6)) + wax*rim*.75 + vec3(1., .95, .9)*pow(max(0., dot(reflect(rd, n), normalize(vec3(-.4, .8, -.5)))), 24.)*.55 + h*(.35 + rim); }`;

  // the sun sets behind a landscape you fly over
  SCENES.synthwave = `float land(vec2 g){ float a = abs(g.x); return smoothstep(2.2, 7., a)*(.35 + 2.4*pow(ns(g*.42 + 7.), 1.6)); }
    vec3 scene(vec2 p, float y){ float hz = .43; vec2 s = vec2(p.x - 500., p.y - B.w*.66); float R0 = B.w*.31, d = length(s), q = (s.y + R0)/(2.*R0), cut = step(fract(p.y/(B.w*.062) + t*.18), mix(.25, 1.25, q));
      vec3 sky = mix(vec3(.42, .04, .36), vec3(.03, .01, .14), smoothstep(hz, 1., y)); float st = h2(floor(p/3.)); sky += step(.9975, st)*(.4 + .3*sin(t*2. + st*9000.)) + mix(vec3(1., .08, .5), vec3(1., .78, .15), q)*smoothstep(R0, R0 - 3., d)*cut*.72 + vec3(.55, .05, .5)*exp(-max(d - R0, 0.)/70.)*.32;
      vec3 h = hist(p.x, y*.7) + .5*hist(p.x - 27., y*.7) + .5*hist(p.x + 27., y*.7), ro = vec3(0., 1.25, mod(t*2.2, 2000.)), rd = normalize(vec3(s.x/B.w, (p.y/B.w - hz)*.95, .95)); float a = .4, m = 1.; vec3 u;
      for (int i = 0; i < 44; i++) { u = ro + rd*a; m = u.y - land(u.xz); if (m < .012*a || a > 34.) break; a += max(.05, m*.55); }
      if (a > 33. || m > .1*a) return sky + h*.35; vec2 f = abs(fract(u.xz) - .5); float w = .018 + .0045*a, g = max(smoothstep(.5 - w, .5, f.x), smoothstep(.5 - w, .5, f.y)); float up = clamp(u.y/2.4, 0., 1.);
      vec3 wire = mix(vec3(.45, .12, 1.), vec3(1., .18, .72), up); return mix(vec3(.03, .005, .09) + vec3(.16, .02, .18)*up + wire*g*(.95 + kick*.5) + h*(.22 + g*1.5), sky, smoothstep(12., 33., a)); }`;

  SCENES.candy = `vec3 ball(vec2 q, vec3 c, vec3 h){ float l = dot(q, q); vec3 n = vec3(q, sqrt(max(0., 1. - l))), L = normalize(vec3(.5*sin(t*.4) - .3, .7, .6)); return c*(.26 + .8*max(0., dot(n, L))) + vec3(1.)*pow(max(0., dot(reflect(-L, n), vec3(0., 0., 1.))), 26.)*.75 + c*pow(1. - n.z, 2.5)*.6 + h*.3; }
    vec3 scene(vec2 p, float y){ vec3 col = mix(vec3(.36, .07, .24), vec3(.13, .07, .32), y), h = 1.7*soft(p.x + sin(p.y/34. - t*2.)*12.*y, y*2., 16.); vec2 g0 = p/62. + vec2(0., -t*.1), i0 = floor(g0), o = fract(g0) - .5; col += smoothstep(.17, .13, length(o))*(.5 + .5*cos(6.283*(h2(i0) + vec3(.0, .33, .67))))*.13;
      for (int k = 0; k < 9; k++) { float f = float(k), r = 13. + 15.*h1(f*3.1), v = fract(h1(f*9.7) - t*(.022 + .025*h1(f*5.))); vec2 c = vec2(h1(f*2.3 + 1.)*1000. + 26.*sin(t*.5 + f*2.), (v*1.3 - .12)*B.w), q = (p - c)/r; if (dot(q, q) < 1.) { vec3 a = .55 + .45*cos(6.283*(f*.29 + vec3(.0, .33, .67))); q = q; float z = sqrt(1. - dot(q, q)), str = smoothstep(-.15, .15, sin(atan(rot(t*.5 + f)[0].x*q.x + q.y, z)*5. + f + t)); col = ball(q, mix(a, vec3(1., .95, .95), str*.75), h)*.85; } }
      for (int k = 0; k < 3; k++) { float f = float(k); vec2 c = k == 0 ? vec2(500., .64) : k == 1 ? vec2(205., .53) : vec2(800., .55); float R0 = k == 0 ? 105. : 68., lean = .07*sin(t*.8 + f*2.); vec2 q = p - vec2(c.x + lean*160., c.y*B.w + 5.*sin(t*1.1 + f)); vec2 k2 = rot(lean)*q; float turn = cos(t*.55 + f*2.); float wide = .35 + .65*abs(turn), stick = smoothstep(R0*.06, R0*.045, abs(k2.x))*step(k2.y, 0.); col = mix(col, vec3(.95, .9, .93)*(.5 + .5*sqrt(max(0., 1. - pow(k2.x/(R0*.06), 2.)))), stick*.9);
        vec2 s = vec2(k2.x/wide, k2.y)/R0; float r = length(s), a = atan(s.y, s.x*sign(turn)), w = sin(a*3. + r*8.5 - t*.9); vec3 A = k == 0 ? vec3(1., .13, .42) : k == 1 ? vec3(.08, .72, .84) : vec3(.60, .27, 1.); vec3 pop = ball(s*vec2(.8, .8)*(.55 + .45*r), mix(A, vec3(1., .94, .92), smoothstep(-.12, .12, w)), h); pop *= .72 + .28*wide; pop += vec3(.5)*smoothstep(.86, .95, r)*smoothstep(1., .96, r); col = mix(col, pop*.9, smoothstep(1., .975, r)); }
      return col + h*(1. - y*.5)*.65; }`;
}

// ---------- the building for Blueprint: a small pavilion, a house and a stair tower, drawn line by line while they turn ----------
const BUILDINGS = (() => {
  const box3 = (x, y, z, w, h, d) => { const c = [[x, y, z], [x + w, y, z], [x + w, y, z + d], [x, y, z + d]], u = c.map(([a, b, e]) => [a, b + h, e]); return [0, 1, 2, 3].flatMap(i => [[c[i], c[(i + 1) % 4]], [c[i], u[i]], [u[i], u[(i + 1) % 4]]]); };
  const house = [...box3(-1, 0, -0.7, 2, 0.9, 1.4), ...[[-1, -0.7], [-1, 0.7], [1, -0.7], [1, 0.7]].map(([x, z]) => [[x, 0.9, z], [x, 1.55, 0]]), [[-1, 1.55, 0], [1, 1.55, 0]], ...[-0.6, 0, 0.6].flatMap(x => box3(x - 0.16, 0.35, 0.7, 0.32, 0.36, 0.001).slice(0, 12)), ...box3(1, 0, -0.18, 0.001, 0.65, 0.36), ...box3(-0.5, 1.2, -0.42, 0.2, 0.62, 0.2)];
  const pavilion = [...box3(-1.3, -0.08, -0.7, 2.6, 0.08, 1.4), ...box3(-1.4, 0.95, -0.8, 2.8, 0.1, 1.6), ...[-1.1, -0.55, 0, 0.55, 1.1].flatMap(x => [-0.55, 0.55].map(z => [[x, 0, z], [x, 0.95, z]])), ...[-1.1, -0.55, 0, 0.55, 1.1].map(x => [[x, 1.05, -0.8], [x, 1.05, 0.8]]), ...box3(-0.55, 0, -0.35, 1.1, 0.8, 0.7), ...[1, 2, 3].map(i => [[-1.3 - i * 0.12, -0.08 - i * 0.05, -0.5], [-1.3 - i * 0.12, -0.08 - i * 0.05, 0.5]])];
  const tower = []; for (let i = 0; i < 40; i++) { const a = i * 0.42, b = a + 0.42, y = i * 0.045, p = (r, t, h) => [Math.cos(t) * r, h, Math.sin(t) * r]; tower.push([p(0.12, a, y), p(0.72, a, y)], [p(0.72, a, y), p(0.72, b, y)], [p(0.72, b, y), p(0.72, b, y + 0.045)], [p(0.72, a, y + 0.32), p(0.72, b, y + 0.365)]); if (i % 3 === 0) tower.push([p(0.72, a, y), p(0.72, a, y + 0.32)]); } tower.push([[0, 0, 0], [0, 2.1, 0]]);
  return [house, pavilion, tower];
})();
SCENES.blueprint = SCENES.blueprint.replace('vec3 scene(vec2 p, float y){', 'vec3 scene(vec2 p, float y){ vec2 p0 = p; p += vec2(t*5., t*2.2);').replace('hist(p.x, y*1.5)', 'hist(p0.x, y*1.5)').replace('return col', 'col += vec3(.3, .55, .95)*exp(-abs(y - fract(t*.045)*1.3 + .1)*70.)*.22; return col');
STYLES.blueprint.under = (ctx, s) => {
  const long = 15, at = s / long, lines = BUILDINGS[Math.floor(at) % 3], q = (at % 1) * long, built = Math.min(1, q / 5), gone = Math.max(0, (q - long + 1.6) / 1.6), a = s * 0.3, tilt = 0.48 + 0.08 * Math.sin(s * 0.2), size = fx.height * 0.36, c = Math.cos(a), n = Math.sin(a);
  const at3 = ([x, y, z]) => { const X = x * c - z * n, Z = x * n + z * c, k = 5 / (5 + Z); return [500 + X * size * k, -fx.height * 0.36 - ((y - 0.1) * Math.cos(tilt) - Z * Math.sin(tilt)) * size * k]; };
  ctx.lineCap = 'round'; const count = built * lines.length;
  for (const [w, col] of [[5, 'rgba(120,180,255,0.16)'], [1.5, 'rgba(225,240,255,0.85)']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = 1 - gone; ctx.beginPath(); for (let i = 0; i < count; i++) { const [A, Z] = lines[i], k = Math.min(1, count - i), u = at3(A), v = at3(A.map((x, j) => x + (Z[j] - x) * k)); ctx.moveTo(...u); ctx.lineTo(...v); } ctx.stroke(); }
  ctx.globalAlpha = 0.5 * (1 - gone); ctx.lineWidth = 1; ctx.setLineDash([7, 5]); ctx.beginPath(); for (let i = 0; i <= 48; i++) ctx.lineTo(...at3([Math.cos(i * Math.PI / 24) * 1.75, -0.1, Math.sin(i * Math.PI / 24) * 1.75])); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
};

// ---------- Cherry Blossom: branches sway, petals ride on gusts and land on the lake ----------
{
  const still = STYLES.blossom.under;
  STYLES.blossom.under = function (ctx, s) {
    const wind = 0.5 + 0.5 * Math.sin(s * 0.33) * Math.sin(s * 0.13 + 1), H = fx.height; ctx.save(); ctx.transform(1, 0.008 * Math.sin(s * 0.9), 0.022 * Math.sin(s * 0.7) + 0.02 * wind, 1, 0, 0);
    const list = fx.petals; fx.petals = []; still.call(this, ctx, s); fx.petals = list; ctx.restore(); ctx.globalCompositeOperation = 'source-over';
    for (const p of drift('petals', 62, first => ({ x: rnd(-160, 1000), y: first ? rnd(-H, 0) : -rnd(0.75, 1.05) * H, vx: 0, vy: 10, s: rnd(3.5, 7.5), r: rnd(6), w: rnd(0.8, 2.4), c: pick(BLOSSOM), z: rnd(0.6, 1.3) }), p => {
      const dt = fx.dt; if (p.wet) { p.wet += dt; p.x += (6 + 16 * wind) * dt; p.dead = p.wet > 5; return; }
      const gx = 26 + 120 * wind + 40 * Math.sin(p.y / 60 + s * 1.3), gy = 26 + 34 * Math.sin(p.x / 90 + s) * wind, lift = Math.sin(p.r) * 46; // a falling leaf slips sideways as it tumbles
      p.vx += (gx + lift - p.vx) * 1.7 * dt; p.vy += (gy * p.z + 16 * Math.abs(Math.cos(p.r)) - p.vy) * 1.7 * dt; p.x += p.vx * p.z * dt; p.y += p.vy * dt; p.r += p.w * (1 + 1.5 * wind) * dt;
      if (p.x > 1050) p.dead = true; if (p.y > -H * 0.13 * (0.25 + 0.6 * (p.z - 0.6))) { p.wet = 0.01; sim.drop(p.x / 1000, Math.max(0, -p.y / (H * 0.13)), 0.014, -0.07); }
    })) petal(ctx, p.x, p.y, p.s * p.z, p.wet ? 0.3 : p.r, p.c, p.wet ? Math.max(0, 0.8 - p.wet / 6.5) : 0.9);
  };
}

// ---------- Sky Lanterns: each one glows in the water below it ----------
{
  const lamps = STYLES.lanterns.under;
  STYLES.lanterns.under = function (ctx, s) { lamps.call(this, ctx, s); ctx.globalCompositeOperation = 'lighter'; const wl = fx.height * 0.17; for (const p of fx.lamps ?? []) { const y = -wl + (-p.y - wl) * 0.21; if (y < -2) for (let i = 0; i < 3; i++) glow(ctx, p.x + Math.sin(s * 2.2 + i * 2 + p.a) * 5, y + i * 5 - 5, p.s * 1.1, [255, 140, 60], 0.28 * p.born); } };
}

// ---------- Deep Sea: a school of fish that flocks and flees from your keys, and jellyfish with hanging tentacles ----------
{
  const near = (a, b, r) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy < r * r; };
  STYLES.deepsea.scare = null;
  const splash = STYLES.deepsea.hit; STYLES.deepsea.hit = function (x, c, v, n) { splash(x, c, v, n); for (const f of fx.fish ?? []) { const dx = f.x - x, dy = f.y, d = Math.hypot(dx, dy) + 20; if (d < 330) { f.vx += dx / d * 26000 / d * v; f.vy += dy / d * 26000 / d * v; } } };
  STYLES.deepsea.under = (ctx, s) => {
    const H = fx.height, dt = Math.min(fx.dt || 0, 1 / 30), fish = fx.fish ??= Array.from({ length: 44 }, (_, i) => ({ x: rnd(0, 1000), y: -rnd(0.3, 0.9) * H, vx: rnd(-60, 60), vy: 0, z: rnd(0.55, 1.25), kind: i % 3, a: rnd(6) }));
    for (const f of fish) { // stay together, swim alike, do not touch
      let n = 0, cx = 0, cy = 0, vx = 0, vy = 0, ax = 0, ay = 0; for (const o of fish) if (o !== f && o.kind === f.kind && near(o, f, 120)) { n++; cx += o.x; cy += o.y; vx += o.vx; vy += o.vy; if (near(o, f, 26)) { ax += (f.x - o.x) * 9; ay += (f.y - o.y) * 9; } }
      if (n) { ax += (cx / n - f.x) * 0.9 + (vx / n - f.vx) * 1.4; ay += (cy / n - f.y) * 0.9 + (vy / n - f.vy) * 1.4; }
      ax += Math.cos(s * 0.17 + f.kind * 2.1) * 26 + (f.x < 40 ? 170 : f.x > 960 ? -170 : 0); ay += Math.sin(s * 0.29 + f.kind * 1.7) * 14 + (f.y > -H * 0.2 ? -150 : f.y < -H * 0.95 ? 150 : 0);
      f.vx += ax * dt; f.vy += ay * dt; f.vy *= 1 - 0.9 * dt; const v = Math.hypot(f.vx, f.vy) || 1, want = Math.max(34, Math.min(85, v)); const k = v > 85 ? 1 - Math.min(1, dt * 1.6) * (1 - want / v) : want / v; f.vx *= k; f.vy *= k; f.x += f.vx * dt; f.y = Math.min(-H * 0.12, f.y + f.vy * dt); f.a += dt * (4 + v * 0.10);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const f of fish.sort((a, b) => a.z - b.z)) {
      const l = 15 * f.z, w = Math.sin(f.a) * 0.42, turn = f.turn = (f.turn ?? 1) + (Math.max(-1, Math.min(1, f.vx / 22)) - (f.turn ?? 1)) * Math.min(1, dt * 5), c = [[255, 170, 70], [120, 225, 235], [240, 120, 150]][f.kind], dark = mixc(c, [0, 40, 80], 1.05 - f.z * 0.65);
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(Math.atan2(f.vy, Math.abs(f.vx) + 20) * Math.sign(turn || 1)); ctx.scale(Math.abs(turn) < 0.15 ? 0.15 * (turn < 0 ? -1 : 1) : turn, 1); ctx.globalAlpha = 0.4 + 0.4 * f.z;
      ctx.fillStyle = css(mixc(dark, [0, 30, 60], 0.25)); ctx.beginPath(); ctx.moveTo(-l * 0.75, 0); ctx.lineTo(-l * 1.45, -l * 0.42 + w * l * 0.5); ctx.lineTo(-l * 1.22, w * l * 0.4); ctx.lineTo(-l * 1.45, l * 0.42 + w * l * 0.5); ctx.fill(); ctx.beginPath(); ctx.moveTo(l * 0.3, -l * 0.3); ctx.quadraticCurveTo(-l * 0.2, -l * 0.85, -l * 0.5, -l * 0.2); ctx.fill();
      ctx.fillStyle = vgrad(ctx, -l * 0.45, l * 0.45, [0, css(mixc(dark, WHITE, 0.45))], [0.45, css(dark)], [1, css(mixc(dark, [0, 20, 50], 0.55))]); ctx.beginPath(); ctx.moveTo(l, 0); ctx.quadraticCurveTo(l * 0.2, -l * 0.62, -l * 0.85, w * l * 0.12); ctx.quadraticCurveTo(l * 0.2, l * 0.62, l, 0); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(l * 0.58, -l * 0.1, l * 0.11, 0, 7); ctx.fill(); ctx.fillStyle = '#001'; ctx.beginPath(); ctx.arc(l * 0.61, -l * 0.1, l * 0.06, 0, 7); ctx.fill(); ctx.restore();
    }
    const jelly = fx.jelly ??= [0, 1, 2].map(i => ({ x: 170 + i * 330, y: -H * (0.62 + 0.1 * i), vy: 0, r: 26 + 8 * (i % 2), p: i * 2, arms: Array.from({ length: 6 }, () => Array.from({ length: 11 }, (_, k) => ({ x: 170 + i * 330, y: -H * 0.6 + k * 9, px: 170 + i * 330, py: -H * 0.6 + k * 9 }))) }));
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const j of jelly) {
      j.p += dt * 2.1; const beat = Math.pow(Math.max(0, Math.sin(j.p)), 3); j.vy += (12 - 70 * beat - j.vy * 0.9 + (j.y < -H * 0.9 ? 60 : j.y > -H * 0.42 ? -40 : 0)) * dt; j.y += j.vy * dt; j.x += Math.sin(s * 0.2 + j.r) * 7 * dt; const R = j.r * (1 - 0.2 * beat), c = j.r > 30 ? [255, 130, 210] : [130, 190, 255];
      j.arms.forEach((arm, i) => { // rope physics: remember the last place, keep the distance
        for (const q of arm) { const vx = (q.x - q.px) * 0.965, vy = (q.y - q.py) * 0.965; q.px = q.x; q.py = q.y; q.x += vx + Math.sin(s * 1.1 + q.y / 30) * 2.4 * dt; q.y += vy + 26 * dt * dt * 3; }
        for (let n = 0; n < 3; n++) { arm[0].x = j.x + (i - 2.5) / 2.5 * R * 0.72; arm[0].y = j.y + 3; for (let k = 1; k < arm.length; k++) { const a = arm[k - 1], b = arm[k], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, m = (d - 9) / d; b.x -= dx * m; b.y -= dy * m; } }
        ctx.strokeStyle = css(c, 0.45); ctx.lineWidth = 2.2; ctx.beginPath(); arm.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
      });
      glow(ctx, j.x, j.y - R * 0.3, R * 2.1, c, 0.35 + 0.25 * beat); const g = ctx.createRadialGradient(j.x - R * 0.3, j.y - R * 0.6, 1, j.x, j.y - R * 0.2, R * 1.15); g.addColorStop(0, css(mixc(c, WHITE, 0.8), 0.75)); g.addColorStop(0.5, css(c, 0.42)); g.addColorStop(1, css(c, 0.16)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(j.x - R, j.y); ctx.bezierCurveTo(j.x - R * 1.05, j.y - R * 1.35, j.x + R * 1.05, j.y - R * 1.35, j.x + R, j.y); for (let i = 0; i < 5; i++) ctx.quadraticCurveTo(j.x + R - (i + 0.5) * R * 0.4, j.y + 7, j.x + R - (i + 1) * R * 0.4, j.y); ctx.fill(); ctx.strokeStyle = css(mixc(c, WHITE, 0.5), 0.7); ctx.lineWidth = 1.4; ctx.stroke();
    }
  };
}

// ---------- Zen Garden: koi in the pond ----------
STYLES.zen.under = (ctx, s) => {
  const H = fx.height; ctx.globalCompositeOperation = 'source-over';
  (fx.koi ??= [0, 1, 2, 3, 4].map(i => ({ i, trail: [] }))).forEach(k => {
    const a = s * (0.13 + 0.03 * k.i) * (k.i % 2 ? 1 : -1) + k.i * 1.9, x = 500 + 460 * Math.cos(a), y = -H * (0.095 + 0.055 * Math.sin(a * 2.3 + k.i)), t = k.trail; if (!t.length || Math.hypot(t[0][0] - x, t[0][1] - y) > 4) t.unshift([x, y]); if (t.length > 12) t.pop(); if (t.length < 10) return;
    if (rnd() < fx.dt * 0.5) sim.drop(x / 1000, -y / (H * 0.26), 0.014, 0.08);
    const body = [3, 6.5, 8, 8.2, 7.5, 6.2, 4.6, 3, 1.6, 4.5], c = [[255, 120, 50], [250, 245, 240], [255, 190, 60]][k.i % 3], side = (d, dir) => t.slice(0, 10).map(([px, py], n) => { const [qx, qy] = t[Math.min(9, n + 1)], [rx, ry] = t[Math.max(0, n - 1)], dx = qx - rx, dy = qy - ry, l = Math.hypot(dx, dy) || 1, w = body[n] * dir, wag = Math.sin(s * 5 - n * 0.7 + k.i) * n * 0.45; return [px - dy / l * (w + wag) + d, py + dx / l * (w + wag) * 0.7 + d]; });
    for (const [d, f] of [[7, 'rgba(0,10,15,0.35)'], [0, css(c, 0.82)]]) { ctx.fillStyle = f; ctx.beginPath(); [...side(d, 1), ...side(d, -1).reverse()].forEach(([px, py], n) => (n ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.fill(); }
    ctx.fillStyle = css(c[1] > 200 ? [240, 90, 50] : WHITE, 0.6); for (const n of [2, 5]) { ctx.beginPath(); ctx.arc(t[n][0], t[n][1], 4 - n * 0.3, 0, 7); ctx.fill(); }
  });
};
