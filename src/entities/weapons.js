// First-person arms and guns: sway, recoil, reloads, hitscan, melee and thrown dynamite.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { Builder } from '../core/geo.js';
import { gunParts, MUZZLE } from './gunModels.js';
import { WEAPONS, SLOTS, itemModel } from '../game/items.js';
import { clamp, lerp, damp, R, smooth } from '../core/util.js';
import { raycast, resolve, groups } from '../core/physics.js';
import { world } from '../world/world.js';
import { height } from '../world/path.js';
import { fx, PC } from '../core/particles.js';

const v = new THREE.Vector3(), d = new THREE.Vector3(), o = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3();
const HOLD = { crowbar: [.29, -.36, -.54], revolver: [.17, -.17, -.42], shotgun: [.17, -.17, -.3], riflegun: [.16, -.165, -.3], raygun: [.18, -.17, -.42], dynamite: [.2, -.2, -.42] }, AIM = { revolver: [0, -.098, -.34], shotgun: [0, -.078, -.24], riflegun: [0, -.079, -.22], raygun: [0, -.11, -.34] };
function arm(b, h, from, sleeve = 0x46617a) { // gloved hand at h, forearm trailing off to `from`
  const G1 = 0x5a3a24; b.box('arm', .075, .085, .095, h[0], h[1] - .045, h[2], { c: G1, r: .026, seg: 2 }); for (let i = 0; i < 4; i++) b.box('arm', .05, .02, .026, h[0] - Math.sign(from[0] - h[0] || 1) * .03, h[1] - .042 + i * .0215, h[2] - .028, { c: 0x65442c, r: .009, seg: 2 });
  const q = [h[0] + (from[0] - h[0]) * .22, h[1] + (from[1] - h[1]) * .22, h[2] + (from[2] - h[2]) * .22]; b.bar('arm', .036, h, q, { c: 0x8a5a3c, seg: 12 }); b.bar('arm', .046, q, [q[0] + (from[0] - q[0]) * .2, q[1] + (from[1] - q[1]) * .2, q[2] + (from[2] - q[2]) * .2], { c: 0xb9a884, seg: 14 }); b.bar('arm', .052, q, from, { c: sleeve, seg: 14 }); }
const ARMS = { crowbar: [[0, -.04, .0], [.2, -.4, .42]], revolver: [[0, -.075, .035], [.16, -.34, .5]], shotgun: [[0, -.055, .07], [.2, -.36, .5], [-.0, -.02, -.42], [-.4, -.56, .22]], riflegun: [[0, -.045, .06], [.2, -.36, .5], [0, -.01, -.38], [-.4, -.56, .22]], raygun: [[0, -.055, .03], [.18, -.34, .5]], dynamite: [[0, -.02, .02], [.16, -.36, .42]] };

