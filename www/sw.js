// يجلب آخر نسخة من الإنترنت دائماً، وإن لم يوجد اتصال يستخدم النسخة المحفوظة (يعمل أوفلاين بعد أول تشغيل)
const CACHE = 'ls-cache';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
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
      if (res.ok) c.put(new Request(r.url), res.clone());
      return res;
    } catch (err) {
      if (cached) return cached;
      throw err;
    }
  })());
});
