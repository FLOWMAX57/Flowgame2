// LAST SIGNAL – طبقة الاتصال المحلي (بدون إنترنت)
// ثلاث وسائل نقل بنفس الواجهة: ws (واي فاي/هوتسبوت عبر server.js)، و nearby-host / nearby-client
// (تطبيق أندرويد: Wi-Fi Direct / Bluetooth / Hotspot تلقائياً عبر Google Nearby Connections).

export const cap = () => window.Capacitor;
export const isNative = () => { try { return !!(cap() && cap().isNativePlatform && cap().isNativePlatform()); } catch { return false; } };
export function plugin() {
  try {
    const c = cap();
    return (c && c.Plugins && c.Plugins.LocalNet) || (c && c.registerPlugin && c.registerPlugin('LocalNet')) || null;
  } catch { return null; }
}
export async function ensurePerms() {
  const P = plugin(); if (!P) return false;
  const r = await P.requestPermissions(); return !!(r && r.granted);
}
export async function wifiOn() {
  try { const r = await plugin().wifiState(); return !!r.enabled; } catch { return true; }
}
export async function openWifi() { try { await plugin().openWifi(); } catch {} }
// بحث عن غرف قريبة. يرجع دالة إيقاف.
export async function discover(onFound, onLost) {
  const P = plugin(); if (!P) throw new Error('الإضافة LocalNet غير موجودة');
  if (!(await ensurePerms())) throw new Error('PERM_DENIED');
  const subs = [await P.addListener('endpointFound', onFound), await P.addListener('endpointLost', onLost)];
  await P.startDiscovery();
  return async () => { subs.forEach(s => s && s.remove && s.remove()); try { await P.stopDiscovery(); } catch {} };
}

/* ---------- منطق الغرفة (نفس server.js) يعمل على جوال المضيف في وضع Nearby ---------- */
export class RelayCore {
  constructor(sendFn, { max = 8, grace = 20000 } = {}) {
    this.sendFn = sendFn; this.max = max; this.grace = grace;
    this.players = new Map(); this.conns = new Map(); this.next = 1;
  }
  pub(p) { return { id: p.id, name: p.name, char: p.char, s: p.state }; }
  broadcast(o, except) { for (const p of this.players.values()) if (p.id !== except && p.key) this.sendFn(p.key, o); }
  handle(key, m) {
    if (m.t === 'join') {
      const tok = String(m.token || Math.random());
      let p = this.players.get(tok);
      if (p) { clearTimeout(p.timer); if (p.key && p.key !== key) this.conns.delete(p.key); p.key = key; p.name = String(m.name || p.name).slice(0, 12); p.char = (/^[a-z]{2,10}$/.test(m.char) ? m.char : 'rmox'); }
      else {
        if (this.players.size >= this.max) { this.sendFn(key, { t: 'full' }); return; }
        p = { id: this.next++, name: String(m.name || 'Survivor').slice(0, 12), char: (/^[a-z]{2,10}$/.test(m.char) ? m.char : 'rmox'), key, state: null };
        this.players.set(tok, p);
        this.broadcast({ t: 'join', p: this.pub(p) }, p.id);
      }
      this.conns.set(key, p);
      this.sendFn(key, { t: 'welcome', id: p.id, players: [...this.players.values()].filter(q => q !== p).map(q => this.pub(q)) });
    } else if (m.t === 's') {
      const p = this.conns.get(key); if (!p) return;
      const { t, ...rest } = m; p.state = rest;
      this.broadcast({ t: 's', id: p.id, ...rest }, p.id);
    } else if (['e', 'hit', 'fx', 'dmg', 'rev', 'msnact', 'go'].includes(m.t)) {
      const p = this.conns.get(key); if (!p) return;
      this.broadcast({ ...m, from: p.id }, p.id);
    }
  }
  closed(key) {
    const p = this.conns.get(key); if (!p || p.key !== key) return;
    this.conns.delete(key); p.key = null;
    p.timer = setTimeout(() => { // مهلة إعادة الاتصال
      for (const [k, v] of this.players) if (v === p) this.players.delete(k);
      this.broadcast({ t: 'leave', id: p.id });
    }, this.grace);
  }
}

/* ---------- وسائل النقل ---------- */
class WsTransport {
  constructor(cfg) { this.cfg = cfg; this.ws = null; }
  start() {
    if (this.ws && this.ws.readyState === 1) { queueMicrotask(() => this.onopen && this.onopen()); return; }
    if (this.ws && this.ws.readyState === 0) return; // جاري الاتصال بالفعل
    let ws;
    try { ws = new WebSocket('ws://' + this.cfg.addr); } catch { queueMicrotask(() => this.onclose && this.onclose()); return; }
    this.ws = ws;
    ws.onopen = () => this.onopen && this.onopen();
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } this.onmessage && this.onmessage(m); };
    ws.onclose = () => this.onclose && this.onclose();
    ws.onerror = () => {};
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  close() { try { this.ws.close(); } catch {} }
}

