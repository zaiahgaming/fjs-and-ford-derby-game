// Online play. Everyone shares one small object describing themselves, many times a second;
// each player's own browser decides what happens to their car, and the host also runs the rivals.
// Two carriers do the same job: the artifact "room" when opened on Claude, and direct browser
// connections (WebRTC through PeerJS) anywhere else, such as GitHub Pages.
const Net = (() => {
  const N = { on: false, host: false, code: '', me: '', hostId: '', state: {}, peers: new Map(), change: null, lost: null };
  let carrier = null, timer = 0, seq = 0; const MAX = 8, PRE = 'crumple-derby-';
  const inClaude = () => !!(window.claude && window.claude.use), roomP = inClaude() ? window.claude.use('room').catch(() => null) : null;
  const wait = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);
  // whatever arrives was written by someone else's page: keep only plain numbers and short strings
  const num = (v, lo, hi, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d, str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, n) : '', arr = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
  const carA = c => { const a = arr(c, 17).map(x => num(x, -2000, 2000)); while (a.length < 17) a.push(0); return a; };
  function clean(s) {
    if (!s || typeof s !== 'object') return null; const o = { q: num(s.q, 0, 1e15), n: (q => q && nameOk(q) ? q : 'Player')(str(s.n, 14).trim()), k: KINDS.includes(s.k) ? s.k : 'fj', p: num(s.p, 0, PAINTS.length-1)|0, u: str(s.u, 2).replace(/\D/g, '') || '00', w: ['w','d'].includes(s.w) ? s.w : 'm', h: num(s.h, 0, 1e14), i: num(s.i, 0, 1e9)|0, c: carA(s.c) };
    if (o.h && s.m && typeof s.m === 'object') o.m = { id: num(s.m.id, 1, 1e9)|0, arena: ARENAS.some(a => a.id === s.m.arena) ? s.m.arena : 'bowl', rc: RACES[s.m.rc] ? s.m.rc : -1, mode: s.m.mode === 'team' ? 'team' : 'all', ph: num(s.m.ph, 0, 2, 1)|0, r: arr(s.m.r, 16).map(r => ({ o: r && r.o ? str(r.o, 64) : '', k: r && KINDS.includes(r.k) ? r.k : 'fj', p: num(r && r.p, 0, PAINTS.length-1)|0, u: str(r && r.u, 2).replace(/\D/g, '') || '00' })) };
    if (o.h && s.a) o.a = arr(s.a, 16).map(carA);
    // islanders' cars, driven by the host's page
    if (o.h && s.t) o.t = arr(s.t, 8).map((v, i) => { const q = arr(v, 11).map(x => num(x, -2000, 2000)); while (q.length < 11) q.push(0); return { o: 'T'+i, k: ALLK[clamp(q[0]|0, 0, ALLK.length-1)], p: clamp(q[1]|0, 0, PAINTS.length-1), u: String(clamp(q[2]|0, 0, 99)).padStart(2, '0'), c: carA([...q.slice(3, 10), 100, q[10], -1, 0]) }; });
    return o;
  }
  function hear(all) { // all: Map of id to raw state, everyone but me
    let news = false; for (const id of [...N.peers.keys()]) if (!all.has(id)) { N.peers.delete(id); news = true; }
    for (const [id, raw] of all) { const s = clean(raw); if (!s) continue; const o = N.peers.get(id); if (o && s.q <= o.s.q) continue; if (!o && N.peers.size >= MAX-1) continue; if (!o || o.s.n !== s.n || o.s.k !== s.k) news = true; N.peers.set(id, { s, t: performance.now() }); }
    if (!N.host) { let b = null; for (const [id, p] of N.peers) if (p.s.h && (!b || p.s.h < b[1])) b = [id, p.s.h]; const was = N.hostId; N.hostId = b ? b[0] : ''; if (was && !N.hostId && N.on) return drop('The host left, so the room has closed.'); }
    if (news && N.change) N.change();
  }
  function drop(msg) { const f = N.lost; N.leave(); if (f) f(msg); }
  async function roomCarrier(code) {
    const room = await wait(roomP, 15000, 'Could not reach the online service. Try again in a moment.'); if (!room) throw new Error('Online play is not available in this view. Sign in to Claude, or use split screen.');
    const r = await room.join('derby-' + code); let gone = false; const read = ps => { const m = new Map(); for (const p of ps) if (p.sameTab) N.me = p.peer; else if (p.kind === 'viewer' && p.presence && p.presence.q) m.set(p.peer, p.presence); hear(m); };
    r.onPeers(c => { if (!gone) read(c.peers); }, () => { if (!gone) drop('The connection dropped.'); });
    for (let i = 0; i < 40 && !N.me; i++) { read(r.peers()); await new Promise(k => setTimeout(k, 100)); }
    let had = []; return { send(s) { const p = { ...s }; for (const k of had) if (!(k in p)) p[k] = null; had = Object.keys(s); r.presence(p).catch(() => {}); }, close() { gone = true; r.leave().catch(() => {}); } };
  }
  function script(src) { return new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load the online service. Check your connection.')); document.head.append(s); }); }
  async function peerCarrier(code, host) {
    await script('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js');
    const peer = new Peer(host ? PRE + code : undefined, window.DERBY_PEER || {}); let gone = false; const conns = new Map(), raw = new Map();
    await wait(new Promise((ok, no) => { peer.on('open', ok); peer.on('error', e => no(new Error(e.type === 'unavailable-id' ? 'taken' : 'Could not reach the online service. Try again in a moment.'))); }), 15000, 'The online service did not answer. Try again in a moment.'); N.me = peer.id;
    peer.on('disconnected', () => { if (!gone && !peer.destroyed) try { peer.reconnect(); } catch (e) {} });
    if (host) { peer.on('connection', c => { if (conns.size >= MAX-1) { c.on('open', () => { c.send({ full: 1 }); setTimeout(() => c.close(), 300); }); return; } c.on('data', d => { conns.set(c.peer, c); raw.set(c.peer, d); hear(raw); }); const bye = () => { conns.delete(c.peer); raw.delete(c.peer); hear(raw); }; c.on('close', bye); c.on('error', bye); });
      return { send(s) { const all = { [N.me]: s }; for (const [k, v] of raw) all[k] = clean(v); for (const c of conns.values()) if (c.open) try { c.send({ all }); } catch (e) {} for (const [id, p] of N.peers) if (performance.now()-p.t > 9000) { const c = conns.get(id); conns.delete(id); raw.delete(id); hear(raw); if (c) c.close(); } }, close() { gone = true; peer.destroy(); } }; }
    const c = peer.connect(PRE + code, { reliable: false, serialization: 'json' });
    await wait(new Promise((ok, no) => { c.on('open', ok); c.on('error', no); peer.on('error', e => no(new Error(e.type === 'peer-unavailable' ? 'No room with that code. Check it with whoever made it.' : 'Could not connect to that room. Some networks block direct connections.'))); }), 15000, 'Could not connect to that room. Some networks block direct connections.');
    let last = performance.now(); c.on('data', d => { last = performance.now(); if (d && d.full) return drop('That room is full.'); if (!d || !d.all || typeof d.all !== 'object') return; const m = new Map(Object.entries(d.all).slice(0, MAX)); m.delete(N.me); hear(m); }); c.on('close', () => { if (!gone) drop('The host left, so the room has closed.'); });
    return { send(s) { if (c.open) try { c.send(s); } catch (e) {} if (performance.now()-last > 12000) drop('Lost touch with the host.'); }, close() { gone = true; peer.destroy(); } };
  }
  const mk = (code, host) => inClaude() ? roomCarrier(code) : peerCarrier(code, host), AZ = 'BCDFGHJKMNPQRTVWXYZ2346789';
  N.open = async (host, code) => {
    N.leave(); N.me = ''; N.host = host; if (!host) { code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 5) throw new Error('Room codes have five letters or numbers.'); }
    for (let k = 0; ; k++) { if (host) code = Array.from({ length: 5 }, () => AZ[Math.random()*AZ.length|0]).join(''); if (host && !nameOk(code)) continue; try { carrier = await mk(code.toLowerCase(), host); break; } catch (e) { if (host && e.message === 'taken' && k < 4) continue; throw e; } }
    N.code = code; N.state.h = host ? Date.now() : undefined; const beat = () => { if (!carrier) return; const s = { q: ++seq + Date.now()*1 }; for (const k in N.state) if (N.state[k] !== undefined) s[k] = N.state[k]; carrier.send(s); }; timer = setInterval(beat, 55); beat();
    if (!host) { for (let i = 0; i < 50 && !N.hostId; i++) await new Promise(r => setTimeout(r, 100)); if (!N.hostId) { N.leave(); throw new Error('No room with that code. Check it with whoever made it.'); } }
    N.on = true; if (N.change) N.change();
  };
  N.leave = () => { clearInterval(timer); if (carrier) carrier.close(); carrier = null; N.on = N.host = false; N.code = N.hostId = N.me = ''; N.peers.clear(); for (const k in N.state) delete N.state[k]; };
  N.set = o => Object.assign(N.state, o); N.inClaude = inClaude;
  return N;
})();
