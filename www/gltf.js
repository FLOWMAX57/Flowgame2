// تحميل موديلات GLB حقيقية مع سقوط آمن: لو المكتبة أو الملف غير متاح لا نكسر اللعبة، نرجّع null والمستدعي يحتفظ بالشكل الإجرائي.
let _GLTFLoader = undefined; // undefined=لم يُحاول بعد, null=غير متاح, Class=جاهز
async function ensureLoader() {
  if (_GLTFLoader !== undefined) return _GLTFLoader;
  try { const m = await import('./lib/GLTFLoader.js'); _GLTFLoader = m.GLTFLoader || null; }
  catch { _GLTFLoader = null; }
  return _GLTFLoader;
}
const cache = new Map();
export function loadModel(url) {
  if (!cache.has(url)) {
    cache.set(url, (async () => {
      const L = await ensureLoader(); if (!L) return null;
      try {
        const loader = new L();
        const gltf = await new Promise((res, rej) => loader.load(url, res, undefined, rej));
        gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        return gltf.scene;
      } catch { return null; }
    })());
  }
  return cache.get(url).then(s => s ? s.clone(true) : null).catch(() => null);
}
