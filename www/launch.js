// منصة الإطلاق: مشهد كامل — الصاروخ يطلع من الأرض، الكاميرا تتبعه، وبعدين تظهر المحطة.
const PAD_OFF = { x: -40, z: 40 };   // موقع المنصة بالنسبة للمحطة
export function createLaunch(THREE, scene, camera, player, notice, stx, stz, isUnlocked) {
  const px = stx + PAD_OFF.x, pz = stz + PAD_OFF.z;
  const M = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: .55, metalness: .35, emissive: e, emissiveIntensity: e ? .8 : 0 });
  const concrete = M(0x6b6f76), steel = M(0xc9ced6), red = M(0xc0262c), flameM = new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: .9 });

  // المنصة والبرج
  const pad = new THREE.Group(); pad.position.set(px, 0, pz); scene.add(pad);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(9, .6, 9), concrete); slab.position.y = .3; pad.add(slab);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(.5, 14, .5), steel); tower.position.set(3.2, 7, 0); pad.add(tower);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, .3, .3), steel); arm.position.set(1.6, 9, 0); pad.add(arm);

  // الصاروخ
  const rocket = new THREE.Group(); rocket.position.set(px, .6, pz); scene.add(rocket);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 6, 16), steel); body.position.y = 3.6; rocket.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.6, 1.6, 16), red); nose.position.y = 7.4; rocket.add(nose);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.4, 1.1), red); f.position.set(Math.cos(i * Math.PI / 2) * .65, 1.2, Math.sin(i * Math.PI / 2) * .65); f.rotation.y = -i * Math.PI / 2; rocket.add(f); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.55, 3, 14), flameM); flame.rotation.x = Math.PI; flame.position.y = -1.6; rocket.add(flame);

  // طبقة الانتقال (أبيض)
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:50;transition:none';
  document.body.appendChild(fade);

  // زر الإطلاق: يظهر لو قريب من المنصة والقمر مفتوح
  const btn = document.createElement('button');
  btn.textContent = '🚀 إطلاق';
  btn.style.cssText = 'position:fixed;right:10px;bottom:150px;z-index:20;background:#7a1216;color:#fff;border:1px solid #ffd24a;border-radius:12px;padding:10px 14px;font-size:14px;font-weight:800;display:none';
  document.body.appendChild(btn);

  let active = false, t = 0, lock = null;
  const ease = x => x * x * (3 - 2 * x);
  btn.onclick = () => { if (!active) { active = true; t = 0; lock = { x: px, y: 0, z: pz }; btn.style.display = 'none'; notice('🚀 الإطلاق! ثبّت...'); } };

  function update(dt, pos) {
    const near = Math.hypot(pos.x - px, pos.z - pz) < 5;
    if (!active) {
      btn.style.display = near && isUnlocked() ? 'block' : 'none';
      if (near && !isUnlocked()) { /* القمر ما اتفتح لسه */ }
      return false;
    }
    t += dt;
    const T = 9;                               // مدة المشهد بالثواني
    if (t < 6) {                               // الصعود: يتسارع
      const k = ease(t / 6);
      rocket.position.y = .6 + k * 60;
      flame.scale.set(1 + Math.sin(t * 40) * .15, 1 + k * 1.5, 1 + Math.sin(t * 40) * .15);
      camera.position.set(px + 10, 6 + k * 6, pz + 14);
      camera.lookAt(px, rocket.position.y, pz);
      camera.position.x += (Math.random() - .5) * .12 * (1 - t / 6);
    } else if (t < 7.5) {                      // يبيض الشاشة
      fade.style.opacity = String((t - 6) / 1.5);
    } else if (t < T) {                        // وصل المحطة: يفتح الشاشة ويحط اللاعب هناك
      if (!fade._moved) { fade._moved = true; player.position.set(stx + 4, 0, stz + 4); lock = { x: stx + 4, y: 0, z: stz + 4 }; rocket.visible = false; notice('🛰️ وصلت المحطة!'); }
      fade.style.opacity = String(1 - (t - 7.5) / 1.5);
      camera.position.set(stx + 10, 6, stz + 12); camera.lookAt(stx, 4, stz);
    } else {
      active = false; lock = null; fade._moved = false; fade.style.opacity = '0'; rocket.visible = true; rocket.position.y = .6; flame.scale.set(1, 1, 1);
    }
    if (lock) player.position.set(lock.x, lock.y, lock.z);   // اللاعب ثابت وقت المشهد
    return true;
  }
  return { update, active: () => active };
}
