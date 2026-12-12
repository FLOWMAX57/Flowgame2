// اختبار حمل: بوتات تتصل بالسيرفر المحلي وتبعث حالتها وتستقبل جيرانها.
const { start } = require('./relay.js');
const N = +process.argv[2] || 50, HZ = +process.argv[3] || 400, SECS = +process.argv[4] || 20, PORT = 8790;
const WORLD = +process.env.WORLD || 200;
const srv = start(PORT);
const lat = []; let recv = 0, stale = 0, opened = 0, errors = 0;
const bots = [];
const cpu0 = process.cpuUsage(), t0 = Date.now();

for (let i = 0; i < N; i++) {
  const b = { id: 'b' + i, x: Math.random() * WORLD - WORLD / 2, z: Math.random() * WORLD - WORLD / 2, vx: 0, vz: 0 };
  b.ws = new WebSocket(`ws://127.0.0.1:${PORT}/?id=${b.id}`);
  b.ws.onopen = () => opened++;
  b.ws.onerror = () => errors++;
  b.ws.onmessage = (e) => {
    recv++;
    const d = JSON.parse(e.data);
    const age = Date.now() - d.ts;
    if (age > 3000) stale++; else lat.push(age);
  };
  bots.push(b);
}
const tick = setInterval(() => {
  for (const b of bots) {
    if (b.ws.readyState !== 1) continue;
    if (Math.random() < 0.1) { b.vx = (Math.random() - 0.5) * 4; b.vz = (Math.random() - 0.5) * 4; }
    b.x += b.vx * HZ / 1000; b.z += b.vz * HZ / 1000;
    b.ws.send(JSON.stringify({ t: 'p', x: +b.x.toFixed(2), z: +b.z.toFixed(2), vx: b.vx, vz: b.vz, ts: Date.now() }));
  }
}, HZ);

setTimeout(() => {
  clearInterval(tick);
  const secs = (Date.now() - t0) / 1000;
  const cpu = process.cpuUsage(cpu0);
  lat.sort((a, b) => a - b);
  const p = (q) => lat.length ? lat[Math.floor(q * (lat.length - 1))] : '-';
  const avg = lat.length ? (lat.reduce((a, b) => a + b, 0) / lat.length).toFixed(1) : '-';
  console.log(JSON.stringify({
    bots: N, connected: opened, errors, hz: HZ, secs: secs.toFixed(0),
    recvPerBotPerSec: (recv / N / secs).toFixed(1),
    latencyMs: { avg, p50: p(0.5), p95: p(0.95) },
    stale,
    serverMsgOutPerSec: (srv.stats.msgOut / secs).toFixed(0),
    serverKBOutPerSec: (srv.stats.bytesOut / 1024 / secs).toFixed(1),
    serverCpuPct: ((cpu.user + cpu.system) / 1000 / (secs * 1000) * 100).toFixed(0),
    serverPlayers: srv.players.size,
  }, null, 1));
  bots.forEach(b => b.ws.close());
  srv.stop();
  setTimeout(() => process.exit(0), 300);
}, SECS * 1000);
