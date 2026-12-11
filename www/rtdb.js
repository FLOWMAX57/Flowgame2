// اتصال اللاعبين عبر Realtime Database (بدل WebRTC). نفس واجهة IslandRTC بالظبط عشان الجزيرة والكلانات والأونلاين ما يتغيروا.
// الحالة بتتكتب في rt/<room>/<pid> (مع uid و ts)، والباقي بيتقرأ بالتصويت (polling).
import { me } from './social.js';
import { identity } from './cloud.js';   // نفس المصدر القديم للتوكن، عشان ما يعتمدش على تصدير جديد في social.js

const DB = 'https://last-signal-ba7da-default-rtdb.firebaseio.com/';
const POLL = 150, BEAT = 3000, FRESH = 10000, EV_TTL = 10000;

export class IslandRTC {
  constructor(o) {
    Object.assign(this, { room: String(o.room), name: o.name, char: o.char, outfit: o.outfit || {}, on: o.on || {} });
    this.peers = new Map(); this.timers = []; this.dead = false; this.busy = false;
    this.stream = null; this.micOn = false; this.micError = null; this.fails = 0;
    this.latest = null; this.n = 0; this.flushT = null;
    this.lastN = new Map(); this.evSeen = new Set();
  }
  base() { return 'rt/' + this.room + '/' + this.pid; }
  async req(method, path, body) {
    const t = (await identity()).token;
    const r = await fetch(DB + path + '.json?auth=' + encodeURIComponent(t), { method, headers: { 'Content-Type': 'application/json' }, body: body !== undefined ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error('RTDB_' + r.status);
    return r.status === 204 ? null : r.json();
  }
  async join() {
    const { uid, pid } = await me(); this.uid = uid; this.pid = String(pid);
    await this.push();
    this.timers.push(setInterval(() => this.push().catch(() => {}), BEAT));
    this.timers.push(setInterval(() => this.poll().catch(() => {}), POLL));
    return this.pid;
  }
  // كتابة حالة اللاعب (الحركة مخففة لـ 8 مرات بالثانية)
  push() {
    if (this.dead) return Promise.resolve();
    return this.req('PATCH', this.base(), { uid: this.uid, ts: Date.now(), name: this.name, char: this.char, n: ++this.n, s: this.latest || null });
  }
  send(o) {
    if (this.dead) return;
    this.latest = o;
    if (!this.flushT) this.flushT = setTimeout(() => { this.flushT = null; this.push().catch(() => {}); }, 120);
  }
  // رسالة مضمونة: بتتكتب كحدث وبتتمسح بعد شوية
  reliable(o) {
    if (this.dead) return;
    const ts = Date.now();
    this.req('POST', this.base() + '/ev', { m: o, ts, uid: this.uid }).then(r => {
      const key = r && r.name; if (!key) return;
      setTimeout(() => this.req('DELETE', this.base() + '/ev/' + key).catch(() => {}), EV_TTL);
    }).catch(() => {});
  }
  async poll() {
    if (this.busy || this.dead) return;
    this.busy = true;
    try {
      const t0 = performance.now();
      const room = await this.req('GET', 'rt/' + this.room);
      globalThis.__ping = Math.round(performance.now() - t0); globalThis.__pingT = Date.now();   // زمن الرد من الخادم (ms) — يظهر في شريط الحالة
      const now = Date.now();
      const seen = new Set();
      for (const [pid, p] of Object.entries(room || {})) {
        if (pid === this.pid || !p || !p.ts) continue;
        const fresh = now - p.ts < FRESH; if (!fresh) continue;
        seen.add(pid);
        if (!this.peers.has(pid)) {
          const info = { pid, uid: p.uid, name: p.name || 'لاعب', char: p.char || 'rmox' };
          this.peers.set(pid, { info, connected: true });
          this.on.peer && this.on.peer(pid, info, true);
        }
        if (p.s && p.n !== this.lastN.get(pid)) { this.lastN.set(pid, p.n); this.on.msg && this.on.msg(pid, { ...p.s }); }
        for (const [k, e] of Object.entries(p.ev || {})) {
          if (this.evSeen.has(k) || !e || now - e.ts > EV_TTL) continue;
          this.evSeen.add(k); if (this.evSeen.size > 3000) this.evSeen.clear();
          this.on.msg && this.on.msg(pid, { ...e.m });
        }
      }
      for (const pid of [...this.peers.keys()]) if (!seen.has(pid)) { this.peers.delete(pid); this.lastN.delete(pid); this.on.left && this.on.left(pid); }
    } finally { this.busy = false; }
  }
  connectedCount() { return this.peers.size; }
  drop() {}
  async mic() { this.micError = 'VOICE_OFF'; }   // الصوت مش متاح في الوضع ده
  setMic() {}
  analyser() {}
  async leave() {
    this.dead = true; this.timers.forEach(t => { clearTimeout(t); clearInterval(t); });
    this.peers.clear();
    await this.req('DELETE', this.base()).catch(() => {});
  }
}
