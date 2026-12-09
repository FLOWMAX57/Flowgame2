// محتوى الإدارة (خلفية اللوبي، الأغاني، أصوات الأسلحة، الإعلان) — يتنشر لكل اللاعبين عبر Firestore
// الملفات بتتقسم لقطع (حد المستند 1MB)، وبتتخزن في الجهاز عشان تشتغل بدون إنترنت
import { authToken } from './cloud.js';
const BASE = 'https://firestore.googleapis.com/v1/projects/last-signal-ba7da/databases/(default)/documents/';
const CHUNK = 700000;
export const LIMITS = { bg: 600 * 1024, music: 4 * 1024 * 1024, sound: 400 * 1024, songs: 8 };
export const SOUNDS = [['pistol', 'مسدس'], ['rifle', 'بندقية'], ['sniper', 'قناصة'], ['knife', 'سكين'], ['reload', 'تعبئة']];
export const ICONS = [['signal', 'الإشارة'], ['red', 'أحمر'], ['gold', 'ذهبي'], ['sand', 'رمل'], ['neon', 'نيون'], ['ice', 'جليد'], ['flow', 'فلو'], ['zain', 'زين']];
const clean = c => ({ icon: ICONS.some(i => i[0] === (c && c.icon)) ? c.icon : 'signal', bg: (c && c.bg) || null, splash: (c && c.splash) || null, music: (c && c.music) || [], sounds: (c && c.sounds) || {}, news: '', ice: Array.isArray(c && c.ice) ? c.ice.filter(x => x && x.urls).slice(0, 4) : [], inbox: ((c && c.inbox) || []).slice(0, 30), coinX: Math.min(3, Math.max(1, +(c && c.coinX) || 1)), zombieX: Math.min(2, Math.max(.5, +(c && c.zombieX) || 1)) });
export let config = (() => { try { return clean(JSON.parse(localStorage.ls_media || 'null')); } catch { return clean(null); } })();
const keep = c => { config = c; try { localStorage.ls_media = JSON.stringify(c); } catch {} };

async function req(path, method = 'GET', value, admin) {
  const opt = { method, cache: 'no-store', headers: {} };
  if (admin) { const t = await authToken(); if (!t) throw new Error('LOGIN'); opt.headers.Authorization = 'Bearer ' + t; }
  if (value !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify({ fields: { d: { stringValue: value } } }); }
  let r; try { r = await fetch(BASE + path, opt); } catch { throw new Error('OFFLINE'); }
  if (r.status === 404 && method === 'GET') return null;
  if (r.status === 401 || r.status === 403) throw new Error('DENIED');
  if (!r.ok) throw new Error('HTTP_' + r.status);
  if (method !== 'GET') return true;
  const j = await r.json(); return j.fields && j.fields.d ? j.fields.d.stringValue : null;
}
export const errText = e => ({ LOGIN: 'سجّل الدخول أولاً', OFFLINE: 'ما في إنترنت', DENIED: 'مرفوض: انشر قواعد Firestore الجديدة، وادخل بي Google بحساب الإدارة', TOO_BIG: 'الملف كبير شديد', BAD_FILE: 'الملف ده ما بيشتغل', FULL: 'وصلت الحد: امسح أغنية أول' }[e.message] || 'حصل خطأ: ' + e.message);

export async function refresh() {
  const s = await req('config/main'); const c = clean(s ? JSON.parse(s) : null);
  const changed = JSON.stringify(c) !== JSON.stringify(config); keep(c); return changed;
}

/* ---------- تخزين الملفات في الجهاز ---------- */
let dbp = null;
const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('ls-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const store = async (mode, fn) => { try { const d = await db(); return await new Promise((ok, no) => { const q = fn(d.transaction('f', mode).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } catch { return undefined; } };
const mem = new Map();
export function blobOf(item) {
  if (!mem.has(item.id)) mem.set(item.id, (async () => {
    let b = await store('readonly', s => s.get(item.id));
    if (!b) {
      let data = '';
      for (let i = 0; i < item.n; i++) { const part = await req('media/' + item.id + '-' + i); if (part === null) throw new Error('BAD_FILE'); data += part; }
      b = await (await fetch('data:' + item.type + ';base64,' + data)).blob();
      await store('readwrite', s => s.put(b, item.id));
    }
    return b;
  })().catch(e => { mem.delete(item.id); throw e; }));
  return mem.get(item.id);
}
const urls = new Map();
export async function urlOf(item) { if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(await blobOf(item))); return urls.get(item.id); }

