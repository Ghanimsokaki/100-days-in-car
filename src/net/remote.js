// Another player as seen from here: avatar, name tag and smoothed movement.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, damp, dampAngle, wrapPi } from '../core/util.js';
import { Humanoid } from '../entities/humanoid.js';
import { Builder } from '../core/geo.js';
import { gunParts } from '../entities/gunModels.js';
import { car } from '../entities/vehicle.js';
import { CLASSES } from '../game/meta.js';
import { SLOTS, WEAPONS } from '../game/items.js';

const v = new THREE.Vector3(), SEAT = [[-.38, -.31, .16], [.38, -.31, .16], [-.4, -.31, 1.03], [.4, -.31, 1.03]];
export const F = { DECK: 1, CAR: 2, DOWN: 4, AIM: 8, RUN: 16, SEAT: 32 }; // seat number sits above bit 5
const guns = {}; const gun = k => { const n = { riflegun: 'rifle' }[k] || k; guns[n] ||= gunParts(new Builder(), n, 'metal', 'wood').bake(); const g = guns[n].group(); g.rotation.x = -Math.PI / 2; g.position.set(0, -.04, -.02); return g; };

export class Remote {
  constructor(id, name, cls) { this.id = id; this.name = name; this.cls = cls; this.pos = new THREE.Vector3(); this.yaw = this.pitch = 0; this.vel = new THREE.Vector3(); this.speed = 0; this.hp = 100; this.flags = 0; this.t = [0, 0, 0]; this.bob = 0; this.bobK = 0; this.seen = false; this.on = null; this.wi = 0; this.build(); }
  build() { if (this.h) this.dispose(true); const c = CLASSES.find(q => q.id === this.cls) || CLASSES[0]; this.h = new Humanoid(c.look); this.root = this.h.root; this.root.visible = this.seen; G.scene.add(this.root); this.gk = null; if (!this.tag) { this.cv = Object.assign(document.createElement('canvas'), { width: 256, height: 72 }); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false })); this.tag.scale.set(1.25, .352, 1); this.tag.renderOrder = 8; G.scene.add(this.tag); } this.label(); }
  label() { const g = this.cv.getContext('2d'), k = `${this.name}|${Math.ceil(this.hp / 5)}|${this.down}`; if (k === this.lk) return; this.lk = k; g.clearRect(0, 0, 256, 72); g.font = '700 38px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = '#1a1512'; g.strokeText(this.name, 128, 26); g.fillStyle = this.down ? '#ff7a5a' : '#f0e7d0'; g.fillText(this.name, 128, 26); g.fillStyle = '#1a1512'; g.fillRect(58, 52, 140, 13); g.fillStyle = this.hp < 30 ? '#e8623c' : '#5fae94'; g.fillRect(61, 55, 134 * clamp(this.hp / 100), 7); this.tex.needsUpdate = true; }
  get driving() { return !!(this.flags & F.CAR); } get down() { return !!(this.flags & F.DOWN); } get dead() { return this.down; } get sprinting() { return !!(this.flags & F.RUN); } get seat() { return this.flags >> 5 & 3; }
  /** [x, y, z, yaw, pitch, flags, weapon, speed, hp] with platform-local coordinates while riding it. */
  state(a) { const f = this.flags; this.t = [a[0], a[1], a[2]]; this.ty = a[3]; this.pitch = clamp(+a[4] || 0, -1.6, 1.6); this.flags = a[5] | 0; this.wi = a[6] | 0; this.speed = clamp(+a[7] || 0, 0, 12); this.hp = clamp(+a[8] || 0, 0, 100); if (!this.seen || (f ^ this.flags) & 3) this.snap = true; this.seen = true; this.root.visible = true; this.last = performance.now(); this.label(); }
  update(dt) {
    if (!this.seen) { this.tag.visible = false; return; } const deck = this.flags & F.DECK, w = SLOTS[this.wi]; this.on = deck ? car.deckBox : null;
    if (w !== this.gk) { this.gk = w; this.h.hold.clear(); if (w && !WEAPONS[w]?.thrown) this.h.hold.add(gun(w)); } this.h.hold.visible = !this.held && !this.driving && !this.down;
    if (this.driving) { const s = SEAT[this.seat]; car.root.updateMatrixWorld(); car.m.body.localToWorld(this.root.position.set(s[0], s[1], s[2])); this.root.quaternion.copy(car.m.body.getWorldQuaternion(new THREE.Quaternion())); this.pos.copy(car.root.position); this.h.animate(dt, 'sit', 0, { look: clamp(wrapPi((this.ty || 0) - car.yaw), -1.2, 1.2) }); this.tag.position.copy(this.root.position).add(v.set(0, 2.05, 0)); this.tag.visible = true; this.snap = true; return; }
    const T = v.set(...this.t); let ty = this.ty || 0; if (deck) { car.deckBox.world(T, T); ty += car.ty; } const px = this.pos.x, pz = this.pos.z; if (this.snap || this.pos.distanceToSquared(T) > 60) { this.pos.copy(T); this.yaw = ty; this.snap = false; } else if (deck && Math.abs(car.v) > .5) { this.dl ||= new THREE.Vector3(...this.t); this.dl.lerp(v.set(...this.t), 1 - Math.exp(-dt * 12)); car.deckBox.world(this.dl, this.pos); } else this.pos.lerp(T, 1 - Math.exp(-dt * 12)); if (!deck || Math.abs(car.v) <= .5) this.dl = null; this.yaw = dampAngle(this.yaw, ty, 14, dt); this.bob += this.speed * dt * 1.9; this.bobK = clamp(this.speed / 5);
    this.root.rotation.order = 'YXZ'; this.root.position.copy(this.pos); if (this.down) { this.h.animate(dt, 'dead', 0, { fall: 1 }); this.root.rotation.set(-Math.PI / 2 * .97, this.yaw, 0); this.root.position.y += .14; } else { const m = WEAPONS[w], g = m && !m.melee && !m.thrown && !this.held; this.root.rotation.set(0, this.yaw, 0); this.h.animate(dt, this.held ? 'aim' : g ? 'aim' : 'walk', this.speed, { pitch: this.held ? -.5 : this.pitch, recoil: this.rec = damp(this.rec || 0, 0, 9, dt) }); if (g || this.held) { const p = this.h.ph; for (const [i, s] of [[7, 1], [9, -1]]) this.h.bones[i].rotation.x = Math.sin(p) * .6 * s * clamp(this.speed / 2); this.h.ph += dt * (2.4 + this.speed * 1.75) * clamp(this.speed); } }
    this.tag.position.set(this.pos.x, this.pos.y + (this.down ? .9 : 2.12), this.pos.z); const d = this.tag.position.distanceTo(G.camera.position); this.tag.visible = d < 90; this.tag.scale.setScalar(1).multiply(v.set(1.25, .352, 1)).multiplyScalar(clamp(d / 9, .7, 5));
  }
  /** World-space muzzle, for other people's gunfire. */
  muzzle() { const g = this.h.hold.children[0]; if (!g) return this.pos.clone().setY(this.pos.y + 1.4); g.updateWorldMatrix(true, false); return g.localToWorld(new THREE.Vector3(0, .05, -.6)); }
  hurt(n, src, from) { G.net.to(this.id, 'hurt', [+n.toFixed(1), src, from ? [+from.x.toFixed(1), +from.y.toFixed(1), +from.z.toFixed(1)] : 0]); }
  dispose(keep) { G.scene.remove(this.root); if (!keep) { G.scene.remove(this.tag); this.tex.dispose(); } }
}
