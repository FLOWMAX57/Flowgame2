// ماب الكلانات: أرض فاضية فيها 500 قطعة. كل كلان يحجز قطعة، يجمعوا خشب وحديد من الغابات والخردة بين القطع،
// ويبنوا (بيت/سور/بوابة/برج/مخزن/علم). المباني محفوظة في Firestore والكل بيشوفها. الحرب: القائد يعلن، والقتال مباشر 30 دقيقة.
// اللاعبين الأحياء بيتشافوا عبر WebRTC (غرفة لكل كلان، أو غرفة حرب مشتركة بين الكلانين، أو غرف عامة للبدون كلان).
import { IslandRTC } from './rtdb.js';
import { call, query, toDoc, fromDoc, me as myIds } from './social.js';

/* ---------------- الخريطة ---------------- */
export const COLS = 25, ROWS = 20, CELL = 40, PLOT = 28, HALF = PLOT / 2, PLOTS = COLS * ROWS;   // 500 قطعة
const MAP_W = COLS * CELL, MAP_H = ROWS * CELL, HUB = { x: 20, z: 0 };
export const plotCenter = i => ({ x: (i % COLS - 12) * CELL, z: ((i / COLS | 0) - 9.5) * CELL });
export function plotAt(x, z) {
  const c = Math.round(x / CELL + 12), r = Math.round(z / CELL + 9.5);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
  const i = r * COLS + c, p = plotCenter(i);
  return Math.abs(x - p.x) <= HALF && Math.abs(z - p.z) <= HALF ? i : -1;
}
const inMap = (x, z) => Math.abs(x) < MAP_W / 2 - 6 && Math.abs(z) < MAP_H / 2 - 6;

/* ---------------- المباني ---------------- */
export const BUILDS = {
  house: { n: 'بيت', ic: '🏠', w: 10, i: 8, sx: 5, sz: 5, hp: 400 },
  wall: { n: 'سور', ic: '🧱', w: 4, i: 2, sx: 6, sz: .7, hp: 300 },
  gate: { n: 'بوابة', ic: '🚪', w: 6, i: 4, sx: 6, sz: .9, hp: 350 },
  tower: { n: 'برج حراسة', ic: '🗼', w: 12, i: 10, sx: 3, sz: 3, hp: 500 },
  watch: { n: 'برج مراقبة', ic: '🔭', w: 8, i: 6, sx: 2, sz: 2, hp: 350 },
  store: { n: 'مخزن', ic: '📦', w: 15, i: 6, sx: 6, sz: 4, hp: 400 },
  clinic: { n: 'عيادة', ic: '⚕️', w: 12, i: 8, sx: 4, sz: 4, hp: 300 },
  trap: { n: 'فخ شائك', ic: '⚠️', w: 4, i: 4, sx: 1.4, sz: 1.4, hp: 120 },
  flag: { n: 'علم الكلان', ic: '🚩', w: 3, i: 2, sx: .6, sz: .6, hp: 100 },
  refin: { n: 'مصفاة حديد', ic: '🏭', w: 10, i: 6, sx: 4, sz: 4, hp: 350 },
  apt: { n: 'عمارة سكنية', ic: '🏢', w: 20, i: 12, sx: 5, sz: 5, hp: 600 },
  barracks: { n: 'ثكنة', ic: '🏕', w: 14, i: 14, sx: 6, sz: 4, hp: 500 },
  factory: { n: 'مصنع ذخيرة', ic: '🏭', w: 12, i: 12, sx: 5, sz: 4, hp: 450 },
  mill: { n: 'منشرة خشب', ic: '🪚', w: 8, i: 4, sx: 4, sz: 4, hp: 350 },
};
const SEASON_MS = 7 * 24 * 3600 * 1000;   // الموسم أسبوع
const MAX_BUILDS = 80, WAR_MS = 30 * 60 * 1000, TOWER_R = 14, CLINIC_R = 6, TRAP_R = 2.4, HIT_R = 2.8, MAX_HP = 100;
// أعلام الكلانات: لوحة واحدة flags.png (16 عمود × 64 بكسل) — Kenney Flag Pack (CC0)
export const FLAGS = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FM FO FR GA GB GB_ENG GB_SCT GB_WLS GD GE GH GI GL GM GN GQ GR GT GU GW GY HK HM HN HR HT HU ID IE IM IN IQ IQ_KR IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MS MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG UN US UY UZ VA VC VE VG VN VU WS YE ZA ZM ZW special_checkered special_skull'.split(' ');
export const FLAG_COLS = 16, FLAG_ROWS = Math.ceil(FLAGS.length / FLAG_COLS);
const FLAG_ORDER = ['SD', 'special_skull', 'special_checkered', ...FLAGS.filter(f => !['SD', 'special_skull', 'special_checkered'].includes(f))];
export const okFlag = f => typeof f === 'string' && FLAGS.includes(f);
export function flagIc(f, s = 22) {
  if (!okFlag(f)) return '';
  const n = FLAGS.indexOf(f);
  return `<i class="cflag" style="width:${s}px;height:${s}px;background-size:${FLAG_COLS * s}px ${FLAG_ROWS * s}px;background-position:-${(n % FLAG_COLS) * s}px -${(n / FLAG_COLS | 0) * s}px"></i>`;
}
export function flagPicker(cur) {
  return `<div class="cflags"><button class="cfb ${cur ? '' : 'on'}" data-flag="" title="بدون علم">🎨</button>${FLAG_ORDER.map(f => `<button class="cfb ${f === cur ? 'on' : ''}" data-flag="${f}">${flagIc(f, 30)}</button>`).join('')}</div>`;
}
export const CLAN_COLORS = ['#e0453a', '#2f8fe0', '#2fbf5a', '#e0b42f', '#9b4ae0', '#e07a2f', '#2fd0c8', '#e04a9b'];
const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

