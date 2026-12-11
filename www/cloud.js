// حساب اللاعب + حفظ المستوى في Firebase (عبر REST مباشرة: بدون مكتبات، ويشتغل داخل التطبيق)
// مفتاح الويب ده عام بطبيعته؛ الحماية الفعلية من قواعد قاعدة البيانات في Firestore (شوف FIREBASE.md)
const KEY = 'AIzaSyDddmkQnGDjzpv4zsruUHc39SxDmZdtCqc';
const DB = 'https://firestore.googleapis.com/v1/projects/last-signal-ba7da/databases/(default)/documents/players/';
const ID = 'https://identitytoolkit.googleapis.com/v1/accounts:';
const TOKEN = 'https://securetoken.googleapis.com/v1/token?key=' + KEY;
const GOOGLE_CLIENT = '941524643146-8lpkt351rup3pdqao0op00ve1ofo9lhi.apps.googleusercontent.com';
const ls = localStorage;
const read = k => { try { return JSON.parse(ls.getItem(k) || 'null'); } catch { return null; } };

const ERR = {
  EMAIL_EXISTS: 'الإيميل ده مسجّل قبل كده — اضغط «دخول»',
  INVALID_LOGIN_CREDENTIALS: 'الإيميل أو كلمة السر غلط', INVALID_PASSWORD: 'الإيميل أو كلمة السر غلط', EMAIL_NOT_FOUND: 'الإيميل أو كلمة السر غلط',
  INVALID_EMAIL: 'اكتب إيميل صحيح', MISSING_PASSWORD: 'اكتب كلمة السر', WEAK_PASSWORD: 'كلمة السر لازم 6 حروف على الأقل',
  OPERATION_NOT_ALLOWED: 'طريقة الدخول دي ما مفعّلة في Firebase',
  GOOGLE_12501: 'لغيت الدخول بي قوقل', GOOGLE_7: 'ما في إنترنت', GOOGLE_10: 'إعداد قوقل ناقص: تأكد من بصمة SHA-1 في Firebase', NEED_CONFIRM: 'الإيميل ده مسجّل بكلمة سر — ادخل بالإيميل', TOO_MANY_ATTEMPTS_TRY_LATER: 'محاولات كتيرة — جرّب بعدين',
  DENIED: 'قاعدة البيانات رافضة الحفظ — راجع قواعد Firestore', NO_DB: 'قاعدة Firestore لسه ما اتعملت في المشروع', OFFLINE: 'ما في إنترنت — تقدمك محفوظ في الجهاز'
};
export const errText = e => ERR[e && e.message] || ('حصل خطأ: ' + ((e && e.message) || 'غير معروف'));

async function call(url, opt) {
  let r, j;
  try { r = await fetch(url, opt); j = await r.json(); } catch { throw new Error('OFFLINE'); }
  if (!r.ok) {
    const m = (j && j.error && (j.error.message || j.error)) || 'HTTP_' + r.status;
    throw new Error(String(m).split(/\s*:/)[0].trim());
  }
  return j;
}
const post = (url, body) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const user = () => read('ls_auth');
const setAuth = a => a ? ls.setItem('ls_auth', JSON.stringify(a)) : ls.removeItem('ls_auth');
const toAuth = (uid, email, idToken, refresh, secs) => ({ uid, email, idToken, refresh, exp: Date.now() + (secs - 60) * 1000 });

export async function signIn(email, password, isNew) {
  const j = await post(ID + (isNew ? 'signUp' : 'signInWithPassword') + '?key=' + KEY, { email, password, returnSecureToken: true });
  setAuth(toAuth(j.localId, j.email, j.idToken, j.refreshToken, +j.expiresIn));
}
const googlePlugin = () => {
  const c = window.Capacitor;
  if (!c || !c.isNativePlatform || !c.isNativePlatform()) return null;
  return (c.Plugins && c.Plugins.GoogleAuth) || (c.registerPlugin && c.registerPlugin('GoogleAuth')) || null;
};
export const hasGoogle = () => !!googlePlugin();     // زر قوقل يظهر داخل تطبيق الأندرويد بس
export async function signInGoogle() {
  const g = await googlePlugin().signIn({ clientId: GOOGLE_CLIENT });
  const j = await post(ID + 'signInWithIdp?key=' + KEY, {
    postBody: 'id_token=' + encodeURIComponent(g.idToken) + '&providerId=google.com',
    requestUri: 'http://localhost', returnSecureToken: true, returnIdpCredential: true
  });
  if (j.needConfirmation) throw new Error('NEED_CONFIRM');
  setAuth(toAuth(j.localId, j.email, j.idToken, j.refreshToken, +j.expiresIn));
}
export const resetPassword = email => post(ID + 'sendOobCode?key=' + KEY, { requestType: 'PASSWORD_RESET', email });
export const signOut = () => setAuth(null);

