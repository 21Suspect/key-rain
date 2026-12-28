'use strict';
// A QR code for one short address (version 4, level L: up to 78 characters). Returns rows of true/false.
function qrCode(text) {
  const N = 33, DATA = 80, EC = 20, bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > 78) throw new Error('too long for this code');
  const bits = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, DATA * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const mul = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
  let gen = [1]; for (let i = 0; i < EC; i++) { const g = new Array(gen.length + 1).fill(0); gen.forEach((c, k) => { g[k] ^= c; g[k + 1] ^= mul(c, exp[i]); }); gen = g; }
  const rest = [...data, ...new Array(EC).fill(0)];
  for (let i = 0; i < DATA; i++) { const f = rest[i]; if (f) gen.forEach((c, k) => { rest[i + k] ^= mul(c, f); }); }
  const all = [...data, ...rest.slice(DATA)].flatMap(b => [7, 6, 5, 4, 3, 2, 1, 0].map(i => b >> i & 1));
  const m = Array.from({ length: N }, () => new Array(N).fill(null)), set = (r, c, v) => { if (r >= 0 && c >= 0 && r < N && c < N) m[r][c] = !!v; };
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, d !== 2 && d < 4); }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(26 + r, 26 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < N - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const form = 0b111011111000100, f = i => form >> i & 1; // level L, mask 0
  for (let i = 0; i < 15; i++) {
    if (i < 6) set(i, 8, f(i)); else if (i < 8) set(i + 1, 8, f(i)); else set(N - 15 + i, 8, f(i));
    if (i < 8) set(8, N - 1 - i, f(i)); else if (i < 9) set(8, 7, f(i)); else set(8, 14 - i, f(i));
  }
  set(N - 8, 8, 1);
  let k = 0, up = true;
  for (let c = N - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < N; i++) { const r = up ? N - 1 - i : i; for (const x of [c, c - 1]) if (m[r][x] === null) m[r][x] = !!((all[k++] ?? 0) ^ ((r + x) % 2 === 0)); } up = !up; }
  return m;
}
if (typeof module === 'object') module.exports = qrCode;
