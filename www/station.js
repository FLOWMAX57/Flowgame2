// محطة الفضاء الدولية (جزء منها مدمر) + قمر صناعي مقفول بكود من 4 أرقام.
// الأرقام الأربعة موزعة على الخريطة. اللاعب يجمعها ويكتب الكود عشان يفتح القمر.
const KEY = 'ls_station_v1';
const CODE = '6757';
const STX = 280, STZ = -280;                       // مكان المحطة على الخريطة
const PICKUPS = [                                  // أماكن الأرقام الأربعة بالترتيب
  { d: '6', x: -200, z: 150 }, { d: '7', x: 150, z: -120 },
  { d: '5', x: 60, z: 240 },   { d: '7', x: -260, z: -200 },
];

export function createStation(THREE, scene, notice) {
  const M = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, metalness: .4, emissive: e, emissiveIntensity: e ? .6 : 0 });
  const metal = M(0xb9bfc8), dark = M(0x2b2f36), panel = M(0x1d3a6e, 0x0a1f3a), glow = M(0x3ddc84, 0x3ddc84);
  const red = M(0xff3030, 0xff3030), spark = new THREE.MeshBasicMaterial({ color: 0xffa040 });

  // المحطة
  const st = new THREE.Group(); st.position.set(STX, 0, STZ); scene.add(st);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, .4, 40), dark); pad.position.y = .2; st.add(pad);
  const mod = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 4), metal); mod.position.y = 2.6; st.add(mod);
  for (const x of [-4, 0, 4]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.2, .9, 3.9), glow); w.position.set(x, 3, 0); st.add(w); }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, 12), dark); arm.position.set(0, 5, 0); st.add(arm);
  for (const z of [-5.5, 5.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(7, .1, 3.6), panel); p.position.set(0, 5.1, z); st.add(p); }
  // الجزء المدمر: جناح مايل ومقطوع + شرار + حطام
  const wing = new THREE.Mesh(new THREE.BoxGeometry(5, .25, 3), dark); wing.position.set(-9, 3.4, 4); wing.rotation.set(.4, .3, .55); st.add(wing);
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.12, 6, 6), spark); s.position.set(-6 - i * .9, 4 + (i % 2), 2 + i * .4); st.add(s); }
  const debris = new THREE.Mesh(new THREE.BoxGeometry(1.2, .3, .8), metal); debris.position.set(-12, .4, -6); debris.rotation.y = .7; st.add(debris);

  // القمر الصناعي (مقفول لين يتكتب الكود)
  const sat = new THREE.Group(); sat.position.set(STX + 9, 2.4, STZ - 4); scene.add(sat);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), metal); sat.add(body);
  for (const x of [-1.9, 1.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, .05, 1), panel); p.position.x = x; sat.add(p); }
  const light = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 8), red); light.position.y = .95; sat.add(light);

  // أرقام الكود على الخريطة
  const pickups = PICKUPS.map((p, i) => {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M(0xffd24a, 0xffd24a)); box.position.y = .6; g.add(box);
    return { i, d: p.d, x: p.x, z: p.z, g, box, got: false };
  });
  let collected = [];
  try { collected = JSON.parse(localStorage.getItem(KEY) || '{"c":[],"u":false}').c || []; } catch {}
  let unlocked = false;
  try { unlocked = !!JSON.parse(localStorage.getItem(KEY) || '{}').u; } catch {}
  for (const p of pickups) if (collected.includes(p.i)) { p.got = true; p.g.visible = false; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ c: collected, u: unlocked })); } catch {} };
  const setLock = () => { light.material = unlocked ? glow : red; };
  setLock();

  // زر إدخال الكود
  const btn = document.createElement('button');
  btn.textContent = '🛰️ كود القمر';
  btn.style.cssText = 'position:fixed;left:10px;bottom:150px;z-index:20;background:#1c2a3a;color:#fff;border:1px solid #3ddc84;border-radius:12px;padding:8px 12px;font-size:13px;font-weight:700';
  btn.onclick = () => {
    if (unlocked) { notice('🛰️ القمر مفتوح. امشي للمحطة تشوفه.'); return; }
    const have = pickups.filter(p => p.got).length;
    if (have < 4) { notice('🔢 الأرقام اللي جمعتها: ' + have + ' من 4. دوّر الباقي على الخريطة.'); return; }
    const v = prompt('أدخل الكود (4 أرقام):');
    if (v === null) return;
    if (v.trim() === CODE) { unlocked = true; save(); setLock(); notice('✅ القمر اتفتح! امشي لعنده.'); }
    else notice('❌ الكود غلط.');
  };
  document.body.appendChild(btn);

  // تحديث كل إطار: جمع الأرقام
  function update(pos) {
    for (const p of pickups) {
      if (p.got) continue;
      p.box.rotation.y += .02;
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < 2.2) {
        p.got = true; p.g.visible = false; collected.push(p.i); save();
        notice('🔢 لقيت رقم: ' + p.d + '  (' + collected.length + '/4)');
      }
    }
    if (unlocked) light.material = (Math.floor(performance.now() / 500) % 2) ? glow : red;
  }
  return { update, unlocked: () => unlocked };
}
