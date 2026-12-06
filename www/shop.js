// متجر منفصل: قطع يضيفها المطوّر عن بعد (إدارة)، ويقدر يجهّزها كمسودة قبل ما ينشرها للاعبين
import { authToken } from './cloud.js';
const BASE = 'https://firestore.googleapis.com/v1/projects/last-signal-ba7da/databases/(default)/documents/shop/catalog';
export let items = (() => { try { return JSON.parse(localStorage.ls_shop || '[]'); } catch { return []; } })();
const keep = l => { items = l; try { localStorage.ls_shop = JSON.stringify(l); } catch {} };
export const errText = e => ({
  LOGIN: 'سجّل الدخول أولاً بحساب الإدارة', OFFLINE: 'ما في إنترنت',
  DENIED: 'مرفوض: انشر قواعد Firestore الجديدة', NO_ID: 'رقم اللاعب ده غير موجود'
}[e.message] || 'حصل خطأ: ' + e.message);

async function req(method, value, admin) {
  const opt = { method, cache: 'no-store', headers: {} };
  if (admin) { const t = await authToken(); if (!t) throw new Error('LOGIN'); opt.headers.Authorization = 'Bearer ' + t; }
  if (value !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify({ fields: { d: { stringValue: value } } }); }
  let r; try { r = await fetch(BASE, opt); } catch { throw new Error('OFFLINE'); }
  if (r.status === 404 && method === 'GET') return null;
  if (r.status === 401 || r.status === 403) throw new Error('DENIED');
  if (!r.ok) throw new Error('HTTP_' + r.status);
  if (method !== 'GET') return true;
  const j = await r.json(); return j.fields && j.fields.d ? j.fields.d.stringValue : null;
}
export async function refresh() { const s = await req('GET'); keep(s ? JSON.parse(s) : []); return items; }
async function saveAll(list) { await req('PATCH', JSON.stringify(list), true); keep(list); }
export async function addItem(it) { await refresh(); const list = items.slice(); list.push(it); await saveAll(list); }
export async function setPublished(id, v) { await refresh(); await saveAll(items.map(x => x.id === id ? { ...x, published: v } : x)); }
export async function removeItem(id) { await refresh(); await saveAll(items.filter(x => x.id !== id)); }
export const published = () => items.filter(x => x.published);