/* ---------- نشر التغييرات (الإدارة) ---------- */
const toB64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => no(new Error('BAD_FILE')); f.readAsDataURL(blob); });
async function upload(blob, name, onStep) {
  const data = await toB64(blob), id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n = Math.ceil(data.length / CHUNK);
  for (let i = 0; i < n; i++) { onStep && onStep(i + 1, n); await req('media/' + id + '-' + i, 'PATCH', data.slice(i * CHUNK, (i + 1) * CHUNK), true); }
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(blob.type) ? blob.type : 'application/octet-stream';
  await store('readwrite', s => s.put(blob, id));
  return { id, n, type, name: String(name).slice(0, 60) };
}
async function drop(item) { if (!item) return; for (let i = 0; i < item.n; i++) { try { await req('media/' + item.id + '-' + i, 'DELETE', undefined, true); } catch {} } await store('readwrite', s => s.delete(item.id)); }
async function publish(edit) { await refresh(); const c = clean(JSON.parse(JSON.stringify(config))); const old = edit(c); await req('config/main', 'PATCH', JSON.stringify(c), true); keep(c); return old; }

function shrinkImage(file) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('BAD_FILE')); };
    im.onload = () => {
      URL.revokeObjectURL(u);
      let w = Math.min(1600, im.width), q = .86;
      const go = () => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.max(1, Math.round(im.height * w / im.width)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(b => { if (!b) return no(new Error('BAD_FILE')); if (b.size <= LIMITS.bg || w < 500) return ok(b); w *= .82; q = Math.max(.6, q - .06); go(); }, 'image/jpeg', q); };
      go();
    };
    im.src = u;
  });
}
async function checkAudio(file, max) {
  if (file.size > max) throw new Error('TOO_BIG');
  const C = window.AudioContext || window.webkitAudioContext, a = new C();
  try { await a.decodeAudioData(await file.arrayBuffer()); } catch { throw new Error('BAD_FILE'); } finally { a.close(); }
}
export async function setBackground(file, onStep) { const item = file ? await upload(await shrinkImage(file), file.name, onStep) : null; await drop(await publish(c => { const o = c.bg; c.bg = item; return o; })); }
export async function setIcon(name) { if (!ICONS.some(i => i[0] === name)) throw new Error('BAD_ICON'); await publish(c => { c.icon = name; return null; }); }
export async function setSplash(file, onStep) { const item = file ? await upload(await shrinkImage(file), file.name, onStep) : null; await drop(await publish(c => { const o = c.splash; c.splash = item; return o; })); }
export const postInbox = (title, text) => publish(c => { c.inbox.unshift({ id: 'm' + Date.now().toString(36), title: String(title || 'إعلان').slice(0, 60), text: String(text).slice(0, 500), ts: Date.now() }); c.inbox = c.inbox.slice(0, 30); });
export const removeInbox = id => publish(c => { c.inbox = c.inbox.filter(m => m.id !== id); });
export async function addSong(file, onStep) {
  await refresh(); if (config.music.length >= LIMITS.songs) throw new Error('FULL');
  await checkAudio(file, LIMITS.music); const item = await upload(file, file.name.replace(/\.[^.]+$/, ''), onStep); await publish(c => { c.music.push(item); });
}
export async function removeSong(id) { await drop(await publish(c => { const o = c.music.find(s => s.id === id); c.music = c.music.filter(s => s.id !== id); return o; })); }
export async function setSound(key, file, onStep) {
  let item = null; if (file) { await checkAudio(file, LIMITS.sound); item = await upload(file, file.name, onStep); }
  await drop(await publish(c => { const o = c.sounds[key]; if (item) c.sounds[key] = item; else delete c.sounds[key]; return o; }));
}
export const setOptions = o => publish(c => { Object.assign(c, o); });

/* ---------- تشغيل أصوات الأسلحة المخصصة ---------- */
const buffers = new Map();
export function playSound(key, ac, vol) {
  const item = config.sounds[key]; if (!item || !ac) return false;
  const b = buffers.get(item.id);
  if (b === undefined) { buffers.set(item.id, null); blobOf(item).then(x => x.arrayBuffer()).then(x => ac.decodeAudioData(x)).then(x => buffers.set(item.id, x)).catch(() => buffers.delete(item.id)); }
  if (!b) return false;                       // لسه بيتحمّل: نشغّل الصوت الأصلي
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = Math.min(1, vol); s.connect(g); g.connect(ac.destination); s.start(0, 0, 3); return true;
}
export const preloadSounds = ac => Object.keys(config.sounds).forEach(k => playSound(k, ac, 0));

/* ---------- مشغّل الأغاني ---------- */
export const Songs = {
  el: null, i: 0, vol: .5, muted: false, scale: 1, id: null, loading: false,
  has: () => config.music.length > 0,
  apply() { if (this.el) this.el.volume = this.muted ? 0 : Math.max(0, Math.min(1, this.vol * this.scale)); },
  async play() {
    if (!this.has() || this.loading) return;
    if (!this.el) { this.el = new Audio(); this.el.onended = () => { this.i++; this.id = null; this.play(); }; }
    const item = config.music[this.i % config.music.length];
    if (this.id !== item.id) {
      this.loading = true;
      try { this.el.src = await urlOf(item); this.id = item.id; } catch { this.i++; return; } finally { this.loading = false; }
    }
    this.apply(); try { await this.el.play(); } catch {}
  },
  stop() { if (this.el) this.el.pause(); this.id = null; },
  pause() { if (this.el) this.el.pause(); }
};
