// اللعبة مدمجة داخل التطبيق وتعمل بدون إنترنت دائماً.
// لو حمّل زر "تحديث اللعبة" نسخة أحدث من الإنترنت، تُخزَّن هنا، وتُقدَّم بدل الملفات المدمجة من حينها.
const CACHE = 'ls-cache-v3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.location.origin)) return;
  e.respondWith((async () => {
    try {
      const c = await caches.open(CACHE);
      const updated = await c.match(r, { ignoreSearch: true });
      if (updated) return updated; // نسخة مُحدَّثة محفوظة من "تحديث اللعبة"
    } catch {}
    return fetch(r); // الأصل: الملفات المدمجة داخل التطبيق (تعمل دون إنترنت)
  })());
});
