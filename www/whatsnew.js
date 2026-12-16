// شاشة "شنو الجديد": سلايدات بالتحديثات الأخيرة، تظهر مرة وحدة لكل نسخة.
const SEEN = 'ls_whatsnew_v';
const COLORS = ['#e0262e', '#2f7dd1', '#2fb36b', '#d9a22a', '#8a4fd6', '#17a2b8'];

export async function showWhatsNew(onUpdate) {
  let j = null;
  try { j = await (await fetch('./update.json', { cache: 'no-store' })).json(); } catch { return; }
  if (!j || !Array.isArray(j.notes) || !j.notes.length) return;
  let seen = 0; try { seen = +localStorage.getItem(SEEN) || 0; } catch {}
  if (j.v <= seen) return;                                   // شافها قبل كده

  const slides = j.notes.map((n, i) => ({ text: String(n), color: COLORS[i % COLORS.length] }));
  let idx = 0;
  const box = document.createElement('div');
  box.id = 'whatsnew';
  box.style.cssText = 'position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,sans-serif';
  box.innerHTML = `
    <div style="width:min(92vw,520px);background:#111;border:1px solid #333;border-radius:18px;overflow:hidden;color:#fff;direction:rtl">
      <div style="padding:14px 18px;font-size:18px;font-weight:800;border-bottom:1px solid #222">🆕 شنو الجديد؟ <span style="color:#aaa;font-size:13px;font-weight:600">الإصدار ${j.v}</span></div>
      <div id="wnSlide" style="height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center;transition:background .3s"></div>
      <div id="wnDots" style="display:flex;gap:8px;justify-content:center;padding:6px 0 10px"></div>
      <div style="display:flex;gap:8px;padding:12px;border-top:1px solid #222">
        <button id="wnLater" style="flex:1;padding:12px;border-radius:12px;border:1px solid #444;background:#1c1c1c;color:#fff;font-weight:700">تحديث لاحقاً</button>
        <button id="wnNext" style="flex:1;padding:12px;border-radius:12px;border:0;background:#e0262e;color:#fff;font-weight:800">التالي ›</button>
      </div>
    </div>`;
  document.body.appendChild(box);

  const slideEl = box.querySelector('#wnSlide'), dots = box.querySelector('#wnDots'), next = box.querySelector('#wnNext');
  slides.forEach(() => { const d = document.createElement('span'); d.style.cssText = 'width:8px;height:8px;border-radius:50%;background:#444'; dots.appendChild(d); });
  const close = () => { try { localStorage.setItem(SEEN, String(j.v)); } catch {} box.remove(); };
  function paint() {
    const s = slides[idx];
    slideEl.style.background = s.color + '33';
    slideEl.innerHTML = `<div style="font-size:52px;margin-bottom:12px">🎮</div><div style="font-size:19px;font-weight:700;line-height:1.7">${s.text.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</div>`;
    [...dots.children].forEach((d, i) => d.style.background = i === idx ? s.color : '#444');
    next.textContent = idx === slides.length - 1 ? 'تحديث الآن ✓' : 'التالي ›';
  }
  next.onclick = () => {
    if (idx < slides.length - 1) { idx++; paint(); return; }
    close(); if (onUpdate) onUpdate();
  };
  box.querySelector('#wnLater').onclick = close;
  paint();
}
