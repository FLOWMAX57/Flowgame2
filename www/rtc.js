// اتصال مباشر بين لاعبي جزيرة الأصدقاء عبر الإنترنت: WebRTC (صوت + بيانات) والإشارات عبر Firestore
import { call, query, toDoc, me } from './social.js';

const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// ريلاي احتياطي: شبكات الجوال (CGNAT) غالباً ما بتسمح بالاتصال المباشر بين لاعبين. لو عندك TURN خاص حطه من لوحة الأدمن وبيتقدم على ده
const TURN = [{ urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }];
const MAX_PEERS = 5, FRESH = 30000, STALE_DEL = 60000;
const sid = () => Math.random().toString(36).slice(2, 8);
const finite = (...v) => v.every(Number.isFinite);

export class IslandRTC {
  constructor(o) { Object.assign(this, { voice: o.voice, room: String(o.room), name: o.name, char: o.char, outfit: o.outfit || {}, ice: o.ice || [], on: o.on || {} }); this.peers = new Map(); this.timers = []; this.dead = false; this.micOn = true; this.fails = 0; this.busy = {}; this.lastSig = 0; }

  async join() {
    const { uid, pid } = await me(); this.uid = uid; this.pid = pid;
    if (this.voice !== false) await this.mic();
    await this.beat();
    // حلقات ذاتية الجدولة (ما تتداخل) وبفترات متكيّفة لتقليل قراءات Firestore
    const loop = (key, fn, ms) => { const tick = async () => { if (this.dead) return; if (!this.busy[key]) { this.busy[key] = 1; try { await fn(); } catch {} this.busy[key] = 0; } if (!this.dead) this.timers.push(setTimeout(tick, ms())); }; this.timers.push(setTimeout(tick, 0)); };
    const connecting = () => [...this.peers.values()].some(p => !p.connected) || Date.now() - this.lastSig < 8000;
    loop('beat', () => this.beat(), () => 8000);
    loop('disc', () => this.discover(), () => (connecting() || this.peers.size === 0 ? 3500 : 9000));
    loop('sig', () => this.pollSig(), () => (connecting() ? 1000 : 4000));
    this.timers.push(setInterval(() => this.speakTick(), 120));
    return pid;
  }

