// The wooden platform as a base: placing, removing, damaging and running everything built on it.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { M } from '../core/materials.js';
import { clamp, damp, dampAngle, wrapPi, R } from '../core/util.js';
import { raycast, clear } from '../core/physics.js';
import { PIECES, ORDER, pieceProto, growthProto } from './pieces.js';
import { CELL, DECK_Y } from '../entities/vehicleModel.js';
import { car } from '../entities/vehicle.js';
import { fx, PC } from '../core/particles.js';
import { world } from '../world/world.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), D = new THREE.Vector3();
const NOSTILL = id => id === 'still' ? 'grinder' : id;
export const deck = {
  pieces: [], on: false, sel: 'wall', rot: 0, ghost: null, hover: null, valid: false,
  init() { car.onDeck = () => this.relayout(); this.relayout(); },
  get dims() { return [car.t.cx, car.t.cz]; },
  center(cx, cz) { const [a, b] = this.dims; return [(cx + .5 - a / 2) * CELL, (cz + .5 - b / 2) * CELL]; },
  xf(id, cx, cz, rot) { const P = PIECES[id], a = rot * Math.PI / 2; let [x, z] = this.center(cx, cz); if (P.kind === 'edge') { x += Math.sin(a) * CELL / 2; z += Math.cos(a) * CELL / 2; } else if (P.size) { x += Math.sin(a) * CELL * (P.size[1] - 1) / 2; z += Math.cos(a) * CELL * (P.size[1] - 1) / 2; } return [x, z, a]; },
  cells(id, cx, cz, rot) { const n = PIECES[id].size?.[1] || 1, a = rot * Math.PI / 2, o = []; for (let i = 0; i < n; i++) o.push([cx + Math.round(Math.sin(a)) * i, cz + Math.round(Math.cos(a)) * i]); return o; },
  key(id, cx, cz, rot) { const P = PIECES[id]; if (P.kind === 'edge') { const [x, z] = this.xf(id, cx, cz, rot); return 'e' + Math.round(x * 20) + ',' + Math.round(z * 20); } return null; },
  can(id, cx, cz, rot) {
    const [a, b] = this.dims, P = PIECES[id]; for (const [x, z] of this.cells(id, cx, cz, rot)) if (x < 0 || z < 0 || x >= a || z >= b) return false;
    if (P.kind === 'edge') { const k = this.key(id, cx, cz, rot); return !this.pieces.some(p => p.P.kind === 'edge' && this.key(p.id, p.cx, p.cz, p.rot) === k); }
    const mine = this.cells(id, cx, cz, rot).map(String); return !this.pieces.some(p => p.P.kind === P.kind && this.cells(p.id, p.cx, p.cz, p.rot).some(c => mine.includes(String(c))));
  },
  add(id, cx, cz, rot, o = {}) {
    const P = PIECES[id], g = pieceProto(id).group(), p = { id, P, cx, cz, rot, nid: o.nid || (G.net?.host ? ++G.net.seq : 0), hp: o.hp ?? P.hp, g, t: o.t || 0, n: o.n || 0, open: false, wob: 0, cd: 0 }; if (P.slots) p.store = { ...(o.store || {}) }; if (P.spin) { p.spin = new THREE.Group(); p.spin.position.y = .83; for (const z of [-.13, .13]) { const r = pieceProto(id, 'spin').group(); r.position.z = z; p.spin.add(r); } } g.userData.piece = p; const [x, z, a] = this.xf(id, cx, cz, rot); g.position.set(x, DECK_Y, z); g.rotation.y = a;
    if (P.leaf) { p.leaf = pieceProto(id, 'leaf').group(); g.add(p.leaf); p.leaf.position.x = 0; } if (P.head) { p.head = new THREE.Group(); p.head.add(pieceProto(id, 'head').group()); p.head.position.y = .9; g.add(p.head); } if (P.plant) this.grow(p);
    if (p.spin) g.add(p.spin); if (P.light) { p.light = { c: P.light[3], i: P.light[4], r: P.light[5], x: 0, y: 0, z: 0, fire: !!P.fire }; world.extraLights.push(p.light); }
    car.t.root.add(g); this.pieces.push(p); this.rebuild(); return p;
  },
  grow(p) { if (p.crop) p.g.remove(p.crop); const st = p.n > 0 ? 3 : clamp(Math.floor(p.t / p.P.every * 3), 0, 2); p.st = st; p.crop = growthProto(st).group(); p.g.add(p.crop); },
  remove(p, fxOn) { car.t.root.remove(p.g); this.pieces.splice(this.pieces.indexOf(p), 1); if (p.feed) this.eat(p); if (p.store && !G.net.client && !this.wiping) { p.g.getWorldPosition(v); v.y += .6; for (const k in p.store) G.loose.spawn(k, p.store[k], v.clone(), { v: new THREE.Vector3((R() - .5) * 2, 2, (R() - .5) * 2) }); } if (p.light) world.extraLights.splice(world.extraLights.indexOf(p.light), 1); if (fxOn) { p.g.getWorldPosition(v); v.y += .8; fx.debris(v, p.P.cost.scrap > 3 ? 0x8a857a : 0xa87a4e, 14, 5, .2); fx.puff(v, { n: 5, s1: 2 }); G.audio?.play('break', { p: v }); } this.rebuild(); },
  clear() { this.wiping = true; for (const p of [...this.pieces]) this.remove(p); this.wiping = false; },
  // ---- co-op ------------------------------------------------------------
  pack() { return this.pieces.map(p => [p.nid, p.id, p.cx, p.cz, p.rot, Math.round(p.hp), p.open ? 1 : 0, p.n, Math.round(p.t), p.store || 0]); },
  /** Client side: make the platform match the host's list. */
  unpack(L) { const seen = new Set(); for (const a of L) { const [nid, id, cx, cz, rot, hp, open, n, t, store] = a; if (!PIECES[id]) continue; seen.add(nid); let p = this.pieces.find(q => q.nid === nid); if (!p) { p = this.add(id, cx, cz, rot, { nid, hp, n, t, store: store || {} }); p.pop = 1; } if (hp < p.hp) p.wob = 1; p.hp = hp; if (p.open !== !!open) { p.open = !!open; if (p.box) p.box.off = p.open; } if (p.n !== n || p.P.plant) { p.n = n; p.t = t; if (p.P.plant) this.grow(p); } if (p.store) { for (const k in p.store) delete p.store[k]; for (const k in store) if (G.items[k]) p.store[k] = store[k]; } } for (const p of [...this.pieces]) if (!seen.has(p.nid)) this.remove(p, G.mode === 'play'); G.ui.crateChanged(); },
  /** Spend from crates and loose goods on the platform. */
  takeShared(c) { for (const k in c) { let n = c[k]; for (const p of this.stores()) { if (!n) break; const t = Math.min(n, p.store[k] || 0); if (t) { p.store[k] -= t; n -= t; if (!p.store[k]) delete p.store[k]; } } for (const x of [...G.loose.list]) { if (!n) break; if (x.dl && x.id === k && x.by === undefined) { const t = Math.min(n, x.n); x.n -= t; n -= t; if (!x.n) G.loose.remove(x); else G.net.cast('ln', [x.nid, x.n]); } } } this.dirty = true; },
  swing(p) { if (G.net.client) { G.net.send('door', p.nid); G.audio.play('door'); return; } p.open = !p.open; p.box.off = p.open; this.dirty = true; G.audio.play('door', { p: this.at(p, v) }); },
  /** Take a piece apart and leave most of its materials on the deck. */
  scrap(p) { if (G.net.client) { G.net.send('unbuild', p.nid); return; } const k = p.hp / p.P.hp * .75; for (const c in p.P.cost) { const n = Math.ceil(p.P.cost[c] * k); if (n) { this.at(p, v); G.loose.spawn(c, n, v.clone(), { v: new THREE.Vector3((R() - .5) * 1.4, 2, (R() - .5) * 1.4) }); } } this.remove(p, true); },
  relayout() { for (const p of this.pieces) { const [x, z] = this.xf(p.id, p.cx, p.cz, p.rot); p.g.position.set(x, DECK_Y, z); if (p.g.parent !== car.t.root) car.t.root.add(p.g); } this.rebuild(); },
  rebuild() {
    this.dirty = true;
    const T = car.t, W = T.W / 2, L = T.L / 2, b = [{ x0: -W, x1: W, y0: .5, y1: DECK_Y, z0: -L, z1: L, tag: 'floor' }], st = (x0, x1, y1, z0, z1) => b.push({ x0, x1, y0: 0, y1, z0, z1, tag: 'step' }); for (const s of [-1, 1]) for (const [y, o] of [[.33, .2], [.61, .08]]) st(Math.min(s * W, s * (W + o + .12)), Math.max(s * W, s * (W + o + .12)), y, T.L * .3 - .4, T.L * .3 + .4); st(-.45, .45, .33, L, L + .38); st(-.45, .45, .61, L, L + .24);
    this.weight = 0;
    for (const p of this.pieces) {
      const P = p.P, [x, z, a] = this.xf(p.id, p.cx, p.cz, p.rot), sw = Math.abs(Math.sin(a)) > .5, add = (w, d, y0, y1, tag) => { const hw = (sw ? d : w) / 2, hd = (sw ? w : d) / 2, q = { x0: x - hw, x1: x + hw, y0: DECK_Y + y0, y1: DECK_Y + y1, z0: z - hd, z1: z + hd, tag, piece: p }; b.push(q); return q; };
      if (P.kind === 'edge') { if (P.slot) { add(CELL, .12, 0, P.slot[0]); add(CELL, .12, P.slot[1], P.h); } else { const q = add(CELL, .12, 0, P.h); if (P.door) { p.box = q; q.off = p.open; } } } else if (P.kind === 'roof') add(CELL, CELL, 2.2, 2.28, 'roof'); else add(P.box[0], P.box[2], 0, P.box[1]);
      this.weight += (P.cost.wood || 0) + (P.cost.scrap || 0) * 2;
    }
    car.deckBox.boxes = b; car.deckBox.bound(); car.weight = this.weight;
  },
  has(id) { return this.pieces.some(p => p.id === id); },
  hurt(p, n, from) { if (G.net.client) return; this.dirty = true; p.hp -= n; p.wob = 1; if (p.P.spike && from?.damage) from.damage(26, null, 'spike'); if (p.hp <= 0) this.remove(p, true); else { p.g.getWorldPosition(v); v.y += 1; if (R() < .6) fx.debris(v, 0x9a7048, 3, 3, .1); } },
  /** World position of a piece's middle. */
  at(p, o = w) { p.g.getWorldPosition(o); o.y += (p.P.h || 1) * .5; return o; },
  // ---- build mode -------------------------------------------------------
  toggle(f) { const near = Math.hypot(G.player.pos.x - car.tx, G.player.pos.z - car.tz) < 13; f ??= !this.on; if (f && !near) { G.ui.toast('Stand by the platform to build.', 'bad'); return; } if (f && G.player.driving) return; this.on = f; if (!f && this.ghost) this.ghost.visible = false; this.setSel(this.sel); G.ui.build(f); G.audio.play('ui'); },
  setSel(id) { this.sel = id; if (this.ghost) this.ghost.parent?.remove(this.ghost); this.ghost = pieceProto(id).group(); this.ghost.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); this.ghost.visible = false; car.t.root.add(this.ghost); },
  aim() {
    const cam = G.camera, T = car.t.root; T.updateMatrixWorld(); v.copy(cam.position); T.worldToLocal(v); cam.getWorldDirection(D); w.copy(cam.position).add(D); T.worldToLocal(w).sub(v);
    // point at an existing piece?
    const h = raycast(cam.position, D, 7, { terrain: false }); this.hover = h?.box?.piece || null;
    if (Math.abs(w.y) < 1e-4) return null; let t = (DECK_Y - v.y) / w.y; if (t < 0 || t > 9) { t = 3; } const x = v.x + w.x * t, z = v.z + w.z * t, [a, b] = this.dims, fx_ = x / CELL + a / 2, fz = z / CELL + b / 2, cx = Math.floor(fx_), cz = Math.floor(fz); if (cx < -1 || cz < -1 || cx > a || cz > b) return null; const qx = clamp(cx, 0, a - 1), qz = clamp(cz, 0, b - 1); let rot = this.rot; if (PIECES[this.sel].kind === 'edge') { const dx = fx_ - qx - .5, dz = fz - qz - .5; rot = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2; } return [qx, qz, rot];
  },
  updateBuild(dt, inp) {
    if (!this.on) return; if (Math.hypot(G.player.pos.x - car.tx, G.player.pos.z - car.tz) > 15) { this.toggle(false); return; }
    const a = this.aim(), g = this.ghost, P = PIECES[this.sel]; g.visible = !!a; if (inp.hit('KeyR')) { this.rot = (this.rot + 1) & 3; G.audio.play('tick'); } if (inp.wheel) { const i = (ORDER.indexOf(this.sel) + inp.wheel + ORDER.length) % ORDER.length; this.setSel(ORDER[i]); G.ui.build(true); G.audio.play('tick'); return; }
    if (a) { const [cx, cz, rot] = a, [x, z, r] = this.xf(this.sel, cx, cz, rot); g.position.set(x, DECK_Y + .005, z); g.rotation.y = r; const free = this.can(this.sel, cx, cz, rot), pay = G.game.canPay(P.cost); this.valid = free && pay; const mt = this.valid ? M.ghostOk : M.ghostNo; g.traverse(o => { if (o.isMesh) o.material = mt; });
      if (inp.hit('Fire')) { if (this.valid) { G.game.pay(P.cost); if (G.net.client) { G.net.send('build', [this.sel, cx, cz, rot]); g.getWorldPosition(v); } else { const p = this.add(this.sel, cx, cz, rot); p.pop = 1; G.stats.built++; this.at(p, v); } G.audio.play('build'); fx.puff(v, { n: 5, s0: .2, s1: 1.1, life: .6, a: .35 }); G.game.quest('build'); G.ui.build(true); } else { G.audio.play('deny'); G.ui.toast(!pay ? 'Not enough materials.' : 'No room there.', 'bad'); } } }
    if (this.hover && inp.hit('KeyX')) { this.scrap(this.hover); G.ui.build(true); }
    if (this.hover && inp.hit('KeyF') && this.hover.hp < this.hover.P.hp) { if (G.game.canPay({ wood: 1 })) { G.game.pay({ wood: 1 }); if (G.net.client) G.net.send('fix', this.hover.nid); else this.hover.hp = Math.min(this.hover.P.hp, this.hover.hp + 90); this.dirty = true; this.hover.wob = 1; G.audio.play('build'); } else G.ui.toast('Repairs take 1 wood.', 'bad'); }
  },
  // ---- machines ---------------------------------------------------------
  update(dt) {
    for (const p of this.pieces) {
      const P = p.P, g = p.g; if (p.pop > 0) { p.pop = Math.max(0, p.pop - dt * 4.5); const k = 1 - p.pop; g.scale.set(1, k < .7 ? k / .7 * 1.12 : 1.12 - (k - .7) / .3 * .12, 1); } if (p.wob > 0) { p.wob = Math.max(0, p.wob - dt * 4); g.rotation.z = Math.sin(p.wob * 22) * .05 * p.wob; }
      if (p.leaf) p.leaf.rotation.y = damp(p.leaf.rotation.y, p.open ? 1.75 : 0, 9, dt); if (p.leaf) p.leaf.position.x = 0;
      if (p.light) { g.localToWorld(v.set(P.light[0], P.light[1], P.light[2])); p.light.x = v.x; p.light.y = v.y; p.light.z = v.z; } if (P.fire && g.getWorldPosition(v).distanceToSquared(G.camera.position) < 2500) { g.localToWorld(v.set(...P.fire)); fx.fire(v, .55, dt); }
      if (P.every && p.n < P.max) { p.t += dt * (P.plant ? 1 : .5 + G.night * .9); if (p.t >= P.every) { if (G.net.client) p.t = P.every; else { p.t = 0; p.n = P.plant ? P.max : p.n + 1; this.dirty = true; } } if (P.plant) { const st = p.n > 0 ? 3 : clamp(Math.floor(p.t / P.every * 3), 0, 2); if (st !== p.st) this.grow(p); } }
      if (p.busy > 0) { p.busy -= dt; g.localToWorld(v.set(-.16, 1.05, 0)); if (R() < dt * 9) fx.puff(v, { c: PC.steam, s0: .08, s1: .7, life: 1.2, a: .3, vy: 1 }); if (p.busy <= 0) p.n = 1; }
      if (p.spin) this.grind(p, dt);
      if (P.turret && !G.net.client) this.turret(p, dt);
    }
  },
  /** Turret fire as seen by other players. */
  zap(p, t) { p.head.getWorldPosition(v); p.head.rotation.order = 'YXZ'; p.head.rotation.y = Math.atan2(-(t.x - v.x), -(t.z - v.z)) - car.ty - p.g.rotation.y; p.head.localToWorld(D.set(.05, .1, -.66)); fx.muzzle(D, w.copy(t).sub(D).normalize(), .5); fx.tracer(D.clone(), t, 0xffc060, .8); G.audio.play('turret', { p: D }); },
  turret(p, dt) {
    p.cd -= dt; p.head.getWorldPosition(v); let best = null, bd = 28 * 28; if ((p.scan = (p.scan || 0) - dt) <= 0) { p.scan = .3; for (const e of G.enemies.list) { if (e.dead) continue; const d = e.pos.distanceToSquared(v); if (d < bd && clear(v, e.chest(w), car.deckBox)) { bd = d; best = e; } } p.tgt = best; } const e = p.tgt;
    if (e && !e.dead) { e.chest(w); const a = Math.atan2(-(w.x - v.x), -(w.z - v.z)) - car.ty - p.g.rotation.y, d = Math.hypot(w.x - v.x, w.z - v.z), pt = Math.atan2(w.y - v.y - .1, d); p.head.rotation.order = 'YXZ'; p.head.rotation.y = dampAngle(p.head.rotation.y, a, 9, dt); p.head.rotation.x = damp(p.head.rotation.x, pt, 9, dt); if (p.cd <= 0 && Math.abs(wrapPi(a - p.head.rotation.y)) < .12) { if ((p.am || 0) <= 0) { if (G.game.count('pistol') > 0) { G.game.take('pistol', 1); p.am = 4; } else { p.cd = 1; if (!p.warn) { p.warn = true; G.ui.toast('Turret is out of .45 rounds.', 'bad'); } return; } } p.warn = false; p.am--; p.cd = .15; p.head.localToWorld(D.set(p.am & 1 ? .055 : -.055, .1, -.66)); const dir = w.clone().sub(D).normalize(); fx.muzzle(D, dir, .5); fx.tracer(D, w, 0xffc060, .8); G.net.cast('tr', [p.nid, [+w.x.toFixed(1), +w.y.toFixed(1), +w.z.toFixed(1)]]); G.audio.play('turret', { p: D }); if (R() < .82) { e.damage(17, dir, 'turret'); fx.blood(w, dir, 3, e.goo); } } }
    else { p.head.rotation.y += Math.sin(performance.now() * .0007 + p.cx) * dt * .5; p.head.rotation.x = damp(p.head.rotation.x, 0, 3, dt); }
  },
  // ---- grinder ----------------------------------------------------------
  /** Litres an item or body is worth. */
  burn(o, corpse) { return corpse ? Math.round(o.fuel * G.mods.grind) : Math.round((G.items[o.id].burn || 0) * o.n * 10) / 10; },
  feed(p, o, corpse, by) { const N = G.net; if (p.feed) { G.ui.toast('The grinder is busy.', 'bad'); return false; } const L_ = this.burn(o, corpse); if (!L_) { G.ui.toast('That will not burn.', 'bad'); G.audio.play('deny'); return false; } if (N.client) { const h = G.loose.held; N.send('feed', [p.nid, corpse ? 1 : 0, o.nid]); if (h?.o === o) G.loose.held = null; if (corpse) G.game.quest('grind'); G.ui.weapon(); return true; }
    if (G.loose.held?.o === o) G.loose.held = null; N.cast('feed', [p.nid, corpse ? 1 : 0, o.nid, L_]); this.chew(p, o, corpse, L_); if (corpse) { G.stats.ground = (G.stats.ground || 0) + 1; if (!by) G.game.quest('grind'); } G.ui.weapon(); return true; },
  /** Start the grinder on something; everybody sees this part. */
  chew(p, o, corpse, L_) { if (corpse) { o.eaten = true; o.held = false; o.dl = null; } else { const i = G.loose.list.indexOf(o); if (i >= 0) G.loose.list.splice(i, 1); o.by = undefined; if (o.key) world.opened.add(o.key); } p.feed = { o, corpse, t: 0, d: corpse ? 1.5 : .7, L: L_ }; G.audio.play('grind', { p: this.at(p, v) }); },
  eat(p) { const f = p.feed; p.feed = null; if (f.corpse) f.o.remove = true; else G.scene.remove(f.o.m); },
  grind(p, dt) {
    const f = p.feed; p.rpm = damp(p.rpm || 0, f ? 1 : car.fuel > 0 && (car.driving || car.cruise) ? .06 : 0, 4, dt); p.spin.children.forEach((m, i) => { m.rotation.x += (i ? -1 : 1) * p.rpm * dt * 13; }); if (!f) return; f.t += dt; const k = clamp(f.t / f.d), top = p.g.localToWorld(v.set(0, 1.15, 0));
    if (f.corpse) { const e = f.o, S = e.scale, y = car.ty + p.g.rotation.y + Math.PI / 2, H = (e.T.dog ? 1 : 1.8) * S; e.pos.set(top.x, top.y + H * (1 - k) - (e.T.dog ? 0 : 0) , top.z); e.root.position.copy(e.pos); e.root.rotation.set(Math.PI, y, 0); e.root.scale.set(S * (1 - k * .15), S, S * (1 - k * .15)); if (e.T.dog) { e.root.rotation.set(0, y, 0); e.root.position.y = top.y - k * .9; } } else { const m = f.o.m; m.position.set(top.x, top.y + .1 - k * .5, top.z); m.rotation.y += dt * 9; m.scale.setScalar(.62 * (1 - k * .7)); }
    p.wob = Math.max(p.wob, .25); const c = f.corpse ? f.o.goo : PC.dust; if (R() < dt * (f.corpse ? 42 : 14)) { w.set(top.x + (R() - .5) * .4, top.y - .1, top.z + (R() - .5) * .4); fx.blood(w, D.set((R() - .5) * 1.2, 1, (R() - .5) * 1.2), f.corpse ? 3 : 1, c); } if (R() < dt * 12) { p.g.localToWorld(w.set(.5, 1.4, -.2)); fx.puff(w, { c: PC.dark, s0: .1, s1: .9, life: 1.2, a: .4, vy: 1.6 }); } if (top.distanceTo(G.camera.position) < 7) G.shake = Math.max(G.shake, .06); if (!G.net.client) car.addFuel(f.L * dt / f.d); if (k >= 1) { this.eat(p); G.ui.toast(`+${f.L} L of fuel`, 'good'); G.audio.play('ding'); }
  },
  // ---- shared stores ----------------------------------------------------
  get nearDeck() { return Math.hypot(G.player.pos.x - car.tx, G.player.pos.z - car.tz) < 15 || Math.hypot(G.player.pos.x - car.cx, G.player.pos.z - car.cz) < 5; },
  stores() { return this.pieces.filter(p => p.store); },
  sheltered(pos) { car.deckBox.local(pos, v); return this.pieces.some(p => { if (p.P.kind !== 'roof') return false; const [x, z] = this.xf(p.id, p.cx, p.cz, 0); return Math.abs(x - v.x) < .7 && Math.abs(z - v.z) < .7; }); },
  save() { return this.pieces.map(p => [p.id, p.cx, p.cz, p.rot, Math.round(p.hp), Math.round(p.t), p.n, p.store || 0]); },
  load(a) { this.clear(); for (const [i, x, z, r, hp, t, n, store] of a) { const id = NOSTILL(i); if (PIECES[id]) this.add(id, x, z, r, { hp, t, n, store: store || {} }); } },
};
