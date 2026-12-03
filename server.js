// LAST SIGNAL – خادم الغرفة المحلي (بدون إنترنت)
// التشغيل:  npm i three@0.160.0 ws   (مرة واحدة فقط وفيه إنترنت)
//           node server.js
// بعدها الكل على نفس الواي فاي/الهوتسبوت يفتح  http://IP:8080
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 8080, MAX_PLAYERS = 8, GRACE_MS = 20000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  return out;
}

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ips: lanIPs(), port: PORT, players: players.size }));
  }
  const ROOT = path.join(__dirname, 'www');
  const rel = u === '/' ? '/index.html' : u;
  const cands = [path.join(ROOT, rel)];
  if (u.startsWith('/lib/')) cands.push(path.join(__dirname, 'node_modules/three/build', u.slice(5)));
  const f = cands.find(c => (c.startsWith(ROOT) || c.startsWith(path.join(__dirname, 'node_modules'))) && fs.existsSync(c) && fs.statSync(c).isFile());
  if (!f) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const players = new Map(); // token -> {id,name,char,ws,state,timer}
let nextId = 1;
const pub = p => ({ id: p.id, name: p.name, char: p.char, s: p.state });
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const broadcast = (o, exceptId) => { for (const p of players.values()) if (p.id !== exceptId) send(p.ws, o); };

wss.on('connection', ws => {
  let me = null; ws.isAlive = true;
  ws.on('pong', () => ws.isAlive = true);
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join') {
      const tok = String(m.token || Math.random());
      let p = players.get(tok);
      if (p) { clearTimeout(p.timer); if (p.ws && p.ws !== ws) try { p.ws.close(); } catch {} p.ws = ws; }
      else {
        if (players.size >= MAX_PLAYERS) { send(ws, { t: 'full' }); return ws.close(); }
        p = { id: nextId++, name: String(m.name || 'Survivor').slice(0, 12), char: m.char === 'flow' ? 'flow' : 'rmox', ws, state: null };
        players.set(tok, p);
        broadcast({ t: 'join', p: pub(p) }, p.id);
      }
      me = p;
      send(ws, { t: 'welcome', id: p.id, players: [...players.values()].filter(q => q !== p).map(pub) });
    } else if (m.t === 's' && me) {
      const { t, ...rest } = m; me.state = rest;
      broadcast({ t: 's', id: me.id, ...rest }, me.id);
    } else if (me && ['e', 'hit', 'fx', 'dmg', 'rev', 'msnact'].includes(m.t)) {
      broadcast({ ...m, from: me.id }, me.id);
    }
  });
  ws.on('close', () => {
    if (!me || me.ws !== ws) return;
    me.ws = null;
    me.timer = setTimeout(() => { // مهلة إعادة الاتصال
      for (const [k, v] of players) if (v === me) players.delete(k);
      broadcast({ t: 'leave', id: me.id });
    }, GRACE_MS);
  });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }), 10000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('LAST SIGNAL server جاهز. عناوين الغرفة (اكتبوها في الجوالات):');
  lanIPs().forEach(ip => console.log('   http://' + ip + ':' + PORT));
});
