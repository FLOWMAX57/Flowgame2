// نظام التقدّم: مهام يومية + مكافأة دخول متصاعدة + صندوق كل 4 ساعات + خبرة ومهارات + إنجازات
const KEY = 'ls_prog';
const DAY = 864e5, CHEST_MS = 4 * 3600e3;
const STREAK = [100, 150, 200, 300, 450, 600, 1500];
const POOL = [
  { k: 'kill', t: n => `اقتل ${n} زومبي`, n: [20, 35, 60], c: 3, grp: 'g' },
  { k: 'boss', t: () => 'اقتل حارس الوكر 👑', n: [1], c: 6, grp: 'g' },
  { k: 'crate', t: n => `افتح ${n} صناديق غنيمة`, n: [3, 5, 8], c: 8, grp: 'g' },
  { k: 'mission', t: n => `أكمل ${n} مهمة من القصة`, n: [1, 2], c: 40, grp: 'g' },
  { k: 'mins', t: n => `العب ${n} دقيقة`, n: [8, 15, 25], c: 6, grp: 'g' },
  { k: 'fish', t: n => `اصطد ${n} أسماك في جزيرة الأصدقاء 🎣`, n: [2, 4], c: 25, grp: 'i' },
  { k: 'deer', t: n => `اصطد ${n} غزال بالقوس 🦌`, n: [1, 3], c: 40, grp: 'i' },
  { k: 'buy', t: n => `اشترِ ${n} من التجار`, n: [2, 4], c: 20, grp: 'g' },
];
const ACH = [
  { id: 'k1', t: 'أول دم 🩸', d: 'اقتل أول زومبي', s: 'kills', n: 1, c: 50 },
  { id: 'k100', t: 'صائد الزومبي', d: 'اقتل 100 زومبي', s: 'kills', n: 100, c: 300 },
  { id: 'k1000', t: 'جيش لوحدك ⚔️', d: 'اقتل 1000 زومبي', s: 'kills', n: 1000, c: 2500 },
  { id: 'b1', t: 'قاتل الزعيم 👑', d: 'اقتل حارس الوكر', s: 'bosses', n: 1, c: 600 },
  { id: 'b10', t: 'سيّد الوكر', d: 'اقتل الزعيم 10 مرات', s: 'bosses', n: 10, c: 3000 },
  { id: 'c25', t: 'جامع الغنائم 📦', d: 'افتح 25 صندوق', s: 'crates', n: 25, c: 400 },
  { id: 'c150', t: 'لصّ محترف', d: 'افتح 150 صندوق', s: 'crates', n: 150, c: 2000 },
  { id: 'm5', t: 'الناجي', d: 'أكمل 5 مهام قصة', s: 'msn', n: 5, c: 500 },
  { id: 'f10', t: 'صيّاد سمك 🎣', d: 'اصطد 10 أسماك', s: 'fish', n: 10, c: 400 },
  { id: 'd5', t: 'قنّاص الغابة 🦌', d: 'اصطد 5 غزلان', s: 'deer', n: 5, c: 400 },
  { id: 'h5', t: 'ساعات الصمود ⏱', d: 'العب 300 دقيقة', s: 'mins', n: 300, c: 1500 },
  { id: 's7', t: 'مواظب 🔥', d: '7 أيام دخول متتالية', s: 'streakMax', n: 7, c: 1500 },
  { id: 'l10', t: 'مستوى 10', d: 'وصل المستوى 10', s: 'level', n: 10, c: 1000 },
  { id: 'l25', t: 'أسطورة', d: 'وصل المستوى 25', s: 'level', n: 25, c: 5000 },
  { id: 'd30', t: 'مهام الأيام ✅', d: 'أنجز 30 مهمة يومية', s: 'dailyDone', n: 30, c: 2000 },
];
export const SKILLS = [
  { id: 'spd', ic: '🏃', t: 'السرعة', d: '+3% سرعة حركة لكل مستوى', max: 5 },
  { id: 'arm', ic: '🛡', t: 'الصلابة', d: '−4% ضرر مستلَم لكل مستوى', max: 5 },
  { id: 'amo', ic: '🔫', t: 'الذخيرة', d: '+10% ذخيرة من الغنائم لكل مستوى', max: 5 },
  { id: 'coin', ic: '💰', t: 'الثروة', d: '+5% عملات لكل مستوى', max: 5 },
];
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const esc = s => String(s).replace(/[<>&]/g, '');

