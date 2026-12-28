// First-person survivor: movement, vitals, cameras, and riding the moving platform.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, lerp, damp, dampAngle, wrapPi, smooth, R, noise } from '../core/util.js';
import { resolve, raycast, BoxGroup } from '../core/physics.js';
import { height, biomeAt, lateral } from '../world/path.js';
import { world } from '../world/world.js';
import { car } from './vehicle.js';
import { fx, PC } from '../core/particles.js';

const v = new THREE.Vector3(), L = new THREE.Vector3(), q = new THREE.Vector3(), prev = new BoxGroup(0, 0, 0, 0, []);
export const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, hp: 100, food: 100, water: 100, stam: 100, driving: false, bob: 0, bobK: 0, recoil: 0, landK: 0, speed: 0, camYaw: 0, camPitch: .22, camD: 13, boost: 0, torch: false,
  init() { this.lamp = new THREE.SpotLight(0xfff0d0, 0, 42, .5, .6, 1.3); G.camera.add(this.lamp, this.lamp.target); this.lamp.position.set(.2, -.15, 0); this.lamp.target.position.set(0, 0, -10); },
  reset() { this.hp = this.food = this.water = this.stam = 100; this.vel.set(0, 0, 0); this.on = null; this.driving = false; this.dead = false; this.boost = 0; this.hitAt = -9; },
  get sprinting() { return this._sp; },
  hurt(n, src, from) { if (this.dead || G.mode !== 'play') return; if (G.god) return; const now = G.elapsed; if (now - (this.hitAt ?? -9) < .4 && now >= this.hitAt && src !== 'blast' && src !== 'crash') n *= .3; else this.hitAt = now; this.hp -= n; this.lastHurt = 5; G.hurt = Math.min(1, G.hurt + n / 38 + .15); G.shake = Math.max(G.shake, clamp(n / 30, .12, .7)); G.audio.play('hurt'); this.src = src; if (from) G.ui.hitFrom(Math.atan2(-(from.x - this.pos.x), -(from.z - this.pos.z)) - this.yaw); if (this.hp <= 0) { this.hp = 0; this.dead = true; G.game.over(src); } },
  enter() { if (car.driving) return; this.driving = car.driving = true; this.camYaw = 0; this.camPitch = .2; G.audio.play('door'); G.audio.play('ignite'); G.ui.drive(true); G.game.quest('drive'); this.blend = 1; this.from = G.camera.position.clone(); this.fromQ = G.camera.quaternion.clone(); },
  exit() { this.driving = car.driving = false; const f = car.fwd(v).clone(), x = -f.z, z = f.x; for (const [a, b] of [[-1.75, .3], [1.75, .3], [-1.75, 2], [1.75, 2], [0, 3.6]]) { q.set(car.cx + f.x * (b + .6) + x * a, 0, car.cz + f.z * (b + .6) + z * a); q.y = height(q.x, q.z) + .2; L.copy(q); const r = resolve(q, .36, 1.7, .45); if (Math.hypot(q.x - L.x, q.z - L.z) < .5) break; } this.pos.copy(q); this.vel.set(car.vx * .3, 0, car.vz * .3); this.yaw = car.yaw + (G.camMode === 'cockpit' ? this.camYaw : 0); this.pitch = 0; G.audio.play('door'); G.ui.drive(false); this.on = null; },
  /** Remember the platform's transform before it moves so riders can be carried. */
  before() { const d = car.deckBox; prev.set(d.x, d.y, d.z, d.yaw); prev.sx = d.sx; prev.sz = d.sz; const b = car.box; this.pb = [b.x, b.y, b.z, b.yaw]; },
  carry(e) { prev.local(e.pos, L); car.deckBox.world(L, e.pos); e.yaw += wrapPi(car.deckBox.yaw - prev.yaw); },
  after() { if (!this.driving && this.on === car.deckBox) this.carry(this); else if (!this.driving && this.on === car.box) { this.pos.x += car.box.x - this.pb[0]; this.pos.y += car.box.y - this.pb[1]; this.pos.z += car.box.z - this.pb[2]; } },
  update(dt, inp) {
    this.vitals(dt); const S = G.settings.sens * .0021, zoom = G.camera.fov / 75; this.lastHurt = Math.max(0, (this.lastHurt || 0) - dt);
    if (this.driving) { this.camYaw = wrapPi(this.camYaw - inp.mx * S); this.camPitch = clamp(this.camPitch + inp.my * S * (G.camMode === 'cockpit' ? -1 : 1) * (G.settings.invert ? -1 : 1), G.camMode === 'cockpit' ? -.7 : -.08, G.camMode === 'cockpit' ? .7 : 1.1); if (Math.abs(inp.mx) + Math.abs(inp.my) > 0) this.idle = 0; else this.idle = (this.idle || 0) + dt; if (this.idle > 2.2 && Math.abs(car.v) > 4) { this.camYaw = damp(this.camYaw, 0, 1.5, dt); if (G.camMode !== 'cockpit') this.camPitch = damp(this.camPitch, .2, 1, dt); else this.camPitch = damp(this.camPitch, 0, 1.5, dt); } this.pos.copy(car.root.position); this.speed = 0; this.bobK = 0; this._sp = false; return; }
    this.yaw = wrapPi(this.yaw - inp.mx * S * zoom); this.pitch = clamp(this.pitch - inp.my * S * zoom * (G.settings.invert ? -1 : 1), -1.52, 1.5);
    const mx = inp.moveX, my = inp.moveY, l = Math.hypot(mx, my), run = (inp.down('ShiftLeft', 'ShiftRight') || (inp.touch && l > .95)) && my > .3 && this.stam > 2 && !inp.aim; this._sp = run && l > .1; this.stam = clamp(this.stam + (this._sp ? -13 : this.ground ? 17 : 6) * dt, 0, 100); if (this.stam < 3) this.tired = 1; this.tired = Math.max(0, (this.tired || 0) - dt); const sp = (this._sp && !this.tired ? 7 : 4.4) * (this.boost > 0 ? 1.22 : 1) * (inp.aim ? .55 : 1) * (this.food <= 0 || this.water <= 0 ? .8 : 1); this.boost -= dt;
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), k = l > 1 ? 1 / l : 1, wx = (mx * cs - my * sn) * sp * k, wz = (-mx * sn - my * cs) * sp * k, a = 1 - Math.exp(-(this.ground ? 12 : 2.6) * dt); this.vel.x += (wx - this.vel.x) * a; this.vel.z += (wz - this.vel.z) * a;
    if (inp.hit('Space') && (this.ground || this.coy > 0)) { this.vel.y = 6; this.ground = false; this.coy = 0; G.audio.play('jump'); } this.coy = this.ground ? .12 : (this.coy || 0) - dt;
    this.vel.y -= 17 * dt; const px = this.pos.x, pz = this.pos.z; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; const r = resolve(this.pos, .34, 1.75, this.ground ? .48 : .3);
    world.near(this.pos.x, this.pos.z, .3, (p, ox, oz) => { if (p.P.ghost || this.pos.y > p.y + p.h * .95) return; const d = Math.hypot(ox, oz) || .01, pen = .3 + p.r * .72 - d; if (pen > 0) { this.pos.x -= ox / d * pen; this.pos.z -= oz / d * pen; } });
    // mantle onto the platform
    if (r.hit === car.deckBox && r.box?.tag === 'floor' && my > .4 && !this.ground && this.pos.y > car.tpy + .12) { this.pos.y = Math.max(this.pos.y, car.tpy + .5); this.vel.y = Math.max(this.vel.y, 2.4); }
    this.pos.y += this.vel.y * dt; const was = this.ground; if (this.pos.y <= r.ground + .001) { if (!was && this.vel.y < -4) { this.landK = clamp(-this.vel.y / 12); G.audio.play('land'); if (this.vel.y < -12) this.hurt((-this.vel.y - 12) * 7, 'fall'); } this.pos.y = this.pos.y < r.ground - .5 ? r.ground : damp(this.pos.y, r.ground, 22, dt); if (this.pos.y < r.ground) this.pos.y = Math.max(this.pos.y, r.ground - .14); this.vel.y = 0; this.ground = true; this.on = r.on; } else if (was && this.vel.y <= 0 && this.pos.y - r.ground < .42) { this.pos.y = damp(this.pos.y, r.ground, 20, dt); this.vel.y = -1; this.on = r.on; } else { this.ground = false; if (this.pos.y - r.ground > 1.6) this.on = null; }
    this.landK = damp(this.landK, 0, 7, dt); const d = Math.hypot(this.pos.x - px, this.pos.z - pz) / Math.max(dt, .001); this.speed = d; const o = this.bob; this.bobK = damp(this.bobK, this.ground ? clamp(d / 5.5, 0, 1.25) : 0, 9, dt); this.bob += d * dt * (this._sp ? 1.72 : 1.95); if (this.ground && Math.floor(o / Math.PI + .5) !== Math.floor(this.bob / Math.PI + .5) && d > 1) { G.audio.play(r.on ? 'stepw' : 'step', { v: this._sp ? .8 : .5 }); if (!r.on && this._sp) fx.puff(v.copy(this.pos), { n: 1, s0: .15, s1: .8, life: .8, a: .2, vy: .3 }); }
  },
  vitals(dt) {
    const D = G.dayLength, W = this._sp ? 1.7 : 1; this.food = Math.max(0, this.food - dt * 100 / (D * 3.3) * W * G.diff.drain); this.water = Math.max(0, this.water - dt * 100 / (D * 2.5) * W * G.diff.drain * (1 + (1 - G.night) * .15)); if (this.food <= 0 || this.water <= 0) { this.hp -= dt * 1.3; this.src = this.water <= 0 ? 'thirst' : 'hunger'; if (this.hp <= 0 && !this.dead) { this.hp = 0; this.dead = true; G.game.over(this.src); } } else if (this.food > 45 && this.water > 45 && !(this.lastHurt > 0)) this.hp = Math.min(100, this.hp + dt * .75);
  },
  camera(dt, cam, inp) {
    const t = performance.now() * .001, sh = G.shake; G.shake = Math.max(0, sh - dt * 1.9); this.recoil = damp(this.recoil, 0, 9, dt); let fov = 75; const sx = noise(t * 23, 1) * sh * .055, sy = noise(t * 23, 7) * sh * .055, sr = noise(t * 19, 4) * sh * .05; this.lamp.intensity = this.torch && !this.driving ? 60 : 0;
    if (this.driving) {
      const sp = Math.abs(car.v); if (G.camMode === 'cockpit') { car.root.updateMatrixWorld(); car.m.body.localToWorld(cam.position.set(-.38, 1.17, .0)); cam.quaternion.setFromEuler(new THREE.Euler(this.camPitch + car.pitch + car.sp + sx, car.yaw + this.camYaw - car.steer * .25, car.roll * .7 - car.sr + sr, 'YXZ')); fov = 74 + sp * .28; }
      else {
        const side = G.camMode === 'side', D = side ? 11 : 11.6 + car.t.L * .55 + sp * .07, y = dampAngle(this.cy ?? car.yaw, car.yaw, side ? 9 : 4.2, dt); this.cy = y; const a = y + this.camYaw + (side ? 1.15 : 0), p = this.camPitch, f = car.root.position; const back = side ? .8 : 1.2; v.set(f.x + Math.sin(car.yaw) * back, f.y + 1.9, f.z + Math.cos(car.yaw) * back); q.set(Math.sin(a) * Math.cos(p), Math.sin(p) + .02, Math.cos(a) * Math.cos(p)).normalize(); const h = raycast(v, q, D, { terrain: false, skip: car.deckBox, glass: true }); let l = D; if (h && h.g !== car.box) l = Math.max(3.4, h.t - .4); this.camD = damp(this.camD, l, l < this.camD ? 14 : 3, dt); cam.position.copy(v).addScaledVector(q, this.camD); const g = height(cam.position.x, cam.position.z) + .6; if (cam.position.y < g) cam.position.y = g; cam.lookAt(v.x - Math.sin(car.yaw) * 2.2, v.y + .35, v.z - Math.cos(car.yaw) * 2.2); cam.rotateX(sx); cam.rotateY(sy); cam.rotateZ(sr); fov = 62 + sp * .42; }
      if (this.blend > 0) { this.blend = Math.max(0, this.blend - dt * 1.7); const k = smooth(0, 1, this.blend); cam.position.lerp(this.from, k); cam.quaternion.slerp(this.fromQ, k); }
    } else {
      const bk = this.bobK * (1 - G.weapons.aimK * .7); this.eyeY = damp(this.eyeY ?? this.pos.y, this.pos.y, Math.abs((this.eyeY ?? 0) - this.pos.y) > 1.5 || this.on === car.deckBox && Math.abs(car.v) > .5 ? 60 : 22, dt); cam.position.set(this.pos.x + Math.cos(this.yaw) * Math.sin(this.bob) * .022 * bk, this.eyeY + 1.64 - Math.abs(Math.cos(this.bob)) * .05 * bk - this.landK * .16, this.pos.z - Math.sin(this.yaw) * Math.sin(this.bob) * .022 * bk); cam.quaternion.setFromEuler(new THREE.Euler(this.pitch + this.recoil + sx, this.yaw + sy, Math.sin(this.bob) * .004 * bk - inp.moveX * .008 * bk + sr, 'YXZ')); fov = lerp(this._sp ? 81 : 75, { riflegun: 26 }[G.weapons.cur] || 55, G.weapons.aimK);
    }
    cam.fov = damp(cam.fov, fov, 8, dt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  },
};
