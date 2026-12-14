// جزيرة الأصدقاء الكبيرة: عالم 3D + فعاليات (صيد سمك، رماية، صيد بالقوس، خيل، سباق، غروب من المنارة) + شبكة WebRTC وصوت قريبين
import { IslandRTC } from './rtdb.js';
import { DANCES } from './chars.js';
import { buildWorld, groundH, slopeAt, onLand, buildHorse, animateHorse, TRACK, MT, R_LAND } from './world.js';

const EMOJIS = ['👋', '😂', '❤️', '🔥', '👍', '💀'];
const FISH = [['سردين', .2, .6, 34], ['بلطي', .5, 1.5, 28], ['بياض', 1, 3, 18], ['قرموط', 2, 6, 12], ['تونة', 4, 12, 6], ['قرش صغير', 10, 30, 2]];
const RIDE_Y = .48, HEAR = 38;
const T = (s) => s;
const load = () => { try { return JSON.parse(localStorage.ls_isl || '{}'); } catch { return {}; } };
const save = (o) => { try { localStorage.ls_isl = JSON.stringify(o); } catch {} };
const fmt = (s) => (s / 60 | 0) + ':' + ('0' + (s % 60).toFixed(1)).slice(-4);

export function createIsland(THREE, o) {
  const { CHARS, buildCharacter, applyOutfit, animateCharacter } = o;
  const root = document.createElement('div'); root.id = 'isl';
  root.innerHTML = `<canvas></canvas>
  <div class="itop"><button class="ib" data-a="exit" aria-label="خروج">✕</button><div class="ttl"></div><button class="ib mic" data-a="mic" aria-label="المايك">🎙</button><button class="ib" data-a="dance" aria-label="رقص">💃</button></div>
  <canvas class="imap" width="240" height="240"></canvas>
  <div class="idance hidden">${Object.entries(DANCES).map(([k, v]) => `<button data-d="${k}">${v}</button>`).join('')}<button data-d="" class="stop">⏹ وقف</button></div>
  <div class="ipeers"></div><div class="imsg"></div><div class="imode hidden"></div><div class="ibig hidden"></div>
  <div class="ijoy"><i></i></div>
  <div class="iacts"></div>
  <div class="iemo">${EMOJIS.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s), cv = $('canvas'), msg = $('.imsg'), modeEl = $('.imode'), bigEl = $('.ibig'), actsEl = $('.iacts'), mapCv = $('.imap');
  const say = (t, ms = 4000) => { msg.textContent = t; msg.style.opacity = t ? 1 : 0; clearTimeout(say.t); if (t && ms) say.t = setTimeout(() => (msg.style.opacity = 0), ms); };
  const big = (t, ms = 1200) => { bigEl.textContent = t; bigEl.classList.toggle('hidden', !t); clearTimeout(big.t); if (t && ms) big.t = setTimeout(() => bigEl.classList.add('hidden'), ms); };

  const SH = o.quality !== 'low';
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: o.quality !== 'low', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, o.quality === 'low' ? 1 : 1.75));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .1, 520);
  scene.fog = new THREE.Fog(0xeba26f, 90, 380);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  if (SH) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  scene.add(new THREE.HemisphereLight(0xffd9b0, 0x2f4a66, 1.0));
  const sun = new THREE.DirectionalLight(0xffb870, 1.9); scene.add(sun, sun.target);
  if (SH) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 5; c.far = 160; sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; }
  const W = buildWorld(THREE, scene, { shadows: SH });
  const { seats, colliders, zones, targets, animals } = W;
  let ST = load(); ST = { fish: 0, bestFish: 0, bestName: '', pts: 0, deer: 0, foot: 0, horse: 0, ...ST };
  /* ---- لوحة الشرف: أفضل الأرقام (من الغرفة + محفوظة على الجهاز) ---- */
  ST.honor = ST.honor && typeof ST.honor === 'object' ? ST.honor : {};
  let honorT = 0;
  const HC = [['f', 'ثقل', 1, v => v + ' كجم'], ['p', 'نقاط', 1, v => v + ' نقطة'], ['d', 'صيد', 1, v => v + ' 🦌'], ['ft', 'جري', 0, v => v + ' ث'], ['h', 'فارس', 0, v => v + ' ث']];
  function updateHonor() {
    if (!W.honor) return;
    const all = [[o.me.name, { f: ST.bestFish, p: ST.pts, d: ST.deer, ft: ST.foot, h: ST.horse }]];
    for (const [, r] of others) if (r.st) all.push([r.name || 'لاعب', r.st]);
    let ch = false;
    HC.forEach(([k, , hi]) => { for (const [name, st] of all) { const v = st[k]; if (!v) continue; const cur = ST.honor[k]; if (!cur || (hi ? v > cur.v : v < cur.v)) { ST.honor[k] = { name: String(name).slice(0, 14), v }; ch = true; } } });
    if (ch) save(ST);
    W.honor.set(HC.map(([k, , , f]) => ST.honor[k] ? { name: ST.honor[k].name, val: f(ST.honor[k].v) } : null));
  }

  /* ---- لافتات ---- */
  function sprite(text, w = 1.8, h = .45, font = 'bold 30px system-ui,Tahoma') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = font; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 42); x.fillStyle = '#fff'; x.fillText(text, 128, 42);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, fog: false }));
    s.scale.set(w, h, 1); s.renderOrder = 10; return s;
  }
  const speakIcon = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#19d36b'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.font = '34px system-ui'; x.textAlign = 'center'; x.fillText('🎙', 32, 44); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, fog: false })); s.scale.set(.5, .5, 1); s.visible = false; s.renderOrder = 10; return s; };
  const bubble = (a, e, y = 2.9) => { const s = sprite(e, .9, .9, '44px system-ui'); s.position.set(0, y, 0); a.add(s); setTimeout(() => { a.remove(s); s.material.map.dispose(); s.material.dispose(); }, 2600); };

  /* ---- لاعبين + عدّة (صنارة/قوس/حصان) ---- */
  const woodM = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: .8 });
  function avatar(char, outfit, name) {
    const cfg = CHARS[char] || CHARS.rmox, a = buildCharacter(THREE, cfg); try { applyOutfit(a, outfit || {}); } catch {}
    const nm = sprite(name || '…'); nm.position.y = 2.35; a.add(nm); const sp = speakIcon(); sp.position.set(0, 2.78, 0); a.add(sp);
    const hand = a.userData.hands && a.userData.hands[0] || a;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.012, .025, 2.3, 5), woodM); rod.position.set(0, -.9, 0); rod.rotation.x = .35; rod.visible = false; hand.add(rod);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(.5, .022, 5, 18, Math.PI), woodM); bow.rotation.set(0, Math.PI / 2, Math.PI / 2); bow.position.set(0, -.25, 0); bow.visible = false; hand.add(bow);
    const horse = buildHorse(THREE, [0x8a5a33, 0x2e2a28, 0xe8e2d6, 0xb98349][(name || '').length % 4], 0x2b1a0e); horse.position.set(0, -RIDE_Y, 0); horse.visible = false; a.add(horse);
    Object.assign(a.userData, { nm, sp, walkT: 0, hT: 0, rod, bow, horse, pose: '' });
    scene.add(a); return a;
  }
  const sa = (Number(o.myPid) || 0) % 8 * .785;
  const me = { dance: '', mode: '', sit: -1, y: 0, vx: 0, vz: 0, turn: 0, v: 0, ry: sa + Math.PI, x: Math.sin(sa) * 6, z: Math.cos(sa) * 6, a: avatar(o.me.char, o.me.outfit, o.me.name) };
  const others = new Map();
  const addOther = (pid, i) => { let r = others.get(pid); if (!r) { r = { name: String(i.name || '').slice(0, 14), a: avatar(i.char, i.o, i.name), x: 0, z: 0, tx: 0, tz: 0, ry: 0, tr: 0, got: false, v: 0, sit: -1, y: 0, dance: '' }; r.a.visible = false; others.set(pid, r); } return r; };
  const gone = pid => { const r = others.get(pid); if (!r) return; scene.remove(r.a); others.delete(pid); chips(); };
  const pose = () => me.sit >= 0 ? '' : me.mode === 'ride' ? 'ride' : me.mode === 'fish' ? 'fish' : me.mode === 'bow' ? 'aim' : me.dance;
  const SIT_R = 1.9;

  /* ---- شبكة + صوت ---- */
  const rtc = new IslandRTC({
    room: o.room, name: o.me.name, char: o.me.char, outfit: o.me.outfit, ice: o.ice,
    on: {
      peer(pid, info, up, st) { if (st === 'closed' || st === 'failed') { gone(pid); return; } addOther(pid, info); if (up) say('✔ دخل ' + info.name, 2500); chips(); },
      left(pid) { gone(pid); },
      msg(pid, m) {
        const r = others.get(pid); if (!r) return;
        if (m.t === 'p') { if (!Number.isFinite(m.x) || !Number.isFinite(m.z) || !Number.isFinite(m.r) || Math.abs(m.x) > 200 || Math.abs(m.z) > 200) return; r.tx = m.x; r.tz = m.z; r.tr = m.r; r.sit = Number.isInteger(m.s) && m.s < seats.length ? m.s : -1; r.dance = typeof m.d === 'string' && m.d.length < 10 ? m.d : ''; if (!r.got) { r.got = true; r.x = m.x; r.z = m.z; r.ry = m.r; r.a.visible = true; } }
        else if (m.t === 'e') bubble(r.a, String(m.e).slice(0, 4));
        else if (m.t === 'st') { const n = v => (Number.isFinite(v) && v >= 0 && v < 1e5) ? +v : 0; r.st = { f: n(m.f), fn: String(m.fn || '').slice(0, 14), p: n(m.p), d: n(m.d), ft: n(m.ft), h: n(m.h) }; }
      },
      speaking(s) { speak = s; chips(true); }
    }
  });
  let speak = {};
  function chips(light) {
    const box = $('.ipeers'); const rows = [[rtc.pid, o.me.name + ' (أنا)', rtc.micOn && !!speak[rtc.pid], true]];
    for (const [pid, p] of rtc.peers) rows.push([pid, p.info.name, !!speak[pid], p.connected]);
    const sig = rows.map(r => r.join('|')).join(';'); if (light && chips.sig === sig) return; chips.sig = sig;
    box.innerHTML = rows.map(r => `<span class="${r[2] ? 'sp' : ''}${r[3] ? '' : ' wait'}">${r[2] ? '🔊' : '👤'} ${r[1].replace(/[<>&]/g, '')}${r[3] ? '' : ' …'}</span>`).join('');
    $('.ttl').textContent = (o.roomName || 'جزيرة') + ' • ' + (rtc.connectedCount() + 1) + ' لاعب';
  }
  function micUI() { const b = $('.mic'); b.classList.toggle('off', !rtc.stream || !rtc.micOn); b.textContent = rtc.stream && rtc.micOn ? '🎙' : '🔇'; }
  let live = true;
  const ready = (async () => {
    say('جاري الاتصال…', 0);
    await rtc.join();
    if (!live) { rtc.leave(); return; }
    micUI(); chips();
    if (rtc.micError) say(rtc.micError === 'NotAllowedError' ? '🎙 المايك ممنوع — اسمح له من إعدادات التطبيق' : '🎙 ما لقيت مايك — تقدر تسمع وتكتب إيموجي بس', 6000);
    else say('🎙 المايك شغال — الصوت بيعلى كل ما تقرب من صاحبك', 5000);
  })();
  ready.catch(() => {});
  const lost = () => { if (live && api.onLost) { live = false; api.onLost('🌐 انقطع الإنترنت — رجعناك للوبي'); } };
  addEventListener('offline', lost);
  const netT = setInterval(() => { if (!navigator.onLine || rtc.fails >= 4) lost(); }, 2000);

  /* ---- فعاليات ---- */
  const GY = (x, z) => groundH(x, z);
  const stopModes = (keepDance) => { if (me.mode === 'fish') fishStop(); if (me.mode === 'bow') me.mode = ''; me.mode = me.mode === 'ride' ? me.mode : ''; if (!keepDance) me.dance = ''; };
  // --- صيد سمك
  const fish = { phase: 'idle', t: 0, at: 0, bob: null, line: null };
  function fishStart() { if (me.sit >= 0) toggleSit(); me.dance = ''; me.mode = 'fish'; me.vx = me.vz = 0; fish.phase = 'idle'; modeUI(); }
  function fishStop() { fish.phase = 'idle'; if (fish.bob) { scene.remove(fish.bob); scene.remove(fish.line); fish.bob = fish.line = null; } me.mode = me.mode === 'fish' ? '' : me.mode; }
  function fishAct() {
    if (fish.phase === 'idle' || fish.phase === 'result') {
      fish.phase = 'wait'; fish.t = 0; fish.at = 2 + Math.random() * 4.5;
      const b = fish.bob || (fish.bob = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe02b2b })));
      b.position.set(me.x + Math.sin(me.ry) * 4.5, -.42, me.z + Math.cos(me.ry) * 4.5); scene.add(b);
      if (!fish.line) { { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); fish.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff })); } fish.line.frustumCulled = false; }
      scene.add(fish.line); say('🎣 اترمت — استنى السمكة…', 2000);
    } else if (fish.phase === 'wait') { say('سحبت بدري! ارمي تاني', 1800); fish.phase = 'idle'; scene.remove(fish.bob); scene.remove(fish.line); }
    else if (fish.phase === 'bite') {
      let r = Math.random() * 100, f = FISH[0]; for (const x of FISH) { if ((r -= x[3]) < 0) { f = x; break; } }
      const w = +(f[1] + Math.random() * (f[2] - f[1])).toFixed(1); ST.fish++; o.onEvent && o.onEvent('fish'); if (w > ST.bestFish) { ST.bestFish = w; ST.bestName = f[0]; } save(ST);
      big('🐟 ' + f[0] + ' ' + w + ' كجم', 2200); fish.phase = 'result'; scene.remove(fish.bob); scene.remove(fish.line); modeUI();
    }
  }
  // --- قوس (رماية + صيد)
  const ARROW_G = new THREE.CylinderGeometry(.015, .015, .9, 4), ARROW_M = new THREE.MeshBasicMaterial({ color: 0xf2e6c8 });
  const arrows = []; const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const bowStart = () => { if (me.sit >= 0) toggleSit(); me.dance = ''; me.mode = 'bow'; me.vx = me.vz = 0; say('🏹 اضغط على الهدف أو الغزال عشان ترمي', 4000); modeUI(); };
  let lastShot = 0;
  function shoot(px, py) {
    const now = performance.now(); if (now - lastShot < 550) return; lastShot = now;
    const r = cv.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const org = ray.ray.origin, d = ray.ray.direction; let best = 70, kind = '', obj = null, ring = 0;
    for (const t of targets) { if (d.x <= 0) break; const tt = (t.x - org.x) / d.x; if (tt <= 1 || tt >= best) continue; const py2 = org.y + d.y * tt, pz = org.z + d.z * tt, dist = Math.hypot(py2 - t.y, pz - t.z); if (dist < t.R) { best = tt; kind = 't'; obj = t; ring = Math.max(1, Math.min(5, Math.ceil((1 - dist / t.R) * 5))); } }
    for (const a of animals) { if (a.dead) continue; const cx = a.x - org.x, cy = GY(a.x, a.z) + 1.1 - org.y, cz = a.z - org.z, tp = cx * d.x + cy * d.y + cz * d.z; if (tp < 1 || tp >= best) continue; const dist = Math.hypot(cx - d.x * tp, cy - d.y * tp, cz - d.z * tp); if (dist < .9) { best = tp; kind = 'a'; obj = a; } }
    const to = org.clone().addScaledVector(d, kind ? best : 45), from = new THREE.Vector3(me.x, me.y + 1.5, me.z).addScaledVector(new THREE.Vector3(Math.sin(me.ry), 0, Math.cos(me.ry)), .5);
    const m = new THREE.Mesh(ARROW_G, ARROW_M); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()); scene.add(m);
    arrows.push({ m, from, to, t: 0, dur: Math.max(.15, from.distanceTo(to) / 70), kind, obj, ring, done: false });
    me.shot = .25;
  }
  function arrowHit(a) {
    if (a.kind === 't') { const p = [2, 4, 6, 8, 10][a.ring - 1]; ST.pts += p; save(ST); big('🎯 +' + p, 900); }
    else if (a.kind === 'a') { a.obj.dead = 18; a.obj.hp = 0; ST.deer++; o.onEvent && o.onEvent('deer'); save(ST); big('🦌 صيد! 🎯', 1200); }
    modeUI();
  }
  // --- خيل
  const rideStart = () => { if (me.sit >= 0) toggleSit(); me.dance = ''; fishStop(); me.mode = 'ride'; me.y += RIDE_Y; say('🐎 اركب! الجويستك للجري', 2500); modeUI(); };
  const rideStop = () => { me.mode = ''; modeUI(); };
  // --- سباق
  const race = { phase: 'idle', cd: 0, t0: 0, next: 0, ridden: false };
  function raceStart() { if (me.sit >= 0) toggleSit(); race.phase = 'count'; race.cd = 3.99; race.next = 0; race.ridden = me.mode === 'ride'; modeUI(); }
  function raceStop(m) { race.phase = 'idle'; W.beacon.visible = false; if (m) say(m, 2500); modeUI(); }
  function raceTick(dt, now) {
    if (race.phase === 'count') { const n = Math.ceil(race.cd); race.cd -= dt; if (Math.ceil(race.cd) !== n && race.cd > 0) big(String(Math.ceil(race.cd)), 700); if (race.cd <= 0) { race.phase = 'run'; race.t0 = now; big('انطلق! 🏁', 900); W.beacon.visible = true; } }
    if (race.phase === 'run') {
      const c = W.cps[race.next % 4]; W.beacon.position.x = c.x; W.beacon.position.z = c.z; W.beacon.position.y = GY(c.x, c.z) + 7; W.beacon.material.opacity = .18 + Math.sin(now / 150) * .06;
      if (Math.hypot(me.x - c.x, me.z - c.z) < 5.2) {
        race.next++; if (race.next >= 4 * TRACK.laps) {
          const t = (now - race.t0) / 1000, key = race.ridden || me.mode === 'ride' ? 'horse' : 'foot', best = ST[key], nb = !best || t < best; if (nb) { ST[key] = +t.toFixed(1); save(ST); }
          raceStop(); big((nb ? '🏆 رقم قياسي! ' : '🏁 ') + fmt(t), 3500);
        } else say('✔ نقطة ' + race.next + ' / ' + 4 * TRACK.laps, 1200);
      }
    }
  }
  /* ---- واجهة ---- */
  function modeUI() {
    let h = '';
    if (race.phase === 'count') h = `<b>🏁 استعد…</b><button data-x="rcancel">إلغاء</button>`;
    else if (race.phase === 'run') h = `<b>🏁 دورة ${Math.floor(race.next / 4) + 1}/${TRACK.laps} • نقطة ${race.next % 4 + 1}/4</b><span class="tm"></span><button data-x="rcancel">إلغاء</button>`;
    else if (me.mode === 'fish') h = `<b>🎣 ${fish.phase === 'wait' ? 'استنى…' : fish.phase === 'bite' ? '🐟 سحب!!' : 'جاهز'}</b><button data-x="fishact" class="go">${fish.phase === 'bite' ? 'اسحب!' : fish.phase === 'wait' ? 'اسحب' : 'ارمِ الصنارة'}</button><span>🐟 ${ST.fish}${ST.bestFish ? ' • الأكبر ' + ST.bestName + ' ' + ST.bestFish + 'كجم' : ''}</span><button data-x="stop">إنهاء</button>`;
    else if (me.mode === 'bow') h = `<b>🏹 اضغط على الهدف</b><span>🎯 ${ST.pts} • 🦌 ${ST.deer}</span><button data-x="stop">إنهاء</button>`;
    else if (me.mode === 'ride') h = `<b>🐎 راكب</b>${ST.horse ? `<span>أحسن وقت 🐎 ${fmt(ST.horse)}</span>` : ''}<button data-x="stop">انزل</button>`;
    modeEl.innerHTML = h; modeEl.classList.toggle('hidden', !h);
  }
  let actSig = '';
  function actions() {
    let list = [];
    if (me.sit >= 0) list = [['sit', '🧍 قف']];
    else if (!me.mode && race.phase === 'idle') {
      for (const z of zones) if (Math.hypot(z.x - me.x, z.z - me.z) < z.r && z.id !== 'sun' && !z.info) list.push([z.id, z.icon + ' ' + z.label]);
      if (nearSeat() >= 0) list.push(['sit', '🪑 اجلس']);
      if (Math.hypot(MT.x - 8.5 - me.x, MT.z - me.z) < 7) list.unshift(['sunhint', '🌅 اقعد وشوف الغروب']);
    } else if (me.mode === 'ride' && race.phase === 'idle') { const z = zones.find(q => q.id === 'race'); if (Math.hypot(z.x - me.x, z.z - me.z) < z.r) list.push(['race', '🏁 سباق']); }
    list = list.filter(x => x[0] !== 'sunhint');
    const sig = list.map(x => x.join()).join('|'); if (sig === actSig) return; actSig = sig;
    actsEl.innerHTML = list.map(([id, t]) => `<button data-z="${id}">${t}</button>`).join('');
  }
  const nearSeat = () => {
    let best = -1, bd = SIT_R; const taken = new Set([...others.values()].map(r => r.sit));
    seats.forEach((c, i) => { if (taken.has(i)) return; const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  function toggleSit() {
    if (me.sit >= 0) { const c = seats[me.sit]; me.x = c.x + Math.sin(c.ry) * .75; me.z = c.z + Math.cos(c.ry) * .75; me.sit = -1; return; }
    if (me.mode || race.phase !== 'idle') return;
    const i = nearSeat(); if (i >= 0) { me.sit = i; me.vx = me.vz = 0; me.dance = ''; }
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.e) { bubble(me.a, d.e); rtc.reliable({ t: 'e', e: d.e }); }
    else if (d.z) { ({ sit: toggleSit, fish: fishStart, bow: bowStart, hunt: bowStart, horse: rideStart, race: raceStart })[d.z]?.(); actSig = ''; }
    else if (d.x) { if (d.x === 'stop') { if (me.mode === 'ride') rideStop(); else { if (me.mode === 'fish') fishStop(); me.mode = ''; modeUI(); } } else if (d.x === 'fishact') fishAct(), modeUI(); else if (d.x === 'rcancel') raceStop('تم إلغاء السباق'); actSig = ''; }
    else if (d.a === 'dance') $('.idance').classList.toggle('hidden');
    else if (d.d !== undefined) { if (me.sit >= 0) toggleSit(); if (me.mode === 'fish') fishStop(); if (me.mode !== 'ride') me.mode = ''; me.dance = d.d; me.vx = me.vz = 0; $('.idance').classList.add('hidden'); modeUI(); }
    else if (d.a === 'exit') api.onExit && api.onExit();
    else if (d.a === 'mic') {
      if (!rtc.stream) { rtc.mic().then(() => { micUI(); if (rtc.stream) { for (const p of rtc.peers.values()) rtc.drop(p.info.pid, true); say('🎙 المايك اشتغل'); } else say('🎙 المايك ممنوع — اسمح له من إعدادات التطبيق', 5000); }); return; }
      rtc.setMic(!rtc.micOn); micUI(); say(rtc.micOn ? '🎙 المايك شغال' : '🔇 المايك مقفول', 2000);
    }
  });

  /* ---- تحكم ---- */
  const keys = {}; let jx = 0, jy = 0, yaw = sa, pitch = .38, joyId = null, lookId = null, lx = 0, ly = 0, tdown = null;
  const kd = e => { keys[e.code] = e.type === 'keydown'; };
  addEventListener('keydown', kd); addEventListener('keyup', kd);
  const joy = $('.ijoy'), knob = joy.firstChild;
  joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); mv(e); });
  const mv = e => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } jx = dx; jy = dy; knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; };
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) mv(e); });
  const jend = e => { if (e.pointerId === joyId) { joyId = null; jx = jy = 0; knob.style.transform = ''; } };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  cv.addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; tdown = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; if (tdown) tdown.moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); yaw -= (e.clientX - lx) * .006; pitch = Math.max(.08, Math.min(1.1, pitch + (e.clientY - ly) * .004)); lx = e.clientX; ly = e.clientY; });
  const lend = e => { if (e.pointerId !== lookId) return; lookId = null; if (e.type === 'pointerup' && tdown && tdown.moved < 10 && performance.now() - tdown.t < 380 && me.mode === 'bow') shoot(e.clientX, e.clientY); tdown = null; };
  cv.addEventListener('pointerup', lend); cv.addEventListener('pointercancel', lend);

  function resize() { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  /* ---- خريطة صغيرة ---- */
  const mx = mapCv.getContext('2d'), MS = 240 / 180;
  function drawMap() {
    const X = v => (v + 90) * MS, Z = v => (v + 90) * MS; mx.clearRect(0, 0, 240, 240);
    mx.save(); mx.beginPath(); mx.arc(120, 120, 118, 0, 7); mx.clip(); mx.fillStyle = '#1b6f98'; mx.fillRect(0, 0, 240, 240);
    mx.fillStyle = '#d9c590'; mx.beginPath(); mx.arc(X(0), Z(0), 72 * MS, 0, 7); mx.fill(); mx.fillStyle = '#5f9a45'; mx.beginPath(); mx.arc(X(0), Z(0), 62 * MS, 0, 7); mx.fill();
    mx.fillStyle = '#8a8378'; mx.beginPath(); mx.arc(X(MT.x), Z(MT.z), 20 * MS, 0, 7); mx.fill(); mx.fillStyle = '#b08a5a'; mx.beginPath(); mx.ellipse(X(TRACK.x), Z(TRACK.z), TRACK.a * MS, TRACK.b * MS, 0, 0, 7); mx.lineWidth = 6; mx.strokeStyle = '#b08a5a'; mx.stroke();
    mx.fillStyle = '#9c7a4a'; mx.fillRect(X(-1.3), Z(70), 2.6 * MS, 26 * MS);
    mx.font = '17px system-ui'; mx.textAlign = 'center'; mx.textBaseline = 'middle'; for (const z of zones) mx.fillText(z.icon, X(z.x), Z(z.z));
    for (const [pid, r] of others) if (r.got) { mx.fillStyle = speak[pid] ? '#19d36b' : '#ffd24a'; mx.beginPath(); mx.arc(X(r.x), Z(r.z), 5, 0, 7); mx.fill(); }
    mx.translate(X(me.x), Z(me.z)); mx.rotate(-me.ry + Math.PI); mx.fillStyle = '#fff'; mx.strokeStyle = '#e02b2b'; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(0, -9); mx.lineTo(6, 6); mx.lineTo(0, 3); mx.lineTo(-6, 6); mx.closePath(); mx.fill(); mx.stroke(); mx.restore();
  }

  /* ---- الحلقة ---- */
  const cam = { p: new THREE.Vector3(), t: new THREE.Vector3(), on: 0 }, tmp = new THREE.Vector3();
  let raf = 0, last = performance.now(), sendT = 0, mapT = 0, uiT = 0;
  const poseOf = (p) => p;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; const tsec = now / 1000;
    let ix = jx + ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0), iy = jy + ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0);
    if (keys.KeyE && !keys.held) { keys.held = 1; toggleSit(); } if (!keys.KeyE) keys.held = 0;
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    const amp = Math.min(1, l), riding = me.mode === 'ride';
    if (me.dance && amp > .3) me.dance = '';
    if (me.sit >= 0) for (const [pid, r] of others) if (r.sit === me.sit && Number(pid) < Number(rtc.pid)) { toggleSit(); say('المقعد انحجز قبلك', 2000); break; }   // تعارض: صاحب الرقم الأصغر يحتفظ بالمقعد
    if (me.sit >= 0 && amp > .35) toggleSit();
    if (me.mode === 'fish' && amp > .3) { fishStop(); modeUI(); }
    if (me.sit >= 0) {
      const c = seats[me.sit], k = Math.min(1, dt * 7); me.vx = me.vz = 0;
      me.x += (c.x - me.x) * k; me.z += (c.z - me.z) * k; me.y += (c.y - .9 - me.y) * k;
      let d = c.ry - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); me.ry += d * Math.min(1, dt * 8);
    } else {
      const gy = GY(me.x, me.z), ty = gy + (riding ? RIDE_Y : 0); me.y += (ty - me.y) * Math.min(1, dt * 16);
      const frozen = me.mode === 'fish' || race.phase === 'count';
      const vmax = riding ? 9.5 : 4.8, wk = riding ? 3 : 2;
      let want = frozen || amp < .08 ? 0 : amp < .55 ? amp / .55 * wk : wk + (amp - .55) / .45 * (vmax - wk);
      const sl = slopeAt(me.x, me.z); want *= 1 - Math.min(.45, Math.max(0, sl - .25) * .7);
      const sy = Math.sin(yaw), cy = Math.cos(yaw), dx = ix * cy + iy * sy, dz = -ix * sy + iy * cy, dl = Math.hypot(dx, dz) || 1;
      const tvx = dx / dl * want, tvz = dz / dl * want, k = Math.min(1, dt * (want > Math.hypot(me.vx, me.vz) ? (riding ? 5 : 13) : (riding ? 7 : 20)));
      me.vx += (tvx - me.vx) * k; me.vz += (tvz - me.vz) * k;
      let nx = me.x + me.vx * dt, nz = me.z + me.vz * dt;
      if (!onLand(nx, nz)) { if (onLand(nx, me.z)) nz = me.z; else if (onLand(me.x, nz)) nx = me.x; else { nx = me.x; nz = me.z; } }
      const pad = riding ? .75 : .35;
      for (const [cx, cz, cr] of colliders) { const ddx = nx - cx, ddz = nz - cz, d = Math.hypot(ddx, ddz), min = cr + pad; if (d < min && d > 0) { nx = cx + ddx / d * min; nz = cz + ddz / d * min; } }
      me.x = nx; me.z = nz; me.turn *= .9;
      if (frozen && me.mode === 'fish') { let d = 0 - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); me.ry += d * Math.min(1, dt * 6); }
      else if (Math.hypot(me.vx, me.vz) > .35) { const tr = Math.atan2(me.vx, me.vz); let d = tr - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); me.turn = d; me.ry += d * Math.min(1, dt * (riding ? 6 : 11)); }
    }
    // فعاليات تتوقف لو ابتعدت
    if (me.mode === 'fish') { const z = zones.find(q => q.id === 'fish'); if (Math.hypot(z.x - me.x, z.z - me.z) > z.r + 3) { fishStop(); modeUI(); } }
    const spd = Math.hypot(me.vx, me.vz); me.v += (spd - me.v) * Math.min(1, dt * 12);
    const u = me.a.userData, ps = pose(); u.pose = ps; u.dance = ps; u.sit = me.sit >= 0; u.walkT += me.v * dt * 3.6; u.hT += me.v * dt * 2.3;
    if (me.shot > 0) me.shot -= dt;
    me.a.position.set(me.x, me.y, me.z); me.a.rotation.y = me.ry; me.a.rotation.z = -me.turn * .07 * Math.min(1, me.v / 3);
    props(me.a, ps, me.v, riding ? 9.5 : 5.2);
    animateCharacter(me.a, u.walkT, Math.min(1, me.v / (riding ? 9.5 : 5.2)));
    u.sp.visible = !!speak[rtc.pid];
    // صنارة: الخيط والعوامة
    if (fish.bob && fish.phase !== 'idle' && fish.phase !== 'result') {
      fish.t += dt; if (fish.phase === 'wait' && fish.t > fish.at) { fish.phase = 'bite'; fish.t = 0; say('🐟 سحب! اسحب بسرعة!', 1500); modeUI(); } else if (fish.phase === 'bite' && fish.t > 1.4) { fish.phase = 'idle'; say('🐟 هربت…', 1800); scene.remove(fish.bob); scene.remove(fish.line); modeUI(); }
      fish.bob.position.y = -.42 + (fish.phase === 'bite' ? Math.sin(now / 45) * .09 : Math.sin(now / 500) * .02);
      const hp = new THREE.Vector3(me.x + Math.sin(me.ry) * 1.7, me.y + 2.2, me.z + Math.cos(me.ry) * 1.7); { const pa = fish.line.geometry.attributes.position; pa.setXYZ(0, hp.x, hp.y, hp.z); pa.setXYZ(1, fish.bob.position.x, fish.bob.position.y, fish.bob.position.z); pa.needsUpdate = true; }
    }
    for (let i = arrows.length - 1; i >= 0; i--) { const a = arrows[i]; a.t += dt; const f = Math.min(1, a.t / a.dur); a.m.position.lerpVectors(a.from, a.to, f); if (f >= 1 && !a.done) { a.done = true; if (a.kind) arrowHit(a); } if (a.t > a.dur + 3) { scene.remove(a.m); arrows.splice(i, 1); } }
    raceTick(dt, now);
    for (const [pid, r] of others) {
      if (!r.got) continue;
      const ox = r.x, oz = r.z; r.x += (r.tx - r.x) * Math.min(1, dt * 9); r.z += (r.tz - r.z) * Math.min(1, dt * 9);
      let d = r.tr - r.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); r.ry += d * Math.min(1, dt * 10);
      const sp = Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, .001); r.v += (Math.min(sp, 10) - r.v) * Math.min(1, dt * 8);
      const ru = r.a.userData, sit = r.sit >= 0 && !!seats[r.sit], rps = sit ? '' : r.dance; ru.sit = sit; ru.pose = rps; ru.dance = rps;
      const ty = sit ? seats[r.sit].y - .9 : GY(r.x, r.z) + (rps === 'ride' ? RIDE_Y : 0); r.y += (ty - r.y) * Math.min(1, dt * 12);
      ru.walkT += r.v * dt * 3.6; ru.hT += r.v * dt * 2.3;
      r.a.position.set(r.x, r.y, r.z); r.a.rotation.y = r.ry; props(r.a, rps, r.v, rps === 'ride' ? 9.5 : 5.2); animateCharacter(r.a, ru.walkT, Math.min(1, r.v / (rps === 'ride' ? 9.5 : 5.2)));
      ru.sp.visible = !!speak[pid];
      const peer = rtc.peers.get(pid); if (peer && peer.el) peer.el.volume = Math.max(0, Math.min(1, 1 - (Math.hypot(r.x - me.x, r.z - me.z) - 6) / HEAR));   // صوت القريبين
    }
    W.update(dt, tsec, me);
    honorT -= dt; if (honorT <= 0) { honorT = 3; rtc.send({ t: 'st', f: ST.bestFish, fn: ST.bestName, p: ST.pts, d: ST.deer, ft: ST.foot, h: ST.horse }); updateHonor(); }
    sendT += dt; if (sendT > .1) { sendT = 0; rtc.send({ t: 'p', x: +me.x.toFixed(2), z: +me.z.toFixed(2), r: +me.ry.toFixed(2), s: me.sit, d: pose() }); }
    uiT += dt; if (uiT > .15) { uiT = 0; actions(); if (race.phase === 'run') { const e = modeEl.querySelector('.tm'); if (e) e.textContent = fmt((now - race.t0) / 1000); } }
    mapT += dt; if (mapT > .25) { mapT = 0; drawMap(); }
    // كاميرا
    const seat = me.sit >= 0 ? seats[me.sit] : null;
    if (seat && seat.view && !lookId) { let d = Math.PI / 2 - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 1.5); pitch += (.14 - pitch) * Math.min(1, dt * 1.5); }
    const dist = riding ? 7 : 5, cx = me.x + Math.sin(yaw) * dist * Math.cos(pitch), cz = me.z + Math.cos(yaw) * dist * Math.cos(pitch), ty = (me.sit >= 0 ? .85 : 1.4) + me.y * (me.sit >= 0 ? .95 : 1) + (riding ? .35 : 0);
    let cy2 = ty + .1 + dist * Math.sin(pitch) * (me.sit >= 0 ? .8 : 1); cy2 = Math.max(cy2, GY(cx, cz) + .8);
    if (!cam.on) { cam.on = 1; cam.p.set(cx, cy2, cz); cam.t.set(me.x, ty, me.z); }
    const ck = Math.min(1, dt * 9); cam.p.lerp(tmp.set(cx, cy2, cz), ck); cam.t.lerp(tmp.set(me.x, ty, me.z), ck);
    camera.position.copy(cam.p); camera.lookAt(cam.t); camera.fov += ((58 + Math.min(10, me.v * (riding ? 1 : 1.4))) - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
    sun.position.set(me.x + W.sunDir.x * 80, me.y + W.sunDir.y * 80 + 10, me.z + W.sunDir.z * 80); sun.target.position.set(me.x, me.y, me.z);
    renderer.render(scene, camera);
  }
  // عدّة اللاعب حسب وضعه (تتزامن عند الأصدقاء لأنها مبنية على اسم الوضعية)
  function props(a, ps, v, vmax) {
    const u = a.userData; u.rod.visible = ps === 'fish'; u.bow.visible = ps === 'aim'; u.horse.visible = ps === 'ride';
    if (ps === 'ride') animateHorse(u.horse, u.hT, Math.min(1, v / vmax));
  }
  raf = requestAnimationFrame(frame);

  const api = {
    root, rtc, ready, onExit: null, onLost: null, me, others, W,
    setView(y, p) { yaw = y; pitch = p; },
    dbg: () => ({ race: { ...race }, mode: me.mode, ST }),
    scr: (list) => (list === 'a' ? animals.map(q => [q.x, GY(q.x, q.z) + 1.1, q.z]) : targets.map(t => [t.x, t.y, t.z])).map(p => { const v = new THREE.Vector3(...p).project(camera); return [(v.x + 1) / 2 * root.clientWidth, (1 - v.y) / 2 * root.clientHeight, v.z]; }),
    async dispose() {
      live = false; clearInterval(netT); removeEventListener('offline', lost); cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', kd); removeEventListener('resize', resize);
      try { await rtc.leave(); } catch {}
      try { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(m => { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }); }); } catch {}
      try { renderer.dispose(); renderer.forceContextLoss(); } catch {} root.remove();
    }
  };
  return api;
}