export function createProgress(api) {
  // api: { getCoins, addCoins, baseXp(), inGame(), toast(msg) }
  let S;
  try { S = JSON.parse(localStorage[KEY] || 'null'); } catch { S = null; }
  S = Object.assign({ xp: 0, streak: { n: 0, last: '', claimed: '' }, stats: {}, ach: {}, skills: {}, daily: { date: '', list: [] }, chest: 0, dailyDone: 0 }, S || {});
  const save = () => { try { localStorage[KEY] = JSON.stringify(S); } catch { } };
  const stat = k => S.stats[k] || 0;
  const levelOf = () => 1 + Math.floor(((api.baseXp ? api.baseXp() : 0) + S.xp) / 200);
  const spentSP = () => Object.values(S.skills).reduce((a, b) => a + b, 0);
  const sp = () => Math.max(0, levelOf() - 1 - spentSP());
  const skill = id => S.skills[id] || 0;

  // --- أيام ومهام ---
  function ensureDay() {
    const now = new Date(), today = dstr(now);
    if (S.streak.last !== today) {
      const y = dstr(new Date(now.getTime() - DAY));
      S.streak.n = S.streak.last === y ? S.streak.n + 1 : 1; S.streak.last = today;
      S.stats.streakMax = Math.max(stat('streakMax'), S.streak.n);
    }
    if (S.daily.date !== today) {
      const r = rng(hash(today) || 7), g = POOL.filter(p => p.grp === 'g'), i = POOL.filter(p => p.grp === 'i'), pick = (a, ex) => { let x; do { x = a[Math.floor(r() * a.length)]; } while (ex.includes(x)); return x; };
      const ch = []; ch.push(pick(g, ch)); ch.push(pick(g, ch)); ch.push(r() < .5 ? pick(i, ch) : pick(g, ch));
      S.daily = { date: today, list: ch.map(p => { const need = p.n[Math.floor(r() * p.n.length)]; return { k: p.k, need, have: 0, rew: Math.max(60, Math.round(need * p.c * 1.2)), done: false, got: false }; }) };
    }
    save();
  }
  const pdef = k => POOL.find(p => p.k === k);

  function gainXp(n) { const before = levelOf(); S.xp += n; const after = levelOf(); if (after > before) { api.toast(`⬆️ ترقّيت للمستوى ${after}! عندك نقطة مهارة`); checkAch(); } }
  function checkAch() {
    const lv = levelOf();
    for (const a of ACH) {
      if (S.ach[a.id]) continue;
      const v = a.s === 'level' ? lv : stat(a.s);
      if (v >= a.n) { S.ach[a.id] = 1; api.addCoins(a.c, true); gainXpRaw(40); api.toast(`🏅 إنجاز: ${a.t} (+${a.c} عملة)`); }
    }
  }
  function gainXpRaw(n) { S.xp += n; }

  function track(kind, n = 1) {
    ensureDay();
    const map = { kill: 'kills', boss: 'bosses', crate: 'crates', mission: 'msn', fish: 'fish', deer: 'deer', mins: 'mins' };
    if (map[kind]) S.stats[map[kind]] = stat(map[kind]) + n;
    let changed = false;
    for (const m of S.daily.list) if (m.k === kind && !m.done) { m.have = Math.min(m.need, m.have + n); if (m.have >= m.need) { m.done = true; changed = true; api.toast('✅ أنجزت مهمة يومية! افتح 🏅 واستلم مكافأتك'); } }
    if (kind === 'boss') gainXpRaw(60); if (kind === 'mission') gainXpRaw(30);
    checkAch(); save(); if (changed) badge();
  }

  // وقت اللعب الفعلي
  setInterval(() => { if (api.inGame && api.inGame() && !document.hidden) { track('mins', 0.5); S.stats.mins = Math.round(stat('mins') * 10) / 10; } }, 30000);

  // --- مكافآت ---
  const loginDay = () => Math.min(7, S.streak.n || 1);
  const loginReady = () => S.streak.claimed !== S.streak.last;
  function claimLogin() { if (!loginReady()) return 0; const c = STREAK[loginDay() - 1]; api.addCoins(c, true); S.streak.claimed = S.streak.last; gainXpRaw(25); save(); return c; }
  const chestLeft = () => Math.max(0, S.chest - Date.now());
  function claimChest() { if (chestLeft() > 0) return null; const c = 80 + Math.floor(Math.random() * 260), x = Math.random() < .15; api.addCoins(c, true); if (x) gainXp(80); S.chest = Date.now() + CHEST_MS; save(); return { c, x }; }
  function claimMission(i) { const m = S.daily.list[i]; if (!m || !m.done || m.got) return 0; m.got = true; api.addCoins(m.rew, true); S.dailyDone = stat('dailyDone') + 1; S.stats.dailyDone = S.dailyDone; gainXp(50); checkAch(); save(); return m.rew; }
  function buySkill(id) { const d = SKILLS.find(s => s.id === id); if (!d || sp() < 1 || skill(id) >= d.max) return false; S.skills[id] = skill(id) + 1; save(); return true; }

  function pending() {
    ensureDay();
    return (loginReady() ? 1 : 0) + (chestLeft() === 0 ? 1 : 0) + S.daily.list.filter(m => m.done && !m.got).length + (sp() > 0 ? 1 : 0);
  }
  let badgeEl = null; const badge = () => { if (badgeEl) { const n = pending(); badgeEl.textContent = n; badgeEl.classList.toggle('hidden', !n); } };

  // --- واجهة ---
  const CSS = `#prog{position:fixed;inset:0;z-index:9000;background:rgba(5,8,12,.82);display:flex;align-items:center;justify-content:center;font-family:Tahoma,Arial,sans-serif;direction:rtl;color:#fff}
  #prog.hidden{display:none}#prog .pbox{width:min(560px,96vw);max-height:92vh;overflow:auto;background:linear-gradient(#1a2620,#0e1612);border:1px solid #2f5a44;border-radius:18px;padding:14px;box-shadow:0 10px 50px #000}
  #prog h2{margin:0 0 8px;font-size:20px;display:flex;justify-content:space-between;align-items:center}#prog .px{background:#0006;border:0;color:#fff;font-size:20px;border-radius:50%;width:34px;height:34px}
  #prog .tabs{display:flex;gap:6px;margin-bottom:10px}#prog .tabs button{flex:1;background:#ffffff12;border:1px solid #ffffff22;color:#cfe;padding:8px 2px;border-radius:10px;font-size:13px}#prog .tabs button.on{background:#2b8a5a;color:#fff;border-color:#4fe09a}
  #prog .row{display:flex;align-items:center;gap:10px;background:#ffffff0d;border-radius:12px;padding:10px;margin:7px 0}#prog .row .m{flex:1;font-size:14px}#prog .row .s{font-size:11px;color:#9bd}
  #prog .bar{height:7px;background:#0007;border-radius:5px;margin-top:6px;overflow:hidden}#prog .bar i{display:block;height:100%;background:linear-gradient(90deg,#3ddc84,#b6ff6a)}
  #prog .go{background:linear-gradient(#ffd166,#e8a020);color:#2a1a00;border:0;border-radius:10px;padding:8px 14px;font-weight:700;font-size:13px}#prog .go[disabled]{background:#444;color:#999}
  #prog .days{display:flex;gap:5px;margin:8px 0}#prog .days div{flex:1;text-align:center;background:#ffffff10;border-radius:9px;padding:6px 0;font-size:11px}#prog .days .on{background:#2b8a5a}#prog .days .cur{outline:2px solid #ffd166}
  #prog .sum{font-size:12px;color:#9bd;margin:2px 0 6px}#prog .big{font-size:34px}#pbadge{position:absolute;top:-4px;left:-4px;min-width:18px;height:18px;border-radius:9px;background:#e8453a;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 3px}#pbadge.hidden{display:none}`;
  let root = null, tab = 'day', tmr = null;
  const fmtT = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return `${h}س ${pad(m)}د ${pad(s % 60)}ث`; };
  function render() {
    ensureDay(); const L = levelOf(), box = root.querySelector('.pbox');
    const tabs = [['day', '📅 اليوم'], ['skill', `⚡ المهارات${sp() ? ' (' + sp() + ')' : ''}`], ['ach', '🏅 الإنجازات']];
    let h = `<h2><span>🎯 مركز التحديات • مستوى ${L}</span><button class="px" data-a="x">✕</button></h2><div class="tabs">${tabs.map(t => `<button data-t="${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
    if (tab === 'day') {
      const day = loginDay();
      if (api.nextEvent) h += `<div class="row" style="background:#5a1a1a55"><div class="big">⏰</div><div class="m">الحدث القادم<div class="s">${esc(api.nextEvent())}</div></div></div>`;
      h += `<div class="sum">🔥 دخول متتالي: ${S.streak.n} يوم</div><div class="days">${STREAK.map((c, i) => `<div class="${i < day - (loginReady() ? 1 : 0) ? 'on' : ''} ${i === day - 1 ? 'cur' : ''}">يوم ${i + 1}<br><b>${c}</b></div>`).join('')}</div>`;
      h += `<div class="row"><div class="big">🎁</div><div class="m">مكافأة اليوم ${day}: <b>${STREAK[day - 1]}</b> عملة</div><button class="go" data-a="login" ${loginReady() ? '' : 'disabled'}>${loginReady() ? 'استلم' : 'استلمتها ✔'}</button></div>`;
      const cl = chestLeft();
      h += `<div class="row"><div class="big">📦</div><div class="m">صندوق الغنيمة المجاني<div class="s" id="pchest">${cl ? 'يتجهّز: ' + fmtT(cl) : 'جاهز!'}</div></div><button class="go" data-a="chest" ${cl ? 'disabled' : ''}>افتح</button></div>`;
      h += `<div class="sum" style="margin-top:12px">مهام اليوم (تتجدد كل يوم)</div>`;
      S.daily.list.forEach((m, i) => { const d = pdef(m.k); h += `<div class="row"><div class="m">${esc(d.t(m.need))}<div class="bar"><i style="width:${m.have / m.need * 100}%"></i></div><div class="s">${Math.floor(m.have)}/${m.need} • 🪙 ${m.rew} + خبرة</div></div><button class="go" data-a="msn" data-i="${i}" ${m.done && !m.got ? '' : 'disabled'}>${m.got ? '✔' : m.done ? 'استلم' : '…'}</button></div>`; });
    } else if (tab === 'skill') {
      h += `<div class="sum">نقاط المهارة المتاحة: <b>${sp()}</b> (تكسب نقطة مع كل مستوى)</div>`;
      for (const s of SKILLS) { const l = skill(s.id); h += `<div class="row"><div class="big">${s.ic}</div><div class="m"><b>${s.t}</b> — مستوى ${l}/${s.max}<div class="s">${s.d}</div><div class="bar"><i style="width:${l / s.max * 100}%"></i></div></div><button class="go" data-a="skill" data-id="${s.id}" ${sp() > 0 && l < s.max ? '' : 'disabled'}>+1</button></div>`; }
    } else {
      const got = ACH.filter(a => S.ach[a.id]).length; h += `<div class="sum">${got}/${ACH.length} إنجاز</div>`;
      for (const a of ACH) { const v = Math.min(a.n, a.s === 'level' ? L : stat(a.s)), ok = S.ach[a.id]; h += `<div class="row" style="${ok ? '' : 'opacity:.75'}"><div class="big">${ok ? '🏅' : '🔒'}</div><div class="m"><b>${a.t}</b><div class="s">${a.d} • 🪙 ${a.c}</div><div class="bar"><i style="width:${v / a.n * 100}%"></i></div></div><div class="s">${Math.floor(v)}/${a.n}</div></div>`; }
    }
    box.innerHTML = h;
  }
  function open() {
    if (!root) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); root = document.createElement('div'); root.id = 'prog'; root.className = 'hidden'; root.innerHTML = '<div class="pbox"></div>'; document.body.appendChild(root);
      root.addEventListener('click', e => { const b = e.target.closest('button,[data-a]'); if (e.target === root) return close(); if (!b) return; const a = b.dataset.a;
        if (b.dataset.t) { tab = b.dataset.t; render(); return; }
        if (a === 'x') close();
        else if (a === 'login') { const c = claimLogin(); if (c) api.toast(`🎁 استلمت ${c} عملة`); }
        else if (a === 'chest') { const r = claimChest(); if (r) api.toast(`📦 ${r.c} عملة${r.x ? ' + خبرة 🎉' : ''}`); }
        else if (a === 'msn') { const c = claimMission(+b.dataset.i); if (c) api.toast(`✅ +${c} عملة`); }
        else if (a === 'skill') { buySkill(b.dataset.id); }
        render(); badge(); api.onChange && api.onChange(); }); }
    root.classList.remove('hidden'); render(); clearInterval(tmr); tmr = setInterval(() => { const el = root.querySelector('#pchest'); if (el) { const l = chestLeft(); if (l) el.textContent = 'يتجهّز: ' + fmtT(l); else render(); } }, 1000);
  }
  function close() { if (root) root.classList.add('hidden'); clearInterval(tmr); badge(); }
  function mount(btn) { btn.style.position = 'relative'; badgeEl = document.createElement('span'); badgeEl.id = 'pbadge'; btn.appendChild(badgeEl); btn.onclick = open; badge(); setInterval(badge, 30000); let saw = false, waited = 0; const w = setInterval(() => { const m = document.getElementById('menu'), sp = document.getElementById('splash'); waited += 1; if (!loginReady()) return clearInterval(w); const vis = sp && !sp.classList.contains('hidden'); if (vis) saw = true; if (vis || !m || m.classList.contains('hidden')) return; if (saw || waited > 8) { clearInterval(w); open(); } }, 1000); }

  ensureDay(); checkAch();
  return { open, close, mount, track, level: levelOf, xp: () => S.xp, skill, sp, pending, badge,
    mult: { speed: () => 1 + .03 * skill('spd'), dmg: () => 1 - .04 * skill('arm'), ammo: () => 1 + .1 * skill('amo'), coin: () => 1 + .05 * skill('coin') } };
}
