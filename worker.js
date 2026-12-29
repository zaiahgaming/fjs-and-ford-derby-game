// The public page's go-between, run by Cloudflare Workers. It does the same job as server.js: it only passes messages
// between players, and each page still checks everything it hears (see clean() in net.js).
// Every world and private room is one Durable Object, which lives for as long as somebody is connected to it.
import { DurableObject } from 'cloudflare:workers';
const WORLD = 12, ROOM = 8, MAXMSG = 16384, isWorld = code => /^world[1-6]$/.test(code);

export default {
  async fetch(q, env) {
    const u = new URL(q.url), code = u.searchParams.get('room') || '';
    if (u.pathname !== '/play') return new Response('Crumple derby go-between. The game is at https://zaiahgaming.github.io/fjs-and-ford-derby-game/\n');
    if (q.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (q.headers.get('origin') !== env.ORIGIN) return new Response('Wrong site', { status: 403 });
    if (!/^[a-z]{12}$/.test(u.searchParams.get('id') || '') || !(isWorld(code) || /^[a-z0-9]{5}$/.test(code))) return new Response('Bad request', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(q);
  }
};

export class Room extends DurableObject {
  order = []; people = new Map(); timer = 0; // order: ids in the order they came. people: id -> { ws, state, seen }
  async fetch(q) {
    const u = new URL(q.url), code = u.searchParams.get('room'), id = u.searchParams.get('id'), host = u.searchParams.get('host') === '1', world = isWorld(code);
    const [client, ws] = Object.values(new WebSocketPair()), reply = () => new Response(null, { status: 101, webSocket: client }); ws.accept();
    const old = this.people.get(id), no = !this.order.length && !world && !host ? 'none' : this.order.length && host && !world ? 'taken' : !old && this.order.length >= (world ? WORLD : ROOM) ? 'full' : '';
    if (no) { ws.send(JSON.stringify({ no })); ws.close(1000); return reply(); }
    const me = { ws, state: null, seen: Date.now() }; this.world = world; this.people.set(id, me); if (old) this.shut(old.ws); else this.order.push(id);
    let count = 0, since = Date.now(); const bye = () => { this.shut(ws); this.leave(id, me); };
    ws.addEventListener('message', e => {
      if (this.people.get(id) !== me) return; const t = Date.now(); if (t-since > 1000) { since = t; count = 0; }
      if (++count > 120 || typeof e.data !== 'string' || e.data.length > MAXMSG) return bye();
      let s; try { s = JSON.parse(e.data); } catch (x) { return bye(); } if (s && typeof s === 'object' && !Array.isArray(s)) { me.state = s; me.seen = t; }
    });
    ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.timer) this.timer = setInterval(() => this.tell(), 50); return reply();
  }
  shut(ws) { try { ws.close(1000); } catch (e) {} }
  leave(id, me) {
    if (this.people.get(id) !== me) return; const host = this.order[0] === id; this.people.delete(id); this.order = this.order.filter(o => o !== id);
    if (host && !this.world) { for (const p of this.people.values()) this.shut(p.ws); this.people.clear(); this.order = []; } // a private room closes with its host, a world just carries on
    if (!this.order.length) { clearInterval(this.timer); this.timer = 0; }
  }
  tell() { // everybody hears about everybody 20 times a second
    const t = Date.now(), all = {}; for (const [id, p] of [...this.people]) { if (t-p.seen > 12000) { this.shut(p.ws); this.leave(id, p); } else if (p.state) all[id] = p.state; }
    const out = JSON.stringify({ all, host: this.order[0] }); for (const [id, p] of [...this.people]) try { p.ws.send(out); } catch (e) { this.leave(id, p); }
  }
}
