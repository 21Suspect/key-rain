'use strict';
// Key Rain on the phone: remote control for the computer. The camera part is in camera.js.
const $ = id => document.getElementById(id);
const LINK = new URL('link.php', location.href);
const room = typeof LINK_KEY === 'string' ? LINK_KEY : new URLSearchParams(location.search).get('r') ?? '';
const link = (who, body) => fetch(`${LINK}?room=${room}&who=${who}`, body ? { method: 'POST', body: JSON.stringify(body) } : { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('link ' + r.status); return r.json(); });

const me = Math.random().toString(36).slice(2, 10);
let far = {}, got = 0, heard = 0, lastAt = 0, todo = [], count = 0, list = null, posting = false, again = false, hold = new Map(), helloAt = 0;

// ---------- talking to the computer ----------
async function post() { // everything asked for lately goes out again each time, so nothing gets lost on the way
  if (posting) { again = true; return; }
  posting = true; helloAt = Date.now();
  try { do { again = false; await link('remote', { id: me, at: Date.now(), todo }); } while (again); } catch { setTimeout(post, 600); }
  posting = false;
}
function ask(what, value = null) { todo.push([++count, what, value]); todo = todo.slice(-12); post(); setTimeout(poll, 260); }
// show at once what was tapped; the computer's answer takes over a moment later
function change(key, value, what = key, sent = value) { far[key] = value; hold.set(key, Date.now() + 1500); draw(); ask(what, sent); }

let polling = false;
async function poll() {
  if (polling || document.hidden) return; polling = true;
  try {
    const s = await link('screen'); got = Date.now();
    if (s && !s.gone) {
      if (s.at !== lastAt) { lastAt = s.at; heard = got; for (const [k, until] of hold) if (until > got && k in far && s[k] !== far[k]) s[k] = far[k]; else hold.delete(k); far = s; }
      if (list?.v !== s.list) { const l = await link('list'); if (l?.v === s.list) { list = l; drawList(); } else if (got - (poll.asked ?? 0) > 2500) { poll.asked = got; ask('list'); } }
    } else if (s?.gone) far = {};
  } catch { /* shown as not connected */ }
  polling = false; draw();
}
setInterval(poll, 450);
setInterval(() => { if (!document.hidden && Date.now() - helloAt > 8000) post(); }, 1000); // tells the computer that the phone is here
document.addEventListener('visibilitychange', () => { if (!document.hidden) { post(); poll(); } });