async function freshAuth() {
  const a = user(); if (!a) return null;
  if (Date.now() < a.exp) return a;
  try {
    const j = await post(TOKEN, { grant_type: 'refresh_token', refresh_token: a.refresh });
    const n = toAuth(a.uid, a.email, j.id_token, j.refresh_token, +j.expires_in);
    if (!user() || user().uid !== a.uid) return null;
    setAuth(n); return n;
  } catch (e) {
    if (['TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN'].includes(e.message)) setAuth(null);
    throw e;
  }
}

export const authToken = async () => { const a = await freshAuth(); return a && a.idToken; };

/* ---------- مستند اللاعب في Firestore: players/{uid} ---------- */
async function doc(a, data) {
  const opt = { cache: 'no-store', headers: { Authorization: 'Bearer ' + a.idToken } };
  if (data) { opt.method = 'PATCH'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify({ fields: { data: { stringValue: JSON.stringify(data) } } }); }
  let r, j;
  try { r = await fetch(DB + encodeURIComponent(a.uid), opt); j = await r.json(); } catch { throw new Error('OFFLINE'); }
  if (r.ok) { try { return JSON.parse(j.fields.data.stringValue); } catch { return null; } }
  const msg = (j && j.error && j.error.message) || '';
  if (r.status === 404 && /database .*does not exist/i.test(msg)) throw new Error('NO_DB');
  if (r.status === 404 && !data) return null;            // لاعب جديد: لسه ما عنده حفظ
  if (r.status === 401 || r.status === 403) throw new Error('DENIED');
  throw new Error('HTTP_' + r.status);
}

/* ---------- بيانات التقدم ---------- */
const local = () => ({ save: read('ls_save') || null, coins: +ls.getItem('ls_coins') || 0, name: ls.getItem('ls_name') || '', char: ls.getItem('ls_char') || '' });
const snap = d => { const s = d.save || {}; return JSON.stringify([s.kills || 0, s.msn || 0, s.owned || {}, s.ammo || {}, d.coins || 0, d.name || '', d.char || '']); };
const score = d => ((d.save && d.save.kills) || 0) * 10 + ((d.save && d.save.msn) || 0) * 100;
function apply(d) {
  d.save ? ls.setItem('ls_save', JSON.stringify(d.save)) : ls.removeItem('ls_save');
  ls.setItem('ls_coins', d.coins || 0);
  if (d.name) ls.setItem('ls_name', d.name);
  if (d.char) ls.setItem('ls_char', d.char);
}

let busy = null;
// canApply(): هل مسموح نغيّر بيانات الجهاز هسي (ممنوع أثناء اللعب)
export function sync(canApply, onApply) {
  if (!busy) busy = doSync(canApply, onApply).finally(() => busy = null);
  return busy;
}
async function doSync(canApply, onApply) {
  const a = await freshAuth(); if (!a) return 'guest';
  const remote = await doc(a);
  if (!user() || user().uid !== a.uid) return 'guest';
  const owner = ls.getItem('ls_owner'), base = read('ls_base');
  const mine = owner === a.uid, other = !!owner && !mine;
  const me = local(), changed = !mine || !base || base.snap !== snap(me);
  let action;
  if (other) action = remote ? 'down' : 'reset';              // حساب تاني على نفس الجهاز: ما نخلط التقدم
  else if (!remote) action = 'up';
  else if (mine && base && base.t === remote.t) action = changed ? 'up' : 'same';
  else if (mine && !changed) action = 'down';
  else action = score(me) > score(remote) || (mine && score(me) === score(remote)) ? 'up' : 'down';

  const mark = (d, t) => { ls.setItem('ls_owner', a.uid); ls.setItem('ls_base', JSON.stringify({ snap: snap(d), t })); };
  if (action === 'down' || action === 'reset') {
    if (!canApply()) return 'later';
    const d = action === 'down' ? remote : { save: null, coins: 0, name: me.name, char: me.char };
    apply(d); mark(local(), remote ? remote.t : 0); onApply && onApply();
    if (action === 'down') return 'down';
  }
  if (action === 'same') return 'same';
  const d = { ...local(), t: Date.now() };
  await doc(a, d);
  mark(d, d.t); return 'up';
}

