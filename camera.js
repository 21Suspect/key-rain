'use strict';
// The camera part of the phone page: finds the keys and tells Key Rain where they are.
const video = $('video'), lines = $('lines');
let aspect = 1080 / 1920, id = 0, busy = false, looking = false, good = [], macSaid = null, sentAt = 0, turn = 0;
const worker = new Worker('worker.js?v=16');

const show = (title, text, { full = false, go = null, bar = null, error = '' } = {}) => {
  $('title').textContent = title; $('text').textContent = text; $('card').classList.toggle('full', full);
  $('go').hidden = !go; if (go) $('go').textContent = go;
  $('bar').hidden = bar === null; $('bar').firstElementChild.style.width = (bar ?? 0) * 100 + '%';
  $('error').hidden = !error; $('error').textContent = error;
};

const HINTS = {
  dots: ['Looking for the beamer’s dots', 'Point the phone at the lit keys. Dimming the room light helps.'],
  keys: ['I see the dots, looking for the keys', 'Get all lit keys into the picture, from above if you can.'],
  contrast: ['I see the dots, looking for the keys', 'Dim the room light a little.'],
  front: ['Almost there', 'Show the front edge of the white keys too.'],
  'front edge': ['Almost there', 'Show the front edge of the white keys too.'],
  'back edge': ['Almost there', 'Show the back edge of the keys too.'],
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function start() {
  const mine = ++turn; good = []; sentAt = 0; tries = 0; level = 1; photoMode = false; looking = false; drawLines(null);
  if (!video.srcObject) {
    show('Allow the camera', 'It is only used on this page. No picture leaves your phone.', { full: true });
    try {
      video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      await video.play();
    } catch { stop(); $('photo').hidden = false; return show('No camera picture', 'Allow the camera for this page, or take a photo instead.', { full: true, go: 'Start the camera' }); }
  }
  video.hidden = false; $('photo').hidden = true;
  navigator.wakeLock?.request('screen').catch(() => {});
  if (await computer(mine)) { looking = true; show(...HINTS.dots, { bar: 0 }); hello(); look(); }
}
let asked = 0;
async function computer(mine) { // wait until Key Rain shows the dots
  for (;;) {
    let text = far.id ? far.note || 'The beamer is getting ready…' : 'Open Key Rain on the computer.', title = 'Waiting for Key Rain';
    try { macSaid = await link('mac'); } catch { title = 'No connection'; text = 'Check the phone’s internet connection.'; macSaid = null; }
    if (mine !== turn) return false;
    if (macSaid?.step === 'look') return true;
    if (far.id && !far.step && Date.now() - asked > 3000) { asked = Date.now(); ask('lineup'); }
    show(title, text); await sleep(500);
  }
}
const hello = () => { sentAt = Math.max(Date.now(), (macSaid?.for ?? 0) + 1); return link('phone', { session: macSaid.session, at: sentAt, level }); };
$('go').onclick = start;
function leave() { turn++; stop(); drawLines(null); ask('lineupEnd'); document.body.classList.remove('camera'); }
$('leave').onclick = leave;
function lineUp() { document.body.classList.add('camera'); asked = far.step === 'look' ? 0 : Date.now(); if (asked) ask('lineup'); start(); }
const paper = document.createElement('canvas');
function send(source, w, h) {
  const k = Math.min(1, 1800 / Math.max(w, h)); paper.width = Math.round(w * k); paper.height = Math.round(h * k);
  const c = paper.getContext('2d', { willReadFrequently: true }); c.drawImage(source, 0, 0, paper.width, paper.height);
  const d = c.getImageData(0, 0, paper.width, paper.height); busy = true;
  worker.postMessage({ img: { data: d.data, width: d.width, height: d.height }, aspect, id: ++id }, [d.data.buffer]);
}
function look() {
  if (!looking || busy) return;
  if (macSaid?.aspect > 0.3 && macSaid.aspect < 2) aspect = macSaid.aspect;
  if (video.readyState < 2 || !video.videoWidth) return setTimeout(look, 100);
  send(video, video.videoWidth, video.videoHeight);
}
function drawLines(r) {
  const dpr = devicePixelRatio || 1; lines.width = innerWidth * dpr; lines.height = innerHeight * dpr;
  if (!r?.lines2 || video.hidden) return;
  const k = Math.min(lines.width / r.w, lines.height / r.h), x = (lines.width - r.w * k) / 2, y = (lines.height - r.h * k) / 2, c = lines.getContext('2d');
  c.strokeStyle = '#56d98a'; c.lineWidth = 1.6 * dpr; c.beginPath();
  for (const [a, b, d, e] of r.lines2) { c.moveTo(x + a * k, y + b * k); c.lineTo(x + d * k, y + e * k); }
  c.stroke();
}
// Pictures have to agree with each other; together they give the answer.
const LEVELS = [1, 0.65, 0.42]; let level = 1, tries = 0, photoMode = false, since = 0, waiting = false;
worker.onmessage = async ({ data: r }) => {
  busy = false; if (!looking) return;
  drawLines(r);
  if (r.quad && r.error < 0.08 && r.lines >= 12) { good.push(r); if (good.length === 1) since = Date.now(); tries = 0; if (good.length > 12) good.shift(); } else tries++;
  let group = []; for (const g of good) { const close = good.filter(o => o === g || Detect.octaves(o, g).off < 0.12); if (close.length > group.length) group = close; }
  const all = group.length ? Detect.combine(group) : null, needed = photoMode ? 1 : 2;
  // two pictures are enough when they show nearly all keys, otherwise look a moment longer
  if (all && group.length >= needed && (photoMode || all.lines >= 38 || Date.now() - since > 2500)) {
    const mine = turn; looking = false; show('Found your keys', 'Lining up the picture…', { bar: 1 });
    const { quad, bends, turned } = all;
    try { sentAt = Math.max(Date.now(), sentAt + 1); await link('phone', { session: macSaid.session, quad, bends, turned, at: sentAt }); navigator.vibrate?.(60); follow(mine); }
    catch { show('Could not send', 'Check the phone’s internet connection.', { go: 'Try again' }); }
    return;
  }
  if (photoMode) { looking = false; const [t, s] = HINTS[r.fail] ?? HINTS.keys; $('photo').hidden = false; return show('That photo did not work', `${s} (${t})`, { full: true, go: 'Use the camera' }); }
  if (all) show('Found your keys, hold still', 'Move the phone a little along the keys if this stays.', { bar: Math.min(0.9, all.lines / 45) });
  else show(...(HINTS[r.fail] ?? HINTS.keys), { bar: 0 });
  if (!waiting && !good.length && tries >= (r.glare > 0.3 ? 2 : 5)) { // no luck in this light: let the beamer change it
    tries = 0; waiting = true; level = LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]; const mine = turn;
    show('Changing the beamer’s light', 'Keep pointing at the keys.', { bar: 0 });
    try { await hello(); for (let i = 0; i < 12 && mine === turn; i++) { macSaid = await link('mac') ?? macSaid; if (macSaid.level === level) break; await sleep(150); } await sleep(350); } catch { /* go on in the light there is */ }
    waiting = false; if (mine !== turn) return;
  }
  if (Date.now() - checked > 5000) { checked = Date.now(); const mine = turn; link('mac').then(m => { if (mine !== turn || !looking) return; if (m?.step !== 'look') leave(); else macSaid = m; }).catch(() => {}); } // closed on the computer?
  setTimeout(look, 20);
};
let checked = 0;
// what the computer says next
async function follow(mine) {
  for (const from = Date.now(); mine === turn; await sleep(250)) {
    try { macSaid = await link('mac'); } catch { continue; }
    if (macSaid?.for === sentAt) {
      if (macSaid.step === 'press') show('Press the glowing key', 'One key on the piano is lit up. Press it, so Key Rain knows which octave it is looking at.', { bar: 1 });
      if (macSaid.step === 'done') { stop(); drawLines(null); return show('Lined up ✓', 'You can play now.', { full: true, go: 'Do it again' }); }
      if (macSaid.step === 'failed') return show('That did not fit', macSaid.text || 'Please try once more.', { go: 'Try again' });
      if (macSaid.step === 'off') return leave();
    }
    if (Date.now() - from > 180000) return show('No answer from the computer', 'Look at Key Rain on the computer.', { go: 'Try again' });
  }
}
function stop() { looking = false; video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; video.hidden = true; }
$('photo').querySelector('input').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (macSaid?.aspect > 0.3 && macSaid.aspect < 2) aspect = macSaid.aspect;
  const mine = ++turn; if (!await computer(mine)) return; if (macSaid.aspect > 0.3 && macSaid.aspect < 2) aspect = macSaid.aspect;
  try { const b = await createImageBitmap(f); photoMode = true; looking = true; good = []; show('Looking at the photo…', '', { full: true }); send(b, b.width, b.height); }
  catch { show('This photo cannot be read', 'Please take another one.', { full: true, go: 'Use the camera' }); }
};
addEventListener('resize', () => drawLines(null));