// ---------- the remote ----------
const clock = x => `${Math.floor(Math.max(0, x) / 60)}:${String(Math.floor(Math.max(0, x) % 60)).padStart(2, '0')}`;
const touching = new Set();
let first = true;
function draw() {
  const online = Date.now() - got < 5000, on = online && !!far.id && Date.now() - heard < 30000;
  document.body.classList.toggle('away', !on); document.body.classList.toggle('isfree', on && far.free);
  $('link').textContent = on ? (far.beamer ? 'Connected' : 'Beamer is closed') : online ? 'Computer not found' : 'No connection'; $('link').classList.toggle('off', !on || !far.beamer);
  const notice = !on ? (online ? 'Open Key Rain on the computer, then this turns into its remote control.' : 'Check the internet connection of this phone.') : far.note || (far.beamer ? '' : 'Click “Open on beamer” on the computer to see the picture on the keys.');
  $('notice').textContent = notice; $('notice').hidden = !notice;
  if (!on) return;
  if (first && far.step === 'look') { first = false; lineUp(); } first = false;
  $('song').textContent = far.song; $('status').textContent = far.learn || '';
  $('play').classList.toggle('playing', far.playing); $('play').setAttribute('aria-label', far.playing ? 'Pause' : 'Play');
  $('speed').textContent = far.speed + ' %'; $('end').textContent = clock(far.end);
  for (const b of $('hands').children) { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', b.dataset.v === far.hands); }
  $('drill').hidden = !far.drill && !far.hard; $('drill').textContent = far.drill ? 'Stop the drill' : 'Practise the hard parts';
  const [a, b] = far.loop ?? []; $('loop').textContent = a === null ? 'Repeat a part' : b === null ? 'Set the end here' : 'Stop repeating'; $('loop').classList.toggle('on', a !== null);
  $('free').textContent = far.free ? 'Back to the song' : 'Free play'; $('free').classList.toggle('on', far.free);
  $('record').textContent = far.rec ? 'Stop recording' : 'Record'; $('record').classList.toggle('rec', far.rec); $('replay').hidden = !far.take || far.rec;
  $('volumeRow').hidden = !far.out;
  for (const id of ['power', 'volume']) if (!touching.has(id)) $(id).value = far[id];
  for (const b of $('looks').querySelectorAll('button')) b.classList.toggle('on', b.dataset.id === far.look);
}
function tickTime() { // runs on between two answers
  if (far.id && !touching.has('seek')) { const t = Math.min(far.end, far.t + (far.playing && !far.waiting ? (Date.now() - heard) / 1000 * far.speed / 100 : 0)); $('time').textContent = clock(t); $('seek').value = Math.max(0, t) / (far.end || 1) * 1000; }
}
setInterval(tickTime, 200);
function drawList() {
  let level = 0; $('looks').replaceChildren();
  for (const [id, name, wild] of list.looks) {
    if (Math.floor(wild) !== level) { level = Math.floor(wild); $('looks').append(Object.assign(document.createElement('h3'), { textContent: ['', 'Calm', 'Lively', 'Flashy', 'Extreme'][level] })); }
    const b = document.createElement('button'); b.dataset.id = id; b.style.backgroundImage = `url("looks/${encodeURIComponent(id)}.webp?v=17")`; b.append(Object.assign(document.createElement('span'), { textContent: name })); b.onclick = () => change('look', id); $('looks').append(b);
  }
  songs(); draw(); $('looks').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function songs() {
  const want = $('find').value.trim().toLowerCase(), out = [];
  for (const [label, names] of list?.songs ?? []) {
    const hits = names.filter(n => !want || `${n} ${label}`.toLowerCase().includes(want)); if (!hits.length) continue;
    out.push(Object.assign(document.createElement('h2'), { textContent: label }));
    for (const name of hits) { const b = document.createElement('button'); b.textContent = name; b.classList.toggle('on', name === far.song); b.onclick = () => { $('songs').hidden = true; far.free = false; change('song', name); }; out.push(b); }
  }
  $('songList').replaceChildren(...(out.length ? out : [Object.assign(document.createElement('p'), { textContent: 'No song with that name.' })]));
}
$('songBtn').onclick = () => { $('find').value = ''; songs(); $('songs').hidden = false; $('songs').scrollTop = 0; $('songList').querySelector('.on')?.scrollIntoView({ block: 'center' }); };
$('songsClose').onclick = () => { $('songs').hidden = true; };
$('find').oninput = songs;
$('play').onclick = () => change('playing', !far.playing, 'play');
$('restart').onclick = () => { far.t = 0; ask('restart'); };
$('back').onclick = () => { far.t = Math.max(0, far.t - 10); ask('back'); };
for (const [id, d] of [['slower', -5], ['faster', 5]]) $(id).onclick = () => change('speed', Math.max(25, Math.min(150, far.speed + d)));
for (const b of $('hands').children) b.onclick = () => change('hands', b.dataset.v);
$('free').onclick = () => change('free', !far.free);
$('record').onclick = () => change('rec', !far.rec, 'record');
for (const id of ['drill', 'loop', 'last', 'replay']) $(id).onclick = () => ask(id);
for (const id of ['seek', 'power', 'volume']) {
  const el = $(id); el.onpointerdown = () => touching.add(id); el.oninput = () => { touching.add(id); if (id === 'seek') $('time').textContent = clock(el.value / 1000 * far.end); };
  el.onchange = () => { touching.delete(id); if (id === 'seek') { far.t = el.value / 1000 * far.end; heard = Date.now(); ask('seek', el.value / 1000); } else change(id, +el.value); }; el.onpointerup = el.onpointercancel = () => setTimeout(() => touching.delete(id), 50);
}
$('lineUp').onclick = () => lineUp();
draw(); post(); poll();
