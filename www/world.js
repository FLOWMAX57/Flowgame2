// عالم جزيرة الأصدقاء الكبيرة: تضاريس + جبل ومنارة + ساحة + رصيف صيد + ميدان رماية + غابة صيد + إسطبل + حلبة سباق
export const R_LAND = 70;
export const MT = { x: -38, z: -34 };
export const TRACK = { x: 4, z: 46, a: 30, b: 14, laps: 2 };
export const SUN = { x: -1, y: .15, z: .05 };
const DOCK_Y = .3;

export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  let h = r < 60 ? 0 : -.9 * Math.pow((r - 60) / 16, 1.2);
  h += 20 * Math.exp(-Math.pow(Math.hypot(x - MT.x, z - MT.z) / 22, 2.2));
  return h;
}
export function groundH(x, z) { return (Math.abs(x) < 1.4 && z > 69 && z < 97) ? DOCK_Y : terrainH(x, z); }
export const slopeAt = (x, z) => Math.hypot(terrainH(x + .6, z) - terrainH(x - .6, z), terrainH(x, z + .6) - terrainH(x, z - .6)) / 1.2;
export const onLand = (x, z) => Math.hypot(x, z) <= R_LAND || (Math.abs(x) < 1.2 && z > 60 && z < 96.5);

/* ---------------- حصان ---------------- */
export function buildHorse(THREE, color = 0x8a5a33, mane = 0x2b1a0e) {
  const g = new THREE.Group(), M = (c, r = .8) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), M(color)); body.scale.set(.42, .5, .95); body.position.y = 1.0; body.castShadow = true; g.add(body);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), M(color)); chest.scale.set(.4, .5, .45); chest.position.set(0, 1.04, .62); g.add(chest);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.14, .22, .85, 8), M(color)); neck.position.set(0, 1.45, .98); neck.rotation.x = .75; neck.castShadow = true; g.add(neck);
  const head = new THREE.Group(); head.position.set(0, 1.78, 1.28); g.add(head);
  const sk = new THREE.Mesh(new THREE.BoxGeometry(.2, .22, .5), M(color)); sk.position.z = .12; sk.rotation.x = .35; head.add(sk);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(.17, .17, .22), M(0x3b2a1c)); nose.position.set(0, -.12, .38); nose.rotation.x = .35; head.add(nose);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(.045, .14, 4), M(color)); e.position.set(s * .07, .17, -.08); head.add(e); }
  const mn = new THREE.Mesh(new THREE.BoxGeometry(.06, .7, .16), M(mane)); mn.position.set(0, 1.5, .86); mn.rotation.x = .75; g.add(mn);
  const tail = new THREE.Group(); tail.position.set(0, 1.12, -.9); const tl = new THREE.Mesh(new THREE.CylinderGeometry(.04, .09, .75, 6), M(mane)); tl.position.y = -.35; tl.rotation.x = .25; tail.add(tl); g.add(tail);
  const sad = new THREE.Mesh(new THREE.BoxGeometry(.5, .08, .55), M(0x7a1d1d, .6)); sad.position.set(0, 1.46, .02); g.add(sad);
  const legs = [];
  for (const [x, z] of [[-.2, .62], [.2, .62], [-.2, -.6], [.2, -.6]]) {
    const l = new THREE.Group(); l.position.set(x, .95, z);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(.1, .07, .5, 7), M(color)); up.position.y = -.24; up.castShadow = true;
    const low = new THREE.Group(); low.position.y = -.5; const lw = new THREE.Mesh(new THREE.CylinderGeometry(.06, .05, .47, 7), M(color)); lw.position.y = -.23;
    const hf = new THREE.Mesh(new THREE.CylinderGeometry(.065, .075, .08, 7), M(0x222222)); hf.position.y = -.5;
    low.add(lw, hf); l.add(up, low); g.add(l); legs.push({ top: l, low });
  }
  g.userData = { legs, head, tail, neck };
  return g;
}
// t: طور المشية، amp: 0..1 سرعة
export function animateHorse(h, t, amp, idle = 0) {
  const { legs, head, tail } = h.userData, ph = [0, .55, 2.9, 3.45];
  legs.forEach((l, i) => {
    const s = Math.sin(t + ph[i]) * amp;
    l.top.rotation.x = s * .85; l.low.rotation.x = Math.max(0, -Math.sin(t + ph[i] + 1.1)) * amp * 1.15;
  });
  head.rotation.x = Math.sin(t * 2) * .06 * amp + Math.sin(idle * 1.3) * .1 * (1 - amp);
  tail.rotation.x = Math.sin(t * 1.5) * .2 * amp + .1 + Math.sin(idle * .9) * .06;
}

