// اتصال مباشر بين لاعبي جزيرة الأصدقاء عبر الإنترنت: WebRTC (صوت + بيانات) والإشارات عبر Firestore
import { call, query, toDoc, me } from './social.js';

const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const MAX_PEERS = 5;

export class IslandRTC {
  constructor(o) { Object.assign(this, { room: String(o.room), name: o.name, char: o.char, outfit: o.outfit || {}, ice: o.ice || [], on: o.on || {} }); this.peers = new Map(); this.timers = []; this.dead = false; this.micOn = true; this.pending = new Map(); }

  async join() {
    const { uid, pid } = await me(); this.uid = uid; this.pid = pid;
    await this.mic();
    await this.beat();
    const T = (f, ms) => { const t = setInterval(() => !this.dead && f().catch(() => {}), ms); this.timers.push(t); };
    T(() => this.beat(), 5000); T(() => this.discover(), 2500); T(() => this.pollSig(), 900); T(async () => this.speakTick(), 120);
    this.discover().catch(() => {}); this.pollSig().catch(() => {});
    return pid;
  }

  async mic() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.ac = new (window.AudioContext || window.webkitAudioContext)(); if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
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
    return Promise.resolve();
  }

  async beat() {
    try { await this.beat0(); this.fails = 0; } catch (e) { this.fails = (this.fails || 0) + 1; throw e; }
  }
  async beat0() {
    await call('PATCH', '/isl_peers/' + this.room + '_' + this.pid, toDoc({ room: this.room, pid: this.pid, uid: this.uid, name: this.name, char: this.char, o: JSON.stringify(this.outfit), ts: Date.now() }));
  }

  async discover() {
    const rows = await query('isl_peers', [['room', 'EQUAL', this.room]], 14);
    const fresh = rows.filter(r => r.pid !== this.pid && Date.now() - r.ts < 20000);
    const ids = new Set(fresh.map(r => r.pid));
    for (const r of fresh) {
      let p = this.peers.get(r.pid);
      if (!p) { if (this.peers.size >= MAX_PEERS) continue; p = this.make(r); this.peers.set(r.pid, p); this.on.peer && this.on.peer(r.pid, p.info, false); if (Number(this.pid) > Number(r.pid)) this.offer(p); }
      else if (p.failed && Number(this.pid) > Number(r.pid) && Date.now() - p.failed > 4000) { this.drop(r.pid, true); }
      p.seen = Date.now();
    }
    for (const [pid, p] of this.peers) if (!ids.has(pid) && Date.now() - p.seen > 20000) this.drop(pid);
  }

  make(r) {
    const info = { pid: r.pid, uid: r.uid, name: r.name, char: r.char, o: (() => { try { return JSON.parse(r.o || '{}'); } catch { return {}; } })() };
    const pc = new RTCPeerConnection({ iceServers: [...STUN, ...this.ice] });
    const p = { info, pc, seen: Date.now(), connected: false, queue: [], haveRemote: false };
    if (this.stream) this.stream.getTracks().forEach(t => pc.addTrack(t, this.stream)); else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = e => e.candidate && this.sig(p, 'ice', JSON.stringify(e.candidate)).catch(() => {});
    pc.ontrack = e => {
      if (p.el) return; const st = e.streams[0] || new MediaStream([e.track]);
      const el = document.createElement('audio'); el.autoplay = true; el.playsInline = true; el.srcObject = st; el.style.display = 'none'; document.body.appendChild(el); el.play().catch(() => {}); p.el = el; p.an = this.analyser(st);
    };
    pc.ondatachannel = e => this.chan(p, e.channel);
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') { p.connected = true; p.failed = 0; this.on.peer && this.on.peer(info.pid, info, true); }
      else if (s === 'failed' || s === 'closed') { p.connected = false; p.failed = p.failed || Date.now(); this.on.peer && this.on.peer(info.pid, info, false, s); }
      else if (s === 'disconnected') { p.connected = false; this.on.peer && this.on.peer(info.pid, info, false, s); }
    };
    return p;
  }
  chan(p, ch) {
    ch.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.on.msg && this.on.msg(p.info.pid, m); };
    if (ch.label === 's') p.ds = ch; else p.dr = ch;
    ch.onopen = () => { if (ch.label === 'r') ch.send(JSON.stringify({ t: 'hi' })); };
  }

  async offer(p) {
    this.chan(p, p.pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 })); this.chan(p, p.pc.createDataChannel('r'));
    await p.pc.setLocalDescription(await p.pc.createOffer());
    await this.sig(p, 'offer', JSON.stringify(p.pc.localDescription));
  }
  sig(p, kind, data) {
    return call('PATCH', '/isl_sig/' + this.pid + '_' + p.info.pid + '_' + Date.now() + Math.floor(Math.random() * 999), toDoc({ room: this.room, fromUid: this.uid, toUid: p.info.uid, fromPid: this.pid, toPid: p.info.pid, kind, data, ts: Date.now() }));
  }

  async pollSig() {
    const rows = (await query('isl_sig', [['toUid', 'EQUAL', this.uid]], 60)).sort((a, b) => a.ts - b.ts);
    for (const m of rows) {
      const stale = m.room !== this.room || Date.now() - m.ts > 60000;
      const p = this.peers.get(m.fromPid);
      if (!p && m.kind === 'offer' && !stale && Date.now() - m.ts < 15000) continue;   // ننتظر discover يعرّفنا بيه (الاسم/الشخصية) ثم نرد
      call('DELETE', '/isl_sig/' + m.id).catch(() => {});
      if (stale || !p) continue;
      try {
        if (m.kind === 'offer') {
          if (p.haveRemote && p.pc.signalingState !== 'stable') continue;
          await p.pc.setRemoteDescription(JSON.parse(m.data)); p.haveRemote = true;
          await p.pc.setLocalDescription(await p.pc.createAnswer()); await this.sig(p, 'answer', JSON.stringify(p.pc.localDescription));
          for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
        } else if (m.kind === 'answer') {
          if (p.pc.signalingState === 'have-local-offer') { await p.pc.setRemoteDescription(JSON.parse(m.data)); p.haveRemote = true; for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); }
        } else if (m.kind === 'ice') {
          const c = JSON.parse(m.data); if (p.haveRemote) await p.pc.addIceCandidate(c).catch(() => {}); else p.queue.push(c);
        }
      } catch {}
    }
  }

  drop(pid, retry) {
    const p = this.peers.get(pid); if (!p) return; this.peers.delete(pid);
    try { p.pc.close(); } catch {} if (p.el) { p.el.srcObject = null; p.el.remove(); }
    if (!retry) this.on.left && this.on.left(pid);
  }
  send(m) { const s = JSON.stringify(m); for (const p of this.peers.values()) if (p.ds && p.ds.readyState === 'open') try { p.ds.send(s); } catch {} }
  reliable(m) { const s = JSON.stringify(m); for (const p of this.peers.values()) if (p.dr && p.dr.readyState === 'open') try { p.dr.send(s); } catch {} }
  connectedCount() { let n = 0; for (const p of this.peers.values()) if (p.connected) n++; return n; }

  async leave() {
    this.dead = true; this.timers.forEach(clearInterval);
    for (const pid of [...this.peers.keys()]) this.drop(pid, true);
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    try { this.ac && this.ac.close(); } catch {}
    await call('DELETE', '/isl_peers/' + this.room + '_' + this.pid).catch(() => {});
  }
}
