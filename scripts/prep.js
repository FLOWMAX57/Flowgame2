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

// إضافات المعالجة اللاحقة (Bloom): تُنسخ اختيارياً؛ لو ما وُجدت الملفات اللعبة تكمل بدونها
try {
  const pp = path.join(root, 'node_modules', 'three', 'examples', 'jsm');
  const files = ['postprocessing/EffectComposer.js','postprocessing/RenderPass.js','postprocessing/UnrealBloomPass.js','postprocessing/OutputPass.js','postprocessing/Pass.js','postprocessing/ShaderPass.js','postprocessing/MaskPass.js','postprocessing/SAOPass.js','shaders/SAOShader.js','shaders/DepthLimitedBlurShader.js','shaders/UnpackDepthRGBAShader.js','shaders/CopyShader.js','shaders/LuminosityHighPassShader.js','shaders/OutputShader.js'];
  let n = 0;
  for (const f of files) {
    const from = path.join(pp, f); if (!fs.existsSync(from)) continue;
    let c = fs.readFileSync(from, 'utf8').replace(/from\s+['"]three['"]/g, "from '../../three.module.js'");
    const to = path.join(dstDir, 'jsm', f); fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, c); n++;
  }
  console.log('postprocessing files copied:', n, '/', files.length);
} catch (e) { console.log('postprocessing copy skipped:', e.message); }

const vp = path.join(root, 'www', 'version.json');
if (!fs.existsSync(vp)) {
  fs.writeFileSync(vp, JSON.stringify({ v: 'مدمجة_' + new Date().toISOString().slice(0, 10), bundled: true }));
  console.log('version.json (bundled) -> www');
}