/* ---------------- بناء العالم ---------------- */
export function buildWorld(THREE, scene, opt = {}) {
  const SH = opt.shadows;
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const M = (c, r = .9, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true, ...extra });
  const colliders = [], seats = [], zones = [], targets = [], animals = [], beacons = [];
  const W = { colliders, seats, zones, targets, animals, beacons, ticks: [] };
  const sh = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };
  const toward = (x, z, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);

  /* --- سماء + شمس --- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(440, 24, 16), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  { const p = sky.geometry.attributes.position, c = [], top = new THREE.Color(0x27386e), mid = new THREE.Color(0xd9708a), hor = new THREE.Color(0xffb36b), tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const y = Math.max(0, p.getY(i) / 440); if (y < .25) tmp.copy(hor).lerp(mid, y / .25); else tmp.copy(mid).lerp(top, Math.min(1, (y - .25) / .6)); c.push(tmp.r, tmp.g, tmp.b); }
    sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  scene.add(sky); W.sky = sky;
  const sd = new THREE.Vector3(SUN.x, SUN.y, SUN.z).normalize(); W.sunDir = sd;
  { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.18, 'rgba(255,230,160,1)'); g.addColorStop(.35, 'rgba(255,170,80,.55)'); g.addColorStop(1, 'rgba(255,120,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    s.scale.set(150, 150, 1); s.position.copy(sd).multiplyScalar(400); scene.add(s); W.sun = s; }

  /* --- بحر --- */
  const sea = new THREE.Mesh(new THREE.CircleGeometry(420, 48), new THREE.MeshStandardMaterial({ color: 0x1b6f98, roughness: .22, metalness: .15 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -.5; sea.receiveShadow = true; scene.add(sea);
  const foam = new THREE.Mesh(new THREE.RingGeometry(70.2, 71.6, 80), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, side: THREE.DoubleSide, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2; foam.position.y = -.47; scene.add(foam);
  W.ticks.push((dt, t) => { foam.material.opacity = .35 + Math.sin(t * 1.6) * .15; foam.scale.setScalar(1 + Math.sin(t * 1.2) * .006); });

  /* --- تضاريس --- */
  { const SEG = 150, geo = new THREE.PlaneGeometry(190, 190, SEG, SEG); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, col = [], tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = terrainH(x, z), r = Math.hypot(x, z), sl = slopeAt(x, z); p.setY(i, h);
      const n = (Math.sin(x * .9) + Math.sin(z * 1.1) + Math.sin((x + z) * .5)) * .02;
      if (h < -.2) tmp.set(0xcdb98a); else if (r > 57 && h < .6) tmp.set(0xe6d3a0); else if (sl > .55 || h > 14) tmp.set(0x8a8378).lerp(new THREE.Color(0x6f6a60), n * 8); else tmp.set(0x5f9a45).offsetHSL(n * 1.2, 0, n * 1.5);
      if (h > 6 && sl < .55) tmp.lerp(new THREE.Color(0x7aa355), .4);
      col.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const ter = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); ter.receiveShadow = true; scene.add(ter); W.terrain = ter; }

  /* --- ساحة النار + المقاعد --- */
  const fire = new THREE.Group(); scene.add(fire);
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1, 5), M(0x4a2f1a)); l.rotation.set(1.2, i * 1.25, 0); l.position.y = .2; fire.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.35, 1.1, 6), new THREE.MeshBasicMaterial({ color: 0xff8a1f })); flame.position.y = .8; fire.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(.2, .7, 6), new THREE.MeshBasicMaterial({ color: 0xffe066 })); flame2.position.y = .7; fire.add(flame2);
  const fl = new THREE.PointLight(0xff9a3c, 12, 14, 1.6); fl.position.y = 1.2; fire.add(fl); colliders.push([0, 0, .9]);
  W.ticks.push((dt, t) => { flame.scale.y = 1 + Math.sin(t * 11) * .15; flame2.scale.y = 1 + Math.sin(t * 14 + 1) * .2; fl.intensity = 11 + Math.sin(t * 12) * 3; });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.283, x = Math.cos(a) * 3.3, z = Math.sin(a) * 3.3, b = sh(new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 1.5, 10), M(0x9c6a3e)));
    b.rotation.z = Math.PI / 2; b.rotation.y = -a; b.position.set(x, .22, z); scene.add(b); seats.push({ x, z, ry: toward(x, z), y: .5 });
  }
  const woodM = M(0xa4743f, .8), woodD = M(0x7a522b, .8);
  function chair(x, z, ry) {
    const g = new THREE.Group(), y0 = groundH(x, z); g.position.set(x, y0, z); g.rotation.y = ry;
    const bx = (w, h, d, px, py, pz, m = woodM) => { const o = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(px, py, pz); g.add(o); return o; };
    bx(.62, .07, .6, 0, .43, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(.06, .43, .06, sx * .26, .215, sz * .25, woodD);
    bx(.62, .08, .06, 0, .96, -.28); bx(.06, .5, .06, -.26, .72, -.28, woodD); bx(.06, .5, .06, .26, .72, -.28, woodD);
    for (const yy of [.72, .84]) bx(.5, .05, .03, 0, yy, -.285, woodD);
    for (const sx of [-1, 1]) bx(.05, .05, .5, sx * .3, .62, -.02, woodD);
    scene.add(g); seats.push({ x: x - Math.sin(ry) * .04, z: z - Math.cos(ry) * .04, ry, y: y0 + .47 }); colliders.push([x - Math.sin(ry) * .3, z - Math.cos(ry) * .3, .2]);
  }
  for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * 6.283 + .3, x = Math.cos(a) * 6.2, z = Math.sin(a) * 6.2; chair(x, z, toward(x, z)); }
  { const tx = -9, tz = 7, t = new THREE.Group(); t.position.set(tx, 0, tz);
    const top = sh(new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .07, 16), woodM)); top.position.y = .76; t.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, .76, 8), woodD); leg.position.y = .38; t.add(leg); scene.add(t); colliders.push([tx, tz, .8]);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + .6; chair(tx + Math.cos(a) * 1.45, tz + Math.sin(a) * 1.45, toward(tx + Math.cos(a) * 1.45, tz + Math.sin(a) * 1.45, tx, tz)); } }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .2, x = Math.cos(a) * 11, z = Math.sin(a) * 11, p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.8, 5), M(0x333333)); p.position.set(x, .9, z); scene.add(p); const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd28a })); b.position.set(x, 1.85, z); scene.add(b); }

  /* --- أشجار (instanced) --- */
  const trAbs = (x, z) => { const nx = (x - TRACK.x) / (TRACK.a + 9), nz = (z - TRACK.z) / (TRACK.b + 9); return nx * nx + nz * nz < 1; };
  const free = (x, z, pad = 0) => !(Math.hypot(x, z) < 15 + pad || trAbs(x, z) || (x > 26 - pad && x < 68 && z > -6 - pad && z < 26 + pad) || (x > -44 && x < -20 && z > 20 && z < 44) || (Math.abs(x) < 7 && z > 56) || Math.hypot(x - MT.x, z - MT.z) < 10 + pad || Math.hypot(x, z) > 68);
  const FOREST = { x: 42, z: -30, r: 20 };
  const inForest = (x, z) => Math.hypot(x - FOREST.x, z - FOREST.z) < FOREST.r;
  const dummy = new THREE.Object3D();
  { const N = 95, trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.13, .22, 4, 6).translate(0, 2, 0), M(0x8a5a35), N), leaf = new THREE.InstancedMesh(new THREE.ConeGeometry(.24, 2.1, 4).translate(0, 1.05, 0), M(0x2f8a3c), N * 6);
    let n = 0, li = 0;
    for (let tries = 0; n < N && tries < 4000; tries++) {
      const a = rnd() * 6.283, r = 14 + rnd() * 56, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!free(x, z) || inForest(x, z)) continue;
      const y = groundH(x, z); if (y < -.1) continue; const s = .85 + rnd() * .6, ry = rnd() * 6.28;
      dummy.position.set(x, y, z); dummy.rotation.set(0, ry, .1); dummy.scale.setScalar(s); dummy.updateMatrix(); trunk.setMatrixAt(n, dummy.matrix);
      for (let k = 0; k < 6; k++) { const ang = ry + k * 1.047; dummy.position.set(x + Math.sin(ry) * .3 * s * 0, y + 3.9 * s, z); dummy.position.x = x + Math.cos(ang) * .12 * s; dummy.position.z = z + Math.sin(ang) * .12 * s; dummy.rotation.set(0, -ang, -1.15 + rnd() * .25); dummy.scale.setScalar(s * 1.6); dummy.updateMatrix(); leaf.setMatrixAt(li++, dummy.matrix); }
      colliders.push([x, z, .5 * s]); n++;
    }
    trunk.count = n; leaf.count = li; trunk.castShadow = leaf.castShadow = true; scene.add(trunk, leaf); }
  { const N = 70, tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .2, 1.4, 5).translate(0, .7, 0), M(0x5a3b22), N), c1 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.45, 1).translate(0, 2.7, 0), M(0x1f6b3a), N), c2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.0, 1).translate(0, 4.3, 0), M(0x24783f), N);
    let n = 0;
    for (let tries = 0; n < N && tries < 4000; tries++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * FOREST.r, x = FOREST.x + Math.cos(a) * r, z = FOREST.z + Math.sin(a) * r;
      if (Math.hypot(x, z) > 66 || Math.hypot(x - 24, z + 22) < 6 || Math.hypot(x - MT.x, z - MT.z) < 12) continue;
      const y = groundH(x, z), s = .8 + rnd() * .7; dummy.position.set(x, y, z); dummy.rotation.set(0, rnd() * 6, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); tr.setMatrixAt(n, dummy.matrix); c1.setMatrixAt(n, dummy.matrix); c2.setMatrixAt(n, dummy.matrix);
      colliders.push([x, z, .45 * s]); n++;
    }
    tr.count = c1.count = c2.count = n; tr.castShadow = c1.castShadow = c2.castShadow = true; scene.add(tr, c1, c2); }
  { const N = 45, rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M(0x7d8087), N); let n = 0;
    for (let tries = 0; n < N && tries < 3000; tries++) {
      const a = rnd() * 6.283, r = 12 + rnd() * 58, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z, 2)) continue; const s = .5 + rnd() * 1.1;
      dummy.position.set(x, groundH(x, z) + s * .25, z); dummy.rotation.set(rnd() * 3, rnd() * 3, 0); dummy.scale.set(s, s * .7, s); dummy.updateMatrix(); rk.setMatrixAt(n, dummy.matrix); colliders.push([x, z, s * .85]); n++;
    }
    rk.count = n; rk.castShadow = rk.receiveShadow = true; scene.add(rk); }

  /* --- الجبل والمنارة --- */
  { const gy = groundH(MT.x, MT.z), g = new THREE.Group(); g.position.set(MT.x, gy, MT.z); scene.add(g);
    const base = sh(new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.2, 1.2, 20), M(0x9a9388))); base.position.y = .1; g.add(base);
    const bands = [0xf2f2f2, 0xc62828, 0xf2f2f2, 0xc62828, 0xf2f2f2]; let y = .7;
    bands.forEach((c, i) => { const r1 = 2.1 - i * .17, r2 = 2.1 - (i + 1) * .17, h = 2.8, m = sh(new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, h, 20), M(c, .7))); m.position.y = y + h / 2; g.add(m); y += h; });
    const gal = sh(new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.6, .3, 20), M(0x333a44))); gal.position.y = y + .15; g.add(gal);
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, p = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .9, 4), M(0x222222)); p.position.set(Math.cos(a) * 2, y + .75, Math.sin(a) * 2); g.add(p); }
    const rail = new THREE.Mesh(new THREE.TorusGeometry(2, .035, 5, 24), M(0x222222)); rail.rotation.x = Math.PI / 2; rail.position.y = y + 1.2; g.add(rail);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 1.6, 12), new THREE.MeshBasicMaterial({ color: 0xfff1b0 })); lamp.position.y = y + 1.1; g.add(lamp);
    const roof = sh(new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.1, 12), M(0xc62828, .6))); roof.position.y = y + 2.45; g.add(roof);
    const beam = new THREE.Group(); beam.position.y = y + 1.1; g.add(beam);
    for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.15, 5, 40, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); b.rotation.z = Math.PI / 2 * s; b.position.x = s * 20; beam.add(b); }
    const lp = new THREE.PointLight(0xffe0a0, 9, 30, 1.5); lp.position.y = y + 1.1; g.add(lp);
    W.ticks.push((dt) => { beam.rotation.y += dt * .8; });
    colliders.push([MT.x, MT.z, 2.5]);
    // مقاعد الغروب: غرب المنارة وتواجه الشمس
    for (const dz of [-1.4, 1.4]) { const bx = MT.x - 8.5, bz = MT.z + dz, by = groundH(bx, bz), b = new THREE.Group(); b.position.set(bx, by, bz); b.rotation.y = -Math.PI / 2; scene.add(b);
      const part = (w, h, d, px, py, pz, m) => { const o = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(px, py, pz); b.add(o); };
      part(1.3, .08, .6, 0, .45, 0, woodM); part(1.3, .5, .06, 0, .78, -.28, woodM); part(.07, .45, .55, -.6, .22, 0, woodD); part(.07, .45, .55, .6, .22, 0, woodD);
      seats.push({ x: bx, z: bz, ry: -Math.PI / 2, y: by + .49, view: 1 }); }
    zones.push({ id: 'sun', x: MT.x - 8.5, z: MT.z, r: 6, icon: '🌅', label: 'غروب الشمس' }); }

  /* --- رصيف الصيد --- */
  { const d = sh(new THREE.Mesh(new THREE.BoxGeometry(2.6, .2, 28), M(0x9c7a4a))); d.position.set(0, .2, 83); scene.add(d);
    for (let z = 70; z <= 96; z += 4) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, 1.6, 6), M(0x5a3b22)); p.position.set(s * 1.25, -.1, z); scene.add(p); }
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.2, 5), M(0x333333)); post.position.set(1.1, 1.3, 95); scene.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd28a })); lamp.position.set(1.1, 2.4, 95); scene.add(lamp);
    zones.push({ id: 'fish', x: 0, z: 93.5, r: 5, icon: '🎣', label: 'صيد سمك' }); }

  /* --- ميدان الرماية --- */
  { const bx = 31, bz = 10, g = new THREE.Group(); g.position.set(bx, 0, bz); scene.add(g);
    const flo = sh(new THREE.Mesh(new THREE.BoxGeometry(5, .15, 9), M(0x8a6a44))); flo.position.y = .07; g.add(flo);
    for (const [x, z] of [[-2.2, -4.2], [2.2, -4.2], [-2.2, 4.2], [2.2, 4.2]]) { const p = sh(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, 3, 6), woodD)); p.position.set(x, 1.5, z); g.add(p); }
    const rf = sh(new THREE.Mesh(new THREE.BoxGeometry(5.4, .15, 9.4), M(0xb23a2a))); rf.position.y = 3.05; g.add(rf);
    const rack = sh(new THREE.Mesh(new THREE.BoxGeometry(.2, 1.2, 2.5), woodD)); rack.position.set(-2.3, .9, 0); g.add(rack);
    for (let i = -1; i <= 1; i++) { const bw = new THREE.Mesh(new THREE.TorusGeometry(.4, .03, 5, 12, Math.PI), M(0x5a3b22)); bw.position.set(-2.15, 1.3, i * .8); bw.rotation.y = Math.PI / 2; g.add(bw); }
    colliders.push([bx - 2.3, bz, 1.4]);
    const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); ['#ffffff', '#111111', '#2a6fd6', '#d62a2a', '#ffd21f'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(64, 64, 64 - i * 12.8, 0, 7); x.fill(); }); return new THREE.CanvasTexture(c); })();
    [[48, 4], [52, 10], [56, 16], [60, 7], [64, 13], [44, 16]].forEach(([x, z]) => {
      const y = groundH(x, z), t = new THREE.Group(); t.position.set(x, y, z); t.rotation.y = -Math.PI / 2; scene.add(t);
      const leg = sh(new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 1.5, 6), woodD)); leg.position.y = .75; t.add(leg);
      const disc = sh(new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .1, 24), [M(0xd9c28a), new THREE.MeshStandardMaterial({ map: ringTex, roughness: .9 }), M(0xd9c28a)])); disc.rotation.x = Math.PI / 2; disc.position.set(0, 1.5, 0); t.add(disc);
      targets.push({ x, y: y + 1.5, z, R: .75, mesh: disc }); });
    zones.push({ id: 'bow', x: 37, z: 10, r: 4.5, icon: '🏹', label: 'رماية' }); }

  /* --- غابة الصيد + مقر الصيادين + الغزلان --- */
  { const lx = 24, lz = -22, g = new THREE.Group(); g.position.set(lx, groundH(lx, lz), lz); scene.add(g);
    const w = sh(new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.4, 3.5), M(0x8a5a35))); w.position.y = 1.2; g.add(w);
    const rf = sh(new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 4), M(0x5a2d22))); rf.rotation.y = Math.PI / 4; rf.position.y = 3.2; g.add(rf);
    colliders.push([lx, lz, 2.6]);
    zones.push({ id: 'hunt', x: 24, z: -17, r: 6, icon: '🦌', label: 'صيد بالقوس' });
    const deerMat = M(0xa3693a), light = M(0xd6b48a);
    const mk = () => { const d = new THREE.Group();
      const b = sh(new THREE.Mesh(new THREE.BoxGeometry(.5, .5, 1.1), deerMat)); b.position.y = 1.0; d.add(b);
      const n = new THREE.Mesh(new THREE.BoxGeometry(.2, .6, .2), deerMat); n.position.set(0, 1.45, .55); n.rotation.x = .4; d.add(n);
      const h = new THREE.Mesh(new THREE.BoxGeometry(.22, .24, .4), deerMat); h.position.set(0, 1.75, .8); d.add(h);
      for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.015, .02, .5, 4), light); a.position.set(s * .1, 2.05, .75); a.rotation.z = s * -.4; d.add(a); }
      const legs = []; for (const [x, z] of [[-.15, .4], [.15, .4], [-.15, -.4], [.15, -.4]]) { const l = new THREE.Group(); l.position.set(x, .8, z); const m = new THREE.Mesh(new THREE.CylinderGeometry(.05, .035, .8, 5), deerMat); m.position.y = -.4; l.add(m); d.add(l); legs.push(l); }
      d.userData.legs = legs; d.traverse(o => { o.castShadow = true; }); return d; };
    for (let i = 0; i < 7; i++) { const m = mk(); scene.add(m);
      const a = { m, x: 0, z: 0, tx: 0, tz: 0, hp: 1, dead: 0, wait: 0, ph: rnd() * 6, ry: 0, v: 0 };
      const spawn = () => { for (let k = 0; k < 30; k++) { const an = rnd() * 6.283, r = Math.sqrt(rnd()) * (FOREST.r - 3), x = FOREST.x + Math.cos(an) * r, z = FOREST.z + Math.sin(an) * r; if (Math.hypot(x, z) < 64) { a.x = a.tx = x; a.z = a.tz = z; return; } } };
      a.spawn = spawn; spawn(); animals.push(a); } }

  /* --- إسطبل الخيل --- */
  { const sx = -32, sz = 31, g = new THREE.Group(); g.position.set(sx, 0, sz); scene.add(g);
    const roofs = sh(new THREE.Mesh(new THREE.BoxGeometry(14, .25, 5), M(0x6b3a22))); roofs.position.set(0, 3.2, 0); g.add(roofs);
    for (const x of [-6.6, -2.2, 2.2, 6.6]) { const p = sh(new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 3.2, 6), woodD)); p.position.set(x, 1.6, -2.2); g.add(p); }
    const back = sh(new THREE.Mesh(new THREE.BoxGeometry(14, 3, .2), M(0x8a5a35))); back.position.set(0, 1.5, -2.4); g.add(back);
    for (let i = 0; i < 10; i++) { const f = sh(new THREE.Mesh(new THREE.BoxGeometry(1.4, .1, .08), woodM)); f.position.set(-6.3 + i * 1.4, .9, 3.2); g.add(f); }
    colliders.push([sx, sz - 2.3, 7]);
    const cols = [[0x8a5a33, 0x2b1a0e], [0x2e2a28, 0x111111], [0xe8e2d6, 0xb9b2a3], [0xb98349, 0x3b2410]]; W.stable = [];
    cols.forEach((c, i) => { const h = buildHorse(THREE, c[0], c[1]); h.position.set(sx - 5 + i * 3.3, 0, sz + .4); h.rotation.y = -.3 + rnd() * .6; scene.add(h); W.stable.push(h); });
    W.ticks.push((dt, t) => { W.stable.forEach((h, i) => animateHorse(h, 0, 0, t + i * 2)); });
    zones.push({ id: 'horse', x: -32, z: 28, r: 7, icon: '🐎', label: 'اركب حصان' }); }

  /* --- حلبة السباق --- */
  { const { x: cx, z: cz, a, b } = TRACK, N = 96, wd = 2.6, pos = [], idx = [], P = (th, off) => { const px = cx + (a + off) * Math.cos(th), pz = cz + (b + off) * Math.sin(th); return [px, pz]; };
    for (let i = 0; i <= N; i++) { const th = i / N * 6.2832, [x1, z1] = P(th, -wd), [x2, z2] = P(th, wd); pos.push(x1, .03, z1, x2, .03, z2); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const tm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 1, side: THREE.DoubleSide })); tm.receiveShadow = true; scene.add(tm);
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(.08, .08, .9, 5).translate(0, .45, 0), M(0xf2f2f2), N), flag = new THREE.InstancedMesh(new THREE.ConeGeometry(.16, .3, 4).translate(0, .95, 0), new THREE.MeshBasicMaterial({ color: 0xe02b2b }), N);
    let k = 0; for (let i = 0; i < N; i += 2) for (const o of [-wd - .3, wd + .3]) { const [x, z] = P(i / N * 6.2832, o); dummy.position.set(x, 0, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); post.setMatrixAt(k, dummy.matrix); flag.setMatrixAt(k, dummy.matrix); k++; if (k >= N) break; }
    post.count = flag.count = k; scene.add(post, flag);
    const th0 = Math.PI * 1.5, [gx, gz] = P(th0, 0);   // خط البداية في الشمال
    const cmat = new THREE.MeshBasicMaterial({ color: 0xffffff }); for (const s of [-1, 1]) { const p = sh(new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 4.4, 8), M(0xdddddd))); p.position.set(gx + s * (wd + .6), 2.2, gz); scene.add(p); }
    const ban = new THREE.Mesh(new THREE.BoxGeometry(wd * 2 + 1.4, .9, .1), new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); } return new THREE.CanvasTexture(c); })() })); ban.position.set(gx, 4.1, gz); scene.add(ban);
    zones.push({ id: 'race', x: gx, z: gz + 3, r: 6, icon: '🏁', label: 'سباق' });
    // نقاط التحقق: 4 لكل دورة، آخرها خط النهاية
    W.cps = []; for (let k2 = 1; k2 <= 4; k2++) { const [x, z] = P(th0 + k2 * Math.PI / 2, 0); W.cps.push({ x, z }); }
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 14, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x4dffb0, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); bm.visible = false; bm.position.y = 7; scene.add(bm); W.beacon = bm; }

  /* --- توسعة الجزيرة: كافتيريا الشاطئ + كرة طائرة + مخيم + حطام سفينة + قوارب + نخيل + نوارس --- */
  { const pad = (txt, bg, fg, w = 512, h = 128) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10); x.fillStyle = fg; x.font = 'bold 58px Tahoma,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 3); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const bx = (g, w, h, d, px, py, pz, m, cast = true) => { const o = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), cast); o.position.set(px, py, pz); g.add(o); return o; };
    const cyl = (g, rt, rb, h, px, py, pz, m, seg = 8) => { const o = sh(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m)); o.position.set(px, py, pz); g.add(o); return o; };
    const thatch = M(0xc9a64a, .95), canvasM = [0xd94a3a, 0x3a7ad9, 0xe0b030, 0x3aa86a].map(c => M(c, .9));
    // 1) كافتيريا الشاطئ
    { const kx = 6, kz = -52, g = new THREE.Group(); g.position.set(kx, groundH(kx, kz), kz); scene.add(g);
      bx(g, 8, .2, 5.4, 0, .1, 0, woodD);
      for (const [x, z] of [[-3.6, -2.4], [3.6, -2.4], [-3.6, 2.4], [3.6, 2.4]]) cyl(g, .1, .1, 3.2, x, 1.7, z, woodD, 6);
      const rf = sh(new THREE.Mesh(new THREE.ConeGeometry(6.2, 2, 4), thatch)); rf.rotation.y = Math.PI / 4; rf.scale.z = .72; rf.position.y = 4.2; g.add(rf);
      bx(g, 5, 1.05, .8, 0, .72, -1.9, woodM); bx(g, 5.2, .1, 1, 0, 1.28, -1.9, woodD);
      for (let i = 0; i < 4; i++) { const b = cyl(g, .13, .13, .3, -1.7 + i * 1.1, 1.48, -1.85, M([0xd94a3a, 0x3aa86a, 0xe0b030, 0x3a7ad9][i], .4), 8); }
      for (let i = 0; i < 3; i++) { cyl(g, .22, .22, .06, -1.6 + i * 1.6, .8, .2, woodM, 10); cyl(g, .05, .05, .8, -1.6 + i * 1.6, .4, .2, woodD, 6); }
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: pad('☕ كافتيريا الشاطئ', '#2a1608', '#ffd28a') })); sg.position.set(0, 2.75, 2.65); g.add(sg);
      for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.09, 6, 5), new THREE.MeshBasicMaterial({ color: [0xffd28a, 0xff7a7a, 0x9affc0, 0x9ac8ff][i % 4] })); const t = i / 8; l.position.set(-3.6 + t * 7.2, 3.1 - Math.sin(t * Math.PI) * .35, 2.4); g.add(l); }
      const lp = new THREE.PointLight(0xffc27a, 4, 14, 1.8); lp.position.set(0, 2.8, 1); g.add(lp);
      for (const [ox, oz, ci] of [[-6.2, 4.5, 0], [6.4, 4.8, 1]]) { cyl(g, .5, .5, .06, ox, .8, oz, woodM, 12); cyl(g, .05, .05, .8, ox, .4, oz, woodD, 6); cyl(g, .04, .04, 2.6, ox, 1.3, oz, woodD, 6); const um = sh(new THREE.Mesh(new THREE.ConeGeometry(1.7, .7, 10), canvasM[ci])); um.position.set(ox, 2.7, oz); g.add(um);
        for (let k = 0; k < 2; k++) { const a = k * 3.14 + .5; cyl(g, .22, .22, .06, ox + Math.cos(a) * 1.1, .46, oz + Math.sin(a) * 1.1, woodM, 8); cyl(g, .04, .04, .46, ox + Math.cos(a) * 1.1, .23, oz + Math.sin(a) * 1.1, woodD, 5); } }
      colliders.push([kx, kz - 1.8, 2.8], [kx - 6.2, kz + 4.5, .6], [kx + 6.4, kz + 4.8, .6]); }
    // 2) ملعب كرة طائرة
    { const vx = 28, vz = -47, g = new THREE.Group(); g.position.set(vx, groundH(vx, vz), vz); scene.add(g);
      const sand = new THREE.Mesh(new THREE.BoxGeometry(19, .06, 10), M(0xe8d7a0, 1)); sand.position.y = .04; sand.receiveShadow = true; g.add(sand);
      const ln = new THREE.MeshBasicMaterial({ color: 0xffffff }); for (const [w, d, x, z] of [[18, .12, 0, -4.5], [18, .12, 0, 4.5], [.12, 9, -9, 0], [.12, 9, 9, 0]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), ln); l.position.set(x, .08, z); g.add(l); }
      for (const z of [-5.1, 5.1]) cyl(g, .06, .06, 2.5, 0, 1.25, z, M(0x888888, .5), 6);
      const nt = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 16; const x = c.getContext('2d'); x.clearRect(0, 0, 128, 16); x.strokeStyle = '#fff'; x.lineWidth = 1; for (let i = 0; i <= 32; i++) { x.beginPath(); x.moveTo(i * 4, 0); x.lineTo(i * 4, 16); x.stroke(); } for (let j = 0; j <= 4; j++) { x.beginPath(); x.moveTo(0, j * 4); x.lineTo(128, j * 4); x.stroke(); } x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 3); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; })();
      const net = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 1), new THREE.MeshBasicMaterial({ map: nt, transparent: true, side: THREE.DoubleSide, depthWrite: false })); net.rotation.y = Math.PI / 2; net.position.y = 2.0; g.add(net);
      const ball = sh(new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 10), M(0xfafafa, .5))); ball.position.set(-4, .26, 1); g.add(ball);
      W.ticks.push((dt, t) => { ball.position.y = .26 + Math.abs(Math.sin(t * 1.6)) * .02; });
      colliders.push([vx, vz - 5.1, .3], [vx, vz + 5.1, .3]);
      zones.push({ id: 'volley', x: vx, z: vz, r: 8, icon: '🏐', label: 'ملعب كرة طائرة', info: 1 }); }
    // 3) مخيم + نار صغيرة
    { const cx = -54, cz = 10, g = new THREE.Group(); g.position.set(cx, groundH(cx, cz), cz); scene.add(g);
      for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .5, x = Math.cos(a) * 7, z = Math.sin(a) * 7; const tn = sh(new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.2, 4), canvasM[i])); tn.rotation.y = a + Math.PI / 4; tn.scale.z = 1.3; tn.position.set(x, 1.1, z); g.add(tn);
        const dr = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1.4), M(0x1a1410, 1, { side: THREE.DoubleSide })); dr.position.set(x + Math.cos(a) * -1.05, .75, z + Math.sin(a) * -1.05); dr.rotation.y = -a + Math.PI / 2; g.add(dr);
        colliders.push([cx + x, cz + z, 1.7]); }
      for (let i = 0; i < 4; i++) { const l = cyl(g, .07, .07, 1, 0, .16, 0, M(0x4a2f1a, 1), 5); l.rotation.set(1.3, i * 1.6, 0); }
      const fm = new THREE.Mesh(new THREE.ConeGeometry(.28, .85, 6), new THREE.MeshBasicMaterial({ color: 0xff8a1f })); fm.position.y = .6; g.add(fm);
      const fl2 = new THREE.PointLight(0xff9a3c, 6, 11, 1.8); fl2.position.y = 1; g.add(fl2);
      W.ticks.push((dt, t) => { fm.scale.y = 1 + Math.sin(t * 12 + 2) * .18; fl2.intensity = 5.5 + Math.sin(t * 13 + 1) * 1.6; });
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + 1.1, x = Math.cos(a) * 2.5, z = Math.sin(a) * 2.5; const lg = cyl(g, .22, .22, 1.1, x, .22, z, M(0x9c6a3e, .9), 8); lg.rotation.z = Math.PI / 2; lg.rotation.y = -a; seats.push({ x: cx + x, z: cz + z, ry: toward(cx + x, cz + z, cx, cz), y: groundH(cx, cz) + .5 }); }
      colliders.push([cx, cz, .7]); }
    // 4) حطام سفينة + كنز
    { const wx = -56, wz = 34, g = new THREE.Group(); g.position.set(wx, groundH(wx, wz) + .1, wz); g.rotation.set(.12, .5, .28); scene.add(g);
      const hullM = M(0x5a3a22, .95); bx(g, 3.4, 1.2, 9.5, 0, .7, 0, hullM); bx(g, .25, 1.5, 7, -1.7, 1.5, -.5, hullM); bx(g, .25, 1.2, 4, 1.7, 1.4, 1.6, hullM);
      for (let i = 0; i < 6; i++) bx(g, 3.4, .15, .2, 0, 1.52, -3.6 + i * 1.5, woodD);
      cyl(g, .13, .17, 6, .3, 4, -.5, woodD, 6).rotation.z = .35;
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), M(0xe4dcc4, 1, { side: THREE.DoubleSide })); sail.position.set(1.3, 4.3, -.5); sail.rotation.set(.1, 1.2, .35); g.add(sail);
      for (let i = 0; i < 3; i++) { const br = cyl(g, .38, .38, .7, -.6 + i * .7, 1.45, 3 - i * .3, M(0x6b4a2a, .9), 10); }
      colliders.push([wx + 1, wz - 2, 2], [wx - 1, wz + 2.4, 2]);
      const cx2 = wx + 5, cz2 = wz + 1, ch = new THREE.Group(); ch.position.set(cx2, groundH(cx2, cz2), cz2); scene.add(ch);
      bx(ch, 1, .5, .65, 0, .25, 0, M(0x7a4a22, .8)); bx(ch, 1.04, .1, .68, 0, .55, 0, M(0xd4a62a, .4, { metalness: .6 }));
      const gl = new THREE.PointLight(0xffd34a, 2.5, 6, 2); gl.position.y = .8; ch.add(gl); W.ticks.push((dt, t) => { gl.intensity = 2.2 + Math.sin(t * 3) * .6; });
      zones.push({ id: 'wreck', x: wx + 3, z: wz, r: 7, icon: '🏴‍☠️', label: 'حطام سفينة وكنز', info: 1 }); }
    // 5) قوارب على الرمل
    for (const [bx0, bz0, ry] of [[-6, -61, .4], [16, -60, -.5]]) { const g = new THREE.Group(); g.position.set(bx0, groundH(bx0, bz0) + .05, bz0); g.rotation.y = ry; scene.add(g);
      const hull = sh(new THREE.Mesh(new THREE.CylinderGeometry(1, .6, .7, 10, 1, true), M(0x2a6fd6, .8, { side: THREE.DoubleSide }))); hull.scale.set(1, 1, 2.7); hull.position.y = .45; g.add(hull);
      bx(g, 1.8, .06, 4.6, 0, .18, 0, woodM); for (const z of [-.8, .9]) bx(g, 1.8, .08, .3, 0, .62, z, woodD);
      for (const s of [-1, 1]) { const o = cyl(g, .035, .035, 2.2, s * 1.1, .95, .2, woodD, 5); o.rotation.z = s * .9; }
      colliders.push([bx0, bz0, 1.5]); }
    // 6) نخيل على الشاطئ (instanced)
    { const pal = [], trAbs2 = (x, z) => { const nx = (x - TRACK.x) / (TRACK.a + 9), nz = (z - TRACK.z) / (TRACK.b + 9); return nx * nx + nz * nz < 1; };
      for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + rnd() * .12, r = 59.5 + rnd() * 3.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (trAbs2(x, z) || (Math.abs(x) < 6 && z > 40) || (x > 22 && x < 71 && z > -10 && z < 30) || (x > -50 && x < -16 && z > 14 && z < 50) || Math.hypot(x - MT.x, z - MT.z) < 26 || Math.hypot(x - 42, z + 30) < 21 || Math.hypot(x - 6, z + 52) < 9 || Math.hypot(x - 28, z + 47) < 12 || Math.hypot(x + 56, z - 34) < 9 || Math.hypot(x + 6, z + 61) < 4 || Math.hypot(x - 16, z + 60) < 4) continue;
        pal.push({ x, z, s: .8 + rnd() * .5, ry: rnd() * 6.28 }); colliders.push([x, z, .35]); }
      const trI = new THREE.InstancedMesh(new THREE.CylinderGeometry(.13, .17, .9, 6), M(0x8a6a44, 1), pal.length * 6), frI = new THREE.InstancedMesh(new THREE.PlaneGeometry(.75, 2.7).translate(0, 1.35, 0), M(0x2f8a3a, .8, { side: THREE.DoubleSide }), pal.length * 7);
      const mm = new THREE.Matrix4(), P = new THREE.Matrix4(), C = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), e = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
      pal.forEach((p, k) => { P.compose(v.set(p.x, groundH(p.x, p.z), p.z), q.setFromEuler(e.set(0, p.ry, 0)), sc.setScalar(p.s));
        for (let i = 0; i < 6; i++) { C.compose(v.set(i * i * .035, .45 + i * .85, 0), qa.setFromEuler(e.set(0, 0, -i * .07)), sc.set(1 - i * .06, 1, 1 - i * .06)); mm.copy(P).multiply(C); trI.setMatrixAt(k * 6 + i, mm); }
        for (let j = 0; j < 7; j++) { qa.setFromAxisAngle(Y, j * .8976 + rnd() * .2); q.setFromAxisAngle(X, -1.2 - rnd() * .25); qa.multiply(q); C.compose(v.set(.875, 4.7, 0), qa, sc.set(1, 1, 1)); mm.copy(P).multiply(C); frI.setMatrixAt(k * 7 + j, mm); } });
      trI.castShadow = frI.castShadow = true; scene.add(trI, frI); }
    // 7) نوارس تدور فوق الجزيرة
    { const gm = new THREE.MeshBasicMaterial({ color: 0xf4f4f4, side: THREE.DoubleSide }), gulls = [];
      for (let i = 0; i < 8; i++) { const gg = new THREE.Group(), wl = new THREE.Mesh(new THREE.PlaneGeometry(.9, .22), gm), wr = wl.clone(); wl.position.x = -.45; wr.position.x = .45; const wL = new THREE.Group(), wR = new THREE.Group(); wL.add(wl); wR.add(wr); gg.add(wL, wR); const bd = new THREE.Mesh(new THREE.BoxGeometry(.18, .15, .5), gm); gg.add(bd); gg.scale.setScalar(1.4); scene.add(gg); gulls.push({ gg, wL, wR, r: 22 + rnd() * 38, h: 14 + rnd() * 12, sp: (.12 + rnd() * .12) * (i % 2 ? 1 : -1), ph: rnd() * 6.28, fl: 5 + rnd() * 3 }); }
      W.ticks.push((dt, t) => { for (const g of gulls) { const a = g.ph + t * g.sp; g.gg.position.set(Math.cos(a) * g.r, g.h + Math.sin(t * .7 + g.ph) * 1.5, Math.sin(a) * g.r); g.gg.rotation.y = -a + (g.sp > 0 ? Math.PI : 0); g.gg.rotation.z = g.sp > 0 ? .25 : -.25; const f = Math.sin(t * g.fl + g.ph) * .6; g.wL.rotation.z = f; g.wR.rotation.z = -f; } }); }
  }

  /* --- واقعية الجزيرة: مياه متحركة وضحلة + خامة أرض + عشب وزهور وصخور وشجيرات + مسارات + غيوم + يراعات --- */
  { const cvs = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    // أ) ماء: خريطة نتوءات تتحرك + حلقة ضحلة فيروزية عند الشاطئ
    { const bt = cvs(256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const x = rnd() * w, y = rnd() * h, l = 6 + rnd() * 22; g.strokeStyle = `rgba(${rnd() > .5 ? 255 : 0},${rnd() > .5 ? 255 : 0},255,${.05 + rnd() * .1})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + (rnd() - .5) * 6, x + l, y); g.stroke(); } });
      bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(90, 90); bt.colorSpace = THREE.NoColorSpace; sea.material.bumpMap = bt; sea.material.bumpScale = 2.4; sea.material.needsUpdate = true;
      W.ticks.push((dt, t) => { bt.offset.set(t * .006, t * .004); });
      const st = cvs(256, 256, (g, w, h) => { const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(70,215,200,0)'); gr.addColorStop(.5, 'rgba(70,215,200,0)'); gr.addColorStop(.56, 'rgba(90,225,205,.85)'); gr.addColorStop(.72, 'rgba(60,190,205,.5)'); gr.addColorStop(.9, 'rgba(40,150,200,.14)'); gr.addColorStop(1, 'rgba(40,150,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      const sh2 = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false })); sh2.rotation.x = -Math.PI / 2; sh2.position.y = -.44; scene.add(sh2);
      const foam2 = new THREE.Mesh(new THREE.RingGeometry(66.5, 67.4, 90), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false })); foam2.rotation.x = -Math.PI / 2; foam2.position.y = -.45; scene.add(foam2);
      W.ticks.push((dt, t) => { const k = (Math.sin(t * .9) + 1) / 2; foam2.scale.setScalar(1 + k * .02); foam2.material.opacity = .15 + k * .25; }); }
    // ب) خامة تفاصيل للأرض
    { const dt2 = cvs(256, 256, (g, w, h) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const v = 150 + rnd() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},${.25 + rnd() * .5})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 3); } });
      dt2.wrapS = dt2.wrapT = THREE.RepeatWrapping; dt2.repeat.set(95, 95); W.terrain.material.map = dt2; W.terrain.material.needsUpdate = true; }
    // ج) عشب وزهور وصخور وشجيرات (instanced)
    const okG = (x, z) => { const r = Math.hypot(x, z); return r > 8 && r < 58 && slopeAt(x, z) < .35 && free(x, z, 0) && Math.hypot(x - 6, z + 52) > 8 && Math.hypot(x - 28, z + 47) > 11 && Math.hypot(x + 54, z - 10) > 12 && Math.hypot(x + 56, z - 34) > 8 && Math.hypot(x - 3, z + 13.5) > 5 && !(Math.abs(x) < 3 && z > 6 && z < 58); };
    const dm = new THREE.Object3D(), cc = new THREE.Color();
    { const N = 1700, gI = new THREE.InstancedMesh(new THREE.ConeGeometry(.11, .6, 3).translate(0, .3, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), N); let n = 0;
      for (let tr = 0; n < N && tr < 9000; tr++) { const a = rnd() * 6.283, r = 8 + rnd() * 50, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!okG(x, z)) continue; const s = .6 + rnd() * 1.1; dm.position.set(x, groundH(x, z), z); dm.rotation.set((rnd() - .5) * .35, rnd() * 6, (rnd() - .5) * .35); dm.scale.set(s, s * (.7 + rnd() * .9), s); dm.updateMatrix(); gI.setMatrixAt(n, dm.matrix); cc.setHSL(.22 + rnd() * .07, .5 + rnd() * .2, .25 + rnd() * .15); gI.setColorAt(n, cc); n++; }
      gI.count = n; gI.frustumCulled = false; scene.add(gI);
      const FN = 320, fI = new THREE.InstancedMesh(new THREE.SphereGeometry(.075, 5, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7 }), FN); n = 0; const pal = [0xffffff, 0xf2d230, 0xe85a9a, 0xe8453a, 0xb08af0];
      for (let tr = 0; n < FN && tr < 6000; tr++) { const a = rnd() * 6.283, r = 10 + rnd() * 47, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!okG(x, z)) continue; dm.position.set(x, groundH(x, z) + .25 + rnd() * .12, z); dm.rotation.set(0, 0, 0); dm.scale.setScalar(.8 + rnd() * .7); dm.updateMatrix(); fI.setMatrixAt(n, dm.matrix); cc.setHex(pal[Math.floor(rnd() * pal.length)]); fI.setColorAt(n, cc); n++; }
      fI.count = n; fI.frustumCulled = false; scene.add(fI); }
    { const N = 85, rI = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), N); let n = 0;
      for (let tr = 0; n < N && tr < 5000; tr++) { const beach = n < 45, a = rnd() * 6.283, r = beach ? 57 + rnd() * 9 : 10 + rnd() * 48, x = Math.cos(a) * r, z = Math.sin(a) * r; if (beach ? (trAbs(x, z) || (Math.abs(x) < 6 && z > 40) || Math.hypot(x - 6, z + 52) < 8 || Math.hypot(x - 28, z + 47) < 11 || Math.hypot(x + 56, z - 34) < 9 || Math.hypot(x - MT.x, z - MT.z) < 25) : !okG(x, z)) continue; const s = beach ? .25 + rnd() * .7 : .3 + rnd() * .9; dm.position.set(x, groundH(x, z) + s * .3, z); dm.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); dm.scale.set(s * (1 + rnd() * .6), s * .7, s * (.9 + rnd() * .5)); dm.updateMatrix(); rI.setMatrixAt(n, dm.matrix); cc.setHSL(.08 + rnd() * .04, .08 + rnd() * .1, .38 + rnd() * .22); rI.setColorAt(n, cc); if (s > .8) colliders.push([x, z, s * .8]); n++; }
      rI.count = n; rI.castShadow = true; rI.frustumCulled = false; scene.add(rI); }
    { const N = 34, bI = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), N * 3); let n = 0, k = 0;
      for (let tr = 0; n < N && tr < 4000; tr++) { const a = rnd() * 6.283, r = 12 + rnd() * 44, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!okG(x, z) || inForest(x, z)) continue; for (let j = 0; j < 3; j++) { const s = .5 + rnd() * .5; dm.position.set(x + (rnd() - .5) * 1.2, groundH(x, z) + s * .6, z + (rnd() - .5) * 1.2); dm.rotation.set(0, rnd() * 6, 0); dm.scale.set(s * 1.2, s * .85, s * 1.2); dm.updateMatrix(); bI.setMatrixAt(k, dm.matrix); cc.setHSL(.27 + rnd() * .06, .5, .18 + rnd() * .1); bI.setColorAt(k++, cc); } colliders.push([x, z, .9]); n++; }
      bI.count = k; bI.castShadow = true; bI.frustumCulled = false; scene.add(bI); }
    // د) مسارات ترابية بين الأماكن
    { const dirt = cvs(128, 128, (g, w, h) => { g.fillStyle = '#9a7a52'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = 90 + rnd() * 80 | 0; g.fillStyle = `rgba(${v + 40},${v + 12},${v - 18},${.3 + rnd() * .4})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); } });
      dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping; const dmat = new THREE.MeshStandardMaterial({ map: dirt, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const path = (x1, z1, x2, z2, w = 2.2) => { const L = Math.hypot(x2 - x1, z2 - z1), m = new THREE.Mesh(new THREE.PlaneGeometry(w, L), dmat.clone()); m.material.map = dirt.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(w / 2.5, L / 2.5); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(x2 - x1, z2 - z1); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, .045, (z1 + z2) / 2); m.receiveShadow = true; scene.add(m); };
      path(0, 8, 0, 30.2, 2.6); path(0, 62, 0, 69.5, 2.6); path(-7, 3, -24, 18); path(-8, -1, -50, 9); path(1, -8, 6, -48, 2.4); path(8, -6, 26, -44); path(8, 3, 24, 8); }
    // هـ) غيوم تنجرف بلطف
    { const ct = cvs(256, 128, (g, w, h) => { for (let i = 0; i < 26; i++) { const x = 50 + rnd() * 156, y = 44 + rnd() * 40, r = 22 + rnd() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,225,205,.55)'); gr.addColorStop(1, 'rgba(255,200,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } });
      const clouds = []; for (let i = 0; i < 12; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: .55 + rnd() * .3, color: i % 3 === 0 ? 0xffc8b8 : 0xffe8d6 })); const s = 110 + rnd() * 120; sp.scale.set(s * 2, s, 1); scene.add(sp); clouds.push({ sp, r: 170 + rnd() * 230, h: 70 + rnd() * 70, a: rnd() * 6.283, v: .004 + rnd() * .006 }); }
      W.ticks.push((dt, t) => { for (const c of clouds) { const a = c.a + t * c.v; c.sp.position.set(Math.cos(a) * c.r, c.h, Math.sin(a) * c.r); } }); }
    // و) يراعات ليلية قرب الغابة والساحة
    { const N = 70, pos = new Float32Array(N * 3), seeds = []; for (let i = 0; i < N; i++) { const near = i < 40, cx = near ? 42 : 0, cz = near ? -30 : 0, rr = near ? 18 : 16; seeds.push({ x: cx + (rnd() - .5) * rr * 2, z: cz + (rnd() - .5) * rr * 2, y: .8 + rnd() * 2.2, p: rnd() * 6.28, s: .3 + rnd() * .5 }); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const ff = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8ff7a, size: .32, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending })); ff.frustumCulled = false; scene.add(ff);
      W.ticks.push((dt, t) => { for (let i = 0; i < N; i++) { const s = seeds[i]; pos[i * 3] = s.x + Math.sin(t * s.s + s.p) * 1.6; pos[i * 3 + 1] = s.y + Math.sin(t * s.s * 1.7 + s.p) * .5; pos[i * 3 + 2] = s.z + Math.cos(t * s.s * .8 + s.p) * 1.6; } geo.attributes.position.needsUpdate = true; ff.material.opacity = .65 + Math.sin(t * 3) * .25; }); }

    // ز) لوحة الشرف (تتحدّث من الفائزين في الغرفة + أرقام الجهاز القياسية)
    { const hx = 3, hz = -13.5, ry = toward(hx, hz), g = new THREE.Group(); g.position.set(hx, groundH(hx, hz), hz); g.rotation.y = ry; scene.add(g);
      const stone = M(0x8a8478, 1), gold = M(0xd9a82a, .35, { metalness: .8 }), dark = M(0x2a1a0e, .9);
      const bx2 = (w, h, d, x, y, z, m) => { const o = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(x, y, z); g.add(o); return o; };
      bx2(6.4, .3, 2.2, 0, .15, 0, stone); bx2(5.9, .3, 1.8, 0, .45, 0, stone);
      for (const sx of [-1, 1]) bx2(.32, 4.7, .32, sx * 2.85, 2.65, -.25, M(0x5a3a1c, .85));
      bx2(6.1, .3, .7, 0, 5.15, -.2, M(0x5a3a1c, .85));
      const cv2 = document.createElement('canvas'); cv2.width = 1024; cv2.height = 640; const cx = cv2.getContext('2d'), tex = new THREE.CanvasTexture(cv2); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.375), new THREE.MeshBasicMaterial({ map: tex })); board.position.set(0, 2.9, -.05); g.add(board);
      bx2(5.7, .16, .22, 0, 4.66, -.06, gold); bx2(5.7, .16, .22, 0, 1.13, -.06, gold); bx2(.16, 3.6, .22, -2.78, 2.9, -.06, gold); bx2(.16, 3.6, .22, 2.78, 2.9, -.06, gold);
      const cup = new THREE.Group(); cup.position.set(0, 5.3, -.2); g.add(cup);
      const lathe = new THREE.LatheGeometry([[0, 0], [.34, 0], [.38, .08], [.2, .14], [.14, .34], [.15, .5], [.4, .74], [.42, .86], [.34, .86], [.3, .78], [0, .6]].map(p => new THREE.Vector2(p[0], p[1])), 14);
      const cm = sh(new THREE.Mesh(lathe, gold)); cup.add(cm); for (const sx of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(.17, .03, 5, 10, Math.PI), gold); hd.position.set(sx * .42, .66, 0); hd.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2; cup.add(hd); }
      W.ticks.push((dt, t) => { cup.rotation.y = t * .6; });
      for (const sx of [-1, 1]) { const tp = sh(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.5, 6), dark)); tp.position.set(sx * 3.6, .75, .4); g.add(tp); const fm2 = new THREE.Mesh(new THREE.ConeGeometry(.14, .45, 6), new THREE.MeshBasicMaterial({ color: 0xff9a2a })); fm2.position.set(sx * 3.6, 1.7, .4); g.add(fm2); W.ticks.push((dt, t) => { fm2.scale.y = 1 + Math.sin(t * 13 + sx) * .2; }); }
      const tl = new THREE.PointLight(0xffb060, 2.4, 12, 2); tl.position.set(0, 2.6, 1.6); g.add(tl);
      const cs2 = Math.cos(ry), sn2 = Math.sin(ry); for (const sx of [-1, 1]) colliders.push([hx + cs2 * sx * 2.85, hz - sn2 * sx * 2.85, .5]); colliders.push([hx, hz, 2.2]);
      zones.push({ id: 'honor', x: hx, z: hz + 2.5, r: 7, icon: '🏆', label: 'لوحة الشرف', info: 1 });
      const CATS = [['🎣', 'أثقل سمكة'], ['🎯', 'أعلى نقاط رماية'], ['🦌', 'أكثر غزلان'], ['🏃', 'أسرع جري'], ['🐎', 'أسرع فارس']];
      const draw = rows => { const w = 1024, h = 640, c = cx; const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2b1a0c'); bg.addColorStop(1, '#170d05'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#d9a82a'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 2; c.strokeRect(26, 26, w - 52, h - 52);
        c.fillStyle = '#ffd36a'; c.font = 'bold 70px Tahoma,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏆 لوحة الشرف 🏆', w / 2, 82);
        c.strokeStyle = 'rgba(217,168,42,.6)'; c.beginPath(); c.moveTo(80, 132); c.lineTo(w - 80, 132); c.stroke();
        CATS.forEach((ct, i) => { const y = 192 + i * 80, r = rows && rows[i]; c.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.09)'; c.fillRect(46, y - 36, w - 92, 72);
          c.textAlign = 'right'; c.fillStyle = '#ffe9b0'; c.font = 'bold 40px Tahoma,Arial'; c.fillText(ct[0] + ' ' + ct[1], w - 66, y + 2);
          c.textAlign = 'left'; c.fillStyle = r ? '#7dffa0' : '#8a7a60'; c.font = 'bold 38px Tahoma,Arial'; c.fillText(r ? r.val : '—', 70, y + 2);
          c.textAlign = 'center'; c.fillStyle = r ? '#ffffff' : '#8a7a60'; c.font = 'bold 40px Tahoma,Arial'; c.fillText(r ? r.name : 'لسه ما في بطل', 500, y + 2); });
        tex.needsUpdate = true; };
      draw(null); W.honor = { set: draw }; }
  }

  W.update = (dt, t, player) => {
    W.ticks.forEach(f => f(dt, t));
    for (const a of animals) {
      if (a.dead) { a.dead -= dt; a.m.rotation.z = Math.min(1.5, a.m.rotation.z + dt * 4); if (a.dead <= 0) { a.spawn(); a.m.rotation.z = 0; a.m.visible = true; a.dead = 0; a.hp = 1; } else if (a.dead < 1) a.m.visible = false; a.m.position.set(a.x, groundH(a.x, a.z), a.z); continue; }
      const dp = Math.hypot(player.x - a.x, player.z - a.z), flee = dp < 11;
      if (flee) { a.tx = a.x + (a.x - player.x) / dp * 12; a.tz = a.z + (a.z - player.z) / dp * 12; }
      else if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1 || a.wait > 0) { if ((a.wait -= dt) <= 0) { const an = rnd() * 6.283, r = 4 + rnd() * 8; a.tx = a.x + Math.cos(an) * r; a.tz = a.z + Math.sin(an) * r; a.wait = 2 + rnd() * 5; if (Math.hypot(a.tx - FOREST.x, a.tz - FOREST.z) > FOREST.r + 6 || Math.hypot(a.tx, a.tz) > 66) { a.tx = FOREST.x; a.tz = FOREST.z; } } a.v *= .8; }
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d > .5 && (flee || a.wait <= 0 || d > 1)) { const sp = flee ? 6 : 1.4; a.x += dx / d * sp * dt; a.z += dz / d * sp * dt; a.ry = Math.atan2(dx, dz); a.v = sp; a.wait = Math.max(0, a.wait - dt); }
      a.ph += a.v * dt * 2.2; const ls = a.m.userData.legs; ls.forEach((l, i) => { l.rotation.x = Math.sin(a.ph + (i % 2 ? 1.6 : 0) + (i > 1 ? 3 : 0)) * Math.min(.9, a.v * .3); });
      a.m.position.set(a.x, groundH(a.x, a.z), a.z); a.m.rotation.y = a.ry;
    }
  };
  W.FOREST = FOREST; W.toward = toward;
  return W;
}