  async mic() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)(); if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      this.local = this.analyser(this.stream); this.micError = null;
    } catch (e) { this.stream = null; this.micError = (e && e.name) || 'MIC'; }
  }
  setMic(on) { this.micOn = on; if (this.stream) this.stream.getAudioTracks().forEach(t => (t.enabled = on)); }

  analyser(stream) {
    try {
      if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)();
      const a = this.ac.createAnalyser(); a.fftSize = 512; this.ac.createMediaStreamSource(stream).connect(a); return { a, buf: new Uint8Array(a.fftSize), v: 0 };
    } catch { return null; }
  }
  level(x) { if (!x) return 0; x.a.getByteTimeDomainData(x.buf); let m = 0; for (const b of x.buf) m = Math.max(m, Math.abs(b - 128)); return m / 128; }
  speakTick() {
    const out = {};
    if (this.local) { const l = this.level(this.local); this.local.v = Math.max(l, this.local.v * .8); out[this.pid] = this.micOn && this.local.v > .06; }
    for (const [pid, p] of this.peers) if (p.an) { const l = this.level(p.an); p.an.v = Math.max(l, p.an.v * .8); out[pid] = p.an.v > .05; }
    this.speaking = out; this.on.speaking && this.on.speaking(out);
  }

  async beat() {
    try { await this.beat0(); this.fails = 0; } catch (e) { this.fails++; throw e; }
  }
  async beat0() {
    await call('PATCH', '/isl_peers/' + this.room + '_' + this.pid, toDoc({ room: this.room, pid: this.pid, uid: this.uid, name: this.name, char: this.char, o: JSON.stringify(this.outfit), ts: Date.now() }));
  }

  async discover() {
    const rows = await query('isl_peers', [['room', 'EQUAL', this.room]], 40);
    const now = Date.now(); let cleaned = 0;
    for (const r of rows) if (r.pid !== this.pid && now - r.ts > STALE_DEL && cleaned++ < 3) call('DELETE', '/isl_peers/' + r.id).catch(() => {});   // تنظيف بقايا اللاعبين اللي طلعوا بدون خروج
    const fresh = rows.filter(r => r.pid !== this.pid && now - r.ts < FRESH && Number.isFinite(+r.pid));
    const ids = new Set(fresh.map(r => r.pid));
    for (const r of fresh) {
      let p = this.peers.get(r.pid);
      if (!p) { if (this.peers.size >= MAX_PEERS) continue; p = this.make(r); this.peers.set(r.pid, p); this.on.peer && this.on.peer(r.pid, p.info, false); if (Number(this.pid) > Number(r.pid)) this.offer(p).catch(() => { p.t0 = 0; }); }
      else if (!p.connected && now - p.t0 > 20000) { this.drop(r.pid, true); continue; }                     // علقت في "جاري الاتصال": نعيد من الأول
      else if (p.failed && Number(this.pid) > Number(r.pid) && now - p.failed > 4000) { this.drop(r.pid, true); continue; }
      p.seen = now;
    }
    for (const [pid, p] of this.peers) if (!ids.has(pid) && now - p.seen > FRESH) this.drop(pid);
  }

  make(r, forceSid) {
    const info = { pid: r.pid, uid: r.uid, name: r.name, char: r.char, o: (() => { try { return JSON.parse(r.o || '{}'); } catch { return {}; } })() };
    const pc = new RTCPeerConnection({ iceServers: [...this.ice, ...STUN, ...TURN] });
    const p = { info, pc, sid: forceSid || sid(), seen: Date.now(), t0: Date.now(), connected: false, queue: [], haveRemote: false };
    if (this.stream) this.stream.getTracks().forEach(t => pc.addTrack(t, this.stream)); else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = e => e.candidate && this.sig(p, 'ice', JSON.stringify(e.candidate)).catch(() => {});
    pc.ontrack = e => {
      if (p.el) return; const st = e.streams[0] || new MediaStream([e.track]);
      const el = document.createElement('audio'); el.autoplay = true; el.playsInline = true; el.srcObject = st; el.style.display = 'none'; document.body.appendChild(el); el.play().catch(() => {}); p.el = el; p.an = this.analyser(st);
    };
    pc.ondatachannel = e => this.chan(p, e.channel);
    pc.onconnectionstatechange = () => {
      if (this.peers.get(info.pid) !== p) return;
      const s = pc.connectionState;
      if (s === 'connected') { p.connected = true; p.failed = 0; this.on.peer && this.on.peer(info.pid, info, true); }
      else if (s === 'failed' || s === 'closed') { p.connected = false; p.failed = p.failed || Date.now(); this.on.peer && this.on.peer(info.pid, info, false, s); }
      else if (s === 'disconnected') { p.connected = false; this.on.peer && this.on.peer(info.pid, info, false, s); }
    };
    return p;
  }
  chan(p, ch) {
    ch.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m && m.t === 'png') { try { ch.send(JSON.stringify({ t: 'pong', k: m.k })); } catch {} return; }   // ردّ على قياس البنق
      if (m && m.t === 'pong') {   // زمن الذهاب والإياب الحقيقي للاعب ده (ms)، ونعرض أسوأ لاعب متصل
        const t0 = this.pingAt && this.pingAt.get(m.k); if (t0 == null) return;
        this.pingAt.delete(m.k); p.rtt = Math.round(performance.now() - t0);
        let worst = null; for (const q of this.peers.values()) if (q.connected && q.rtt != null) worst = worst == null ? q.rtt : Math.max(worst, q.rtt);
        if (worst != null) { globalThis.__ping = worst; globalThis.__pingT = Date.now(); }
        return;
      }
      if (m && typeof m === 'object') this.on.msg && this.on.msg(p.info.pid, m);
    };
    if (ch.label === 's') p.ds = ch; else p.dr = ch;
    ch.onopen = () => {
      if (ch.label === 'r') {
        ch.send(JSON.stringify({ t: 'hi' }));
        this.pingAt = this.pingAt || new Map();
        clearInterval(p.pingT);
        p.pingT = setInterval(() => {   // قياس البنق كل ثانية (ping/pong على قناة مضمونة)
          if (ch.readyState !== 'open') return;
          const k = performance.now(); this.pingAt.set(k, k);
          try { ch.send(JSON.stringify({ t: 'png', k })); } catch {}
        }, 1000);
      }
    };
    ch.onclose = () => clearInterval(p.pingT);
  }

  async offer(p) {
    this.chan(p, p.pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 })); this.chan(p, p.pc.createDataChannel('r'));
    await p.pc.setLocalDescription(await p.pc.createOffer());
    await this.sig(p, 'offer', JSON.stringify(p.pc.localDescription));
  }
  sig(p, kind, data) {
    return call('PATCH', '/isl_sig/' + this.pid + '_' + p.info.pid + '_' + Date.now() + Math.floor(Math.random() * 999), toDoc({ room: this.room, fromUid: this.uid, toUid: p.info.uid, fromPid: this.pid, toPid: p.info.pid, kind, sid: p.sid, data, ts: Date.now() }));
  }

  async pollSig() {
    const rows = (await query('isl_sig', [['toUid', 'EQUAL', this.uid]], 60)).sort((a, b) => a.ts - b.ts);
    for (const m of rows) {
      const age = Date.now() - m.ts, del = () => call('DELETE', '/isl_sig/' + m.id).catch(() => {});
      if (age > 60000 || m.room !== this.room || m.toPid !== this.pid) { del(); continue; }
      this.lastSig = Date.now();
      let p = this.peers.get(m.fromPid);
      if (!p) { if (age < 15000) continue; del(); continue; }                       // نستنى discover يعرّفنا بالمرسل (الاسم/الشخصية)
      if (m.fromUid !== p.info.uid) { del(); continue; }                              // مرسل مزوّر
      try {
        if (m.kind === 'offer') {
          if (p.haveRemote || p.pc.signalingState !== 'stable') { this.drop(m.fromPid, true); p = this.make(p.info, m.sid); this.peers.set(m.fromPid, p); }   // اتصال جديد من نفس اللاعب: نبدأ نظيف
          p.sid = m.sid; del();
          await p.pc.setRemoteDescription(JSON.parse(m.data)); p.haveRemote = true;
          await p.pc.setLocalDescription(await p.pc.createAnswer()); await this.sig(p, 'answer', JSON.stringify(p.pc.localDescription));
          for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
        } else if (m.kind === 'answer') {
          del(); if (m.sid !== p.sid) continue;
          if (p.pc.signalingState === 'have-local-offer') { await p.pc.setRemoteDescription(JSON.parse(m.data)); p.haveRemote = true; for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); }
        } else if (m.kind === 'ice') {
          if (m.sid !== p.sid) { if (age > 20000) del(); continue; }                // مرشّح سبق الـ offer: ننتظره
          del(); const c = JSON.parse(m.data); if (p.haveRemote) await p.pc.addIceCandidate(c).catch(() => {}); else p.queue.push(c);
        } else del();
      } catch { del(); }
    }
  }

  drop(pid, retry) {
    const p = this.peers.get(pid); if (!p) return; this.peers.delete(pid);
    try { p.pc.onconnectionstatechange = null; p.pc.close(); } catch {} if (p.el) { p.el.srcObject = null; p.el.remove(); }
    if (!retry) this.on.left && this.on.left(pid); else this.on.peer && this.on.peer(pid, p.info, false, 'closed');
  }
  send(m) { const s = JSON.stringify(m); for (const p of this.peers.values()) if (p.ds && p.ds.readyState === 'open') try { p.ds.send(s); } catch {} }
  reliable(m) { const s = JSON.stringify(m); for (const p of this.peers.values()) if (p.dr && p.dr.readyState === 'open') try { p.dr.send(s); } catch {} }
  connectedCount() { let n = 0; for (const p of this.peers.values()) if (p.connected) n++; return n; }

  async leave() {
    this.dead = true; this.timers.forEach(t => { clearTimeout(t); clearInterval(t); });
    for (const pid of [...this.peers.keys()]) this.drop(pid, true);
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    try { this.ac && this.ac.close(); } catch {}
    await call('DELETE', '/isl_peers/' + this.room + '_' + this.pid).catch(() => {});
  }
}
export { finite };