/* ---------- معرّف اللاعب (ID) — يشتغل حتى من غير حساب (دخول مجهول صامت) ---------- */
const DOCS = 'https://firestore.googleapis.com/v1/projects/last-signal-ba7da/databases/(default)/documents/';
const anon = () => read('ls_anon_auth');
const setAnonAuth = a => a ? ls.setItem('ls_anon_auth', JSON.stringify(a)) : ls.removeItem('ls_anon_auth');
async function freshAnon() {
  let a = anon();
  if (a && Date.now() < a.exp) return a;
  if (a && a.refresh) {
    try {
      const j = await post(TOKEN, { grant_type: 'refresh_token', refresh_token: a.refresh });
      a = toAuth(a.uid, '', j.id_token, j.refresh_token, +j.expires_in); setAnonAuth(a); return a;
    } catch {}
  }
  const j = await post(ID + 'signUp?key=' + KEY, { returnSecureToken: true });
  a = toAuth(j.localId, '', j.idToken, j.refreshToken, +j.expiresIn); setAnonAuth(a); return a;
}
// identity(): حساب حقيقي لو مسجّل دخول، وإلا هوية مجهولة صامتة خاصة بالجهاز
export async function identity() {
  const u = await freshAuth(); if (u) return { uid: u.uid, token: u.idToken };
  const a = await freshAnon(); return { uid: a.uid, token: a.idToken };
}
const pidMap = () => { try { return JSON.parse(ls.getItem('ls_pid_map') || '{}'); } catch { return {}; } };
async function ensurePid() {
  const { uid, token } = await identity();
  const map = pidMap(); if (map[uid]) return map[uid];
  for (let i = 0; i < 5; i++) {
    const pid = String(100000 + Math.floor(Math.random() * 900000));
    let r;
    try { r = await fetch(DOCS + 'playerIds?documentId=' + pid, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ fields: { uid: { stringValue: uid } } }) }); }
    catch { throw new Error('OFFLINE'); }
    if (r.ok) { map[uid] = pid; ls.setItem('ls_pid_map', JSON.stringify(map)); return pid; }
  }
  throw new Error('PID_FAIL');
}
export async function myId() { try { return await ensurePid(); } catch { return null; } }

/* ---------- شحن عملات من الإدارة (بحث برقم اللاعب) ---------- */
export async function chargeCoins(pid, amount) {
  const t = await authToken(); if (!t) throw new Error('LOGIN');
  const r1 = await fetch(DOCS + 'playerIds/' + pid, { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' });
  if (r1.status === 404) throw new Error('NO_ID');
  if (!r1.ok) throw new Error('HTTP_' + r1.status);
  const j1 = await r1.json(); const uid = j1.fields && j1.fields.uid && j1.fields.uid.stringValue;
  if (!uid) throw new Error('NO_ID');
  let cur = 0;
  const r2 = await fetch(DOCS + 'wallets/' + uid, { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' });
  if (r2.ok) { const j2 = await r2.json(); cur = (j2.fields && j2.fields.pending && +j2.fields.pending.integerValue) || 0; }
  else if (r2.status !== 404) throw new Error('HTTP_' + r2.status);
  const next = cur + amount;
  const r3 = await fetch(DOCS + 'wallets/' + uid, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ fields: { pending: { integerValue: String(next) } } }) });
  if (!r3.ok) throw new Error('HTTP_' + r3.status);
  return next;
}

/* ---------- هدايا الإدارة لكل اللاعبين (collection: gifts) ---------- */
export async function sendGift(g) {
  const t = await authToken(); if (!t) throw new Error('LOGIN');
  const fields = {
    title: { stringValue: String(g.title || 'هدية').slice(0, 40) },
    coins: { integerValue: String(g.coins | 0) },
    vehicles: { stringValue: JSON.stringify(g.vehicles || []) },
    weapons: { stringValue: JSON.stringify(g.weapons || []) },
    ts: { integerValue: String(Date.now()) },
    exp: { integerValue: String(g.days > 0 ? Date.now() + g.days * 86400000 : 0) },
    to: { stringValue: JSON.stringify(g.to || []) },
  };
  const r = await fetch(DOCS + 'gifts?documentId=g' + Date.now(), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('HTTP_' + r.status);
  return true;
}
export async function fetchGifts() {
  const { token } = await identity();
  const r = await fetch(DOCS + 'gifts?pageSize=200', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP_' + r.status);
  const j = await r.json();
  const sv = (f, k) => (f[k] && f[k].stringValue) || '';
  const list = (j.documents || []).map(d => {
    const f = d.fields || {};
    let vehicles = [], weapons = [], to = []; try { vehicles = JSON.parse(sv(f, 'vehicles') || '[]'); weapons = JSON.parse(sv(f, 'weapons') || '[]'); to = JSON.parse(sv(f, 'to') || '[]'); } catch {}
    return { id: d.name.split('/').pop(), title: sv(f, 'title') || 'هدية', coins: +((f.coins && f.coins.integerValue) || 0), vehicles, weapons, to, ts: +((f.ts && f.ts.integerValue) || 0), exp: +((f.exp && f.exp.integerValue) || 0) };
  });
  return list.sort((a, b) => a.ts - b.ts);
}

/* ---------- فحص محفظتي: لو الإدارة شحنت عملات، تنضاف محلياً ---------- */
export async function claimWallet(addCoinsFn, onLog) {
  try {
    const { uid, token } = await identity();
    const r = await fetch(DOCS + 'wallets/' + uid, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const pending = (j.fields && j.fields.pending && +j.fields.pending.integerValue) || 0;
    if (pending > 0) {
      addCoinsFn(pending); onLog && onLog(pending);
      await fetch(DOCS + 'wallets/' + uid, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ fields: { pending: { integerValue: '0' } } }) });
    }
  } catch {}
}
