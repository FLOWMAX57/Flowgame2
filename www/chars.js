// بيانات الشخصيات + بناء المجسم (مشترك بين اللوبي واللعبة). لإضافة شخصية جديدة: أضف مدخلاً في CHARS.
export const CHARS = {
  rmox:{ name:'RMOX', ar:'الناجي', role:'مقاتل / مستكشف',
    skin:0x8a5a3c, jacket:0x2a2a2d, tee:0xf2f2f2, pants:0x2b2b2e,
    shoeA:0x111111, shoeB:0xd62828, scarf:true, backpack:true, text:'RMOX', crown:'#d62828', accent:'#d62828' },
  flow:{ name:'FLOW', ar:'فلو', role:'سريع / مراوغ',
    skin:0x6e4631, jacket:0x0e0e10, tee:0xffffff, pants:0x111113,
    shoeA:0xf4f4f4, shoeB:0x111111, scarf:false, backpack:false, text:'FLOW', crown:'#ffffff', accent:'#e8e8e8' },
  raqib:{ name:'RAQIB', ar:'رقيب', role:'مقاتل ثقيل / صامد', skin:0x8d5a3b, jacket:0x3c4232, tee:0x2a2d26, pants:0x2e2b24,
    shoeA:0x1e1d1a, shoeB:0x6b5a3a, mask:0x23261f, scarf:false, backpack:false, text:'RQB', crown:'#c9a54a', accent:'#c9a54a' },
  saski:{ name:'SASKI', ar:'ساسكي', role:'مقاتل قريب / سريع في الحرب',   // شخصية أصلية: معطف أخضر مزرق وعصابة رأس فاتحة
    skin:0xb07a52, jacket:0x1f4a48, tee:0xe8e2d0, pants:0x2a2f38,
    shoeA:0x1a1a1a, shoeB:0x7fd1c7, scarf:true, scarfA:'#1f4a48', scarfB:'#7fd1c7', backpack:false, text:'SASKI', crown:'#7fd1c7', accent:'#7fd1c7' },
  zain:{ name:'ZAIN', ar:'زين', role:'قناص هادئ / رمال',
    skin:0x9a6a44, jacket:0x6b6a4a, tee:0xd9cfae, pants:0x8a7d5a,
    shoeA:0x5a4630, shoeB:0xc9a24a, scarf:true, scarfA:'#e8dcb8', scarfB:'#8a6a3a', turban:0xe8e0c8, turbanBand:0x6b4a2a, backpack:true, text:'ZAIN', crown:'#e0b34a', accent:'#e0b34a' }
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

// أبعاد المفاصل (بوحدات المجسم)
const THIGH = .45, SHIN = .45, UPPER = .3, FORE = .3, HIPY = .95, TORSOY = 1.05;

export function buildCharacter(THREE, cfg) {
  let seed = 4242; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const M = (c, r = .8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const add = (geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; parent.add(o); return o; };
  const box = (w, h, d, mat, p, x, y, z, sh = false) => add(new THREE.BoxGeometry(w, h, d), mat, p, x, y, z, sh);
  const ball = (r, mat, p, x, y, z, sh = false) => add(new THREE.SphereGeometry(r, 26, 18), mat, p, x, y, z, sh);
  const tube = (r1, r2, h, mat, p, x, y, z, sh = true) => add(new THREE.CylinderGeometry(r1, r2, h, 40, 4), mat, p, x, y, z, sh);
  const group = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

  // نسيج القماش: خشونة دقيقة بتكسر لمعة البلاستيك وتدّي إحساس القماش الحقيقي
  const weave = ctexSmall(THREE, 64, (x, n) => { const im = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const r = (i % n + (i / n | 0)) % 2 ? 150 : 110, v = r + rnd() * 70; im.data.set([v, v, v, 255], i * 4); } x.putImageData(im, 0, 0); });
  weave.repeat.set(5, 5); weave.colorSpace = THREE.NoColorSpace;
  const cloth = (c, r) => { const m = M(c, r); m.bumpMap = weave; m.bumpScale = 1.4; return m; };
  const skin = M(cfg.skin, .5), jacket = cloth(cfg.jacket, .85), pants = cloth(cfg.pants, .92), dark = M(0x151515, .6);
  const trim = M(new THREE.Color(cfg.jacket).offsetHSL(0, 0, .09).getHex(), .75);
  const shoeA = M(cfg.shoeA, .45), shoeB = M(cfg.shoeB, .5), sole = M(0xd8d4cc, .8), metal = M(0xb8bcc2, .3, .9);
  const lip = M(new THREE.Color(cfg.skin).offsetHSL(-.02, .05, -.09).getHex(), .5), hair = M(0x0b0b10, 1), eyeW = M(0xf1ede6, .35), iris = M(0x2a160c, .25);

  /* ---------- الأرجل: ورك ← ركبة ← قدم ---------- */
  const legs = [], knees = [], feet = [];
  for (const s of [-1, 1]) {
    const hip = group(root, s * .13, HIPY, 0);
    ball(.115, pants, hip, 0, 0, 0);
    tube(.115, .088, THIGH, pants, hip, 0, -THIGH / 2, 0);
    box(.07, .17, .13, pants, hip, s * .105, -.26, 0);
    box(.075, .03, .14, trim, hip, s * .107, -.17, 0);
    const knee = group(hip, 0, -THIGH, 0);
    ball(.09, pants, knee, 0, 0, 0);
    box(.13, .1, .04, trim, knee, 0, -.01, .08);
    tube(.088, .068, SHIN - .04, pants, knee, 0, -(SHIN - .04) / 2, 0);
    tube(.082, .082, .07, pants, knee, 0, -.35, 0, false);
    const foot = group(knee, 0, -SHIN, 0);
    box(.17, .12, .2, shoeA, foot, 0, .015, .01, true);
    box(.175, .085, .16, shoeA, foot, 0, -.005, .15, true);
    box(.19, .04, .36, sole, foot, 0, -.065, .07);
    box(.182, .035, .17, shoeB, foot, 0, -.025, .03);
    for (let i = 0; i < 3; i++) box(.09, .012, .022, sole, foot, 0, .078 - i * .018, .07 + i * .035);
    legs.push(hip); knees.push(knee); feet.push(foot);
  }

  /* ---------- الحوض والجذع ---------- */
  const pelvis = group(root, 0, HIPY, 0);
  tube(.215, .19, .17, pants, pelvis, 0, .04, 0).scale.z = .68;
  const torso = group(root, 0, TORSOY, 0);
  tube(.27, .205, .56, jacket, torso, 0, .31, 0).scale.z = .58;
  const chest = ball(.27, jacket, torso, 0, .55, 0, true); chest.scale.set(1, .42, .58);
  tube(.222, .222, .07, dark, torso, 0, .02, 0, false).scale.z = .66;
  box(.075, .055, .02, metal, torso, 0, .02, .148);
  for (const x of [-.14, .14]) { box(.075, .09, .05, dark, torso, x, .015, .13); }
  add(new THREE.PlaneGeometry(.17, .47), M(cfg.tee, .9), torso, 0, .34, .163, false);
  add(new THREE.PlaneGeometry(.17, .17), new THREE.MeshBasicMaterial({ map: emblem(THREE, cfg.text, cfg.crown), transparent: true }), torso, 0, .39, .167, false);
  for (const s of [-1, 1]) {
    box(.016, .47, .012, metal, torso, s * .092, .34, .165);                 // السحّاب
    box(.095, .012, .012, trim, torso, s * .16, .23, .138).rotation.z = s * .25; // الجيوب
    const lapel = box(.055, .17, .025, trim, torso, s * .095, .54, .158); lapel.rotation.z = -s * .45;
  }

  /* ---------- الرقبة والرأس ---------- */
  tube(.062, .072, .12, skin, torso, 0, .7, 0);
  const head = group(torso, 0, .87, 0);
  ball(.15, skin, head, 0, 0, 0, true).scale.set(.9, 1.08, .97);
  ball(.095, skin, head, 0, -.07, .035).scale.set(1, .75, .95);                // الفك
  for (const s of [-1, 1]) {
    ball(.025, eyeW, head, s * .05, .018, .127).scale.set(1.15, .65, .55);
    ball(.011, iris, head, s * .05, .018, .142);
    ball(.0045, new THREE.MeshBasicMaterial({ color: 0xffffff }), head, s * .05 + .004, .024, .1495);   // لمعة العين
    box(.056, .01, .02, skin, head, s * .05, .038, .132).rotation.x = -.25;                              // الجفن
    ball(.008, dark, head, s * .012, -.04, .146).scale.set(1, .6, .8);                                   // فتحة الأنف
    const brow = box(.058, .013, .018, hair, head, s * .052, .056, .136); brow.rotation.z = -s * .12;
    ball(.034, skin, head, s * .137, -.005, 0).scale.set(.45, 1, .75);        // الأذن
  }
  const nose = ball(.024, skin, head, 0, -.022, .145); nose.scale.set(.95, 1.25, .9);
  box(.058, .008, .014, lip, head, 0, -.066, .129); box(.05, .009, .013, lip, head, 0, -.077, .127);   // الشفة العليا والسفلى
  box(.062, .003, .01, dark, head, 0, -.0715, .13, false);
  ball(.153, hair, head, 0, .038, -.022).scale.set(.94, 1.0, .96);
  for (let i = 0; i < 60; i++) {
    const a = rnd() * 6.283, e = rnd() * 1.15, x = Math.cos(a) * Math.sin(e) * .128, z = Math.sin(a) * Math.sin(e) * .128;
    if (z > .085 && e > .65) continue;                                         // نخلي الوش مكشوف
    ball(.034 + rnd() * .014, hair, head, x, .075 + Math.cos(e) * .105, z - .012);
  }
  if (cfg.turban) {                                                             // عمّة
    const tm = M(cfg.turban, .95), tb = ball(.152, tm, head, 0, .115, -.012, true); tb.scale.set(1.02, .62, 1.05);
    const band = ball(.148, M(cfg.turbanBand || 0x3a3326, .9), head, 0, .075, -.012); band.scale.set(1.04, .16, 1.07);
    ball(.07, tm, head, .1, .09, -.1);
  }
  if (cfg.mask) {                                                              // قناع يغطي النص السفلي من الوش
    const mk = M(cfg.mask, .9), mm = add(new THREE.SphereGeometry(.158, 30, 20, 0, Math.PI * 2, Math.PI * .47, Math.PI * .6), mk, head, 0, 0, 0, true);
    mm.scale.set(1.0, 1.0, 1.0);
    box(.2, .018, .02, mk, head, 0, .02, .152);                                // حافة القناع فوق العين
  }
  if (cfg.scarf) {
    const st = ctexSmall(THREE, 64, (x) => { x.fillStyle = cfg.scarfA || '#fff'; x.fillRect(0, 0, 64, 64); x.fillStyle = cfg.scarfB || '#111'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) x.fillRect(i * 8, j * 8, 8, 8); });
    const sm = new THREE.MeshStandardMaterial({ map: st, roughness: 1 });
    add(new THREE.TorusGeometry(.105, .05, 14, 28), sm, torso, 0, .68, .015).rotation.x = Math.PI / 2;
    const tail = add(new THREE.ConeGeometry(.12, .2, 12), sm, torso, 0, .56, .155); tail.rotation.set(Math.PI, Math.PI / 4, 0); tail.scale.z = .3;
  } else {
    add(new THREE.TorusGeometry(.095, .022, 10, 28), trim, torso, 0, .66, .005, false).rotation.x = Math.PI / 2;
    add(new THREE.TorusGeometry(.1, .007, 8, 32), M(0xd9b45a, .3, .9), torso, 0, .62, .075, false).rotation.x = 1.1;  // سلسلة
  }

  /* ---------- الأيدي: كتف ← كوع ← رسغ ← أصابع ---------- */
  const arms = [], elbows = [], hands = [];
  for (const s of [-1, 1]) {
    const arm = group(torso, s * .31, .54, 0);
    ball(.088, jacket, arm, 0, -.005, 0, true);
    tube(.083, .066, UPPER, jacket, arm, 0, -UPPER / 2, 0);
    box(.012, .13, .09, shoeB, arm, s * .075, -.13, 0);
    const elbow = group(arm, 0, -UPPER, 0);
    const elbowShade = M(new THREE.Color(cfg.jacket).offsetHSL(0, 0, -.07).getHex(), .9);   // ظل الثنية عند الكوع
    ball(.075, elbowShade, elbow, 0, 0, 0);
    ball(.068, jacket, elbow, 0, 0, 0);
    tube(.066, .048, .22, jacket, elbow, 0, -.11, 0);
    tube(.054, .054, .035, trim, elbow, 0, -.22, 0, false);
    tube(.038, .035, .05, skin, elbow, 0, -.25, 0, false);
    if (s > 0) { tube(.044, .044, .028, dark, elbow, 0, -.245, 0, false); box(.015, .045, .045, metal, elbow, .045, -.245, 0); }
    const hand = group(elbow, 0, -FORE, 0);
    const glove = M(0x17171a, .7);
    box(.062, .075, .085, glove, hand, 0, .005, 0, true);
    for (let i = 0; i < 4; i++) {                                              // أصابع بعقلتين
      const z = -.031 + i * .021;
      box(.022, .042, .018, skin, hand, -s * .004, -.052, z);
      const tip = box(.02, .034, .017, skin, hand, -s * .018, -.077, z); tip.rotation.z = -s * .75;
    }
    const thumb = box(.022, .055, .022, skin, hand, -s * .037, -.015, .045); thumb.rotation.set(-.5, 0, -s * .45);
    arms.push(arm); elbows.push(elbow); hands.push(hand);
  }

  if (cfg.backpack) {
    const bag = M(0x3a3a34, .95), bag2 = M(0x2c2c27, .95);
    box(.36, .44, .17, bag, torso, 0, .33, -.235, true);
    box(.28, .17, .06, bag2, torso, 0, .22, -.34);
    tube(.065, .065, .38, bag2, torso, 0, .6, -.23).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { box(.045, .46, .016, bag2, torso, s * .165, .4, .15); box(.045, .016, .34, bag2, torso, s * .165, .635, -.01); }
    add(new THREE.PlaneGeometry(.17, .17), new THREE.MeshBasicMaterial({ map: emblem(THREE, cfg.text, cfg.crown), transparent: true }), torso, 0, .25, -.372, false).rotation.y = Math.PI;
  } else {
    box(.34, .03, .012, shoeA, torso, 0, .5, -.158);
    add(new THREE.PlaneGeometry(.26, .26), new THREE.MeshBasicMaterial({ map: emblem(THREE, cfg.text, cfg.crown), transparent: true }), torso, 0, .33, -.17, false).rotation.y = Math.PI;
  }
  /* ---------- إكسسوارات قابلة للتبديل: كاب، كمامة، نظارة (مخفية افتراضياً) ---------- */
  const acc = {};
  const capMat = M(0x202225, .8);
  acc.cap = group(head, 0, 0, 0);
  add(new THREE.SphereGeometry(.158, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2.1), capMat, acc.cap, 0, .05, -.012);
  box(.03, .06, .11, capMat, acc.cap, 0, .05, .155);
  acc.mask = add(new THREE.SphereGeometry(.1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0x1c1c1f, .9), head, 0, -.075, .085); acc.mask.rotation.x = Math.PI;
  acc.shades = group(head, 0, .022, .128);
  for (const s of [-1, 1]) box(.052, .028, .012, M(0x0a0a0c, .15, .4), acc.shades, s * .053, 0, 0);
  box(.03, .01, .01, M(0x0a0a0c, .15, .4), acc.shades, 0, .006, 0);
  acc.cap.visible = acc.mask.visible = acc.shades.visible = false;

  /* ---------- عتاد تكتيكي: درع صدر، جيوب ذخيرة، كتافات، حزام ومسدس، ركبيات، رباط الجزم ---------- */
  const gear = M(0x2e3328, .85), gear2 = M(0x3d4434, .85), strap = M(0x1a1c18, .9), brass = M(0xb08a3a, .35, .8);
  box(.4, .3, .055, gear, torso, 0, .45, .17, true);                                  // لوح الصدر
  box(.4, .05, .06, gear2, torso, 0, .61, .165);
  box(.14, .045, .065, strap, torso, -.1, .55, .175); box(.14, .045, .065, strap, torso, .1, .55, .175);
  for (const x of [-.13, 0, .13]) { box(.1, .12, .06, gear2, torso, x, .24, .185, true); box(.1, .022, .066, strap, torso, x, .295, .186); box(.012, .03, .02, brass, torso, x, .278, .22); }   // جيوب الذخيرة
  for (const s of [-1, 1]) { box(.05, .3, .02, strap, torso, s * .17, .52, .147); box(.05, .3, .02, strap, torso, s * .17, .52, -.155); }                                          // أحزمة الكتف
  box(.44, .06, .3, strap, pelvis, 0, .09, 0).scale.z = .78;                          // الحزام
  box(.05, .04, .02, brass, pelvis, 0, .09, .2);
  const hol = group(pelvis, .225, -.04, .02);                                         // جراب المسدس
  box(.055, .17, .1, strap, hol, 0, 0, 0); box(.03, .05, .06, M(0x1d2024, .5, .6), hol, 0, .1, -.01);
  box(.07, .1, .05, gear2, pelvis, -.225, .01, 0);                                    // جيب جانبي
  for (let i = 0; i < 2; i++) {                                                       // كتافات + ركبيات
    const s = i ? 1 : -1, pad = ball(.105, gear, arms[i], 0, .03, 0, true); pad.scale.set(1.05, .55, 1.05);
    box(.1, .1, .05, gear, knees[i], 0, -.01, .095, true);
    box(.075, .015, .03, strap, arms[i], s * .02, -.2, 0);
  }
  for (const f of feet) for (let i = 0; i < 4; i++) box(.1, .01, .016, sole, f, 0, .076, .06 + i * .03);   // رباط الجزمة

  root.userData = { THREE, legs, knees, feet, arms, elbows, hands, torso, pelvis, head, acc, mats: { jacket, pants, shoeA, shoeB } }; root.scale.setScalar(1.05);
  return root;
}
/* ---------- تبديل الزي/الإكسسوارات بدون إعادة بناء المجسم (ألوان + إظهار/إخفاء) ---------- */
export function applyOutfit(ch, o = {}) {
  const u = ch.userData; if (!u.mats) return;
  const T = u.THREE;
  if (o.jacket) u.mats.jacket.color.set(o.jacket);
  if (o.pants) u.mats.pants.color.set(o.pants);
  if (o.shoeA) u.mats.shoeA.color.set(o.shoeA);
  if (o.shoeB) u.mats.shoeB.color.set(o.shoeB);
  if (u.acc) { u.acc.cap.visible = !!o.cap; u.acc.mask.visible = !!o.mask; u.acc.shades.visible = !!o.shades; }
}

