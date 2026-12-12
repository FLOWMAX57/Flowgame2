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
    this.lastN = new Map(); this.evSeen = new Set(); this.seenAt = new Map(); this.es = null;
  }
  base() { return 'rt/' + this.room + '/' + this.pid; }
  async pingNow() {
    try {
      const tok = (await identity()).token, t0 = performance.now();
      const r = await fetch(DB + 'rt/_ping.json?shallow=true&auth=' + encodeURIComponent(tok), { cache: 'no-store' });
      if (r.ok) { globalThis.__ping = Math.round(performance.now() - t0); globalThis.__pingT = Date.now(); }
    } catch {}
  }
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
    this.startStream();
    this.timers.push(setInterval(() => { if (!this.streamLive()) this.poll().catch(() => {}); }, POLL));   // الاستعلام الدوري بس احتياط لو البث ما اشتغل
    this.timers.push(setInterval(() => this.sweep(), 1000));
    // البنق الحقيقي: طلب صغير جداً (shallow) كل ثانيتين، مش تحميل الغرفة كلها
    this.timers.push(setInterval(() => this.pingNow(), 2000));
    return this.pid;
  }
  // كتابة حالة اللاعب (الحركة مخففة لـ 8 مرات بالثانية)
  push() {
    if (this.dead) return Promise.resolve();
    if (this.inflight) { this.again = true; return this.inflight; }      // شبكة بطيئة: ما نكدّس طلبات، نبعت آخر حالة بس
    const t0 = performance.now();
    this.inflight = this.req('PATCH', this.base(), { uid: this.uid, ts: Date.now(), name: this.name, char: this.char, n: ++this.n, s: this.latest || null })
      .then(r => { globalThis.__ping = Math.round(performance.now() - t0); globalThis.__pingT = Date.now(); this.fails = 0; return r; },
            e => { this.fails++; throw e; })
      .finally(() => { this.inflight = null; if (this.again && !this.dead) { this.again = false; this.push().catch(() => {}); } });
    return this.inflight;
  }
  send(o) {
    if (this.dead) return;
    this.latest = o;
    if (!this.flushT) this.flushT = setTimeout(() => { this.flushT = null; this.push().catch(() => {}); }, this.peers.size > 60 ? 250 : 120);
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
    if (this.peers.size > 60 && (this.skip = (this.skip || 0) + 1) % 3) return;   // غرفة كبيرة: نقلل الاستعلام عشان البيانات
    this.busy = true;
    try {
      const room = await this.req('GET', 'rt/' + this.room);
      const now = Date.now();
      const seen = new Set();
      for (const [pid, p] of Object.entries(room || {})) if (this.ingest(pid, p, now)) seen.add(pid);
      for (const pid of [...this.peers.keys()]) if (!seen.has(pid)) { this.peers.delete(pid); this.lastN.delete(pid); this.on.left && this.on.left(pid); }
    } finally { this.busy = false; }
  }
  // معالجة حالة لاعب واحد (من البث أو من الاستعلام). بترجع true لو اللاعب نشط
  ingest(pid, p, now) {
    if (pid === this.pid || !p || !p.ts) return false;
    if (now - p.ts >= FRESH) return false;
    this.seenAt.set(pid, now);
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
    return true;
  }
  remove(pid) { if (this.peers.delete(pid)) { this.lastN.delete(pid); this.seenAt.delete(pid); this.on.left && this.on.left(pid); } }
  sweep() { const now = Date.now(); for (const pid of [...this.peers.keys()]) if (now - (this.seenAt.get(pid) || 0) > FRESH) this.remove(pid); }
  streamLive() { return !!this.es && this.es.readyState === 1; }
  // بث لحظي (Server-Sent Events) من Realtime Database: التغييرات بتوصل فوراً بدل ما نسأل كل 150ms — أسرع وأخف على الشبكة الضعيفة
  startStream() {
    if (this.dead || typeof EventSource === 'undefined') return;
    identity().then(({ token }) => {
      if (this.dead) return;
      let es; try { es = this.es = new EventSource(DB + 'rt/' + this.room + '.json?auth=' + encodeURIComponent(token)); } catch { return; }
      let mirror = {};
      const restart = (ms) => { if (this.es !== es) return; try { es.close(); } catch {} this.es = null; clearTimeout(this.restartT); if (!this.dead) this.restartT = setTimeout(() => this.startStream(), ms); };
      const apply = (path, data, merge) => {
        const seg = path.split('/').filter(Boolean);
        if (!seg.length) { if (merge && data && typeof data === 'object') { for (const k in data) { if (data[k] === null) delete mirror[k]; else mirror[k] = data[k]; } } else mirror = data && typeof data === 'object' ? data : {}; return; }
        let o = mirror; for (let i = 0; i < seg.length - 1; i++) { if (!o[seg[i]] || typeof o[seg[i]] !== 'object') o[seg[i]] = {}; o = o[seg[i]]; }
        const k = seg[seg.length - 1];
        if (merge && data && typeof data === 'object') { const t = (o[k] && typeof o[k] === 'object') ? o[k] : (o[k] = {}); for (const x in data) { if (data[x] === null) delete t[x]; else t[x] = data[x]; } }
        else if (data === null) delete o[k]; else o[k] = data;
      };
      const on = merge => e => {
        let m; try { m = JSON.parse(e.data); } catch { return; } if (!m || typeof m.path !== 'string') return;
        apply(m.path, m.data, merge); const now = Date.now(), pid = m.path.split('/').filter(Boolean)[0];
        if (pid === undefined) { for (const [k, v] of Object.entries(mirror)) this.ingest(k, v, now); for (const k of [...this.peers.keys()]) if (!(k in mirror)) this.remove(k); }
        else if (mirror[pid]) this.ingest(pid, mirror[pid], now); else this.remove(pid);
      };
      es.addEventListener('put', on(false)); es.addEventListener('patch', on(true));
      es.addEventListener('auth_revoked', () => restart(500));
      es.onerror = () => { if (es.readyState === 2) restart(1500); };   // CLOSED: نعيد الفتح بتوكن جديد
      clearTimeout(this.tokT); this.tokT = setTimeout(() => restart(100), 45 * 60e3);   // التوكن بيخلص بعد ساعة
    }).catch(() => { clearTimeout(this.restartT); if (!this.dead) this.restartT = setTimeout(() => this.startStream(), 3000); });
  }
  connectedCount() { return this.peers.size; }
  drop() {}
  async mic() { this.micError = 'VOICE_OFF'; }   // الصوت مش متاح في الوضع ده
  setMic() {}
  analyser() {}
  async leave() {
    this.dead = true; this.timers.forEach(t => { clearTimeout(t); clearInterval(t); }); clearTimeout(this.restartT); clearTimeout(this.tokT);
    try { this.es && this.es.close(); } catch {} this.es = null;
    this.peers.clear();
    await this.req('DELETE', this.base()).catch(() => {});
  }
}

