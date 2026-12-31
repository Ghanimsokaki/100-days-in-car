// Physical loot: things on the floor and the platform that you pick up, carry, stow, throw, grind or sell.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, damp, R, wrapPi } from '../core/util.js';
import { resolve } from '../core/physics.js';
import { height } from '../world/path.js';
import { world } from '../world/world.js';
import { car } from '../entities/vehicle.js';
import { ITEMS, itemMesh } from './items.js';
import { M } from '../core/materials.js';
import { fx, PC } from '../core/particles.js';

const v = new THREE.Vector3(), L = new THREE.Vector3(), q = new THREE.Vector3();
export const loose = {
  list: [], held: null, hi: null, fly: [],
  /** Create loot. In co-op only the host creates; everyone else asks. */
  spawn(id, n, p, o = {}) { const N = G.net; if (N.client) { const v = o.v || { x: 0, y: 0, z: 0 }, f = x => Math.round(x * 100) / 100; N.send('drop', [id, n, [f(p.x), f(p.y), f(p.z)], [f(v.x), f(v.y), f(v.z)]]); return null; } const x = this.make(id, n, p, o); if (N.host) { x.nid = ++N.seq; N.cast('ls', this.pack(x)); } return x; },
  pack(x) { const f = v => Math.round(v * 100) / 100, q = x.dl || x.pos; return [x.nid, x.id, x.n, f(q.x), f(q.y), f(q.z), f(x.v.x), f(x.v.y), f(x.v.z), f(x.dl ? x.dy : x.m.rotation.y), x.dl ? 2 : x.rest ? 1 : 0]; },
  unpack(a) { if (!ITEMS[a[1]] || this.list.some(x => x.nid === a[0])) return; const p = new THREE.Vector3(a[3], a[4], a[5]), x = this.make(a[1], a[2], a[10] === 2 ? car.deckBox.world(p, new THREE.Vector3()) : p, { v: new THREE.Vector3(a[6], a[7], a[8]), ry: a[9], ...(a[10] === 2 ? { dl: p, dy: a[9] } : {}) }); x.nid = a[0]; if (a[10]) x.rest = true; return x; },
  restAt(x, a) { x.rest = true; x.by = undefined; if (a[1]) { x.dl = new THREE.Vector3(a[2], a[3], a[4]); x.dy = a[5]; } else { x.dl = null; x.pos.set(a[2], a[3], a[4]); x.m.rotation.y = a[5]; } },
  make(id, n, p, o = {}) { const m = itemMesh(id), I = ITEMS[id]; m.scale.setScalar(I.bulky ? 1 : I.gun ? .85 : .62); m.position.copy(p); m.rotation.y = o.ry ?? R() * 6.28; G.scene.add(m); const x = { id, n, m, pos: m.position, v: o.v || new THREE.Vector3(), rest: false, t: 0, key: o.key, site: o.site, h: I.bulky ? .3 : .14, auto: I.pouch && !I.gun, still: 0 }; if (o.dl) { x.dl = o.dl; x.rest = true; x.dy = o.dy || 0; } this.list.push(x); if (this.list.length > 170) { const k = this.list.findIndex(i => !i.dl && i !== this.held?.o); if (k >= 0) this.remove(this.list[k]); } return x; },
  /** Throw several stacks out of a point, fanned around `dir`. */
  burst(loot, p, dir, o = {}) { const K = Object.keys(loot); K.forEach((id, i) => { const a = dir + (i - (K.length - 1) / 2) * .7 + (R() - .5) * .3, sp = R.range(1.3, 2.1); this.spawn(id, loot[id], v.copy(p).clone(), { v: new THREE.Vector3(Math.sin(a) * sp, R.range(2, 2.8), Math.cos(a) * sp), ...o }); }); return K.length; },
  remove(x, by) { if (G.net.host && x.nid && !this.wiping) G.net.cast('lx', [x.nid, by ?? -1]); G.scene.remove(x.m); const i = this.list.indexOf(x); if (i >= 0) this.list.splice(i, 1); if (this.held?.o === x) this.held = null; if (this.hi === x) this.hi = null; },
  clear() { this.wiping = true; for (const x of [...this.list]) this.remove(x); this.wiping = false; for (const f of this.fly) G.scene.remove(f.m); this.fly = []; if (this.held) this.held = null; },
  dropSite(i) { for (const x of [...this.list]) if (x.site === i && !x.dl && x !== this.held?.o) this.remove(x); },
  /** Animate a picked-up item flying into the backpack. */
  stow(x, granted) { if (G.net.host && !granted && x.nid) G.net.cast('lx', [x.nid, -1]); if (x.key) world.opened.add(x.key); const i = this.list.indexOf(x); if (i >= 0) this.list.splice(i, 1); if (this.held?.o === x) this.held = null; if (this.hi === x) { x.m.material = M.item; this.hi = null; } this.fly.push({ m: x.m, t: 0, p: x.pos.clone(), s: x.m.scale.x }); },
  highlight(x) { if (this.hi === x) return; if (this.hi) this.hi.m.material = M.item; this.hi = x; if (x) x.m.material = M.itemHi; },
  onDeck() { return this.list.filter(x => x.dl); },
  // ---- hands -----------------------------------------------------------
  grab(o, corpse) { if (o.held || o.by !== undefined) return; if (this.held) this.drop(); this.held = { o, corpse }; const N = G.net; if (N.client) N.send('grab', [corpse ? 1 : 0, o.nid]); else N.cast('hold', [0, corpse ? 1 : 0, o.nid]); if (!corpse) o.by = N.id; if (corpse) { o.held = true; o.dl = null; o.root.rotation.z = 0; } else { o.dl = null; o.rest = false; if (o.key) world.opened.add(o.key); o.key = null; o.site = undefined; } G.audio.play(corpse ? 'thud' : 'equip'); G.ui.weapon(); },
  drop(power = 0) {
    const h = this.held; if (!h) return; this.held = null; const P = G.player, cp = Math.cos(P.pitch), d = v.set(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp), sp = power ? (h.corpse ? 4.5 : 8) : .8, V = h.o.vel || h.o.v; const mv = P.on === car.deckBox ? [car.vx, car.vz] : [P.vel.x * .6, P.vel.z * .6]; V.set(d.x * sp + mv[0], (power ? 2.6 + d.y * sp : .4), d.z * sp + mv[1]); const f3 = q => [q.x, q.y, q.z].map(n => Math.round(n * 100) / 100), m_ = [f3(h.o.pos), f3(V)]; if (G.net.client) G.net.send('put', m_); else G.net.cast('put', [0, h.corpse ? 1 : 0, h.o.nid, ...m_]); this.land(h, h.o.pos, V); if (power) G.audio.play('swing'); else G.audio.play('thud', { v: .6 }); G.ui.weapon(); },
  /** Let go of something at a point with a velocity. */
  land(h, p, v) { const o = h.o; o.pos.copy(p); (o.vel || o.v).copy(v); o.by = undefined; if (h.corpse) { o.held = false; o.dl = null; o.dt = 1; o.spin = 0; o.settle = 0; } else { o.dl = null; o.rest = false; o.still = 0; o.t = 0; } },
  carry(dt) { if (this.held) this.pose(this.held, G.player, dt); },
  /** Hold a thing in front of any player, local or remote. */
  pose(h, P, dt) {
    const fx_ = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), k = 1 - Math.exp(-dt * 18);
    if (h.corpse) { const e = h.o, y = P.yaw - Math.PI / 2, S = e.scale; const up = clamp(.72 + P.pitch * .7, .35, 1.25); q.set(P.pos.x + fx_ * 1.05 + Math.cos(P.yaw) * -.82 * S, P.pos.y + up + Math.sin(P.bob) * .03 * P.bobK, P.pos.z + fz * 1.05 - Math.sin(P.yaw) * -.82 * S); if (e.pos.distanceTo(q) > 3) e.pos.copy(q); else e.pos.lerp(q, P.on === car.deckBox && Math.abs(car.v) > 1 ? 1 : k); e.yaw = y; e.root.position.copy(e.pos); e.root.rotation.set(e.T?.dog ? 0 : -Math.PI / 2, y, e.T?.dog ? 1.4 : 0); return; }
    const I = ITEMS[h.o.id], dist = I.bulky ? 1.15 : .85, p = P.pitch, cp = Math.cos(p); q.set(P.pos.x + fx_ * cp * dist, P.pos.y + 1.64 + Math.sin(p) * dist - (I.bulky ? .72 : .34), P.pos.z + fz * cp * dist); if (h.o.pos.distanceTo(q) > 3 || (P.on === car.deckBox && Math.abs(car.v) > 1)) h.o.pos.copy(q); else h.o.pos.lerp(q, k); h.o.m.rotation.set(0, P.yaw + (I.bulky ? 0 : .5), 0);
  },
  update(dt) {
    const P = G.player.driving ? car.root.position : G.player.pos;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const x = this.list[i], p = x.pos; x.t += dt; if (this.held?.o === x || x.by !== undefined) continue;
      if (x.dl) { car.deckBox.world(L.copy(x.dl), p); x.m.rotation.y = car.ty + x.dy; }
      else if (!x.rest) {
        x.v.y -= 15 * dt; p.x += x.v.x * dt; p.z += x.v.z * dt; const fall = Math.min(.5, Math.max(0, -x.v.y) * dt * 1.6), r = resolve(p, .15, x.h, .24 + fall); if (r.hit) { x.v.x *= .3; x.v.z *= .3; } p.y += x.v.y * dt; const g = r.ground + .02;
        if (p.y <= g) { p.y = g; if (x.v.y < -2.5) { G.audio.play('impact', { p, v: .5 }); x.v.y *= -.28; } else x.v.y = 0; const on = r.on === car.deckBox, bx = on ? car.vx : 0, bz = on ? car.vz : 0, f = Math.exp(-9 * dt); x.v.x = bx + (x.v.x - bx) * f; x.v.z = bz + (x.v.z - bz) * f; x.still += dt; if (x.still > .3) { x.rest = true; if (on) { x.dl = car.deckBox.local(p, new THREE.Vector3()); x.dy = wrapPi(x.m.rotation.y - car.ty); } if (G.net.host) { const f = v => Math.round(v * 100) / 100, q = x.dl || p; G.net.cast('lr', [x.nid, x.dl ? 1 : 0, f(q.x), f(q.y), f(q.z), f(x.dl ? x.dy : x.m.rotation.y)]); } } }
        x.m.rotation.y += Math.hypot(x.v.x, x.v.z) * dt * .6;
      }
      const dx = P.x - p.x, dz = P.z - p.z, d2 = dx * dx + dz * dz; if (!x.dl && d2 > 90000 && !G.net.client) { this.remove(x); continue; }
      if (x.auto && x.t > .5 && d2 < (G.player.driving ? 9 : 2.6) && Math.abs(P.y - p.y) < 1.9 && !G.lobby && !G.player.down) { if (G.net.client) { if (!(x.ask > x.t)) { x.ask = x.t + 1; G.net.send('pick', [x.nid, x.n]); } continue; } if (G.game.give(x.id, x.n)) { G.audio.play(x.id === 'cash' ? 'cash' : 'pickup'); this.stow(x); continue; } }
      if (d2 < 900 && !x.dl && R() < dt * .8) fx.gl.add({ x: p.x + (R() - .5) * .3, y: p.y + .2, z: p.z + (R() - .5) * .3, vy: .5, s0: .045, s1: .015, life: .9, c: PC.loot });
    }
    for (let i = this.fly.length - 1; i >= 0; i--) { const f = this.fly[i], c = G.camera; f.t += dt * 3.4; if (f.t >= 1) { G.scene.remove(f.m); this.fly.splice(i, 1); continue; } const k = f.t * f.t; q.set(.32, -.42, -.55).applyMatrix4(c.matrixWorld); f.m.position.copy(f.p).lerp(q, k); f.m.scale.setScalar(f.s * (1 - k * .8)); f.m.rotation.y += dt * 7; }
  },
  save() { return this.onDeck().map(x => [x.id, x.n, +x.dl.x.toFixed(2), +x.dl.y.toFixed(2), +x.dl.z.toFixed(2), +x.dy.toFixed(2)]); },
  load(a) { for (const [id, n, x, y, z, dy] of a || []) if (ITEMS[id]) this.spawn(id, n, car.deckBox.world(q.set(x, y, z), new THREE.Vector3()), { dl: new THREE.Vector3(x, y, z), dy }); },
};
