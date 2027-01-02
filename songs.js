// Built-in pieces (all public domain compositions, typed in by hand) and a small MIDI file reader.
// A note is {n: MIDI number, t: start in seconds, d: length in seconds, h: 'R' | 'L'}.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOf = name => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
};

// "E5:1 r:1 C4+E4:2" -> notes; lengths are in units of `unit` seconds.
function line(str, hand, unit) {
  let t = 0;
  const out = [];
  for (const tok of str.replace(/\|/g, ' ').trim().split(/\s+/)) { // | only marks bars
    const [p, len] = tok.split(':');
    const d = +len * unit;
    if (p !== 'r') for (const name of p.split('+')) out.push({ n: midiOf(name), t, d, h: hand });
    t += d;
  }
  return out;
}

// Left hand from chord names, one entry per bar ("F,C" = two chords in the bar).
// oompah: bass-chord-fifth-chord · waltz: bass-chord-chord · arp: broken chord · octaves: bouncing bass · block: held chord
function chords(str, style, meter, pickup, unit, step = 1) {
  const out = [];
  const put = (n, t, d) => out.push({ n, t: t * unit, d: d * unit, h: 'L' });
  str.trim().split(/\s+/).forEach((bar, i) => {
    const parts = bar.split(',');
    parts.forEach((name, k) => {
      const [, root, minor, seventh] = /^([A-G][#b]?)(m?)(7?)$/.exec(name);
      const len = meter / parts.length, t0 = pickup + i * meter + k * len;
      const pc = midiOf(root + '2') % 12, third = minor ? 3 : 4;
      const bass = 36 + pc;
      const mid = [0, third, seventh ? 10 : 7].map(x => 48 + (pc + x) % 12).sort((a, b) => a - b); // stays below middle C
      const low = pc >= 5 ? 36 + pc : 48 + pc;
      if (style === 'block') return [0, third, 7].forEach(x => put(low + x, t0, len));
      for (let j = 0; j * step < len - 1e-6; j++) {
        const t = t0 + j * step;
        if (style === 'oompah') j % 2 ? mid.forEach(n => put(n, t, step * 0.8)) : put(j % 4 === 2 ? (bass + 7 > 47 ? bass - 5 : bass + 7) : bass, t, step);
        if (style === 'waltz') j % 3 ? mid.forEach(n => put(n, t, step * 0.8)) : put(bass, t, step);
        if (style === 'arp') put([bass, mid[0], mid[1], mid[2], mid[1], mid[0]][j % (len / step % 4 === 0 ? 4 : 6)], t, step);
        if (style === 'octaves') put(bass + (j % 2) * 12, t, step);
      }
    });
  });
  return out;
}
const x = (s, n) => Array(n).fill(s).join(' ');

// A whole song as two verses: first simple, then the melody an octave higher over a livelier left hand.
function verses({ right, left, meter, pickup = 0, unit, style, then, step = 1, thenStep = 1 }) {
  const melody = line(right, 'R', unit), verse = left.trim().split(/\s+/).length * meter * unit;
  return [...melody, ...chords(left, style, meter, pickup, unit, step),
    ...melody.map(n => ({ ...n, n: n.n + 12, t: n.t + verse })),
    ...chords(left, then, meter, pickup, unit, thenStep).map(n => ({ ...n, t: n.t + verse }))];
}

function mountainKing() {
  const a = 'A4:1 B4:1 C5:1 D5:1 E5:1 C5:1 E5:2 | D#5:1 B4:1 D#5:2 D5:1 Bb4:1 D5:2 | A4:1 B4:1 C5:1 D5:1 E5:1 C5:1 E5:1 A5:1 | G5:1 E5:1 C5:1 E5:1 G5:4 |';
  const b = 'E5:1 F#5:1 G#5:1 A5:1 B5:1 G#5:1 B5:2 | C6:1 G#5:1 C6:2 B5:1 G#5:1 B5:2 | E5:1 F#5:1 G#5:1 A5:1 B5:1 G#5:1 B5:2 | C6:1 G#5:1 C6:2 B5:4 |';
  const la = x('A2:2 E3:2', 6) + ' C3:2 G3:2 C3:2 G3:2 ', lb = x('E2:2 B2:2', 8) + ' ';
  const out = [];
  let t = 0;
  for (const unit of [0.26, 0.2, 0.15]) { // faster every time round
    for (const n of [...line(a + a + b + a, 'R', unit), ...line(la + la + lb + la, 'L', unit)]) out.push({ ...n, t: n.t + t });
    t += 128 * unit;
  }
  for (const n of [...line('A4+C5+E5:1 r:1 A4+C5+E5:1 r:1 A5+C6+E6:4', 'R', 0.2), ...line('A2+E3:1 r:1 A2+E3:1 r:1 A2+A3:4', 'L', 0.2)]) out.push({ ...n, t: n.t + t });
  return out;
}

function moonlight() {
  const T = 1.1 / 3, tri = s => s.split(' ').map(n => n + ':1').join(' ');
  const g = tri('G#3 C#4 E4');
  const right = [x(g, 4), x(g, 4), x(tri('A3 C#4 E4'), 2), x(tri('A3 D4 F#4'), 2),
    tri('G#3 C4 F#4 G#3 C#4 E4 G#3 C#4 D#4 F#3 C4 D#4'), tri('E3 G#3 C#4 G#3 C#4 E4 G#3 C#4 E4 G#3 C#4 E4'),
    x(tri('G#3 D#4 F#4'), 4), x(g, 2), x(tri('A3 C#4 F#4'), 2), x(tri('G#3 B3 E4'), 2), x(tri('A3 B3 D#4'), 2), x('G#3:1 B3:1 r:1', 3) + ' G#3+B3:3'].join(' ');
  return [
    ...line(right, 'R', T),
    ...line('r:57 G#4:2.25 G#4:0.75 G#4:9 G#4:2.25 G#4:0.75 G#4:6 A4:6 G#4:6 F#4:3 B4:3 E4:12', 'R', T),
    ...line('C#2+C#3:12 B1+B2:12 A1+A2:6 F#2:6 G#1+G#2:12 C#2+G#2:12 C2+G#2:12 C#2+C#3:6 F#2:6 B1+B2:12 E2+B2:12', 'L', T),
  ];
}

const SONGS = {
  'Ode to Joy (Beethoven)': () => [
    ...line('E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | E4:1.5 D4:0.5 D4:2 |' +
            'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | D4:1.5 C4:0.5 C4:2', 'R', 0.6),
    ...line('C3+G3:4 G2+D3:4 C3+G3:4 G2+D3:4 C3+G3:4 G2+D3:4 C3+G3:4 G2+D3:2 C3+G3:2', 'L', 0.6),
  ],
  'C major scale (warm-up)': () => [
    ...line('C4:1 D4:1 E4:1 F4:1 G4:1 A4:1 B4:1 C5:1 B4:1 A4:1 G4:1 F4:1 E4:1 D4:1 C4:2', 'R', 0.5),
    ...line('C3:1 D3:1 E3:1 F3:1 G3:1 A3:1 B3:1 C4:1 B3:1 A3:1 G3:1 F3:1 E3:1 D3:1 C3:2', 'L', 0.5),
  ],
  // ----- easy -----
  'Twinkle, Twinkle, Little Star': () => {
    const a = 'C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2 |', b = 'G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 |';
    return [...line(a + b + b + a, 'R', 0.55), ...chords('C F,C F,C G,C C,F C,G C,F C,G C F,C F,C G,C', 'block', 4, 0, 0.55)];
  },
  'Happy Birthday': () => [
    ...line('G4:0.75 G4:0.25 | A4:1 G4:1 C5:1 | B4:2 G4:0.75 G4:0.25 | A4:1 G4:1 D5:1 | C5:2 G4:0.75 G4:0.25 |' +
            'G5:1 E5:1 C5:1 | B4:1 A4:1 F5:0.75 F5:0.25 | E5:1 C5:1 D5:1 | C5:3', 'R', 0.55),
    ...chords('C G G C C F C,C,G C', 'waltz', 3, 1, 0.55),
  ],
  'When the Saints Go Marching In': () => [
    ...line('C4:1 E4:1 F4:1 | G4:4 | r:1 C4:1 E4:1 F4:1 | G4:4 | r:1 C4:1 E4:1 F4:1 | G4:2 E4:2 | C4:2 E4:2 | D4:4 | r:1 E4:1 E4:1 D4:1 |' +
            'C4:3 C4:1 | E4:2 G4:2 | G4:1 F4:3 | r:2 E4:1 F4:1 | G4:2 E4:2 | C4:2 D4:2 | C4:4', 'R', 0.36),
    ...chords('C C C C C C G G C C7 F F C C,G C', 'oompah', 4, 3, 0.36),
  ],
  'Amazing Grace': () => [
    ...line('D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | G4:2 E4:1 | D4:2 D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | D5:5 B4:1 |' +
            'D5:2 B4:0.5 G4:0.5 | B4:2 A4:1 | G4:2 E4:1 | D4:2 D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | G4:3', 'R', 0.7),
    ...chords('G G C G G A7 D D G G C G Em D G', 'arp', 3, 1, 0.7, 0.5),
  ],
  // ----- Christmas and New Year -----
  'Jingle Bells': () => {
    const a = 'E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:0.5 | E4:4 | F4:1 F4:1 F4:1.5 F4:0.5 | F4:1 E4:1 E4:1 E4:0.5 E4:0.5 |';
    return [...line(a + 'E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2 |' + a + 'G4:1 G4:1 F4:1 D4:1 | C4:4', 'R', 0.34),
      ...chords('C C C C F C D7 G C C C C F C G C', 'oompah', 4, 0, 0.34)];
  },
  'Silent Night': () => {
    const s = 'G4:1.5 A4:0.5 G4:1 E4:3 |', m = 'A4:2 A4:1 C5:1.5 B4:0.5 A4:1 |';
    return [...line(s + s + 'D5:2 D5:1 B4:3 | C5:2 C5:1 G4:3 |' + m + s + m + s + 'D5:2 D5:1 F5:1.5 D5:0.5 B4:1 | C5:3 E5:3 | C5:1.5 G4:0.5 E4:1 G4:1.5 F4:0.5 D4:1 | C4:6', 'R', 0.42),
      ...chords('C C G C F C F C G C C,G C', 'arp', 6, 0, 0.42)];
  },
  'Carol of the Bells': () => {
    const low = 'Bb4:1 A4:0.5 Bb4:0.5 G4:1 |', high = 'D5:1 C5:0.5 D5:0.5 Bb4:1 |', top = 'Bb5:1 A5:0.5 Bb5:0.5 G5:1 |';
    return [...line(x(low, 8) + x(high, 4) + x('Bb4+D5:1 A4+C5:0.5 Bb4+D5:0.5 G4+Bb4:1 |', 4) + x(top, 8) + x(low, 3) + 'G4:3', 'R', 0.36),
      ...line('r:12 ' + x('G3:3 F3:3 Eb3:3 D3:3', 2) + x(' G2+G3:3 F2+F3:3 Eb2+Eb3:3 D2+D3:3', 3) + ' G2+D3:9 G2+G3:3', 'L', 0.36)];
  },
  'Auld Lang Syne': () => [
    ...line('C4:1 | F4:1.5 F4:0.5 F4:1 A4:1 | G4:1.5 F4:0.5 G4:1 A4:1 | F4:1.5 F4:0.5 A4:1 C5:1 | D5:3 D5:1 |' +
            'C5:1.5 A4:0.5 A4:1 F4:1 | G4:1.5 F4:0.5 G4:1 A4:1 | F4:1.5 D4:0.5 D4:1 C4:1 | F4:3 D5:1 |' +
            'C5:1.5 A4:0.5 A4:1 F4:1 | G4:1.5 F4:0.5 G4:1 D5:1 | C5:1.5 A4:0.5 A4:1 C5:1 | D5:3 D5:1 |' +
            'C5:1.5 A4:0.5 A4:1 F4:1 | G4:1.5 F4:0.5 G4:1 A4:1 | F4:1.5 D4:0.5 D4:1 C4:1 | F4:4', 'R', 0.58),
    ...chords('F C F Bb F C Bb,C F F C F Bb F C Bb,C F', 'arp', 4, 1, 0.58, 1),
  ],
  // ----- folk -----
  'Korobeiniki (the block-game tune)': () => {
    const a = 'E5:1 B4:0.5 C5:0.5 D5:1 C5:0.5 B4:0.5 | A4:1 A4:0.5 C5:0.5 E5:1 D5:0.5 C5:0.5 | B4:1.5 C5:0.5 D5:1 E5:1 | C5:1 A4:1 A4:2 |' +
              'r:0.5 D5:1 F5:0.5 A5:1 G5:0.5 F5:0.5 | E5:1.5 C5:0.5 E5:1 D5:0.5 C5:0.5 | B4:1 B4:0.5 C5:0.5 D5:1 E5:1 | C5:1 A4:1 A4:2 |';
    const b = 'E5:2 C5:2 | D5:2 B4:2 | C5:2 A4:2 | G#4:2 B4:2 | E5:2 C5:2 | D5:2 B4:2 | C5:1 E5:1 A5:2 | G#5:4 |';
    const ca = 'E Am E Am Dm C E Am ', cb = 'Am E Am E Am E Am E ';
    return [...line(a + b + a, 'R', 0.42), ...chords(ca + cb + ca, 'octaves', 4, 0, 0.42, 0.5)];
  },
  'Greensleeves': () => {
    const r = 'C5:2 D5:1 E5:1.5 F5:0.5 E5:1 | D5:2 B4:1 G4:1.5 A4:0.5 B4:1 |', m = 'C5:2 A4:1 A4:1.5 G#4:0.5 A4:1 |', e = 'C5:1.5 B4:0.5 A4:1 G#4:1.5 F#4:0.5 G#4:1 |';
    const c = 'G5:3 G5:1.5 F#5:0.5 E5:1 | D5:2 B4:1 G4:1.5 A4:0.5 B4:1 |';
    return [...line('A4:1 |' + r + m + 'B4:2 G#4:1 E4:2 A4:1 |' + r + e + 'A4:6 |' + c + m + 'B4:2 G#4:1 E4:3 |' + c + e + 'A4:6', 'R', 0.27),
      ...chords('Am G Am E Am G Am,E Am C G Am E C G Am,E Am', 'arp', 6, 1, 0.27)];
  },
  // ----- classical -----
  'Canon in D, short version (Pachelbel)': () => [
    ...line('F#5:2 E5:2 | D5:2 C#5:2 | B4:2 A4:2 | B4:2 C#5:2 | D5:2 C#5:2 | B4:2 A4:2 | G4:2 F#4:2 | G4:2 E4:2 |' +
            'D5:1 F#5:1 A5:1 G5:1 | F#5:1 D5:1 F#5:1 E5:1 | D5:1 B4:1 D5:1 A5:1 | G5:1 B5:1 A5:1 G5:1 |' +
            x('A5:0.5 F#5:0.25 G5:0.25', 2) + ' A5:0.25 A4:0.25 B4:0.25 C#5:0.25 D5:0.25 E5:0.25 F#5:0.25 G5:0.25 |' +
            'F#5:0.5 D5:0.25 E5:0.25 F#5:0.5 F#4:0.25 G4:0.25 A4:0.25 B4:0.25 A4:0.25 G4:0.25 A4:0.25 F#4:0.25 G4:0.25 A4:0.25 |' +
            'G4:0.5 B4:0.25 A4:0.25 G4:0.5 F#4:0.25 E4:0.25 F#4:0.25 E4:0.25 D4:0.25 E4:0.25 F#4:0.25 G4:0.25 A4:0.25 B4:0.25 |' +
            'G4:0.5 B4:0.25 A4:0.25 B4:0.5 C#5:0.25 D5:0.25 A4:0.25 B4:0.25 C#5:0.25 D5:0.25 E5:0.25 F#5:0.25 G5:0.25 A5:0.25 | F#5+D5:4', 'R', 0.95),
    ...chords(x('D,A Bm,F#m G,D G,A', 4) + ' D', 'arp', 4, 0, 0.95, 0.5),
  ],
  'Mountain King, easy and ever faster (Grieg)': mountainKing,
  'Moonlight Sonata, opening (Beethoven)': moonlight,
  'Can-Can (Offenbach)': () => {
    const a = 'C5:4 | D5:1 F5:1 E5:1 D5:1 | G5:2 G5:2 | G5:1 A5:1 E5:1 F5:1 | D5:2 D5:2 | D5:1 F5:1 E5:1 D5:1 |';
    const s = a + 'C5:1 C6:1 B5:1 A5:1 | G5:1 F5:1 E5:1 D5:1 |' + a + 'C5:1 G5:1 D5:1 E5:1 | C5:2 r:2 |', c = 'C G C C G G C G C G C C G G C,G C ';
    return [...line(s + s, 'R', 0.18), ...chords(c + c, 'oompah', 4, 0, 0.18, 1)];
  },

  // ----- complete traditional songs, two verses each -----
  'Frère Jacques': () => verses({ meter: 4, unit: 0.5, style: 'block', then: 'arp', left: 'F F F F F F F F', right:
    x('F4:1 G4:1 A4:1 F4:1 |', 2) + x('A4:1 Bb4:1 C5:2 |', 2) + x('C5:0.5 D5:0.5 C5:0.5 Bb4:0.5 A4:1 F4:1 |', 2) + x('F4:1 C4:1 F4:2 |', 2) }),
  'Mary Had a Little Lamb': () => verses({ meter: 4, unit: 0.45, style: 'block', then: 'oompah', left: 'C C G C C C G C', right:
    'E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:2 | D4:1 D4:1 D4:2 | E4:1 G4:1 G4:2 | E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:1 E4:1 | D4:1 D4:1 E4:1 D4:1 | C4:4' }),
  'Alle meine Entchen': () => verses({ meter: 4, unit: 0.45, style: 'block', then: 'arp', left: 'C C F C F C F C G C', right:
    'C4:1 D4:1 E4:1 F4:1 | G4:2 G4:2 | A4:1 A4:1 A4:1 A4:1 | G4:4 | A4:1 A4:1 A4:1 A4:1 | G4:4 | F4:1 F4:1 F4:1 F4:1 | E4:2 E4:2 | D4:1 D4:1 D4:1 D4:1 | C4:4' }),
  'Hänschen klein': () => verses({ meter: 4, unit: 0.42, style: 'block', then: 'oompah', left: 'C G C C C G C,G C G G C C C G C,G C', right:
    'G4:1 E4:1 E4:2 | F4:1 D4:1 D4:2 | C4:1 D4:1 E4:1 F4:1 | G4:1 G4:1 G4:2 | G4:1 E4:1 E4:2 | F4:1 D4:1 D4:2 | C4:1 E4:1 G4:1 G4:1 | C4:4 |' +
    'D4:1 D4:1 D4:1 D4:1 | D4:1 E4:1 F4:2 | E4:1 E4:1 E4:1 E4:1 | E4:1 F4:1 G4:2 | G4:1 E4:1 E4:2 | F4:1 D4:1 D4:2 | C4:1 E4:1 G4:1 G4:1 | C4:4' }),
  'London Bridge': () => verses({ meter: 4, unit: 0.42, style: 'block', then: 'oompah', left: 'C C G C C C G C', right:
    'G4:1.5 A4:0.5 G4:1 F4:1 | E4:1 F4:1 G4:2 | D4:1 E4:1 F4:2 | E4:1 F4:1 G4:2 | G4:1.5 A4:0.5 G4:1 F4:1 | E4:1 F4:1 G4:2 | D4:2 G4:2 | E4:1 C4:3' }),
  'Row, Row, Row Your Boat': () => verses({ meter: 6, unit: 0.27, style: 'block', then: 'arp', left: 'C C C C C C G C', right:
    'C4:3 C4:3 | C4:2 D4:1 E4:3 | E4:2 D4:1 E4:2 F4:1 | G4:6 | C5:1 C5:1 C5:1 G4:1 G4:1 G4:1 | E4:1 E4:1 E4:1 C4:1 C4:1 C4:1 | G4:2 F4:1 E4:2 D4:1 | C4:6' }),
  'Old MacDonald': () => verses({ meter: 4, unit: 0.4, style: 'block', then: 'oompah', left: 'G C,G G,D G G C,G G,D G G G G G G C,G G,D G', right:
    'G4:1 G4:1 G4:1 D4:1 | E4:1 E4:1 D4:2 | B4:1 B4:1 A4:1 A4:1 | G4:3 D4:1 | G4:1 G4:1 G4:1 D4:1 | E4:1 E4:1 D4:2 | B4:1 B4:1 A4:1 A4:1 | G4:3 D4:0.5 D4:0.5 |' +
    'G4:1 G4:1 G4:1 D4:0.5 D4:0.5 | G4:1 G4:1 G4:2 | G4:0.5 G4:0.5 G4:1 G4:0.5 G4:0.5 G4:1 | G4:0.5 G4:0.5 G4:0.5 G4:0.5 G4:1 G4:1 |' +
    'G4:1 G4:1 G4:1 D4:1 | E4:1 E4:1 D4:2 | B4:1 B4:1 A4:1 A4:1 | G4:4' }),
  'This Old Man': () => verses({ meter: 4, unit: 0.4, style: 'block', then: 'oompah', left: 'C C F G C C G C', right:
    'G4:1 E4:1 G4:2 | G4:1 E4:1 G4:2 | A4:1 G4:1 F4:1 E4:1 | D4:1 E4:1 F4:2 | E4:0.5 F4:0.5 G4:1 C4:0.5 C4:0.5 C4:1 | C4:0.5 D4:0.5 E4:0.5 F4:0.5 G4:2 | G4:1 D4:1 D4:1 F4:1 | E4:1 D4:1 C4:2' }),
  'Pop Goes the Weasel': () => verses({ meter: 6, unit: 0.2, style: 'block', then: 'arp', left: 'C,G C C,G C C,G C F,G C', right:
    'C4:2 C4:1 D4:2 D4:1 | E4:1 G4:1 E4:1 C4:3 | C4:2 C4:1 D4:2 D4:1 | E4:3 C4:3 | C4:2 C4:1 D4:2 D4:1 | E4:1 G4:1 E4:1 C4:3 | A4:3 D4:2 F4:1 | E4:3 C4:3' }),
  'Skip to My Lou': () => verses({ meter: 4, unit: 0.36, style: 'oompah', then: 'octaves', left: 'F F C C F F C F', right:
    'A4:1 A4:1 F4:1 F4:1 | A4:0.5 A4:0.5 A4:1 C5:2 | G4:1 G4:1 E4:1 E4:1 | G4:0.5 G4:0.5 G4:1 Bb4:2 | A4:1 A4:1 F4:1 F4:1 | A4:0.5 A4:0.5 A4:1 C5:2 | G4:0.5 A4:0.5 Bb4:0.5 A4:0.5 G4:1 E4:1 | F4:2 F4:2' }),
  'Go Tell Aunt Rhody': () => verses({ meter: 4, unit: 0.45, style: 'block', then: 'arp', left: 'C C G G,C C C G C', right:
    'E4:2 E4:1 D4:1 | C4:2 C4:2 | D4:2 D4:2 | F4:1 E4:1 D4:1 C4:1 | G4:2 G4:1 F4:1 | E4:2 E4:2 | D4:1 C4:1 D4:1 E4:1 | C4:4' }),
  'Yankee Doodle': () => verses({ meter: 4, unit: 0.34, style: 'oompah', then: 'octaves', left: 'C C,G C C,G C F G C F F C C F F C,G C', right:
    'C5:1 C5:1 D5:1 E5:1 | C5:1 E5:1 D5:1 G4:1 | C5:1 C5:1 D5:1 E5:1 | C5:2 B4:2 | C5:1 C5:1 D5:1 E5:1 | F5:1 E5:1 D5:1 C5:1 | B4:1 G4:1 A4:1 B4:1 | C5:2 C5:2 |' +
    'A4:1.5 B4:0.5 A4:1 G4:1 | A4:1 B4:1 C5:2 | G4:1.5 A4:0.5 G4:1 F4:1 | E4:2 G4:2 | A4:1.5 B4:0.5 A4:1 G4:1 | A4:1 B4:1 C5:1 A4:1 | G4:1 C5:1 B4:1 D5:1 | C5:2 C5:2' }),
  'Oh! Susanna': () => {
    const a = 'E4:1 G4:1 G4:1.5 A4:0.5 | G4:1 E4:1 C4:1.5 D4:0.5 |', b = a + 'E4:1 E4:1 D4:1 C4:1 | D4:3 C4:0.5 D4:0.5 |', c = a + 'E4:1 E4:1 D4:1 D4:1 | C4:3 ';
    return verses({ meter: 4, pickup: 1, unit: 0.36, style: 'oompah', then: 'octaves', left: 'C C C G C C C,G C C C C G C C C,G C F F C G C C C,G C',
      right: 'C4:0.5 D4:0.5 |' + b + c + 'C4:0.5 D4:0.5 |' + b + c + 'r:1 | F4:2 F4:2 | A4:1 A4:2 A4:1 | G4:1 G4:1 E4:1 C4:1 | D4:3 C4:0.5 D4:0.5 |' + c });
  },
  'Lullaby (Brahms)': () => verses({ meter: 3, pickup: 1, unit: 0.68, style: 'waltz', then: 'arp', thenStep: 0.5, left: 'C C C G G G G C F C F C F C G C', right:
    'E4:0.5 E4:0.5 | G4:2 E4:0.5 E4:0.5 | G4:2 E4:0.5 G4:0.5 | C5:1 B4:1 A4:1 | A4:1 G4:1 D4:0.5 E4:0.5 | F4:1 D4:1 D4:0.5 E4:0.5 | F4:2 D4:0.5 F4:0.5 | B4:0.5 A4:0.5 G4:1 B4:1 |' +
    'C5:2 C4:0.5 C4:0.5 | C5:2 A4:0.5 F4:0.5 | G4:2 E4:0.5 C4:0.5 | F4:1 G4:1 A4:1 | G4:2 C4:0.5 C4:0.5 | C5:2 A4:0.5 F4:0.5 | G4:2 E4:0.5 C4:0.5 | F4:1 E4:1 D4:1 | C4:2' }),
  'Deck the Halls': () => {
    const a = 'C5:1.5 Bb4:0.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 |', b = a + 'G4:0.5 A4:0.5 Bb4:0.5 G4:0.5 A4:1.5 G4:0.5 | F4:1 E4:1 F4:2 |';
    return verses({ meter: 4, unit: 0.36, style: 'oompah', then: 'octaves', left: 'F F C,F C,F F F C,F C,F C F F,G C F F Bb,F C,F',
      right: b + b + 'G4:1.5 A4:0.5 Bb4:1 G4:1 | A4:1.5 Bb4:0.5 C5:1 G4:1 | A4:0.5 B4:0.5 C5:1 D5:0.5 E5:0.5 F5:1 | E5:1 D5:1 C5:2 |' + a +
        'D5:0.5 D5:0.5 D5:0.5 D5:0.5 C5:1.5 Bb4:0.5 | A4:1 G4:1 F4:2' });
  },
  'Joy to the World': () => verses({ meter: 4, unit: 0.36, style: 'block', then: 'octaves', left: 'C C C,G C F G C C C C C C C G G C,F C C,G C', right:
    'C5:2 B4:1.5 A4:0.5 | G4:3 F4:1 | E4:2 D4:2 | C4:3 G4:1 | A4:3 A4:1 | B4:3 B4:1 | C5:3 C5:1 | C5:1 B4:1 A4:1 G4:1 | G4:1.5 F4:0.5 E4:1 C5:1 | C5:1 B4:1 A4:1 G4:1 |' +
    'G4:1.5 F4:0.5 E4:1 E4:1 | E4:1 E4:1 E4:1 E4:0.5 F4:0.5 | G4:3 F4:0.5 E4:0.5 | D4:1 D4:1 D4:1 D4:0.5 E4:0.5 | F4:3 E4:0.5 D4:0.5 | C4:1 C5:2 A4:1 | G4:1.5 F4:0.5 E4:1 F4:1 | E4:2 D4:2 | C4:4' }),
  'We Wish You a Merry Christmas': () => verses({ meter: 3, pickup: 1, unit: 0.36, style: 'waltz', then: 'arp', left: 'G C A7 D B7 Em D G G D A7 D G G D G', right:
    'D4:1 | G4:1 G4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4:1 E4:1 E4:1 | A4:1 A4:0.5 B4:0.5 A4:0.5 G4:0.5 | F#4:1 D4:1 D4:1 | B4:1 B4:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:1 E4:1 D4:0.5 D4:0.5 | E4:1 A4:1 F#4:1 | G4:2 D4:1 |' +
    'G4:1 G4:1 G4:1 | F#4:2 F#4:1 | G4:1 F#4:1 E4:1 | D4:2 A4:1 | B4:1 A4:0.5 A4:0.5 G4:0.5 G4:0.5 | D5:1 D4:1 D4:0.5 D4:0.5 | E4:1 A4:1 F#4:1 | G4:2' }),
  'O Tannenbaum': () => {
    const a = 'F4:0.75 F4:0.25 F4:1 G4:1 | A4:0.75 A4:0.25 A4:1.5 A4:0.5 | G4:0.5 A4:0.5 Bb4:1 E4:1 |';
    return verses({ meter: 3, pickup: 1, unit: 0.62, style: 'waltz', then: 'arp', left: 'F F C7 F F Gm C7 F F F C7 F', right:
      'C4:1 |' + a + 'G4:1 F4:1.5 C5:0.5 | C5:0.5 A4:0.5 D5:1.5 C5:0.5 | C5:0.5 Bb4:0.5 Bb4:1.5 Bb4:0.5 | Bb4:0.5 G4:0.5 C5:1.5 Bb4:0.5 | Bb4:0.5 A4:0.5 A4:1 C4:1 |' + a + 'G4:1 F4:1' });
  },
  'Good King Wenceslas': () => {
    const a = 'G4:1 G4:1 G4:1 A4:1 | G4:1 G4:1 D4:2 | E4:1 D4:1 E4:1 F#4:1 | G4:2 G4:2 |';
    return verses({ meter: 4, unit: 0.36, style: 'block', then: 'oompah', left: 'G G C,D G G G C,D G G G C,D G D G,D G G,C G', right: a + a +
      'D5:1 C5:1 B4:1 A4:1 | B4:1 A4:1 G4:2 | E4:1 D4:1 E4:1 F#4:1 | G4:2 G4:2 | D4:1 D4:1 E4:1 F#4:1 | G4:1 G4:1 A4:2 | D5:1 C5:1 B4:1 A4:1 | G4:2 C5:2 | G4:4' });
  },
  'O Come, All Ye Faithful': () => verses({ meter: 4, pickup: 1, unit: 0.5, style: 'block', then: 'arp', left: 'G D G G Em D D,A D G C,G D D G G G G,D C D G,D G', right:
    'G4:1 | G4:2 D4:1 G4:1 | A4:2 D4:2 | B4:1 A4:1 B4:1 C5:1 | B4:2 A4:1 G4:1 | G4:2 F#4:1 E4:1 | F#4:1 G4:1 A4:1 B4:1 | F#4:2 E4:1.5 D4:0.5 | D4:4 |' +
    'D5:2 C5:1 B4:1 | C5:2 B4:2 | A4:1 B4:1 G4:1 A4:1 | F#4:1.5 E4:0.5 D4:1 G4:1 | G4:1 F#4:1 G4:1 A4:1 | G4:2 D4:1 B4:1 | B4:1 A4:1 B4:1 C5:1 | B4:2 A4:1 B4:1 |' +
    'C5:1 B4:1 A4:1 G4:1 | F#4:2 G4:1 C5:1 | B4:2 A4:1.5 G4:0.5 | G4:3' }),
  'Away in a Manger': () => {
    const a = 'C5:1 Bb4:1 A4:1 | A4:1 G4:1 F4:1 | F4:1 E4:1 D4:1 | C4:2 C4:1 |';
    return verses({ meter: 3, pickup: 1, unit: 0.55, style: 'waltz', then: 'arp', left: 'F F Bb F C C F F F F Bb F C F C F', right:
      'C5:1 |' + a + 'C4:1 D4:1 C4:1 | C4:1 G4:1 E4:1 | D4:1 C4:1 F4:1 | A4:2 C5:1 |' + a + 'Bb4:1 A4:1 G4:1 | A4:1 G4:1 F4:1 | G4:1 D4:1 E4:1 | F4:2' });
  },
};

// how the song menu is sorted; anything not listed lands under "More"
const GROUPS = {
  'Easy': ['C major scale (warm-up)', 'Ode to Joy (Beethoven)', 'Twinkle, Twinkle, Little Star', 'Mary Had a Little Lamb', 'Alle meine Entchen', 'Hänschen klein',
    'Frère Jacques', 'London Bridge', 'Row, Row, Row Your Boat', 'Go Tell Aunt Rhody', 'This Old Man', 'Pop Goes the Weasel', 'Happy Birthday'],
  'Christmas and New Year': ['Jingle Bells', 'Silent Night', 'O Tannenbaum', 'Joy to the World', 'O Come, All Ye Faithful', 'Deck the Halls',
    'We Wish You a Merry Christmas', 'Away in a Manger', 'Good King Wenceslas', 'Carol of the Bells', 'Auld Lang Syne'],
  'Folk and traditional': ['Korobeiniki (the block-game tune)', 'Greensleeves', 'Amazing Grace', 'When the Saints Go Marching In', 'Oh! Susanna', 'Yankee Doodle', 'Old MacDonald', 'Skip to My Lou'],
  'Classical, gentler': ['Prelude in C (Bach)', 'Moonlight Sonata, opening (Beethoven)', 'Lullaby (Brahms)', 'Arabesque (Burgmüller)', 'Ballade (Burgmüller)',
    'Innocence (Burgmüller)', 'Prelude in A major (Chopin)', 'Prelude in B minor (Chopin)', 'Prelude in C minor (Chopin)', 'Prelude in E minor (Chopin)',
    'Sonatina in C, 1st movement (Kuhlau)', 'Theme from the Sonata in A (Mozart)', 'Canon in D, short version (Pachelbel)', 'Minuet in G (Petzold)',
    'Gymnopédie No. 1 (Satie)', 'Gymnopédie No. 2 (Satie)', 'Gymnopédie No. 3 (Satie)', 'Melody (Schumann)', 'Of Foreign Lands and Peoples (Schumann)',
    "Soldiers' March (Schumann)", 'The Happy Farmer (Schumann)', 'The Wild Rider (Schumann)', 'March of the Wooden Soldiers (Tchaikovsky)',
    'Old French Song (Tchaikovsky)'],
  'Classical, medium': ['Fugue in C (Bach)', 'Invention No. 1 (Bach)', 'Invention No. 4 (Bach)', 'Invention No. 8 (Bach)', 'Invention No. 13 (Bach)',
    'Invention No. 14 (Bach)', 'Prelude in C minor (Bach)', 'Für Elise (Beethoven)', 'Minuet in E-flat (Beethoven)',
    'Pathétique Sonata, 2nd movement (Beethoven)', 'Sonata in G, Op. 49 No. 2, 1st movement (Beethoven)',
    'Sonata in G, Op. 49 No. 2, 2nd movement (Beethoven)', 'Waltz in A-flat (Brahms)', 'Nocturne in E minor (Chopin)', 'Nocturne Op. 9 No. 1 (Chopin)',
    'Nocturne Op. 9 No. 2 (Chopin)', 'Raindrop Prelude (Chopin)', 'Waltz in B minor (Chopin)', 'Arabesque No. 1 (Debussy)', 'Arabesque No. 2 (Debussy)',
    'Clair de Lune (Debussy)', 'In the Hall of the Mountain King (Grieg)', 'Mountain King, easy and ever faster (Grieg)', 'Sonata in G, finale (Haydn)',
    'Consolation No. 3 (Liszt)', 'Fantasy in D minor (Mozart)', 'Sonata facile, 1st movement (Mozart)', 'Sonata facile, 2nd movement (Mozart)',
    'Sonata facile, 3rd movement (Mozart)', 'Turkish March (Mozart)', 'Can-Can (Offenbach)', 'Gnossienne No. 1 (Satie)', 'Gnossienne No. 2 (Satie)',
    'Gnossienne No. 3 (Satie)', 'Moment Musical No. 3 (Schubert)', 'Romance in F-sharp (Schumann)', 'Träumerei (Schumann)',
    'Étude in C-sharp minor (Scriabin)', 'January, from The Seasons (Tchaikovsky)'],
  'Classical, virtuoso': ['Appassionata Sonata, 3rd movement (Beethoven)', 'Pathétique Sonata, 1st movement (Beethoven)', 'Pathétique Sonata, 3rd movement (Beethoven)',
    'Rage Over a Lost Penny (Beethoven)', 'Tempest Sonata, 1st movement (Beethoven)', 'Intermezzo Op. 118 No. 2 (Brahms)', 'Aeolian Harp Étude (Chopin)',
    'Ballade No. 1 (Chopin)', 'Black Key Étude (Chopin)', 'Étude Op. 10 No. 1 (Chopin)', 'Fantaisie-Impromptu (Chopin)', 'Minute Waltz (Chopin)',
    'Nocturne in D-flat (Chopin)', 'Prelude in B-flat minor (Chopin)', 'Revolutionary Étude (Chopin)', 'March of the Trolls (Grieg)',
    'Wedding Day at Troldhaugen (Grieg)', 'Prelude in C-sharp minor (Rachmaninoff)', 'Prelude in G minor (Rachmaninoff)',
    'Impromptu in A-flat (Schubert)', 'Impromptu in E-flat (Schubert)', 'Impromptu in G-flat (Schubert)'],
  'Ragtime': ['Bethena (Joplin)', 'Elite Syncopations (Joplin)', 'Maple Leaf Rag (Joplin)', 'Peacherine Rag (Joplin)', 'Pineapple Rag (Joplin)', 'Solace (Joplin)',
    'The Entertainer (Joplin)'],
};

function parseMidi(buffer) {
  const b = new Uint8Array(buffer);
  let p = 0;
  const u32 = () => ((b[p++] << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++]) >>> 0;
  const u16 = () => (b[p++] << 8) | b[p++];
  const tag = () => String.fromCharCode(b[p++], b[p++], b[p++], b[p++]);
  const vlq = () => { let v = 0, c; do { c = b[p++]; v = (v << 7) | (c & 127); } while (c & 128); return v; };

  if (tag() !== 'MThd') throw new Error('This is not a MIDI file.');
  const headerLen = u32();
  u16(); // format
  const nTracks = u16(), division = u16();
  if (division & 0x8000) throw new Error('SMPTE-timed MIDI files are not supported.');
  p = 8 + headerLen;

  const raw = [], tempos = [{ tick: 0, us: 500000 }], meters = [];
  for (let tr = 0; tr < nTracks && p + 8 <= b.length; tr++) {
    const id = tag(), len = u32(), end = p + len;
    if (id !== 'MTrk') { p = end; tr--; continue; }
    let tick = 0, status = 0;
    const open = new Map();
    while (p < end) {
      tick += vlq();
      if (b[p] & 128) status = b[p++];
      if (status === 0xff) {
        const type = b[p++], l = vlq();
        if (type === 0x51) tempos.push({ tick, us: (b[p] << 16) | (b[p + 1] << 8) | b[p + 2] });
        if (type === 0x58) meters.push({ tick, n: b[p], of: 1 << b[p + 1] });
        p += l;
      } else if (status === 0xf0 || status === 0xf7) {
        const l = vlq();
        p += l;
      } else {
        const kind = status & 0xf0, ch = status & 15;
        const d1 = b[p++], d2 = kind === 0xc0 || kind === 0xd0 ? 0 : b[p++];
        const key = ch * 128 + d1;
        if (ch === 9) continue; // drums
        if (kind === 0x90 && d2 > 0) {
          if (!open.has(key)) open.set(key, []);
          open.get(key).push(tick);
        } else if (kind === 0x80 || kind === 0x90) {
          const start = open.get(key)?.shift();
          if (start !== undefined && d1 >= 21 && d1 <= 108) raw.push({ n: d1, a: start, z: tick, tr });
        }
      }
    }
    p = end;
  }
  if (!raw.length) throw new Error('No piano notes found in this file.');

  tempos.sort((x, y) => x.tick - y.tick);
  const seconds = tick => {
    let s = 0;
    for (let i = 0; i < tempos.length; i++) {
      const next = tempos[i + 1]?.tick ?? Infinity;
      s += (Math.min(tick, next) - tempos[i].tick) * tempos[i].us / 1e6 / division;
      if (tick <= next) break;
    }
    return s;
  };

  // Hands: with several tracks the higher one is the right hand, otherwise split at middle C.
  const tracks = [...new Set(raw.map(x => x.tr))];
  const mean = tr => { const l = raw.filter(x => x.tr === tr); return l.reduce((s, x) => s + x.n, 0) / l.length; };
  let handOf = x => (x.n >= 60 ? 'R' : 'L');
  if (tracks.length >= 2) {
    const means = new Map(tracks.map(tr => [tr, mean(tr)]));
    const mid = (Math.max(...means.values()) + Math.min(...means.values())) / 2;
    handOf = x => (means.get(x.tr) >= mid ? 'R' : 'L');
  }
  const first = Math.min(...raw.map(x => seconds(x.a)));
  const notes = raw.map(x => ({ n: x.n, t: seconds(x.a) - first, d: seconds(x.z) - seconds(x.a), h: handOf(x) }));

  // Beats, for the metronome: quarters, or groups of three eighths in 6/8 and the like.
  const end = Math.max(...raw.map(x => x.z)), begin = Math.min(...raw.map(x => x.a));
  meters.sort((x, y) => x.tick - y.tick);
  if (!meters.length || meters[0].tick > 0) meters.unshift({ tick: 0, n: 4, of: 4 });
  notes.beats = [];
  meters.forEach((m, k) => {
    const unit = division * 4 / m.of * (m.of >= 8 && m.n % 3 === 0 && m.n > 3 ? 3 : 1), of = Math.max(1, Math.round(m.n * division * 4 / m.of / unit)), to = Math.min(end, meters[k + 1]?.tick ?? end);
    for (let i = 0, tick = m.tick; tick < to - 1; tick += unit, i++) if (tick > begin - unit * of) notes.beats.push({ t: seconds(tick) - first, i: i % of, of });
  });
  return notes;
}
