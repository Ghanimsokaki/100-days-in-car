// Online play: finds games and passes messages between players who should not (or cannot) connect directly.
// Everything lives in memory. Each socket may be cut after a few minutes by the platform, so both hosts and
// guests can come back with the same secret and carry on, even if they land on a fresh server.
import { randomBytes } from 'node:crypto';

const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', MAX = 4, GRACE = 16000, ROOMS = 300, SOCKS = 600, PER_IP = 16, KEEP = 400;
export const iid = randomBytes(3).toString('hex'), rooms = new Map(), socks = new Set(), ips = new Map();
const live = w => !!w && w.readyState === 1, int = (v, hi) => Math.max(0, Math.min(hi, Math.floor(+v) || 0)), str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
const say = (w, m) => { if (live(w)) w.send(JSON.stringify(m)); };
const info = i => ({ nick: str(i?.nick, 7).replace(/[^\d-]/g, ''), day: int(i?.day, 999), lobby: !!i?.lobby });
const codeOf = s => { const c = str(s, 8).toUpperCase().replace(/[^A-Z]/g, ''); return c.length === 5 ? c : ''; };
const fresh = () => { for (;;) { const c = Array.from(randomBytes(5), b => A[b % A.length]).join(''); if (!rooms.has(c)) return c; } };

// ---- one server in charge ---------------------------------------------
// The platform may run several copies of this file. Rooms live in one of them, so the copies agree on a leader
// through a small shared cache. Anyone who reaches another copy is told to dial again.
const nap = ms => new Promise(r => setTimeout(r, ms)), born = Date.now(); let cache = null, dep = 'local', sure = 0, asking = null;
export function share(c, id) { cache = c; dep = id || 'local'; }
const KEY = () => `main:${dep}`, mark = () => cache.set(KEY(), { iid, at: Date.now() }, { ttl: 60 });
function lead(force) {
  if (!cache || Date.now() < sure) return Promise.resolve(true);
  return asking ||= (async () => { try { let m = await cache.get(KEY()); if (m && m.iid !== iid && !force && Date.now() - m.at < 40000) return false; await mark(); if (m?.iid !== iid) { await cache.set('latest', { dep, born }, { ttl: 86400 }); await nap(220); m = await cache.get(KEY()); if (m && m.iid !== iid) return false; } sure = Date.now() + 15000; return true; } catch { return true; } finally { asking = null; } })();
}
/** Keep the claim alive, and send everybody over when another copy or a newer release has taken it. */
async function renew() { if (!cache || !rooms.size) return; try { const [m, l] = await Promise.all([cache.get(KEY()), cache.get('latest')]); if (m && m.iid !== iid || l && l.dep !== dep && l.born > born) { sure = 0; for (const r of rooms.values()) say(r.ws, { t: 'rotate' }); return; } await mark(); sure = Date.now() + 15000; } catch { /* try again next time */ } }
setInterval(renew, 10000).unref();
const GATED = new Set(['host', 'join', 'quick', 'list']);

