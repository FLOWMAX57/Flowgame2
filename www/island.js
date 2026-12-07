// جزيرة الأصدقاء: مشهد 3D + لاعبين عبر الإنترنت (WebRTC) + دردشة صوتية
import { IslandRTC } from './rtc.js';
import { DANCES } from './chars.js';

const R_ISLAND = 13, EMOJIS = ['👋', '😂', '❤️', '🔥', '👍', '💀'];

export function createIsland(THREE, o) {
  const { CHARS, buildCharacter, applyOutfit, animateCharacter } = o;
  const root = document.createElement('div'); root.id = 'isl';
  root.innerHTML = `<canvas></canvas>
  <div class="itop"><button class="ib" data-a="exit" aria-label="خروج">✕</button><div class="ttl"></div><button class="ib mic" data-a="mic" aria-label="المايك">🎙</button><button class="ib" data-a="dance" aria-label="رقص">💃</button></div>
  <div class="idance hidden">${Object.entries(DANCES).map(([k, v]) => `<button data-d="${k}">${v}</button>`).join('')}<button data-d="" class="stop">⏹ وقف</button></div>
  <div class="ipeers"></div><div class="imsg"></div>
  <div class="ijoy"><i></i></div>
  <button class="isit hidden" data-a="sit">🪑 اجلس</button>
  <div class="iemo">${EMOJIS.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s), cv = $('canvas'), msg = $('.imsg'), seatBtn = $('.isit');
  const say = (t, ms = 4000) => { msg.textContent = t; msg.style.opacity = t ? 1 : 0; clearTimeout(say.t); if (t && ms) say.t = setTimeout(() => (msg.style.opacity = 0), ms); };

  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: o.quality !== 'low', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, o.quality === 'low' ? 1 : 1.75));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 200);
  scene.background = new THREE.Color(0xf2a36b); scene.fog = new THREE.Fog(0xf2a36b, 40, 110);
  const SH = o.quality !== 'low';
  if (SH) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  scene.add(new THREE.HemisphereLight(0xffe3c4, 0x2f4a66, 1.05));
  const sun = new THREE.DirectionalLight(0xffc48a, 1.6); sun.position.set(-20, 18, 14); scene.add(sun);
  if (SH) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -17; c.right = c.top = 17; c.near = 5; c.far = 70; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; }
  const M = (c, r = .9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });

  /* ---- الجزيرة ---- */
  const sea = new THREE.Mesh(new THREE.CircleGeometry(160, 48), new THREE.MeshStandardMaterial({ color: 0x1c6f96, roughness: .25, metalness: .1 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -.35; scene.add(sea);
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(R_ISLAND, R_ISLAND + 2.2, 1.2, 40), M(0xe8cf9a)); sand.position.y = -.6; sand.receiveShadow = true; scene.add(sand);
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(R_ISLAND - 3.5, R_ISLAND - 3, .25, 40), M(0x5d9a47)); grass.position.y = .02; grass.receiveShadow = true; scene.add(grass);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const colliders = [];
  const palm = (x, z, s = 1) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rnd() * 6;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.14 * s, .22 * s, 3.6 * s, 6), M(0x8a5a35)); t.position.y = 1.8 * s; t.rotation.z = .12; g.add(t);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(.22 * s, 1.9 * s, 4), M(0x2f8a3c)); l.position.set(Math.cos(i) * .9 * s + .4, 3.6 * s, Math.sin(i) * .9 * s); l.rotation.set(Math.sin(i) * 1.2, 0, -Math.cos(i) * 1.2); g.add(l); }
    g.traverse(m => { m.castShadow = true; }); scene.add(g); colliders.push([x, z, .5 * s]);
  };
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rnd() * .3, r = 11 + rnd() * 1.3; palm(Math.cos(a) * r, Math.sin(a) * r, .9 + rnd() * .5); }
  const rock = (x, z, s) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M(0x7d8087)); m.position.set(x, s * .4, z); m.scale.y = .7; scene.add(m); colliders.push([x, z, s * .9]); };
  rock(-6, -9, 1.1); rock(7, 8, .8); rock(10, -3, 1.3); rock(-10, 4, .9);
  // نار المخيم + جذوع جلوس
  const fire = new THREE.Group(); scene.add(fire);
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1, 5), M(0x4a2f1a)); l.rotation.set(1.2, i * 1.25, 0); l.position.y = .2; fire.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.35, 1.1, 6), new THREE.MeshBasicMaterial({ color: 0xff8a1f })); flame.position.y = .8; fire.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(.2, .7, 6), new THREE.MeshBasicMaterial({ color: 0xffe066 })); flame2.position.y = .7; fire.add(flame2);
  const fl = new THREE.PointLight(0xff9a3c, 14, 14, 1.6); fl.position.y = 1.2; fire.add(fl); colliders.push([0, 0, .9]);
  /* ---- مقاعد حقيقية: جذوع حول النار + كراسي خشب + طاولة بكراسي ---- */
  const seats = [];   // {x,z,ry,h}  ry = اتجاه نظر الجالس
  const toward = (x, z, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.283, x = Math.cos(a) * 3.3, z = Math.sin(a) * 3.3, b = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 1.5, 10), M(0x9c6a3e)); b.castShadow = b.receiveShadow = true;
    b.rotation.z = Math.PI / 2; b.rotation.y = -a; b.position.set(x, .22, z); scene.add(b); seats.push({ x, z, ry: toward(x, z), h: .5 });
  }
  const woodM = M(0xa4743f, .8), woodD = M(0x7a522b, .8);
  function chair(x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const bx = (w, h, d, px, py, pz, m = woodM) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    bx(.62, .07, .6, 0, .43, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(.06, .43, .06, sx * .26, .215, sz * .25, woodD);
    bx(.62, .08, .06, 0, .96, -.28); bx(.06, .5, .06, -.26, .72, -.28, woodD); bx(.06, .5, .06, .26, .72, -.28, woodD);
    for (const yy of [.72, .84]) bx(.5, .05, .03, 0, yy, -.285, woodD);
    for (const sx of [-1, 1]) bx(.05, .05, .5, sx * .3, .62, -.02, woodD);       // مساند الأيدي
    scene.add(g); seats.push({ x: x - Math.sin(ry) * .04, z: z - Math.cos(ry) * .04, ry, h: .47 }); colliders.push([x - Math.sin(ry) * .3, z - Math.cos(ry) * .3, .2]);
  }
  for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * 6.283 + .3, x = Math.cos(a) * 6.2, z = Math.sin(a) * 6.2; chair(x, z, toward(x, z)); }
  { const tx = -7.2, tz = 5.2, t = new THREE.Group(); t.position.set(tx, 0, tz);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .07, 16), woodM); top.position.y = .76; top.castShadow = top.receiveShadow = true; t.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, .76, 8), woodD); leg.position.y = .38; t.add(leg); scene.add(t); colliders.push([tx, tz, .8]);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + .6, x = tx + Math.cos(a) * 1.45, z = tz + Math.sin(a) * 1.45; chair(x, z, toward(x, z, tx, tz)); } }
  // رصيف
  const dock = new THREE.Mesh(new THREE.BoxGeometry(2.4, .2, 9), M(0x9c7a4a)); dock.position.set(0, .1, R_ISLAND + 2); scene.add(dock);
  // فوانيس
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .5; const p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.8, 5), M(0x333333)); p.position.set(Math.cos(a) * 6.4, .9, Math.sin(a) * 6.4); scene.add(p); const b = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd28a })); b.position.set(p.position.x, 1.85, p.position.z); scene.add(b); }
  // سحب بسيطة
  for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(4 + rnd() * 3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe8d6, transparent: true, opacity: .8, fog: false })); c.scale.set(2.2, .5, 1); c.position.set((rnd() - .5) * 200, 40 + rnd() * 15, (rnd() - .5) * 200); scene.add(c); }

  /* ---- لافتات ---- */
  function sprite(text, w = 1.8, h = .45, font = 'bold 30px system-ui,Tahoma') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = font; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 42); x.fillStyle = '#fff'; x.fillText(text, 128, 42);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    s.scale.set(w, h, 1); s.renderOrder = 10; return s;
  }
  const speakIcon = () => { const s = sprite('🎙', .5, .5, '44px system-ui'); s.material.map.dispose(); const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#19d36b'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.font = '34px system-ui'; x.textAlign = 'center'; x.fillText('🎙', 32, 44); s.material.map = new THREE.CanvasTexture(c); s.scale.set(.5, .5, 1); s.visible = false; return s; };
  const bubble = (a, e) => { const s = sprite(e, .9, .9, '44px system-ui'); s.position.set(0, 2.9, 0); a.add(s); setTimeout(() => { a.remove(s); s.material.map.dispose(); s.material.dispose(); }, 2600); };

  /* ---- لاعبين ---- */
  function avatar(char, outfit, name) {
    const cfg = CHARS[char] || CHARS.rmox, a = buildCharacter(THREE, cfg); try { applyOutfit(a, outfit || {}); } catch {}
    const nm = sprite(name || '…'); nm.position.y = 2.35; a.add(nm); const sp = speakIcon(); sp.position.set(0, 2.78, 0); a.add(sp);
    a.userData.nm = nm; a.userData.sp = sp; a.userData.walkT = 0; scene.add(a); return a;
  }
  const SIT_R = 1.9, sa = (Number(o.myPid) || 0) % 8 * .785, me = { dance: '', sit: -1, y: 0, vx: 0, vz: 0, turn: 0, a: avatar(o.me.char, o.me.outfit, o.me.name), x: Math.sin(sa) * 6, z: Math.cos(sa) * 6, ry: sa + Math.PI, v: 0, yaw0: sa };
  me.a.position.set(me.x, 0, me.z);
  const others = new Map();
  const addOther = (pid, i) => { let r = others.get(pid); if (!r) { r = { a: avatar(i.char, i.o, i.name), x: 0, z: 0, tx: 0, tz: 0, ry: 0, tr: 0, got: false, v: 0, sit: -1, y: 0, dance: '' }; r.a.visible = false; others.set(pid, r); } return r; };
  const gone = pid => { const r = others.get(pid); if (!r) return; scene.remove(r.a); others.delete(pid); chips(); };

  /* ---- شبكة + صوت ---- */
  const rtc = new IslandRTC({
    room: o.room, name: o.me.name, char: o.me.char, outfit: o.me.outfit, ice: o.ice,
    on: {
      peer(pid, info, up) { addOther(pid, info); if (up) say('✔ دخل ' + info.name, 2500); chips(); },
      left(pid) { gone(pid); },
      msg(pid, m) {
        const r = others.get(pid); if (!r) return;
        if (m.t === 'p') { r.tx = m.x; r.tz = m.z; r.tr = m.r; r.sit = m.s == null ? -1 : m.s; r.dance = m.d || ''; if (!r.got) { r.got = true; r.x = m.x; r.z = m.z; r.ry = m.r; r.a.visible = true; } }
        else if (m.t === 'e') bubble(r.a, String(m.e).slice(0, 4));
        else if (m.t === 'hi') {}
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
  function micUI() {
    const b = $('.mic'); b.classList.toggle('off', !rtc.stream || !rtc.micOn); b.textContent = rtc.stream && rtc.micOn ? '🎙' : '🔇';
  }
  let live = true;
  const ready = (async () => {
    say('جاري الاتصال…', 0);
    await rtc.join();                                   // يرمي خطأ لو ما في نت/قواعد
    if (!live) { rtc.leave(); return; }
    micUI(); chips();
    if (rtc.micError) say(rtc.micError === 'NotAllowedError' ? '🎙 المايك ممنوع — اسمح له من إعدادات التطبيق' : '🎙 ما لقيت مايك — تقدر تسمع وتكتب إيموجي بس', 6000);
    else say('🎙 المايك شغال — اتكلم وصحابك بسمعوك', 4000);
  })();
  ready.catch(() => {});
  // انقطع النت وانت في الجزيرة: نرجعك للوبي
  const lost = () => { if (live && api.onLost) { live = false; api.onLost('🌐 انقطع الإنترنت — رجعناك للوبي'); } };
  addEventListener('offline', lost);
  const netT = setInterval(() => { if (!navigator.onLine || rtc.fails >= 4) lost(); }, 2000);

  /* ---- تحكم ---- */
  const keys = {}; let jx = 0, jy = 0, yaw = me.yaw0, pitch = .38, joyId = null, lookId = null, lx = 0, ly = 0;
  const kd = e => { keys[e.code] = e.type === 'keydown'; };
  addEventListener('keydown', kd); addEventListener('keyup', kd);
  const joy = $('.ijoy'), knob = joy.firstChild;
  joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); mv(e); });
  const mv = e => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } jx = dx; jy = dy; knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; };
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) mv(e); });
  const jend = e => { if (e.pointerId === joyId) { joyId = null; jx = jy = 0; knob.style.transform = ''; } };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  cv.addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; yaw -= (e.clientX - lx) * .006; pitch = Math.max(.1, Math.min(1, pitch + (e.clientY - ly) * .004)); lx = e.clientX; ly = e.clientY; });
  const lend = e => { if (e.pointerId === lookId) lookId = null; }; cv.addEventListener('pointerup', lend); cv.addEventListener('pointercancel', lend);
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) { bubble(me.a, b.dataset.e); rtc.reliable({ t: 'e', e: b.dataset.e }); }
    else if (b.dataset.a === 'sit') toggleSit();
    else if (b.dataset.a === 'dance') $('.idance').classList.toggle('hidden');
    else if (b.dataset.d !== undefined) { if (me.sit >= 0) toggleSit(); me.dance = b.dataset.d; me.vx = me.vz = 0; $('.idance').classList.add('hidden'); }
    else if (b.dataset.a === 'exit') api.onExit && api.onExit();
    else if (b.dataset.a === 'mic') {
      if (!rtc.stream) { rtc.mic().then(() => { micUI(); if (rtc.stream) { for (const p of rtc.peers.values()) { /* المسارات الجديدة تحتاج إعادة تفاوض: نعيد الاتصال */ rtc.drop(p.info.pid, true); } say('🎙 المايك اشتغل'); } else say('🎙 المايك ممنوع — اسمح له من إعدادات التطبيق', 5000); }); return; }
      rtc.setMic(!rtc.micOn); micUI(); say(rtc.micOn ? '🎙 المايك شغال' : '🔇 المايك مقفول', 2000);
    }
  });

  const nearSeat = () => {
    let best = -1, bd = SIT_R; const taken = new Set([...others.values()].map(r => r.sit));
    seats.forEach((c, i) => { if (taken.has(i)) return; const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  function toggleSit() {
    if (me.sit >= 0) { const c = seats[me.sit]; me.x = c.x + Math.sin(c.ry) * .75; me.z = c.z + Math.cos(c.ry) * .75; me.sit = -1; return; }
    const i = nearSeat(); if (i >= 0) { me.sit = i; me.vx = me.vz = 0; }
  }
  function resize() { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  const cam = { p: new THREE.Vector3(), t: new THREE.Vector3(), on: 0 }, tmp = new THREE.Vector3();
  let raf = 0, last = performance.now(), sendT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    let ix = jx + ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0), iy = jy + ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0);
    if (keys.KeyE && !keys.held) { keys.held = 1; toggleSit(); } if (!keys.KeyE) keys.held = 0;
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    const amp = Math.min(1, l);
    if (me.dance && amp > .3) me.dance = '';                        // تحرّك = يوقف الرقص
    if (me.sit >= 0 && amp > .35) toggleSit();                       // تحرّك = يقوم
    if (me.sit >= 0) {
      const c = seats[me.sit], k = Math.min(1, dt * 7); me.vx = me.vz = 0;
      me.x += (c.x - me.x) * k; me.z += (c.z - me.z) * k; me.y += (c.h - .9 - me.y) * k;
      let d = c.ry - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); me.ry += d * Math.min(1, dt * 8);
    } else {
      me.y += (0 - me.y) * Math.min(1, dt * 10);
      // سرعة: مشي هادي لحد 2 م/ث، وبعد كده جري لحد 4.8، مع تسارع وتباطؤ تدريجي
      const want = amp < .08 ? 0 : amp < .55 ? amp / .55 * 2 : 2 + (amp - .55) / .45 * 2.8;
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      const dx = ix * cy + iy * sy, dz = -ix * sy + iy * cy, dl = Math.hypot(dx, dz) || 1;
      const tvx = dx / dl * want, tvz = dz / dl * want, k = Math.min(1, dt * (want > Math.hypot(me.vx, me.vz) ? 13 : 20));
      me.vx += (tvx - me.vx) * k; me.vz += (tvz - me.vz) * k;
      let nx = me.x + me.vx * dt, nz = me.z + me.vz * dt;
      const rr = Math.hypot(nx, nz); if (rr > R_ISLAND - .5) { nx *= (R_ISLAND - .5) / rr; nz *= (R_ISLAND - .5) / rr; }
      for (const [cx, cz, cr] of colliders) { const ddx = nx - cx, ddz = nz - cz, d = Math.hypot(ddx, ddz), min = cr + .35; if (d < min && d > 0) { nx = cx + ddx / d * min; nz = cz + ddz / d * min; } }
      me.x = nx; me.z = nz; me.turn *= .9;
      if (Math.hypot(me.vx, me.vz) > .35) { const tr = Math.atan2(me.vx, me.vz); let d = tr - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); me.turn = d; me.ry += d * Math.min(1, dt * 11); }
    }
    const spd = Math.hypot(me.vx, me.vz); me.v += (spd - me.v) * Math.min(1, dt * 12);
    const u = me.a.userData; u.sit = me.sit >= 0; u.dance = me.sit < 0 ? me.dance : ''; u.walkT += me.v * dt * 3.6;
    me.a.position.set(me.x, me.y, me.z); me.a.rotation.y = me.ry; me.a.rotation.z = -me.turn * .07 * Math.min(1, me.v / 3);
    animateCharacter(me.a, u.walkT, Math.min(1, me.v / 5.2));
    u.sp.visible = !!speak[rtc.pid];
    seatBtn.classList.toggle('hidden', (me.sit < 0 && nearSeat() < 0) || !!me.dance); seatBtn.textContent = me.sit >= 0 ? '🧍 قف' : '🪑 اجلس';
    for (const [pid, r] of others) {
      if (!r.got) continue;
      const ox = r.x, oz = r.z; r.x += (r.tx - r.x) * Math.min(1, dt * 9); r.z += (r.tz - r.z) * Math.min(1, dt * 9);
      let d = r.tr - r.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); r.ry += d * Math.min(1, dt * 10);
      const sp = Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, .001); r.v += (Math.min(sp, 6) - r.v) * Math.min(1, dt * 8);
      const ru = r.a.userData; ru.sit = r.sit >= 0 && !!seats[r.sit]; ru.dance = ru.sit ? '' : r.dance; r.y += ((ru.sit ? seats[r.sit].h - .9 : 0) - r.y) * Math.min(1, dt * 8);
      ru.walkT += r.v * dt * 3.6;
      r.a.position.set(r.x, r.y, r.z); r.a.rotation.y = r.ry; animateCharacter(r.a, ru.walkT, Math.min(1, r.v / 5.2));
      ru.sp.visible = !!speak[pid];
    }
    sendT += dt; if (sendT > .1) { sendT = 0; rtc.send({ t: 'p', x: +me.x.toFixed(2), z: +me.z.toFixed(2), r: +me.ry.toFixed(2), s: me.sit, d: me.dance }); }
    flame.scale.y = 1 + Math.sin(now / 90) * .15; flame2.scale.y = 1 + Math.sin(now / 70 + 1) * .2; fl.intensity = 12 + Math.sin(now / 80) * 3;
    const dist = 4.8, cx = me.x + Math.sin(yaw) * dist * Math.cos(pitch), cz = me.z + Math.cos(yaw) * dist * Math.cos(pitch), ty = (me.sit >= 0 ? .85 : 1.4) + me.y * .5, cy2 = 1.5 + dist * Math.sin(pitch) + (me.sit >= 0 ? -.4 : 0);
    if (!cam.on) { cam.on = 1; cam.p.set(cx, cy2, cz); cam.t.set(me.x, ty, me.z); }
    const ck = Math.min(1, dt * 9); cam.p.lerp(tmp.set(cx, cy2, cz), ck); cam.t.lerp(tmp.set(me.x, ty, me.z), ck);
    camera.position.copy(cam.p); camera.lookAt(cam.t); camera.fov += ((58 + Math.min(8, me.v * 1.4)) - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  const api = {
    root, rtc, ready, onExit: null, onLost: null, me, others,
    async dispose() {
      live = false; clearInterval(netT); removeEventListener('offline', lost); cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', kd); removeEventListener('resize', resize);
      try { await rtc.leave(); } catch {}
      try { renderer.dispose(); } catch {} root.remove();
    }
  };
  return api;
}