class NearbyClientTransport {
  constructor(cfg) { this.cfg = cfg; this.subs = []; this.up = false; }
  async rediscover(P) { // بعد انقطاع: نبحث عن الغرفة بنفس الاسم لأن معرّفها قد يتغير
    return new Promise(async res => {
      let done = false;
      const sub = await P.addListener('endpointFound', e => {
        if (done || e.name !== this.cfg.roomName) return;
        done = true; this.cfg.endpointId = e.endpointId; sub.remove(); P.stopDiscovery().catch(() => {}); res(true);
      });
      await P.startDiscovery().catch(() => {});
      setTimeout(() => { if (!done) { done = true; sub.remove(); P.stopDiscovery().catch(() => {}); res(false); } }, 8000);
    });
  }
  async start() {
    if (this.up) { queueMicrotask(() => this.onopen && this.onopen()); return; }
    const P = plugin(); if (!P) { this.onclose && this.onclose('NO_PLUGIN'); return; }
    if (!(await ensurePerms())) { this.onclose && this.onclose('PERM_DENIED'); return; }
    this.subs.forEach(s => s && s.remove && s.remove()); this.subs = []; this.up = false;
    if (this.cfg._used) { if (!(await this.rediscover(P))) { this.onclose && this.onclose('REDISCOVER_FAIL'); return; } }
    this.cfg._used = true;
    const id = this.cfg.endpointId;
    this.subs.push(await P.addListener('message', e => {
      if (e.endpointId !== id) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      this.onmessage && this.onmessage(m);
    }));
    this.subs.push(await P.addListener('peerConnected', e => { if (e.endpointId === id) { this.up = true; this.onopen && this.onopen(); } }));
    this.subs.push(await P.addListener('peerDisconnected', e => { if (e.endpointId === id) { this.up = false; this.onclose && this.onclose(); } }));
    this.subs.push(await P.addListener('peerFailed', e => { if (e.endpointId === id) this.onclose && this.onclose(); }));
    try { await P.connect({ endpointId: id, name: this.cfg.name }); } catch { this.onclose && this.onclose(); }
  }
  send(o) { if (this.up) { const P = plugin(); P && P.send({ endpointId: this.cfg.endpointId, data: JSON.stringify(o) }).catch(() => {}); } }
  close() { this.subs.forEach(s => s && s.remove && s.remove()); const P = plugin(); P && P.stop().catch(() => {}); }
}

class NearbyHostTransport {
  constructor(cfg) {
    this.cfg = cfg; this.started = false; this.subs = [];
    this.core = new RelayCore((key, o) => {
      if (key === 'local') queueMicrotask(() => this.onmessage && this.onmessage(o));
      else { const P = plugin(); P && P.send({ endpointId: key, data: JSON.stringify(o) }).catch(() => {}); }
    });
  }
  async start() {
    if (this.started) { queueMicrotask(() => this.onopen && this.onopen()); return; }
    const P = plugin(); if (!P) { this.onclose && this.onclose('NO_PLUGIN'); return; }
    if (!(await ensurePerms())) { this.onclose && this.onclose('PERM_DENIED'); return; }
    this.started = true;
    this.subs.push(await P.addListener('message', e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.core.handle(e.endpointId, m); }));
    this.subs.push(await P.addListener('peerDisconnected', e => this.core.closed(e.endpointId)));
    try { await P.startHost({ name: this.cfg.name }); }
    catch (e) { this.started = false; this.onclose && this.onclose('HOST_FAIL:' + e); return; }
    this.onopen && this.onopen();
  }
  send(o) { this.core.handle('local', o); }
  close() { this.subs.forEach(s => s && s.remove && s.remove()); this.subs = []; this.started = false; const P = plugin(); P && P.stop().catch(() => {}); }
}

/* ---------- أونلاين عبر الإنترنت (نفس محرّك WebRTC لجزيرة الأصدقاء) ----------
   كل اللاعبين متصلين ببعض مباشرة (mesh)، بدون سيرفر وسيط، فنحاكي "مضيف/عميل" فوقها:
   كل رسالة توجَّه برقم (pid) مستلِمها المقصود فقط عشان نفس منطق الغرفة المحلي (RelayCore) يشتغل بدون تعديل. */
let _rtcMod = null;
async function loadRTC() { return _rtcMod || (_rtcMod = import('./rtdb.js')); }

