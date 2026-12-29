'use strict';
// The phone as remote control. The phone opens the same address, and both sides leave short notes at link.php.
// It runs with the picture loop but never waits for the network, so it cannot hold up a frame.
const remote = {
  id: Math.random().toString(36).slice(2, 10), busy: false, next: 0, first: true, done: new Map(), active: 0, sent: '', sentAt: 0, quiet: false, listSent: 0, message: '', messageAt: 0,
  touch() { this.sent = ''; this.catalogue = null; },
  say(text) { this.message = text; this.messageAt = performance.now(); },
  url: who => `${ONLINE}link.php?room=${ROOM}&who=${who}`,
  post(who, note) { return fetch(this.url(who), { method: 'POST', body: JSON.stringify(note) }); },
  list() {
    if (!this.catalogue) {
      const songs = [...$('song').children].map(g => [g.label, [...g.children].map(o => o.value)]);
      this.catalogue = { songs, looks: Object.entries(STYLES).flatMap(([id, s]) => [[id, s.name, s.wild], ...(id === 'original' ? [['random', 'Random', 1.05]] : [])]) };
      this.catalogue.v = JSON.stringify(this.catalogue).length + '.' + songs.flatMap(g => g[1]).length;
    }
    return this.catalogue;
  },
  state() {
    const text = learn.text || (state.waiting ? $('now').textContent : '');
    return {
      id: this.id, beamer: !!(beamer && !beamer.closed), list: this.list().v, song: state.title, playing: state.playing, waiting: state.waiting, t: Math.round(state.t * 10) / 10, end: Math.round(state.end),
      speed: +$('speed').value, hands: opt.hands, wait: $('wait').checked, look: fx.chosen, power: +$('power').value, loop: [state.loopA, state.loopB], free: !!state.free, rec: !!takes.now, take: takes.last ?? null,
      learn: text, hard: learn.hard?.length ?? 0, drill: !!learn.drill, out: $('out').value !== 'off', volume: +$('volume').value, step: phone.step, note: performance.now() - this.messageAt < 6000 ? this.message : '',
    };
  },
  tick(now) {
    if (!ONLINE || this.busy || now < this.next) return;
    this.busy = true;
    this.talk(now).catch(() => { this.next = performance.now() + 4000; }).finally(() => { this.busy = false; });
  },
  async talk(now) {
    const { remote: note, screen } = await (await fetch(this.url('both'), { cache: 'no-store' })).json(), mine = !!(beamer && !beamer.closed);
    // two copies open (this computer's and the website's): the one with the beamer answers the phone
    this.quiet = !!screen && screen.id !== this.id && !screen.gone && (screen.beamer ? !mine : !mine && document.hidden);
    if (note && Array.isArray(note.todo) && typeof note.id === 'string') {
      const last = this.done.get(note.id) ?? 0, todo = note.todo.filter(c => Array.isArray(c) && c[0] > last);
      if (note.at !== this.noteAt) { this.noteAt = note.at; this.active = now; }
      if (todo.length) this.done.set(note.id, todo.at(-1)[0]);
      if (!this.first && !this.quiet) for (const [, what, value] of todo) try { this.run(what, value); } catch (err) { console.error('remote', what, err); }
    }
    this.first = false;
    const live = now - this.active < 30000 && this.active > 0;
    this.next = performance.now() + (live ? 130 : 1800);
    if (this.quiet) return;
    const fresh = this.state(), { t, ...rest } = fresh, sign = JSON.stringify(rest);
    if (sign !== this.sent || now - this.sentAt > (live ? 2000 : 15000)) { await this.post('screen', { ...fresh, at: Date.now() }); this.sent = sign; this.sentAt = now; }
  },
  set(id, value) { const el = $(id); if (el.type === 'checkbox') el.checked = !!value; else el.value = value; el.dispatchEvent(new Event('input')); },
  run(what, value) {
    const back = s => seek(Math.max(-1, state.t - s));
    const actions = {
      hello: () => {}, list: () => this.post('list', this.list()),
      play: () => { if (state.calibrating) toggleCalibration(); if (state.free) setFree(false); setPlaying(!!value); },
      restart: () => $('restart').click(), back: () => back(10),
      song: () => { if (SONGS[value]) { setFree(false); choose(value); setPlaying(true); } },
      seek: () => { if (number(value, 0, 1)) { learn.stop(); seek(value * state.end); } },
      speed: () => { if (number(value, 25, 150)) this.set('speed', value); }, volume: () => { if (number(value, 5, 100)) this.set('volume', value); }, power: () => { if (number(value, 20, 150)) this.set('power', value); },
      hands: () => { if (['L', 'R', 'both', 'none'].includes(value)) this.set('hands', value); }, wait: () => this.set('wait', value),
      look: () => { if (value === 'random' || STYLES[value]) fx.set(value); }, loop: () => $('loop').click(),
      last: () => { learn.stop(); const b = Math.max(1, state.t); state.loopA = Math.max(0, b - 10); state.loopB = b; updateLoopUi(); seek(state.loopA - 1); setPlaying(true); },
      drill: () => { if (learn.drill) { learn.stop(); setPlaying(false); } else learn.start(); },
      free: () => setFree(!!value), record: () => { if (value) takes.start(); else takes.stop(); }, replay: () => takes.replay(),
      lineup: () => { if (!beamerAspect()) return this.say('Click “Open on beamer” on the computer first.'); if (!state.calibrating) toggleCalibration(); phone.remote = true; phoneStart(); },
      lineupEnd: () => { if (phone.remote && state.calibrating) toggleCalibration(); phone.remote = false; },
    };
    if (Object.hasOwn(actions, what)) actions[what]();
    this.sent = '';
  },
};
addEventListener('pagehide', () => { if (ONLINE && !remote.quiet) navigator.sendBeacon(remote.url('screen'), JSON.stringify({ id: remote.id, gone: true })); });
