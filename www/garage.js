// معرض المركبات: كتالوج بصور وأسعار، يظهر في المتجر وفي لوحة الكلانات. الشراء بعملات اللاعب ويتسجل محلياً.
// لما توصل ملفات GLB تتحول كل مركبة لإضافة في مركز الملفات وتتسوق في اللعبة (حقل pack).
export const VEHICLES = [
  { id: 'moto_sand', n: 'موتر صحراء', t: 'موتر', price: 10000, img: 'garage/moto_sand.jpg', d: 'خفيف وسريع للدروب الرملية' },
  { id: 'moto_red', n: 'موتر خرطوم', t: 'موتر', price: 25000, img: 'garage/moto_red.jpg', d: 'موتر شعبي بشنطة شحن خلفية' },
  { id: 'corolla', n: 'تويوتا كورولا', t: 'سيدان', price: 60000, img: 'garage/corolla.jpg', d: 'سيدان مريحة وسريعة على الأسفلت' },
  { id: 'hilux', n: 'تويوتا هايلكس', t: 'دبل كابينة', price: 100000, img: 'garage/hilux.jpg', d: 'دفع رباعي للطرق الوعرة وحمولة كبيرة' },
  { id: 'saloon', n: 'سيدان رباعية', t: 'سيدان', price: 150000, img: 'garage/saloon.jpg', d: 'سيدان سوبر فاخرة بأربع أبواب' },
];
// عربيات جاية من مركز التنزيلات (packs.json) بسعر ثابت، تتضاف لهنا من اللعبة
let EXTRA = [];
export const setExtraVehicles = l => { EXTRA = Array.isArray(l) ? l : []; };
const allVeh = () => [...VEHICLES, ...EXTRA];
const K = 'ls_garage';
export const ownedVeh = () => { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch { return {}; } };
const fmt = n => n.toLocaleString('en-US');
export function garageHTML() {
  const own = ownedVeh();
  return `<div class="vgrid">${allVeh().map(v => `<div class="vcard"><div class="vimg">${v.img?`<img src="${v.img}" alt="" loading="lazy">`:'<span class="vemo">🚗</span>'}</div><b>${v.n}</b><small>${v.t} • ${v.d}</small>` +
    (own[v.id] ? '<span class="vown">✔ مملوكة</span>' : `<button class="vbuy" data-veh="${v.id}">${fmt(v.price)} عملة — شراء</button>`) + '</div>').join('')}</div>`;
}
export const GARAGE_CSS = `.vgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.vcard{background:#ffffff12;border:1px solid #ffffff22;border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:3px;text-align:center}
.vimg{background:#f3f1ee;border-radius:8px;overflow:hidden;aspect-ratio:3/2}.vimg img{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}
.vemo{display:block;font-size:44px;padding:14px 0}.vcard b{font-size:14px}.vcard small{opacity:.7;font-size:11px}.vbuy{background:#e0b42f;color:#111;border:0;border-radius:8px;padding:7px;font-size:13px;font:inherit;font-weight:700;cursor:pointer}.vown{color:#7fd16a;font-weight:700;padding:6px}`;
// api: {coins(), add(n), log(msg), refresh()}
export function buyVehicle(id, api) {
  const v = allVeh().find(x => x.id === id); if (!v) return { ok: false, msg: 'مركبة غير معروفة' };
  const own = ownedVeh(); if (own[id]) return { ok: false, msg: 'مملوكة من قبل' };
  if (api.coins() < v.price) return { ok: false, msg: 'عملاتك ما كافية (' + fmt(v.price) + ' مطلوبة)' };
  api.add(-v.price); own[id] = 1; try { localStorage.setItem(K, JSON.stringify(own)); } catch {}
  api.log('🚗 اشتريت: ' + v.n); api.refresh && api.refresh();
  if (v.pack && api.packBuy) api.packBuy(v);
  return { ok: true, msg: 'اشتريت ' + v.n };
}
