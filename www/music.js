// موسيقى اللوبي: أمبينت داكن مولّد بالكود (بدون ملفات صوت). تبدأ بعد أول لمسة من المستخدم.
export const Music = {
  ctx: null, master: null, started: false, muted: false, vol: .5, timers: [], oscs: [],
  _ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return false; }
      this.master = this.ctx.createGain(); this.master.gain.value = 0; this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  },
  start() {
    if (this.started || !this._ensure()) return; this.started = true;
    const a = this.ctx, t = a.currentTime;
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 3; lp.connect(this.master);
    const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = .07; lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); this.oscs.push(lfo);
    const chords = [[110, 130.81, 164.81], [87.31, 130.81, 174.61], [98, 123.47, 146.83], [82.41, 123.47, 164.81]];
    const voices = [0, 1, 2].map(() => { const o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain();
      o.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 9; g.gain.value = .06; o.connect(g); o2.connect(g); g.connect(lp); o.start(); o2.start(); this.oscs.push(o, o2); return [o, o2]; });
    const sub = a.createOscillator(), sg = a.createGain(); sub.type = 'sine'; sub.frequency.value = 55; sg.gain.value = .22; sub.connect(sg); sg.connect(this.master); sub.start(); this.oscs.push(sub);
    let ci = 0;
    const setChord = () => { const c = chords[ci++ % chords.length], now = a.currentTime; voices.forEach(([o, o2], i) => { o.frequency.linearRampToValueAtTime(c[i], now + 3); o2.frequency.linearRampToValueAtTime(c[i], now + 3); }); sub.frequency.linearRampToValueAtTime(c[0] / 2, now + 3); };
    setChord(); this.timers.push(setInterval(setChord, 9000));
    const pulse = () => { if (this.muted) return; const n = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(62, n); o.frequency.exponentialRampToValueAtTime(34, n + .35);
      g.gain.setValueAtTime(.35, n); g.gain.exponentialRampToValueAtTime(.001, n + .4); o.connect(g); g.connect(this.master); o.start(n); o.stop(n + .45); };
    this.timers.push(setInterval(pulse, 2400));
    this._apply(2);
  },
  _apply(sec = .3) { if (!this.master) return; const g = this.master.gain, n = this.ctx.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(this.muted ? 0 : this.vol * .6, n + sec); },
  setVol(v) { this.vol = Math.max(0, Math.min(1, v)); this._apply(); },
  setMuted(m) { this.muted = !!m; if (this.started) this._apply(); },
  stop() {
    if (!this.started) return; this.started = false; this.timers.forEach(clearInterval); this.timers = [];
    if (this.master) { const g = this.master.gain, n = this.ctx.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(0, n + 1); }
    const os = this.oscs; this.oscs = []; setTimeout(() => os.forEach(o => { try { o.stop(); } catch {} }), 1200);
  }
};
