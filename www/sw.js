// يجلب آخر نسخة من الإنترنت دائماً، وإن لم يوجد اتصال يستخدم النسخة المحفوظة (يعمل أوفلاين بعد أول تشغيل بالنت)
const CACHE = 'ls-cache-v2';
const CORE = ['./', './index.html', './net.js', './chars.js', './music.js', './lobby.js', './lib/three.module.js', './sw.js', './version.json'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(async u => { try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) await c.put(new Request(u, { ignoreSearch: true }), r.clone()); } catch {} }));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.location.origin)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cached = await c.match(r, { ignoreSearch: true });
    try {
      const ctl = new AbortController();
      const t = cached ? setTimeout(() => ctl.abort(), 5000) : null; // المهلة فقط لو عندنا نسخة احتياطية
      const res = await fetch(r, { signal: ctl.signal, cache: 'no-store' });
      if (t) clearTimeout(t);
      if (res.ok) c.put(new Request(r.url, { ignoreSearch: true }), res.clone());
      return res;
    } catch (err) {
      if (cached) return cached;
      if (r.mode === 'navigate') {
        const idx = await c.match('./index.html', { ignoreSearch: true });
        if (idx) return idx;
      }
      throw err;
    }
  })());
});