class OnlineHostTransport {
  constructor(cfg) {
    this.cfg = cfg; this.rtc = null; this.pid = null;
    this.core = new RelayCore((key, o) => {
      if (key === 'local') { queueMicrotask(() => this.onmessage && this.onmessage(o)); return; }
      if (this.rtc) { const w = { to: key, ...o }; (o.t === 's' ? this.rtc.send(w) : this.rtc.reliable(w)); }
    }, { max: cfg.max || 8 });
  }
  async start() {
    try {
      const { IslandRTC } = await loadRTC();
      this.rtc = new IslandRTC({
        room: this.cfg.room, name: this.cfg.name, char: this.cfg.char, outfit: this.cfg.outfit || {}, ice: this.cfg.ice || [],
        on: {
          msg: (pid, m) => { if (m.to && m.to !== this.pid) return; const { to, ...rest } = m; this.core.handle(pid, rest); },
          left: (pid) => this.core.closed(pid),
        }
      });
      this.pid = await this.rtc.join();
      this.onopen && this.onopen();
    } catch (e) { this.onclose && this.onclose('ONLINE_FAIL'); }
  }
  send(o) { this.core.handle('local', o); }
  close() { try { this.rtc && this.rtc.leave(); } catch {} }
}

class OnlineClientTransport {
  constructor(cfg) { this.cfg = cfg; this.rtc = null; this.pid = null; }
  async start() {
    try {
      const { IslandRTC } = await loadRTC();
      this.rtc = new IslandRTC({
        room: this.cfg.room, name: this.cfg.name, char: this.cfg.char, outfit: this.cfg.outfit || {}, ice: this.cfg.ice || [],
        on: {
          msg: (pid, m) => { if (pid !== this.cfg.hostPid) return; if (m.to && m.to !== this.pid) return; const { to, ...rest } = m; this.onmessage && this.onmessage(rest); },
          left: (pid) => { if (pid === this.cfg.hostPid) this.onclose && this.onclose('HOST_LEFT'); },
        }
      });
      this.pid = await this.rtc.join();
      this.onopen && this.onopen();
    } catch (e) { this.onclose && this.onclose('ONLINE_FAIL'); }
  }
  send(o) { if (this.rtc) { const w = { to: this.cfg.hostPid, ...o }; (o.t === 's' ? this.rtc.send(w) : this.rtc.reliable(w)); } }
  close() { try { this.rtc && this.rtc.leave(); } catch {} }
}

/* ---------- أونلاين عبر الإنترنت: WebRTC بين اللاعبين (الإشارات عبر Firestore) بنفس واجهة النقل ---------- */
class RtcTransport {
  constructor(cfg) { this.cfg = cfg; this.r = null; this.known = new Set(); this.dead = false; }
  async start() {
    if (this.r) { queueMicrotask(() => this.onopen && this.onopen()); return; }
    try {
      const { IslandRTC } = await import('./rtdb.js');
      const c = this.cfg, emit = m => this.onmessage && this.onmessage(m);
      const r = this.r = new IslandRTC({ room: c.room, name: c.name, char: c.char, outfit: {}, ice: c.ice || [], voice: !!c.voice, on: {
        peer: (pid, info, ok, why) => {
          const id = +pid;
          if (ok && !this.known.has(id)) { this.known.add(id); emit({ t: 'join', p: { id, name: info.name, char: (/^[a-z]{2,10}$/.test(info.char) ? info.char : 'rmox'), s: null } }); }
          else if (!ok && this.known.has(id) && (why === 'failed' || why === 'closed')) { this.known.delete(id); emit({ t: 'leave', id }); }
        },
        left: pid => { const id = +pid; if (this.known.delete(id)) emit({ t: 'leave', id }); },
        msg: (pid, m) => { if (!m || m.t === 'hi') return; const id = +pid; if (m.t === 's') m.id = id; else m.from = id; emit(m); }
      } });
      const pid = await r.join();
      if (this.dead) { r.leave(); return; }
      this.onopen && this.onopen();
      emit({ t: 'welcome', id: +pid, players: [], rtc: true });
    } catch (e) { if (!this.dead) this.onclose && this.onclose('RTC_FAIL'); }
  }
  send(o) { if (!this.r || o.t === 'join') return; if (o.t === 's' || o.t === 'e') this.r.send(o); else this.r.reliable(o); }
  close() { this.dead = true; const r = this.r; this.r = null; r && r.leave().catch(() => {}); }
}

export function makeTransport(cfg) {
  if (cfg._tr) return cfg._tr;
  if (cfg.mode === 'online-rtc') return (cfg._tr = new RtcTransport(cfg));
  if (cfg.mode === 'nearby-host') return (cfg._tr = new NearbyHostTransport(cfg));
  if (cfg.mode === 'nearby-client') return (cfg._tr = new NearbyClientTransport(cfg));
  if (cfg.mode === 'online-host') return (cfg._tr = new OnlineHostTransport(cfg));
  if (cfg.mode === 'online-client') return (cfg._tr = new OnlineClientTransport(cfg));
  return (cfg._tr = new WsTransport(cfg));
}
