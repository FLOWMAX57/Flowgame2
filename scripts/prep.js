// ينسخ Three.js داخل www/lib ليعمل التطبيق بدون إنترنت، ويكتب نسخة أساسية مُجمَّعة مع التطبيق
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', 'three', 'build', 'three.module.js');
const dstDir = path.join(root, 'www', 'lib');
fs.mkdirSync(dstDir, { recursive: true });
fs.copyFileSync(src, path.join(dstDir, 'three.module.js'));
console.log('three.module.js -> www/lib');

// GLTFLoader (اختياري): لو موجود في حزمة three يُنسخ ويُصحَّح مساره ليشتغل من نفس المجلد.
// لو فشل أي شي هنا، اللعبة تكمل عادي بالأشكال الإجرائية (gltf.js يتعامل مع الفشل بهدوء).
try {
  const gsrc = path.join(root, 'node_modules', 'three', 'examples', 'jsm', 'loaders', 'GLTFLoader.js');
  if (fs.existsSync(gsrc)) {
    let g = fs.readFileSync(gsrc, 'utf8');
    g = g.replace(/from\s+['"](\.\.\/)+build\/three\.module\.js['"]/g, "from './three.module.js'");
    g = g.replace(/from\s+['"]three['"]/g, "from './three.module.js'");
    fs.writeFileSync(path.join(dstDir, 'GLTFLoader.js'), g);
    console.log('GLTFLoader.js -> www/lib (patched imports)');
  } else {
    console.log('GLTFLoader.js not found in three package — skipping (models fall back to procedural shapes)');
  }
} catch (e) { console.log('GLTFLoader copy skipped:', e.message); }

const vp = path.join(root, 'www', 'version.json');
if (!fs.existsSync(vp)) {
  fs.writeFileSync(vp, JSON.stringify({ v: 'مدمجة_' + new Date().toISOString().slice(0, 10), bundled: true }));
  console.log('version.json (bundled) -> www');
}