/** Send to one end, holding reliable messages for a moment if its socket is being replaced. */
function pass(end, kind, s) { const w = end.ws; if (live(w)) { if (kind === 'f' && w.bufferedAmount > 250000) return; if (w.bufferedAmount > 4e6) { w.terminate(); return; } w.send(kind + s); } else if (kind === 'r') { if (end.hold.length < KEEP) end.hold.push(s); else end.gap = true; } }
function attach(end, w) { clearTimeout(end.t); end.ws = w; end.next = null; for (const s of end.hold.splice(0)) w.send('r' + s); }
function endRoom(r, t = 'gone') { rooms.delete(r.code); clearTimeout(r.t); for (const m of r.m.values()) { clearTimeout(m.t); say(m.ws, { t }); } }
function bye(r, m) { clearTimeout(m.t); if (r.m.get(m.id) !== m) return; r.m.delete(m.id); say(r.ws, { t: 'bye', m: m.id }); }
function makeRoom(w, code, key, d) { const r = { code, key, pub: !!d.pub, v: int(d.v, 999), info: info(d.info), ws: w, next: null, hold: [], m: new Map(), ban: new Set(), at: Date.now() }; rooms.set(code, r); w.room = r; w.role = 'host'; return r; }
function enter(w, r, d) {
  const tok = str(d.tok, 40); if (tok.length < 8 || r.ban.has(tok)) return say(w, { t: 'no', why: 'removed' }); if (r.v !== int(d.v, 999)) return say(w, { t: 'no', why: 'version' });
  let m = d.m ? r.m.get(int(d.m, 9999)) : null; w.room = r; w.role = 'guest';
  if (m && m.tok === tok) { const gap = m.gap; m.gap = false; w.me = m; say(w, { t: 'ok', role: 'guest', code: r.code, m: m.id, pub: r.pub }); if (live(m.ws)) m.next = w; else attach(m, w); if (gap) say(r.ws, { t: 'peer', m: m.id, tok, gap: true }); return; }
  if (r.m.size >= MAX - 1) { w.room = null; return say(w, { t: 'no', why: 'full' }); }
  const again = int(d.m, 9999), id = again && !r.m.has(again) ? again : (r.n = Math.max(r.n || 0, ...r.m.keys(), 0) + 1); r.n = Math.max(r.n || 0, id); m = { id, tok, ws: w, next: null, hold: [] }; r.m.set(id, m); w.me = m; say(w, { t: 'ok', role: 'guest', code: r.code, m: id, pub: r.pub }); say(r.ws, { t: 'peer', m: id, tok, gap: !!again });
}
const open = (v, not) => [...rooms.values()].filter(r => r.pub && r.v === v && live(r.ws) && r.m.size < MAX - 1 && !not.includes(r.code)).sort((a, b) => b.m.size - a.m.size || b.at - a.at);

const CTL = {
  /** Open a room, or return to one after the socket was replaced. */
  host(w, d) { const key = str(d.key, 40), code = codeOf(d.code) || fresh(); if (key.length < 8) return; const r = rooms.get(code); if (r) { if (r.key !== key) return say(w, { t: 'no', why: 'taken' }); w.room = r; w.role = 'host'; say(w, { t: 'ok', role: 'host', code, pub: r.pub }); if (live(r.ws)) r.next = w; else attach(r, w); return; } if (rooms.size >= ROOMS) return say(w, { t: 'no', why: 'busy' }); makeRoom(w, code, key, d); say(w, { t: 'ok', role: 'host', code, pub: !!d.pub }); },
  join(w, d) { const r = rooms.get(codeOf(d.code)); r ? enter(w, r, d) : say(w, { t: 'no', why: 'none' }); },
  /** Join the busiest open game, or become the host of a new one in the same step so two people never miss each other. */
  quick(w, d) { const not = Array.isArray(d.not) ? d.not.slice(0, 20) : [], r = open(int(d.v, 999), not).find(q => !q.ban.has(str(d.tok, 40))); if (r) return enter(w, r, d); const key = str(d.key, 40); if (key.length < 8 || rooms.size >= ROOMS) return say(w, { t: 'no', why: 'busy' }); const n = makeRoom(w, fresh(), key, { ...d, pub: true }); say(w, { t: 'ok', role: 'host', code: n.code, pub: true }); },
  list(w, d) { say(w, { t: 'list', iid, rooms: open(int(d.v, 999), []).slice(0, 20).map(r => ({ code: r.code, n: r.m.size + 1, ...r.info })) }); },
  info(w, d) { if (w.role === 'host' && w.room) w.room.info = info(d.info); },
  /** Remove a player. The ban holds even if they have already left. */
  kick(w, d) { const r = w.room; if (w.role !== 'host' || !r) return; if (r.ban.size < 200) r.ban.add(str(d.tok, 40)); CTL.drop(w, d, 'removed'); },
  drop(w, d, why) { const r = w.room, m = w.role === 'host' && r?.m.get(int(d.m, 9999)); if (!m) return; say(m.ws, { t: why || 'gone' }); const s = m.ws; setTimeout(() => s?.close(), 300); bye(r, m); },
  /** The old socket has nothing more to say: move over to its replacement. */
  swap(w) { const r = w.room, end = w.role === 'host' ? r : w.me; if (!r || end?.ws !== w) return w.close(); if (live(end.next)) attach(end, end.next); else if (w.role === 'host') endRoom(r, 'move'); else bye(r, end); w.room = null; w.close(); },
  /** A guest's new socket reached a server that has never heard of this room: ask the host to move there too. */
  stray(w) { if (w.room && w.role === 'guest') say(w.room.ws, { t: 'rotate' }); },
  quit(w) { const r = w.room; w.room = null; if (!r) return; if (w.role === 'host') { if (r.ws === w) endRoom(r); } else if (w.me?.ws === w) bye(r, w.me); w.close(); },
};

