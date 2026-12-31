// Peer-to-peer co-op over WebRTC. One player hosts and owns the world; everyone else sends actions
// to them and draws what comes back. A public broker only introduces the browsers to each other.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, R, wrapPi } from '../core/util.js';
import { Remote, F } from './remote.js';
import { car } from '../entities/vehicle.js';
import { player } from '../entities/player.js';
import { enemies, TYPES } from '../entities/enemies.js';
import { weapons } from '../entities/weapons.js';
import { world } from '../world/world.js';
import { rollLoot } from '../world/containers.js';
import { deck } from '../game/building.js';
import { game } from '../game/game.js';
import { loose } from '../game/loose.js';
import { meta, CLASSES } from '../game/meta.js';
import { ITEMS, SLOTS, UPGRADES } from '../game/items.js';
import { PIECES } from '../game/pieces.js';
import { getSeed } from '../world/path.js';
import { fx } from '../core/particles.js';

const VER = 3, MAX = 4, PREFIX = 'drive100-', CHUNK = 12000, params = new URLSearchParams(location.search);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, num = (v, lo, hi) => { v = +v; return v >= lo && v <= hi ? v : v < lo ? lo : v > hi ? hi : lo; };
const vec = a => new THREE.Vector3(num(a?.[0], -1e6, 1e6), num(a?.[1], -500, 2000), num(a?.[2], -1e6, 1e6)), arr = p => [r2(p.x), r2(p.y), r2(p.z)];
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);

