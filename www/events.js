// أحداث حية بتوقيت موحّد لكل اللاعبين (مبنية على الساعة العالمية، من غير سيرفر)
export const SLOT = 30 * 60e3, WARN = 5 * 60e3, DUR = 5 * 60e3, AT = 20 * 60e3; // كل نص ساعة: الحدث بين الدقيقة 20 و25، والإنذار من 15
export const TYPES = {
  wave: { ic: '🧟', n: 'موجة زومبي', d: 'زومبي أكتر بكثير — وكل قتلة بتديك +5 عملات' },
  convoy: { ic: '📦', n: 'قافلة إمداد', d: 'صناديق غنيمة نادرة نزلت — اتبع الإشارة وسبق الكل!' },
  boss: { ic: '👑', n: 'ظهور الزعيم', d: 'حارس الوكر صحى — مكافأة مضاعفة' },
};
export const SITES = [[-140, -60], [130, -140], [160, 100], [-120, 100]];
const ORDER = ['wave', 'convoy', 'boss'];
const hash = n => { let h = (n ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
export function slotEvent(slot) { const h = hash(slot); return { slot, type: ORDER[h % 3], site: (h >>> 4) % SITES.length }; }
// الحالة الآن: {phase:'warn'|'active', ms: المتبقي، type, site, slot} أو null + next
export function getEvent(now = Date.now()) {
  const slot = Math.floor(now / SLOT), into = now - slot * SLOT, e = slotEvent(slot);
  if (into >= AT - WARN && into < AT) return { ...e, phase: 'warn', ms: AT - into };
  if (into >= AT && into < AT + DUR) return { ...e, phase: 'active', ms: AT + DUR - into };
  const ns = into < AT - WARN ? slot : slot + 1, nev = slotEvent(ns);
  return { phase: null, next: { ...nev, ms: ns * SLOT + AT - now } };
}
export const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
