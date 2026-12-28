'use strict';
// Keeps the Mac, its screen and the beamer awake while there is music: a song that moves on, or keys being played.
// Fifteen minutes after the last note the Mac may sleep again as usual.
const awake = {
  rest: 15 * 60e3, locks: new Map(), sign: '', since: -Infinity, next: 0,
  tick(now) {
    if (now < this.next) return; this.next = now + 2000;
    const sign = `${state.received} ${state.playing ? state.t : ''}`; // a new key, or the song went on
    if (this.sign && sign !== this.sign || state.calibrating) this.since = now; this.sign = sign;
    const on = now - this.since < this.rest;
    for (const w of [window, beamer]) { // a covered window may not hold the screen awake, so both ask
      if (!w || w.closed) continue; const lock = this.locks.get(w);
      if (!on) { if (lock && lock !== 'asking') lock.release(); this.locks.delete(w); continue; }
      if (lock === 'asking' || lock && !lock.released || w.document.hidden || !w.navigator.wakeLock) continue;
      this.locks.set(w, 'asking'); w.navigator.wakeLock.request('screen').then(l => this.locks.set(w, l), () => this.locks.delete(w));
    }
  },
  get held() { return [...this.locks.values()].some(l => l !== 'asking' && !l.released); },
};