// فحص الاتصال: يجرب Firestore (الإشارات) وSTUN (العنوان العام) وTURN (الريلاي) ويقول النتيجة بالعربي
export async function netDiag(ice = []) {
  const out = [];
  const t0 = Date.now();
  try { await me(); out.push('✅ السيرفر (Firestore) شغال — ' + (Date.now() - t0) + ' مللي'); } catch (e) { out.push('❌ ما قدرت أتصل بسيرفر الإشارات (Firestore): ' + ((e && e.message) || e) + ' — فحص الإنترنت أو القواعد'); }
  if (!window.RTCPeerConnection) { out.push('❌ الجهاز ما بدعم WebRTC'); return out; }
  const run = (servers, ms) => new Promise(res => {
    const types = {}; let pc; try { pc = new RTCPeerConnection({ iceServers: servers }); } catch (e) { return res({ err: String(e) }); }
    pc.createDataChannel('d'); pc.onicecandidate = e => { if (e.candidate) { const m = / typ (\w+)/.exec(e.candidate.candidate); if (m) types[m[1]] = (types[m[1]] || 0) + 1; } else done(); };
    let fin = 0; const done = () => { if (fin) return; fin = 1; try { pc.close(); } catch {} res({ types }); };
    pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => done()); setTimeout(done, ms);
  });
  const a = await run(STUN, 5000);
  if (a.err || !a.types || !a.types.srflx) out.push('⚠️ STUN: ما لقيت عنوانك العام — الشبكة بتحجب UDP، الاتصال المباشر صعب');
  else out.push('✅ STUN شغال (عنوان عام موجود)');
  const b = await run([...ice, ...TURN], 8000);
  if (b.types && b.types.relay) out.push('✅ الريلاي (TURN) شغال — الاتصال بيمشي حتى بين شبكات الجوال');
  else out.push('❌ الريلاي (TURN) ما اشتغل — لو شبكتك وشبكة صاحبك CGNAT (زين/سوداني/MTN) ما بتتصلوا. ضيف TURN خاص من لوحة الأدمن (حقل ICE)');
  return out;
}