export function hub(w, req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim(), n = (ips.get(ip) || 0) + 1, host = req.headers['x-forwarded-host'] || req.headers.host; let from = ''; try { from = new URL(req.headers.origin).host; } catch { /* not a browser */ }
  if (from !== host || n > PER_IP || socks.size >= SOCKS) { w.close(1008, 'refused'); return; }
  ips.set(ip, n); socks.add(w); w.alive = true; let budget = 400, bytes = 4e6, last = Date.now();
  w.on('pong', () => { w.alive = true; }); w.on('error', () => {});
  w.on('message', (buf, bin) => {
    const now = Date.now(), dt = (now - last) / 1000; last = now; budget = Math.min(400, budget + dt * 160) - 1; bytes = Math.min(4e6, bytes + dt * 5e5) - buf.length; if (bin || budget < 0 || bytes < 0) { w.close(1008, 'too much'); return; } w.alive = true;
    const s = buf.toString(), k = s[0];
    if (k === 'r' || k === 'f') { const r = w.room; if (!r) return; if (w.role === 'guest') { if (w.me.ws === w) pass(r, k, `${w.me.id}|${s.slice(1)}`); return; } if (r.ws !== w) return; const at = s.indexOf('|'); if (at < 2 || at > 6) return; const to = s.slice(1, at), body = s.slice(at + 1); if (to === '*') for (const m of r.m.values()) pass(m, k, body); else { const m = r.m.get(+to); if (m) pass(m, k, body); } return; }
    let d; try { d = JSON.parse(s); } catch { return; } if (!d || !Object.hasOwn(CTL, d.t)) return; if (!GATED.has(d.t)) { CTL[d.t](w, d); return; } if (w.room || w.wait) return; w.wait = true; lead(!!d.force).then(ok => { w.wait = false; if (!live(w)) return; ok ? CTL[d.t](w, d) : say(w, { t: 'retry' }); });
  });
  w.on('close', () => {
    socks.delete(w); const c = ips.get(ip) - 1; c > 0 ? ips.set(ip, c) : ips.delete(ip); const r = w.room; if (!r) return; const end = w.role === 'host' ? r : w.me; if (!end) return; if (end.next === w) { end.next = null; return; } if (end.ws !== w) return;
    if (live(end.next)) { attach(end, end.next); return; } end.ws = null; end.t = setTimeout(() => { if (end.ws) return; if (w.role === 'host') { if (rooms.get(r.code) === r) endRoom(r); } else bye(r, end); }, GRACE);
  });
}
setInterval(() => { for (const w of socks) { if (!w.alive) { w.terminate(); continue; } w.alive = false; try { w.ping(); } catch { /* closing */ } } }, 20000).unref();
export const status = () => ({ ok: true, server: iid, players: socks.size, open: [...rooms.values()].filter(r => r.pub).length });
