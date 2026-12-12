// يتأكد إن كل ملف تستورده اللعبة موجود في قائمة التحديث داخل التطبيق
const fs = require('fs'), path = require('path');
const www = path.join(__dirname, '..', 'www');
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const list = html.match(/const UPDATE_FILES=\[(.*?)\]/s)[1];
const need = new Set();
for (const f of ['index.html', ...fs.readdirSync(www).filter(f => f.endsWith('.js') && f !== 'sw.js')]) {
  const src = fs.readFileSync(path.join(www, f), 'utf8');
  for (const m of src.matchAll(/(?:from\s*|import\s*\(\s*|^\s*import\s+)['"]\.\/([\w./-]+\.js)['"]/gm))
    if (!m[1].startsWith('lib/')) need.add(m[1]);
}
const missing = [...need].filter(f => !list.includes("'" + f + "'"));
if (missing.length) { console.error('ناقص من UPDATE_FILES: ' + missing.join(', ')); process.exit(1); }
console.log('قائمة التحديث كاملة (' + need.size + ' ملف)');
