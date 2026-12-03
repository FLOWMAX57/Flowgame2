// ينسخ Three.js داخل www/lib ليعمل التطبيق بدون إنترنت
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'node_modules', 'three', 'build', 'three.module.js');
const dstDir = path.join(__dirname, '..', 'www', 'lib');
fs.mkdirSync(dstDir, { recursive: true });
fs.copyFileSync(src, path.join(dstDir, 'three.module.js'));
console.log('three.module.js -> www/lib');
