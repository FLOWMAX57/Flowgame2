// ينسخ Three.js داخل www/lib ليعمل التطبيق بدون إنترنت، ويكتب نسخة أساسية مُجمَّعة مع التطبيق
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', 'three', 'build', 'three.module.js');
const dstDir = path.join(root, 'www', 'lib');
fs.mkdirSync(dstDir, { recursive: true });
fs.copyFileSync(src, path.join(dstDir, 'three.module.js'));
console.log('three.module.js -> www/lib');

const vp = path.join(root, 'www', 'version.json');
if (!fs.existsSync(vp)) {
  fs.writeFileSync(vp, JSON.stringify({ v: 'مدمجة_' + new Date().toISOString().slice(0, 10), bundled: true }));
  console.log('version.json (bundled) -> www');
}
