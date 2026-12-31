// The dead, the desperate and the visitors: AI, combat, roadkill, hordes and raider bikes.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, damp, dampAngle, wrapPi, lerp, R, smooth } from '../core/util.js';
import { resolve, raycast, clear } from '../core/physics.js';
import { height, roadX, roadYaw, lateral, biomeIndex, onPad } from '../world/path.js';
import { world } from '../world/world.js';
import { Humanoid, Coyote } from './humanoid.js';
import { buildBike, DECK_Y } from './vehicleModel.js';
import { Builder } from '../core/geo.js';
import { gunParts } from './gunModels.js';
import { car } from './vehicle.js';
import { fx, PC } from '../core/particles.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), L = new THREE.Vector3(), q = new THREE.Vector3();
export const FUEL = { walker: 6, runner: 5, soldier: 8, hazmat: 8, brute: 24, coyote: 3, bandit: 7, alien: 16 }, BOUNTY = { bandit: 35, alien: 60, brute: 45 }, BODY = { walker: 'Walker', runner: 'Runner', soldier: 'Dead soldier', hazmat: 'Hazmat body', brute: 'Brute', coyote: 'Coyote', bandit: 'Bandit', alien: 'Alien' };
export const TYPES = {
  walker: { looks: ['trucker', 'drifter', 'waitress', 'worker'], hp: 80, speed: [1.1, 2.2], dmg: 9, score: 1 },
  runner: { looks: ['drifter', 'trucker', 'waitress'], hp: 60, speed: [4.6, 6], dmg: 8, score: 2 },
  soldier: { looks: ['soldier'], hp: 150, speed: [1.8, 3], dmg: 12, score: 2 },
  hazmat: { looks: ['hazmat'], hp: 130, speed: [2, 3.4], dmg: 12, score: 2 },
  brute: { looks: ['brute'], hp: 520, speed: [2.2, 3], dmg: 28, score: 6, scale: 1.32, r: .55 },
  coyote: { looks: ['coyote'], hp: 45, speed: [6.4, 7.6], dmg: 7, score: 1, dog: 1 },
  bandit: { looks: ['bandit'], hp: 100, speed: [2.6, 3.6], dmg: 8, score: 3, gun: 'rifle', human: 1 },
  alien: { looks: ['alien'], hp: 120, speed: [3, 4.4], dmg: 13, score: 4, gun: 'raygun', scale: .94, goo: 1 },
};
const gunCache = {}; const gunMesh = k => { gunCache[k] ||= gunParts(new Builder(), k, 'metal', 'wood').bake(); const g = gunCache[k].group(); g.rotation.x = -Math.PI / 2; return g; };