export const net = {
  on: false, host: false, client: false, id: 0, code: '', others: new Map(), conns: new Map(), names: {}, seq: 0, status: '',
  get count() { return this.others.size + 1; },
  // ---- connecting -------------------------------------------------------
  load() { return this.lib ||= window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => { this.lib = null; no(new Error('load')); }; document.head.append(s); }); },
  opts() { const p = params.get('peer'); if (!p) return { debug: 0 }; const [host, port] = p.split(':'); return { host, port: +port || 9000, path: '/', secure: false, debug: 0, config: { iceServers: [] } }; }, // ?peer=host:port points at your own broker
  say(t, bad) { this.status = t; this.bad = !!bad; G.ui.party(); },
  async open() {
    if (this.on || this.busy) return; this.busy = true; this.say('Opening a party'); try { await this.load(); } catch { this.busy = false; return this.say('Could not load the multiplayer library.', true); }
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let tries = 0; const go = () => { const code = Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(''), P = this.peer = new window.Peer(PREFIX + code, this.opts()); P.on('open', () => { this.busy = false; this.on = this.host = true; this.client = false; this.id = 0; this.code = code; this.names = { 0: this.me() }; this.nid(); this.say(''); G.audio.play('ding'); this.opened?.(); }); P.on('connection', c => this.incoming(c)); P.on('disconnected', () => { if (this.on) setTimeout(() => { if (this.peer === P && P.disconnected && !P.destroyed) P.reconnect(); }, 1500); }); P.on('error', e => { if (e.type === 'unavailable-id' && tries++ < 5) { P.destroy(); go(); return; } if (!this.on) { this.busy = false; this.peer = null; P.destroy(); this.say(this.why(e), true); } }); }; go();
  },
  async join(code) {
    if (this.on || this.busy) return; code = text(code, 12).toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 5) return this.say('A party code is five letters.', true); this.busy = true; this.say(`Looking for party ${code}`); try { await this.load(); } catch { this.busy = false; return this.say('Could not load the multiplayer library.', true); }
    const P = this.peer = new window.Peer(this.opts()), fail = t => { if (this.on) return; clearTimeout(this.jt); this.busy = false; this.peer = null; P.destroy(); this.say(t, true); }; this.jt = setTimeout(() => fail('No answer. The host may be offline, or a strict network is blocking direct connections.'), 20000);
    P.on('error', e => fail(this.why(e))); P.on('open', () => { const a = P.connect(PREFIX + code, { label: 'r', reliable: true, serialization: 'raw' }); a.on('open', () => { const b = P.connect(PREFIX + code, { label: 'f', reliable: false, serialization: 'raw', metadata: { of: a.connectionId } }); this.up = { r: a, f: b }; this.wire(a, d => this.fromHost(d)); this.wire(b, d => this.fromHost(d)); a.on('close', () => this.lost()); this.raw(a, ['hi', { v: VER, name: this.me(), cls: meta.cls }]); this.code = code; }); a.on('error', () => fail('The connection failed.')); });
  },
  why(e) { return { 'peer-unavailable': 'No party with that code.', network: 'Cannot reach the matchmaking server. Check your connection.', 'server-error': 'The matchmaking server is not answering. Try again in a minute.', 'socket-error': 'Cannot reach the matchmaking server.', 'browser-incompatible': 'This browser cannot do peer-to-peer connections.' }[e?.type] || 'The connection failed.'; },
  me() { return text(meta.name, 14) || `Driver ${(meta.runs * 7 + 11) % 90 + 10}`; },
  wire(c, fn) { const B = {}; c.on('data', d => { if (typeof d !== 'string' || d.length > 40000) return; try { if (d[0] === '#') { const [, id, i, n] = d.slice(0, 40).split('|'), at = d.indexOf('~'); const b = B[id] ||= { got: 0, p: [] }; if (+n > 80) return; if (b.p[+i] === undefined) { b.p[+i] = d.slice(at + 1); b.got++; } if (b.got === +n) { delete B[id]; fn(JSON.parse(b.p.join(''))); } } else fn(JSON.parse(d)); } catch (e) { if (params.has('debug')) console.error('net', e); } }); },
  raw(c, m) { if (!c?.open) return; const s = JSON.stringify(m); if (s.length <= CHUNK) { c.send(s); return; } const id = (this.ck = (this.ck || 0) + 1), n = Math.ceil(s.length / CHUNK); for (let i = 0; i < n; i++) c.send(`#|${id}|${i}|${n}|~` + s.slice(i * CHUNK, (i + 1) * CHUNK)); },
  incoming(c) {
    if (c.label === 'f') { const k = [...this.conns.values()].find(q => q.r.peer === c.peer); const set = q => { q.f = c; this.wire(c, d => this.fromClient(q.id, d)); }; k ? set(k) : (this.pend ||= {})[c.peer] = c; return; }
    this.wire(c, d => { let q = [...this.conns.values()].find(x => x.r === c); if (!q) { if (d[0] !== 'hi') return; const o = d[1] || {}; if (o.v !== VER) { this.raw(c, ['no', 'Your game versions are different. Refresh both pages.']); return; } if (this.others.size >= MAX - 1) { this.raw(c, ['no', 'That party is full.']); return; } let id = 1; while (this.conns.has(id)) id++; q = { id, r: c, t: performance.now() }; this.conns.set(id, q); if (this.pend?.[c.peer]) { q.f = this.pend[c.peer]; delete this.pend[c.peer]; this.wire(q.f, m => this.fromClient(id, m)); } const name = text(o.name, 14) || 'Driver', cls = CLASSES.some(x => x.id === o.cls) ? o.cls : 'drifter'; this.addPlayer(id, name, cls); this.raw(c, ['init', { ...this.world(), you: id }]); this.cast('join', [id, name, cls], id); G.ui.toast(`${name} joined`, 'good'); G.audio.play('ding'); G.ui.party(); return; } this.fromClient(q.id, d); });
    c.on('close', () => { const q = [...this.conns.values()].find(x => x.r === c); if (q) this.gone(q.id); });
  },
  addPlayer(id, name, cls) { this.names[id] = name; this.others.get(id)?.dispose(); this.others.set(id, new Remote(id, name, cls)); G.ui.party(); },
  gone(id) { const o = this.others.get(id); if (!o) return; this.release(id); o.dispose(); this.others.delete(id); this.conns.get(id)?.f?.close(); this.conns.delete(id); const s = car.seats.indexOf(id); if (s >= 0) this.setSeat(s, null); G.ui.toast(`${o.name} left`); if (this.host) this.cast('left', id); G.ui.party(); game.checkDown?.(); },
  lost() { if (!this.on && !this.busy) return; const was = this.on; this.close(true); if (was) { G.ui.toast('The host left. The party is over.', 'bad'); G.start('menu'); } else this.say('The host closed the connection.', true); },
  close(quiet) { clearTimeout(this.jt); this.loading = false; this.queue = []; const P = this.peer; for (const o of this.others.values()) o.dispose(); this.others.clear(); this.conns.clear(); this.on = this.host = this.client = this.busy = false; this.up = null; this.peer = null; this.code = ''; this.id = 0; car.seats = [null, null, null, null]; P?.destroy(); if (!quiet) this.say(''); else this.status = ''; G.ui.party(); },
  link() { return `${location.origin}${location.pathname}?join=${this.code}`; },
  // ---- sending ----------------------------------------------------------
  /** Client to host. */ send(t, d) { if (this.up) this.raw(this.up.r, [t, d]); },
  /** Host to everyone. */ cast(t, d, except) { if (this.host) for (const q of this.conns.values()) if (q.id !== except) this.raw(q.r, [t, d]); },
  to(id, t, d) { this.raw(this.conns.get(id)?.r, [t, d]); },
  /** Something everybody else should see happen. */ share(t, d) { if (!this.on) return; this.host ? this.cast(t, d === undefined ? [0] : [0, d]) : this.send('>', [t, d]); },
  nid() { for (const x of loose.list) x.nid ||= ++this.seq; for (const e of enemies.list) e.nid ||= ++this.seq; for (const p of deck.pieces) p.nid ||= ++this.seq; deck.dirty = true; },
  // ---- full state -------------------------------------------------------
  world() { return { paint: meta.paint, lobby: G.lobby, seed: getSeed(), length: G.length, diff: G.difficulty, day: G.day, clock: r3(G.clock), storm: Math.round(game.stormS), best: G.bestS, stats: G.stats, q: game.quests, opened: [...world.opened], gone: [...world.gone], up: car.up, car: this.carState(), seats: car.seats, deck: deck.pack(), loose: loose.list.map(x => loose.pack(x)), E: enemies.list.filter(e => e.type !== 'biker').map(e => e.pack(true)), P: [...this.others.values()].map(o => [o.id, o.name, o.cls]).concat([[0, this.me(), meta.cls]]), night: game.nightOn, blood: G.bloodDay, launch: game.launch?.t }; },
  /** Host moved everyone somewhere new: lobby, new run or reload. */
  restart(fresh) { if (!this.host) return; this.nid(); for (const q of this.conns.values()) this.raw(q.r, ['init', { ...this.world(), you: q.id, fresh }]); for (const o of this.others.values()) { o.snap = true; o.held = null; } },
  carState() { return [r3(car.cx), r3(car.cz), r3(car.yaw), r3(car.ty), r3(car.steer), r3(car.vx), r3(car.vz), r2(car.throttle), r2(car.fuel), r2(car.res), r2(car.hull), (car.broken ? 1 : 0) | (car.cruise ? 2 : 0) | (car.brakeOn ? 4 : 0)]; },
  myState() { const p = player, d = !p.driving && p.on === car.deckBox, q = d ? car.deckBox.local(p.pos, new THREE.Vector3()) : p.pos; return [r2(q.x), r2(q.y), r2(q.z), r2(p.driving ? wrapPi(car.yaw + p.camYaw) : d ? wrapPi(p.yaw - car.ty) : p.yaw), r2(p.pitch), (d ? F.DECK : 0) | (p.driving ? F.CAR : 0) | (p.down ? F.DOWN : 0) | (weapons.aimK > .5 ? F.AIM : 0) | (p.sprinting ? F.RUN : 0) | (p.driving ? (p.seat || 0) * F.SEAT : 0), SLOTS.indexOf(weapons.cur), r2(p.speed || 0), Math.ceil(p.hp)]; },
  // ---- every frame ------------------------------------------------------
  update(dt) {
    if (!this.on) return; for (const o of this.others.values()) { o.update(dt); if (o.held) loose.pose(o.held, o, dt); } this.ft = (this.ft || 0) - dt; this.st = (this.st || 0) - dt; const now = performance.now();
    if (this.client) { if (this.ft <= 0) { this.ft = 1 / 18; this.raw(this.up?.f?.open ? this.up.f : this.up?.r, ['p', this.myState()]); if (player.driving && player.seat === 0) this.raw(this.up?.f?.open ? this.up.f : this.up?.r, ['c', this.carState()]); } if (now - (this.heard || now) > 15000) this.lost(); if (this.st <= 0) { this.st = 3; this.send('ping'); } return; }
    if (this.ft <= 0) { this.ft = 1 / 16; const m = ['s', { k: ++this.tick, t: [G.day, r3(G.clock), Math.round(game.stormS)], c: this.carState(), P: [[0, ...this.myState()], ...[...this.others.values()].filter(o => o.seen).map(o => [o.id, ...o.t, o.ty, o.pitch, o.flags, o.wi, o.speed, o.hp])], E: enemies.list.filter(e => !e.dead).map(e => e.pack()), u: game.ufo ? [...arr(game.ufo.m.position), game.ufo.st] : 0 }]; for (const q of this.conns.values()) this.raw(q.f?.open ? q.f : q.r, m); }
    if (deck.dirty && (this.dt = (this.dt || 0) - dt) <= 0) { this.dt = .12; deck.dirty = false; this.cast('deck', deck.pack()); }
    if (this.st <= 0) { this.st = 1; this.cast('w', { stats: G.stats, best: Math.round(G.bestS || 0), up: car.up, D: enemies.list.filter(e => e.dead && !e.held && !e.eaten && e.type !== 'biker' && e.dt > 1.2).map(e => [e.nid, ...arr(e.dl || e.pos), r2(e.dl ? e.dy : e.yaw), e.dl ? 1 : 0]), ids: enemies.list.map(e => e.nid), L: loose.list.length }); for (const q of [...this.conns.values()]) if (now - q.t > 15000) { q.r.close(); this.gone(q.id); } }
  },
  tick: 0, lastK: 0, queue: [],
  /** Replay what arrived while the new world was being built. */
  ready() { this.loading = false; this.lastK = 0; const q = this.queue; this.queue = []; for (const m of q) this.fromHost(m); },
  /** Tell everyone about a new name or class. */
  announce() { if (this.client) this.send('me', [this.me(), meta.cls]); else if (this.host) { this.names[0] = this.me(); this.cast('me', [0, this.me(), meta.cls]); } },
  // ---- messages from clients (host side) --------------------------------
  fromClient(id, [t, d]) { const o = this.others.get(id), q = this.conns.get(id); if (!o || !q) return; q.t = performance.now(); if (t === '>') { const [k, a] = d; if (!SHARED.has(k)) return; ON[k]?.(id, a); this.cast(k, [id, a], id); return; } IN[t]?.(id, d, o); },
  fromHost([t, d]) { this.heard = performance.now(); if (this.loading && t !== 'init' && t !== 's') { this.queue.push([t, d]); return; } if (SHARED.has(t)) { if (this.on) ON[t]?.(d[0], d[1]); return; } if (t === 'init' || t === 'no' || this.on) FROM[t]?.(d); },
  setSeat(s, id) { car.seats[s] = id; car.driving = car.seats[0] !== null; this.cast('seats', car.seats); },
  release(id) { const o = this.others.get(id), h = o?.held; if (!h) return; o.held = null; if (h.corpse) h.o.held = false; else h.o.by = undefined; },
};

