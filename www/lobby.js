// مشهد اللوبي ثلاثي الأبعاد: مدينة ليلية، إضاءة سينمائية، شخصية حقيقية (Idle + تدوير بالسحب)، معاينة سلاح.
export function createLobby(THREE, canvas, { CHARS, buildCharacter, applyOutfit, quality = 2 }) {
  let curOutfit = null;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality > 1, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality > 2 ? 2 : quality > 1 ? 1.5 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.FogExp2(0x080b14, .021);
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 400);

  let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const ctex = (size, draw, w = size, h = size) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };

  /* ---------- إضاءة سينمائية ---------- */
  scene.add(new THREE.HemisphereLight(0x2a3a5a, 0x0a0a0c, .55));
  const key = new THREE.DirectionalLight(0xbcd0ff, 2.0); key.position.set(-4, 5, 6); scene.add(key);
  const rim = new THREE.SpotLight(0xff2a2a, 120, 30, .6, .5, 1.5); rim.position.set(3.5, 3.5, -4.5); rim.target.position.set(0, 1, 0); scene.add(rim, rim.target);
  const rim2 = new THREE.SpotLight(0x5a8cff, 60, 30, .6, .6, 1.5); rim2.position.set(-4, 3, -4); rim2.target.position.set(0, 1, 0); scene.add(rim2, rim2.target);
  const fire = new THREE.PointLight(0xff7a2a, 8, 14, 2); fire.position.set(-5.5, .8, 2.5); scene.add(fire);

  const envFrom = scene.children.length;
  /* ---------- المدينة المدمَّرة ---------- */
  const winTex = ctex(128, (g, w, h) => {
    g.fillStyle = '#0b0e14'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 6; y += 16) for (let x = 6; x < w - 6; x += 16) {
      if (rnd() < .28) { g.fillStyle = rnd() < .8 ? '#ffcf7a' : '#9fc4ff'; g.globalAlpha = .55 + rnd() * .45; } else { g.fillStyle = '#141a24'; g.globalAlpha = 1; }
      g.fillRect(x, y, 9, 11);
    } g.globalAlpha = 1;
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: .95, map: winTex, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: .55 });
  const geos = [];
  const city = new THREE.Group(); scene.add(city);
  const buildings = [];
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI, r = 22 + rnd() * 70;
    const x = Math.cos(a) * r, z = -Math.sin(a) * r - 8;
    const w = 5 + rnd() * 9, d = 5 + rnd() * 9, h = 10 + rnd() * 46 * (rnd() < .3 ? 1.6 : 1);
    if (Math.abs(x) < 6) continue; // مساحة الشارع
    const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; const rep = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const k = f * 4 + v; uv.setXY(k, uv.getX(k) * rep[f][0] / 10, uv.getY(k) * rep[f][1] / 10); }
    geos.push(g);
    const m = new THREE.Mesh(g, wallMat); m.position.set(x, h / 2 - 1, z); m.rotation.y = (rnd() - .5) * .25; if (rnd() < .22) m.rotation.z = (rnd() - .5) * .08; city.add(m);
    buildings.push({ x, z, h });
  }
  // مصابيح تحذير حمراء على أسطح أعلى المباني
  const redLights = [];
  buildings.filter(b => b.h > 35).slice(0, 10).forEach(b => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff2a2a, fog: false, transparent: true, opacity: .9 }));
    s.scale.set(1.2, 1.2, 1); s.position.set(b.x, b.h - .6, b.z + 3); scene.add(s); redLights.push(s);
  });
  // ركام وسيارات محطمة
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 1 });
  for (let i = 0; i < 26; i++) { const g = new THREE.BoxGeometry(.5 + rnd() * 1.6, .3 + rnd() * .9, .5 + rnd() * 1.4); geos.push(g);
    const m = new THREE.Mesh(g, debrisMat); m.position.set((rnd() - .5) * 26, .25, -6 - rnd() * 28); if (Math.abs(m.position.x) < 4) m.position.x += 6 * Math.sign(m.position.x || 1); m.rotation.set(rnd(), rnd() * 3, rnd()); scene.add(m); }
  const carMat = new THREE.MeshStandardMaterial({ color: 0x3a2020, roughness: .6, metalness: .5 });
  [[-7, -10, .4], [8, -16, -.3], [-9, -22, .1]].forEach(([x, z, r]) => { const c = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(2, .7, 4.2), carMat), t = new THREE.Mesh(new THREE.BoxGeometry(1.7, .6, 2), carMat); t.position.set(0, .65, -.2); b.position.y = .55; c.add(b, t); c.position.set(x, 0, z); c.rotation.y = r; scene.add(c); geos.push(b.geometry, t.geometry); });
  // شارع مبلل
  const roadTex = ctex(256, (g, w, h) => { g.fillStyle = '#14161b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < .5 ? 255 : 0},${rnd() < .5 ? 255 : 0},${rnd() < .5 ? 255 : 0},.05)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } g.fillStyle = '#c9c07a'; g.globalAlpha = .6; g.fillRect(w / 2 - 3, 20, 6, 60); g.fillRect(w / 2 - 3, 150, 6, 60); g.globalAlpha = 1; });
  roadTex.repeat.set(1, 14);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: .35, metalness: .4 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.02; scene.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(11, 200), new THREE.MeshStandardMaterial({ map: roadTex, roughness: .3, metalness: .5 })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -80); scene.add(road);
  // قمر
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xcfe0ff, fog: false, transparent: true, opacity: .85 })); moon.scale.set(14, 14, 1); moon.position.set(-60, 70, -150); scene.add(moon);
  const env = scene.children.slice(envFrom);
  /* خلفية من صورة (من الإدارة): تغطي الشاشة وتخفي المدينة */
  let bgTex = null, bgWant = null;
  const fitBg = () => { if (!bgTex) return; const ia = bgTex.image.width / bgTex.image.height, ca = (canvas.clientWidth || innerWidth) / (canvas.clientHeight || innerHeight), rx = Math.min(1, ca / ia), ry = Math.min(1, ia / ca); bgTex.repeat.set(rx, ry); bgTex.offset.set((1 - rx) / 2, (1 - ry) / 2); };
  function setBackground(url) {
    bgWant = url;
    const done = t => { if (bgTex) bgTex.dispose(); bgTex = t; scene.background = t || new THREE.Color(0x05070c); env.forEach(o => o.visible = !t); fitBg(); };
    if (!url) return done(null);
    new THREE.TextureLoader().load(url, t => { if (bgWant !== url) return t.dispose(); t.colorSpace = THREE.SRGBColorSpace; done(t); });
  }
  // منصة الشخصية
  const padMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: .4, metalness: .8 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, .12, 40), padMat); pad.position.y = -.06; scene.add(pad);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.45, 48), new THREE.MeshBasicMaterial({ color: 0xd62828, side: THREE.DoubleSide, transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .01; scene.add(ring);
  // رماد وغبار عائم
  const N = quality > 1 ? 260 : 120, pp = new Float32Array(N * 3), pv = new Float32Array(N);
  for (let i = 0; i < N; i++) { pp[i * 3] = (rnd() - .5) * 20; pp[i * 3 + 1] = rnd() * 8; pp[i * 3 + 2] = (rnd() - .5) * 20 - 2; pv[i] = .15 + rnd() * .35; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffa060, size: .07, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(dust);

  /* ---------- الشخصية ---------- */
  const stage = new THREE.Group(); scene.add(stage);
  let ch = null, chKey = null, popT = 1, yaw = .35, yawV = 0, dragging = false, lastX = 0, idleT = 0, mode = 'home';
  function setChar(k) {
    if (!CHARS[k]) return; if (ch && chKey === k) return;
    if (ch) { stage.remove(ch); }
    ch = buildCharacter(THREE, CHARS[k]); chKey = k; ch.visible = !weapon; popT = 0; stage.add(ch);
    ring.material.color.set(CHARS[k].accent || '#d62828');
    if (curOutfit && applyOutfit) applyOutfit(ch, curOutfit);
  }
  function setOutfit(o) {
    curOutfit = o || null;
    if (ch && applyOutfit) applyOutfit(ch, curOutfit || {});
  }
  /* ---------- الفرقة: أصدقاء واقفين جنبك في اللوبي (حتى 3) ---------- */
  const SLOTS = [[-2.1, -.2, .28], [2.1, -.2, -.28], [-3.9, -.9, .45]];   // صف واحد متوازن حول اللاعب
  const squad = new THREE.Group(); scene.add(squad); let mates = [];
  function nameTag(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,12,18,.72)'; g.beginPath(); g.roundRect ? g.roundRect(8, 10, 240, 44, 14) : g.rect(8, 10, 240, 44); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(text).slice(0, 12), 128, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    // لوحة اسم تحت الشخصية (دايماً ظاهرة)
    const pl = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false })); pl.scale.set(.9, .225, 1); return pl;
  }
  function setSquad(list) {
    mates.forEach(m => { squad.remove(m.g); m.tag.material.map.dispose(); m.tag.material.dispose(); }); mates = [];
    (list || []).slice(0, SLOTS.length).forEach((p, i) => {
      const k = CHARS[p.char] ? p.char : Object.keys(CHARS)[0], [x, z, ry] = SLOTS[i];
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      const c = buildCharacter(THREE, CHARS[k]); g.add(c);
      const pd = new THREE.Mesh(pad.geometry, padMat); pd.position.y = -.06; pd.scale.setScalar(.7); g.add(pd);
      const tag = nameTag(p.name || 'لاعب'); tag.position.set(0, -.12, .0); g.add(tag);   // الاسم على الأرض تحت الشخصية
      squad.add(g); mates.push({ g, c, tag, ph: i * 1.7 });
    });
  }

  /* ---------- معاينة سلاح ---------- */
  let weapon = null;
  const gm = new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: .45, metalness: .75 });
  const gm2 = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: .4, metalness: .85 });
  function box(w, h, d, x, y, z, m = gm) { const g = new THREE.BoxGeometry(w, h, d); geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; }
  function weaponMesh(id) {
    const g = new THREE.Group();
    if (id === 'pistol') { g.add(box(.12, .16, .7, 0, .1, 0), box(.1, .3, .16, 0, -.08, -.18, gm2), box(.06, .06, .12, 0, .02, .36, gm2)); }
    else if (id === 'rifle') { g.add(box(.12, .18, 1.2, 0, 0, 0), box(.08, .08, .7, 0, .02, .95, gm2), box(.1, .3, .16, 0, -.2, -.1, gm2), box(.12, .22, .5, 0, -.02, -.8), box(.08, .08, .4, 0, .16, .1, gm2)); }
    else if (id === 'sniper') { g.add(box(.1, .15, 1.6, 0, 0, 0), box(.06, .06, 1.1, 0, .02, 1.3, gm2), box(.1, .3, .14, 0, -.2, -.2, gm2), box(.12, .22, .6, 0, -.02, -1.1), box(.12, .12, .6, 0, .2, .1, gm2), box(.2, .2, .08, 0, .2, .42, gm2)); }
    else { const b = new THREE.MeshStandardMaterial({ color: 0xc4c9cf, roughness: .25, metalness: .95 }); g.add(box(.04, .06, .7, 0, 0, .45, b), box(.07, .1, .3, 0, 0, -.1, gm2)); }
    return g;
  }
  let wmesh = null;
  function setWeapon(id) {
    if (wmesh) { stage.remove(wmesh); wmesh = null; }
    weapon = id || null; if (ch) ch.visible = !weapon;
    if (weapon) { wmesh = weaponMesh(weapon); wmesh.position.y = 1.15; wmesh.scale.setScalar(1.4); stage.add(wmesh); }
  }

  /* ---------- الكاميرا ---------- */
  const POS = { home: [0, 1.5, 6.6, 1.0], squad: [0, 1.6, 8.6, 1.0], chars: [0, 1.45, 5.0, 1.05], vault: [0, 1.3, 4.6, 1.15] };
  const camP = new THREE.Vector3(0, 1.5, 6.6), camL = new THREE.Vector3(0, 1.0, 0);
  function setMode(m) { mode = POS[m] ? m : 'home'; }
  let wide = false; const camMode = () => (mode === 'home' && wide && mates.length ? 'squad' : mode);

  /* ---------- سحب لتدوير الشخصية ---------- */
  let ptr = null;
  canvas.addEventListener('pointerdown', e => { ptr = e.pointerId; dragging = true; lastX = e.clientX; yawV = 0; try { canvas.setPointerCapture(e.pointerId); } catch {} });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== ptr) return; const dx = e.clientX - lastX; lastX = e.clientX; yaw += dx * .012; yawV = dx * .012; });
  const up = e => { if (e.pointerId === ptr) { dragging = false; ptr = null; idleT = 0; } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // في الشاشات الضيقة نبعد الكاميرا لتبقى الشخصية كاملة
    camera.fov = w / h < 1.5 ? 38 : 32; camera.updateProjectionMatrix(); fitBg();
  }
  addEventListener('resize', resize); resize();

  let raf = 0, running = true, last = performance.now(), t = 0;
  function frame(now) {
    if (!running) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; idleT += dt;
    // شخصية: Idle طبيعي
    if (ch) {
      popT = Math.min(1, popT + dt * 3); const e = 1 - Math.pow(1 - popT, 3); ch.scale.setScalar(1.05 * (.9 + .1 * e));
      const u = ch.userData; u.torso.scale.y = 1 + Math.sin(t * 1.6) * .012; u.torso.rotation.z = Math.sin(t * .8) * .018; u.torso.rotation.y = Math.sin(t * .5) * .04;
      for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1; u.arms[i].rotation.set(sd * -Math.sin(t * 1.3) * .04, 0, sd * (.12 + Math.sin(t * 1.6) * .015)); u.elbows[i].rotation.set(-.2 - Math.sin(t * 1.3 + i) * .04, 0, 0); }
      u.head.rotation.y = Math.sin(t * .37) * .22; u.head.rotation.x = Math.sin(t * .61) * .04;
      u.legs[0].rotation.x = Math.sin(t * .8) * .01; u.legs[1].rotation.x = -Math.sin(t * .8) * .01;
    }
    squad.visible = mode === 'home' && !weapon;
    for (const m of mates) { const u = m.c.userData, tt = t + m.ph; if (!u.torso) continue;
      u.torso.scale.y = 1 + Math.sin(tt * 1.6) * .012; u.head.rotation.y = Math.sin(tt * .37) * .22;
      for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1; u.arms[i].rotation.set(sd * -Math.sin(tt * 1.3) * .04, 0, sd * (.12 + Math.sin(tt * 1.6) * .015)); } }
    if (!dragging) { yaw += yawV; yawV *= .94; if (idleT > 3 && !weapon) { let d = .35 - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * dt * .8; } if (weapon) yaw += dt * .6; }
    stage.rotation.y = yaw; if (wmesh) wmesh.rotation.z = Math.sin(t * .8) * .04;
    // كاميرا بطيئة
    const P = POS[camMode()], tx = P[0] + Math.sin(t * .17) * 1.1, ty = P[1] + Math.sin(t * .23) * .08;
    camP.x += (tx - camP.x) * Math.min(1, dt * 2.5); camP.y += (ty - camP.y) * Math.min(1, dt * 2.5); camP.z += (P[2] + Math.sin(t * .13) * .25 - camP.z) * Math.min(1, dt * 2.5);
    camL.y += (P[3] - camL.y) * Math.min(1, dt * 2.5);
    camera.position.copy(camP); camera.lookAt(camL);
    // مؤثرات
    fire.intensity = 7 + Math.sin(t * 17) * 1.4 + Math.sin(t * 7.3) * 1.2 + Math.random() * .8;
    ring.material.opacity = .65 + Math.sin(t * 2) * .25; rim.intensity = 110 + Math.sin(t * 1.1) * 12;
    redLights.forEach((s, i) => { s.material.opacity = Math.sin(t * 2 + i) > .3 ? .95 : .12; });
    const a = pg.attributes.position.array; for (let i = 0; i < N; i++) { a[i * 3 + 1] += pv[i] * dt; a[i * 3] += Math.sin(t + i) * .004; if (a[i * 3 + 1] > 8) a[i * 3 + 1] = 0; } pg.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function dispose() {
    running = false; cancelAnimationFrame(raf); removeEventListener('resize', resize);
    geos.forEach(g => g.dispose()); [wallMat, debrisMat, carMat, padMat, gm, gm2].forEach(m => m.dispose());
    try { renderer.dispose(); renderer.forceContextLoss(); } catch {}
  }
  return { setSquad(l) { setSquad(l); wide = !!(l && l.length); }, setBackground, setChar, setWeapon, setOutfit, setMode, resize, dispose, pause() { running = false; cancelAnimationFrame(raf); }, resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } } };
}