class Enemy {
  constructor(type, x, z, o = {}) {
    const T = this.T = TYPES[type]; this.type = type; this.h = T.dog ? new Coyote() : new Humanoid(R.pick(T.looks)); this.root = this.h.root; this.scale = (T.scale || 1) * R.range(.95, 1.06); this.root.scale.setScalar(this.scale); this.pos = new THREE.Vector3(x, height(x, z), z); if (o.y) this.pos.y += o.y; this.vel = new THREE.Vector3(); const dh = G.diff.hp * (1 + Math.min(1.2, G.day * .011)); this.hp = this.max = T.hp * dh; this.speed = R.range(...T.speed); this.yaw = R() * 6.28; this.root.rotation.order = 'YXZ'; this.r = T.r || .36; this.alert = o.alert ? 1 : 0; this.horde = !!o.horde; if (this.horde) this.speed *= 1.3; this.site = o.site; this.st = 'idle'; this.cd = R(); this.t = R() * 9; this.goo = T.goo ? PC.goo : PC.blood; this.vy = 0; this.home = this.pos.clone(); this.gcd = R.range(1, 3);
    if (T.gun) { const g = gunMesh(T.gun); g.position.set(0, -.04, -.02); this.h.hold.add(g); } this.sync(); G.scene.add(this.root);
  }
  sync() { this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; }
  chest(o) { return o.copy(this.pos).setY(this.pos.y + (this.T.dog ? .55 : 1.25) * this.scale); }
  damage(n, dir, src, head) {
    if (this.dead) return; if (this.type === 'alien') n *= G.mods.alien; this.hp -= n; this.alert = 1; this.h.hurt = 1; this.flinch = Math.min(.35, (this.flinch || 0) + (n > 30 ? .22 : .08)); if (dir && n > 25 && this.type !== 'brute') { this.vel.x += dir.x * Math.min(5, n * .05); this.vel.z += dir.z * Math.min(5, n * .05); }
    if (this.hp <= 0) this.die(dir, src, head, n); else if (R() < .3) G.audio.play(this.T.dog ? 'yelp' : this.T.human ? 'grunt' : 'groan', { p: this.pos });
  }
  die(dir, src, head, n = 40) {
    this.dead = true; this.dt = 0; this.fallDir = dir ? (dir.x * -Math.sin(this.yaw) + dir.z * -Math.cos(this.yaw) > 0 ? -1 : 1) : 1; const k = src === 'road' ? 1 : src === 'blast' ? .9 : .22; this.vel.set((dir?.x || 0) * (3 + n * .06 * k * 4), src === 'road' || src === 'blast' ? R.range(3, 7) : 1, (dir?.z || 0) * (3 + n * .06 * k * 4)); this.vel.x = clamp(this.vel.x, -15, 15); this.vel.z = clamp(this.vel.z, -15, 15); this.spin = src === 'road' || src === 'blast' ? R.range(-9, 9) : 0;
    G.stats.kills++; if (src === 'road') G.stats.roadkill++; G.audio.play(this.T.dog ? 'yelp' : 'die', { p: this.pos }); if (head) fx.blood(this.chest(v).setY(this.pos.y + 1.7), dir || w.set(0, 1, 0), 16, this.goo);
    const T = this.type, drop = []; if (this.T.dog) drop.push(['meat', R.int(1, 2), .85]); else if (T === 'bandit') drop.push(['rifle', R.int(3, 8), .6], ['cash', R.int(8, 30), .8], ['bandage', 1, .25]); else if (T === 'alien') drop.push(['core', 1, .3], ['parts', R.int(1, 2), .5]); else if (T === 'brute') drop.push(['cash', R.int(20, 60), 1], ['parts', 2, .8], ['gold', 1, .4]); else drop.push(['cash', R.int(2, 9), .28], ['cloth', 1, .16], ['pistol', R.int(3, 7), .2], ['scrap', 1, .1]); this.fuel = FUEL[T] || 5; for (const [i, c, p] of drop) if (R() < p) G.game.drop(i, c, this.pos);
  }
  update(dt) {
    const T = this.T, h = this.h; this.t += dt; if (this.dead) return this.corpse(dt);
    const P = G.player, driving = P.driving, tp = driving ? car.root.position : P.pos, dx = tp.x - this.pos.x, dz = tp.z - this.pos.z, dist = Math.hypot(dx, dz), onDeck = this.on === car.deckBox;
    if (dist > 150) { if (!this.site || dist > 330) this.remove = true; return; }
    if (this.horde) this.alert = 1; if (this.alert < .5 && (this.look = (this.look || R()) - dt) <= 0) { this.look = .4; const s = (T.gun ? 38 : 13) + G.night * 8 + (P.sprinting ? 5 : 0) + (driving && Math.abs(car.v) > 4 ? 16 : 0); if (dist < s && (T.dog || this.horde || dist < 5 || clear(this.chest(v), w.set(tp.x, tp.y + 1.3, tp.z), driving ? car.box : null))) { this.alert = 1; G.audio.play(T.dog ? 'howl' : T.human ? 'shout' : 'groan', { p: this.pos }); } } if (this.alert && dist > 75 && !this.horde) this.alert = 0;
    let mx = 0, mz = 0, sp = 0, state = 'walk'; this.flinch = Math.max(0, (this.flinch || 0) - dt); this.cd -= dt; const dy = tp.y - this.pos.y;
    if (this.climb > 0) return this.doClimb(dt);
    if (!this.alert) { if ((this.wt = (this.wt || 0) - dt) <= 0) { this.wt = R.range(2, 6); this.wa = R() * 6.28; this.wg = R() < .5; if (this.pos.distanceTo(this.home) > 7) this.wa = Math.atan2(-(this.home.x - this.pos.x), -(this.home.z - this.pos.z)); } if (this.wg) { mx = -Math.sin(this.wa); mz = -Math.cos(this.wa); sp = T.dog ? 1.4 : .7; } }
    else {
      const l = dist || 1; mx = dx / l; mz = dz / l; sp = this.speed * G.diff.speed; let reach = 1.25 * this.scale + (T.dog ? .1 : 0), target = 'player';
      // the car itself is the target while you are in it
      if (driving) { car.box.local(this.pos, L); const ex = Math.max(Math.abs(L.x) - .95, 0), ez = Math.max(Math.abs(L.z) - 2.5, 0); if (Math.hypot(ex, ez) < 1.0) target = 'car'; reach = 0; }
      const close = target === 'car' || (!driving && dist < reach && Math.abs(dy) < 1.7);
      if (T.gun) { const see = (this.lt = (this.lt || 0) - dt) <= 0 ? (this.lt = .35, this.see = dist < 46 && clear(this.chest(v), w.set(tp.x, tp.y + 1.2, tp.z), driving ? car.box : null)) : this.see; if (see) { const want = T.goo ? 13 : 17; sp *= clamp((dist - want) / 5, -.7, 1); const sd = Math.sin(this.t * .5 + this.home.x) > 0 ? 1 : -1; mx += -dz / l * sd * .55; mz += dx / l * sd * .55; if (Math.abs(dist - want) < 5) sp = this.speed * .5; state = 'aim'; this.gcd -= dt; if (this.gcd <= 0) { this.shots = (this.shots ?? 2) - 1; this.gcd = this.shots > 0 ? .28 : R.range(1.6, 3.2); if (this.shots <= 0) this.shots = R.int(1, 3); this.shoot(tp, driving, dist); } } }
      else if (close && this.sw === undefined && this.cd <= 0) { this.sw = 0; this.swT = target; }
      if (this.sw !== undefined) { const o = this.sw; this.sw += dt / (T.dog ? .5 : .85); sp *= .25; state = 'attack'; if (o < .5 && this.sw >= .5) this.bite(this.swT, reach, tp); if (this.sw >= 1) { this.sw = undefined; this.cd = T.dog ? .5 : R.range(.25, .7); } }
      // boards: reach the deck, then climb or break what blocks the way
      if (!driving && P.on === car.deckBox && !onDeck && this.pos.y < car.tpy + .5) { car.deckBox.local(this.pos, L); const W = car.t.W / 2, Z = car.t.L / 2, ex = Math.abs(L.x) - W, ez = Math.abs(L.z) - Z; if (Math.max(ex, ez) < .75 && this.cd <= 0) { q.set(clamp(L.x, -W + .4, W - .4), DECK_Y + .1, clamp(L.z, -Z + .4, Z - .4)); const b = this.block(q, ex > ez ? Math.sign(L.x) : 0, ex > ez ? 0 : Math.sign(L.z)); if (b) { state = 'attack'; if (this.sw === undefined) { this.sw = 0; this.swT = b; } } else { this.climb = 1; this.climbTo = q.clone(); G.audio.play('groan', { p: this.pos }); return; } } }
      else if (this.stuck > .5 && this.lastBox?.piece && this.cd <= 0 && this.sw === undefined) { this.sw = 0; this.swT = this.lastBox.piece; }
      if (this.side > 0) { this.side -= dt; const c = mx; mx = mx * .25 - mz * this.sdir; mz = mz * .25 + c * this.sdir; }
    }
    if (this.flinch > 0 && this.type !== 'brute') sp *= .2;
    const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    if (this.alert) for (const e of G.enemies.list) if (e !== this && !e.dead) { const ax = this.pos.x - e.pos.x, az = this.pos.z - e.pos.z, d2 = ax * ax + az * az; if (d2 < .8 && d2 > 1e-4) { const k = (.9 - Math.sqrt(d2)) * 2.2; mx += ax * k; mz += az * k; } }
    const acc = 1 - Math.exp(-7 * dt); this.vel.x += (mx * sp - this.vel.x) * acc; this.vel.z += (mz * sp - this.vel.z) * acc; const ox = this.pos.x, oz = this.pos.z; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; const r = resolve(this.pos, this.r, 1.7 * this.scale, .5); this.on = r.on; this.lastBox = r.box;
    world.near(this.pos.x, this.pos.z, this.r, (p, px, pz) => { if (p.P.ghost || p.P.soft && p.sc < .5) return; const d = Math.hypot(px, pz) || .01, pen = this.r + p.r * .7 - d; if (pen > 0) { this.pos.x -= px / d * pen; this.pos.z -= pz / d * pen; } });
    this.vy -= 16 * dt; this.pos.y += this.vy * dt; if (this.pos.y <= r.ground) { this.pos.y = this.pos.y < r.ground - .6 ? r.ground : damp(this.pos.y, r.ground, 18, dt); if (this.pos.y < r.ground) this.pos.y = r.ground; this.vy = 0; } else if (this.pos.y - r.ground < .3 && this.vy <= 0) this.pos.y = damp(this.pos.y, r.ground, 14, dt);
    const mvd = Math.hypot(this.pos.x - ox, this.pos.z - oz) / dt; if (this.alert && sp > .6 && mvd < sp * .35) this.stuck = (this.stuck || 0) + dt; else this.stuck = Math.max(0, (this.stuck || 0) - dt * 2); if (this.stuck > .8 && !(this.side > 0)) { this.side = R.range(.7, 1.7); this.sdir = R() < .5 ? 1 : -1; this.stuck = .3; }
    const face = this.alert && (state === 'aim' || state === 'attack' || dist < 3) ? Math.atan2(-dx, -dz) : Math.hypot(this.vel.x, this.vel.z) > .2 ? Math.atan2(-this.vel.x, -this.vel.z) : this.yaw; this.yaw = dampAngle(this.yaw, face, 7, dt); this.rec = damp(this.rec || 0, 0, 9, dt);
    h.animate(dt, state, mvd, { alert: this.alert, swing: this.sw || 0, pitch: clamp(dy / Math.max(dist, 1), -.5, .5), recoil: this.rec }); this.sync(); this.roadkill();
    if ((this.gr = (this.gr || R.range(2, 9)) - dt) < 0) { this.gr = R.range(4, 12); if (dist < 34 && !T.human) G.audio.play(T.dog ? 'growl' : T.goo ? 'chitter' : 'groan', { p: this.pos, v: .6 }); }
  }
  /** First platform piece between the deck edge at `p` (deck-local) and the inside. */
  block(p, sx, sz) { for (const b of car.deckBox.boxes) { if (!b.piece || b.off || b.piece.P.kind === 'roof') continue; if (p.x + sx * .4 > b.x0 - .34 && p.x + sx * .4 < b.x1 + .34 && p.z + sz * .4 > b.z0 - .34 && p.z + sz * .4 < b.z1 + .34) return b.piece; } return null; }
  doClimb(dt) { this.climb -= dt / 1.25; car.deckBox.local(this.pos, L); const k = 1 - Math.exp(-dt * 4), up = this.climb < .45; L.y = damp(L.y, up ? DECK_Y + .05 : DECK_Y - .75, 5, dt); if (up) { L.x += (this.climbTo.x - L.x) * k * 2; L.z += (this.climbTo.z - L.z) * k * 2; } car.deckBox.world(L, this.pos); this.h.animate(dt, this.T.dog ? 'walk' : 'climb', 1); this.yaw = dampAngle(this.yaw, Math.atan2(-(G.player.pos.x - this.pos.x), -(G.player.pos.z - this.pos.z)), 8, dt); this.sync(); this.vy = 0; if (this.climb <= 0) this.on = car.deckBox; }
  bite(t, reach, tp) { const D = this.T.dmg * G.diff.dmg * (1 + G.day * .004); if (t === 'player') { if (!G.player.driving && this.pos.distanceTo(G.player.pos) < reach + .5) { G.player.hurt(D, this.type, this.pos); G.audio.play('bite', { p: this.pos }); } } else if (t === 'car') { car.damage(D * .42, true); G.audio.play('clang', { p: this.pos, v: .6 }); G.shake = Math.max(G.shake, .2); fx.sparks(this.chest(v), 3); } else if (t?.P) { G.deck.hurt(t, D * 1.7, this); G.audio.play('chop', { p: this.pos }); } }
  shoot(tp, driving, dist) { this.rec = 1; const g = this.h.hold.children[0]; g.updateWorldMatrix(true, false); const m = g.localToWorld(new THREE.Vector3(0, .05, -.86)), aim = w.set(tp.x, tp.y + (driving ? .9 : 1.25), tp.z).clone(), sp = .02 + dist * .0011 + (driving ? .03 : clamp(G.player.speed / 7) * .045); const dir = aim.sub(m).normalize(); dir.x += (R() - .5) * sp * 2; dir.y += (R() - .5) * sp * 1.4; dir.z += (R() - .5) * sp * 2; dir.normalize(); const hit = raycast(m, dir, 60, { glass: false }), t = hit ? hit.t : 60, end = m.clone().addScaledVector(dir, t); fx.muzzle(m, dir, .7); G.audio.play(this.T.goo ? 'raygun' : 'riflegun', { p: m });
    if (driving) { if (hit?.g === car.box || hit?.g === car.deckBox) { car.damage(this.T.dmg * .45 * G.diff.dmg, true); fx.sparks(end, 6); G.audio.play('clang', { p: end, v: .5 }); } } else { v.copy(G.player.pos).setY(G.player.pos.y + 1); const a = v.clone().sub(m), k = a.dot(dir); if (k > 0 && k < t + .3) { a.addScaledVector(dir, -k); if (Math.hypot(a.x, a.z) < .42 && Math.abs(a.y) < .95) { G.player.hurt(this.T.dmg * G.diff.dmg, this.type, this.pos); end.copy(m).addScaledVector(dir, k); } } } if (hit?.g?.tag === 'deck' && hit.box.piece) G.deck.hurt(hit.box.piece, 5); fx.tracer(m, end, this.T.goo ? 0x50ffa0 : 0xffd890, this.T.goo ? 2.6 : .9, .1); fx.sparks(end, 3); }
  roadkill() { const sp = Math.hypot(car.vx, car.vz); if (sp < 3.4) return; car.box.local(this.pos, L); if (Math.abs(L.x) < 1.25 && Math.abs(L.z) < 2.95 && L.y < 1.2 && L.y > -1) { v.set(car.vx / sp, .3, car.vz / sp); const n = sp * 15 * (car.up.ram ? 1.6 : 1); this.damage(n, v, 'road'); fx.blood(this.chest(w), v, 18, this.goo); G.audio.play('splat', { v: clamp(sp / 18, .4, 1) }); G.shake = Math.max(G.shake, clamp(sp / 40, .1, .5)); car.damage((this.type === 'brute' ? 14 : 1.6) * (car.up.ram ? .2 : 1), true); const k = this.type === 'brute' ? .6 : .965; car.vx *= k; car.vz *= k; } }
  corpse(dt) {
    this.dt += dt; if (this.held || this.eaten) { this.h.animate(dt, 'dead', 0, { fall: 1 }); return; }
    const flat = e => { this.root.rotation.x = this.T.dog ? 0 : -Math.PI / 2 * e * -this.fallDir * .97; this.root.rotation.z = this.T.dog ? Math.PI / 2 * e : 0; this.sync(); this.root.position.y += (this.T.dog ? .12 : .14 * this.scale) * e; };
    if (this.dl) { car.deckBox.world(L.copy(this.dl), this.pos); this.yaw = car.ty + this.dy; this.h.animate(dt, 'dead', 0, { fall: 1 }); flat(1); return; }
    const f = clamp(this.dt / .55); this.vel.y -= 16 * dt; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; const r = resolve(this.pos, .22, .4, .3 + Math.max(0, -this.vel.y) * dt * 1.5); this.pos.y += this.vel.y * dt;
    if (this.pos.y <= r.ground) { this.pos.y = r.ground; if (this.vel.y < -4) this.vel.y *= -.25; else this.vel.y = 0; const on = r.on === car.deckBox, bx = on ? car.vx : 0, bz = on ? car.vz : 0, k = Math.exp(-6 * dt); this.vel.x = bx + (this.vel.x - bx) * k; this.vel.z = bz + (this.vel.z - bz) * k; this.spin *= Math.exp(-8 * dt); this.settle = (this.settle || 0) + dt; if (on && this.settle > .35 && this.dt > .7) { this.dl = car.deckBox.local(this.pos, new THREE.Vector3()); this.dy = wrapPi(this.yaw - car.ty); } }
    this.yaw += this.spin * dt; this.h.animate(dt, 'dead', 0, { fall: f }); flat(1 - (1 - f) ** 2); if (this.dt > 80) { this.root.position.y -= (this.dt - 80) * .25; if (this.dt > 83) this.remove = true; } else if (this.dt > 3 && this.pos.distanceToSquared(G.player.pos) > 26000) this.remove = true;
  }
  /** Middle of the body, for aiming at it. */
  mid(o) { return this.root.localToWorld(o.set(0, .95, 0)); }
}