/* ---------------- Firestore ---------------- */
const DOCS = 'projects/last-signal-ba7da/databases/(default)/documents';
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
export const Clan = {
  async mine(uid) { const d = await call('GET', '/clan_members/' + uid); return d ? fromDoc(d) : null; },
  async get(cid) { const d = await call('GET', '/clans/' + cid); return d ? fromDoc(d) : null; },
  async builds(cid) {
    const d = await call('GET', '/clan_builds/' + cid); if (!d) return null;
    const o = fromDoc(d); return { ...o, b: J(o.b, []), bank: { w: 0, i: 0, ...J(o.bank, {}) }, ut: d.updateTime };
  },
  async saveBuilds(cid, o, ut) {
    const doc = toDoc({ name: o.name, tag: o.tag, color: o.color, flag: okFlag(o.flag) ? o.flag : '', b: JSON.stringify(o.b), bank: JSON.stringify(o.bank), lastWar: o.lastWar || '', ts: Date.now() });
    return call('PATCH', '/clan_builds/' + cid + (ut ? '?currentDocument.updateTime=' + encodeURIComponent(ut) : ''), doc);
  },
  async create(uid, pid, myName, name, tag, color, open, flag = '') {
    if (!okFlag(flag)) flag = '';
    for (let k = 0; k < 10; k++) {
      // نفضّل القطع القريبة من الساحة، وبعداك أي قطعة
      const ring = Math.min(9, 2 + k), c = 12 + ((Math.random() * 2 - 1) * ring | 0), r = 9 + ((Math.random() * 2 - 1) * ring * .8 | 0);
      const plot = Math.max(0, Math.min(ROWS - 1, r)) * COLS + Math.max(0, Math.min(COLS - 1, c)), cid = 'p' + plot;
      try { await call('PATCH', '/clans/' + cid + '?currentDocument.exists=false', toDoc({ name, tag, color, flag, leader: uid, lpid: pid, lname: myName, open: open ? '1' : '0', msg: '', ts: Date.now() })); }
      catch (e) { if (/EXISTS|HTTP_400|HTTP_412|DENIED/.test(e.message)) { if (e.message === 'DENIED' && k > 2) throw e; continue; } throw e; }
      await this.join(uid, pid, myName, cid, 'leader');
      await this.saveBuilds(cid, { name, tag, color, flag, b: [['flag', 0, 0, 0, Date.now() % 1e6]], bank: { w: 0, i: 0 } });
      return cid;
    }
    throw new Error('NO_PLOT');
  },
  join(uid, pid, myName, cid, role = 'member') { return call('PATCH', '/clan_members/' + uid, toDoc({ uid, pid, name: myName, clan: cid, role, ts: Date.now() })); },
  leave(uid) { return call('DELETE', '/clan_members/' + uid); },
  // عدد جنود اللاعب (0 لـ 4) محفوظ في وثيقة عضويته؛ بنحفظ الوثيقة كاملة عشان PATCH ما يمسح الحقول
  async setSoldiers(uid, n) { const m = await Clan.mine(uid); if (!m) throw new Error('NOCLAN'); return call('PATCH', '/clan_members/' + uid, toDoc({ ...m, s: n, ts: Date.now() })); },
  async disband(cid, uid) { await call('DELETE', '/clan_builds/' + cid).catch(() => {}); await call('DELETE', '/clans/' + cid).catch(() => {}); await this.leave(uid); },
  setInfo(cid, c) { return call('PATCH', '/clans/' + cid, toDoc(c)); },
  board() { return query('clans', [['open', 'EQUAL', '1']], 40); },
  async find(name) { return query('clans', [['name', 'EQUAL', String(name).trim()]], 10); },
  members(cid) { return query('clan_members', [['clan', 'EQUAL', cid]], 60); },
  // خزنة الكلان: سجل تحويلات (إيداع/سحب/تحويل بين الأعضاء)، الرصيد = الداخل - الخارج
  txs(cid) { return query('clan_tx', [['cid', 'EQUAL', cid]], 300); },
  addTx(cid, from, to, amt, kind) { const id = 'tx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); return call('PATCH', '/clan_tx/' + id, toDoc({ cid, from, to, amt, kind, ts: Date.now() })); },
  async wars(cid) {
    const [a, b] = await Promise.all([query('clan_wars', [['a', 'EQUAL', cid]], 20), query('clan_wars', [['b', 'EQUAL', cid]], 20)]);
    return [...a, ...b].sort((x, y) => y.ts - x.ts);
  },
  // ترتيب الموسم: انتصارات كل كلان في الحروب اللي خلصت هذا الأسبوع
  async season() {
    const start = Math.floor(Date.now() / SEASON_MS) * SEASON_MS, now = Date.now();
    const rows = await query('clan_wars', [['ends', 'GREATER_THAN', start]], 200);
    const wins = new Map();
    for (const w of rows) {
      if (!(w.ends <= now) || w.ka === w.kb) continue;
      const winId = w.ka > w.kb ? w.a : w.b, winName = w.ka > w.kb ? w.an : w.bn;
      const r = wins.get(winId) || { id: winId, name: winName, w: 0 }; r.w++; wins.set(winId, r);
    }
    return { start, end: start + SEASON_MS, table: [...wins.values()].sort((x, y) => y.w - x.w).slice(0, 10) };
  },
  declare(me, them) {
    const id = me.id + '_' + them.id + '_' + Date.now();
    return call('PATCH', '/clan_wars/' + id, toDoc({ a: me.id, b: them.id, an: me.name, bn: them.name, ac: me.color, bc: them.color, ka: 0, kb: 0, ts: Date.now(), ends: Date.now() + WAR_MS })).then(() => id);
  },
  kill(warId, side) {
    return call('POST', ':commit', { writes: [{ transform: { document: DOCS + '/clan_wars/' + warId, fieldTransforms: [{ fieldPath: side, increment: { integerValue: '1' } }] } }] });
  },
};

/* ---------------- المشهد ---------------- */
import { garageHTML, buyVehicle, GARAGE_CSS } from './garage.js';
export function createClans(THREE, o) {
  const { CHARS, buildCharacter, applyOutfit, animateCharacter, setWeapon, ownedModel } = o;
  const root = document.createElement('div'); root.id = 'isl'; root.className = 'cln';
  root.innerHTML = `<canvas></canvas>
  <style>
  ${GARAGE_CSS}
  #isl.cln .vcard{color:#fff}
  #isl.cln .cres{position:absolute;top:calc(54px + env(safe-area-inset-top));right:10px;display:flex;flex-direction:column;gap:5px;align-items:flex-end;direction:rtl;pointer-events:none}
  #isl.cln .cres span{background:rgba(10,12,18,.7);color:#fff;border-radius:14px;padding:4px 10px;font-size:14px;border:1px solid #ffffff22}
  #isl.cln .chp{position:absolute;bottom:calc(166px + env(safe-area-inset-bottom));left:22px;width:130px;height:10px;border-radius:6px;background:#0008;border:1px solid #fff5;overflow:hidden;pointer-events:none}
  #isl.cln .chp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#e0453a,#2fbf5a);transition:width .2s}
  #isl.cln .cwar{position:absolute;top:calc(54px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(120,20,20,.85);color:#fff;border-radius:14px;padding:6px 14px;font-size:13px;direction:rtl;border:1px solid #ff8a8a66;white-space:nowrap}
  #isl.cln .cwar.hidden,#isl.cln .cpanel.hidden,#isl.cln .cghost.hidden{display:none}
  #isl.cln .cpanel{position:absolute;inset:calc(50px + env(safe-area-inset-top)) 8px 8px;margin:auto;max-width:620px;background:rgba(12,14,20,.96);color:#fff;border-radius:16px;border:1px solid #ffffff2a;padding:12px 14px;overflow:auto;direction:rtl;z-index:5;font-size:14px}
  #isl.cln .cpanel h3{margin:0 0 8px;display:flex;justify-content:space-between;align-items:center;font-size:17px}
  #isl.cln .cpanel button{font-family:inherit}
  #isl.cln .cb{padding:9px 14px;border-radius:12px;border:1px solid #ffffff33;background:linear-gradient(#1e8fb8,#126080);color:#fff;font-weight:700;font-size:14px;margin:3px}
  #isl.cln .cb.red{background:linear-gradient(#c3242b,#8a161b)}#isl.cln .cb.gry{background:#ffffff18}#isl.cln .cb:disabled{opacity:.45}
  #isl.cln .crow{display:flex;gap:8px;align-items:center;background:#ffffff0d;border:1px solid #ffffff1a;border-radius:12px;padding:8px 10px;margin:6px 0}
  #isl.cln .crow .tx{flex:1;min-width:0}#isl.cln .crow small{display:block;color:#9aa3b5;font-size:11px}
  #isl.cln .cflag{display:inline-block;vertical-align:middle;background-image:url(flags.png);border-radius:3px;margin-left:6px;image-rendering:auto}
  #isl.cln .cflags{display:flex;flex-wrap:wrap;gap:4px;max-height:150px;overflow-y:auto;padding:4px;background:#0003;border-radius:8px;margin:4px 0}
  #isl.cln .cfb{width:36px;height:36px;padding:2px;border:2px solid transparent;border-radius:6px;background:#fff1;font-size:18px;line-height:1}
  #isl.cln .cfb .cflag{margin:0}
  #isl.cln .cfb.on{border-color:#fff;background:#fff3}
  #isl.cln .cdot{width:14px;height:14px;border-radius:50%;display:inline-block;vertical-align:middle;margin-left:6px;border:1px solid #fff8}
  #isl.cln .cin{width:100%;box-sizing:border-box;padding:9px;border-radius:10px;border:1px solid #ffffff33;background:#ffffff12;color:#fff;font-family:inherit;font-size:14px;margin:4px 0}
  #isl.cln .csub{color:#9aa3b5;font-size:12px;margin:4px 0}
  #isl.cln .cgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
  #isl.cln .cgrid button{padding:10px;border-radius:12px;border:1px solid #ffffff2a;background:#ffffff10;color:#fff;font-family:inherit;text-align:center}
  #isl.cln .cgrid button b{display:block;font-size:22px}#isl.cln .cgrid button small{color:#c9d1e0}
  #isl.cln .cghost{position:absolute;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:8px;direction:rtl}
  #isl.cln .cghost button{padding:11px 16px;border-radius:22px;font-size:15px;font-weight:700;color:#fff;border:1px solid #ffffff55;background:rgba(14,16,22,.85)}
  #isl.cln .cghost .ok{background:linear-gradient(#26a65b,#157a3f)}#isl.cln .cghost .no{background:rgba(120,30,30,.85)}
  #isl.cln .iacts{max-width:74vw;gap:5px;bottom:calc(12px + env(safe-area-inset-bottom))}
  #isl.cln .iacts button{padding:6px 10px;font-size:12px;border-radius:14px;box-shadow:0 2px 8px #0006}
  #isl.cln .cghost{bottom:calc(52px + env(safe-area-inset-bottom))}
  #isl.cln .cghost button{padding:6px 10px;font-size:12px;border-radius:14px}
  </style>
  <div class="itop"><button class="ib" data-a="exit" aria-label="خروج">✕</button><div class="ttl">⚔️ ماب الكلانات</div><button class="ib mic" data-a="mic" aria-label="المايك">🔇</button><button class="ib" data-a="board" aria-label="لوحة الكلانات">📜</button></div>
  <canvas class="imap" width="240" height="240"></canvas>
  <div class="cres"><span class="rw">🪵 0</span><span class="ri">⛓ 0</span><span class="rc"></span></div>
  <div class="cwar hidden"></div>
  <div class="ipeers" style="top:calc(150px + env(safe-area-inset-top))"></div><div class="imsg"></div><div class="ibig hidden"></div>
  <div class="ijoy"><i></i></div><div class="chp"><i></i></div>
  <div class="iacts"></div>
  <div class="cghost hidden"><button class="ok" data-g="ok">✔ ابني</button><button data-g="rot">⟳ لف</button><button class="no" data-g="no">✕</button></div>
  <div class="cpanel hidden"></div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s), cv = $('canvas'), msg = $('.imsg'), bigEl = $('.ibig'), actsEl = $('.iacts'), mapCv = $('.imap'), panel = $('.cpanel'), warEl = $('.cwar');
  const say = (t, ms = 3500) => { msg.textContent = t; msg.style.opacity = t ? 1 : 0; clearTimeout(say.t); if (t && ms) say.t = setTimeout(() => (msg.style.opacity = 0), ms); };
  const big = (t, ms = 1200) => { bigEl.textContent = t; bigEl.classList.toggle('hidden', !t); clearTimeout(big.t); if (t && ms) big.t = setTimeout(() => bigEl.classList.add('hidden'), ms); };

  /* ---- محرك ---- */
  const LOW = o.quality === 'low', SH = !LOW;
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !LOW, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, LOW ? 1 : 1.6));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 400);
  scene.background = new THREE.Color(0x9cc6e4); scene.fog = new THREE.Fog(0x9cc6e4, 70, 260);
  if (SH) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x4a5a3a, 1.05));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.8); scene.add(sun, sun.target);
  if (SH) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 5; c.far = 150; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; }
  const SUN = new THREE.Vector3(.45, .8, .3).normalize();

  /* ---- الأرض: خامة وحدة مرسومة فيها كل القطع ---- */
  {
    const c = document.createElement('canvas'); c.width = 1500; c.height = 1200; const g = c.getContext('2d'), k = c.width / MAP_W;
    g.fillStyle = '#5e8a3e'; g.fillRect(0, 0, c.width, c.height);
    for (let n = 0; n < 2500; n++) { g.fillStyle = Math.random() < .5 ? '#56803a' : '#679446'; g.fillRect(Math.random() * c.width, Math.random() * c.height, 2 + Math.random() * 4, 2 + Math.random() * 4); }
    g.fillStyle = '#a58c62'; for (let r = 0; r <= ROWS; r++) g.fillRect(0, (r * CELL - 2) * k, c.width, 4 * k); for (let q = 0; q <= COLS; q++) g.fillRect((q * CELL - 2) * k, 0, 4 * k, c.height);
    for (let i = 0; i < PLOTS; i++) { const p = plotCenter(i), x = (p.x + MAP_W / 2 - HALF) * k, z = (p.z + MAP_H / 2 - HALF) * k; g.fillStyle = '#7a9a52'; g.fillRect(x, z, PLOT * k, PLOT * k); g.strokeStyle = '#d8d2a8aa'; g.lineWidth = 1; g.setLineDash([3, 3]); g.strokeRect(x, z, PLOT * k, PLOT * k); }
    g.setLineDash([]); g.fillStyle = '#c9b38a'; g.beginPath(); g.arc((HUB.x + MAP_W / 2) * k, (HUB.z + MAP_H / 2) * k, 9 * k, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W, MAP_H), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = SH; scene.add(ground);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W * 3, MAP_H * 3), new THREE.MeshStandardMaterial({ color: 0x4e7434, roughness: 1 }));
    out.rotation.x = -Math.PI / 2; out.position.y = -.05; scene.add(out);
  }
  // حدود الخريطة: جبال/صخور بسيطة عشان ما تحس بالفراغ
  {
    const rg = new THREE.ConeGeometry(14, 22, 16), rm = new THREE.MeshStandardMaterial({ color: 0x7d7b70, flatShading: true, roughness: 1 });
    const pts = []; for (let x = -MAP_W / 2; x <= MAP_W / 2; x += 26) pts.push([x, -MAP_H / 2 - 10], [x, MAP_H / 2 + 10]); for (let z = -MAP_H / 2; z <= MAP_H / 2; z += 26) pts.push([-MAP_W / 2 - 10, z], [MAP_W / 2 + 10, z]);
    const im = new THREE.InstancedMesh(rg, rm, pts.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    pts.forEach(([x, z], n) => { const h = .6 + Math.random() * .8; m4.compose(new THREE.Vector3(x, 22 * h / 2 - 1, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6), s.set(1 + Math.random() * .5, h, 1 + Math.random() * .5)); im.setMatrixAt(n, m4); });
    scene.add(im);
  }

  /* ---- لوحة الإعلانات في الساحة ---- */
  const woodM = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: .85 }), darkWoodM = new THREE.MeshStandardMaterial({ color: 0x4e3320, roughness: .9 });
  const stoneTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#8f8b80'; x.fillRect(0, 0, 1024, 1024); for (let r = 0; r < 8; r++) for (let k = -1; k < 6; k++) { const ox = (r % 2) * 80; const g = 150 + Math.random() * 40 | 0; x.fillStyle = `rgb(${g},${g - 6},${g - 14})`; x.fillRect(k * 170 + ox + 3, r * 128 + 3, 164, 122); x.fillStyle = 'rgba(0,0,0,.12)'; for (let n = 0; n < 6; n++) x.fillRect(k * 170 + ox + Math.random() * 160, r * 128 + Math.random() * 120, 3 + Math.random() * 6, 2); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const stoneM = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xffffff, roughness: .95 }), ironM = new THREE.MeshStandardMaterial({ color: 0x5d6168, roughness: .5, metalness: .6 });
  const roofM = new THREE.MeshStandardMaterial({ color: 0x8e3a2a, roughness: .8 });
  // نسيج إجرائي 2048 مشترك: طوب للحيطان وألواح للخشب. (4K كان بياكل ~64MB لكل نسيج وممكن يوقّف الموبايل، فاخترت 2048)
  const mkTex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'); draw(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const brickTex = mkTex(x => { x.fillStyle = '#a65e3d'; x.fillRect(0, 0, 2048, 2048); for (let r = 0; r < 32; r++) for (let c = -1; c < 16; c++) { const ox = (r % 2) * 64; x.fillStyle = `hsl(${14 + Math.random() * 8},${45 + Math.random() * 15}%,${34 + Math.random() * 10}%)`; x.fillRect(c * 128 + ox + 4, r * 64 + 4, 120, 56); } x.fillStyle = '#d8cfbf'; for (let r = 0; r <= 32; r++) x.fillRect(0, r * 64, 2048, 4); });
  const plankTex = mkTex(x => { x.fillStyle = '#7a5232'; x.fillRect(0, 0, 2048, 2048); for (let p = 0; p < 16; p++) { x.fillStyle = `hsl(25,${35 + Math.random() * 10}%,${26 + Math.random() * 8}%)`; x.fillRect(p * 128, 0, 124, 2048); } x.fillStyle = '#3a2517'; for (let p = 0; p <= 16; p++) x.fillRect(p * 128, 0, 4, 2048); });
  const wallM = new THREE.MeshStandardMaterial({ map: brickTex, roughness: .9 }), plankM = new THREE.MeshStandardMaterial({ map: plankTex, roughness: .85 });
  const trimM = new THREE.MeshStandardMaterial({ color: 0xd9cdb4, roughness: .7 }), glassM = new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0x6b4a10, roughness: .2 });
  function textTex(lines, w = 512, h = 320, bg = '#e9dcc0') {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2a1a'; g.textAlign = 'center'; g.direction = 'rtl';
    lines.forEach(([t, sz], n) => { g.font = 'bold ' + sz + 'px sans-serif'; g.fillText(t, w / 2, 60 + n * (sz + 22)); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  {
    const b = new THREE.Group(); b.position.set(HUB.x, 0, HUB.z);
    for (const sx of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.25, 3.2, .25), darkWoodM); p.position.set(sx, 1.6, 0); b.add(p); }
    const bd = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2, .15), woodM); bd.position.y = 2.1; b.add(bd);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.75), new THREE.MeshStandardMaterial({ map: textTex([['📜 لوحة الكلانات', 54], ['أنشئ كلان أو انضم لواحد', 34], ['واعلن الحروب من هنا', 34]]), roughness: .9 }));
    face.position.set(0, 2.1, .08); b.add(face); const f2 = face.clone(); f2.rotation.y = Math.PI; f2.position.z = -.08; b.add(f2);
    const rf = new THREE.Mesh(new THREE.BoxGeometry(4, .15, .7), roofM); rf.position.y = 3.2; b.add(rf);
    b.traverse(m => { if (m.isMesh) { m.castShadow = SH; } }); scene.add(b);
  }

  /* ---- توسعة أراضي الكلانات: إنارة شوارع + نخيل + ساحة (بئر وكراسي) + منطاد + طيور ---- */
  const decoTicks = [];
  {
    const IX = [], IZ = []; for (let c = 0; c < COLS - 1; c++) IX.push((c - 12) * CELL + CELL / 2); for (let r = 0; r < ROWS - 1; r++) IZ.push((r - 9.5) * CELL + CELL / 2);
    const pts = []; for (const x of IX) for (const z of IZ) pts.push([x, z]);
    const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), dv = new THREE.Vector3(), ds = new THREE.Vector3(), de = new THREE.Euler();
    // أعمدة إنارة
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .11, 4.4, 6), new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: .6, metalness: .5 }), pts.length);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), pts.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, .07, .07), new THREE.MeshStandardMaterial({ color: 0x2f3338, metalness: .5, roughness: .6 }), pts.length);
    pts.forEach(([x, z], i) => { const ox = x + 4.2, oz = z + 4.2; dm.compose(dv.set(ox, 2.2, oz), dq.identity(), ds.set(1, 1, 1)); pole.setMatrixAt(i, dm); dm.compose(dv.set(ox - .55, 4.4, oz), dq.identity(), ds.set(1, 1, 1)); head.setMatrixAt(i, dm); dm.compose(dv.set(ox - .4, 4.4, oz), dq.identity(), ds.set(1, 1, 1)); arm.setMatrixAt(i, dm); });
    pole.castShadow = SH; scene.add(pole, head, arm);
    // نخيل في بعض التقاطعات
    const pal = pts.filter(([x, z], i) => ((i * 2654435761) >>> 0) % 3 === 0 && Math.hypot(x - HUB.x, z - HUB.z) > 8);
    const pt = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .2, 1, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 1 }), pal.length * 6);
    const pf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.8, 2.9).translate(0, 1.45, 0), new THREE.MeshStandardMaterial({ color: 0x2f8a3a, roughness: .8, side: THREE.DoubleSide }), pal.length * 7);
    const P = new THREE.Matrix4(), C = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), Yv = new THREE.Vector3(0, 1, 0), Xv = new THREE.Vector3(1, 0, 0);
    pal.forEach(([x, z], k) => { const sc = .9 + ((k * 7919) % 100) / 250, ry = k * 1.7; P.compose(dv.set(x - 4, 0, z - 4), dq.setFromAxisAngle(Yv, ry), ds.setScalar(sc));
      for (let i = 0; i < 6; i++) { C.compose(dv.set(i * i * .04, .5 + i * .95, 0), qa.setFromEuler(de.set(0, 0, -i * .07)), ds.set(1 - i * .06, 1.05, 1 - i * .06)); dm.copy(P).multiply(C); pt.setMatrixAt(k * 6 + i, dm); }
      for (let j = 0; j < 7; j++) { qa.setFromAxisAngle(Yv, j * .8976 + (k % 5) * .1); qb.setFromAxisAngle(Xv, -1.2 - (j % 3) * .08); qa.multiply(qb); C.compose(dv.set(1, 5.3, 0), qa, ds.set(1, 1, 1)); dm.copy(P).multiply(C); pf.setMatrixAt(k * 7 + j, dm); } });
    pt.castShadow = pf.castShadow = SH; scene.add(pt, pf);
    // الساحة: بئر + كراسي + حوض ورد
    const stoneS = new THREE.MeshStandardMaterial({ color: 0x9a968a, roughness: 1, flatShading: true });
    { const g = new THREE.Group(); g.position.set(HUB.x + 4.4, 0, HUB.z + 4.4);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, .9, 14), stoneS); rim.position.y = .45; g.add(rim);
      const wat = new THREE.Mesh(new THREE.CircleGeometry(.9, 14), new THREE.MeshStandardMaterial({ color: 0x2a78a8, roughness: .1, metalness: .2 })); wat.rotation.x = -Math.PI / 2; wat.position.y = .88; g.add(wat);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.14, 2.2, .14), darkWoodM); p.position.set(s * 1.05, 1.9, 0); g.add(p); }
      const rf = new THREE.Mesh(new THREE.BoxGeometry(2.7, .14, 1.5), roofM); rf.position.y = 3; rf.rotation.z = 0; g.add(rf);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.5, 4), darkWoodM); rope.position.y = 2.2; g.add(rope);
      const bk = new THREE.Mesh(new THREE.CylinderGeometry(.2, .15, .28, 8), woodM); bk.position.y = 1.35; g.add(bk);
      g.traverse(m => { if (m.isMesh) m.castShadow = SH; }); scene.add(g); }
    for (const [dx, dz, ry] of [[-4.6, 4.4, 0], [-4.6, -4.4, Math.PI], [4.6, -4.4, Math.PI]]) { const g = new THREE.Group(); g.position.set(HUB.x + dx, 0, HUB.z + dz); g.rotation.y = ry;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, .1, .55), woodM); seat.position.y = .5; g.add(seat); const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, .55, .08), woodM); back.position.set(0, .85, -.25); g.add(back);
      for (const s of [-.8, .8]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.1, .5, .5), ironM); l.position.set(s, .25, 0); g.add(l); }
      g.traverse(m => { if (m.isMesh) m.castShadow = SH; }); scene.add(g); }
    { const g = new THREE.Group(); g.position.set(HUB.x - 3.2, 0, HUB.z - 3.4); const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, .35, 12), stoneS); bed.position.y = .17; g.add(bed);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(.95, .95, .06, 12), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 })); soil.position.y = .36; g.add(soil);
      for (let i = 0; i < 16; i++) { const a = i * 2.4, r = Math.sqrt(i / 16) * .85, f = new THREE.Mesh(new THREE.SphereGeometry(.1, 6, 5), new THREE.MeshStandardMaterial({ color: [0xe8453a, 0xf2c230, 0xe86aa8, 0xffffff][i % 4], roughness: .8 })); f.position.set(Math.cos(a) * r, .55, Math.sin(a) * r); g.add(f); } scene.add(g); }
    // منطاد فوق الساحة بألوان العلم
    { const g = new THREE.Group(); g.position.set(HUB.x, 36, HUB.z - 16);
      const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); const cols = ['#d21f2f', '#ffffff', '#111111', '#1a8a3a']; for (let i = 0; i < 16; i++) { x.fillStyle = cols[i % 4]; x.fillRect(i * 32, 0, 32, 256); } const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping;
      const env = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 16), new THREE.MeshStandardMaterial({ map: tx, roughness: .8 })); env.scale.y = 1.25; env.position.y = 9; g.add(env);
      const bsk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.8), woodM); bsk.position.y = 0; g.add(bsk);
      for (const [sx, sz] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) { const rp = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 5.4, 4), darkWoodM); rp.position.set(sx * 2.2, 2.9, sz * 2.2); rp.rotation.set(sz * .36, 0, -sx * .36); g.add(rp); }
      const burner = new THREE.PointLight(0xffa040, 4, 12, 2); burner.position.y = 2; g.add(burner);
      scene.add(g); decoTicks.push((dt, t) => { g.position.y = 36 + Math.sin(t * .5) * 1.6; g.rotation.y = t * .06; g.position.x = HUB.x + Math.sin(t * .05) * 14; g.position.z = HUB.z - 16 + Math.cos(t * .05) * 10; burner.intensity = 3.5 + Math.sin(t * 6) * 1; }); }
    // طيور تدور فوق الأراضي
    { const bm = new THREE.MeshBasicMaterial({ color: 0x20232a, side: THREE.DoubleSide }), birds = [];
      for (let i = 0; i < 14; i++) { const gg = new THREE.Group(), wL = new THREE.Group(), wR = new THREE.Group(), w1 = new THREE.Mesh(new THREE.PlaneGeometry(.7, .2), bm), w2 = w1.clone(); w1.position.x = -.35; w2.position.x = .35; wL.add(w1); wR.add(w2); gg.add(wL, wR); gg.scale.setScalar(1.6); scene.add(gg);
        birds.push({ gg, wL, wR, cx: (i % 5 - 2) * 150, cz: ((i * 3) % 4 - 1.5) * 120, r: 40 + (i * 13) % 70, h: 20 + (i * 7) % 24, sp: (.1 + (i % 4) * .04) * (i % 2 ? 1 : -1), ph: i * 1.1 }); }
      decoTicks.push((dt, t) => { for (const b of birds) { const a = b.ph + t * b.sp; b.gg.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(t * .8 + b.ph) * 1.2, b.cz + Math.sin(a) * b.r); b.gg.rotation.y = -a + (b.sp > 0 ? Math.PI : 0); const f = Math.sin(t * 6 + b.ph) * .55; b.wL.rotation.z = f; b.wR.rotation.z = -f; } }); }
  }

  /* ---- موارد: أشجار (خشب) وخردة (حديد) في الممرات بين القطع ---- */
  let seed = 1337; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const nodes = [];
  for (let i = 0; i < PLOTS; i++) {
    const p = plotCenter(i);
    const gapX = p.x + CELL / 2, gapZ = p.z + CELL / 2;
    for (let n = 0; n < 2; n++) nodes.push({ t: 'w', x: gapX + (rnd() - .5) * 7, z: p.z + (rnd() - .5) * 30 });
    nodes.push({ t: 'w', x: p.x + (rnd() - .5) * 30, z: gapZ + (rnd() - .5) * 7 });
    nodes.push({ t: 'i', x: p.x + (rnd() - .5) * 26, z: gapZ + (rnd() - .5) * 6 });
    if (rnd() < .5) nodes.push({ t: 'i', x: gapX + (rnd() - .5) * 6, z: p.z + (rnd() - .5) * 26 });
  }
  for (let n = nodes.length - 1; n >= 0; n--) { const q = nodes[n]; if (!inMap(q.x, q.z) || Math.hypot(q.x - HUB.x, q.z - HUB.z) < 9) nodes.splice(n, 1); }
  for (const q of nodes) { q.max = q.t === 'w' ? 5 : 3; q.left = q.max; q.back = 0; q.s = .8 + rnd() * .5; q.r = rnd() * 6; }
  const trees = nodes.filter(q => q.t === 'w'), scraps = nodes.filter(q => q.t === 'i');
  // تاج الشجرة: كرة مش مخروط، مع تشويش بسيط بالرؤوس عشان ما تبان متماثلة
  const lumpy = (geo, amt) => { const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const k = 1 + (Math.random() - .5) * 2 * amt; pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); } geo.computeVertexNormals(); return geo; };
  const trunkIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22, .32, 2.6, 16), darkWoodM, trees.length);
  const crownIM = new THREE.InstancedMesh(lumpy(new THREE.IcosahedronGeometry(1.8, 2), .14), new THREE.MeshStandardMaterial({ color: 0x2f6b2c, flatShading: true, roughness: .9 }), trees.length);
  const scrapIM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.75, 0), new THREE.MeshStandardMaterial({ color: 0x7b5a44, metalness: .5, roughness: .6, flatShading: true }), scraps.length);
  trunkIM.castShadow = crownIM.castShadow = SH; scene.add(trunkIM, crownIM, scrapIM);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const Qf = new THREE.Quaternion(), Qy = new THREE.Quaternion(), AXV = new THREE.Vector3(), BASE = new THREE.Vector3(), OFF = new THREE.Vector3();
  const fallers = new Set();   // الأشجار اللي لسه بتقع
  function nodeMatrix(q, n) {
    const alive = q.left > 0, k = alive ? q.s * (.65 + .35 * q.left / q.max) : 0.0001;
    if (q.t === 'w') {
      if (!q.fallAt) {   // واقفة
        M4.compose(V.set(q.x, 1.3 * k, q.z), Q.setFromAxisAngle(UP, q.r), SC.set(k, k, k)); trunkIM.setMatrixAt(n, M4);
        M4.compose(V.set(q.x, (2.6 + 1.6) * k, q.z), Q, SC.set(k, k, k)); crownIM.setMatrixAt(n, M4);
      } else {   // وقعت: تميل من قاعدتها بعيد عن اللاعب بنعومة (smoothstep)، وبعدين تفضل منبطحة لحد ما تنبت
        const p = Math.min(1, (performance.now() - q.fallAt) / 1000), e = p * p * (3 - 2 * p), ang = e * Math.PI / 2, ks = q.s;
        AXV.set(q.fz, 0, -q.fx).normalize();          // محور الميلان = UP × اتجاه الوقعة
        Qf.setFromAxisAngle(AXV, ang); Qy.setFromAxisAngle(UP, q.r); Q.copy(Qf).multiply(Qy);
        BASE.set(q.x, .2 * ks * e, q.z);
        M4.compose(OFF.set(0, 1.3 * ks, 0).applyQuaternion(Qf).add(BASE), Q, SC.set(ks, ks, ks)); trunkIM.setMatrixAt(n, M4);
        M4.compose(OFF.set(0, 4.2 * ks, 0).applyQuaternion(Qf).add(BASE), Q, SC.set(ks, ks, ks)); crownIM.setMatrixAt(n, M4);
      }
      trunkIM.instanceMatrix.needsUpdate = crownIM.instanceMatrix.needsUpdate = true;
    } else { M4.compose(V.set(q.x, .35 * k, q.z), Q.setFromAxisAngle(UP, q.r), SC.set(k * 1.3, k * .7, k)); scrapIM.setMatrixAt(n, M4); scrapIM.instanceMatrix.needsUpdate = true; }
  }
  trees.forEach((q, n) => { q.n = n; nodeMatrix(q, n); }); scraps.forEach((q, n) => { q.n = n; nodeMatrix(q, n); });

  /* ---- حالة اللاعب ---- */
  const INV_KEY = 'ls_cln_inv';
  const inv = { w: 0, i: 0, ...J(localStorage[INV_KEY], {}) };
  // أسلحة القتال: كل سلاح ليه مستوى (1-5)، والمستوى بيزوّد الضرر والمدى. الترقية بتكلّف حديد وخشب من مخزونك
  const WEAPONS = { knife: { n: 'سكين', ic: '🔪', dmg: 12, r: 0, unlock: [0, 0] }, axe: { n: 'فأس', ic: '🪓', dmg: 16, r: .4, unlock: [3, 3] }, hammer: { n: 'مطرقة', ic: '🔨', dmg: 22, r: .2, unlock: [5, 2] }, cannon: { n: 'مدفع سليم شاذلي', ic: '💣', dmg: 45, r: .9, unlock: [10, 8] } };
  const WKEY = 'ls_cln_wpn';
  const wpn = { lv: { knife: 1, axe: 0, hammer: 0 }, eq: 'knife', ...J(localStorage[WKEY], {}) };
  const saveWpn = () => { try { localStorage[WKEY] = JSON.stringify(wpn); } catch {} };
  const wDmg = () => { const w = WEAPONS[wpn.eq], l = wpn.lv[wpn.eq] || 1; return Math.round(w.dmg * (1 + .3 * (l - 1))); };
  const wRange = () => { const w = WEAPONS[wpn.eq], l = wpn.lv[wpn.eq] || 1; return w.r + .15 * (l - 1); };
  const wNext = () => { const l = wpn.lv[wpn.eq] || 1; return l >= 5 ? null : [2 * l, 2 * l]; };  // [حديد، خشب]
  function upgradeWeapon() {
    const cur = wpn.eq, lvl = wpn.lv[cur] || 0;
    if (!lvl) { const [ni, nw] = WEAPONS[cur].unlock; if (inv.i < ni || inv.w < nw) return say(`تفتح ${WEAPONS[cur].n} محتاج ${ni} حديد و${nw} خشب`, 2200); inv.i -= ni; inv.w -= nw; wpn.lv[cur] = 1; saveWpn(); saveInv(); return say(`🔓 فتحت ${WEAPONS[cur].n}`, 1600); }
    const c = wNext(); if (!c) return say(`${WEAPONS[cur].n} وصل أعلى مستوى`, 1600);
    if (inv.i < c[0] || inv.w < c[1]) return say(`الترقية محتاجة ${c[0]} حديد و${c[1]} خشب`, 2200);
    inv.i -= c[0]; inv.w -= c[1]; wpn.lv[cur] = lvl + 1; saveWpn(); saveInv();
    say(`⬆️ ${WEAPONS[cur].n} مستوى ${lvl + 1} — ضرر ${wDmg()} ومدى ${wRange().toFixed(2)}+`, 2400);
  }
  function cycleWeapon() {
    const order = Object.keys(WEAPONS).filter(k => wpn.lv[k]);
    const at = order.indexOf(wpn.eq); wpn.eq = order[(at + 1) % order.length]; saveWpn();
    say(`${WEAPONS[wpn.eq].ic} سلاحك: ${WEAPONS[wpn.eq].n} (مستوى ${wpn.lv[wpn.eq]})`, 1600);
  }
  const saveInv = () => { try { localStorage[INV_KEY] = JSON.stringify(inv); } catch {} resUI(); };
  let ids = null, clan = null, clanB = null, war = null, hp = MAX_HP, dead = 0;
  function resUI() {
    $('.rw').textContent = '🪵 ' + inv.w + (clanB ? ' (مخزن الكلان: ' + clanB.bank.w + ')' : '');
    $('.rw').title = 'خشب معاك — ومخزن الكلان';
    $('.ri').textContent = '⛓ ' + inv.i + (clanB ? ' (مخزن الكلان: ' + clanB.bank.i + ')' : '');
    $('.ri').title = 'حديد معاك — ومخزن الكلان';
    $('.rc').innerHTML = clan ? `<i class="cdot" style="background:${esc(clan.color)}"></i>${flagIc(clan.flag, 16)}[${esc(clan.tag)}] ${esc(clan.name)}` : 'بدون كلان — افتح 📜';
    $('.chp i').style.width = Math.max(0, hp) + '%';
  }

  /* ---- شخصيات ---- */
  function sprite(text, color = '#fff') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = 'bold 28px system-ui,Tahoma'; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 42); x.fillStyle = color; x.fillText(text, 128, 42);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, fog: false })); s.scale.set(1.9, .48, 1); s.renderOrder = 10; return s;
  }
  function avatar(char, outfit, name, armed) {
    const a = buildCharacter(THREE, CHARS[char] || CHARS[Object.keys(CHARS)[0]]); try { applyOutfit(a, outfit || {}); } catch {}
    if (armed && typeof setWeapon === 'function') { try { setWeapon(a, 'rifle'); a.userData.war = true; } catch {} }
    a.userData.walkT = 0; setTag(a, name, ''); scene.add(a); return a;
  }
  function setTag(a, name, tag, color) {
    const k = name + '|' + tag + '|' + color; if (a.userData.tagK === k) return; a.userData.tagK = k;
    if (a.userData.nm) { a.remove(a.userData.nm); a.userData.nm.material.map.dispose(); a.userData.nm.material.dispose(); }
    const s = sprite((tag ? '[' + tag + '] ' : '') + name, color || '#fff'); s.position.y = 2.35; a.add(s); a.userData.nm = s;
  }
  const home = () => clan ? plotCenter(+clan.id.slice(1)) : HUB;
  const sp0 = home();
  const me = { x: sp0.x + 2, y: 0, z: sp0.z + 3, ry: Math.PI, vx: 0, vz: 0, v: 0, a: avatar(o.me.char, o.me.outfit, o.me.name), swing: 0 };
  // صعود البرج + المنظار: up.on = فوق البرج، up.scope = وضع المنظار
  const up = { on: false, scope: false, tx: 0, tz: 0 };
  // دخول البيت: inh.on = جوه البيت، inh.sleep = وقت النوم (ثواني)، roomG = غرفة الداخل
  const inh = { on: false, x: 0, z: 0, sleep: 0, roomG: null };
  const scopeEl = document.createElement('div');
  scopeEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:none;background:radial-gradient(circle at 50% 50%,transparent 36%,rgba(0,0,0,.94) 37%)';
  scopeEl.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:90px;height:90px;margin:-45px 0 0 -45px;border-radius:50%;border:2px solid rgba(255,255,255,.55)"></div><div style="position:absolute;left:0;right:0;top:50%;height:1px;background:rgba(255,255,255,.5)"></div><div style="position:absolute;top:0;bottom:0;left:50%;width:1px;background:rgba(255,255,255,.5)"></div>';
  cv.insertAdjacentElement('afterend', scopeEl);   // بعد الكانفس، عشان الـHUD يفضل فوق الفلتر
  const others = new Map();

  /* ---- المباني في المشهد (تتحمّل للقطع القريبة بس) ---- */
  const plots = new Map();   // cid → {g, data, t, cols:[{x,z,hx,hz,gate,own}], towers:[]}
  // تكستشر الأعلام بيتحمّل مرة وحدة؛ كل علم نسخة بتقطع مربعه من اللوحة
  let flagImg = null; const flagWait = [];
  function flagTexture(code, cb) {
    if (!okFlag(code)) return;
    const mk = () => {
      const n = FLAGS.indexOf(code), t = flagImg.clone(), e = .5 / 64;
      t.repeat.set(1 / FLAG_COLS - 2 * e / FLAG_COLS, 1 / FLAG_ROWS - 2 * e / FLAG_ROWS);
      t.offset.set((n % FLAG_COLS + e) / FLAG_COLS, 1 - ((n / FLAG_COLS | 0) + 1 - e) / FLAG_ROWS);
      t.needsUpdate = true; cb(t);
    };
    if (flagImg && flagImg.image) return mk();
    flagWait.push(mk);
    if (!flagImg) {
      flagImg = new THREE.TextureLoader().load('flags.png', () => { flagWait.splice(0).forEach(f => f()); }, undefined, () => { flagWait.length = 0; });
      flagImg.minFilter = THREE.LinearFilter; flagImg.generateMipmaps = false;
      if ('colorSpace' in flagImg && THREE.SRGBColorSpace) flagImg.colorSpace = THREE.SRGBColorSpace;
    }
  }

  // تفاصيل إضافية للمباني: مواد مشتركة تتعمل مرة وحدة
  const DM = {};
  const dm = (k, make) => DM[k] || (DM[k] = make());
  const sandM = () => dm('sand', () => new THREE.MeshStandardMaterial({ color: 0xa8956a, roughness: 1 }));
  const lampM = () => dm('lamp', () => new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0x9a6a20, roughness: .4 }));
  const pipeM = () => dm('pipe', () => new THREE.MeshStandardMaterial({ color: 0x4a4e55, roughness: .45, metalness: .7 }));
  const leafM = () => dm('leaf', () => new THREE.MeshStandardMaterial({ color: 0x3e7a34, roughness: .9 }));
  const stripeA = () => dm('stA', () => new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: .9 }));
  const stripeB = () => dm('stB', () => new THREE.MeshStandardMaterial({ color: 0xf1ebd8, roughness: .9 }));
  // يضيف تفاصيل واقعية لكل نوع مبنى (فوق الجسم الأساسي)
  function addDetails(type, add, g) {
    const cyl = (r1, r2, h, seg = 16) => new THREE.CylinderGeometry(r1, r2, h, seg);
    if (type === 'house') {
      add(new THREE.BoxGeometry(2.2, .12, 1.2), darkWoodM, 0, 2.95 + .05, 3.0).rotation.x = 0;   // سقيفة فوق الباب
      add(new THREE.BoxGeometry(.1, 1.2, .1), trimM, -1.0, 2.1, 3.35); add(new THREE.BoxGeometry(.1, 1.2, .1), trimM, 1.0, 2.1, 3.35);
      add(new THREE.BoxGeometry(.2, .2, .2), lampM(), -1.05, 1.9, 2.75); add(new THREE.BoxGeometry(.2, .2, .2), lampM(), 1.05, 1.9, 2.75);
      for (const x of [-1.65, 1.65]) add(new THREE.BoxGeometry(1.1, .18, .3), dm('pot', () => new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: .9 })), x, .9, 2.7);
      for (const x of [-1.65, 1.65]) add(new THREE.BoxGeometry(1.0, .22, .26), leafM(), x, .95, 2.72);   // نباتات الشبابيك
      add(new THREE.BoxGeometry(.9, .2, .9), stoneM, 0, 5.85, -1.1);   // غطا المدخنة
    } else if (type === 'wall') {
      add(new THREE.BoxGeometry(6.3, .4, 1.0), stoneM, 0, .2, 0);   // قاعدة حجر
      for (let x = -2.7; x <= 2.71; x += .9) add(new THREE.BoxGeometry(.5, .45, .8), stoneM, x, 2.85, 0);   // شرفات (مسنّنات)
      add(new THREE.BoxGeometry(5.8, .12, .5), plankM, 0, 2.3, -.42);   // ممشى خشب من جوا
      for (const x of [-2.9, 2.9]) add(new THREE.BoxGeometry(.5, 2.9, 1.05), stoneM, x, 1.45, 0);   // دعامات أطراف
    } else if (type === 'gate') {
      add(new THREE.BoxGeometry(6.3, .35, 1.1), stoneM, 0, .18, 0);
      for (const x of [-2.25, 2.25]) for (let k = -1; k <= 1; k++) add(new THREE.BoxGeometry(.35, .4, .95), stoneM, x + k * .5, 3.55 + (k === 0 ? .25 : 0), 0);   // مسنّنات البرجين
      add(new THREE.BoxGeometry(2.8, .3, .9), darkWoodM, 0, 2.7, 0);   // عتبة بوابة خشب
      for (let x = -1.2; x <= 1.21; x += .6) add(new THREE.BoxGeometry(.08, 2.8, .1), ironM, x, 1.5, .1);   // قضبان الحديد
      for (const y of [.8, 1.8, 2.5]) add(new THREE.BoxGeometry(2.6, .07, .12), ironM, 0, y, .1);
      add(new THREE.CylinderGeometry(.09, .09, .3, 8), ironM, -1.45, 2.3, .55).rotation.x = Math.PI / 2;   // مفصلات
      add(new THREE.CylinderGeometry(.09, .09, .3, 8), ironM, 1.45, 2.3, .55).rotation.x = Math.PI / 2;
    } else if (type === 'tower') {
      add(cyl(1.5, 1.7, 3.2, 20), stoneM, 0, 1.6, 0);   // قاعدة حجر دائرية
      add(new THREE.BoxGeometry(3.7, .15, 3.7), plankM, 0, 7.12, 0);
      for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) add(new THREE.BoxGeometry(.12, 1.0, .12), darkWoodM, x, 7.65, z);   // حواجز
      for (const z of [-1.7, 1.7]) add(new THREE.BoxGeometry(3.7, .1, .1), darkWoodM, 0, 8.15, z);
      for (const x of [-1.7, 1.7]) add(new THREE.BoxGeometry(.1, .1, 3.7), darkWoodM, x, 8.15, 0);
      for (const y of [4.2, 5.3, 6.4]) { add(new THREE.BoxGeometry(.08, .08, .3), darkWoodM, 2.1, y, 1.5); }   // سلم
      add(new THREE.BoxGeometry(.07, 3.0, .07), darkWoodM, 1.95, 4.5, 1.5); add(new THREE.BoxGeometry(.07, 3.0, .07), darkWoodM, 2.25, 4.5, 1.5);
      add(new THREE.CylinderGeometry(.04, .04, 1.2, 6), ironM, 0, 9.9, 0);   // عمود العلم
    } else if (type === 'watch') {
      // برج مراقبة نحيف: أربع أعمدة، منصة، سور، ولمبة حمرا فوق
      for (const [x, z] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) add(new THREE.BoxGeometry(.18, 5.2, .18), darkWoodM, x, 2.6, z);
      add(new THREE.BoxGeometry(1.9, .15, 1.9), woodM, 0, 5.2, 0);
      for (const [x, z] of [[-.9, -.9], [.9, -.9], [-.9, .9], [.9, .9]]) add(new THREE.BoxGeometry(.08, .8, .08), darkWoodM, x, 5.6, z);
      add(new THREE.BoxGeometry(1.9, .08, .08), darkWoodM, 0, 6, -.9); add(new THREE.BoxGeometry(1.9, .08, .08), darkWoodM, 0, 6, .9);
      add(new THREE.SphereGeometry(.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3030 }), 0, 6.2, 0);
    } else if (type === 'store') {
      for (const [x, z] of [[-2.9, -1.9], [2.9, -1.9], [-2.9, 1.9], [2.9, 1.9]]) add(new THREE.BoxGeometry(.25, 3.2, .25), darkWoodM, x, 1.6, z);   // أعمدة خشب
      for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(.9, .6, .08), k % 2 ? stripeB() : stripeA(), -2.6 + k * .9 + .45 - .45, 3.25, 2.25).rotation.y = 0;   // شراع مخطط
      add(new THREE.BoxGeometry(3.4, .5, .1), trimM, 0, 3.7, 2.05);   // لوحة اسم
      add(new THREE.BoxGeometry(2.9, .22, .06), dm('neon', () => new THREE.MeshStandardMaterial({ color: 0xff4a3a, emissive: 0xff3020, emissiveIntensity: 1.6 })), 0, 3.95, 2.12);   // نيون
      for (const x of [-1.1, 1.1]) add(new THREE.BoxGeometry(.5, .75, .04), dm('poster', () => new THREE.MeshStandardMaterial({ color: 0xe8c04a, roughness: .8 })), x, 1.35, 2.06);   // بوسترات
      add(new THREE.BoxGeometry(1.4, .9, .1), darkWoodM, -1.6, 1.6, 2.02); add(new THREE.BoxGeometry(1.4, .9, .1), glassM, -1.6, 1.6, 2.04);   // شباك عرض
      add(new THREE.BoxGeometry(1.1, .12, .8), darkWoodM, 1.6, .6, 2.45);   // طاولة بضاعة
      for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(.3, .25, .3), sandM(), 1.2 + k * .4, .85, 2.45);
    } else if (type === 'clinic') {
      add(new THREE.BoxGeometry(4.0, .3, 1.4), new THREE.MeshStandardMaterial({ color: 0xc9c9c2, roughness: .9 }), 0, .15, 2.0);   // درجة
      for (const x of [-1.2, 1.2]) add(new THREE.BoxGeometry(.8, .6, .08), glassM, x, 1.5, 1.85);   // شباك
      add(new THREE.BoxGeometry(3.7, .1, .1), trimM, 0, 2.6, 1.9);   // إفريز
      add(new THREE.BoxGeometry(1.4, .5, .06), dm('greenL', () => new THREE.MeshStandardMaterial({ color: 0x3fd18a, emissive: 0x1f8a55, emissiveIntensity: 1.2 })), 0, 3.05, 1.92);   // لافتة صليب خضراء
    } else if (type === 'apt') {
      for (let f = 0; f < 3; f++) add(new THREE.BoxGeometry(4.2, .12, .6), ironM, 0, 1.9 + f * 2.2, 2.9);   // بلكونات
      for (let f = 0; f < 3; f++) for (const sx of [-1.1, 1.1]) add(new THREE.BoxGeometry(.7, .5, .2), dm('ac', () => new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: .6 })), sx, 2.6 + f * 2.2, 2.55);   // مكيفات
      add(new THREE.BoxGeometry(1.2, 2.2, .1), darkWoodM, 0, 1.1, 2.33);   // باب المدخل
      add(new THREE.BoxGeometry(3.6, .25, .05), dm('neon2', () => new THREE.MeshStandardMaterial({ color: 0x4ad6ff, emissive: 0x2a9ad0, emissiveIntensity: 1.4 })), 0, 6.6, 2.35);   // لافتة نيون للعمارة
      for (const y of [1.9, 4.1, 6.3]) for (const x of [-1.6, 1.6]) add(new THREE.BoxGeometry(.9, 1.0, .05), lampM(), x, y, 2.33);   // شبابيك مضاءة
    } else if (type === 'barracks') {
      for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(.7, .35, .35), sandM(), -2.1 + (k % 2) * .7, .2 + (k >> 1) * .35, 2.2);   // أكياس رمل
      add(new THREE.BoxGeometry(5.9, .12, 3.5), darkWoodM, 0, .08, 0);
      for (const x of [-2.6, 2.6]) add(new THREE.BoxGeometry(.2, 2.6, .2), darkWoodM, x, 1.3, 1.9);   // أعمدة الحافة
    } else if (type === 'factory') {
      for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(.9, .9, .08), glassM, -1.6 + k * 1.6, 2.1, 1.93);   // شبابيك
      add(new THREE.CylinderGeometry(.08, .08, 4.2, 8), pipeM(), 0, 2.0, 2.05).rotation.z = Math.PI / 2;   // أنابيب
      add(new THREE.CylinderGeometry(.08, .08, 4.2, 8), pipeM(), -2.6, 2.4, 0).rotation.x = Math.PI / 2;
      add(new THREE.BoxGeometry(2.0, .12, .9), ironM, 0, .2, 2.5);   // رصيف تحميل
    } else if (type === 'refin') {
      add(cyl(.4, .4, 2.3, 14), pipeM(), -1.1, 1.6, 1.1);   // خزان جانبي
      add(new THREE.CylinderGeometry(.06, .06, 2.0, 8), pipeM(), 0, 2.85, 1.72).rotation.z = Math.PI / 2;
      add(new THREE.BoxGeometry(.9, .1, .9), ironM, -1.1, 2.8, 1.1);
      for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(.5, .45, .5), dm('ingot', () => new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: .7, roughness: .4 })), -.6 + k * .5, .25, 2.4);   // سبائك حديد
    } else if (type === 'mill') {
      add(new THREE.BoxGeometry(1.6, .9, 1.4), dm('sacks', () => new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 1 })), 2.6, .45, 1.8);   // أكياس دقيق
      add(new THREE.BoxGeometry(.6, .6, .6), darkWoodM, -2.4, .3, 2.2);   // أخشاب مكومة
      add(new THREE.BoxGeometry(.6, .6, .6), darkWoodM, -2.4, .3, 1.4);
    } else if (type === 'flag') {
      add(cyl(.22, .24, .25, 14), stoneM, 0, .12, 0);   // قاعدة حجر للعلم
    }
  }
  function buildMesh(type, color, flag) {
    const g = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = SH; m.receiveShadow = SH; g.add(m); return m; };
    const cm = new THREE.MeshStandardMaterial({ color: new THREE.Color(color || '#888'), roughness: .8 });
    if (type === 'house') {
      // جسم البيت: طوب من تحت وألواح فوق، مع إفريز وقاعدة
      add(new THREE.BoxGeometry(5, 2.2, 5), wallM, 0, 1.1, 0);
      add(new THREE.BoxGeometry(5.3, .3, 5.3), trimM, 0, 2.3, 0);
      add(new THREE.BoxGeometry(4.8, 1.2, 4.8), plankM, 0, 2.95, 0);
      add(new THREE.BoxGeometry(5.5, .18, 5.5), darkWoodM, 0, 0.1, 0);
      // سقف جملون (مثلث) من لوحين مايلين
      const rf = new THREE.BoxGeometry(3.5, .22, 6.2);
      const r1 = add(rf, roofM, -1.35, 4.35, 0); r1.rotation.z = 0.7;
      const r2 = add(rf, roofM, 1.35, 4.35, 0); r2.rotation.z = -0.7;
      add(new THREE.BoxGeometry(.25, .45, 6.2), trimM, 0, 5.35, 0);
      // مدخنة
      add(new THREE.BoxGeometry(.6, 1.4, .6), stoneM, 1.5, 5.2, -1.1);
      // باب بإطار + درجة
      add(new THREE.BoxGeometry(1.5, 2.2, .12), darkWoodM, 0, 1.15, 2.53);
      add(new THREE.BoxGeometry(1.7, .15, .16), trimM, 0, 2.3, 2.55); add(new THREE.BoxGeometry(.15, 2.3, .16), trimM, -0.8, 1.15, 2.55); add(new THREE.BoxGeometry(.15, 2.3, .16), trimM, 0.8, 1.15, 2.55);
      add(new THREE.BoxGeometry(1.9, .15, .7), stoneM, 0, .08, 2.9);
      // شبابيك بإطار على الواجهة وعلى الجنبين
      for (const [x, y, z, ry] of [[-1.65, 1.5, 2.52, 0], [1.65, 1.5, 2.52, 0], [2.52, 1.5, 1.2, Math.PI / 2], [-2.52, 1.5, -1.2, Math.PI / 2]]) {
        const w = add(new THREE.BoxGeometry(.95, .95, .06), glassM, x, y, z); w.rotation.y = ry;
        const f = add(new THREE.BoxGeometry(1.1, 1.1, .05), trimM, x, y, z - (z > 0 ? 0.02 : 0)); f.rotation.y = ry;
      }
    } else if (type === 'wall') { add(new THREE.BoxGeometry(6, 2.6, .7), stoneM, 0, 1.3, 0); for (let x = -2.5; x <= 2.5; x += 1.25) add(new THREE.BoxGeometry(.6, .5, .75), stoneM, x, 2.85, 0); }
    else if (type === 'gate') {
      add(new THREE.BoxGeometry(1.5, 3.4, .9), stoneM, -2.25, 1.7, 0); add(new THREE.BoxGeometry(1.5, 3.4, .9), stoneM, 2.25, 1.7, 0);
      add(new THREE.BoxGeometry(6, .7, .9), stoneM, 0, 3.75, 0); const d = add(new THREE.BoxGeometry(3, 2.9, .15), ironM, 0, 1.45, 0); d.material = ironM; add(new THREE.BoxGeometry(3, .35, .2), cm, 0, 3.2, .4);
    } else if (type === 'tower') {
      for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) add(new THREE.BoxGeometry(.35, 7, .35), darkWoodM, x, 3.5, z);
      add(new THREE.BoxGeometry(3.4, .3, 3.4), woodM, 0, 7, 0); add(new THREE.BoxGeometry(3.4, .9, .15), woodM, 0, 7.6, 1.65); add(new THREE.BoxGeometry(3.4, .9, .15), woodM, 0, 7.6, -1.65);
      const r = add(new THREE.ConeGeometry(2.6, 1.8, 4), cm, 0, 9, 0); r.rotation.y = Math.PI / 4;
    } else if (type === 'store') {
      add(new THREE.BoxGeometry(6, 3.2, 4), woodM, 0, 1.6, 0); const r = add(new THREE.CylinderGeometry(2.1, 2.1, 6.1, 28, 1, false, 0, Math.PI), roofM, 0, 3.2, 0); r.rotation.z = Math.PI / 2; r.rotation.y = Math.PI / 2;
      add(new THREE.BoxGeometry(2.2, 2.4, .1), darkWoodM, 0, 1.2, 2.02); add(new THREE.BoxGeometry(.6, .6, .6), woodM, 2.4, .3, 2.4); add(new THREE.BoxGeometry(.6, .6, .6), woodM, -2.4, .3, 2.4);
    } else if (type === 'refin') {
      const steel = new THREE.MeshStandardMaterial({ color: 0x6b6f76, roughness: .5, metalness: .6 });
      add(new THREE.BoxGeometry(3.4, 2.6, 3.4), steel, 0, 1.3, 0);
      add(new THREE.CylinderGeometry(.35, .45, 3.6, 12), steel, 1.1, 3.3, -1.1);
      add(new THREE.BoxGeometry(3.6, .18, 3.6), darkWoodM, 0, 2.7, 0);
      add(new THREE.BoxGeometry(1.2, .9, .08), new THREE.MeshStandardMaterial({ color: 0xe0453a, emissive: 0x551a14 }), 0, .9, 1.72);
    } else if (type === 'mill') {
      add(new THREE.BoxGeometry(3.6, 2.2, 3.6), woodM, 0, 1.1, 0);
      const r = add(new THREE.BoxGeometry(3.8, .25, 3.8), roofM, 0, 2.3, 0);
      const blade = add(new THREE.CylinderGeometry(1.5, 1.5, .08, 20), new THREE.MeshStandardMaterial({ color: 0xb8b8b0, metalness: .5, roughness: .4 }), 0, 1.4, 2.0);
      blade.rotation.x = Math.PI / 2;
    } else if (type === 'apt') {
      const brick = new THREE.MeshStandardMaterial({ color: 0xb9a48a, roughness: .9 }), glass = new THREE.MeshStandardMaterial({ color: 0x27415c, roughness: .3, metalness: .2 });
      add(new THREE.BoxGeometry(4.6, 7.2, 4.6), brick, 0, 3.6, 0);
      for (let f = 0; f < 3; f++) for (const sx of [-1.1, 1.1]) add(new THREE.BoxGeometry(.9, .9, .06), glass, sx, 1.2 + f * 2.2, 2.33);
      add(new THREE.BoxGeometry(4.9, .22, 4.9), roofM, 0, 7.3, 0);
    } else if (type === 'barracks') {
      const canvas = new THREE.MeshStandardMaterial({ color: 0x5b6b3a, roughness: 1 });
      add(new THREE.BoxGeometry(5.8, 2, 3.4), woodM, 0, 1, 0);
      const r = add(new THREE.CylinderGeometry(1.7, 1.7, 5.8, 16, 1, false, 0, Math.PI), canvas, 0, 2, 0); r.rotation.z = Math.PI / 2; r.rotation.y = Math.PI / 2;
      add(new THREE.CylinderGeometry(.04, .04, 2.2, 6), darkWoodM, 2.4, 3.4, 1.4);
      add(new THREE.BoxGeometry(.9, .55, .02), new THREE.MeshStandardMaterial({ color: 0x2e8b3e }), 2.9, 4.2, 1.4);
    } else if (type === 'factory') {
      const steel = new THREE.MeshStandardMaterial({ color: 0x5d6168, roughness: .6, metalness: .5 });
      add(new THREE.BoxGeometry(4.8, 3, 3.8), steel, 0, 1.5, 0);
      for (const cx of [-1.2, 1.2]) add(new THREE.CylinderGeometry(.3, .4, 3.8, 10), steel, cx, 4.4, -1);
      add(new THREE.BoxGeometry(4.9, .18, 3.9), darkWoodM, 0, 3.1, 0);
      add(new THREE.BoxGeometry(1.4, .9, .08), new THREE.MeshStandardMaterial({ color: 0xe0a13a, emissive: 0x4a300a }), 0, .9, 1.92);
    } else if (type === 'clinic') {
      add(new THREE.BoxGeometry(3.6, 2.4, 3.6), new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: .7 }), 0, 1.2, 0);
      const r = add(new THREE.BoxGeometry(3.9, .25, 3.9), roofM, 0, 2.5, 0);
      add(new THREE.BoxGeometry(1.1, 1.1, .08), new THREE.MeshStandardMaterial({ color: 0xe0453a }), 0, 1.5, 1.82);
      add(new THREE.BoxGeometry(.3, .9, .1), new THREE.MeshStandardMaterial({ color: 0xffffff }), 0, 1.5, 1.87);
      add(new THREE.BoxGeometry(.9, .3, .1), new THREE.MeshStandardMaterial({ color: 0xffffff }), 0, 1.5, 1.87);
    } else if (type === 'trap') {
      add(new THREE.CylinderGeometry(.7, .75, .12, 24), darkWoodM, 0, .06, 0);
      for (let n = 0; n < 6; n++) { const a = n / 6 * Math.PI * 2; add(new THREE.ConeGeometry(.08, .4, 10), ironM, Math.cos(a) * .4, .25, Math.sin(a) * .4); }
      add(new THREE.ConeGeometry(.1, .5, 5), ironM, 0, .3, 0);
    } else if (type === 'flag') {
      add(new THREE.CylinderGeometry(.08, .1, 6, 16), ironM, 0, 3, 0);
      const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color(color || '#888'), side: THREE.DoubleSide, roughness: .9 });
      const f = add(new THREE.PlaneGeometry(okFlag(flag) ? 1.7 : 2, okFlag(flag) ? 1.5 : 1.2, 6, 1), fm, okFlag(flag) ? .85 : 1, 5.3, 0); g.userData.cloth = f;
      flagTexture(flag, t => { fm.map = t; fm.color.set(0xffffff); fm.needsUpdate = true; });
    }
    addDetails(type, add, g);
    return g;
  }
  // صندوق تصادم محاذي للمحاور (الدوران مضاعفات 90°)
  const footprint = (type, x, z, r) => { const d = BUILDS[type], q = (r | 0) % 2; return { x, z, hx: (q ? d.sz : d.sx) / 2, hz: (q ? d.sx : d.sz) / 2, gate: type === 'gate' }; };
  function renderPlot(cid, data) {
    const old = plots.get(cid); if (old && old.g) { scene.remove(old.g); old.g.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
    const i = +cid.slice(1), c = plotCenter(i), g = new THREE.Group(); g.position.set(c.x, 0, c.z);
    const rec = { g, data, t: performance.now(), cols: [], towers: [], houses: [], proc: [], cloths: [], stores: [], clinics: [], traps: [], cars: [] };
    if (data) {
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(PLOT, PLOT), new THREE.MeshBasicMaterial({ color: new THREE.Color(data.color || '#888'), transparent: true, opacity: .16, depthWrite: false }));
      tint.rotation.x = -Math.PI / 2; tint.position.y = .03; g.add(tint);
      const tg = sprite('[' + (data.tag || '') + '] ' + (data.name || ''), data.color || '#fff'); tg.scale.set(5, 1.25, 1); tg.position.set(0, 8.5, 0); g.add(tg);
      for (const [type, bx, bz, r, ex] of data.b || []) {
        if (type === 'car') {   // عربية لاعب من المعرض: برا السور، وكل اللاعبين بيشوفوها
          const mid = String(ex || '').split('|')[1];
          const cm = (ownedModel && ownedModel(mid)) || simpleCar(THREE, mid);
          if (cm) { cm.position.set(bx, 0, bz); g.add(cm); rec.cars.push({ x: c.x + bx, z: c.z + bz, m: cm }); }
          continue;
        }
        if (!BUILDS[type]) continue; const m = buildMesh(type, data.color, data.flag); m.position.set(bx, 0, bz); m.rotation.y = (r | 0) * Math.PI / 2; g.add(m);
        const f = footprint(type, c.x + bx, c.z + bz, r); if (type !== 'flag') rec.cols.push(f);
        if (type === 'house') rec.houses.push({ x: c.x + bx, z: c.z + bz });
        if (type === 'refin' || type === 'mill' || type === 'factory') rec.proc.push({ t: type, x: c.x + bx, z: c.z + bz });
        if (type === 'tower') rec.towers.push({ x: c.x + bx, z: c.z + bz }); if (type === 'store') rec.stores.push({ x: c.x + bx, z: c.z + bz });
        if (type === 'clinic') rec.clinics.push({ x: c.x + bx, z: c.z + bz }); if (type === 'trap') rec.traps.push({ x: c.x + bx, z: c.z + bz, cd: 0 });
        if (m.userData.cloth) rec.cloths.push(m.userData.cloth);
      }
    }
    scene.add(g); plots.set(cid, rec); return rec;
  }
  let loading = 0;
  async function refreshNear(force) {
    if (loading > 2) return;
    const R = 75, now = performance.now(), want = [];
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      const i = r * COLS + q, c = plotCenter(i), d = Math.hypot(c.x - me.x, c.z - me.z), cid = 'p' + i, rec = plots.get(cid);
      if (d > 150 && rec) { scene.remove(rec.g); plots.delete(cid); continue; }
      if (d < R && (!rec || now - rec.t > 90000 || (force && cid === force))) want.push([d, cid]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, cid] of want.slice(0, 3)) {
      loading++; const ph = plots.get(cid) || { t: now, g: null, cols: [], towers: [], houses: [], proc: [], cloths: [], stores: [], clinics: [], traps: [] }; ph.t = now; plots.set(cid, ph);
      Clan.builds(cid).then(d => { renderPlot(cid, d); if (clan && cid === clan.id) { clanB = d; resUI(); } }).catch(() => {}).finally(() => loading--);
    }
  }

  /* ---- شبكة ---- */
  let rtc = null, roomName = '', live = true, speak = {};
  function ttlUpd() {
    if (!rtc || !$('.ttl')) return;
    $('.ttl').textContent = '⚔️ ' + roomName + ' • ' + (rtc.connectedCount() + 1) + ' لاعب' + (globalThis.__ping != null && Date.now() - (globalThis.__pingT || 0) < 5000 ? ' • 📶 ' + globalThis.__ping + ' ms' : '');
  }
  function chips() {
    const box = $('.ipeers'); if (!rtc) { box.innerHTML = ''; return; }
    const rows = [o.me.name + ' (أنا)']; for (const [pid, p] of rtc.peers) rows.push((p.connected ? '👤 ' : '… ') + p.info.name + (others.get(pid) && others.get(pid).enemy ? ' ⚔️' : ''));
    box.innerHTML = rows.map(t => `<span>${esc(t)}</span>`).join('');
    ttlUpd();
  }
  const gone = pid => { const r = others.get(pid); if (!r) return; scene.remove(r.a); r.sa.forEach(a => scene.remove(a)); others.delete(pid); chips(); };
  async function connect() {
    if (rtc) { const old = rtc; rtc = null; for (const pid of [...others.keys()]) gone(pid); try { await old.leave(); } catch {} }
    let room;
    if (war) { room = 'clw-' + war.id; roomName = 'ساحة الحرب'; }
    else if (clan) { room = 'cln-' + clan.id; roomName = clan.name; }
    else { room = 'clp-' + (1 + ((Number(o.myPid) || 0) % 10)); roomName = 'ماب الكلانات'; }
    const r = new IslandRTC({
      room, voice: false, name: o.me.name, char: o.me.char, outfit: o.me.outfit, ice: o.ice,
      on: {
        peer(pid, info, up, st) { if (st === 'closed' || st === 'failed') { gone(pid); return; } if (!others.has(pid)) others.set(pid, { ch: info.char, oo: J(info.o, info.o), sa: [], sl: [], a: avatar(info.char, J(info.o, info.o), info.name), name: info.name, x: me.x, z: me.z, tx: me.x, tz: me.z, ry: 0, tr: 0, v: 0, got: false, c: '', hp: MAX_HP }); if (up) say('✔ دخل ' + info.name, 2000); chips(); },
        left(pid) { gone(pid); },
        msg(pid, m) {
          const q = others.get(pid); if (!q) return;
          if (m.t === 'sig') { if (SIGS[m.k]) { say(q.name + ': ' + SIGS[m.k], 2500); q.sig = { t: performance.now(), txt: SIGS[m.k] }; } return; }
          if (m.t === 'p') { if (![m.x, m.z, m.r].every(Number.isFinite) || !inMap(m.x, m.z)) return; q.tx = m.x; q.tz = m.z; q.tr = m.r; q.sw = m.w | 0; if (!q.got) { q.got = true; q.x = m.x; q.z = m.z; } q.c = String(m.c || ''); q.cn = String(m.cn || ''); q.cc = String(m.cc || '#fff'); q.enemy = isEnemy(q.c); q.sl = Array.isArray(m.sl) ? m.sl.slice(0, 6).filter(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) : []; setTag(q.a, q.name, q.cn, q.enemy ? '#ff6a5a' : q.cc); }
          else if (m.t === 'hit' && m.to === rtc.pid) hurt(Math.min(40, m.d | 0), q);
          else if (m.t === 'kill' && m.by === rtc.pid) gotKill(q);
          else if (m.t === 'bld' && clan && m.c === clan.id) refreshNear(clan.id);
        }
      }
    });
    rtc = r; await r.join(); if (rtc !== r) { r.leave(); return; } chips();
  }
  const isEnemy = c => !!(war && clan && c && ((war.a === clan.id && c === war.b) || (war.b === clan.id && c === war.a)));

  /* ---- قتال ---- */
  function hurt(d, from) {
    if (dead || !war || (from && !from.enemy)) return;
    hp -= d; resUI(); root.style.boxShadow = 'inset 0 0 80px #e0202088'; setTimeout(() => (root.style.boxShadow = ''), 180);
    if (hp <= 0) {
      dead = 3; hp = 0; big('💀 اتقتلت' + (from ? ' — ' + from.name : ''), 2400);
      if (from && rtc) rtc.reliable({ t: 'kill', by: [...others.entries()].find(e => e[1] === from)?.[0] });
      else if (!from && war) Clan.kill(war.id, war.a === clan.id ? 'kb' : 'ka').catch(() => {});   // البرج قتلك: النقطة للكلان التاني
    }
  }
  function gotKill(q) { if (!war || !clan) return; big('⚔️ قتلت ' + q.name + '!', 1600); Clan.kill(war.id, war.a === clan.id ? 'ka' : 'kb').then(() => loadWar()).catch(() => {}); }
  function attack() {
    if (dead) return; me.swing = .3;
    let best = null, bd = HIT_R + wRange();
    for (const [pid, q] of others) { if (!q.got || !q.enemy) continue; const dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz); if (d < bd && Math.cos(Math.atan2(dx, dz) - me.ry) > .3) { bd = d; best = pid; } }
    if (best) { rtc.reliable({ t: 'hit', to: best, d: wDmg() }); say('💥 ضربة! (' + wDmg() + ')', 600); }
    else if (war && clan) attackBuilding();
    else say(war ? 'ما في عدو قريب قدامك' : 'القتال بس وقت الحرب ⚔️', 1200);
  }

  /* ---- ضرب مباني العدو وقت الحرب ---- */
  // كل مبنى (ما عدا العلم) عنده نقاط حياة = حياته الأصلية. الضربة بتنقص حسب سلاحك، ولما يوصل صفر بيتدمر ويتشال من أرضهم.
  // الحياة المتبقية بتتحفظ في عنصر سادس [5] جوه بيانات المبنى.
  let bHitBusy = false, bHitT = 0;
  async function attackBuilding() {
    if (bHitBusy || !war || !clan || performance.now() < bHitT) return;
    const eid = war.a === clan.id ? war.b : war.a;
    bHitBusy = true; bHitT = performance.now() + 350;
    try {
      const d = await Clan.builds(eid); if (!d || !d.b) return;
      const pc = plotCenter(+eid.slice(1)); let best = -1, bd = HIT_R + wRange() + 1.2;
      d.b.forEach((e, i) => {
        if (e[0] === 'flag') return;
        const dx = pc.x + e[1] - me.x, dz = pc.z + e[2] - me.z, dist = Math.hypot(dx, dz);
        if (dist < bd && Math.cos(Math.atan2(dx, dz) - me.ry) > .2) { bd = dist; best = i; }
      });
      if (best < 0) return say('ما في مبنى للعدو قدامك', 1000);
      const e = d.b[best], full = (BUILDS[e[0]] || { hp: 200 }).hp, hp = (e[5] ?? full) - wDmg() * 2, name = (BUILDS[e[0]] || { n: 'مبنى' }).n;
      if (hp <= 0) { d.b.splice(best, 1); d.lastWar = war.id; await Clan.saveBuilds(eid, d, d.ut); say('💥 دمّرت ' + name + ' ✅', 2200); }
      else { e[5] = hp; d.lastWar = war.id; await Clan.saveBuilds(eid, d, d.ut); say('💥 ' + name + ' — باقي ' + Math.max(0, hp) + ' من ' + full, 1200); }
    } catch (err) { say('ما قدرنا نوصل للمبنى — جرّب تاني', 1400); }
    finally { bHitBusy = false; }
  }
  // مكافأة الفوز: الكلان اللي عنده كills أكتر من التاني يكسب 500 عملة. كل لاعب يستلمها مرة وحدة لكل حرب.
  async function claimWarRewards() {
    if (!clan) return;
    let ws = []; try { ws = await Clan.wars(clan.id); } catch { return; }
    for (const w of ws) {
      if (w.ends > Date.now() || w.ka === w.kb) continue;
      const key = 'ls_war_claim_' + w.id; try { if (localStorage[key]) continue; } catch { continue; }
      const winner = w.ka > w.kb ? w.a : w.b; if (winner !== clan.id) continue;
      try { localStorage[key] = '1'; } catch {}
      o.garage.add(500); say('🏆 فزتو الحرب! استلمت 500 عملة', 3000);
    }
  }

  /* ---- الحرب ---- */
  async function loadWar() {
    if (!clan) { war = null; warUI(); return; }
    claimWarRewards();
    try { const ws = await Clan.wars(clan.id); const prev = war && war.id; war = ws.find(w => w.ends > Date.now()) || null; if ((war && war.id) !== prev) { warUI(); if (live) { if (war) say('⚔️ حرب ضد ' + (war.a === clan.id ? war.bn : war.an) + ' — بننقلك لساحة الحرب', 3500); connect().catch(() => {}); } } warUI(); } catch {}
  }
  function warUI() {
    if (!war) { warEl.classList.add('hidden'); return; }
    const mine = war.a === clan.id, k1 = mine ? war.ka : war.kb, k2 = mine ? war.kb : war.ka, left = Math.max(0, war.ends - Date.now());
    warEl.innerHTML = `⚔️ ${esc(clan.name)} <b>${k1}</b> — <b>${k2}</b> ${esc(mine ? war.bn : war.an)} • ${(left / 60000 | 0)}:${('0' + (left / 1000 % 60 | 0)).slice(-2)}`;
    warEl.classList.remove('hidden');
  }

  /* ---- البناء ---- */
  let ghost = null;
  const inMyPlot = () => clan && plotAt(me.x, me.z) === +clan.id.slice(1);
  // أقرب برج حراسة لأرضك وانتَ قريب منه
  const nearOwnTower = () => { const rec = clan && plots.get(clan.id); if (!rec || !rec.towers) return null; return rec.towers.find(t => Math.hypot(t.x - me.x, t.z - me.z) < 3.2) || null; };
  function climbUp() {
    const t = nearOwnTower(); if (!t) return;
    up.on = true; up.tx = t.x; up.tz = t.z; me.x = t.x; me.z = t.z; me.vx = me.vz = 0;
    say('🗼 طلعت البرج — تقدر تستخدم المنظار', 1800);
  }
  function climbDown() { up.on = false; up.scope = false; say('⬇️ نزلت من البرج', 1200); }
  // أقرب بيت من أرضك وانت قريب منه
  const nearOwnHouse = () => { const rec = clan && plots.get(clan.id); if (!rec || !rec.houses) return null; return rec.houses.find(h => Math.hypot(h.x - me.x, h.z - me.z) < 3.6) || null; };
  function enterHouse() {
    const h = nearOwnHouse(); if (!h) return;
    inh.on = true; inh.x = h.x; inh.z = h.z; me.x = h.x; me.z = h.z + 1; me.vx = me.vz = 0;
    // غرفة من الداخل: سطوح مقلوبة (BackSide) عشان تشوف الحيطان من جوه
    const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 1, side: THREE.BackSide });
    const room = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 4.6), wood); room.position.y = 1.4; g.add(room);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.6, .5, .9), new THREE.MeshStandardMaterial({ color: '#b33a3a', roughness: .9 }));
    bed.position.set(-1.2, .3, -1.2); bed.userData.bed = true; g.add(bed);
    // أثاث داخل البيت: سجادة، طاولة وكراسي، رف، لمبة، وشباك بضوء
    const wd = new THREE.MeshStandardMaterial({ color: '#6a4426', roughness: .85 }), fab = (w, hh, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), c instanceof THREE.Material ? c : new THREE.MeshStandardMaterial({ color: c, roughness: .9 })); m.position.set(x, y, z); g.add(m); return m; };
    fab(2.4, .02, 1.6, '#7a2e2e', 0.2, .02, .5);   // سجادة
    fab(1.2, .08, .8, wd, 1.2, .95, -.8); for (const [lx, lz] of [[-.5, -.3], [.5, -.3], [-.5, .3], [.5, .3]]) fab(.08, .9, .08, wd, 1.2 + lx, .45, -.8 + lz);   // طاولة
    fab(.5, .08, .5, wd, 1.2, .5, .35); fab(.5, .7, .06, wd, 1.2, .85, .6);   // كرسي
    fab(1.4, 1.6, .4, wd, 1.4, 1.1, -2.05);   // رف
    fab(.5, .5, .5, lampM(), -1.8, 1.45, -.9); fab(.08, 1.0, .08, '#3a2a1a', -1.8, .5, -.9);   // لمبة
    fab(1.2, 1.0, .05, new THREE.MeshStandardMaterial({ color: '#bfe6ff', emissive: '#4a7a9a', roughness: .2 }), 0, 1.5, 2.28);   // شباك بضوء النهار
    fab(1.3, .07, .07, '#4a2e18', 0, 1.5, 2.25); fab(.07, 1.0, .07, '#4a2e18', 0, 1.5, 2.26);
    g.position.set(h.x, 0, h.z); scene.add(g); inh.roomG = g;
    say('🏠 جوه البيت — تقدر تنام على السرير', 1800);
  }
  function leaveHouse() {
    inh.on = false; inh.sleep = 0; me.x = inh.x; me.z = inh.z + 3.2;
    if (inh.roomG) { scene.remove(inh.roomG); inh.roomG.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); inh.roomG = null; }
    say('🚪 طلعت من البيت', 1200);
  }
  // قريب من السرير جوه البيت؟
  const nearBed = () => inh.on && Math.hypot(me.x - (inh.x - 1.2), me.z - (inh.z - 1.2)) < 1.8;
  function startBuild(type) {
    closePanel(); if (!inMyPlot()) { say('🏗 البناء بس جوة أرض كلانك', 2500); return; }
    if (ghost) cancelGhost();
    const m = buildMesh(type, clan.color); m.traverse(x => { if (x.isMesh) { x.material = x.material.clone(); x.material.transparent = true; x.material.opacity = .55; x.castShadow = false; } });
    ghost = { type, r: Math.round(me.ry / (Math.PI / 2)) & 3, m, ok: false }; scene.add(m); $('.cghost').classList.remove('hidden');
  }
  function cancelGhost() { if (!ghost) return; scene.remove(ghost.m); ghost = null; $('.cghost').classList.add('hidden'); }
  function ghostPlace() {
    const d = BUILDS[ghost.type], dist = 1.2 + Math.max(d.sx, d.sz) / 2, c = plotCenter(+clan.id.slice(1));
    let x = Math.round((me.x + Math.sin(me.ry) * dist) * 2) / 2, z = Math.round((me.z + Math.cos(me.ry) * dist) * 2) / 2;
    let f = footprint(ghost.type, x, z, ghost.r);
    const rec = plots.get(clan.id);
    // ---- الالتصاق: لو قريب من مبنى تاني أو حافة الأرض، يتطابق معاه طوالي (نهاية بنهاية، جنب بعض، أو ركن) ----
    {
      const SN = 2.6, cands = [], hit = (cx, cz) => rec && rec.cols.some(b => Math.abs(b.x - cx) < b.hx + f.hx - .05 && Math.abs(b.z - cz) < b.hz + f.hz - .05);
      const push = (cx, cz) => { const d = Math.hypot(cx - x, cz - z); if (d <= SN && Math.abs(cx - c.x) + f.hx <= HALF + .01 && Math.abs(cz - c.z) + f.hz <= HALF + .01 && !hit(cx, cz)) cands.push([d, cx, cz]); };
      if (rec) for (const b of rec.cols) {
        for (const sx of [-1, 1]) { const ex = b.x + sx * (b.hx + f.hx); push(ex, b.z); push(ex, b.z + (b.hz - f.hz)); push(ex, b.z - (b.hz - f.hz)); }   // نهاية بنهاية + محاذاة الحواف (ركن)
        for (const sz of [-1, 1]) { const ez = b.z + sz * (b.hz + f.hz); push(b.x, ez); push(b.x + (b.hx - f.hx), ez); push(b.x - (b.hx - f.hx), ez); }   // جنب بعض + محاذاة الحواف
      }
      for (const sx of [-1, 1]) push(c.x + sx * (HALF - f.hx), z);                         // لصق بحافة الأرض
      for (const sz of [-1, 1]) push(x, c.z + sz * (HALF - f.hz));
      if (cands.length) { cands.sort((p, q) => p[0] - q[0]); x = cands[0][1]; z = cands[0][2]; f = footprint(ghost.type, x, z, ghost.r); ghost.snap = true; } else ghost.snap = false;
    }
    let ok = Math.abs(x - c.x) + f.hx <= HALF && Math.abs(z - c.z) + f.hz <= HALF;
    if (ok && rec) for (const b of rec.cols) if (Math.abs(b.x - x) < b.hx + f.hx - .05 && Math.abs(b.z - z) < b.hz + f.hz - .05) { ok = false; break; }
    if (ok && Math.abs(me.x - x) < f.hx + .3 && Math.abs(me.z - z) < f.hz + .3) ok = false;
    ghost.x = x; ghost.z = z; ghost.ok = ok; ghost.m.position.set(x, 0, z); ghost.m.rotation.y = ghost.r * Math.PI / 2;
    ghost.m.traverse(m => { if (m.isMesh) { m.material.emissive && m.material.emissive.set(ok ? (ghost.snap ? 0x0a6a3a : 0x0a3a0a) : 0x5a0a0a); m.material.opacity = ghost.snap ? .8 : .55; } });
  }
  const cost = type => { const d = BUILDS[type]; return { w: d.w, i: d.i }; };
  const canPay = c => inv.w + (clanB ? clanB.bank.w : 0) >= c.w && inv.i + (clanB ? clanB.bank.i : 0) >= c.i;
  async function confirmBuild() {
    if (!ghost || !ghost.ok) { say('❌ المكان ما مناسب — لازم يكون جوة أرضكم وما فوق مبنى تاني', 2500); return; }
    const type = ghost.type, c = cost(type);
    if (!canPay(c)) { say(`محتاج ${c.w} خشب و ${c.i} حديد (عندك ${inv.w} + المخزن)`, 3000); return; }
    const cc = plotCenter(+clan.id.slice(1)), rel = [type, +(ghost.x - cc.x).toFixed(2), +(ghost.z - cc.z).toFixed(2), ghost.r, Date.now() % 1e6];
    $('.cghost .ok').disabled = true;
    try {
      for (let tries = 0; tries < 3; tries++) {
        const d = await Clan.builds(clan.id); if (!d) throw new Error('GONE');
        if (d.b.length >= MAX_BUILDS) { say('وصلتوا الحد (' + MAX_BUILDS + ' مبنى)', 3000); return; }
        // الدفع: من جيبك أولاً، والباقي من المخزن
        const pw = Math.min(inv.w, c.w), pi = Math.min(inv.i, c.i), bw = c.w - pw, bi = c.i - pi;
        if (d.bank.w < bw || d.bank.i < bi) { say('الموارد ما كفاية (المخزن اتغيّر)', 2500); clanB = d; resUI(); return; }
        d.b.push(rel); d.bank.w -= bw; d.bank.i -= bi;
        try { await Clan.saveBuilds(clan.id, d, d.ut); } catch (e) { if (/HTTP_400|HTTP_409|EXISTS|HTTP_412/.test(e.message)) continue; throw e; }
        inv.w -= pw; inv.i -= pi; saveInv(); clanB = d; renderPlot(clan.id, d); resUI();
        big(BUILDS[type].ic + ' اتبنى ' + BUILDS[type].n, 1500); rtc && rtc.reliable({ t: 'bld', c: clan.id }); cancelGhost(); return;
      }
      say('ناس تانين بيبنوا هسي — جرّب تاني', 2500);
    } catch (e) { say('تعذّر البناء: ' + errText(e), 3000); } finally { const b = $('.cghost .ok'); if (b) b.disabled = false; }
  }
  // مبنى قريب من اللاعب ومجروح (في قطعة الكلان)
  const nearRepair = () => { const d = clanB; if (!clan || !d || !d.b) return null; return d.b.find(e => { const full = (BUILDS[e[0]] || { hp: 200 }).hp, hp = e[5] ?? full; return hp < full && Math.hypot(e[1] - me.x, e[2] - me.z) < 3.5 && plotAt(e[1], e[2]) === +clan.id.slice(1); }) || null; };
  const repairCost = e => { const full = (BUILDS[e[0]] || { hp: 200 }).hp, hp = e[5] ?? full; return Math.max(1, Math.ceil((full - hp) / 20)); };   // 1 خشب لكل 20 صحة
  async function doRepair() {
    const e0 = nearRepair(); if (!e0) return;
    try {
      const d = await Clan.builds(clan.id); if (!d || !d.b) return;
      const e = d.b.find(x => x[4] === e0[4]); if (!e) return;
      const c = repairCost(e), full = (BUILDS[e[0]] || { hp: 200 }).hp;
      if (d.bank.w < c) return say('🪵 الخشب في الخزنة ما يكفي (' + c + ')', 2000);
      d.bank.w -= c; e[5] = full;
      await Clan.saveBuilds(clan.id, d, d.ut); clanB = d; renderPlot(clan.id, d); say('🔧 اتصلّح المبنى', 2000);
    } catch (err) { say(errText(err), 2500); }
  }
  async function demolish(cid, idx) {
    try {
      const d = await Clan.builds(cid); const b = d && d.b[idx]; if (!b || b[0] === 'flag') return;
      const c = BUILDS[b[0]]; d.b.splice(idx, 1); d.bank.w += c.w >> 1; d.bank.i += c.i >> 1;
      await Clan.saveBuilds(cid, d, d.ut); clanB = d; renderPlot(cid, d); resUI(); say('🔨 اتهدم — نص الموارد رجعت للمخزن', 2500); rtc && rtc.reliable({ t: 'bld', c: cid });
    } catch (e) { say('تعذّر الهدم: ' + errText(e), 2500); }
  }
  async function bank(dir) {
    if (!clan) return;
    try {
      const d = await Clan.builds(clan.id); if (!d) return;
      if (dir > 0) { d.bank.w += inv.w; d.bank.i += inv.i; await Clan.saveBuilds(clan.id, d, d.ut); say(`📦 خزّنت ${inv.w} خشب و ${inv.i} حديد`, 2500); inv.w = inv.i = 0; }
      else { /* سحب كل المخزن (كان حد 20) */ const w = d.bank.w, i = d.bank.i; d.bank.w -= w; d.bank.i -= i; await Clan.saveBuilds(clan.id, d, d.ut); inv.w += w; inv.i += i; say(`📦 سحبت ${w} خشب و ${i} حديد`, 2500); }
      saveInv(); clanB = d; resUI();
    } catch (e) { say('المخزن اتغيّر — جرّب تاني', 2000); }
  }

  // المصفاة والمنشرة: تحويل من مخزن الكلان. مصفاة: 2 حديد → سبيكة. منشرة: 3 خشب → لوح.
  async function refine(kind) {
    if (!clan) return;
    const R = {
      refin: { costs: [['i', 2]], out: 'ig', label: 'سبيكة حديد', raw: 'حديد' },
      mill: { costs: [['w', 3]], out: 'pl', label: 'لوح خشب', raw: 'خشب' },
      factory: { costs: [['i', 2], ['w', 2]], out: 'am', label: 'صندوق ذخيرة', raw: 'حديد وخشب' },
    }[kind];
    try {
      const d = await Clan.builds(clan.id); if (!d) return;
      const short = R.costs.find(([k, n]) => (d.bank[k] || 0) < n);
      if (short) { say(`محتاج ${short[1]} ${short[0] === 'i' ? 'حديد' : 'خشب'} في مخزن الكلان`, 2500); return; }
      for (const [k, n] of R.costs) d.bank[k] -= n;
      d.bank[R.out] = (d.bank[R.out] || 0) + 1;
      await Clan.saveBuilds(clan.id, d, d.ut); clanB = d; resUI();
      say(`✅ طلع ${R.label} — عندكم ${d.bank[R.out]} في المخزن`, 2500);
    } catch (e) { say('المخزن اتغيّر — جرّب تاني', 2000); }
  }
  const nearProc = () => { const rec = clan && plots.get(clan.id); if (!rec || !rec.proc) return null; return rec.proc.find(p => Math.hypot(p.x - me.x, p.z - me.z) < 3.4) || null; };

  /* ---- جمع الموارد ---- */
  const nearNode = () => { let best = null, bd = 2.6; for (const q of nodes) { if (q.left <= 0) continue; const d = Math.hypot(q.x - me.x, q.z - me.z); if (d < bd) { bd = d; best = q; } } return best; };
  function gather() {
    const q = nearNode(); if (!q) return; me.swing = .3; me.ry = Math.atan2(q.x - me.x, q.z - me.z);
    q.left--; if (q.t === 'w') inv.w++; else inv.i++; saveInv(); nodeMatrix(q, q.n);
    say(q.t === 'w' ? '🪓 +1 خشب' : '⛏ +1 حديد', 700);
    if (q.left <= 0) {
      q.back = performance.now() + 120000;
      if (q.t === 'w') { const dl = Math.hypot(q.x - me.x, q.z - me.z) || 1; q.fx = (q.x - me.x) / dl; q.fz = (q.z - me.z) / dl; q.fallAt = performance.now(); fallers.add(q); }
    }
  }

  /* ---- اللوحة (لوحة الإعلانات / الكلان / الحرب) ---- */
  const errText = e => ({ OFFLINE: 'ما في إنترنت', DENIED: 'قاعدة البيانات رافضة — انشر قواعد Firestore الجديدة (FIREBASE.md)', NO_PLOT: 'ما لقينا قطعة فاضية — جرّب تاني', GONE: 'الكلان اتحذف' }[e && e.message] || ((e && e.message) || 'خطأ'));
  function closePanel() { panel.classList.add('hidden'); panel.innerHTML = ''; }
  function openPanel(html) { panel.innerHTML = `<h3><span>${html.title}</span><button class="cb gry" data-p="close">✕</button></h3>` + html.body; panel.classList.remove('hidden'); }
  const SIGS = { danger: '⚠️ خطر!', come: '👋 تعال هنا', attack: '⚔️ هاجم!', help: '🆘 ساعدني!' };
  const SOL_MAX = 6, solPrice = n => (n >= 4 ? 5000 : 1000);   // كل لاعب يبدأ بصفر، والحد 6، أول 4 بـ1000 والخامس والسادس بـ5000
  let mySol = 0;

  // ---- الجنود المحليين: بيشيلوا بندقية حقيقية (كلاش)، يصوّبوا ويطلقوا من مدى بعيد وقت الحرب (محلي، بدون مزامنة) ----
  const SOL_RANGE = 16, SOL_DMG = 9, SOL_CD = .55, SOL_BDMG = 12, SOL_ACC = .82;   // مدى إطلاق أطول + ضرر لكل طلقة + نسبة إصابة
  const sols = [];   // { a, x, z, ry, walkT, cd }
  let solTac = 'norm';
  const TAC_LBL = { norm: 'عادي', flank: 'هجوم من الجنب', cover: 'امشي ورا الحيطان' };
  // أقرب مكان مختبي من العدو (وراء حيطة) قريب من الجندي
  function hideSpot(s, tx, tz) {
    let best = null, bd = Infinity;
    for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4, cx = s.x + Math.cos(ang) * 2.5, cz = s.z + Math.sin(ang) * 2.5, d = Math.hypot(cx - s.x, cz - s.z); if (d < bd && blockedLine(cx, cz, tx, tz)) { bd = d; best = [cx, cz]; } }
    return best;
  }
  function ensureSols() {
    while (sols.length < mySol) { const a = avatar(o.me.char, o.me.outfit, 'جندي', true); sols.push({ a, x: me.x, z: me.z, ry: me.ry, walkT: 0, cd: 0, hp: 100 }); }
    while (sols.length > mySol) { const s = sols.pop(); scene.remove(s.a); }
  }
  // طلقة بسيطة: ومضة فوهة + خط أثر سريع يختفي
  const shotMat = () => dm('shotTr', () => new THREE.LineBasicMaterial({ color: 0xffd36a, transparent: true, opacity: .9 }));
  // هل فيه حيطة أو مبنى بيقطع خط الرؤية بين نقطتين؟ (البوابة المفتوحة لأهل الكلان ما بتقطع)
  function blockedLine(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / .25));
    for (const rec of plots.values()) for (const b of rec.cols) {
      if (b.gate && clan && rec.data && plotAt(b.x, b.z) === +clan.id.slice(1)) continue;
      for (let k = 1; k < n; k++) {
        const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (Math.abs(x - b.x) < b.hx && Math.abs(z - b.z) < b.hz) return true;
      }
    }
    return false;
  }
  // مكان قريب فيه خط رؤية واضح على العدو (للاختباء والتموضع)
  function clearSpot(s, tx, tz) {
    let best = null, bd = Infinity;
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI / 4, cx = s.x + Math.cos(ang) * 2.5, cz = s.z + Math.sin(ang) * 2.5;
      const d = Math.hypot(cx - tx, cz - tz);
      if (d < SOL_RANGE && d < bd && !blockedLine(cx, cz, tx, tz)) { bd = d; best = [cx, cz]; }
    }
    return best;
  }
  function soldierShot(s, tx, tz) {
    const fx = s.x + Math.sin(s.ry) * .35, fz = s.z + Math.cos(s.ry) * .35, fy = 1.3;
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(fx, fy, fz), new THREE.Vector3(tx, 1.0, tz)]);
    const ln = new THREE.Line(g, shotMat()); scene.add(ln);
    const flash = new THREE.PointLight(0xffcf7a, 2.4, 3.2); flash.position.set(fx, fy, fz); scene.add(flash);
    setTimeout(() => { scene.remove(ln); g.dispose(); scene.remove(flash); }, 70);
  }
  // سقوط الجندي: يميل وينزل للأرض بدل ما يختفي فجأة
  function solFall(s, dt) {
    s.fallT = (s.fallT || 0) + dt;
    const k = Math.min(1, s.fallT / .6);
    s.a.rotation.x = -k * (Math.PI / 2 - .1);
    s.a.position.y = -k * .15;
    return k >= 1;
  }
  function updSols(dt) {
    if (!sols.length) return;
    if (!war) solOrder = null;
    const enemies = [...others.entries()].filter(([, q]) => q.got && q.enemy);
    // لو في عدو قريب من اللاعب، كل الجنود يتوجهوا ليه (ده الهجوم عليك)
    let attacker = null, ad = 6;
    for (const [pid, q] of enemies) { const d = Math.hypot(q.x - me.x, q.z - me.z); if (d < ad) { ad = d; attacker = [pid, q]; } }
    const ids_ = [...sols];
    if (rally.x === null) { rally.x = me.x; rally.z = me.z; }
    const base = solFollow ? { x: me.x, z: me.z, ry: me.ry } : { x: rally.x, z: rally.z, ry: 0 };
    rallyRing.position.set(rally.x, .04, rally.z); rallyRing.visible = !solFollow;
    ids_.forEach((s, i) => {
      if (s.dead) return;
      const ang = base.ry + Math.PI + (i - (sols.length - 1) / 2) * .9;   // يتبعوك من ورا، أو يقفوا حول نقطة التجمع
      const fx = base.x + Math.sin(ang) * 2.4, fz = base.z + Math.cos(ang) * 2.4;
      let tgt = attacker;
      if (!tgt) { let bd = SOL_RANGE; for (const [pid, q] of enemies) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < bd) { bd = d; tgt = [pid, q]; } } }
      // لو ميت، كمّل حركة السقوط وما تحسب شي تاني
      if (s.dying) { s.a.userData.aim = false; if (solFall(s, dt)) { setTimeout(() => scene.remove(s.a), 800); sols.splice(sols.indexOf(s), 1); } return; }
      const SHOOT_D = SOL_RANGE * .62;   // المسافة المفضّلة للرماية — يقف ويصوّب بدل ما يركض لين الاشتباك القريب
      let gx = fx, gz = fz, speed = 5.5, moving = Math.hypot(fx - s.x, fz - s.z) > 1.8, bd = 0, aiming = false;
      if (tgt) {
        gx = tgt[1].x; gz = tgt[1].z; speed = 6.5; bd = Math.hypot(gx - s.x, gz - s.z);
        if (solTac === 'flank') {
          // يهاجم من الجنب: يتمركز على جنب العدو (جندي على كل جنب)، بدل ما يتجمع من قدام
          let vx = me.x - gx, vz = me.z - gz; const vd = Math.hypot(vx, vz) || 1; vx /= vd; vz /= vd;
          const side = i % 2 ? 1 : -1, fx2 = gx + vx * SHOOT_D + (-vz) * side * 5, fz2 = gz + vz * SHOOT_D + vx * side * 5;
          if (Math.hypot(fx2 - s.x, fz2 - s.z) > 1.5) { gx = fx2; gz = fz2; bd = 99; moving = true; }
          else { moving = false; aiming = bd <= SOL_RANGE; }
        } else if (solTac === 'cover') {
          // يمشي ورا الحيطان: لو مختبي ما يطلق، ولو لأ يدور على مكان مختبي
          if (blockedLine(s.x, s.z, gx, gz)) { moving = false; aiming = false; }
          else { const sp = hideSpot(s, gx, gz); if (sp) { gx = sp[0]; gz = sp[1]; bd = 99; moving = true; } else { moving = false; aiming = bd <= SOL_RANGE; } }
        } else {
        if (bd > SOL_RANGE) moving = true;          // بعيد شديد: يقرّب
        else if (bd < SHOOT_D * .55) moving = true; // قريب شديد: يبعّد شوية بدل اللزوق
        else { moving = false; aiming = true; }     // في مدى الرماية المثالي: يقف ويصوّب
        }
      }
      else if (solOrder) {
        gx = solOrder.x + Math.cos(i * 1.1) * 1.4; gz = solOrder.z + Math.sin(i * 1.1) * 1.4; speed = 5.5;
        bd = Math.hypot(gx - s.x, gz - s.z); moving = bd > 1.0;
        if (!moving && Math.hypot(solOrder.x - s.x, solOrder.z - s.z) < 3.5) solPend += SOL_BDMG * dt;   // يقف ويدمّر
      }
      if (tgt && aiming && blockedLine(s.x, s.z, tgt[1].x, tgt[1].z)) {
        const spot = clearSpot(s, tgt[1].x, tgt[1].z);
        aiming = false; bd = 99;
        if (spot) { gx = spot[0]; gz = spot[1]; moving = true; } else moving = false;   // ما في مكان واضح: يستنى
      }
      if (moving) {
        const dx = (bd < SHOOT_D * .55 && tgt) ? -(gx - s.x) : (gx - s.x), dz = (bd < SHOOT_D * .55 && tgt) ? -(gz - s.z) : (gz - s.z);
        const d = Math.hypot(dx, dz) || 1, st = Math.min(d, speed * dt);
        const [nx, nz] = collide(s.x + dx / d * st, s.z + dz / d * st); s.x = nx; s.z = nz;
        s.ry += (Math.atan2(tgt ? (gx - s.x) : dx, tgt ? (gz - s.z) : dz) - s.ry) * Math.min(1, dt * 8);
        s.walkT += speed * dt * 3.6;
      } else if (tgt) {
        s.ry += (Math.atan2(tgt[1].x - s.x, tgt[1].z - s.z) - s.ry) * Math.min(1, dt * 8);
      }
      s.a.userData.aim = aiming; s.a.userData.war = true;
      // أعداء قريبين بيضربوا الجندي (محلياً): الجندي بيقع لو صحته خلصت
      for (const [, q] of enemies) if (Math.hypot(q.x - s.x, q.z - s.z) < SOL_RANGE * .75) s.hp -= 7 * dt;
      if (s.hp <= 0 && !s.dying) { s.dying = true; s.fallT = 0; Clan.setSoldiers(ids.uid, Math.max(0, mySol - 1)).catch(() => {}); mySol = Math.max(0, mySol - 1); say('💀 مات جندي — خسرت واحد', 2000); }
      s.cd -= dt;
      if (tgt && aiming && s.cd <= 0) {
        s.cd = SOL_CD; s.a.userData.kick = 1;
        soldierShot(s, tgt[1].x, tgt[1].z);
        if (Math.random() < SOL_ACC && rtc) rtc.reliable({ t: 'hit', to: tgt[0], d: SOL_DMG });   // نسبة إصابة واقعية بدل ضمان 100%
      }
      for (const o2 of sols) if (o2 !== s && !o2.dead && !o2.dying) { const dx = s.x - o2.x, dz = s.z - o2.z, d = Math.hypot(dx, dz); if (d < 1.4 && d > .001) { const p = (1.4 - d) * .5; s.x += dx / d * p; s.z += dz / d * p; } }
      s.a.visible = true; s.a.position.set(s.x, 0, s.z); s.a.rotation.y = s.ry;
      animateCharacter(s.a, s.walkT, moving ? Math.min(1, speed / 5.2) : 0);
    });
  }
  // عدد الجنود محفوظ على السيرفر؛ نحدّثه كل 30 ثانية
  async function syncSols() { if (document.hidden) return; try { const m = clan ? await Clan.mine(ids.uid) : null; const n = m ? (m.s | 0) : 0; if (n !== mySol) { mySol = n; } } catch {} }
  setInterval(syncSols, 30000); syncSols();
  async function clanBal(uid) { const rows = await Clan.txs(clan.id); let b = 0; for (const t of rows) { if (t.to === uid) b += t.amt; if (t.from === uid) b -= t.amt; } return b; }
  async function refreshBank() {
    try {
      const bal = await clanBal(ids.uid); const el = panel.querySelector('#bkBal'); if (el) el.textContent = bal;
      const ms = await Clan.members(clan.id); const r = panel.querySelector('#bkRoster');
      if (r) r.innerHTML = ms.filter(m => m.uid !== ids.uid).map(m => `<div class="crow"><div class="tx"><b>${esc(m.name)}</b></div><button class="cb" data-p="bk:pay" data-to="${m.uid}">حوّل 100</button></div>`).join('') || 'ما في أعضاء آخرين';
    } catch {}
  }
  async function bankAct(kind, to) {
    const msg = panel.querySelector('#bkMsg'), say2 = t => { if (msg) msg.textContent = t; };
    if (!clan) return; const AMT = 100;
    try {
      const bal = await clanBal(ids.uid);
      if (kind === 'bk:dep') {
        if (o.garage.coins() < AMT) return say2('❌ عملاتك ما تكفي');
        o.garage.add(-AMT);
        try { await Clan.addTx(clan.id, 'coins', ids.uid, AMT, 'dep'); } catch (e) { o.garage.add(AMT); return say2('❌ ' + errText(e)); }
      } else if (kind === 'bk:wd') {
        if (bal < AMT) return say2('❌ رصيدك في الخزنة ما يكفي');
        try { await Clan.addTx(clan.id, ids.uid, 'coins', AMT, 'wd'); } catch (e) { return say2('❌ ' + errText(e)); }
        o.garage.add(AMT);
      } else {
        if (to === ids.uid) return say2('❌ ما تقدر تحوّل لنفسك');
        if (bal < AMT) return say2('❌ رصيدك في الخزنة ما يكفي');
        try { await Clan.addTx(clan.id, ids.uid, to, AMT, 'pay'); } catch (e) { return say2('❌ ' + errText(e)); }
      }
      boardUI('bank');
    } catch (e) { say2('❌ ' + errText(e)); }
  }
  // أمر الجنود: يروحوا يدمّروا المبنى اللي قدامك في أرض العدو
  let solOrder = null, solPend = 0, solFlushBusy = false, solFlushT = 0;
  // نقطة التجمع: الجنود يقفوا هنا لحد ما تقف جنبهم وتفعّل «يتبعوني»
  let solFollow = false;
  const rally = (() => { try { const r = JSON.parse(localStorage.ls_rally || 'null'); if (r) return { x: r.x, z: r.z }; } catch {} return { x: null, z: null }; })();
  const rallyRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.6, 40), new THREE.MeshBasicMaterial({ color: 0x7fd1c7, transparent: true, opacity: .7, depthWrite: false }));
  rallyRing.rotation.x = -Math.PI / 2; rallyRing.visible = false; scene.add(rallyRing);
  function setRally() { rally.x = me.x; rally.z = me.z; try { localStorage.ls_rally = JSON.stringify({ x: rally.x, z: rally.z }); } catch {} say('📍 نقطة تجمع الجنود اتحدّدت هنا', 1500); }
  function nearSoldier() { return sols.some(s => Math.hypot(s.x - me.x, s.z - me.z) < 5); }
  async function orderSoldiers() {
    if (!war || !clan || !sols.length) return;
    const eid = war.a === clan.id ? war.b : war.a;
    try {
      const d = await Clan.builds(eid); if (!d || !d.b) return;
      const pc = plotCenter(+eid.slice(1)); let best = null, bd = 9;
      d.b.forEach(e => { if (e[0] === 'flag') return; const dx = pc.x + e[1] - me.x, dz = pc.z + e[2] - me.z, dist = Math.hypot(dx, dz); if (dist < bd && Math.cos(Math.atan2(dx, dz) - me.ry) > .2) { bd = dist; best = e; } });
      if (!best) return say('ما في مبنى للعدو قدامك', 1000);
      solOrder = { eid, x: pc.x + best[1], z: pc.z + best[2], name: (BUILDS[best[0]] || { n: 'مبنى' }).n };
      solPend = 0; say('🎯 الجنود رايحين يدمّروا ' + solOrder.name, 2200);
    } catch { say('ما قدرنا نحدد المبنى', 1200); }
  }
  // الضرر على المبنى يتجمع ويتكتب كل 1.5 ثانية (عشان ما نكتبش على السيرفر كل فريم)
  async function flushSolDmg() {
    if (solFlushBusy || !solOrder || !war) return;
    solFlushBusy = true; const dmg = solPend; solPend = 0;
    try {
      const ord = solOrder; const d = await Clan.builds(ord.eid); if (!d || !d.b) { solPend += dmg; return; }
      const pc = plotCenter(+ord.eid.slice(1));
      const i = d.b.findIndex(e => e[0] !== 'flag' && Math.abs(pc.x + e[1] - ord.x) < .05 && Math.abs(pc.z + e[2] - ord.z) < .05);
      if (dmg <= 0) return;
      if (i < 0) { solOrder = null; say('💥 الجنود دمّروا المبنى ✅', 2200); return; }
      const full = (BUILDS[d.b[i][0]] || { hp: 200 }).hp, hp = (d.b[i][5] ?? full) - dmg;
      d.lastWar = war.id;
      if (hp <= 0) { d.b.splice(i, 1); solOrder = null; await Clan.saveBuilds(ord.eid, d, d.ut); say('💥 الجنود دمّروا ' + ord.name + ' ✅', 2200); }
      else { d.b[i][5] = hp; await Clan.saveBuilds(ord.eid, d, d.ut); }
    } catch { solPend += dmg; }
    finally { solFlushBusy = false; }
  }
  async function buySoldier() {
    const msg = panel.querySelector('#solMsg'), say2 = t => { if (msg) msg.textContent = t; };
    if (!clan) return;
    try {
      const cur = ((await Clan.mine(ids.uid)) || {}).s | 0;   // نقرأ العدد الحالي من السيرفر عشان ما نغلطش
      mySol = cur;
      if (cur >= SOL_MAX) return say2('❌ وصلت الحد الأقصى ' + SOL_MAX + ' جنود');
      const price = solPrice(cur);
      if (o.garage.coins() < price) return say2('❌ عملاتك ما تكفي (محتاج ' + price + ')');
      o.garage.add(-price);
      try { await Clan.setSoldiers(ids.uid, cur + 1); mySol = cur + 1; ensureSols(); say('🪖 اشتريت جندي — عندك ' + mySol + ' / ' + SOL_MAX, 2000); boardUI('sol'); }
      catch (e) { o.garage.add(price); say2('❌ تعذّر الشراء: ' + errText(e)); }
    } catch (e) { say2('❌ تعذّر الشراء: ' + errText(e)); }
  }
  async function boardUI(tab = clan ? 'clan' : 'list') {
    const tabs = `<div style="display:flex;flex-wrap:wrap;margin-bottom:6px">${clan ? `<button class="cb ${tab === 'clan' ? '' : 'gry'}" data-p="t:clan">🛡 كلاني</button><button class="cb ${tab === 'war' ? '' : 'gry'}" data-p="t:war">⚔️ الحرب</button><button class="cb ${tab === 'sol' ? '' : 'gry'}" data-p="t:sol">🪖 الجنود</button><button class="cb ${tab === 'bank' ? '' : 'gry'}" data-p="t:bank">💰 خزنة الكلان</button>` : `<button class="cb ${tab === 'new' ? '' : 'gry'}" data-p="t:new">➕ أنشئ كلان</button>`}<button class="cb ${tab === 'list' ? '' : 'gry'}" data-p="t:list">📜 الكلانات</button><button class="cb ${tab === 'build' ? '' : 'gry'}" data-p="t:build">🔨 البناء</button><button class="cb ${tab === 'garage' ? '' : 'gry'}" data-p="t:garage">🚗 المعرض</button><button class="cb ${tab === 'season' ? '' : 'gry'}" data-p="t:season">🏅 الموسم</button></div>`;
    const show = body => openPanel({ title: '📜 لوحة الكلانات', body: tabs + body });
    if (tab === 'new') {
      show(`<div class="csub">الكلان بياخد قطعة أرض فاضية (${PLOT}×${PLOT} متر) وبيكون فيها علمكم. أنت القائد.</div>
        <input class="cin" id="cnName" maxlength="14" placeholder="اسم الكلان"><input class="cin" id="cnTag" maxlength="4" placeholder="الاختصار (حتى 4 حروف)">
        <div class="csub">اللون</div><div id="cnCol" style="display:flex;gap:8px;flex-wrap:wrap">${CLAN_COLORS.map((c, n) => `<button class="cdot" data-col="${c}" style="width:34px;height:34px;background:${c};${n ? '' : 'outline:3px solid #fff'}"></button>`).join('')}</div>
        <div class="csub">علم الكلان (اختياري — بيترفرف في أرضكم)</div>${flagPicker('')}
        <label class="csub" style="display:block;margin:8px 0"><input type="checkbox" id="cnOpen" checked> باب الانضمام مفتوح (يظهر في اللوحة)</label>
        <button class="cb" data-p="create">🚩 أنشئ الكلان</button><div class="csub" id="cnMsg"></div>`);
      panel.dataset.col = CLAN_COLORS[0]; panel.dataset.flag = ''; return;
    }
    if (tab === 'build') {
      const inside = inMyPlot();
      show(`<div class="csub">${!clan ? 'لازم تكون في كلان عشان تبني.' : inside ? 'اختار مبنى — بيظهر قدامك، لفّه وأكّد.' : 'امشي جوة أرض كلانك عشان تبني (🚩 زر «أرضنا» بيوديك).'} عندك 🪵 ${inv.w} ⛓ ${inv.i}${clanB ? ` • المخزن 🪵 ${clanB.bank.w} ⛓ ${clanB.bank.i}` : ''}</div>
        <div class="cgrid">${Object.entries(BUILDS).map(([k, d]) => `<button data-p="b:${k}" ${clan && inside ? '' : 'disabled'}><b>${d.ic}</b>${d.n}<br><small>🪵 ${d.w} • ⛓ ${d.i}</small></button>`).join('')}</div>
        <div class="csub">💡 الخشب من الشجر والحديد من الخردة في الممرات بين الأراضي. المخزن بيخلي الكلان يجمع موارده سوا.</div>`); return;
    }
    if (tab === 'clan' && clan) {
      panel.dataset.flag = okFlag(clan.flag) ? clan.flag : '';
      show(`<div class="crow"><i class="cdot" style="background:${esc(clan.color)}"></i>${flagIc(clan.flag)}<div class="tx"><b>[${esc(clan.tag)}] ${esc(clan.name)}</b><small>قطعة رقم ${+clan.id.slice(1) + 1} • القائد: ${esc(clan.lname || '')}</small></div></div>
        ${clan.leader === ids.uid ? `<input class="cin" id="cMsg" maxlength="80" placeholder="إعلان الكلان في اللوحة (مثلاً: نبحث عن بنّايين)" value="${esc(clan.msg || '')}">
        <label class="csub" style="display:block"><input type="checkbox" id="cOpen" ${clan.open === '1' ? 'checked' : ''}> باب الانضمام مفتوح</label>
        <div class="csub">علم الكلان</div>${flagPicker(panel.dataset.flag)}<button class="cb" data-p="saveInfo">💾 حفظ</button>` : `<div class="csub">${esc(clan.msg || '')}</div>`}
        <button class="cb" data-p="home">🚩 وديني أرضنا</button><button class="cb" data-p="parkCar">🚗 حط عربيتي برا السور</button><button class="cb red" data-p="leave">${clan.leader === ids.uid ? '🗑 حل الكلان' : '🚪 اطلع من الكلان'}</button>
        <h3 style="margin-top:12px">الأعضاء</h3><div id="cMem" class="csub">جاري التحميل…</div>`);
      Clan.members(clan.id).then(ms => { const el = panel.querySelector('#cMem'); if (el) el.innerHTML = ms.map(m => `<div class="crow"><div class="tx"><b>${m.role === 'leader' ? '👑 ' : ''}${esc(m.name)}</b><small>#${esc(m.pid)}</small></div></div>`).join('') || 'ما في أعضاء'; }).catch(() => {});
      return;
    }
    if (tab === 'sol' && clan) {
      show(`<div class="csub">جنودك: <b id="solN">…</b> / ${SOL_MAX} • سعر الجندي القادم <b>${solPrice(mySol)}</b> ⬤ • عملاتك: <b>${o.garage.coins()}</b> ⬤</div>
        <div class="csub">أول 4 جنود بـ1000 عملة، والخامس والسادس بـ5000 للواحد.</div>
        <button class="cb" data-p="sol:buy">🪖 اشتري جندي (${solPrice(mySol)} ⬤)</button><div class="csub" id="solMsg"></div>
        <h3 style="margin-top:12px">جنود الكلان</h3><div id="solRoster" class="csub">جاري التحميل…</div>`);
      Clan.mine(ids.uid).then(m => { mySol = (m && m.s) | 0; const el = panel.querySelector('#solN'); if (el) el.textContent = mySol; }).catch(() => {});
      Clan.members(clan.id).then(ms => { const el = panel.querySelector('#solRoster'); if (el) el.innerHTML = ms.map(m => `<div class="crow"><div class="tx"><b>${esc(m.name)}</b><small>🪖 ${(m.s | 0)} / ${SOL_MAX}</small></div></div>`).join('') || 'ما في أعضاء'; }).catch(() => {});
      return;
    }
    if (tab === 'bank' && clan) {
      show(`<div class="csub">رصيدك في خزنة الكلان: <b id="bkBal">…</b> ⬤ • عملاتك الشخصية: <b>${o.garage.coins()}</b> ⬤</div>
        <div class="csub">كل عملية 100 عملة. الخزنة تقدر تحوّل بين الأعضاء.</div>
        <button class="cb" data-p="bk:dep">⬇️ إيداع 100</button> <button class="cb" data-p="bk:wd">⬆️ سحب 100</button><div class="csub" id="bkMsg"></div>
        <h3 style="margin-top:12px">حوّل لعضو</h3><div id="bkRoster" class="csub">جاري التحميل…</div>`);
      refreshBank();
      return;
    }
    if (tab === 'garage') { show(`<div class="csub" id="gMsg">اشترِ بعملاتك: <b id="gCoins">${o.garage.coins()}</b> ⬤</div>${garageHTML()}`); return; }
    if (tab === 'season') {
      show('<div class="csub">جاري التحميل…</div>');
      Clan.season().then(se => {
        const left = Math.max(0, se.end - Date.now()), d = Math.floor(left / 86400000), h = Math.floor(left % 86400000 / 3600000);
        show('<h3>🏅 ترتيب الموسم</h3><div class="csub">الموسم الأسبوعي — يتبقى ' + d + ' يوم و' + h + ' ساعة. الفائز بالموسم بياخد جايزة.</div>' + (se.table.length ? se.table.map((r, i) => '<div class="crow"><div class="tx"><b>' + (i + 1) + '. ' + esc(r.name) + '</b></div><span>' + r.w + ' فوز</span></div>').join('') : '<div class="csub">ما في حروب خلصت في الموسم ده لسه.</div>'));
      }).catch(err => show('<div class="csub">' + esc(errText(err)) + '</div>'));
      return;
    }
    if (tab === 'war' && clan) {
      show(`<div id="wNow" class="csub">جاري التحميل…</div>${clan.leader === ids.uid ? `<h3 style="margin-top:10px">أعلن حرب</h3><div class="csub">اكتب اسم الكلان بالضبط. الحرب 30 دقيقة، والأعضاء من الطرفين بيتنقلوا لساحة حرب واحدة. اقتل أعداءك وارفع عدّاد كلانك — وبرج الحراسة بيضرب الأعداء الجوة أرضكم.</div>
        <input class="cin" id="wName" maxlength="14" placeholder="اسم الكلان العدو"><button class="cb red" data-p="declare">⚔️ أعلن الحرب</button><div class="csub" id="wMsg"></div>` : '<div class="csub">القائد بس البيعلن الحرب.</div>'}`);
      Clan.wars(clan.id).then(ws => {
        const el = panel.querySelector('#wNow'); if (!el) return;
        el.innerHTML = ws.length ? ws.slice(0, 8).map(w => { const mine = w.a === clan.id, k1 = mine ? w.ka : w.kb, k2 = mine ? w.kb : w.ka, on = w.ends > Date.now(); return `<div class="crow"><div class="tx"><b>${on ? '🔥 ' : ''}ضد ${esc(mine ? w.bn : w.an)}</b><small>${on ? 'شغالة هسي' : k1 > k2 ? '🏆 فزنا' : k1 < k2 ? 'خسرنا' : 'تعادل'} • ${k1} - ${k2}</small></div></div>`; }).join('') : 'ما في حروب لسه.';
      }).catch(() => {});
      return;
    }
    show(`<div style="display:flex;gap:6px"><input class="cin" id="fName" maxlength="14" placeholder="ابحث باسم الكلان"><button class="cb" data-p="find">🔍</button></div><div id="bList" class="csub">جاري تحميل الكلانات الفاتحة باب الانضمام…</div>`);
    const fill = list => { const el = panel.querySelector('#bList'); if (!el) return; el.innerHTML = list.length ? '' : 'ما في كلانات هنا لسه — كن أول واحد ينشئ كلان!'; for (const c of list) { const d = document.createElement('div'); d.className = 'crow'; d.innerHTML = `<i class="cdot" style="background:${esc(c.color)}"></i>${flagIc(c.flag)}<div class="tx"><b>[${esc(c.tag)}] ${esc(c.name)}</b><small>${esc(c.msg || 'القائد: ' + (c.lname || ''))}${c.open === '1' ? '' : ' • 🔒 مقفول'}</small></div>`; const b = document.createElement('button'); b.className = 'cb'; b.textContent = clan ? (clan.id === c.id ? 'كلانك' : '👀 زيارة') : c.open === '1' ? '➕ انضم' : '👀 زيارة'; b.onclick = () => (clan || c.open !== '1' ? visit(c) : joinClan(c)); d.appendChild(b); el.appendChild(d); } };
    Clan.board().then(fill).catch(e => { const el = panel.querySelector('#bList'); if (el) el.textContent = errText(e); });
    panel._fill = fill;
  }
  /* ---------- GPS: أسهم على الأرض في الشوارع لحدي الوجهة (بدل النقل الفوري) ---------- */
  const gpsHud = document.createElement('div'); gpsHud.style.cssText = 'position:absolute;top:calc(92px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(10,12,18,.85);color:#fff;border:1px solid #e0b42f;border-radius:14px;padding:6px 12px;font-size:14px;display:none;z-index:6;gap:8px;align-items:center;direction:rtl';
  gpsHud.innerHTML = '<span>🧭</span><b id="gpsT"></b><button style="background:#ffffff22;color:#fff;border:0;border-radius:8px;padding:3px 9px;font:inherit">✕</button>'; root.appendChild(gpsHud);
  const chev = new THREE.Shape(); chev.moveTo(0, .9); chev.lineTo(.8, -.5); chev.lineTo(0, -.1); chev.lineTo(-.8, -.5); chev.closePath();
  const gpsMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .95, side: THREE.DoubleSide, depthWrite: false });
  const gpsMeshes = []; for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.ShapeGeometry(chev), gpsMat); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 5; scene.add(m); gpsMeshes.push(m); }
  const nearLine = (v, off, step) => Math.round((v - off) / step) * step + off;   // شوارع الخريطة: x = 40k+20 , z = 40m
  let nav = null;
  function gpsTo(T, label) {
    const sx0 = nearLine(me.x, 20, CELL), sz0 = nearLine(me.z, 0, CELL), sz1 = nearLine(T.z, 0, CELL), sx1 = nearLine(T.x, 20, CELL);
    const W = [{ x: me.x, z: sz0 }, { x: sx1, z: sz0 }, { x: sx1, z: sz1 }, { x: T.x, z: sz1 }, { x: T.x, z: T.z }];
    nav = { W, T, label, i: 0 }; cam.on = 0; closePanel(); say('🧭 اتبع الأسهم الصفراء لـ ' + label, 2500);
  }
  function gpsStop() { nav = null; gpsHud.style.display = 'none'; gpsMeshes.forEach(m => (m.visible = false)); }
  gpsHud.querySelector('button').onclick = gpsStop;
  function gpsUpdate(t) {
    if (!nav) return;
    const dT = Math.hypot(nav.T.x - me.x, nav.T.z - me.z);
    if (dT < 4) { say('✅ وصلت ' + nav.label, 2500); gpsStop(); return; }
    while (nav.i < nav.W.length - 1 && Math.hypot(nav.W[nav.i].x - me.x, nav.W[nav.i].z - me.z) < 3.5) nav.i++;
    const pts = [{ x: me.x, z: me.z }, ...nav.W.slice(nav.i)]; let rest = 0; for (let i = 1; i < pts.length; i++) rest += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    gpsHud.style.display = 'flex'; gpsHud.querySelector('#gpsT').textContent = nav.label + ' — ' + Math.round(rest) + ' م';
    let n = 0, seg = 0, off = 2.5 + (t * 3 % 3.5);   // الأسهم بتتحرك للأمام
    while (n < gpsMeshes.length && seg < pts.length - 1) {
      const a = pts[seg], b = pts[seg + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
      if (off > L) { off -= L; seg++; continue; }
      const k = off / L, m = gpsMeshes[n++]; m.position.set(a.x + (b.x - a.x) * k, .12, a.z + (b.z - a.z) * k);
      m.rotation.z = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI; m.visible = true; off += 3.5;
    }
    for (; n < gpsMeshes.length; n++) gpsMeshes[n].visible = false;
  }
  function visit(c, force) {
    if (!force) { const p = plotCenter(+c.id.slice(1)), own = clan && c.id === clan.id; return gpsTo({ x: p.x + (own ? 2 : 0), z: p.z + (own ? 6 : HALF + 3) }, own ? 'أرض الكلان' : 'كلان ' + c.name); }
 const p = plotCenter(+c.id.slice(1)), own = clan && c.id === clan.id; me.x = p.x + (own ? 2 : 0); me.z = p.z + (own ? 6 : HALF + 3); me.ry = Math.PI; cam.on = 0; closePanel(); refreshNear(c.id); say('🚶 وصلت أرض ' + c.name, 2000); }
  async function joinClan(c) {
    try { await Clan.join(ids.uid, ids.pid, o.me.name, c.id); clan = c; big('🛡 انضميت لـ ' + c.name, 1800); afterClanChange(); visit(c, true); }
    catch (e) { say('تعذّر الانضمام: ' + errText(e), 3000); }
  }
  function afterClanChange() { clanB = null; war = null; resUI(); warUI(); loadWar(); connect().catch(() => {}); if (clan) refreshNear(clan.id); }
  panel.addEventListener('click', async e => {
    const vb = e.target.closest('[data-veh]');
    if (vb) { const r = buyVehicle(vb.dataset.veh, o.garage); if (r.ok) boardUI('garage'); else { const m = panel.querySelector('#gMsg'); if (m) m.textContent = '❌ ' + r.msg; } return; }
    const b = e.target.closest('[data-p],[data-col],[data-flag]'); if (!b) return;
    if (b.dataset.p === 'parkCar') { parkCar(); return; }
    if (b.dataset.flag !== undefined && !b.dataset.p) { panel.dataset.flag = b.dataset.flag; panel.querySelectorAll('[data-flag]').forEach(x => x.classList.toggle('on', x === b)); return; }
    if (b.dataset.col) { panel.dataset.col = b.dataset.col; panel.querySelectorAll('[data-col]').forEach(x => (x.style.outline = x === b ? '3px solid #fff' : '')); return; }
    const p = b.dataset.p;
    if (p === 'sol:buy') buySoldier();
    else if (p === 'bk:dep' || p === 'bk:wd' || p === 'bk:pay') bankAct(p, b.dataset.to);
    else if (p === 'close') closePanel();
    else if (p.startsWith('t:')) boardUI(p.slice(2));
    else if (p.startsWith('b:')) startBuild(p.slice(2));
    else if (p === 'home') { visit(clan); }
    else if (p === 'find') { const n = panel.querySelector('#fName').value.trim(); if (n) Clan.find(n).then(l => panel._fill(l)).catch(() => {}); }
    else if (p === 'create') {
      const name = panel.querySelector('#cnName').value.trim(), tag = (panel.querySelector('#cnTag').value.trim() || name.slice(0, 3)).slice(0, 4), out = panel.querySelector('#cnMsg');
      if (name.length < 2) { out.textContent = 'اكتب اسم (حرفين على الأقل)'; return; }
      b.disabled = true; out.textContent = 'بنبحث عن أرض فاضية…';
      try {
        if ((await Clan.find(name)).length) { out.textContent = 'الاسم ده مستخدم — اختار اسم تاني'; b.disabled = false; return; }
        const cid = await Clan.create(ids.uid, ids.pid, o.me.name, name, tag, panel.dataset.col, panel.querySelector('#cnOpen').checked, panel.dataset.flag || '');
        clan = await Clan.get(cid); big('🚩 كلان ' + name + ' اتأسس!', 2200); afterClanChange(); visit(clan, true);
      } catch (err) { out.textContent = 'تعذّر: ' + errText(err); b.disabled = false; }
    }
    else if (p === 'saveInfo') { try { const c = { ...clan, msg: panel.querySelector('#cMsg').value.trim().slice(0, 80), open: panel.querySelector('#cOpen').checked ? '1' : '0', flag: okFlag(panel.dataset.flag) ? panel.dataset.flag : '' }; delete c.id; const flagChanged = (clan.flag || '') !== c.flag; await Clan.setInfo(clan.id, c); Object.assign(clan, c);
        if (flagChanged) { const d = await Clan.builds(clan.id); if (d) { d.flag = c.flag; await Clan.saveBuilds(clan.id, d, d.ut); clanB = d; renderPlot(clan.id, d); resUI(); rtc && rtc.reliable({ t: 'bld', c: clan.id }); } } say('✔ اتحفظ', 1500); } catch (err) { say(errText(err), 2500); } }
    else if (p === 'leave') {
      if (!confirm(clan.leader === ids.uid ? 'متأكد؟ الكلان وكل مبانيه بيتحذفوا.' : 'تطلع من الكلان؟')) return;
      try { if (clan.leader === ids.uid) await Clan.disband(clan.id, ids.uid); else await Clan.leave(ids.uid); const old = clan.id; clan = null; plots.delete(old); refreshNear(old); closePanel(); say('طلعت من الكلان', 2000); afterClanChange(); }
      catch (err) { say(errText(err), 2500); }
    }
    else if (p === 'declare') {
      const n = panel.querySelector('#wName').value.trim(), out = panel.querySelector('#wMsg'); if (!n) return;
      if (war) { out.textContent = 'عندكم حرب شغالة.'; return; }
      b.disabled = true;
      try {
        const t = (await Clan.find(n)).find(c => c.id !== clan.id); if (!t) { out.textContent = 'ما لقينا كلان بالاسم ده'; b.disabled = false; return; }
        const tw = (await Clan.wars(t.id)).find(w => w.ends > Date.now()); if (tw) { out.textContent = 'الكلان ده في حرب هسي'; b.disabled = false; return; }
        await Clan.declare(clan, t); out.textContent = '⚔️ اتعلنت الحرب!'; await loadWar(); closePanel();
      } catch (err) { out.textContent = errText(err); b.disabled = false; }
    }
  });

  /* ---- أزرار ---- */
  let actSig = '';
  function nearBuilding() {
    if (!clan) return null; const rec = plots.get(clan.id); if (!rec || !rec.data) return null;
    const c = plotCenter(+clan.id.slice(1)); let best = -1, bd = 3.5;
    rec.data.b.forEach(([t, x, z], n) => { if (t === 'flag' || !BUILDS[t]) return; const d = Math.hypot(c.x + x - me.x, c.z + z - me.z) - Math.max(BUILDS[t].sx, BUILDS[t].sz) / 2; if (d < bd) { bd = d; best = n; } });
    return best >= 0 ? { n: best, t: rec.data.b[best][0] } : null;
  }
  function actions() {
    const list = [];
    if (dead) list.push(['', '💀 ' + Math.ceil(dead)]);
    else {
      if (ghost) { actsEl.innerHTML = '<button data-z="ghostno">✕ إلغاء البناء</button>'; actSig = 'g'; return; }
      if (up.on) list.push(['scope', up.scope ? '🔙 رجّع النظر' : '🔭 منظار'], ['down', '⬇️ نزول']);
      else if (inh.on) { if (nearBed()) list.push(['sleep', inh.sleep > 0 ? '💤 نايم…' : '🛏 نام']); list.push(['leavehouse', '🚪 اطلع من البيت']); }
      else if (drv.on) list.push(['driveout', '⬇️ انزل من العربية']);
      else {
      { const nc = nearCar(); if (nc) list.push(['drivein', '🚗 اركب العربية']); }
      if (war && clan && sols.length) { if (solOrder) list.push(['scancel', '⛔ أوقف أمر الجنود']); else list.push(['sorder', '🎯 أمر الجنود يدمّروا اللي قدامي']); }
      if (clan && sols.length && nearSoldier()) list.push(['sfollow', solFollow ? '⏹ الجنود يقفوا مكانهم' : '🫡 الجنود يتبعوني']);
      if (clan && sols.length && inMyPlot()) list.push(['srally', '📍 حط نقطة تجمع الجنود هنا']);
      if (inMyPlot()) { list.push(['upgrade', '🛠 طوّر ' + WEAPONS[wpn.eq].n]); if (Object.keys(WEAPONS).filter(k => wpn.lv[k]).length > 1) list.push(['cycle', '🔁 بدّل السلاح']); }
      if (nearOwnTower()) list.push(['climb', '🪜 اطلع البرج']);
      if (nearOwnHouse()) list.push(['enter', '🚪 ادخل البيت']);
      { const pr = nearProc(); if (pr) list.push(pr.t === 'refin' ? ['refine', '⚙️ صفّي الحديد'] : pr.t === 'mill' ? ['mill', '🪚 انشر الخشب'] : ['ammo', '🔫 اصنع ذخيرة']); }
      if (nearNode()) list.push(['gather', nearNode().t === 'w' ? '🪓 اقطع' : '⛏ اجمع حديد']);
      if (Math.hypot(me.x - HUB.x, me.z - HUB.z) < 5) list.push(['board', '📜 اللوحة']);
      if (inMyPlot()) list.push(['build', '🔨 ابني']);
      const rec = clan && plots.get(clan.id);
      if (rec && rec.stores && rec.stores.some(s => Math.hypot(s.x - me.x, s.z - me.z) < 5)) list.push(['dep', '📦 خزّن'], ['wd', '📤 اسحب']);
      const nb = inMyPlot() && nearBuilding(); if (nb) list.push(['demo:' + nb.n, '🔨 اهدم ' + BUILDS[nb.t].n]);
      if (war) list.push(['atk', '⚔️ اضرب']);
      if (clan && !inMyPlot()) list.push(['home', '🚩 أرضنا']);
      if (!clan && Math.hypot(me.x - HUB.x, me.z - HUB.z) > 30) list.push(['hub', '📜 للساحة']);
      }
    }
    const sig = list.map(x => x.join()).join('|'); if (sig === actSig) return; actSig = sig;
    if (mySol > 0) list.push(['tac', '🧭 ' + TAC_LBL[solTac]]);
    { const rp = nearRepair(); if (rp) list.push(['repair', '🔧 صلّح (' + repairCost(rp) + ' خشب)']); }
    list.push(['sigs', '📣 إشارة']);
    actsEl.innerHTML = list.map(([id, t]) => `<button data-z="${id}">${t}</button>`).join('');
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || panel.contains(b)) return; const d = b.dataset;
    if (d.a === 'exit') api.onExit && api.onExit();
    else if (d.a === 'board') { panel.classList.contains('hidden') ? boardUI() : closePanel(); }
    else if (d.a === 'mic') {
      if (!rtc) return;
      if (!rtc.stream) { rtc.mic().then(() => { if (rtc.stream) { rtc.setMic(true); for (const p of rtc.peers.values()) rtc.drop(p.info.pid, true); say('🎙 المايك اشتغل'); b.textContent = '🎙'; } else say('🎙 المايك ممنوع'); }); return; }
      rtc.setMic(!rtc.micOn); b.textContent = rtc.micOn ? '🎙' : '🔇';
    }
    else if (d.sg !== undefined) { if (d.sg && SIGS[d.sg]) { rtc && rtc.reliable({ t: 'sig', k: d.sg }); say('📣 ' + SIGS[d.sg], 2000); } actSig = ''; }
    else if (d.g === 'ok') confirmBuild(); else if (d.g === 'rot') { if (ghost) ghost.r = (ghost.r + 1) & 3; } else if (d.g === 'no') cancelGhost();
    else if (d.z) {
      const z = d.z;
      if (z === 'repair') { doRepair(); return; }
      if (z === 'tac') { const k = Object.keys(TAC_LBL); solTac = k[(k.indexOf(solTac) + 1) % k.length]; say('🧭 التكتيك: ' + TAC_LBL[solTac], 2000); actSig = ''; return; }
      if (z === 'sigs') { actsEl.innerHTML = Object.entries(SIGS).map(([k, v]) => '<button data-sg="' + k + '">' + v + '</button>').join('') + '<button data-sg="">✕</button>'; return; }
      if (z === 'sorder') orderSoldiers();
      else if (z === 'srally') setRally();
      else if (z === 'sfollow') { solFollow = !solFollow; say(solFollow ? '🫡 الجنود بيتبعوك' : '⏹ الجنود وقفوا في نقطة التجمع', 1500); }
      else if (z === 'scancel') { solOrder = null; say('⛔ وقفت أمر الجنود', 1500); }
      else if (z === 'climb') climbUp(); else if (z === 'down') climbDown(); else if (z === 'enter') enterHouse(); else if (z === 'leavehouse') leaveHouse(); else if (z === 'drivein') boardCar(); else if (z === 'driveout') exitCar();
      else if (z === 'refine') refine('refin'); else if (z === 'mill') refine('mill'); else if (z === 'ammo') refine('factory');
      else if (z === 'ghostno') cancelGhost();
      else if (z === 'upgrade') upgradeWeapon(); else if (z === 'cycle') cycleWeapon();
      else if (z === 'sleep') { if (nearBed() && inh.sleep <= 0) { inh.sleep = 4; say('💤 نايم…', 1500); } } else if (z === 'scope') { if (up.on) up.scope = !up.scope; }
      else if (z === 'gather') gather(); else if (z === 'board') boardUI(); else if (z === 'build') boardUI('build'); else if (z === 'atk') attack();
      else if (z === 'dep') bank(1); else if (z === 'wd') bank(-1); else if (z === 'home') visit(clan); else if (z === 'hub') gpsTo({ x: HUB.x, z: HUB.z + 4 }, 'الساحة المركزية');
      else if (z.startsWith('demo:')) { if (confirm('تهدم المبنى؟ نص موارده بترجع للمخزن.')) demolish(clan.id, +z.slice(5)); }
      actSig = '';
    }
  });

  /* ---- تحكم (نفس الجزيرة) ---- */
  const keys = {}; let jx = 0, jy = 0, yaw = Math.PI, pitch = .42, joyId = null, lookId = null, lx = 0, ly = 0;
  const kd = e => { keys[e.code] = e.type === 'keydown'; if (e.type === 'keydown' && e.code === 'KeyF' && !up.on) { if (nearNode()) gather(); else if (war) attack(); } };
  addEventListener('keydown', kd); addEventListener('keyup', kd);
  const joy = $('.ijoy'), knob = joy.firstChild;
  const mv = e => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } jx = dx; jy = dy; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
  joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); mv(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) mv(e); });
  const jend = e => { if (e.pointerId === joyId) { joyId = null; jx = jy = 0; knob.style.transform = ''; } };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  cv.addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; yaw -= (e.clientX - lx) * .006; pitch = Math.max(.1, Math.min(1.2, pitch + (e.clientY - ly) * .004)); lx = e.clientX; ly = e.clientY; });
  const lend = e => { if (e.pointerId === lookId) lookId = null; };
  cv.addEventListener('pointerup', lend); cv.addEventListener('pointercancel', lend);
  function resize() { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  /* ---- خريطة صغيرة (200 متر حولك) ---- */
  const mx = mapCv.getContext('2d');
  function drawMap() {
    const S = 240 / 200, X = v => 120 + (v - me.x) * S, Z = v => 120 + (v - me.z) * S;
    mx.clearRect(0, 0, 240, 240); mx.save(); mx.beginPath(); mx.arc(120, 120, 118, 0, 7); mx.clip(); mx.fillStyle = '#4f7a35'; mx.fillRect(0, 0, 240, 240);
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      const i = r * COLS + q, c = plotCenter(i); if (Math.abs(c.x - me.x) > 120 || Math.abs(c.z - me.z) > 120) continue;
      const rec = plots.get('p' + i); mx.fillStyle = rec && rec.data ? rec.data.color : '#6f9450'; mx.globalAlpha = rec && rec.data ? .85 : 1; mx.fillRect(X(c.x - HALF), Z(c.z - HALF), PLOT * S, PLOT * S); mx.globalAlpha = 1;
      if (clan && 'p' + i === clan.id) { mx.strokeStyle = '#fff'; mx.lineWidth = 3; mx.strokeRect(X(c.x - HALF), Z(c.z - HALF), PLOT * S, PLOT * S); }
    }
    mx.font = '16px system-ui'; mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillText('📜', X(HUB.x), Z(HUB.z));
    for (const q of others.values()) if (q.got) { mx.fillStyle = q.enemy ? '#ff4a3a' : '#ffd24a'; mx.beginPath(); mx.arc(X(q.x), Z(q.z), 4.5, 0, 7); mx.fill(); }
    mx.translate(120, 120); mx.rotate(-me.ry + Math.PI); mx.fillStyle = '#fff'; mx.strokeStyle = '#e02b2b'; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(0, -9); mx.lineTo(6, 6); mx.lineTo(0, 3); mx.lineTo(-6, 6); mx.closePath(); mx.fill(); mx.stroke();
    mx.restore();
  }

  /* عربية بسيطة للماب (تشتغل حتى لو فتحته من الشاشة الرئيسية): هيكل + كابينة + 4 عجلات بلون حسب الموديل */
  function simpleCar(T, mid) {
    const col = { corolla: 0xf1f1f3, hilux: 0xcdb687, moto_red: 0xc4222b, moto_sand: 0xc9b48a }[mid] || 0x888888;
    const g = new T.Group(), body = new T.MeshStandardMaterial({ color: col, roughness: .5, metalness: .2 });
    const dark = new T.MeshStandardMaterial({ color: 0x222228, roughness: .8 });
    const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    if (mid && mid.startsWith('moto')) {
      add(new T.BoxGeometry(.5, .6, 1.6), body, 0, .6, 0);
      add(new T.BoxGeometry(.3, .3, .3), dark, 0, 1.1, -.2);
      add(new T.CylinderGeometry(.35, .35, .12, 24).rotateZ(Math.PI / 2), dark, 0, .35, .6);
      add(new T.CylinderGeometry(.35, .35, .12, 24).rotateZ(Math.PI / 2), dark, 0, .35, -.6);
    } else {
      add(new T.BoxGeometry(1.8, .6, 3.6), body, 0, .7, 0);
      add(new T.BoxGeometry(1.5, .55, 1.8), body, 0, 1.25, -.2);
      add(new T.BoxGeometry(1.55, .42, 1.5), dark, 0, 1.25, -.2);
      for (const [x, z] of [[-.85, 1.2], [.85, 1.2], [-.85, -1.2], [.85, -1.2]])
        add(new T.CylinderGeometry(.4, .4, .3, 24).rotateZ(Math.PI / 2), dark, x, .4, z);
    }
    return g;
  }
  /* عربية اللاعب: بتنحط برا السور جنب القطعة (عند الحد الجنوبي)، واحدة لكل لاعب */
  async function parkCar() {
    let own = {}; try { own = JSON.parse(localStorage.ls_garage || '{}'); } catch {}
    const mid = ['corolla', 'hilux', 'moto_red', 'moto_sand'].find(k => own[k]);
    if (!mid) { say('ما عندك عربية من المعرض — اشتري واحدة الأول', 2500); return; }
    try {
      const d = await Clan.builds(clan.id); if (!d) throw new Error('GONE');
      d.b = d.b.filter(b => !(b[0] === 'car' && String(b[4] || '').startsWith(ids.pid + '|')));
      d.b.push(['car', 0, HALF + 3, 0, ids.pid + '|' + mid]);
      await Clan.saveBuilds(clan.id, d, d.ut); clanB = d; renderPlot(clan.id, d);
      say('🚗 العربية اتحطت برا السور', 2500); rtc && rtc.reliable({ t: 'bld', c: clan.id });
    } catch (e) { say('تعذّر الحفظ: ' + e.message, 2500); }
  }

  /* ---- العربيات: تركب وتسوق في أي أرض (محلي للجلسة، ما بتتحفظ مكانها) ---- */
  const drv = { on: false, c: null, x: 0, z: 0, ry: 0, sp: 0 };
  function nearCar() {
    let best = null, bd = 3.2;
    for (const rec of plots.values()) for (const c of rec.cars || []) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function boardCar() {
    const c = nearCar(); if (!c || drv.on || up.on || inh.on || ghost || dead) return;
    drv.on = true; drv.c = c; drv.x = c.x; drv.z = c.z; drv.ry = me.ry; drv.sp = 0;
    scene.attach(c.m); c.m.position.set(c.x, 0, c.z); c.m.rotation.y = drv.ry;
    say('🚗 ركبت — W/S تحرك، A/D توجيه', 2200);
  }
  function exitCar() {
    if (!drv.on) return;
    const side = drv.ry + Math.PI / 2;
    me.x = drv.x + Math.sin(side) * 2.6; me.z = drv.z + Math.cos(side) * 2.6; me.vx = me.vz = 0; me.v = 0;
    drv.c.x = drv.x; drv.c.z = drv.z; drv.c.m.position.set(drv.x, 0, drv.z);
    drv.on = false; drv.c = null; drv.sp = 0; me.a.visible = !dead && !inh.on; cam.on = 0;
    say('⬇️ نزلت من العربية', 1500);
  }
  function drivingStep(dt, ix, iy) {
    const fw = -iy, target = fw > .1 ? 14 : fw < -.1 ? -6 : 0;
    drv.sp += (target - drv.sp) * Math.min(1, dt * (Math.abs(target) > Math.abs(drv.sp) ? 2.2 : 3.5));
    if (Math.abs(drv.sp) > .3) drv.ry += ix * dt * 1.9 * (drv.sp > 0 ? 1 : -1) * Math.min(1, Math.abs(drv.sp) / 6);
    const nx = drv.x + Math.sin(drv.ry) * drv.sp * dt, nz = drv.z + Math.cos(drv.ry) * drv.sp * dt;
    const [cx, cz] = collide(nx, nz);
    if (!inMap(cx, cz)) drv.sp = 0;
    else { if (cx !== nx || cz !== nz) drv.sp *= .2; drv.x = cx; drv.z = cz; }
    drv.c.x = drv.x; drv.c.z = drv.z; drv.c.m.position.set(drv.x, 0, drv.z); drv.c.m.rotation.y = drv.ry;
    me.x = drv.x; me.z = drv.z; me.ry = drv.ry; me.vx = Math.sin(drv.ry) * drv.sp; me.vz = Math.cos(drv.ry) * drv.sp; me.v = Math.abs(drv.sp);
  }

  // برج شبكة كبير في وسط الجزيرة مكتوب عليه «LAST SIGNAL — آخر إشارة» (علامة للجزيرة)
  function buildLattice() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa1aa, roughness: .35, metalness: .9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: .5, metalness: .8 });
    const H = 34, B0 = 3.4, B1 = .7;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, .6, 24), new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: .95 }));
    base.position.y = .3; g.add(base);
    const up = new THREE.Vector3(0, 1, 0);
    for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const a = new THREE.Vector3(sx * B0 / 2, 0, sz * B0 / 2), b = new THREE.Vector3(sx * B1 / 2, H, sz * B1 / 2);
      const dir = b.clone().sub(a), len = dir.length();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, len, 6), steel);
      leg.position.copy(a).add(b).multiplyScalar(.5); leg.quaternion.setFromUnitVectors(up, dir.normalize()); g.add(leg);
    }
    for (let y = 2.5; y < H; y += 2.5) {   // حلقات أفقية وأقطار متقاطعة
      const t = y / H, w = B0 + (B1 - B0) * t;
      for (let k = 0; k < 4; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, .07, .07), dark);
        const ang = k * Math.PI / 2; bar.position.set(Math.cos(ang) * w / 2 * 0, y, 0);
        const side = new THREE.Mesh(new THREE.BoxGeometry(.07, .07, w), dark); side.position.y = y;
        if (k % 2 === 0) { bar.scale.x = 1; bar.position.z = w / 2 * (k === 0 ? 1 : -1); bar.rotation.y = 0; g.add(bar); }
        else { side.position.x = w / 2 * (k === 1 ? 1 : -1); g.add(side); }
      }
      if (y < H - 2.5) for (let k = 0; k < 4; k++) {   // قطريات بين الحلقات
        const y2 = y + 2.5, w2 = B0 + (B1 - B0) * (y2 / H), sx = k % 2 ? 1 : -1, sz = k < 2 ? 1 : -1;
        const a = new THREE.Vector3(sx * w / 2, y, sz * w / 2), b = new THREE.Vector3(-sx * w2 / 2, y2, -sz * w2 / 2);
        const d = b.clone().sub(a); const br = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, d.length(), 4), steel);
        br.position.copy(a).add(b).multiplyScalar(.5); br.quaternion.setFromUnitVectors(up, d.normalize()); g.add(br);
      }
    }
    // اللوحة: من الأربع جهات
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
    const grad = x.createLinearGradient(0, 0, 0, 512); grad.addColorStop(0, '#1a0608'); grad.addColorStop(1, '#050507');
    x.fillStyle = grad; x.fillRect(0, 0, 1024, 512);
    x.strokeStyle = '#ff3b30'; x.lineWidth = 14; x.shadowColor = '#ff3b30'; x.shadowBlur = 30; x.strokeRect(24, 24, 976, 464);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowBlur = 40;
    x.fillStyle = '#ffffff'; x.font = 'bold 150px sans-serif'; x.fillText('LAST SIGNAL', 512, 200);
    x.fillStyle = '#ff3b30'; x.font = 'bold 110px sans-serif'; x.fillText('آخر إشارة', 512, 360);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const panelM = new THREE.MeshStandardMaterial({ map: tex, emissive: 0x551010, emissiveMap: tex, emissiveIntensity: .9, roughness: .5 });
    for (let k = 0; k < 4; k++) {
      const pn = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), panelM);
      pn.position.set(0, 22, 0); pn.position.add(new THREE.Vector3(Math.sin(k * Math.PI / 2), 0, Math.cos(k * Math.PI / 2)).multiplyScalar(B0 * .9));
      pn.rotation.y = k * Math.PI / 2; g.add(pn);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    beacon.position.y = H + 3.2; g.add(beacon);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3, 6), steel); mast.position.y = H + 1.5; g.add(mast);
    return g;
  }
  const lattice = buildLattice(); lattice.position.set(0, 0, 0); scene.add(lattice);

  /* ---- الحلقة ---- */
  const cam = { p: new THREE.Vector3(), t: new THREE.Vector3(), on: 0 }, tmp = new THREE.Vector3();
  let raf = 0, last = performance.now(), sendT = 0, mapT = 0, uiT = 0, nearT = 0, warT = 0, towerT = 0;
  function collide(nx, nz) {
    for (const rec of plots.values()) for (const b of rec.cols) {
      if (b.gate && clan && rec.data && plotAt(b.x, b.z) === +clan.id.slice(1)) continue;   // البوابة بتفتح لأهل الكلان
      const px = .35, dx = nx - b.x, dz = nz - b.z, ox = b.hx + px - Math.abs(dx), oz = b.hz + px - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) nx += Math.sign(dx || 1) * ox; else nz += Math.sign(dz || 1) * oz; }
    }
    for (const q of nodes) if (q.t === 'w' && q.left > 0) { const dx = nx - q.x, dz = nz - q.z, d = Math.hypot(dx, dz), m = .45 * q.s + .3; if (d < m && d > 0) { nx = q.x + dx / d * m; nz = q.z + dz / d * m; } }
    return [nx, nz];
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    for (const f of decoTicks) f(dt, now / 1000);
    let ix = jx + ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0), iy = jy + ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0);
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    if (dead > 0) { dead -= dt; ix = iy = 0; if (drv.on) exitCar(); up.on = false; up.scope = false; if (inh.on) leaveHouse(); if (dead <= 0) { dead = 0; hp = MAX_HP; const h = home(); me.x = h.x + 2; me.z = h.z + 3; cam.on = 0; resUI(); say('رجعت لأرضكم', 1500); } }
    // لو اتحركت من البرج بأي طريقة (زيارة/تيليبورت) نزّلك
    if (up.on && (Math.abs(me.x - up.tx) > .6 || Math.abs(me.z - up.tz) > .6)) climbDown();
    // فوق البرج وقت الصعود/النزول: ما تتحرك
    const tgtY = up.on ? 7.15 : 0; me.y += (tgtY - me.y) * Math.min(1, dt * 6); if (Math.abs(tgtY - me.y) < .01) me.y = tgtY;
    if (up.on || me.y > .5 || inh.sleep > 0) { ix = iy = 0; }
    if (inh.sleep > 0) { inh.sleep -= dt; if (inh.sleep <= 0) { inh.sleep = 0; hp = MAX_HP; resUI(); say('☀️ صحيت — رجع دمك كامل', 2000); } }
    if (up.scope && !up.on) up.scope = false;
    const amp = (up.on || me.y > .5 || inh.sleep > 0) ? 0 : Math.min(1, l), want = amp < .08 ? 0 : amp < .55 ? amp / .55 * 2.2 : 2.2 + (amp - .55) / .45 * 3.6;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), dx = ix * cy + iy * sy, dz = -ix * sy + iy * cy, dl = Math.hypot(dx, dz) || 1;
    const k = Math.min(1, dt * 14); me.vx += (dx / dl * want - me.vx) * k; me.vz += (dz / dl * want - me.vz) * k;
    if (up.on || me.y > .05) { me.x += me.vx * dt; me.z += me.vz * dt; }   // فوق/طالع البرج: بدون تصادم مع جسمه
    else if (inh.on) { me.x = Math.max(inh.x - 2.1, Math.min(inh.x + 2.1, me.x + me.vx * dt)); me.z = Math.max(inh.z - 2.1, Math.min(inh.z + 2.1, me.z + me.vz * dt)); }   // جوه البيت: داخل الغرفة بس
    else { const [nx, nz] = collide(me.x + me.vx * dt, me.z + me.vz * dt); if (inMap(nx, nz)) { me.x = nx; me.z = nz; } }
    if (drv.on) drivingStep(dt, ix, iy);
    const spd = Math.hypot(me.vx, me.vz); me.v += (spd - me.v) * Math.min(1, dt * 12);
    if (spd > .35) { let d = Math.atan2(me.vx, me.vz) - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); me.ry += d * Math.min(1, dt * 11); }
    const u = me.a.userData; u.walkT += me.v * dt * 3.6; me.swing = Math.max(0, me.swing - dt);
    me.a.position.set(me.x, me.y, me.z); me.a.rotation.y = me.ry; me.a.visible = !dead && !inh.on && !drv.on;
    u.war = !!war && !dead;   // في حرب: وضعية السلاح الجاهز
    if (sols.length !== mySol) ensureSols();
    updSols(dt);
    if (solOrder && performance.now() > solFlushT) { solFlushT = performance.now() + 1500; flushSolDmg(); }
    animateCharacter(me.a, u.walkT, Math.min(1, me.v / 5.2)); gpsUpdate(now / 1000);
    if (me.swing > 0 && u.arms) u.arms[1].rotation.x = -2.2 * Math.sin(me.swing / .3 * Math.PI);
    if (clan) setTag(me.a, o.me.name, clan.tag, clan.color);
    if (ghost) ghostPlace();
    // الموارد بترجع بعد دقيقتين
    if ((nearT += dt) > 1) { nearT = 0; const t = performance.now(); for (const q of nodes) if (q.left <= 0 && q.back && t > q.back) { q.left = q.max; q.back = 0; q.fallAt = 0; fallers.delete(q); nodeMatrix(q, q.n); } refreshNear(); }
    // برج الحراسة: لو جوة أرض عدو في حرب وقريب من برجه، بيضربك
    if (war && !dead && (towerT += dt) > 1) {
      towerT = 0; const p = plotAt(me.x, me.z), foe = war.a === (clan && clan.id) ? war.b : war.a;
      if (p >= 0 && 'p' + p === foe) {
        const rec = plots.get(foe);
        if (rec && rec.towers.some(t => Math.hypot(t.x - me.x, t.z - me.z) < TOWER_R)) { say('🗼 برج العدو بيضربك!', 900); hurt(7, null); }
        if (rec && rec.traps && rec.traps.some(t => Math.hypot(t.x - me.x, t.z - me.z) < TRAP_R)) { say('⚠️ دُست فخ!', 900); hurt(10, null); }
      }
      // عيادتك: تعافي تدريجي وأنت واقف جوة أرضكم قريب منها
      if (clan && hp < MAX_HP && p >= 0 && 'p' + p === clan.id) {
        const own = plots.get(clan.id);
        if (own && own.clinics && own.clinics.some(c => Math.hypot(c.x - me.x, c.z - me.z) < CLINIC_R)) { hp = Math.min(MAX_HP, hp + 15); resUI(); }
      }
    }
    for (const [, q] of others) {
      if (!q.got) { q.a.visible = false; continue; } q.a.visible = true;
      const ox = q.x, oz = q.z; q.x += (q.tx - q.x) * Math.min(1, dt * 9); q.z += (q.tz - q.z) * Math.min(1, dt * 9);
      let d = q.tr - q.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); q.ry += d * Math.min(1, dt * 10);
      const s = Math.hypot(q.x - ox, q.z - oz) / Math.max(dt, .001); q.v += (Math.min(s, 8) - q.v) * Math.min(1, dt * 8);
      const qu = q.a.userData; qu.walkT += q.v * dt * 3.6; q.a.position.set(q.x, 0, q.z); q.a.rotation.y = q.ry; animateCharacter(q.a, qu.walkT, Math.min(1, q.v / 5.2));
      if (q.sw && qu.arms) qu.arms[1].rotation.x = -1.6;
      while (q.sa.length < q.sl.length) q.sa.push(avatar(q.ch, q.oo, 'جندي', true));
      while (q.sa.length > q.sl.length) scene.remove(q.sa.pop());
      q.sl.forEach((p, i) => { const a = q.sa[i]; a.position.set(p[0], 0, p[1]); a.rotation.y = p[2]; a.visible = true; animateCharacter(a, now / 300 + i, .6); });
    }
    for (const rec of plots.values()) for (const f of rec.cloths) { const pa = f.geometry.attributes.position; for (let n = 0; n < pa.count; n++) { const x = pa.getX(n); pa.setZ(n, Math.sin(now / 300 + x * 2.2) * .12 * (x + 1)); } pa.needsUpdate = true; }
    if (rtc && (sendT += dt) > .1) { sendT = 0; rtc.send({ t: 'p', sl: sols.map(s => [+s.x.toFixed(1), +s.z.toFixed(1), +s.ry.toFixed(2)]), x: +me.x.toFixed(2), z: +me.z.toFixed(2), r: +me.ry.toFixed(2), w: me.swing > 0 ? 1 : 0, c: clan ? clan.id : '', cn: clan ? clan.tag : '', cc: clan ? clan.color : '' }); }
    for (const q of fallers) { nodeMatrix(q, q.n); if (performance.now() - q.fallAt > 1000) fallers.delete(q); }
    if ((uiT += dt) > .2) { uiT = 0; try { actions(); } catch (err) { console.warn('actions', err); } ttlUpd();if (war) { warUI(); if (Date.now() > war.ends) { const w = war; loadWar().then(() => { if (!war) big(w.ka === w.kb ? '🤝 الحرب انتهت تعادل' : ((w.a === clan.id) === (w.ka > w.kb) ? '🏆 فزتوا بالحرب!' : '💀 خسرتوا الحرب'), 3500); }); war = null; } } }
    if ((warT += dt) > 20) { warT = 0; loadWar(); }
    if ((mapT += dt) > .3) { mapT = 0; drawMap(); }
    const dist = 6, cx = me.x + Math.sin(yaw) * dist * Math.cos(pitch), cz = me.z + Math.cos(yaw) * dist * Math.cos(pitch), ty = 1.4 + me.y, cy2 = ty + .1 + dist * Math.sin(pitch);
    if (!cam.on) { cam.on = 1; cam.p.set(cx, cy2, cz); cam.t.set(me.x, ty, me.z); }
    const ck = Math.min(1, dt * 9); cam.p.lerp(tmp.set(cx, cy2, cz), ck); cam.t.lerp(tmp.set(me.x, ty, me.z), ck);
    const scoping = up.on && up.scope && me.y > 6;
    if (scoping) {   // المنظار: العين فوق البرج، والاتجاه حسب السحب
      const e = -(pitch - .25) * .8, ce = Math.cos(e);   // السحب لتحت = تبص لتحت أكتر
      const eye = me.y + 3.3;   // فوق سقف البرج (القمة عند +2.75) عشان العين ما تبقى جوّاه
      cam.p.set(me.x, eye, me.z); cam.t.set(me.x - Math.sin(yaw) * ce * 40, eye + Math.sin(e) * 40, me.z - Math.cos(yaw) * ce * 40);
    }
    if (inh.on && !scoping) {   // جوه البيت: منظور الشخص الأول
      const e = -(pitch - .25) * .8, ce = Math.cos(e);
      cam.p.set(me.x, me.y + 1.5, me.z); cam.t.set(me.x - Math.sin(yaw) * ce * 5, me.y + 1.5 + Math.sin(e) * 5, me.z - Math.cos(yaw) * ce * 5);
    }
    const fovT = scoping ? 16 : 60;
    if (Math.abs(camera.fov - fovT) > .05) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
    scopeEl.style.display = scoping ? 'block' : 'none';
    camera.position.copy(cam.p); camera.lookAt(cam.t);
    sun.position.set(me.x + SUN.x * 80, SUN.y * 80, me.z + SUN.z * 80); sun.target.position.set(me.x, 0, me.z);
    renderer.render(scene, camera);
  }

  /* ---- البداية ---- */
  const lost = () => { if (live && api.onLost) { live = false; api.onLost('🌐 انقطع الإنترنت — رجعناك للوبي'); } };
  addEventListener('offline', lost);
  const ready = (async () => {
    say('جاري الاتصال…', 0); resUI();
    ids = await myIds();
    const m = await Clan.mine(ids.uid);
    if (m && m.clan) { clan = await Clan.get(m.clan); if (!clan) { await Clan.leave(ids.uid).catch(() => {}); say('كلانك القديم اتحل', 3000); } }
    const h = home(); me.x = h.x + 2; me.z = h.z + (clan ? 3 : 5); resUI();
    await loadWar(); refreshNear(clan && clan.id);
    if (!rtc) await connect();
    say(clan ? '🛡 أهلاً في أرض ' + clan.name : '📜 امشي للوحة في الساحة — أنشئ كلان أو انضم لواحد', 5000);
    if (!clan) setTimeout(() => boardUI('list'), 1200);
  })();
  ready.catch(() => {});
  raf = requestAnimationFrame(frame);

  const api = {
    root, ready, onExit: null, onLost: null, me, plots, nodes, Clan,
    get clan() { return clan; }, get war() { return war; }, inv,
    async dispose() {
      live = false; removeEventListener('offline', lost); cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', kd); removeEventListener('resize', resize);
      try { if (rtc) await rtc.leave(); } catch {}
      try { scene.traverse(x => { if (x.geometry) x.geometry.dispose(); const ms = x.material ? (Array.isArray(x.material) ? x.material : [x.material]) : []; ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }); } catch {}
      try { renderer.dispose(); renderer.forceContextLoss(); } catch {} root.remove();
    }
  };
  return api;
}