// فحص الاتصال: سرعة الرد من السيرفر + هل البث اللحظي شغال
export async function netDiag() {
  const out = [];
  let tok; try { tok = (await identity()).token; } catch (e) { return ['❌ ما قدرت أسجل الدخول (فحص الإنترنت): ' + ((e && e.message) || e)]; }
  const t = [];
  for (let i = 0; i < 3; i++) { const t0 = performance.now(); try { const r = await fetch(DB + 'rt/_ping.json?auth=' + encodeURIComponent(tok) + '&shallow=true', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); t.push(Math.round(performance.now() - t0)); } catch (e) { out.push('❌ السيرفر ما رد: ' + ((e && e.message) || e) + (String((e && e.message) || '').includes('401') || String((e && e.message) || '').includes('403') ? ' — قواعد Realtime Database' : '')); break; } }
  if (t.length) { const avg = Math.round(t.reduce((a, b) => a + b, 0) / t.length); out.push((avg < 300 ? '✅' : avg < 800 ? '⚠️' : '❌') + ' زمن الرد: ' + avg + ' مللي' + (avg >= 800 ? ' — الشبكة ضعيفة جداً' : avg >= 300 ? ' — شبكة بطيئة' : '')); }
  if (typeof EventSource === 'undefined') out.push('⚠️ البث اللحظي غير مدعوم — بيشتغل بالاستعلام (أبطأ)');
  else {
    const ok = await new Promise(res => { let es; try { es = new EventSource(DB + 'rt/_ping.json?auth=' + encodeURIComponent(tok)); } catch { return res(false); } const f = v => { try { es.close(); } catch {} res(v); }; es.addEventListener('put', () => f(true)); es.onerror = () => { if (es.readyState === 2) f(false); }; setTimeout(() => f(false), 7000); });
    out.push(ok ? '✅ البث اللحظي شغال' : '⚠️ البث اللحظي ما اشتغل — بيشتغل بالاستعلام (أبطأ)');
  }
  return out;
}