class Biker {
  constructor(off) { const b = buildBike(); this.bike = b; this.root = b.root; this.h = new Humanoid('bandit'); this.h.root.position.set(0, -.18, .22); this.root.add(this.h.root); const g = gunMesh('revolver'); this.h.hold.add(g); this.type = 'biker'; this.T = { human: 1, score: 5 }; this.hp = 130 * G.diff.hp; this.s = car.s - 70 - off * 9; this.lane = (off & 1 ? 1 : -1) * R.range(3.4, 5.4); this.gap = R.range(-9, 7); this.v = 20; this.t = R() * 9; this.gcd = 3; this.pos = new THREE.Vector3(); this.scale = 1; this.goo = PC.blood; this.alert = 1; this.life = 75; G.scene.add(this.root); this.d = this.lane; this.place(0); }
  chest(o) { return o.copy(this.pos).setY(this.pos.y + 1.25); }
  place(dt) { const y = roadYaw(this.s), x = roadX(this.s) + Math.cos(y) * this.d, z = -this.s - Math.sin(y) * this.d; this.pos.set(x, height(x, z) + .03, z); this.root.position.copy(this.pos); this.root.rotation.order = 'YXZ'; this.root.rotation.y = y; }
  update(dt) {
    this.t += dt; if (this.dead) { this.dt += dt; this.v *= Math.exp(-1.6 * dt); this.s += this.v * dt; this.d += this.skid * dt * Math.exp(-this.dt * 2); this.place(dt); this.root.rotation.z = lerp(0, 1.45 * Math.sign(this.skid), clamp(this.dt * 2.6)); this.root.rotation.y += this.dt * .8 * this.skid; this.root.position.y += .15; if (this.v > 2) fx.sparks(this.pos, 1); this.h.animate(dt, 'dead'); if (this.dt > 9) this.remove = true; return; }
    this.life -= dt; const ref = G.player.driving || car.cruise || G.player.on === car.deckBox ? car.s : -G.player.pos.z, rv = Math.abs(car.v), want = ref + (this.life < 0 ? 200 : this.gap + Math.sin(this.t * .35) * 5), tv = clamp((rv > 3 ? car.v : 0) + (want - this.s) * .7, -4, 36); this.v = damp(this.v, tv, 1.7, dt); this.s += this.v * dt; const slow = rv < 3 ? Math.sin(this.t * .6) * 2.5 : 0; this.d = damp(this.d, this.lane + slow, 1.2, dt); this.place(dt); this.root.rotation.z = (this.lane + slow - this.d) * -.2; for (const w of this.bike.wheels) w.rotation.x -= this.v * dt / .33;
    const tp = G.player.driving ? car.root.position : G.player.pos, dx = tp.x - this.pos.x, dz = tp.z - this.pos.z, dist = Math.hypot(dx, dz), a = wrapPi(Math.atan2(-dx, -dz) - this.root.rotation.y); this.h.animate(dt, 'sit', 0, { look: clamp(a, -1.4, 1.4), aim: dist < 32 }); this.gcd -= dt; if (this.gcd < 0 && dist < 32) { this.gcd = R.range(1.1, 2.6); Enemy.prototype.shoot.call({ h: this.h, T: { dmg: 8 }, pos: this.pos, type: 'biker' }, tp, G.player.driving, dist); }
    if (R() < dt * 12) fx.puff(v.copy(this.pos).setY(this.pos.y + .15), { c: PC.dust, s0: .3, s1: 1.6, a: .3, life: 1.1 }); car.box.local(this.pos, L); if (Math.abs(L.x) < 1.3 && Math.abs(L.z) < 3) { this.damage(200, w.set(Math.sign(L.x), 0, 0), 'road'); car.damage(4); G.audio.play('crash'); } if (this.life < -14 || dist > 240) this.remove = true;
  }
  damage(n, dir, src) { if (this.dead) return; this.hp -= n; this.h.hurt = 1; if (this.hp <= 0) { this.dead = true; this.dt = 0; this.skid = (R() < .5 ? -1 : 1) * R.range(2, 5); G.stats.kills++; G.audio.play('die', { p: this.pos }); fx.explode(v.copy(this.pos).setY(this.pos.y + .4), .4); G.audio.play('explode', { p: this.pos, v: .5 }); G.game.drop('fuel', 1, this.pos); if (R() < .6) G.game.drop('parts', R.int(1, 3), this.pos); G.game.drop('cash', R.int(20, 55), this.pos); } }
}

