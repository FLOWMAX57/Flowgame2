// خادم ربط بسيط: WebSocket بدون مكتبات خارجية.
// كل لاعب يتصل ببعت ?id=... ويبعث حالته، والسيرفر يوزعها على اللاعبين في المناطق المجاورة فقط.
const http = require('http');
const crypto = require('crypto');

const ZONE = 50;          // حجم المنطقة بالمتر
const VIEW = +process.env.VIEW || 60; // مسافة الرؤية بالمتر: ما يُرسل لأبعد منها
const STALE_MS = 3000;    // أي لاعب ما بعث لمدة 3 ثواني يتشال
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function start(port, opts = {}) {
  const players = new Map();   // id -> { ws, zone, x, z, seen }
  const zones = new Map();     // zoneKey -> Set(id)
  const stats = { msgIn: 0, msgOut: 0, bytesOut: 0, bytesIn: 0 };

  const zoneOf = (x, z) => Math.floor(x / ZONE) + '_' + Math.floor(z / ZONE);
  const around = (zk) => {
    const [a, b] = zk.split('_').map(Number), r = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) r.push((a + dx) + '_' + (b + dz));
    return r;
  };

  function frame(str) {
    const payload = Buffer.from(str);
    const n = payload.length;
    let head;
    if (n < 126) head = Buffer.from([0x81, n]);
    else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(n, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
    return Buffer.concat([head, payload]);
  }

  function send(ws, str) {
    const f = frame(str);
    stats.msgOut++; stats.bytesOut += f.length;
    ws.write(f);
  }

  function leave(id) {
    const p = players.get(id);
    if (!p) return;
    zones.get(p.zone)?.delete(id);
    players.delete(id);
  }

  function onMessage(id, text) {
    stats.msgIn++; stats.bytesIn += text.length;
    let d; try { d = JSON.parse(text); } catch (e) { return; }
    if (d.t !== 'p') return;
    const p = players.get(id);
    if (!p) return;
    p.x = d.x; p.z = d.z; p.seen = Date.now();
    const zk = zoneOf(d.x, d.z);
    if (zk !== p.zone) {
      zones.get(p.zone)?.delete(id);
      if (!zones.has(zk)) zones.set(zk, new Set());
      zones.get(zk).add(id);
      p.zone = zk;
    }
    const out = JSON.stringify({ t: 'p', id, x: d.x, z: d.z, vx: d.vx, vz: d.vz, ts: d.ts });
    for (const zz of around(p.zone)) {
      const set = zones.get(zz); if (!set) continue;
      for (const other of set) {
        if (other === id) continue;
        const q = players.get(other);
        if (!q) continue;
        if (Math.hypot(q.x - d.x, q.z - d.z) > VIEW) continue; // فلتر المسافة
        send(q.ws, out);
      }
    }
  }

  function attach(sock, id) {
    const zk = '0_0';
    players.set(id, { ws: sock, zone: zk, x: 0, z: 0, seen: Date.now() });
    if (!zones.has(zk)) zones.set(zk, new Set());
    zones.get(zk).add(id);
    let buf = Buffer.alloc(0);
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const op = buf[0] & 0x0f, masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        const need = off + (masked ? 4 : 0) + len;
        if (buf.length < need) return;
        let data = buf.subarray(off + (masked ? 4 : 0), need);
        if (masked) {
          const mask = buf.subarray(off, off + 4);
          data = Buffer.from(data);
          for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
        }
        buf = buf.subarray(need);
        if (op === 0x1) onMessage(id, data.toString());
        else if (op === 0x8) { sock.end(); leave(id); return; }
        else if (op === 0x9) sock.write(Buffer.from([0x8a, 0x00]));
      }
    });
    sock.on('close', () => leave(id));
    sock.on('error', () => leave(id));
  }

  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/stats')) {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ players: players.size, ...stats }));
    }
    res.writeHead(200); res.end('relay ok');
  });

  server.on('upgrade', (req, sock) => {
    const url = new URL(req.url, 'http://x');
    const id = url.searchParams.get('id');
    const key = req.headers['sec-websocket-key'];
    if (!id || !key || players.has(id)) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    sock.setNoDelay(true);
    attach(sock, id);
  });

  // تنظيف اللاعبين اللي ما بعثوا من 3 ثواني
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [id, p] of players) if (now - p.seen > STALE_MS) { p.ws.end(); leave(id); }
  }, 1000);

  server.listen(port, '127.0.0.1');
  return { server, players, stats, stop: () => { clearInterval(sweep); server.close(); for (const [id, p] of players) { p.ws.destroy(); } } };
}

if (require.main === module) {
  const port = +process.env.PORT || 8788;
  start(port);
  console.log('relay on ws://127.0.0.1:' + port);
}
module.exports = { start };