/* ---------- السلاح (فوهته على +z والمقبض عند الأصل) ---------- */
export function buildWeapon(THREE, key) {
  const g = new THREE.Group();
  const a = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: .5, metalness: .6 });
  const b = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: .4, metalness: .85 });
  const w = new THREE.MeshStandardMaterial({ color: 0x5a3d26, roughness: .8 });
  const box = (sx, sy, sz, x, y, z, m = a, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
  const m2 = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: .45, metalness: .7 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x4aa8ff, roughness: .1, metalness: .3, emissive: 0x0a3a66, emissiveIntensity: .8 });
  const dot = new THREE.MeshBasicMaterial({ color: 0xff3030 });
  const cyl = (r, h, x, y, z, m = b, rx = Math.PI / 2) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
  const steel = new THREE.MeshStandardMaterial({ color: 0xc4c9cf, roughness: .22, metalness: .95 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: .3, metalness: .9 });   // نحاس طارد الظروف
  if (key === 'knife') { box(.035, .04, .12, 0, 0, 0, w); for (let i = 0; i < 3; i++) box(.038, .042, .008, 0, 0, -.03 + i * .03, m2); box(.08, .02, .025, 0, 0, .07, b); box(.012, .052, .24, 0, .005, .2, steel); box(.004, .02, .2, 0, .02, .2, new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: .1, metalness: 1 })); }
  else if (key === 'rifle') {
    box(.065, .1, .42, 0, .075, .12); box(.07, .02, .3, 0, .13, .13, m2);                       // الجسم + سكة علوية
    cyl(.016, .32, 0, .09, .5, b); cyl(.024, .06, 0, .09, .66, m2);                              // السبطانة + كاتم الوميض
    box(.075, .085, .24, 0, .06, .38, w); for (let i = 0; i < 4; i++) box(.078, .012, .02, 0, .06, .3 + i * .045, m2);  // الغطاء الخشبي
    box(.05, .12, .06, 0, -.01, 0, a, .3);                                                        // المقبض
    box(.045, .2, .085, 0, -.08, .17, b, -.18); box(.047, .03, .09, 0, -.18, .185, m2, -.18);     // الخزنة المنحنية
    box(.06, .11, .24, 0, .05, -.2, w); box(.062, .02, .06, 0, .0, -.31, m2);                      // الكعب
    box(.012, .05, .016, 0, .165, .27, b); box(.012, .04, .016, 0, .16, -.02, b);                  // الشعيرة والمنظار الخلفي
    box(.03, .012, .08, 0, .045, .08, m2);                                                         // حارس الزناد
    box(.014, .014, .02, .04, .09, .02, brass);                                                    // طارد الظروف
  }
  else if (key === 'sniper') {
    box(.06, .085, .5, 0, .07, .14); cyl(.014, .6, 0, .085, .74, b); cyl(.02, .08, 0, .085, 1.04, m2);
    box(.05, .12, .06, 0, -.01, 0, a, .3); box(.065, .12, .28, 0, .045, -.24, w); box(.07, .06, .22, 0, .045, .42, w);
    cyl(.034, .3, 0, .17, .14, a); cyl(.045, .05, 0, .17, .3, b); cyl(.04, .05, 0, .17, -.02, b);  // المنظار
    cyl(.036, .006, 0, .17, .326, glassM); cyl(.036, .006, 0, .17, -.046, glassM);                   // عدسات
    box(.022, .05, .03, 0, .12, .05, b); box(.022, .05, .03, 0, .12, .24, b);                        // حوامل
    for (const s of [-1, 1]) { const lg = box(.012, .16, .012, s * .045, -.03, .64, b); lg.rotation.set(0, 0, s * .35); }   // ركيزة ثنائية
    box(.03, .1, .05, 0, -.045, .2, b, -.2); box(.02, .012, .05, 0, .06, .06, m2);                   // خزنة + مسمار
  }
  else {
    box(.055, .07, .23, 0, .075, .07); box(.058, .016, .2, 0, .115, .07, m2); for (let i = 0; i < 5; i++) box(.06, .07, .006, 0, .077, -.02 + i * .012, m2);  // الغطاء + تخريم
    box(.048, .035, .2, 0, .025, .06, b); cyl(.011, .05, 0, .078, .21, m2);
    box(.045, .13, .065, 0, -.025, -.005, a, .28); box(.047, .012, .067, 0, -.095, .02, m2, .28);
    box(.02, .018, .02, 0, .12, .17, b); box(.02, .02, .02, 0, .12, -.02, b); box(.006, .006, .006, 0, .13, .17, dot);
    box(.012, .04, .03, 0, .012, .105, m2); box(.03, .012, .06, 0, .035, .1, m2);
  }
  return g;
}
export function setWeapon(ch, key) {
  const u = ch.userData, T = u.THREE;
  if (u.gun) { u.gun.parent.remove(u.gun); u.gun.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  u.gun = buildWeapon(T, key); u.held = key; u.armed = true; u.torso.add(u.gun);
}

/* ---------- الحركة ---------- */
// حساب الكتف والكوع عشان اليد توصل لنقطة محددة (IK بمفصلين)
function reach(u, i, target, poleX) {
  const T = u.THREE, arm = u.arms[i], elbow = u.elbows[i];
  const k = u.ik || (u.ik = { d: new T.Vector3(), p: new T.Vector3(), e: new T.Vector3(), f: new T.Vector3(), down: new T.Vector3(0, -1, 0), q: new T.Quaternion() });
  k.d.copy(target).sub(arm.position);
  const len = Math.min(UPPER + FORE - .002, Math.max(.08, k.d.length())); k.d.normalize();
  const along = (UPPER * UPPER - FORE * FORE + len * len) / (2 * len), off = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
  k.p.set(poleX, -1, -.35); k.p.addScaledVector(k.d, -k.p.dot(k.d)).normalize();      // الكوع لتحت ولبرة
  k.e.copy(k.d).multiplyScalar(along).addScaledVector(k.p, off);                       // موضع الكوع
  k.f.copy(k.d).multiplyScalar(len).sub(k.e).normalize();
  k.e.normalize();
  arm.quaternion.setFromUnitVectors(k.down, k.e);
  k.q.setFromUnitVectors(k.down, k.f);
  elbow.quaternion.copy(arm.quaternion).invert().multiply(k.q);
}
// مواضع اليدين لكل سلاح: [يمين, شمال] في إحداثيات الجذع (اليمين = x سالب)
const HOLD = {
  pistol: [[-.09, .41, .43], [-.035, .37, .42]],
  rifle: [[-.17, .27, .2], [-.04, .31, .46]],
  sniper: [[-.17, .27, .2], [-.04, .31, .46]],
  knife: [[-.3, .2, .3], [.22, .26, .3]]
};
/* ---------- رقصات (إيماءات): الاسم ← عنوان للزر ---------- */
export const DANCES = { wave: '👋 تلويح', disco: '🕺 ديسكو', hop: '🎵 هيب هوب', robot: '🤖 روبوت', jump: '🎉 قفز', shimmy: '💃 هزّ الكتف' };
function danceTick(u, ease, now, walkT = 0, amp = 0) {
  const t = now / 1000, W = t * Math.PI * 2 * 2, k = ease('dk', 1, 6), S = Math.sin, up = (i) => (i ? 1 : -1);   // W: إيقاع 120 نبضة
  let drop = 0, tr = [0, 0, 0], hd = [0, 0], pr = [0, 0];
  const arm = (i, x, z, e) => { u.arms[i].rotation.set(x * k, 0, z * k + (i ? .1 : -.1) * (1 - k)); u.elbows[i].rotation.set(e * k, 0, 0); };
  const leg = (i, x, kn, z = 0) => { u.legs[i].rotation.x = x * k; u.knees[i].rotation.x = kn * k + .05; u.legs[i].rotation.z = z * k; if (u.feet) u.feet[i].rotation.x = -(x + kn) * .6 * k; };
  switch (u.dance) {
    case 'wave': {
      arm(1, -.2, 2.35 + S(W * 1.3) * .08, -.5 - S(W * 2.6) * .55); arm(0, S(t * 1.2) * .05, 0, -.15);
      leg(0, 0, 0); leg(1, 0, 0); tr = [0, S(t * 1.4) * .04, S(t * 1.1) * .03]; hd = [-.05, S(t * 1.5) * .25]; break; }
    case 'disco': {
      const sw = Math.floor(t * 1) % 2 ? 1 : -1, b = S(W);
      arm(sw > 0 ? 1 : 0, -.3, 2.5 + b * .1, -.1); arm(sw > 0 ? 0 : 1, -.2, .45, -1.7 - b * .2);
      leg(0, S(W / 2) * .12, .25 + Math.max(0, -S(W / 2)) * .5, -.12 * S(W / 2)); leg(1, -S(W / 2) * .12, .25 + Math.max(0, S(W / 2)) * .5, -.12 * S(W / 2));
      drop = .04 + Math.abs(b) * .03; tr = [.05, S(W / 2) * .35, S(W / 2) * .12]; pr = [0, S(W / 2) * .3]; hd = [0, -S(W / 2) * .25]; break; }
    case 'hop': {
      const b = S(W), bend = .5 + .4 * b;
      for (let i = 0; i < 2; i++) { arm(i, -.9 + S(W + i * Math.PI) * .6, up(i) * .25, -1.25); leg(i, -.35 * bend, .8 * bend, up(i) * -.08); }
      drop = .16 * bend; tr = [.22, S(W / 2) * .12, S(W / 2) * .08]; hd = [.12 * b, S(W / 2) * .2]; break; }
    case 'robot': {
      const p = Math.floor(t * 3) % 4, A = [[0, 1.55], [-1.55, 0], [-1.55, 1.55], [0, .15]][p], B = [[-1.55, 0], [0, 1.55], [0, .15], [-1.55, 1.55]][p];
      arm(0, A[0], A[1] * up(0), -1.57 * (A[0] ? 1 : .4)); arm(1, B[0], B[1] * up(1), -1.57 * (B[0] ? 1 : .4));
      leg(0, p % 2 ? -.1 : .1, .1); leg(1, p % 2 ? .1 : -.1, .1); tr = [0, (p - 1.5) * .12, 0]; hd = [0, [-.7, .7, -.35, .35][p]]; break; }
    case 'jump': {
      const j = Math.abs(S(W / 2)), air = j > .15;
      arm(0, -.2, 2.7 + S(W) * .1, -.2); arm(1, -.2, 2.7 + S(W + 1) * .1, -.2);
      drop = -j * .32 + (1 - j) * .05; for (let i = 0; i < 2; i++) leg(i, air ? -.25 + i * .35 : -.4, air ? .7 - i * .3 : 1.0, up(i) * -.05);
      tr = [-.08, 0, S(W / 2 + 1) * .06]; hd = [-.15, S(W / 4) * .2]; break; }
    case 'ride': {   // راكب حصان: الفخذين مفتوحة وللأمام، اليدين على اللجام
      for (let i = 0; i < 2; i++) { arm(i, -.95 - amp * .1, up(i) * .15, -.85); leg(i, -1.12, 1.3, up(i) * .32); }
      drop = Math.abs(S(walkT)) * .05 * amp; tr = [.1 + amp * .16, S(walkT) * .02 * amp, 0]; hd = [-.1 - amp * .08, 0]; break; }
    default: {   // shimmy: هزّ الكتف وتمايل
      const sh = S(W * 1.5);
      for (let i = 0; i < 2; i++) arm(i, -1.15 + S(W + i * 2) * .15, up(i) * .45 + sh * .12, -1.4);
      leg(0, 0, .2 + Math.max(0, S(W / 2)) * .4, .1); leg(1, 0, .2 + Math.max(0, -S(W / 2)) * .4, -.1);
      drop = .05 + Math.abs(S(W / 2)) * .04; tr = [.05, sh * .38, S(W / 2) * .12]; pr = [0, -sh * .25]; hd = [0, -sh * .15]; }
  }
  for (const l of u.legs) l.position.y = HIPY - drop * k;
  if (u.pelvis) { u.pelvis.position.y = HIPY - drop * k; u.pelvis.rotation.set(0, pr[1] * k, tr[2] * .6 * k); }
  u.torso.position.y = TORSOY - drop * k; u.torso.position.x = 0; u.torso.rotation.set(tr[0] * k, tr[1] * k, tr[2] * k);
  if (u.head) { u.head.rotation.x = hd[0] * k - tr[0] * k * .6; u.head.rotation.y = hd[1] * k - tr[1] * k; }
}
export function animateCharacter(ch, walkT, amp) {
  animBase(ch, walkT, amp);
  const u = ch.userData;
  if (u.dance === 'aim') {          // قوس: يد قدّام وأخرى تشدّ الوتر
    u.arms[0].rotation.set(-1.5, 0, -.12); u.elbows[0].rotation.set(-.12, 0, 0);
    u.arms[1].rotation.set(-1.4, 0, .12); u.elbows[1].rotation.set(-2.0, 0, 0); u.torso.rotation.y += .28; if (u.head) u.head.rotation.y -= .28;
  } else if (u.dance === 'fish') {  // صنارة: يدين قدّام والراس لتحت
    u.arms[0].rotation.set(-1.05, 0, -.1); u.elbows[0].rotation.set(-.85, 0, 0); u.arms[1].rotation.set(-.85, 0, .1); u.elbows[1].rotation.set(-1.25, 0, 0); if (u.head) u.head.rotation.x += .18;
  }
}
function animBase(ch, walkT, amp) {
  const u = ch.userData, T = u.THREE, now = performance.now();
  const dt = Math.min(.1, (now - (u.last || now)) / 1000); u.last = now;
  const ease = (k, v, sp = 10) => { u[k] = (u[k] || 0) + (v - (u[k] || 0)) * Math.min(1, dt * sp); return u[k]; };
  const move = Math.min(1, amp / .6), run = ease('run', amp > .75 && !u.zombie ? 1 : 0, 7);
  const cr = ease('cr', u.crouch ? 1 : 0), air = ease('air', u.inAir ? 1 : 0, 14), br = Math.sin(now / 650);

  if (u.dance && (DANCES[u.dance] || u.dance === 'ride')) { danceTick(u, ease, now, walkT, amp); return; }
  ease('dk', 0, 20);
  if (u.sit) {   // جلوس حقيقي: الفخذ أفقي والركبة 90° واليدين على الركبتين
    const k = ease('sitK', 1, 9), br2 = Math.sin(now / 900) * .012;
    for (let i = 0; i < 2; i++) { u.legs[i].rotation.x = -1.5 * k; u.knees[i].rotation.x = 1.5 * k; if (u.feet) u.feet[i].rotation.x = -.05; u.legs[i].rotation.z = (i ? -1 : 1) * .06 * k; u.legs[i].position.y = HIPY; }
    if (u.pelvis) u.pelvis.position.y = HIPY;
    u.torso.position.y = TORSOY; u.torso.rotation.set(-.06 + br2, Math.sin(now / 2600) * .05, 0);
    if (u.head) { u.head.rotation.x = .06 - br2; u.head.rotation.y = -u.torso.rotation.y + Math.sin(now / 3100) * .12; }
    for (let i = 0; i < 2; i++) { u.arms[i].rotation.set(-.55 * k, 0, (i ? .12 : -.12)); u.elbows[i].rotation.set(-.95 * k, 0, 0); }
    return;
  }
  ease('sitK', 0, 20);
  // الأرجل: الركبة بتنثني وقت ما الرجل ماشة لقدّام
  let low = 0;
  for (let i = 0; i < 2; i++) {
    const p = walkT + i * Math.PI;
    let hip = Math.sin(p) * amp * (1 + run * .15), knee = Math.max(0, -Math.cos(p)) * amp * (1.35 + run * .75) + .05 + .1 * move;
    hip -= .05 * move + cr * .85 + air * (i ? .15 : .75); knee += cr * 1.55 + air * (i ? .65 : 1.25);
    u.legs[i].rotation.x = hip; u.knees[i].rotation.x = knee;
    if (u.feet) u.feet[i].rotation.x = Math.max(-.75, Math.min(.6, -(hip + knee) * .8 + Math.max(0, Math.sin(p - .8)) * amp * .5 - Math.max(0, Math.cos(p - 2.6)) * amp * .25));   // دحرجة القدم: كعب ثم أصابع
    low = Math.max(low, THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee));
  }
  // الجسم ينزل ويطلع حسب الرجل المرتكزة (القدم تفضل في الأرض)
  const drop = (THIGH + SHIN - low) * (1 - air);
  for (const l of u.legs) l.position.y = HIPY - drop;
  if (u.pelvis) u.pelvis.position.y = HIPY - drop;
  u.torso.position.y = TORSOY - drop;
  const bnc = (1 - air) * (u.zombie ? 0 : amp * (.012 + run * .028) * (.5 + .5 * Math.cos(walkT * 2)));
  u.torso.position.y += bnc; if (u.pelvis) u.pelvis.position.y += bnc;
  u.torso.rotation.x = .04 * move + .26 * run + .3 * cr + (u.zombie ? .22 : 0);
  u.torso.rotation.y = Math.sin(walkT) * amp * (u.armed ? .07 + run * .03 : .14 + run * .08);
  u.torso.rotation.z = u.zombie ? Math.sin(walkT * .5) * .09 : Math.cos(walkT) * amp * .035;
  if (!u.zombie) {   // حركة أحقّ: ميلان الحوض وتمايل الوزن، وتنفّس وهو واقف
    const sway = Math.cos(walkT) * amp;
    if (u.pelvis) { u.pelvis.rotation.y = -Math.sin(walkT) * amp * .16; u.pelvis.rotation.z = sway * .05; }
    u.torso.position.x = sway * .012 + Math.sin(now / 1900) * .004 * (1 - move);
    u.torso.rotation.x += Math.sin(now / 650) * .012 * (1 - move);
    u.torso.rotation.z += Math.sin(now / 2300) * .015 * (1 - move);
    for (let i = 0; i < 2; i++) u.legs[i].position.x = (i ? .13 : -.13) + sway * .012;
  }
  if (u.head) { u.head.rotation.x = -u.torso.rotation.x * .75; u.head.rotation.y = -u.torso.rotation.y; }

  if (u.zombie) {
    for (let i = 0; i < 2; i++) { u.arms[i].rotation.set(-1.3 + Math.sin(walkT * .7 + i * 2) * .2, 0, (i ? .08 : -.08)); u.elbows[i].rotation.set(-.35 - Math.max(0, Math.sin(walkT * .9 + i * 3)) * .4, 0, 0); }
    return;
  }
  if (!u.armed) {
    for (let i = 0; i < 2; i++) {
      const sw = -Math.sin(walkT + i * Math.PI) * amp;
      u.arms[i].rotation.set(sw * (.75 + run * .5), 0, (i ? .1 : -.1) + run * (i ? .06 : -.06));
      u.elbows[i].rotation.set(-(.18 + run * 1.25 + Math.max(0, -sw) * .7 + Math.max(0, Math.sin(walkT + i * Math.PI + 1)) * amp * .25), 0, 0);
    }
    return;
  }
  // مسلّح: اليدين الاتنين ماسكين السلاح
  const key = u.held || 'pistol', H = HOLD[key] || HOLD.pistol;
  const R = u.hr || (u.hr = new T.Vector3()), L = u.hl || (u.hl = new T.Vector3());
  R.fromArray(H[0]); L.fromArray(H[1]);
  const aim = ease('aimK', u.aim ? 1 : 0), carry = run * (1 - aim), kick = u.kick || 0; u.kick = Math.max(0, kick - dt * 7);
  // وضعية الحرب: السلاح مرفوع للجاهزية، وتتأرجح مع خطوة الجري
  const wr = ease('wr', u.war ? 1 : 0, 6), ready = wr * (1 - aim) * (1 - carry);
  R.y += ready * .03 + Math.sin(walkT * 2) * .02 * move * wr; L.y += ready * .03 + Math.sin(walkT * 2 + .5) * .02 * move * wr;
  L.z -= ready * .06;
  const bob = Math.sin(walkT * 2) * .018 * move + br * .006;
  R.y += bob + aim * .09; L.y += bob + aim * .09; R.z -= kick * .07; L.z -= kick * .07; R.y += kick * .025;
  let pitch = -kick * .22, yaw = 0;
  if (key === 'knife') {
    const sw = u.swing || 0; u.swing = Math.max(0, sw - dt * 3.2);
    const a = Math.sin((1 - sw) * Math.PI) * (sw > 0 ? 1 : 0);
    R.x += a * .22; R.y += a * .22; R.z += a * .2; yaw = a * .5; pitch = -a * .3;
    R.z += Math.sin(walkT) * amp * .14; L.z -= Math.sin(walkT) * amp * .14;
  } else {
    // وضعية الجري: السلاح منزّل ومايل قدّام الصدر
    R.y += run * Math.abs(Math.sin(walkT)) * .025; L.y += run * Math.abs(Math.cos(walkT)) * .025;   // ارتداد الإيدين مع خطوة الجري
    R.x += carry * -.03; R.y -= carry * .07; R.z -= carry * .02;
    L.x += carry * .04; L.y += carry * .03; L.z -= carry * .1;
    pitch += carry * (key === 'pistol' ? .6 : -.28); yaw += carry * (key === 'pistol' ? 0 : .55);
    const rl = ease('rl', u.reloading ? 1 : 0, 9);
    if (rl > .01) {                                   // التعمير: الشمال تنزل للحزام وترجع بالخزنة
      const c = .5 - .5 * Math.cos(now / 130);
      L.x += (R.x + .06 + c * .1 - L.x) * rl; L.y += (R.y - .08 - c * .2 - L.y) * rl; L.z += (R.z + .08 - c * .08 - L.z) * rl;
      pitch -= rl * .35;
    }
  }
  reach(u, 0, R, -.9); reach(u, 1, L, .9);
  if (u.gun) { u.gun.position.copy(R); u.gun.rotation.set(pitch, yaw, 0, 'YXZ'); }
}