export const enemies = {
  list: [], cap: 24,
  spawn(type, x, z, o) { if (this.list.filter(e => !e.dead).length >= this.cap) return null; const e = new Enemy(type, x, z, o); this.list.push(e); return e; },
  bikers(n) { for (let i = 0; i < n; i++) this.list.push(new Biker(i)); },
  clear() { for (const e of this.list) G.scene.remove(e.root); this.list = []; },
  pick(s, night) { const b = biomeIndex(s), d = G.day, r = R(); if (b === 4 && r < .3) return r < .16 ? 'alien' : 'hazmat'; if (d > 12 && night && r > .965) return 'brute'; if (r < clamp(.04 + d * .006, 0, .34)) return 'runner'; if (b === 1 && r > .9) return 'soldier'; return 'walker'; },
  populate(site) { // a structure's residents
    if (site.spawned) return; site.spawned = true; if (G.lobby || site.meta.safe || site.slot.type === 'home') return; const t = site.slot.type, sp = [...site.def.spawns].sort(() => R() - .5), n = site.meta.final ? sp.length : Math.min(sp.length, Math.round((1 + G.day * .035 + R() * 2.2) * G.diff.count)), b = biomeIndex(site.slot.s);
    for (let i = 0; i < n; i++) { const p = site.col.world(sp[i], new THREE.Vector3()); let k = this.pick(site.slot.s, false); if (site.meta.guard) k = G.day > 3 && R() < .5 ? 'bandit' : 'soldier'; else if (site.meta.alien) k = R() < .5 ? 'alien' : 'hazmat'; else if (t === 'garage' && G.day > 8 && R() < .4) k = 'bandit'; const e = this.spawn(k, p.x, p.z, { site: site.slot.i, y: sp[i].y + .1 }); if (e) e.home.copy(p); }
  },
  /** Drop one enemy in a ring around the player, out of view where possible. */
  ring(type, near = 26, far = 44, o = {}) { const P = G.player.driving ? car.root.position : G.player.pos, mv = Math.abs(car.v) > 5 && (G.player.driving || G.player.on === car.deckBox); for (let i = 0; i < 9; i++) { let x, z; if (mv) { const s = car.s + R.range(80, 130), d = R.range(-14, 14); x = roadX(s) + d; z = -s; } else { const a = R() * 6.28, d = R.range(near, far); x = P.x + Math.cos(a) * d; z = P.z + Math.sin(a) * d; v.set(x - G.camera.position.x, 0, z - G.camera.position.z).normalize(); if (i < 5 && v.dot(G.camera.getWorldDirection(w)) > .5) continue; } const s = onPad(x, z, -2); if (s) continue; return this.spawn(type, x, z, { horde: true, alert: 1, ...o }); } return null; },
  noise(p, r) { for (const e of this.list) if (!e.dead && e.pos.distanceTo(p) < r) e.alert = 1; },
  /** Ray against every living body. */
  ray(o, d, max, pad = 0) { let best = max, res = null; for (const e of this.list) { if (e.dead) continue; const S = e.scale; let parts; if (e.T.dog) parts = [[.55, .34 + pad, 0], [.8, .16 + pad, -.55]]; else if (e.type === 'biker') parts = [[1.65, .17 + pad, 1], [1.15, .36 + pad, 0], [.55, .5 + pad, 0]]; else parts = [[1.7 * S, .165 * S + pad * .6, 1], [1.28 * S, .3 * S + pad, 0], [.95 * S, .27 * S + pad, 0], [.5 * S, .23 * S + pad, 0]]; for (const [y, r, hd] of parts) { const x = o.x - e.pos.x, yy = o.y - e.pos.y - y, z = o.z - e.pos.z, b = x * d.x + yy * d.y + z * d.z, c = x * x + yy * yy + z * z - r * r, h = b * b - c; if (h < 0) continue; const t = Math.max(0, -b - Math.sqrt(h)); if (t < best && (b < 0 || c < 0)) { best = t; res = { e, t, head: hd === 1 }; } } } return res; },
  update(dt) { for (const e of this.list) e.update(dt); const D = this.list.filter(e => e.dead && !e.held && !e.eaten && !e.dl && e.type !== 'biker' && e.dt < 80); if (D.length > 18) D.sort((a, b) => b.dt - a.dt)[0].dt = 80; for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].remove) { G.scene.remove(this.list[i].root); this.list.splice(i, 1); } },
  /** Keep riders glued to the platform as it moves. */
  carry(prev) { for (const e of this.list) if (e.on === car.deckBox && !e.dead && e.type !== 'biker') prev(e); },
  near(r) { const p = G.player.pos; return this.list.filter(e => !e.dead && e.pos.distanceTo(p) < r).length; },
};
