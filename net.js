// Online play. Everyone shares one small object describing themselves, many times a second;
// each player's own browser decides what happens to their car, and the host also runs the rivals.
// Two carriers do the same job: the artifact "room" when opened on Claude, and direct browser
// connections (WebRTC through PeerJS) anywhere else, such as GitHub Pages.
// Private rooms have a random code. The open world is the same thing with codes built in: everybody tries
// World 1, then World 2 and so on when one is full. The first player in a world carries it for the others,
// and when they leave somebody else picks it up, so a world lasts as long as anyone is in it.
const Net = (() => {
  const N = { on: false, host: false, code: '', me: '', hostId: '', world: 0, blocked: 0, linked: false, state: {}, peers: new Map(), change: null, lost: null, note: null };
  let carrier = null, timer = 0, seq = 0; const PRE = 'crumple-derby-', WORLDS = 6, max = () => N.world ? 12 : 8;
  const inClaude = () => !!(window.claude && window.claude.use), roomP = inClaude() ? window.claude.use('room').catch(() => null) : null;
  const wait = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);
  // whatever arrives was written by someone else's page: keep only plain numbers and short strings
  const num = (v, lo, hi, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d, str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, n) : '', arr = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
  const carA = c => { const a = arr(c, 17).map(x => num(x, -2000, 2000)); while (a.length < 17) a.push(0); return a; };
  function clean(s, host = !!(s && s.h)) {
    if (!s || typeof s !== 'object') return null; const o = { q: num(s.q, 0, 1e15), n: (q => q && nameOk(q) ? q : 'Player')(str(s.n, 14).trim()), k: KINDS.includes(s.k) ? s.k : 'fj', p: num(s.p, 0, PAINTS.length-1)|0, u: str(s.u, 2).replace(/\D/g, '') || '00', w: ['w','d'].includes(s.w) ? s.w : 'm', h: host ? num(s.h, 0, 1e14) || 1 : 0, b: num(s.b, 0, 1e9)|0, i: num(s.i, 0, 1e9)|0, c: carA(s.c) };
    const lead = o.h || N.world; // in the open world anybody can start a derby or a race
    if (lead && s.m && typeof s.m === 'object') o.m = { id: num(s.m.id, 1, 1e9)|0, arena: ARENAS.some(a => a.id === s.m.arena) ? s.m.arena : 'bowl', rc: RACES[s.m.rc] ? s.m.rc : -1, mode: s.m.mode === 'team' ? 'team' : 'all', ph: num(s.m.ph, 0, 2, 1)|0, r: arr(s.m.r, 16).map(r => ({ o: r && r.o ? str(r.o, 64) : '', k: r && KINDS.includes(r.k) ? r.k : 'fj', p: num(r && r.p, 0, PAINTS.length-1)|0, u: str(r && r.u, 2).replace(/\D/g, '') || '00' })) };
    // the open world's sign-up: g is an event about to start that anybody may join, j is the one this player wants to be in
    if (N.world) { o.j = num(s.j, 0, 1e9)|0; if (s.g && typeof s.g === 'object') o.g = { id: num(s.g.id, 1, 1e9)|0, arena: ARENAS.some(a => a.id === s.g.arena) ? s.g.arena : 'bowl', rc: RACES[s.g.rc] ? s.g.rc : -1, t: num(s.g.t, 0, 20)|0 }; }
    if (lead && s.a) o.a = arr(s.a, 16).map(carA);
    // islanders' cars, driven by the host's page
    if (o.h && s.t) o.t = arr(s.t, 8).map((v, i) => { const q = arr(v, 11).map(x => num(x, -2000, 2000)); while (q.length < 11) q.push(0); return { o: 'T'+i, k: ALLK[clamp(q[0]|0, 0, ALLK.length-1)], p: clamp(q[1]|0, 0, PAINTS.length-1), u: String(clamp(q[2]|0, 0, 99)).padStart(2, '0'), c: carA([...q.slice(3, 10), 100, q[10], -1, 0]) }; });
    return o;
  }
  let quiet = 0, since = 0; // since: when we last joined. Around a change of host, give everybody a moment to show up again
  function hear(all, hostId) { // all: Map of id to raw state, everyone but me. hostId: who carries the room, where the carrier knows it for sure
    let news = false; for (const [id, o] of [...N.peers]) if (!all.has(id) && !(N.world && performance.now()-o.t < (performance.now()-since < 7000 ? 6000 : 900))) { N.peers.delete(id); news = true; }
    for (const [id, raw] of all) { const s = clean(raw, hostId === undefined ? undefined : id === hostId); if (!s) continue; const o = N.peers.get(id); if (o && s.q <= o.s.q) continue; if (!o && N.peers.size >= max()-1) continue; if (!o || o.s.n !== s.n || o.s.k !== s.k) news = true; N.peers.set(id, { s, t: performance.now() }); }
    if (hostId !== undefined) N.hostId = N.host ? '' : hostId;
    else { let b = null; for (const [id, p] of N.peers) if (all.has(id) && p.s.h && (!b || p.s.h < b[1])) b = [id, p.s.h];
      if (N.world) { // nobody owns a world: the earliest host stays, and if there is none the lowest id steps up
        if (N.host) { if (b && b[1] < N.state.h) { N.host = false; N.state.h = undefined; } } else if (b) quiet = 0; else if (!quiet) quiet = performance.now(); else if (performance.now()-quiet > 1200 && [...all.keys()].every(id => id > N.me)) { N.host = true; N.state.h = Date.now(); quiet = 0; } N.hostId = !N.host && b ? b[0] : ''; }
      else if (!N.host) { const was = N.hostId; N.hostId = b ? b[0] : ''; if (was && !N.hostId && N.on) return drop('The host left, so the room has closed.'); } }
    if (news && N.change) N.change();
  }
  function drop(msg) { if (N.world && N.on) return again(); const f = N.lost; N.leave(); if (f) f(msg); }
  async function roomCarrier(code) {
    const room = await wait(roomP, 15000, 'Could not reach the online service. Try again in a moment.'); if (!room) throw new Error('Online play is not available in this view. Sign in to Claude, or use split screen.');
    const r = await room.join('derby-' + code); let gone = false, n = 0; const said = new Map(), stale = p => { const o = said.get(p.peer), t = performance.now(); if (!o || o[0] !== p.presence.q) said.set(p.peer, [p.presence.q, t]); else if (N.world && t-o[1] > 6000) return true; return false; }; // a page that died without leaving goes quiet
    const read = ps => { const m = new Map(); n = 0; for (const p of ps) if (p.sameTab) N.me = p.peer; else if (p.kind === 'viewer' && p.presence && p.presence.q && !stale(p)) { n++; m.set(p.peer, p.presence); } hear(m); };
    r.onPeers(c => { if (!gone) read(c.peers); }, () => { if (!gone) drop('The connection dropped.'); });
    for (let i = 0; i < 40 && !N.me; i++) { read(r.peers()); await new Promise(k => setTimeout(k, 100)); }
    if (N.world) { for (let i = 0; i < 12 && n < 1; i++) { await new Promise(k => setTimeout(k, 100)); read(r.peers()); } if (n >= max()) { gone = true; r.leave().catch(() => {}); throw new Error('full'); } }
    let had = [], tick = 0; return { send(s) { if (N.world && ++tick % 8 === 0) read(r.peers()); const p = { ...s }; for (const k of had) if (!(k in p)) p[k] = null; had = Object.keys(s); r.presence(p).catch(() => {}); }, close() { gone = true; r.leave().catch(() => {}); } };
  }
  function script(src) { return new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load the online service. Check your connection.')); document.head.append(s); }); }
  // N.me is a random id made up for this visit, so a player stays the same player when the host changes
  async function peerCarrier(code, host) {
    await script('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'); if (!N.me) N.me = Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.random()*26|0]).join('');
    const peer = new Peer(host ? PRE + code : undefined, window.DERBY_PEER || {}), slow = 'Could not connect to that room. Some networks block direct connections.'; let gone = false;
    try {
      await wait(new Promise((ok, no) => { peer.on('open', ok); peer.on('error', e => no(new Error(e.type === 'unavailable-id' ? 'taken' : 'Could not reach the online service. Try again in a moment.'))); }), 15000, 'The online service did not answer. Try again in a moment.');
      peer.on('disconnected', () => { if (!gone && !peer.destroyed) try { peer.reconnect(); } catch (e) {} });
      if (host) { const conns = new Map(), raw = new Map(), told = () => hear(raw, N.me); let tick = 0; // conns: connection to the player id it speaks for
        peer.on('connection', c => { const bye = () => { if (!conns.has(c)) return; raw.delete(conns.get(c)); conns.delete(c); told(); };
          c.on('open', () => { if (conns.size >= max()-1) { c.send({ full: 1 }); setTimeout(() => c.close(), 300); } else conns.set(c, ''); });
          c.on('data', d => { if (!conns.has(c) || !d || typeof d !== 'object') return; let id = conns.get(c); if (!id) { id = str(d.id, 12); if (!/^[a-z]{12}$/.test(id) || id === N.me) return c.close(); for (const [o, k] of conns) if (k === id) { conns.delete(o); o.close(); } conns.set(c, id); } raw.set(id, d.s); told(); });
          c.on('close', bye); c.on('error', bye); });
        return { send(s) { if (++tick % 8 === 0) told(); const all = { [N.me]: s }; for (const [k, v] of raw) all[k] = clean(v, false); for (const c of conns.keys()) if (c.open) try { c.send({ all, host: N.me }); } catch (e) {} for (const [c, id] of conns) { const p = N.peers.get(id); if (p && performance.now()-p.t > 9000) { conns.delete(c); raw.delete(id); N.peers.delete(id); c.close(); if (N.change) N.change(); } } }, close() { gone = true; peer.destroy(); } }; }
      const c = peer.connect(PRE + code, { reliable: false, serialization: 'json' }); let last = 0, heard, no1;
      const first = new Promise((ok, no) => { heard = ok; no1 = no; });
      c.on('data', d => { if (gone || !d) return; if (d.full) { no1(new Error('full')); return; } if (!d.all || typeof d.all !== 'object') return; last = performance.now(); const m = new Map(Object.entries(d.all).slice(0, max()+1)), h = str(d.host, 12); m.delete(N.me); hear(m, h); heard(); });
      c.on('error', () => no1(new Error(slow))); peer.on('error', e => no1(new Error(e.type === 'peer-unavailable' ? 'none' : slow))); c.on('close', () => { no1(new Error(slow)); if (!gone && last) drop('The host left, so the room has closed.'); });
      await wait(first, N.world ? 9000 : 15000, slow);
      return { send(s) { if (c.open) try { c.send({ id: N.me, s }); } catch (e) {} if (performance.now()-last > (N.world ? 6000 : 12000)) drop('Lost touch with the host.'); }, close() { gone = true; peer.destroy(); } };
    } catch (e) { gone = true; peer.destroy(); throw e; }
  }
  // our own server (server.js) carries everything when the page came from it. In a world it also says who the host is
  // CLOUD is the address of worker.js, which does the same for the public page. Without it, or while it can't be reached, players connect directly
  const CLOUD = window.DERBY_CLOUD || 'wss://fjs-and-ford-derby-game.herosgames.workers.dev', onServer = !!window.DERBY_SERVER, relayed = () => inClaude() || onServer; let cloudOff = -1e9;
  const byCloud = () => !!CLOUD && !relayed() && performance.now()-cloudOff > 300000, noCloud = e => /game server/.test(e.message) && byCloud() && (cloudOff = performance.now(), true);
  async function serverCarrier(code, host) {
    if (!N.me) N.me = Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.random()*26|0]).join('');
    const ws = new WebSocket(`${onServer ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}` : CLOUD}/play?room=${code}&id=${N.me}${host ? '&host=1' : ''}`); let gone = false, last = 0; const shut = () => { gone = true; ws.close(); };
    try {
      await wait(new Promise((ok, no) => {
        ws.onmessage = e => { if (gone) return; let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (d.no) return no(new Error(d.no)); if (!d.all || typeof d.all !== 'object') return; last = performance.now();
          const h = str(d.host, 12); if (N.world && N.host !== (h === N.me)) { N.host = h === N.me; N.state.h = N.host ? Date.now() : undefined; } const m = new Map(Object.entries(d.all).slice(0, max()+1)); m.delete(N.me); hear(m, h); ok(); };
        ws.onclose = ws.onerror = () => { no(new Error('Could not reach the game server. Try again in a moment.')); if (!gone && last) { gone = true; drop('The room has closed.'); } };
      }), 10000, 'Could not reach the game server. Try again in a moment.');
    } catch (e) { shut(); throw e; }
    return { send(s) { if (ws.readyState === 1 && ws.bufferedAmount < 65536) ws.send(JSON.stringify(s)); if (!gone && performance.now()-last > 8000) { shut(); drop('Lost touch with the game server.'); } }, close: shut };
  }
  const mk = (code, host) => inClaude() ? roomCarrier(code) : onServer || byCloud() ? serverCarrier(code, host) : peerCarrier(code, host), AZ = 'BCDFGHJKMNPQRTVWXYZ2346789';
  let idle = 0; const beat = () => { if (!carrier || N.world && byCloud() && !N.peers.size && ++idle % 8) return; const s = { q: ++seq + Date.now()*1 }; for (const k in N.state) if (N.state[k] !== undefined) s[k] = N.state[k]; carrier.send(s); }, start = ms => { clearInterval(timer); timer = setInterval(beat, ms); beat(); }, NONE = 'No room with that code. Check it with whoever made it.';
  // find a world with space, starting at number i. Try to open it first: a world that is running says "taken" at once,
  // while asking an empty one to answer takes many seconds and can time out on a slow connection
  async function findWorld(i, run) {
    let err = null; N.blocked = 0; for (let k = 0; k < WORLDS; k++, i++) { N.world = (i-1) % WORLDS + 1; const code = 'world' + N.world;
      for (let t = 0; t < 3; t++) for (const host of relayed() || byCloud() ? [false] : [true, false]) { N.host = host; N.state.h = host ? Date.now() : undefined; try { const c = await mk(code, host); if (run !== turn) { c.close(); return false; } carrier = c; N.code = 'World ' + N.world; N.linked = true; since = performance.now(); return true; } catch (e) { if (run !== turn) return false; if (noCloud(e)) return findWorld(1, run); err = e; N.host = false; if (e.message === 'none' || e.message === 'taken') continue; if (/online service|game server/.test(e.message)) throw e; if (e.message !== 'full') N.blocked = N.blocked || N.world; t = 3; break; } } }
    throw err && !['full', 'none', 'taken'].includes(err.message) ? err : new Error('Every world is full right now. Try again in a minute.');
  }
  let turn = 0;
  // the player carrying our world left: keep driving, and meet up again in the same world
  async function again() {
    if (!N.linked) return; const run = ++turn; N.linked = N.host = false; N.hostId = ''; N.state.h = undefined; if (carrier) carrier.close(); carrier = null; let told = false;
    for (let k = 0; run === turn && N.on; k++) { await new Promise(r => setTimeout(r, k ? Math.min(12000, 1500*k) : 100 + Math.random()*700)); if (run !== turn || document.hidden) { if (run === turn) turn++; return; }
      try { if (await findWorld(k > 1 ? N.world+1 : N.world || 1, run)) { start(90); if (told && N.note) N.note('Back online'); if (N.change) N.change(); } return; } catch (e) { for (const [id, p] of [...N.peers]) if (performance.now()-p.t > 6000) N.peers.delete(id); if (!told && N.note) { told = true; N.note('Lost the others. Still trying to find them'); } } }
  }
  // a hidden page can't carry a world, so step out while it is hidden and come back after
  let away = 0; document.addEventListener('visibilitychange', () => { if (!N.world || !N.on) return; clearTimeout(away); if (document.hidden) away = setTimeout(() => { turn++; N.linked = N.host = false; N.hostId = ''; if (carrier) carrier.close(); carrier = null; }, coarse ? 0 : 4000); else if (!N.linked) { N.linked = true; again(); } });
  addEventListener('pagehide', () => { if (carrier) carrier.close(); });
  N.openWorld = async () => { N.leave(); N.world = 1; const run = turn; try { if (!await findWorld(1, run)) return; } catch (e) { if (run === turn) N.leave(); throw e.message === 'full' ? new Error('Every world is full right now. Try again in a minute.') : e; } N.on = true; start(90); if (N.change) N.change(); };
  N.open = async (host, code) => {
    if (!host && /^world$/i.test((code || '').trim())) return N.openWorld();
    N.leave(); N.host = host; if (!host) { code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 5) throw new Error('Room codes have five letters or numbers.'); }
    for (let k = 0; ; k++) { if (host) code = Array.from({ length: 5 }, () => AZ[Math.random()*AZ.length|0]).join(''); if (host && !nameOk(code)) continue; try { carrier = await mk(code.toLowerCase(), host); break; } catch (e) { if (host && e.message === 'taken' && k < 4 || noCloud(e)) continue; N.leave(); throw e.message === 'none' ? new Error(NONE) : e.message === 'full' ? new Error('That room is full.') : e; } }
    N.code = code; N.state.h = host ? Date.now() : undefined; start(55);
    if (!host) { for (let i = 0; i < 50 && !N.hostId; i++) await new Promise(r => setTimeout(r, 100)); if (!N.hostId) { N.leave(); throw new Error(NONE); } }
    N.on = N.linked = true; if (N.change) N.change();
  };
  N.leave = () => { turn++; clearInterval(timer); clearTimeout(away); if (carrier) carrier.close(); carrier = null; quiet = 0; N.on = N.host = N.linked = false; N.world = 0; N.code = N.hostId = N.me = ''; N.peers.clear(); for (const k in N.state) delete N.state[k]; };
  N.set = o => Object.assign(N.state, o); N.inClaude = inClaude; N.relayed = relayed; N.byCloud = byCloud;
  return N;
})();
