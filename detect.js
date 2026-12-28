'use strict';
// Camera line-up. The beamer shows a grey picture with coloured dots; every patch of dots is unique, so a photo tells
// where each point of the beamer picture lands. The grey light also shows the keys, so one photo is enough.
// Used by the phone page (finding) and by Key Rain (drawing the dots). Positions are shares of the beamer picture.
const Detect = (() => {
  const COLS = 74, GREY = 165, COLORS = [[255, 0, 0], [0, 235, 0], [30, 30, 255]];
  const rows = aspect => Math.round(COLS * aspect); // aspect = height / width
  const color = (i, j) => { // fixed pseudo-random colour of dot (column i, row j)
    let h = (i * 374761393 + j * 668265263 + 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 3) % 3;
  };
  function drawDots(ctx, W, H, level = 1) { // level: less light, when the camera sees nothing but glare
    const grey = Math.round(GREY * level); ctx.fillStyle = `rgb(${grey},${grey},${grey})`;
    ctx.fillRect(0, 0, W, H);
    const s = W / COLS, n = rows(H / W);
    for (let j = 0; j < n; j++) for (let i = 0; i < COLS; i++) {
      ctx.beginPath(); ctx.arc((i + 0.5) * s, (j + 0.5) * s, s * 0.29, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${COLORS[color(i, j)].map(v => Math.round(v * level))})`; ctx.fill();
    }
  }

  // ---------- small maths ----------
  function solve(A, b) { // Gaussian elimination
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (Math.abs(A[p][i]) < 1e-14) return null;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (f) { for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
    return x;
  }
  function least(eqs, n) { // eqs: [coefficients, value, weight]
    const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
    for (const [c, v, w = 1] of eqs) for (let i = 0; i < n; i++) { if (!c[i]) continue; b[i] += w * c[i] * v; for (let k = 0; k < n; k++) A[i][k] += w * c[i] * c[k]; }
    return solve(A, b);
  }
  const apply = (h, x, y) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  function invert(h) {
    const [a, b, c, d, e, f, g, i, j] = h, A = e * j - f * i, B = f * g - d * j, C = d * i - e * g, k = 1 / (a * A + b * B + c * C);
    return [A, c * i - b * j, b * f - c * e, B, a * j - c * g, c * d - a * f, C, b * g - a * i, a * e - b * d].map(v => v * k);
  }
  function fitHomography(pairs) { // pairs: [x, y, X, Y]; centred and scaled first, so the sums stay accurate
    const norm = (a, b) => {
      const mx = pairs.reduce((s, p) => s + p[a], 0) / pairs.length, my = pairs.reduce((s, p) => s + p[b], 0) / pairs.length;
      const k = 1 / (pairs.reduce((s, p) => s + Math.hypot(p[a] - mx, p[b] - my), 0) / pairs.length || 1); return [mx, my, k];
    };
    const [mx, my, k] = norm(0, 1), [MX, MY, K] = norm(2, 3), eqs = [];
    for (const p of pairs) {
      const x = (p[0] - mx) * k, y = (p[1] - my) * k, X = (p[2] - MX) * K, Y = (p[3] - MY) * K;
      eqs.push([[x, y, 1, 0, 0, 0, -X * x, -X * y], X], [[0, 0, 0, x, y, 1, -Y * x, -Y * y], Y]);
    }
    const h = least(eqs, 8); if (!h) return null;
    const m = [...h, 1], T = [k, 0, -mx * k, 0, k, -my * k, 0, 0, 1], U = [1 / K, 0, MX, 0, 1 / K, MY, 0, 0, 1];
    const mul = (a, b) => a.map((_, i) => a[i - i % 3] * b[i % 3] + a[i - i % 3 + 1] * b[i % 3 + 3] + a[i - i % 3 + 2] * b[i % 3 + 6]);
    return mul(U, mul(m, T));
  }
  function blur(src, W, H, r) { // box blur, twice
    r = Math.max(1, Math.round(r)); let a = src, out;
    for (let pass = 0; pass < 2; pass++) {
      const t = new Float32Array(W * H); out = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        let s = 0, n = 0; const o = y * W;
        for (let x = 0; x < Math.min(r, W); x++) { s += a[o + x]; n++; }
        for (let x = 0; x < W; x++) { if (x + r < W) { s += a[o + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[o + x - r - 1]; n--; } t[o + x] = s / n; }
      }
      const s = new Float32Array(W); let n = 0;
      for (let y = 0; y < Math.min(r, H); y++) { n++; for (let x = 0; x < W; x++) s[x] += t[y * W + x]; }
      for (let y = 0; y < H; y++) {
        if (y + r < H) { n++; for (let x = 0, o = (y + r) * W; x < W; x++) s[x] += t[o + x]; }
        if (y - r - 1 >= 0) { n--; for (let x = 0, o = (y - r - 1) * W; x < W; x++) s[x] -= t[o + x]; }
        for (let x = 0, o = y * W; x < W; x++) out[o + x] = s[x] / n;
      }
      a = out;
    }
    return out;
  }

  // ---------- dots in the photo ----------
  function findBlobs(img, gap) {
    const { data, width: W, height: H } = img, N = W * H, luma = new Float32Array(N), resp = [];
    for (let i = 0; i < N; i++) luma[i] = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2];
    const around = blur(luma, W, H, gap * 0.8);
    for (let c = 0; c < 3; c++) {
      const a = new Float32Array(N);
      for (let i = 0; i < N; i++) a[i] = 3 * data[i * 4 + c] - luma[i];
      const near = blur(a, W, H, gap * 0.14), far = blur(a, W, H, gap * 0.8);
      for (let i = 0; i < N; i++) near[i] = (near[i] - far[i]) / (around[i] + 45);
      resp.push(near);
    }
    const r = Math.max(2, Math.round(gap * 0.38)), blobs = [];
    for (let y = r; y < H - r; y++) for (let x = r; x < W - r; x++) {
      const i = y * W + x; let c = 0; if (resp[1][i] > resp[0][i]) c = 1; if (resp[2][i] > resp[c][i]) c = 2;
      const R = resp[c], v = R[i]; if (v < 0.07 || v < R[i - 1] || v < R[i + 1] || v < R[i - W] || v < R[i + W]) continue;
      let top = true;
      for (let dy = -r; dy <= r && top; dy++) for (let dx = -r; dx <= r; dx++) if (R[i + dy * W + dx] > v) { top = false; break; }
      if (!top) continue;
      let sx = 0, sy = 0, sw = 0; const q = Math.max(1, Math.round(gap * 0.25)); // centre of the dot, finer than a pixel
      for (let dy = -q; dy <= q; dy++) for (let dx = -q; dx <= q; dx++) { const w = Math.max(0, R[i + dy * W + dx] - v * 0.35); sx += w * dx; sy += w * dy; sw += w; }
      blobs.push({ x: x + sx / sw, y: y + sy / sw, c, v });
    }
    return blobs;
  }
  function index(points, cell) {
    const m = new Map(), key = (x, y) => Math.floor(x / cell) * 65536 + Math.floor(y / cell);
    for (const p of points) { const k = key(p.x, p.y); (m.get(k) ?? m.set(k, []).get(k)).push(p); }
    return (x, y, r) => {
      const out = [];
      for (let a = Math.floor((x - r) / cell); a <= Math.floor((x + r) / cell); a++) for (let b = Math.floor((y - r) / cell); b <= Math.floor((y + r) / cell); b++)
        for (const p of m.get(a * 65536 + b) ?? []) { const d = Math.hypot(p.x - x, p.y - y); if (d <= r) out.push([d, p]); }
      return out.sort((p, q) => p[0] - q[0]);
    };
  }
  // follow the dots from one to the next, but only a small patch: long walks lose count on folds and across gaps
  function patch(seed, near, gap, most) {
    const around = near(seed.x, seed.y, gap * 2.2).filter(([d]) => d > gap * 0.4); if (around.length < 3) return [];
    const [len, first] = around[0], a = [first.x - seed.x, first.y - seed.y];
    const side = around.find(([d, p]) => { const bx = p.x - seed.x, by = p.y - seed.y; return a[0] * by - a[1] * bx > 0.75 * len * d && d < 2.1 * len; });
    if (!side) return [];
    const b = [side[1].x - seed.x, side[1].y - seed.y], start = { p: seed, i: 0, j: 0, a, b }, at = new Set([0]), taken = new Set([seed]), queue = [start];
    for (let q = 0; q < queue.length && queue.length < most; q++) {
      const n = queue[q];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (n.i + di) * 1000 + n.j + dj; if (at.has(k)) continue;
        const v = di ? n.a : n.b, sign = di + dj, hit = near(n.p.x + sign * v[0], n.p.y + sign * v[1], 0.25 * Math.hypot(...v))[0];
        if (!hit || taken.has(hit[1])) continue;
        const step = [sign * (hit[1].x - n.p.x), sign * (hit[1].y - n.p.y)], mix = u => [0.6 * u[0] + 0.4 * step[0], 0.6 * u[1] + 0.4 * step[1]];
        at.add(k); taken.add(hit[1]); queue.push({ p: hit[1], i: n.i + di, j: n.j + dj, a: di ? mix(n.a) : n.a, b: dj ? mix(n.b) : n.b });
      }
    }
    return queue;
  }
  // which part of the dot picture is this patch? Try every place and all four turns.
  function identify(list, R, table) {
    let best = null; const n = list.length, allowed = Math.floor(n * 0.3);
    for (let turn = 0; turn < 4; turn++) {
      const U = new Int16Array(n), V = new Int16Array(n), C = new Uint8Array(n); let u0 = 99, u1 = -99, v0 = 99, v1 = -99;
      list.forEach(({ p, i, j }, m) => { let u = i, v = j; for (let k = 0; k < turn; k++) [u, v] = [-v, u]; U[m] = u; V[m] = v; C[m] = p.c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
      for (let dj = -v0 - 1; dj <= R - v1; dj++) for (let di = -u0 - 1; di <= COLS - u1; di++) {
        let miss = 0; for (let m = 0; m < n; m++) { const x = U[m] + di, y = V[m] + dj; if ((x < 0 || y < 0 || x >= COLS || y >= R || table[y * COLS + x] !== C[m]) && ++miss > allowed) break; }
        if (miss <= allowed && (!best || miss < best.miss)) best = { miss, turn, di, dj };
      }
    }
    // a third of all colours match by chance; ask for far more than luck can give
    if (!best || n - best.miss - n / 3 < 5.2 * Math.sqrt(n * 2 / 9)) return null;
    return list.map(({ p, i, j }) => { let u = i, v = j; for (let k = 0; k < best.turn; k++) [u, v] = [-v, u]; return { p, i: u + best.di, j: v + best.dj }; })
      .filter(m => m.i >= 0 && m.j >= 0 && m.i < COLS && m.j < R && table[m.j * COLS + m.i] === m.p.c);
  }
  // photo -> list of homographies (dot grid -> photo), one per flat surface the light falls on, largest first
  function surfaces(img, aspect, gaps = [13, 20, 9, 30]) {
    const R = rows(aspect), table = new Uint8Array(COLS * R); for (let j = 0; j < R; j++) for (let i = 0; i < COLS; i++) table[j * COLS + i] = color(i, j);
    let best = [], bestScore = 0, info = null;
    for (const gap of gaps) {
      const blobs = findBlobs(img, gap); if (blobs.length < 20 || blobs.length > 12000) continue;
      const near = index(blobs, gap), known = new Map(), out = []; let tries = 0;
      const seeds = [...blobs].sort((p, q) => q.v - p.v), tried = new Set();
      const patchesFound = [];
      for (const seed of seeds) {
        if (known.has(seed) || tried.has(seed)) continue; if (++tries > 160) break;
        const list = patch(seed, near, gap, 64); if (list.length < 24) { tried.add(seed); continue; }
        const m = identify(list, R, table);
        for (const q of list.slice(0, m ? 64 : 9)) tried.add(q.p);
        if (!m) continue; patchesFound.push(m); for (const q of m) known.set(q.p, q);
      }
      // from the known dots on to all their neighbours; whoever loses the pattern on the way is stopped
      const place = new Map(), queue = []; // grid place -> dot
      for (const m of patchesFound) {
        const by = new Map(m.map(q => [q.j * COLS + q.i, q])), dir = (q, di, dj) => { for (const s of [1, -1]) { const o = by.get((q.j + s * dj) * COLS + q.i + s * di); if (o) return [s * (o.p.x - q.p.x), s * (o.p.y - q.p.y)]; } return null; };
        for (const q of m) { const a = dir(q, 1, 0), b = dir(q, 0, 1); if (a && b && !place.has(q.j * COLS + q.i)) { const n = { p: q.p, i: q.i, j: q.j, a, b, trust: 1, ok: true }; place.set(q.j * COLS + q.i, n); queue.push(n); } }
      }
      const taken = new Set([...place.values()].map(n => n.p));
      for (let q = 0; q < queue.length; q++) {
        const n = queue[q]; if (n.trust < 0.62) continue;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0]]) {
          const i = n.i + di, j = n.j + dj, k = j * COLS + i; if (i < 0 || j < 0 || i >= COLS || j >= R || place.has(k)) continue;
          const v = di ? n.a : n.b, sign = di + dj, len = Math.min(Math.hypot(...n.a), Math.hypot(...n.b)), hit = near(n.p.x + sign * v[0], n.p.y + sign * v[1], 0.24 * len)[0]; if (!hit || taken.has(hit[1])) continue;
          const step = [(hit[1].x - n.p.x) / sign, (hit[1].y - n.p.y) / sign], mix = u => [0.65 * u[0] + 0.35 * step[0], 0.65 * u[1] + 0.35 * step[1]], ok = table[k] === hit[1].c;
          const m = { p: hit[1], i, j, a: di ? mix(n.a) : n.a, b: dj ? mix(n.b) : n.b, trust: 0.82 * n.trust + (ok ? 0.18 : 0), ok };
          place.set(k, m); taken.add(m.p); queue.push(m);
        }
      }
      let rest = [...place.values()].filter(n => n.ok && n.trust > 0.62).map(n => [n.i, n.j, n.p.x, n.p.y]);
      // flat surfaces: the plane that most dots lie on, then the next one among those left over
      let rnd = 7; const random = n => { rnd = (Math.imul(rnd, 1103515245) + 12345) >>> 0; return Math.floor((rnd >>> 8) / 16777216 * n); };
      const tol = Math.max(1, img.width / 900) * 1.1, fits = (h, list, t) => list.filter(p => { const w = h[6] * p[0] + h[7] * p[1] + h[8], x = (h[0] * p[0] + h[1] * p[1] + h[2]) / w - p[2], y = (h[3] * p[0] + h[4] * p[1] + h[5]) / w - p[3]; return x * x + y * y < t * t; });
      const matched = rest.length;
      for (let plane = 0; plane < 5 && rest.length >= 60; plane++) {
        const rowsOf = Array.from({ length: R }, () => []); for (const p of rest) rowsOf[p[1]].push(p);
        const full = rowsOf.map((l, j) => [j, l]).filter(([, l]) => l.length > 5); if (full.length < 3) break;
        let top = []; const sample = rest.length > 500 ? rest.filter((_, i) => i % Math.ceil(rest.length / 500) === 0) : rest;
        for (let t = 0; t < 700; t++) { // two dots on one row, two on a row not far away
          const [j, l] = full[random(full.length)], others = full.filter(([k]) => Math.abs(k - j) > 1 && Math.abs(k - j) < 9); if (!others.length) continue;
          const l2 = others[random(others.length)][1], a = l[random(l.length)], b = l[random(l.length)], c = l2[random(l2.length)], d = l2[random(l2.length)];
          if (Math.abs(a[0] - b[0]) < 8 || Math.abs(c[0] - d[0]) < 8) continue;
          const h = fitHomography([a, b, c, d]); if (!h) continue; const f = fits(h, sample, tol * 1.6); if (f.length > top.length) top = f;
        }
        if (top.length < 12) break;
        let h = fitHomography(top), pairs = top; for (let r = 0; r < 4 && h; r++) { pairs = fits(h, rest, tol * (r < 2 ? 2 : 1.6)); h = pairs.length > 11 ? fitHomography(pairs) : null; }
        if (!h || pairs.length < 40) break;
        for (let r = 0; r < 6; r++) { // the camera bends the plane a little: follow the bend outwards, a few dots at a time
          const at = lens({ h, pairs }), is = pairs.map(p => p[0]), js = pairs.map(p => p[1]), i0 = Math.min(...is) - 7, i1 = Math.max(...is) + 7, j0 = Math.min(...js) - 1, j1 = Math.max(...js) + 1;
          const more = rest.filter(p => { if (p[0] < i0 || p[0] > i1 || p[1] < j0 || p[1] > j1) return false; const q = at(p[0], p[1]); return Math.hypot(q[0] - p[2], q[1] - p[3]) < tol * 1.7; });
          if (more.length <= pairs.length) break; pairs = more; h = fitHomography(pairs) ?? h;
        }
        const gone = new Set([...pairs, ...fits(h, rest, tol * 2)]); out.push({ h, pairs }); rest = rest.filter(p => !gone.has(p));
      }
      const score = out.reduce((s, o) => s + o.pairs.length, 0);
      if (score > bestScore) { bestScore = score; best = out; info = { gap, blobs: blobs.length, patches: patchesFound.length, tries, matched }; }
      if (bestScore > 250) break;
    }
    best.sort((a, b) => b.pairs.length - a.pairs.length); best.info = info;
    return best;
  }

  // ---------- keys in the straightened picture ----------
  // Cameras (and beamers) bend straight lines a little: what is left after the flat fit follows a smooth curve
  const terms = (i, j) => { const x = i / COLS * 2 - 1, y = j / COLS * 2 - 0.56; return [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y]; };
  function lens({ h, pairs }) {
    const rest = pairs.map(([i, j, X, Y]) => { const [x, y] = apply(h, i, j); return [terms(i, j), X - x, Y - y]; });
    const js = pairs.map(p => p[1]), is = pairs.map(p => p[0]), box = [Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)];
    const fit = c => least([...rest.map(r => [r[0], r[c]]), ...terms(0, 0).map((_, i, a) => [a.map((_, k) => (k === i ? 1 : 0)), 0, 0.02])], 10), a = pairs.length > 60 && fit(1), b = a && fit(2);
    const hold = (v, lo, hi) => Math.min(hi, Math.max(lo, v)); // no guessing beyond the dots that were seen
    return (i, j) => { const p = apply(h, i, j); if (!b) return p; const t = terms(hold(i, box[0], box[1]), hold(j, box[2], box[3])); return [t.reduce((q, v, k) => q + v * a[k], p[0]), t.reduce((q, v, k) => q + v * b[k], p[1])]; };
  }

  // The dots' own surface is the keys' surface, so everything that lies on it is exact: the gaps between the white keys and
  // their front and back edge. The black keys stand above it and lean over in a slanted view; they only tell which gap is which.
  const BLACK_GAP = k => ![0, 3].includes(((k % 7) + 7) % 7); // gap 0 = left of C, gap 3 = E|F
  function findKeys(img, surface, aspect) {
    let best = null, fail = { fail: 'keys' };
    const view = straighten(img, surface, aspect), attempt = (dir, rough) => { const r = keysAlong(view, surface, aspect, dir, rough); if (r.quad && r.score >= 0.9) { if (!best || r.value > best.value) best = r; } else if ((r.stage ?? 0) > (fail.stage ?? 0)) fail = r.quad ? { fail: 'keys', stage: 4, q: r.score } : r; };
    for (const dir of [1, -1]) { const l = lastDots(view, surface, dir); if (l) attempt(dir, l); if (best?.score > 0.95) return best; }
    for (const [dir, line] of steps(view)) { attempt(dir, line); if (best?.score > 0.95) break; } // other places where light turns to dark
    return best ?? fail;
  }
  const robust = (list, k = 2.5, floor = 1.2) => { let line = null, use = list; for (let r = 0; r < 6; r++) { line = least(use.map(e => [[e[0], 1], e[1]]), 2); if (!line) return null; const off = e => Math.abs(e[1] - line[0] * e[0] - line[1]), t = med(use.map(off)); const n = list.filter(e => off(e) <= Math.max(floor, t * k)); if (n.length < 3) break; use = n; } return { line, use }; };
  function lastDots({ W, j0 }, surface, dir) { // the front edge lies just behind the last dots of the keys' surface
    const dots = surface.pairs.map(p => [(p[0] + 0.5) * SC, (p[1] - j0 + 0.5) * SC]), last = [], BL = 5 * SC;
    for (let x = 0; x < W; x += BL) { const l = dots.filter(p => p[0] >= x && p[0] < x + BL).map(p => p[1] * dir).sort((a, b) => b - a); if (l.length > 5) last.push([x + BL / 2, l[1] * dir]); }
    return last.length < 4 ? null : robust(last, 2.5, SC * 0.6)?.line;
  }
  function steps({ W, H, B }) { // long, nearly level lines with light on one side and less light on the other
    const BW = 3 * SC, nb = Math.floor(W / BW), row = [], cand = [];
    for (let b = 0; b < nb; b++) { const r = new Float32Array(H); for (let y = 0; y < H; y++) { const v = []; for (let x = b * BW; x < (b + 1) * BW; x += 5) { const q = B[y * W + x]; if (q >= 0) v.push(q); } r[y] = v.length > 6 ? v.sort((p, q) => p - q)[Math.floor(v.length * 0.8)] : -1; } row.push(r); }
    for (let f = -0.16; f <= 0.161; f += 0.01) for (let o = 4; o < H - 4; o += 3) {
      const sum = [0, 0]; let n = 0; for (let b = 0; b < nb; b++) { const y = Math.round(o + f * ((b + 0.5) * BW - W / 2)); if (y < 6 || y >= H - 6) continue; const a = row[b][y - 5], c = row[b][y + 5]; if (a < 0 || c < 0) continue; n++; const d = (a - c) / Math.max(a, c, 30); if (d > 0.1) sum[0] += Math.min(d, 0.5); if (d < -0.1) sum[1] += Math.min(-d, 0.5); }
      if (n > nb * 0.35) sum.forEach((v, i) => { if (v / n > 0.08) cand.push([v / n, i ? -1 : 1, f, o]); });
    }
    cand.sort((a, b) => b[0] - a[0]); const out = []; for (const c of cand) { if (out.length > 7) break; if (!out.some(o => o[1] === c[1] && Math.abs(o[3] - c[3]) < SC * 0.8)) out.push(c); }
    return out.map(([, dir, f, o]) => [dir, [f, o - f * W / 2]]);
  }
  const SC = 22; // pixels per dot in the straightened picture
  function straighten(img, surface, aspect) {
    const { data, width: iw, height: ih } = img, bend = lens(surface), js = surface.pairs.map(p => p[1]).sort((a, b) => a - b);
    const j0 = Math.max(-1, js[Math.floor(js.length * 0.02)] - 5), j1 = Math.min(rows(aspect), js[Math.floor(js.length * 0.98)] + 6), W = COLS * SC, H = Math.ceil((j1 - j0) * SC), S = new Float32Array(W * H).fill(-1), B = new Float32Array(W * H).fill(-1);
    // where to look in the photo: exact every 11 pixels, in between it runs straight
    const Q = 11, gw = Math.ceil(W / Q) + 1, gh = Math.ceil(H / Q) + 1, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh);
    for (let b = 0; b < gh; b++) for (let a = 0; a < gw; a++) { const p = bend(a * Q / SC - 0.5, j0 + b * Q / SC - 0.5); gx[b * gw + a] = p[0]; gy[b * gw + a] = p[1]; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = Math.floor(x / Q), b = Math.floor(y / Q), u = x / Q - a, v = y / Q - b, g = b * gw + a, mix = m => (m[g] * (1 - u) + m[g + 1] * u) * (1 - v) + (m[g + gw] * (1 - u) + m[g + gw + 1] * u) * v;
      const px = mix(gx), py = mix(gy), x0 = Math.floor(px), y0 = Math.floor(py); if (!(x0 >= 0 && y0 >= 0 && x0 < iw - 1 && y0 < ih - 1)) continue;
      const fx = px - x0, fy = py - y0, i = (y0 * iw + x0) * 4, k = iw * 4, w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy; let m = 0, l = 0;
      for (let c = 0; c < 3; c++) { l = data[i + c] * w0 + data[i + 4 + c] * w1 + data[i + k + c] * w2 + data[i + k + 4 + c] * w3; if (l > m) m = l; }
      S[y * W + x] = m; B[y * W + x] = l; // brightest colour (hides the dots), and blue (key fronts in lamp light have little of it)
    }
    // The dots are a little brighter than the grey around them. Their places are known, so take them out.
    const ratio = [[], [], []], R = rows(aspect), spot = (i, j) => { const x = Math.round(i * SC), y = Math.round((j - j0) * SC); return x < 0 || y < 0 || x >= W || y >= H ? -1 : S[y * W + x]; };
    for (let j = Math.max(1, j0); j < Math.min(R - 1, j1); j++) for (let i = 1; i < COLS - 1; i++) { const n = [spot(i, j), spot(i + 1, j), spot(i, j + 1), spot(i + 1, j + 1)], a = Math.min(...n), b = Math.max(...n); if (a > 60 && b < a * 1.12) ratio[color(i, j)].push(spot(i + 0.5, j + 0.5) / (a + b) * 2); }
    const gain = ratio.map(v => (v.length > 15 ? v.sort((a, b) => a - b)[v.length >> 1] : 1));
    for (let y = 0; y < H; y++) { const j = Math.floor(y / SC + j0); if (j < 0 || j >= R) continue; for (let x = 0; x < W; x++) { const o = y * W + x; if (S[o] < 0) continue; const i = Math.floor(x / SC), part = Math.min(1, Math.max(0, (0.36 - Math.hypot(x / SC - i - 0.5, y / SC + j0 - j - 0.5)) / 0.14)); if (part) S[o] /= 1 + (gain[color(i, j)] - 1) * part; } }
    return { W, H, S, B, j0 };
  }
  function med(a) { a.sort((x, y) => x - y); return a[a.length >> 1]; }
  function keysAlong({ W, H, S, B, j0 }, surface, aspect, dir, rough) {
    const get = (M, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y); if (!(x0 >= 0 && y0 >= 0 && x0 < W - 1 && y0 < H - 1)) return -1; const i = y0 * W + x0, a = M[i], b = M[i + 1], c = M[i + W], d = M[i + W + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) return -1; const fx = x - x0, fy = y - y0; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; };
    // --- front edge: the last dots of this surface show about where, the step from light to dark shows exactly
    const step = (x0, x1, y0, y1, M, first, need, slope = rough[0]) => { // step from light to dark while going from y0 to y1; 80 % level of each row, so dots and gaps do not count
      const s = Math.sign(y1 - y0), row = []; for (let y = y0; s * (y1 - y) >= 0; y += s) { const v = []; for (let x = x0; x < x1; x += 3) { const g = get(M, x, y + slope * (x - (x0 + x1) / 2)); if (g >= 0) v.push(g); } row.push(v.length > (x1 - x0) / 6 ? v.sort((a, b) => a - b)[Math.floor(v.length * 0.8)] : -1); }
      const top = Math.max(...row.slice(0, SC)); if (top < 25) return null; let hit = null;
      for (let i = 3; i < row.length - 4; i++) { const before = (row[i - 3] + row[i - 2] + row[i - 1]) / 3, after = (row[i + 1] + row[i + 2] + row[i + 3]) / 3; if (row[i - 3] < 0 || row[i + 3] < 0) continue; const g = (before - after) / top; if (g > need && (!hit || g > hit[0])) hit = [g, i]; else if (first && hit && i > hit[1] + 4) break; }
      if (!hit) return null; const at = i => ((row[i - 1] ?? 0) - (row[i + 1] ?? 0)), [a, b, c] = [at(hit[1] - 1), at(hit[1]), at(hit[1] + 1)], q = a - 2 * b + c; return y0 + s * (hit[1] + (q ? Math.max(-1, Math.min(1, (a - c) / (2 * q))) : 0));
    };
    const fronts = []; for (let x = 0; x < W - SC; x += 2 * SC) { const m = x + 1.5 * SC, y = rough[0] * m + rough[1], e = step(x, x + 3 * SC, y - dir * 1.3 * SC, y + dir * 2 * SC, B, true, 0.14); if (e !== null) fronts.push([m, e]); }
    if (fronts.length < 6) return { fail: 'front edge', stage: 1 };
    const front = robust(fronts), [f1, f0] = front.line, yF = x => f1 * x + f0;
    if (front.use.length < fronts.length * 0.4 || Math.abs(f1) > 0.35) return { fail: 'front edge', stage: 1 };
    // --- gaps: thin dark lines in the front part of the white keys, where no black key stands
    const D = 3, lineAt = (x, t0, t1, lean) => { let sum = 0, k = 0; for (let i = 0; i <= 10; i++) { const t = t0 + (t1 - t0) * i / 10, y = yF(x) - dir * t, X = x + lean * t, v = get(S, X, y), a = get(S, X - D, y), b = get(S, X + D, y); if (v > 0 && a > 0 && b > 0) { sum += Math.max(-0.05, Math.min(0.4, 1 - v / Math.min(a, b))); k++; } } return k > 6 ? sum / k : 0; };
    let top = { e: 0 }; for (let lean = -0.4; lean <= 0.401; lean += 0.025) { const g = new Float32Array(W); let e = 0; for (let x = 4; x < W - 4; x++) { g[x] = Math.max(0, lineAt(x, 0.35 * SC, 2.4 * SC, lean)); e += g[x] ** 2; } if (e > top.e) top = { e, g, lean }; }
    const { g, lean } = top; if (!g) return { fail: 'gaps', stage: 2 };
    const soft = g.map((v, x) => Math.max(v, 0.8 * (g[x - 1] ?? 0), 0.8 * (g[x + 1] ?? 0), 0.4 * (g[x - 2] ?? 0), 0.4 * (g[x + 2] ?? 0)));
    let comb = { q: 0 }; // regular lines, best in some part of the picture
    for (const mid of [0.5, 0.3, 0.7]) for (let p = 1.12 * SC; p < 3.6 * SC; p *= 1.006) { const n = Math.min(7, Math.floor(W * 0.28 / p)); for (let o = 0; o < p; o += 1) { let on = 0, off = 0; for (let k = -n; k <= n; k++) { const x = Math.round(W * mid + o + k * p); on += Math.min(0.12, soft[x] ?? 0); off += Math.min(0.12, soft[Math.round(x + p / 2)] ?? 0) + Math.min(0.12, soft[Math.round(x + p / 3)] ?? 0) + Math.min(0.12, soft[Math.round(x + p * 2 / 3)] ?? 0); } const q = (on - off / 3) / (2 * n + 1); if (q > comb.q) comb = { q, p, x: W * mid + o }; } }
    if (comb.q < 0.012) return { fail: 'gaps', stage: 2, q: comb.q };
    const track = new Map(), peak = (x, r) => { let b = null; for (let i = Math.max(1, Math.round(x - r)); i <= Math.min(W - 2, Math.round(x + r)); i++) if (g[i] >= g[i - 1] && g[i] >= g[i + 1]) { const v = g[i] * (1 - 0.5 * Math.abs(i - x) / r); if (!b || v > b[0]) b = [v, i, g[i]]; } if (!b || b[2] < 0.012) return null; const i = b[1], q = g[i - 1] - 2 * g[i] + g[i + 1]; return i + (q ? (g[i - 1] - g[i + 1]) / (2 * q) : 0); };
    for (const way of [1, -1]) { let x = comb.x, p = comb.p, missed = 0, before = null; for (let k = 0; Math.abs(k) < 80 && x > -p && x < W + p && missed < 6; k += way) { const h = peak(x, p * (missed ? 0.24 : 0.18)); if (h !== null) { if (before !== null && missed === 0) p = Math.max(comb.p * 0.6, Math.min(comb.p * 1.6, 0.75 * p + 0.25 * Math.abs(h - before))); x = h; before = h; track.set(k, h); missed = 0; } else { missed++; } x += way * p; } }
    if (track.size < 10) return { fail: 'gaps', stage: 2, lines: track.size };
    // --- which gap is which: dark behind it where a black key stands
    const pitchAt = k => { const a = track.get(k - 1) ?? track.get(k), b = track.get(k + 1) ?? track.get(k), n = (track.has(k - 1) ? 1 : 0) + (track.has(k + 1) ? 1 : 0); return n ? (b - a) / n : comb.p; };
    const back = []; for (const [k, x] of track) { const p = pitchAt(k), v = [], w = []; for (let t = 2.75; t < 3.9; t += 0.12) for (const e of [-0.07, 0, 0.07]) { const s = get(S, x + (lean * t + e) * p, yF(x) - dir * t * p); if (s >= 0) v.push(s); } for (let t = 0.5; t < 1.8; t += 0.12) for (const e of [-0.3, 0.3]) { const s = get(S, x + (lean * t + e) * p, yF(x) - dir * t * p); if (s >= 0) w.push(s); } if (v.length > 12 && w.length > 8) back.push([k, Math.min(1, med(v) / med(w))]); }
    if (back.length < 10) return { fail: 'back edge', stage: 3 };
    let phase = null; const phases = []; for (let ph = 0; ph < 7; ph++) { let a = 0, na = 0, b = 0, nb = 0; for (const [k, v] of back) if (BLACK_GAP(dir * k - ph)) { a += v; na++; } else { b += v; nb++; } const q = nb && na ? b / nb - a / na : -1; phases.push(q); if (!phase || q > phase.q) phase = { q, ph }; }
    const second = Math.max(...phases.filter((_, i) => i !== phase.ph)); if (phase.q < 0.3 || phase.q - second < 0.12) return { fail: 'keys', stage: 3, q: phase.q };
    const ks = [...track.keys()], centre = Math.round(dir * ks.reduce((a, b) => a + b, 0) / ks.length) - phase.ph, shift = phase.ph + 7 * Math.round((centre - 7) / 7), real = k => dir * k - shift;
    // --- exact points on every gap, at several depths, and pieces of the back edge
    const cols = surface.pairs.map(p => p[0]).sort((a, b) => a - b), x0 = (cols[cols.length * 0.01 | 0] - 1.5) * SC, x1 = (cols[cols.length * 0.99 | 0] + 2.5) * SC; // beyond the last dots everything is a guess
    const pts = [], fine = (x, p, t0, t1, l) => { let b = null; const v = [], r = p * 0.13; for (let e = -r; e <= r; e += 0.5) v.push(lineAt(x + e, t0, t1, l)); let i = 0; v.forEach((q, n) => { if (q > v[i]) i = n; }); if (i === 0 || i === v.length - 1 || v[i] < 0.014) return null; const q = v[i - 1] - 2 * v[i] + v[i + 1]; b = x - r + 0.5 * (i + (q ? (v[i - 1] - v[i + 1]) / (2 * q) : 0)); return b; };
    for (const [k, x] of track) {
      if (x < x0 || x > x1) continue;
      const p = pitchAt(k); let l = lean, s = 0; for (let d = -0.1; d <= 0.101; d += 0.02) { const v = lineAt(x, 0.3 * p, 1.7 * p, lean + d); if (v > s) { s = v; l = lean + d; } }
      const add = (a, b) => { const h = fine(x, p, a * p, b * p, l); if (h !== null) { const t = (a + b) / 2 * p; pts.push({ k: real(k), xy: [h + l * t, yF(h) - dir * t] }); } };
      add(0.2, 0.75); add(0.75, 1.3); add(1.3, 1.85);
      if (!BLACK_GAP(real(k))) for (let a = 2.4; a < 5.4; a += 0.6) add(a, a + 0.6);
    }
    if (pts.length < 20) return { fail: 'gaps', stage: 3 };
    const edges = front.use.map(e => ({ v: 1, xy: e })), backs = [];
    for (const [k, x] of track) if (!BLACK_GAP(real(k))) { const p = pitchAt(k), X = x + lean * 6 * p, e = step(X - p * 0.42, X + p * 0.42, yF(x) - dir * 4.4 * p, yF(x) - dir * 8 * p, S, true, 0.25, f1); if (e !== null) backs.push([X, e]); }
    const rear = backs.length >= 3 ? robust(backs, 2.5, 2.5) : null; if (!rear || rear.use.length < 3) return { fail: 'back edge', stage: 4, backs: backs.length };
    for (const e of rear.use) edges.push({ v: 0, xy: e });

    // beamer -> keys: k = (a x + b y + c) / (g x + h y + 1), v = (d x + e y + f) / (same)
    let use = pts, m = null, curve = [0, 0, 0, 0], rest; const N = 1 / W, all = pts.map(p => p.k), k0 = Math.min(...all), k1 = Math.max(...all), mk = (k0 + k1) / 2, wk = (k1 - k0) / 2 || 1;
    const pow = k => { const x = (k - mk) / wk; return [1, x, x * x, x * x * x]; }, bow = k => pow(k).reduce((a, v, i) => a + v * curve[i], 0), nf = 3 * Math.max(1, pts.length / 120);
    for (let round = 0; round < 6; round++) {
      const eq = []; for (const p of use) { const x = p.xy[0] * N, y = p.xy[1] * N; eq.push([[x, y, 1, 0, 0, 0, -p.k * x, -p.k * y], p.k, 1]); }
      for (const e of edges) { const x = e.xy[0] * N, y = e.xy[1] * N; eq.push([[0, 0, 0, x, y, 1, -e.v * x, -e.v * y], e.v, nf * (e.v ? 1 : 2)]); }
      m = least(eq, 8); if (!m) return { fail: 'fit', stage: 4 };
      rest = p => p.k - apply([...m, 1], p.xy[0] * N, p.xy[1] * N)[0];
      curve = least([...use.map(p => [pow(p.k), rest(p)]), ...[0, 1, 2, 3].map(i => [[0, 1, 2, 3].map(k => +(k === i)), 0, 0.5])], 4) ?? curve;
      const err = p => Math.abs(rest(p) - bow(p.k)), typical = med(use.map(err)); use = pts.filter(p => err(p) <= Math.max([0.45, 0.35, 0.25, 0.15, 0.1, 0.08][round], typical * 2.6)); if (use.length < 20) return { fail: 'fit', stage: 4 };
    }
    const errors = use.map(p => Math.abs(rest(p) - bow(p.k))), keysToBeamer = invert([...m, 1]);
    // what a flat fit cannot follow, key by key: a small sideways correction in white keys, smoothed over its neighbours
    const by = new Map(), bends = []; for (const p of use) (by.get(p.k) ?? by.set(p.k, []).get(p.k)).push(rest(p));
    for (const k of [...by.keys()].sort((a, b) => a - b)) { const v = [k - 1, k, k, k + 1].filter(i => by.has(i)).map(i => med([...by.get(i)])); bends.push([k, -v.reduce((a, b) => a + b, 0) / v.length]); }
    const point = (k, v) => { const [x, y] = apply(keysToBeamer, k, v); return [x, (y * W / SC + j0) / COLS / aspect]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * aspect), depth = dist(point(7, 1), point(7, 0)) / dist(point(7, 1), point(8, 1));
    if (!(depth > 4 && depth < 9)) return { fail: 'shape', stage: 4, depth };
    const lines = new Set(use.map(p => p.k)).size, share = back.filter(([k, v]) => (v < 0.6) === BLACK_GAP(real(k))).length / back.length;
    // four points are the whole answer: 2 octaves wide, full key length
    return { bends, quad: [point(0, 0), point(14, 0), point(14, 1), point(0, 1)], score: share, value: share + 0.5 * phase.q + lines / 100, error: med(errors), lines, points: use.length, depth, q: phase.q, turned: point(1, 0.5)[0] < point(0, 0.5)[0] };
  }

  // The whole way: photo in, position of the keys in the beamer picture out.
  function locate(img, aspect = 1080 / 1920) {
    const list = surfaces(img, aspect); let fail = { fail: 'dots', dots: list[0]?.pairs.length ?? 0, info: list.info };
    for (const s of list.slice(0, 5)) { const r = findKeys(img, s, aspect); if (r?.quad) return { ...r, dots: s.pairs.length, camera: lens(s), info: list.info }; if (r && fail.fail === 'dots') fail = { ...r, dots: s.pairs.length, info: list.info }; }
    return fail;
  }
  // Several pictures together: every one shows some keys better than others. Octaves are counted alike first, then each gap takes the middle value.
  const place = r => fitHomography([[0, 0], [14, 0], [14, 1], [0, 1]].map((p, i) => [...p, ...r.quad[i]]));
  function octaves(a, ref) { // how many octaves a counts differently from ref, and how far apart they are then (white keys)
    const h = invert(place(ref)), p = apply(place(a), 7, 0.9), [u, v] = apply(h, p[0], p[1]), n = Math.round((u - 7) / 7), hb = place(a);
    const bend = new Map(ref.bends), off = a.bends.filter(([k]) => bend.has(k + 7 * n)).map(([k, d]) => { const q = apply(h, ...apply(hb, k + d, 0.9)); return Math.max(Math.abs(q[0] - bend.get(k + 7 * n) - k - 7 * n), 3 * Math.abs(q[1] - 0.9)); });
    return { n, off: off.length > 5 ? med(off) : 9, v };
  }
  function combine(list) {
    const ref = list.reduce((a, b) => (b.value > a.value ? b : a)), at = new Map();
    for (const r of list) { const h = place(r), { n } = octaves(r, ref); for (const [k, d] of r.bends) (at.get(k + 7 * n) ?? at.set(k + 7 * n, []).get(k + 7 * n)).push([...apply(h, k + d, 0), ...apply(h, k + d, 1)]); }
    const ks = [...at.keys()].sort((a, b) => a - b), pos = new Map(ks.map(k => [k, [0, 1, 2, 3].map(i => { const v = at.get(k).map(p => p[i]).sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m] + v[m - 1]) / 2; })]));
    const h = fitHomography(ks.flatMap(k => { const p = pos.get(k); return [[k, 0, p[0], p[1]], [k, 1, p[2], p[3]]]; })); if (!h) return ref;
    const back = invert(h), bends = ks.map(k => { const p = pos.get(k); return [k, (apply(back, p[0], p[1])[0] + apply(back, p[2], p[3])[0]) / 2 - k]; });
    for (const end of [bends.slice(0, 6), bends.slice(-6).reverse()]) { // a few keys further, as the last ones lead
      if (end.length < 6) break; const way = Math.sign(end[0][0] - end[5][0]), slope = (end[0][1] - end[5][1]) / Math.abs(end[0][0] - end[5][0]);
      for (let i = 1; i <= 5; i++) bends.push([end[0][0] + way * i, Math.max(-0.95, Math.min(0.95, end[0][1] + slope * i))]);
    }
    return { quad: [[0, 0], [14, 0], [14, 1], [0, 1]].map(p => apply(h, ...p)), bends: bends.sort((a, b) => a[0] - b[0]), turned: ref.turned, lines: ks.length, count: list.length };
  }
  return { combine, octaves, COLS, rows, color, drawDots, surfaces, findKeys, locate, fitHomography, apply, invert };
})();
if (typeof module === 'object') module.exports = Detect;