export const weapons = {
  cur: 'crowbar', ammo: {}, cd: 0, reloadT: 0, eq: 1, kick: 0, kickR: 0, swayX: 0, swayY: 0, aimK: 0, swing: 0, spin: 0, bombs: [], shells: [],
  init(cam) {
    this.root = new THREE.Group(); cam.add(this.root); this.vm = {};
    for (const k of SLOTS) { const b = new Builder(), kind = k === 'riflegun' ? 'rifle' : k; gunParts(b, kind); const A = ARMS[k]; arm(b, A[0], A[1]); if (A[2]) arm(b, A[2], A[3]); const g = b.bake().group(); g.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 3; } }); g.visible = false; if (k === 'crowbar') g.scale.setScalar(.82); this.root.add(g); this.vm[k] = g; }
    this.reset();
  },
  reset() { this.cur = 'crowbar'; this.ammo = {}; for (const k of SLOTS) if (WEAPONS[k].mag) this.ammo[k] = WEAPONS[k].mag; this.reloadT = 0; for (const b of this.bombs) G.scene.remove(b.m); this.bombs = []; },
  owned(k) { return k === 'crowbar' || (k === 'dynamite' ? G.game.count('dynamite') > 0 : G.game.count(k) > 0); },
  select(k) { if (k === this.cur || !this.owned(k)) return false; this.cur = k; this.eq = 0; this.reloadT = 0; this.cd = .25; G.audio.play('equip'); G.ui.weapon(); return true; },
  cycle(n) { let i = SLOTS.indexOf(this.cur); for (let k = 0; k < SLOTS.length; k++) { i = (i + n + SLOTS.length) % SLOTS.length; if (this.owned(SLOTS[i])) { this.select(SLOTS[i]); return; } } },
  reload() { const W = WEAPONS[this.cur]; if (!W.mag || this.reloadT > 0 || this.ammo[this.cur] >= W.mag) return; if (W.ammo && G.game.count(W.ammo) <= 0 && !G.lobby) { G.audio.play('empty'); G.ui.toast(`No ${W.ammo === 'pistol' ? '.45 rounds' : W.ammo === 'shells' ? 'shells' : 'rifle rounds'} left.`, 'bad'); return; } this.reloadT = this.reloadD = W.reload * G.mods.reload; G.audio.play('reload'); },
  update(dt, inp, active) {
    const W = WEAPONS[this.cur]; this.cd -= dt; this.root.visible = active; for (const k in this.vm) this.vm[k].visible = k === this.cur; this.updateBombs(dt); if (!active) { this.aimK = damp(this.aimK, 0, 12, dt); return; } if (!this.owned(this.cur)) this.select('crowbar');
    const P = G.player, aim = inp.aim && AIM[this.cur] && this.reloadT <= 0 && !P.sprinting; this.aimK = damp(this.aimK, aim ? 1 : 0, 13, dt); this.eq = Math.min(1, this.eq + dt * 4);
    if (this.reloadT > 0) { this.reloadT -= dt; if (inp.fire && W.shell && this.ammo[this.cur] > 0) this.reloadT = 0; else if (this.reloadT <= 0) { const n = this.ammo[this.cur]; if (W.shell) { if ((G.lobby || G.game.count(W.ammo) > 0) && n < W.mag) { if (!G.lobby) G.game.take(W.ammo, 1); this.ammo[this.cur]++; G.audio.play('shell'); if (this.ammo[this.cur] < W.mag && (G.lobby || G.game.count(W.ammo) > 0)) this.reloadT = this.reloadD; else G.audio.play('pump'); } } else { const need = W.mag - n, got = W.ammo && !G.lobby ? Math.min(need, G.game.count(W.ammo)) : need; if (W.ammo && !G.lobby) G.game.take(W.ammo, got); this.ammo[this.cur] += got; G.audio.play('cock'); } G.ui.weapon(); } }
    if (inp.hit('KeyR')) this.reload(); const want = W.melee || this.cur === 'raygun' ? inp.fire : inp.fire && (this.semi !== true); if (!inp.fire) this.semi = false;
    if (want && this.cd <= 0 && this.reloadT <= 0 && this.eq > .8) { this.cd = W.rate; if (W.melee) { this.swing = 1; this.struck = false; G.audio.play('swing'); } else if (W.thrown) { this.semi = true; this.throwBomb(); } else { this.semi = this.cur !== 'raygun'; if (this.ammo[this.cur] > 0) this.fire(W); else { G.audio.play('empty'); this.reload(); } } }
    if (this.swing > 0) { this.swing -= dt / .42; if (this.swing < .62 && !this.struck) { this.struck = true; this.strike(W); } }
    // view model motion
    const g = this.vm[this.cur], h = HOLD[this.cur], a = AIM[this.cur] || h, k = this.aimK, mv = P.bobK * (1 - k * .85); this.swayX = damp(this.swayX, clamp(-inp.mx * .0009, -.05, .05), 9, dt); this.swayY = damp(this.swayY, clamp(inp.my * .0009, -.05, .05), 9, dt); this.kick = damp(this.kick, 0, 11, dt); this.kickR = damp(this.kickR, 0, 9, dt);
    const bx = Math.sin(P.bob) * .013 * mv, by = -Math.abs(Math.cos(P.bob)) * .013 * mv, sp = damp(this.spr || 0, P.sprinting ? 1 : 0, 9, dt), e = 1 - (1 - this.eq) ** 2, rl = this.reloadT > 0 ? Math.sin(clamp(1 - this.reloadT / this.reloadD) * Math.PI) : 0, br = Math.sin(performance.now() * .0016) * .0025 * (1 - k * .7); this.spr = sp;
    g.position.set(lerp(h[0], a[0], k) + bx + this.swayX * (1 - k * .7), lerp(h[1], a[1], k) + by + br - (1 - e) * .32 + this.swayY * (1 - k * .7) - rl * .09 - sp * .05 + P.landK * -.05, lerp(h[2], a[2], k) + this.kick); g.rotation.set(this.kickR + (1 - e) * -.7 + rl * .55 - sp * .32 + this.swayY * 1.2, this.swayX * 1.5 + sp * .55 + (1 - k) * .03, rl * -.55 + this.swayX * 1.6 + sp * .12);
    if (W.melee) { const t = 1 - Math.max(0, this.swing), q = this.swing > 0 ? (t < .32 ? -smooth(0, .32, t) * .55 : -.55 + smooth(.32, .55, t) * 2.3 - smooth(.6, 1, t) * 1.75) : 0; g.rotation.x += -q * .95 - .15; g.rotation.z += .12 + q * .55; g.position.x -= Math.max(0, q) * .16; g.position.z -= Math.max(0, q) * .1; g.position.y += q * -.05 + .1; }
  },
  ray(sp) { const c = G.camera; c.getWorldPosition(o); c.getWorldDirection(d); r.set(1, 0, 0).applyQuaternion(c.quaternion); u.set(0, 1, 0).applyQuaternion(c.quaternion); const a = R() * 6.28, q = Math.sqrt(R()) * sp; return d.addScaledVector(r, Math.cos(a) * q).addScaledVector(u, Math.sin(a) * q).normalize(); },
  fire(W) {
    const P = G.player; this.ammo[this.cur]--; G.stats.shots++; const m = MUZZLE[this.cur === 'riflegun' ? 'rifle' : this.cur], g = this.vm[this.cur]; g.updateWorldMatrix(true, false); const mz = g.localToWorld(new THREE.Vector3(...m)); this.ray(0); fx.muzzle(mz, d, W.plasma ? .5 : W.pellets ? 1.15 : .8); G.audio.play(this.cur); this.kick += W.kick * .9; this.kickR += W.kick * 1.7; P.recoil += W.kick * (.55 - this.aimK * .2); G.shake = Math.max(G.shake, W.kick * 1.2); G.enemies.noise(o, W.plasma ? 14 : 46);
    const n = W.pellets || 1, sp = W.spread * (1 + P.bobK * 1.4) * (1 - this.aimK * .65); let hitE = null, head = false;
    for (let i = 0; i < n; i++) {
      const dir = this.ray(sp).clone(), w = raycast(o, dir, W.range, { glass: false }), t = w ? w.t : W.range, e = G.enemies.ray(o, dir, t), tg = world.targets.length ? this.target(o, dir, t) : null, end = v.copy(o).addScaledVector(dir, e ? e.t : t).clone();
      if (i < 4) fx.tracer(mz, end, W.plasma ? 0x50ffa0 : 0xffe0a0, W.plasma ? 2.4 : .7, W.plasma ? .14 : .06);
      if (tg) { tg.m.visible = false; tg.t = 4; fx.debris(tg.pos, 0x5a3420, 9, 4, .07); fx.sparks(tg.pos, 5); G.audio.play('smash', { v: .7 }); G.ui.hitmark(true); continue; }
      if (e) { const fall = W.pellets ? clamp(1.25 - e.t / 40, .25, 1) : 1, dm = W.dmg * fall * (e.head ? 2.1 : 1); e.e.damage(dm, dir, this.cur, e.head); fx.blood(end, dir, W.pellets ? 3 : 8, e.e.goo); hitE = e.e; head ||= e.head; if (W.plasma) fx.sparks(end, 6, PC.plasma, 5); }
      else if (w) { const c = w.terrain ? PC.dust : PC.steam; fx.puff(end, { n: 2, c, s0: .08, s1: .8, life: .7, a: .45, vx: w.n.x * 1.6, vy: w.n.y * 1.6 + .5, vz: w.n.z * 1.6, spread: .03, j: .5 }); fx.sparks(end, w.terrain ? 1 : 4, W.plasma ? PC.plasma : PC.spark, 4, w.n); if (W.pellets ? i === 0 : true) G.audio.play('impact', { p: end }); }
    }
    if (hitE) { G.stats.hits++; G.ui.hitmark(hitE.dead, head); G.audio.play(head ? 'headshot' : 'hit'); } G.ui.weapon();
  },
  target(o, d, max) { let b = null, bt = max; for (const t of world.targets) { if (t.t > 0) continue; v.copy(t.pos).sub(o); const k = v.dot(d); if (k > 0 && k < bt && v.addScaledVector(d, -k).length() < t.r) { b = t; bt = k; } } return b; },
  strike(W) {
    this.ray(0); const e = G.enemies.ray(o, d, W.range, .32); if (e) { const w = raycast(o, d, e.t, { glass: false, terrain: false }); if (!w || w.g?.tag === 'deck') { e.e.damage(W.dmg * G.mods.melee * (e.head ? 1.6 : 1), d, 'melee', e.head); fx.blood(v.copy(o).addScaledVector(d, e.t), d, 10, e.e.goo); G.audio.play('thwack'); G.shake = Math.max(G.shake, .16); G.ui.hitmark(e.e.dead, e.head); G.stats.hits++; return; } }
    const w = raycast(o, d, W.range + .4); let hit = null, bd = 9; world.near(o.x + d.x * 1.2, o.z + d.z * 1.2, 1, p => { if (!p.P.drop) return; const x = p.x - o.x, z = p.z - o.z, q = x * d.x + z * d.z; if (q < 0 || p.y + p.h < o.y - 1.7) return; const di = Math.hypot(x, z) - p.r * .7; if (di < W.range && di < bd && (o.y + d.y * di) < p.y + p.h + .3) { bd = di; hit = p; } });
    if (hit && (!w || bd < w.t + .6)) { v.set(hit.x, o.y + d.y * bd - .1, hit.z).addScaledVector(d, -.25); hit.hp -= W.dmg; const c = hit.P.drop === 'wood' ? 0x8a6a4a : hit.P.drop === 'water' || hit.P.drop === 'food' ? 0x6f8f52 : hit.P.drop === 'parts' ? 0x50ffa0 : 0x8a857a; fx.debris(v, c, 6, 4, .1); G.audio.play(hit.P.drop === 'wood' ? 'chop' : hit.P.drop === 'scrap' ? 'clang' : 'thwack'); G.shake = Math.max(G.shake, .12); if (hit.hp <= 0) { world.removeProp(hit); fx.debris(v, c, 14, 6, .18); fx.puff(v, { n: 6, s1: 2 }); const dr = hit.P.drop; v.set(hit.x, hit.y + .7, hit.z); if (dr === 'water') G.game.drop('water', R.int(1, 2), v); else if (dr === 'food') { G.game.drop('water', 1, v); if (R() < .4) G.game.drop('seeds', 1, v); } else G.game.drop(dr, dr === 'wood' ? R.int(3, 6) : R.int(1, 3), v); } return; }
    if (w) { const q = w.g?.harvest; v.copy(o).addScaledVector(d, w.t); if (q && q.hp > 0) { q.hp -= W.dmg; fx.sparks(v, 9, PC.spark, 4, w.n); G.audio.play('clang'); G.shake = Math.max(G.shake, .14); if (q.hp <= 0) { const dp = new THREE.Vector3(w.g.x, w.g.y + 1, w.g.z); G.game.drop('scrap', R.int(4, 8), dp); if (R() < .4) G.game.drop('parts', 1, dp); if (R() < .3) G.game.drop('fuel', 1, dp); world.opened.add(q.key); q.mesh.parent?.remove(q.mesh); groups.delete(w.g); fx.explode(v.set(w.g.x, w.g.y + .5, w.g.z), .35); G.audio.play('crash'); } } else { fx.puff(v, { n: 2, c: w.terrain ? PC.dust : PC.steam, s0: .06, s1: .5, life: .5, a: .4 }); G.audio.play(w.terrain ? 'thud' : 'chop'); G.shake = Math.max(G.shake, .08); } }
  },
  throwBomb() { G.game.take('dynamite', 1); this.ray(0); const m = itemModel('dynamite'); m.scale.setScalar(.55); m.position.copy(o).addScaledVector(d, .6); G.scene.add(m); this.bombs.push({ m, v: d.clone().multiplyScalar(15).add(new THREE.Vector3(0, 3.4, 0)).add(new THREE.Vector3(G.player.vel.x, 0, G.player.vel.z)), t: 2.3 }); this.eq = 0; G.audio.play('fuse'); G.audio.play('swing'); G.ui.weapon(); },
  updateBombs(dt) { for (const b of [...this.bombs]) { b.t -= dt; b.v.y -= 15 * dt; const p = b.m.position; p.addScaledVector(b.v, dt); const q = v.copy(p); q.y -= .1; const s = resolve(q, .14, .2, .02); if (s.hit) { b.v.x *= -.35; b.v.z *= -.35; } p.x = q.x; p.z = q.z; const f = Math.max(s.ground, height(p.x, p.z)) + .05; if (p.y < f) { p.y = f; b.v.y *= -.32; b.v.x *= .62; b.v.z *= .62; } b.m.rotation.x += b.v.length() * dt * .9; b.m.rotation.z += b.v.length() * dt * .6; if (R() < dt * 60) fx.sparks(v.copy(p).setY(p.y + .3), 1, PC.spark, 2); if (b.t <= 0) { G.scene.remove(b.m); this.bombs.splice(this.bombs.indexOf(b), 1); this.blast(p, 7, 240); } } },
  blast(p, rad, dmg) { fx.explode(p, 1); G.audio.play('explode', { p }); G.enemies.noise(p, 80); for (const e of G.enemies.list) if (!e.dead) { const l = e.pos.distanceTo(p); if (l < rad) e.damage(dmg * (1 - l / rad * .75), d.copy(e.pos).sub(p).setY(1.6).normalize(), 'blast'); } const l = G.player.pos.distanceTo(p); if (l < rad) G.player.hurt((1 - l / rad) * 70, 'blast'); },
};
