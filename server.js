// Crumple derby's own game server: serves the game and passes messages between the players.
// Run it with "node server.js" (or PORT=9000 node server.js). It needs Node 18 or newer and nothing else.
// It only relays. Each page still checks everything it hears from other players (see clean() in net.js).
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const PORT = +process.env.PORT || 8484, WORLD = 12, ROOM = 8, MAXMSG = 16384, MAXROOMS = 200, MAXPEOPLE = 200;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp' };
// only the game's own files can be fetched, never anything else in this folder
const FILES = ['index.html', 'cars.webp', ...['cars', 'gfx', 'places', 'kit', 'island', 'isles', 'words', 'net', 'folk', 'goals', 'game'].map(n => n + '.js')];

const server = http.createServer((q, r) => {
  const name = q.url.split('?')[0].slice(1) || 'index.html';
  if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); return r.end(); }
  if (!FILES.includes(name)) { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('Not found'); }
  fs.readFile(path.join(__dirname, name), (e, data) => {
    if (e) { r.writeHead(500); return r.end(); }
    if (name === 'index.html') data = Buffer.from(data.toString().replace('<script src="cars.js">', '<script>window.DERBY_SERVER = true;</script>\n<script src="cars.js">')); // tells net.js to play through this server
    r.writeHead(200, { 'content-type': TYPES[path.extname(name)], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); r.end(q.method === 'HEAD' ? undefined : data);
  });
});

/* rooms: code -> { world, order: ids in the order they came, people: id -> { sock, state, seen } } */
const rooms = new Map(); let people = 0;
function frame(op, data) {
  const n = data.length, head = n < 126 ? Buffer.from([0x80|op, n]) : n < 65536 ? Buffer.from([0x80|op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80|op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
  return Buffer.concat([head, data]);
}
const text = o => frame(1, Buffer.from(JSON.stringify(o)));
function leave(code, id, sock) {
  const room = rooms.get(code), p = room && room.people.get(id); if (!p || p.sock !== sock) return;
  const host = room.order[0] === id; room.people.delete(id); room.order = room.order.filter(o => o !== id);
  if (!room.order.length) rooms.delete(code); else if (host && !room.world) { rooms.delete(code); for (const o of room.people.values()) o.sock.end(frame(8, Buffer.alloc(0))); } // a private room closes with its host, a world just carries on
}
server.on('upgrade', (q, sock) => {
  const no = s => { sock.end(`HTTP/1.1 ${s}\r\nConnection: close\r\n\r\n`); }, key = q.headers['sec-websocket-key']; sock.on('error', () => {});
  let u, from; try { u = new URL(q.url, 'http://x'); from = new URL(q.headers.origin).host; } catch (e) { return no('400 Bad Request'); }
  const code = u.searchParams.get('room') || '', id = u.searchParams.get('id') || '', host = u.searchParams.get('host') === '1', world = /^world[1-6]$/.test(code);
  if (u.pathname !== '/play' || !key || from !== q.headers.host || !/^[a-z]{12}$/.test(id) || !(world || /^[a-z0-9]{5}$/.test(code))) return no('400 Bad Request');
  if (people >= MAXPEOPLE) return no('503 Service Unavailable');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); sock.setNoDelay(true); sock.setTimeout(0);
  const refuse = why => sock.end(Buffer.concat([text({ no: why }), frame(8, Buffer.alloc(0))]));
  let room = rooms.get(code); if (!room) { if (!world && !host) return refuse('none'); if (rooms.size >= MAXROOMS) return refuse('full'); rooms.set(code, room = { world, order: [], people: new Map() }); } else if (host && !world) return refuse('taken');
  const old = room.people.get(id); if (old) old.sock.destroy(); else { if (room.order.length >= (world ? WORLD : ROOM)) return refuse('full'); room.order.push(id); }
  const me = { sock, state: null, seen: Date.now() }; room.people.set(id, me); people++; sock.on('close', () => { people--; leave(code, id, sock); }); sock.on('end', () => sock.end());
  let buf = Buffer.alloc(0), count = 0, since = Date.now(); sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, fin = buf[0] & 128; let n = buf[1] & 127, at = 2; if (!(buf[1] & 128) || !fin || n === 127) return sock.destroy(); // browsers always mask, and nothing we use is long or split
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } if (n > MAXMSG) return sock.destroy(); if (buf.length < at+4+n) return;
      const mask = buf.subarray(at, at+4), data = Buffer.from(buf.subarray(at+4, at+4+n)); buf = buf.subarray(at+4+n); for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
      const t = Date.now(); if (t-since > 1000) { since = t; count = 0; } if (++count > 120) return sock.destroy();
      if (op === 8) return sock.end(frame(8, Buffer.alloc(0))); if (op === 9) { sock.write(frame(10, data)); continue; } if (op !== 1) continue;
      let s; try { s = JSON.parse(data.toString()); } catch (e) { return sock.destroy(); } if (s && typeof s === 'object' && !Array.isArray(s)) { me.state = s; me.seen = t; }
    }
  });
});
setInterval(() => { // everybody hears about everybody 20 times a second
  const t = Date.now(); for (const room of rooms.values()) {
    const all = {}; for (const [id, p] of room.people) { if (t-p.seen > 12000) p.sock.destroy(); else if (p.state) all[id] = p.state; }
    const out = text({ all, host: room.order[0] }); for (const p of room.people.values()) if (p.sock.writable && p.sock.writableLength < 262144) p.sock.write(out);
  }
}, 50);
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Try: PORT=8485 node server.js` : e.message); process.exit(1); });
server.listen(PORT, () => { console.log('Crumple derby is running. Open one of these on any device on the same network:'); for (const [n, a] of Object.entries(os.networkInterfaces())) if (!/^(docker|br-|lxc|veth|virbr|tailscale|lo)/.test(n)) for (const i of a) if (i.family === 'IPv4') console.log(`  http://${i.address}:${PORT}/`); });
