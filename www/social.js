// الملفات الشخصية + الأصدقاء + اللاعبين المتصلين (Firestore عبر REST، نفس هوية الحساب/المجهول)
import { identity, myId } from './cloud.js';
export const idToken = async () => (await identity()).token;
const BASE = 'https://firestore.googleapis.com/v1/projects/last-signal-ba7da/databases/(default)/documents';
const ONLINE_MS = 150000;

const enc = v => (typeof v === 'number' ? { integerValue: String(Math.round(v)) } : { stringValue: String(v) });
const toDoc = o => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) });
const fromDoc = d => {
  const o = { id: String(d.name).split('/').pop() };
  for (const [k, v] of Object.entries(d.fields || {})) o[k] = v.integerValue !== undefined ? +v.integerValue : v.stringValue;
  return o;
};

async function call(method, path, body) {
  const { token } = await identity();
  let r;
  try {
    r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('OFFLINE'); }
  if (r.status === 404) return null;
  if (r.status === 409) throw new Error('EXISTS');
  if (r.status === 401 || r.status === 403) throw new Error('DENIED');
  if (!r.ok) throw new Error('HTTP_' + r.status);
  return r.status === 204 ? {} : r.json();
}

async function query(collection, filters, limit = 30) {
  const f = filters.map(([field, op, value]) => ({ fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }));
  const where = f.length > 1 ? { compositeFilter: { op: 'AND', filters: f } } : f[0];
  const rows = await call('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: collection }], where, limit } });
  return (rows || []).filter(x => x.document).map(x => fromDoc(x.document));
}

const me = async () => { const [{ uid }, pid] = await Promise.all([identity(), myId()]); if (!pid) throw new Error('OFFLINE'); return { uid, pid }; };

/* ---------- الملف الشخصي ---------- */
export async function publishProfile(p) {
  const { uid, pid } = await me();
  const data = { uid, name: String(p.name || 'لاعب').slice(0, 12), bio: String(p.bio || '').slice(0, 60), char: (/^[a-z]{2,10}$/.test(p.char) ? p.char : 'rmox'), lvl: p.lvl | 0, kills: p.kills | 0, msn: p.msn | 0, ver: +(globalThis.__appVer || 0), ts: Date.now() };
  await call('PATCH', '/profiles/' + pid, toDoc(data));
  try { localStorage.ls_pub = '1'; } catch {}
  return pid;
}
// هل صاحبك على نسخة أقدم من اللي عندك؟
export function isOutdated(p) { return (+(p && p.ver) || 0) < (+(globalThis.__appVer) || 0); }
export async function getProfile(pid) { const d = await call('GET', '/profiles/' + encodeURIComponent(pid)); return d ? { ...fromDoc(d), pid } : null; }
export async function searchProfiles(q) {
  q = String(q || '').trim(); if (!q) return [];
  if (/^\d{6}$/.test(q)) { const p = await getProfile(q); return p ? [p] : []; }
  const rows = await query('profiles', [['name', 'GREATER_THAN_OR_EQUAL', q], ['name', 'LESS_THAN_OR_EQUAL', q + '']], 15);
  return rows.map(r => ({ ...r, pid: r.id }));
}

/* ---------- المتصلون الآن ---------- */
// الفرقة: دعوات القائد بتتكتب في وثيقة حضوره (presence) كحقول i_<رقم الصديق>=وقت الدعوة، عشان ما نحتاج قواعد Firestore جديدة.
let party = null;   // { room, invites: { pid: ts } }
export function setParty(p) { party = p; }
export async function beat(name) {
  const { uid, pid } = await me();
  const d = { uid, name: String(name || 'لاعب').slice(0, 12), ts: Date.now() };
  if (party && party.room) {
    d.party = String(party.room); d.pchar = String(party.char || '');
    const now = Date.now();
    for (const [to, t] of Object.entries(party.invites || {})) if (now - t < 120000 && /^\d{6}$/.test(to)) d['i_' + to] = t;
  }
  await call('PATCH', '/presence/' + pid, toDoc(d));
}
// الدعوات الموجّهة لي خلال آخر دقيقتين
export async function myInvites() {
  const pid = await myId(); if (!pid) return [];
  const rows = await query('presence', [['i_' + pid, 'GREATER_THAN_OR_EQUAL', Date.now() - 120000]], 10);
  return rows.filter(r => r.party && Date.now() - r.ts < ONLINE_MS).map(r => ({ pid: r.id, name: r.name, room: r.party, ts: r['i_' + pid] }));
}
// الأصدقاء المتصلين الآن (للدعوة للفرقة)
export async function onlineFriends() {
  const st = await friendsState();
  const on = await Promise.all(st.friends.map(async f => ({ ...f, on: await isOnline(f.pid).catch(() => false) })));
  return on.filter(f => f.on);
}
export async function onlineNow(limit = 40) {
  const rows = await query('presence', [['ts', 'GREATER_THAN_OR_EQUAL', Date.now() - ONLINE_MS]], limit);
  return rows.map(r => ({ ...r, pid: r.id }));
}
/* ---------- جزيرة الأصدقاء: كم لاعب في جزيرة فلان الآن ---------- */
export async function islandPeers(room) {
  const rows = await query('isl_peers', [['room', 'EQUAL', String(room)]], 12);
  return rows.filter(r => Date.now() - r.ts < 20000);
}
/* الجزيرة العامة: غرف pub-1..pub-N (6 لاعبين لكل غرفة) */
export const PUB_MAX = 6, PUB_ROOMS = 10;
export async function publicRooms(prefix = 'pub-') {
  const rows = await query('isl_peers', [['room', 'GREATER_THAN_OR_EQUAL', prefix], ['room', 'LESS_THAN', prefix + '~']], 120);
  const n = {}; for (const r of rows) if (Date.now() - r.ts < 30000) n[r.room] = (n[r.room] || 0) + 1;
  return Array.from({ length: PUB_ROOMS }, (_, i) => ({ room: prefix + (i + 1), n: n[prefix + (i + 1)] || 0 }));
}
export async function isOnline(pid) { const d = await call('GET', '/presence/' + pid); return !!d && Date.now() - +fromDoc(d).ts < ONLINE_MS; }

/* ---------- الأصدقاء ---------- */
export async function sendRequest(to) {
  const { uid, pid } = await me();
  if (to.pid === pid) throw new Error('SELF');
  const mine = await getProfile(pid).catch(() => null);
  const body = toDoc({ fromUid: uid, toUid: to.uid, fromPid: pid, toPid: to.pid, fromName: (mine && mine.name) || localStorage.ls_name || 'لاعب', toName: to.name, status: 'pending', ts: Date.now() });
  await call('PATCH', '/requests/' + pid + '_' + to.pid + '?currentDocument.exists=false', body);
}
export async function friendsState() {
  const { uid, pid } = await me();
  const [out, inc] = await Promise.all([query('requests', [['fromUid', 'EQUAL', uid]], 60), query('requests', [['toUid', 'EQUAL', uid]], 60)]);
  const friends = [], incoming = [], outgoing = [];
  for (const r of out) (r.status === 'accepted' ? friends : outgoing).push({ rid: r.id, pid: r.toPid, name: r.toName });
  for (const r of inc) (r.status === 'accepted' ? friends : incoming).push({ rid: r.id, pid: r.fromPid, name: r.fromName });
  return { me: pid, friends, incoming, outgoing };
}
export async function respond(rid, accept) {
  if (accept) await call('PATCH', '/requests/' + rid + '?updateMask.fieldPaths=status', { fields: { status: { stringValue: 'accepted' } } });
  else await call('DELETE', '/requests/' + rid);
}
export const removeRequest = rid => call('DELETE', '/requests/' + rid);
export const errText = e => ({ OFFLINE: 'ما في إنترنت أو الحساب ما اتجهز', DENIED: 'قاعدة البيانات رافضة — انشر قواعد Firestore الجديدة (FIREBASE.md)', EXISTS: 'الطلب مرسل قبل كده', SELF: 'دا رقمك إنت 🙂' }[e && e.message] || 'حصل خطأ: ' + ((e && e.message) || ''));

export { call, query, toDoc, fromDoc, me };
