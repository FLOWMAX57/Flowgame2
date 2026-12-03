// بيانات الشخصيات + بناء المجسم (مشترك بين اللوبي واللعبة). لإضافة شخصية جديدة: أضف مدخلاً في CHARS.
export const CHARS = {
  rmox:{ name:'RMOX', ar:'الناجي', role:'مقاتل / مستكشف',
    skin:0x8a5a3c, jacket:0x2a2a2d, tee:0xf2f2f2, pants:0x2b2b2e,
    shoeA:0x111111, shoeB:0xd62828, scarf:true, backpack:true, text:'RMOX', crown:'#d62828', accent:'#d62828' },
  flow:{ name:'FLOW', ar:'فلو', role:'سريع / مراوغ',
    skin:0x6e4631, jacket:0x0e0e10, tee:0xffffff, pants:0x111113,
    shoeA:0xf4f4f4, shoeB:0x111111, scarf:false, backpack:false, text:'FLOW', crown:'#ffffff', accent:'#e8e8e8' }
};

function ctexSmall(THREE, size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function emblem(THREE, text, crown) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = crown; x.beginPath();
  x.moveTo(78,120);x.lineTo(90,70);x.lineTo(112,100);x.lineTo(128,60);x.lineTo(144,100);x.lineTo(166,70);x.lineTo(178,120);x.closePath();x.fill();
  x.fillStyle = '#fff'; x.font = 'italic 900 56px Impact,Arial'; x.textAlign = 'center'; x.fillText(text, 128, 185);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildCharacter(THREE, cfg) {
  let seed = 4242; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const M = (c, r = .8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const add = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const skin = M(cfg.skin, .55), jacket = M(cfg.jacket, .85), pants = M(cfg.pants, .9);
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * .14, .95, 0); root.add(leg);
    add(new THREE.CapsuleGeometry(.11, .65, 4, 8), pants, leg, 0, -.42, 0);
    add(new THREE.BoxGeometry(.22, .14, .36), M(cfg.shoeA, .5), leg, 0, -.9, .06);
    add(new THREE.BoxGeometry(.23, .06, .2), M(cfg.shoeB, .5), leg, 0, -.86, .14);
    add(new THREE.BoxGeometry(.2, .24, .14), pants, leg, s * .1, -.45, .04);
    legs.push(leg);
  }
  const torso = new THREE.Group(); torso.position.y = 1.05; root.add(torso);
  add(new THREE.BoxGeometry(.5, .62, .28), jacket, torso, 0, .33, 0);
  add(new THREE.PlaneGeometry(.2, .5), M(cfg.tee, .9), torso, 0, .33, .145);
  add(new THREE.PlaneGeometry(.2, .2), new THREE.MeshBasicMaterial({ map: emblem(THREE, cfg.text, cfg.crown), transparent: true }), torso, 0, .38, .15);
  add(new THREE.BoxGeometry(.54, .08, .3), M(0x1a1a1a, .5), torso, 0, 0, 0);
  add(new THREE.CylinderGeometry(.06, .07, .1, 8), skin, torso, 0, .7, 0);
  const head = add(new THREE.SphereGeometry(.15, 16, 14), skin, torso, 0, .88, 0); head.scale.set(.9, 1.1, 1);
  const hair = M(0x0b0b10, 1);
  for (let i = 0; i < 22; i++) { const a = rnd() * 6.283, e = rnd() * 1.1; add(new THREE.SphereGeometry(.07, 6, 6), hair, torso, Math.cos(a) * Math.sin(e) * .13, .95 + Math.cos(e) * .12, Math.sin(a) * Math.sin(e) * .13); }
  if (cfg.scarf) {
    const st = ctexSmall(THREE, 64, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#111'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) x.fillRect(i * 8, j * 8, 8, 8); });
    const sm = new THREE.MeshStandardMaterial({ map: st, roughness: 1 });
    add(new THREE.TorusGeometry(.14, .06, 8, 16), sm, torso, 0, .68, .02).rotation.x = Math.PI / 2; add(new THREE.BoxGeometry(.2, .2, .06), sm, torso, 0, .55, .15);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .34, .6, 0); torso.add(arm);
    add(new THREE.CapsuleGeometry(.075, .42, 4, 8), jacket, arm, 0, -.25, 0);
    add(new THREE.SphereGeometry(.075, 8, 8), M(0x111111, .6), arm, 0, -.55, 0);
    add(new THREE.BoxGeometry(.1, .04, .1), M(0x222222, .3), arm, 0, -.45, 0);
    arms.push(arm);
  }
  if (cfg.backpack) {
    add(new THREE.BoxGeometry(.4, .5, .2), M(0x3a3a34, .95), torso, 0, .3, -.24);
    add(new THREE.PlaneGeometry(.22, .22), new THREE.MeshBasicMaterial({ map: emblem(THREE, cfg.text, cfg.crown), transparent: true }), torso, 0, .32, -.345).rotation.y = Math.PI;
  } else add(new THREE.BoxGeometry(.5, .05, .3), M(0x111111, .7), torso, 0, .52, -.02);
  root.userData = { legs, arms, torso }; root.scale.setScalar(1.05);
  return root;
}