const byE = n => enemies.list.find(e => e.nid === n), byL = n => loose.list.find(x => x.nid === n), byP = n => deck.pieces.find(p => p.nid === n), okItem = (id, n) => ITEMS[id] && n > 0 && n <= 999;
/** Requests only the host acts on. */
const IN = {
  ping() {}, p(id, d, o) { if (Array.isArray(d)) o.state(d); },
  c(id, d) { if (car.seats[0] === id && Array.isArray(d)) car.remote(d); },
  me(id, d, o) { o.name = net.names[id] = text(d?.[0], 14) || o.name; if (CLASSES.some(c => c.id === d?.[1])) { o.cls = d[1]; o.build(); } o.lk = ''; o.label(); net.cast('me', [id, o.name, o.cls], id); G.ui.party(); },
  hit(id, d) { const e = byE(d[0]); if (e) e.damage(num(d[1], 0, 400), vec(d[2]), text(d[3], 10), !!d[4]); },
  open(id, d) { const k = text(d[0], 24); if (world.opened.has(k)) return; world.mark(k); G.stats.looted++; loose.burst(rollLoot(text(d[1], 12), num(d[4], 0, .3)), vec(d[2]), num(d[3], -9, 9)); },
  drop(id, d) { if (okItem(d[0], d[1])) loose.spawn(d[0], d[1] | 0, vec(d[2]), { v: vec(d[3]).clampLength(0, 40) }); },
  pick(id, d) { const x = byL(d[0]); if (!x || x.by !== undefined && x.by !== id) return; const k = Math.min(x.n, d[1] | 0); if (k <= 0) return; net.to(id, 'got', [x.id, k]); if (x.by === id) net.release(id); if (k >= x.n) { if (x.key) world.opened.add(x.key); loose.remove(x, id); } else { x.n -= k; net.cast('ln', [x.nid, x.n]); } },
  grab(id, d, o) { const e = d[0] ? byE(d[1]) : byL(d[1]); if (!e || e.held || e.by !== undefined || e.eaten || o.held) { net.to(id, 'nope', d[1]); return; } if (d[0]) { e.held = true; e.dl = null; } else { e.by = id; e.dl = null; e.rest = false; if (e.key) world.opened.add(e.key); e.key = null; e.site = undefined; } o.held = { o: e, corpse: !!d[0] }; net.cast('hold', [id, d[0] ? 1 : 0, d[1]], id); },
  put(id, d, o) { const h = o.held; if (!h) return; net.release(id); loose.land(h, vec(d[0]), vec(d[1]).clampLength(0, 40)); net.cast('put', [id, h.corpse ? 1 : 0, h.o.nid, d[0], d[1]], id); },
  lose(id, n, o) { const h = o.held; if (!h || h.o.nid !== n) return; o.held = null; if (h.corpse) h.o.remove = true; else loose.remove(h.o); },
  pay(id, c) { for (const k in c) if (!okItem(k, c[k])) return; deck.takeShared(c); },
  build(id, d) { const [k, x, z, r] = d; if (PIECES[k] && deck.can(k, x | 0, z | 0, r & 3)) { const p = deck.add(k, x | 0, z | 0, r & 3); p.pop = 1; G.stats.built++; } else if (PIECES[k]) for (const i in PIECES[k].cost) net.to(id, 'got', [i, PIECES[k].cost[i]]); },
  unbuild(id, n) { const p = byP(n); if (p) deck.scrap(p); }, fix(id, n) { const p = byP(n); if (p) { p.hp = Math.min(p.P.hp, p.hp + 90); p.wob = 1; deck.dirty = true; } },
  door(id, n) { const p = byP(n); if (p?.P.door) { deck.swing(p); } }, collect(id, n) { const p = byP(n); if (p?.n && p.P.gives) { net.to(id, 'got', [p.P.gives, p.n]); p.n = 0; if (p.P.plant) deck.grow(p); deck.dirty = true; } },
  crate(id, d) { const p = byP(d[0]), k = d[1], n = d[2] | 0; if (!p?.store || !ITEMS[k]) return; if (n > 0) { const f = Math.min(n, game.room(k, p.store, p.P.slots)); if (f) p.store[k] = (p.store[k] || 0) + f; if (f < n) net.to(id, 'got', [k, n - f]); } else { const g = Math.min(-n, p.store[k] || 0); if (g) { p.store[k] -= g; if (!p.store[k]) delete p.store[k]; net.to(id, 'got', [k, g]); } } deck.dirty = true; },
  feed(id, d, o) { const p = byP(d[0]); if (!p?.P.spin || p.feed) { if (d[3]) net.to(id, 'got', [d[3], d[4]]); return; } if (d[3]) { if (okItem(d[3], d[4])) { const x = loose.spawn(d[3], d[4] | 0, deck.at(p).clone()); deck.feed(p, x, false); } return; } const h = o.held; if (!h || h.o.nid !== d[2]) return; o.held = null; if (!h.corpse) h.o.by = undefined; deck.feed(p, h.o, h.corpse, id); },
  sit(id, s) { if (car.seats.includes(id)) return; let k = car.seats[0] === null ? 0 : car.seats.indexOf(null); if (k < 0) return net.to(id, 'seats', car.seats); net.setSeat(k, id); }, stand(id, cr) { const k = car.seats.indexOf(id); if (k >= 0) { if (!k) car.cruise = !!cr; net.setSeat(k, null); } },
  fuel(id, n) { car.addFuel(num(n, 0, 120)); }, hull(id, n) { game.fixHull(num(n, 0, 500)); }, dmg(id, n) { car.damage(num(n, 0, 200), true); }, upg(id, k) { const u = UPGRADES.find(q => q.id === k); if (u && u.cost[car.up[k]]) game.raise(u); },
  supply(id, n) { const s = game.drops.find(q => q.nid === n); if (s) game.openSupply(s); }, sleep(id, room) { game.sleep(!!room, id); }, launch() { const s = [...world.sites.values()].find(q => q.meta.final); if (s) game.startLaunch(s); },
};
/** Events any player may announce; handled the same everywhere. */
const SHARED = new Set(['shot', 'bomb', 'prop', 'mark', 'chat', 'quest', 'rev', 'snd']);
const ON = {
  shot(id, d) { const o = net.others.get(id), w = SLOTS[d?.[0]]; if (!o) return; const m = o.muzzle(); o.rec = 1; G.audio.play(w in { crowbar: 1, axe: 1 } ? 'swing' : w, { p: m }); for (const e of (d[1] || []).slice(0, 4)) { const p = vec(e); fx.tracer(m, p, w === 'raygun' ? 0x50ffa0 : 0xffe0a0, w === 'raygun' ? 2.4 : .7, .07); fx.sparks(p, 2); } if (d[1]) fx.muzzle(m, vec(d[1][0]).sub(m).normalize(), .7); if (net.host) enemies.noise(o.pos, 46); },
  bomb(id, d) { weapons.lob(vec(d[0]), vec(d[1]).clampLength(0, 60)); }, prop(id, k) { world.dropProp(text(k, 40)); }, mark(id, k) { world.mark(text(k, 40), true); },
  chat(id, t) { G.ui.chat(net.names[id] || 'Driver', text(t, 120)); }, quest(id, k) { game.quest(text(k, 12), 99, true); }, rev(id, who) { if (who === net.id) game.revive(net.names[id]); }, snd(id, d) { G.audio.play(text(d[0], 12), { p: d[1] ? vec(d[1]) : undefined }); },
};
/** Updates from the host (client side). */
const FROM = {
  no(t) { net.busy = false; clearTimeout(net.jt); net.close(true); net.say(text(t, 90), true); },
  init(d) { clearTimeout(net.jt); if (!net.on) { net.on = net.client = true; net.busy = false; net.id = d.you; net.say(''); } const keep = new Map(net.others); for (const [id, name, cls] of d.P) { if (id === net.id) continue; const o = keep.get(id); if (o) { keep.delete(id); o.snap = true; o.held = null; if (o.cls !== cls) { o.cls = cls; o.build(); } } else net.addPlayer(id, text(name, 14), cls); } for (const [id, o] of keep) { o.dispose(); net.others.delete(id); } G.start('guest', d); },
  join([id, name, cls]) { net.addPlayer(id, text(name, 14), cls); G.ui.toast(`${text(name, 14)} joined`, 'good'); }, left(id) { net.gone(id); }, me([id, name, cls]) { const o = net.others.get(id); if (o) { o.name = net.names[id] = text(name, 14); o.cls = cls; o.build(); o.lk = ''; o.label(); G.ui.party(); } },
  s(d) { if (net.loading || d.k <= net.lastK && d.k > net.lastK - 400) return; net.lastK = d.k; const [day, clock, storm] = d.t; if (!G.lobby) { G.day = day; G.clock = Math.abs(clock - G.clock) > .01 ? clock : G.clock + (clock - G.clock) * .1; game.stormS = storm; } if (!(player.driving && player.seat === 0)) car.remote(d.c); else car.vitals(d.c); for (const [id, ...s] of d.P) if (id !== net.id) net.others.get(id)?.state(s); enemies.sync(d.E); game.syncUfo(d.u); },
  w(d) { Object.assign(G.stats, d.stats); G.bestS = d.best; for (const k in d.up) if (car.up[k] !== d.up[k]) { car.up = { ...d.up }; car.applyUpgrades(); break; } for (const c of d.D) byE(c[0])?.settleAt(c); const ids = new Set(d.ids); for (const e of enemies.list) if (!ids.has(e.nid) && !e.eaten && (e.miss = (e.miss || 0) + 1) > 1) e.remove = true; },
  die(d) { const e = byE(d[0]); if (e && !e.dead) { if (d[5]) e.pos.copy(vec(d[5])); e.die(vec(d[1]), d[2], d[3], d[4]); } }, deck(d) { deck.unpack(d); }, seats(s) { car.seats = s; car.driving = s[0] !== null; const k = s.indexOf(net.id); if (k >= 0 && !player.driving) { if (net.wantSeat) player.sitDown(k); } else if (k < 0 && player.driving) player.exit(true); else if (k >= 0) player.seat = k; },
  hurt([n, src, from]) { player.hurt(num(n, 0, 300), text(src, 12), from ? vec(from) : null); G.audio.play('bite'); },
  got([id, n]) { if (!okItem(id, n)) return; const k = game.give(id, n); if (k < n) game.drop(id, n - k, player.pos); else G.audio.play(id === 'cash' ? 'cash' : 'pickup'); game.quest('loot'); }, nope(n) { const h = loose.held; if (h?.o.nid === n) { loose.held = null; h.o.held = false; h.o.by = undefined; G.ui.weapon(); } },
  ls(d) { loose.unpack(d); }, lr(d) { const x = byL(d[0]); if (x) loose.restAt(x, d); }, lx([n, by]) { const x = byL(n); if (x) by === net.id ? loose.stow(x, true) : loose.remove(x); }, ln([n, k]) { const x = byL(n); if (x) x.n = k; },
  hold([id, c, n]) { const o = net.others.get(id), e = c ? byE(n) : byL(n); if (!o || !e) return; if (c) { e.held = true; e.dl = null; } else { e.by = id; e.dl = null; e.rest = false; } o.held = { o: e, corpse: !!c }; }, put([id, c, n, p, v]) { const o = net.others.get(id), e = c ? byE(n) : byL(n); net.release(id); if (e) loose.land({ o: e, corpse: !!c }, vec(p), vec(v)); if (o) o.held = null; },
  feed(d) { const p = byP(d[0]); if (!p || p.feed) return; const e = d[1] ? byE(d[2]) : byL(d[2]); if (!e) return; for (const o of net.others.values()) if (o.held?.o === e) o.held = null; if (loose.held?.o === e) loose.held = null; deck.chew(p, e, !!d[1], d[3]); },
  tr([n, p]) { const q = byP(n); if (q?.head) deck.zap(q, vec(p)); }, ban([h, p, c]) { G.ui.banner(text(h, 40), text(p, 90), text(c, 8)); }, toast([t, c]) { G.ui.toast(text(t, 90), text(c, 6)); }, blast(p) { fx.explode(vec(p), 1); },
  night(b) { game.nightOn = true; G.bloodDay = !!b; G.audio.play(b ? 'blood' : 'night'); }, day(n) { G.day = n; G.clock = 0; game.nightOn = false; G.bloodDay = n % 10 === 0; G.audio.play('dawn'); game.guestSave(); }, slept() { game.rested(); }, fade() { G.ui.fade(() => {}); },
  eshot([a, b, c, x, y, z, g]) { const m = new THREE.Vector3(+a || 0, +b || 0, +c || 0), e = new THREE.Vector3(+x || 0, +y || 0, +z || 0); fx.muzzle(m, e.clone().sub(m).normalize(), .7); fx.tracer(m, e, g ? 0x50ffa0 : 0xffd890, g ? 2.6 : .9, .1); fx.sparks(e, 3); G.audio.play(g ? 'raygun' : 'riflegun', { p: m }); },
  supply(d) { game.addSupply(d); }, unsupply(n) { const s = game.drops.find(q => q.nid === n); if (s) { s.done = true; s.t = 0; } }, launch(t) { game.launch = { t, st: [...world.sites.values()].find(q => q.meta.final) }; }, win(k) { game.win(k); }, over(src) { game.over(text(src, 12), true); },
};
export { F };
