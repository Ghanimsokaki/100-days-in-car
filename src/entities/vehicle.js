// Driving: arcade bicycle model with slip, an articulated platform trailer, suspension, cruise control and damage.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, lerp, damp, wrapPi, smooth, sign, R, noise } from '../core/util.js';
import { BoxGroup, groups, resolve } from '../core/physics.js';
import { height, lateral, roadX, roadYaw, roadY, biomeAt } from '../world/path.js';
import { world } from '../world/world.js';
import { buildCar, buildTrailer, DECK_Y } from './vehicleModel.js';
import { Humanoid, LOOKS } from './humanoid.js';
import { fx, PC } from '../core/particles.js';

LOOKS.driver = { skin: 0xc08a62, shirt: 0x46617a, sleeve: .5, pants: 0x3a4250, shoes: 0x4a2c1a, hat: 'cowboy', hatC: 0x8a6240, vest: 0x5a4030, eye: 0x1a1210, eyeGlow: 1, human: 1, beard: 0x3a2a1c };
const f = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), WB = 3.05;
const surf = (x, z) => { const e = lateral(x, -z) / 5.05; return height(x, z) + (Math.abs(e) < 1 ? .05 + (1 - e * e) * .05 : 0); };

export const car = {
  up: { engine: 0, armor: 0, ram: 0, tank: 0, lights: 0, deck: 0 }, fuel: 38, hull: 100, driving: false, cruise: false, v: 0, throttle: 0, res: 0, seats: [null, null, null, null],
  /** Fill the tank; anything over goes to the grinder's reserve and feeds back in later. */
  addFuel(n) { if (G.net.client) { G.net.send('fuel', +n.toFixed(2)); return; } const k = Math.min(n, this.fuelMax - this.fuel); this.fuel += k; this.res = Math.min(80, this.res + n - k); if (this.fuel > 1) this.dry = false; },
  get fuelMax() { return 60 + [0, 30, 70][this.up.tank]; }, get hullMax() { return 100 + [0, 60, 140][this.up.armor]; }, get topSpeed() { return [27, 33, 40][this.up.engine]; },
  init(scene) {
    this.scene = scene; this.m = buildCar(); this.root = this.m.root; this.root.rotation.order = 'YXZ'; scene.add(this.root);
    this.box = new BoxGroup(0, 0, 0, 0, [{ x0: -.95, y0: .15, z0: -2.55, x1: .95, y1: .95, z1: 2.55 }, { x0: -.74, y0: .9, z0: -.75, x1: .74, y1: 1.5, z1: 2.25 }], 'car'); groups.add(this.box);
    this.spot = new THREE.SpotLight(0xffe2b0, 0, 95, .62, .65, 1.35); this.spot.position.set(0, .75, -2.4); this.spot.target.position.set(0, -.6, -20); this.m.body.add(this.spot, this.spot.target);
    this.cones = [-1, 1].map(s => { const c = new THREE.Mesh(new THREE.ConeGeometry(2.3, 13, 22, 1, true).translate(0, -6.5, 0).rotateX(Math.PI / 2 ), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float d; varying vec3 n, v; void main(){ d = -position.z / 13.0; vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float d; varying vec3 n, v; uniform float k; void main(){ float e = pow(abs(dot(n, v)), 1.6); gl_FragColor = vec4(vec3(1.0, .85, .6) * k * e * pow(1.0 - d, 2.2) * .22, 1.0); }' })); c.position.set(s * .71, .635, -2.5); this.m.body.add(c); return c; });
    this.driver = new Humanoid('driver'); this.driver.root.position.set(-.38, -.31, .16); this.driver.root.visible = false; this.m.body.add(this.driver.root);
    this.deckBox = new BoxGroup(0, 0, 0, 0, [], 'deck'); groups.add(this.deckBox); this.setDeck(0); this.reset(12);
  },
  setDeck(l) { const old = this.t; this.up.deck = l; const t = this.t = buildTrailer(l); t.root.rotation.order = 'YXZ'; this.scene.add(t.root); if (old) { t.root.position.copy(old.root.position); t.root.rotation.copy(old.root.rotation); for (const c of [...old.root.children]) if (c.userData.piece) t.root.add(c); this.scene.remove(old.root); } this.onDeck?.(t); },
  applyUpgrades() { const u = this.up, m = this.m.up; m.ram.visible = u.ram > 0; m.armor1.visible = u.armor > 0; m.armor2.visible = u.armor > 1; m.engine1.visible = u.engine > 0; m.engine2.visible = u.engine > 1; m.lights.visible = u.lights > 0; if (this.t.cz !== [7, 9, 10][u.deck]) this.setDeck(u.deck); },
  reset(s, d = 2.2) { const y = roadYaw(s); this.yaw = this.ty = y; this.cx = roadX(s) + Math.cos(y) * d; this.cz = -s - Math.sin(y) * d; this.vx = this.vz = 0; this.v = 0; this.steer = 0; this.bob = this.bobV = 0; this.sp = this.sr = 0; this.cruise = false; this.place(1); },
  get s() { return -this.cz; },
  /** Repaint: swaps the body colour in the baked vertex colours. */
  setPaint(hex) { const n = new THREE.Color(hex); this.m.body.traverse(o => { const g = o.isMesh && o.geometry.attributes.color; if (!g) return; let I = o.userData.paint; if (!I) { const b = new THREE.Color(0x2f7772); I = []; for (let i = 0; i < g.count; i++) if (Math.abs(g.getX(i) - b.r) + Math.abs(g.getY(i) - b.g) + Math.abs(g.getZ(i) - b.b) < .004) I.push(i); o.userData.paint = I; } if (!I.length) return; for (const i of I) g.setXYZ(i, n.r, n.g, n.b); g.needsUpdate = true; }); },
  setDriver(look) { if (this.look === look) return; this.look = look; this.m.body.remove(this.driver.root); const old = this.driver.root; this.driver = new Humanoid(look); this.driver.root.position.copy(old.position); this.driver.root.visible = old.visible; this.m.body.add(this.driver.root); },
  fwd(o = f) { return o.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); },
  damage(n, quiet) { if (n <= 0) return; if (G.net.client) { if (!quiet) G.shake = Math.max(G.shake, clamp(n / 18, .1, .8)); if ((this.dq = (this.dq || 0) + n) > 1.5) { G.net.send('dmg', +this.dq.toFixed(1)); this.dq = 0; } return; } n *= [1, .7, .5][this.up.armor]; this.hull = Math.max(0, this.hull - n); if (!quiet) { G.shake = Math.max(G.shake, clamp(n / 18, .1, .8)); } if (this.hull <= 0 && !this.broken) { this.broken = true; this.cruise = false; G.audio?.play('breakdown'); G.ui?.toast('Engine is dead. Repair it with scrap.', 'bad'); } },
  // ---- co-op ------------------------------------------------------------
  /** Motion from whoever is simulating the car. */
  remote(a) { this.nt = { x: a[0], z: a[1], yaw: a[2], ty: a[3], st: a[4], vx: a[5], vz: a[6], th: a[7], t: 0 }; const f = a[11] | 0; this.cruise = !!(f & 2); this.brakeOn = !!(f & 4); if (G.net.client) this.vitals(a); },
  vitals(a) { this.fuel = a[8]; this.res = a[9]; this.hull = a[10]; this.broken = !!(a[11] & 1); this.dry = this.fuel <= 0; },
  /** Follow a remote driver smoothly instead of simulating. */
  follow(dt) {
    const n = this.nt; if (!n) return this.place(dt); n.t += dt; const e = Math.min(n.t, .22), px = n.x + n.vx * e, pz = n.z + n.vz * e, k = 1 - Math.exp(-9 * dt), dx = px - this.cx, dz = pz - this.cz; if (dx * dx + dz * dz > 150) { this.cx = px; this.cz = pz; this.yaw = n.yaw; this.ty = n.ty; } else { this.cx += n.vx * dt + (dx - n.vx * dt) * k; this.cz += n.vz * dt + (dz - n.vz * dt) * k; this.yaw = wrapPi(this.yaw + wrapPi(n.yaw - this.yaw) * k); this.ty = wrapPi(this.ty + wrapPi(n.ty - this.ty) * k); }
    this.steer = damp(this.steer, n.st, 10, dt); this.throttle = damp(this.throttle, n.th, 8, dt); this.vx = n.vx; this.vz = n.vz; const f = this.fwd(), vf = n.vx * f.x + n.vz * f.z, vl = -n.vx * f.z + n.vz * f.x; this.v = vf; this.slip = vl; this.off = Math.abs(lateral(this.cx, this.s)) > 5.4; this.tx = this.cx - f.x * 1.32 + Math.sin(this.ty) * this.t.hitch; this.tz = this.cz - f.z * 1.32 + Math.cos(this.ty) * this.t.hitch;
    if (!G.net.client) { if (this.driving || this.cruise) this.fuel = Math.max(0, this.fuel - Math.abs(vf) * dt * .0105 * (this.off ? 1.35 : 1) - dt * .004); if (this.res > 0 && this.fuel < this.fuelMax - .5) { const q = Math.min(this.res, dt * 4, this.fuelMax - this.fuel); this.res -= q; this.fuel += q; } }
    this.place(dt, 0, n.th); this.effects(dt, vf, vl, this.off);
  },
  update(dt, inp) {
    const fw = this.fwd(), rx = -fw.z, rz = fw.x; let vf = this.vx * fw.x + this.vz * fw.z, vl = this.vx * rx + this.vz * rz;
    const lat = lateral(this.cx, this.s), off = Math.abs(lat) > 5.4, alive = !this.broken && this.fuel > 0; let th = 0, st = 0, hb = false, br = false;
    if (inp) { th = inp.throttle; st = inp.steer; hb = inp.brake; if (Math.abs(th) > .1 && this.cruise && th < 0) this.cruise = false; if (this.cruise && Math.abs(st) > .3) this.cruise = false; }
    if (this.cruise && alive && !(inp && Math.abs(inp.throttle) > .1)) {
      let lane = 2.2; for (const g of groups) if (g.tag === 'wreck') { const ds = -g.z - this.s; if (ds > -4 && ds < 42) { const l = lateral(g.x, -g.z); if (Math.abs(l - 2.2) < 3.4) lane = l > 0 ? -2.4 : 2.6; } }
      this.lane = damp(this.lane ?? 2.2, lane, 1.4, dt); const look = 9 + Math.abs(vf) * .7, s2 = this.s + look, y2 = roadYaw(s2), tx = roadX(s2) + Math.cos(y2) * this.lane - this.cx, tz = -s2 - Math.sin(y2) * this.lane - this.cz; st = clamp(wrapPi(Math.atan2(-tx, -tz) - this.yaw) * -2.6, -1, 1); th = clamp((11 - vf) * .5, -.4, .8); if (this.s > G.goal - 40) this.cruise = false;
    }
    if (!alive) th = th > 0 ? 0 : th; this.throttle = damp(this.throttle, th, 8, dt); this.brakeOn = hb || (th < 0 && vf > 1);
    const load = 1 / (1 + (this.weight || 0) * .004), top = this.topSpeed * (off ? .56 : 1) * (this.hull < this.hullMax * .25 ? .75 : 1);
    if (th > 0) vf += th * [6.6, 8.4, 10.6][this.up.engine] * load * clamp(1.12 - vf / top, 0, 1) * dt; else if (th < 0) vf += (vf > .6 ? th * 14 : th * 5 * clamp(1 + vf / 7, 0, 1)) * dt;
    if (hb) vf -= sign(vf) * Math.min(Math.abs(vf), 11 * dt); vf -= vf * (off ? .32 : .045) * dt + sign(vf) * Math.min(Math.abs(vf), (inp || this.cruise ? .5 : 5.5) * dt); if (vf > top) vf = damp(vf, top, 1.6, dt);
    this.steer = damp(this.steer, st * lerp(.62, .085, smooth(0, 32, Math.abs(vf))), 7, dt); const yr = -vf / WB * Math.tan(this.steer);
    this.yaw = wrapPi(this.yaw + yr * dt + (hb ? -vl * .03 * dt : 0)); const grip = hb ? 1.6 : off ? 4 : 9; vl *= Math.exp(-grip * dt); vl += yr * vf * (hb ? .5 : .12) * dt;
    const f2 = this.fwd(); this.vx = f2.x * vf - f2.z * vl; this.vz = f2.z * vf + f2.x * vl; this.v = vf; this.slip = vl; this.cx += this.vx * dt; this.cz += this.vz * dt;
    if (alive && !G.net.client && (inp || this.cruise)) this.fuel = Math.max(0, this.fuel - Math.abs(vf) * dt * .0105 * (off ? 1.35 : 1) - dt * .004); if (this.fuel <= 0 && !this.dry) { this.dry = true; this.cruise = false; G.audio?.play('breakdown'); G.ui?.toast('Out of fuel. Pour in a fuel can.', 'bad'); } if (this.fuel > 0) this.dry = false;
    if (!G.net.client && this.res > 0 && this.fuel < this.fuelMax - .5) { const k = Math.min(this.res, dt * 4, this.fuelMax - this.fuel); this.res -= k; this.fuel += k; }
    this.off = off; this.collide(dt, vf); this.trailer(dt, vf); this.place(dt, yr * vf, th); this.effects(dt, vf, vl, off);
  },
  collide(dt, vf) {
    this.box.off = this.deckBox.off = true; const F = this.fwd(), T = this.t; let hitN = 0;
    for (const z of [-1.55, 0, 1.55]) {
      p.set(this.cx - F.x * (z - 1.5), 0, this.cz - F.z * (z - 1.5)); p.y = surf(p.x, p.z); q.copy(p); const r = resolve(p, .97, 1.3, .42); if (r.hit) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d > .001) { this.cx += dx; this.cz += dz; const nx = dx / d, nz = dz / d, vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx * 1.25; this.vz -= vn * nz * 1.25; hitN = Math.max(hitN, -vn); } } }
      world.near(p.x, p.z, .95, (o, dx, dz) => {
        const sp = Math.hypot(this.vx, this.vz); if (o.P.ghost && !o.P.soft) return; const brk = o.P.soft || (o.hp < 1e8 && sp > 9);
        if (brk) { if (sp < 1.5 && !o.P.soft) return; if (sp < .8) return; world.removeProp(o); const c = o.name.startsWith('sag') || o.name === 'pear' ? 0x5f7f48 : o.name === 'crystal' ? 0x40ffa0 : 0x6a5440; fx.debris(q.set(o.x, o.y + .8, o.z), c, 12, 7, .16); fx.puff(q, { n: 6, s1: 2.4, vy: 1 }); G.audio?.play('smash', { v: clamp(sp / 16, .3, 1) }); G.shake = Math.max(G.shake, .25); const k = o.name === 'bush' ? .99 : o.P.soft ? .93 : .74; this.vx *= k; this.vz *= k; if (o.name !== 'bush') this.damage((o.P.soft ? 1.2 : 7) * (this.up.ram ? .25 : 1), true); return; }
        const d = Math.hypot(dx, dz) || .01, pen = .95 + o.r * .85 - d; if (pen <= 0) return; const nx = -dx / d, nz = -dz / d; this.cx += nx * pen; this.cz += nz * pen; const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx * 1.3; this.vz -= vn * nz * 1.3; hitN = Math.max(hitN, -vn); }
      });
    }
    if (hitN > 3 && !(this.hitCd > 0)) { this.hitCd = .5; this.damage((hitN - 2.5) * 2.1 * (this.up.ram ? .35 : 1)); G.audio?.play('crash', { v: clamp(hitN / 14, .3, 1) }); this.fwd(q); fx.sparks(p.set(this.cx + q.x * 4, surf(this.cx, this.cz) + .7, this.cz + q.z * 4), 16); this.bobV -= hitN * .05; if (hitN > 14 && this.driving) G.player?.hurt((hitN - 13) * 2.4, 'crash'); } this.hitCd = (this.hitCd || 0) - dt;
    this.box.off = this.deckBox.off = false;
  },
  trailer(dt, vf) {
    const F = this.fwd(), T = this.t, hx = this.cx - F.x * 1.32, hz = this.cz - F.z * 1.32, L = T.hitch + T.axle; const d = wrapPi(this.yaw - this.ty);
    this.ty += vf >= 0 ? vf / L * Math.sin(d) * dt : d * Math.min(1, -vf * .22 * dt); const e = wrapPi(this.ty - this.yaw), mx = 1.2; if (Math.abs(e) > mx) this.ty = this.yaw + sign(e) * mx;
    this.box.off = this.deckBox.off = true; const bx = Math.sin(this.ty), bz = Math.cos(this.ty); let mv = false; for (const z of [-T.L * .3, T.L * .32]) { p.set(hx + bx * (T.hitch + z), 0, hz + bz * (T.hitch + z)); p.y = surf(p.x, p.z); q.copy(p); const r = resolve(p, T.W * .5, 1.2, .42); let dx = p.x - q.x, dz = p.z - q.z; world.near(p.x, p.z, T.W * .46, (o, ox, oz) => { if (o.P.soft) { if (Math.abs(vf) > .8) { world.removeProp(o); fx.debris(q.set(o.x, o.y + .6, o.z), 0x5f7f48, 7, 5, .14); } return; } if (o.P.ghost) return; const l = Math.hypot(ox, oz) || .01, pen = T.W * .46 + o.r * .8 - l; if (pen > 0) { dx -= ox / l * pen; dz -= oz / l * pen; } }); if (Math.hypot(dx, dz) > .002) { mv = true; this.ty = Math.atan2(q.x + dx - hx, q.z + dz - hz); this.vx = this.vx * (1 - dt * 3) + dx * .4; this.vz = this.vz * (1 - dt * 3) + dz * .4; } }
    this.box.off = this.deckBox.off = false; this.tx = hx + Math.sin(this.ty) * T.hitch; this.tz = hz + Math.cos(this.ty) * T.hitch;
  },
  place(dt, latA = 0, th = 0) {
    if (dt === 1) { const F = this.fwd(); this.tx = this.cx - F.x * (1.32 + this.t.hitch); this.tz = this.cz - F.z * (1.32 + this.t.hitch); }
    const F = this.fwd(), X = this.cx + F.x * 1.5, Z = this.cz + F.z * 1.5, rx = -F.z, rz = F.x, h = (a, b) => surf(X + F.x * a + rx * b, Z + F.z * a + rz * b), fl = h(1.55, -.8), fr = h(1.55, .8), bl = h(-1.5, -.8), br = h(-1.5, .8), y = (fl + fr + bl + br) / 4, k = dt === 1 ? 1 : 1 - Math.exp(-14 * dt);
    this.y = (this.y ?? y) + (y - (this.y ?? y)) * k; this.pitch = lerp(this.pitch || 0, Math.atan2((fl + fr - bl - br) / 2, WB), k); this.roll = lerp(this.roll || 0, Math.atan2((fr + br - fl - bl) / 2, 1.6), k);
    const r = this.root; r.position.set(X, this.y, Z); r.rotation.set(this.pitch, this.yaw, this.roll); this.box.set(X, this.y, Z, this.yaw); this.box.sz = -Math.tan(this.pitch); this.box.sx = Math.tan(this.roll);
    // sprung body
    const rough = Math.abs(this.v) * (this.off ? .05 : .006); if (dt < 1) { this.bobV += (-this.bob * 130 - this.bobV * 9 + (noise(this.s * .9, 3) + noise(this.s * 2.3, 8)) * rough * 24) * dt; this.bob += this.bobV * dt; this.sp = damp(this.sp, th * .022 - (this.brakeOn ? .035 : 0) * Math.min(1, Math.abs(this.v) / 5), 5, dt); this.sr = damp(this.sr, clamp(latA * .006, -.06, .06), 6, dt); }
    const idle = (this.driving || this.cruise) && !this.broken && this.fuel > 0 ? Math.sin(performance.now() * .05) * .0014 : 0; this.m.body.position.y = clamp(this.bob, -.09, .1) + idle; this.m.body.rotation.set(this.sp, 0, -this.sr);
    for (const w of this.m.wheels) { if (dt < 1) w.userData.spin.rotation.x -= this.v * dt / .37; if (w.userData.front) w.rotation.y = -this.steer; } this.m.steer.rotation.z = -this.steer * 4; this.m.steer.rotation.order = 'XYZ';
    const T = this.t, bx = Math.sin(this.ty), bz = Math.cos(this.ty), a = surf(this.tx - bx * T.L * .4, this.tz - bz * T.L * .4), c = surf(this.tx + bx * T.L * .4, this.tz + bz * T.L * .4), l = surf(this.tx - bz * T.W * .4, this.tz + bx * T.W * .4), rr = surf(this.tx + bz * T.W * .4, this.tz - bx * T.W * .4);
    this.tpy = lerp(this.tpy ?? 0, (a + c + l + rr) / 4, k); this.tpp = lerp(this.tpp || 0, Math.atan2(a - c, T.L * .8), k); this.tpr = lerp(this.tpr || 0, Math.atan2(rr - l, T.W * .8), k); if (dt === 1) this.tpy = (a + c + l + rr) / 4;
    T.root.position.set(this.tx, this.tpy, this.tz); T.root.rotation.set(this.tpp, this.ty, this.tpr); this.deckBox.set(this.tx, this.tpy, this.tz, this.ty); this.deckBox.sz = -Math.tan(this.tpp); this.deckBox.sx = Math.tan(this.tpr); if (dt < 1) for (const w of T.wheels) w.rotation.x -= this.v * dt / .345;
  },
  effects(dt, vf, vl, off) {
    const sp = Math.abs(vf), on = (this.driving || this.cruise) && this.fuel > 0 && !this.broken, nite = smooth(.12, .5, G.night) + G.storm * .6, li = on ? clamp(nite) : 0; this.li = damp(this.li || 0, li, 5, dt); const RL = this.up.lights;
    this.spot.intensity = this.li * (RL ? 900 : 420); this.spot.angle = RL ? .82 : .62; this.m.lampMat.emissiveIntensity = this.li * 9 + (on ? .3 : 0); for (const c of this.cones) { c.visible = this.li > .02; c.material.uniforms.k.value = this.li * (1 + G.storm); } const tl = (this.brakeOn ? 5 : 0) + this.li * 1.6 + .08; this.m.tailMat.emissiveIntensity = tl; this.t.tail.emissiveIntensity = tl;
    if (sp > 3) { const n = off ? .9 : .16, A = clamp(sp / 22) * n + (Math.abs(vl) > 2 ? .6 : 0); for (const w of this.m.wheels) if (R() < A * dt * 34) { w.getWorldPosition(p); p.y = surf(p.x, p.z) + .12; fx.puff(p, { c: PC.dust, s0: .35, s1: 1.4 + sp * .1, life: 1.5, a: off ? .36 : .16, vx: this.vx * .2, vz: this.vz * .2, vy: .9, j: 1.1 }); } for (const w of this.t.wheels) if (R() < A * dt * 22) { w.getWorldPosition(p); p.y = surf(p.x, p.z) + .12; fx.puff(p, { c: PC.dust, s0: .4, s1: 1.8 + sp * .1, life: 1.7, a: off ? .34 : .15, vx: this.vx * .15, vz: this.vz * .15, vy: .9, j: 1.1 }); } }
    if (on && R() < dt * (4 + Math.abs(this.throttle) * 16)) { this.m.body.localToWorld(p.set(-.55, .27, 2.75)); fx.puff(p, { c: PC.steam, s0: .08, s1: .55, life: .8, a: .12 + Math.abs(this.throttle) * .1, vy: .3, j: .3, spread: .02 }); }
    const h = this.hull / this.hullMax; if (h < .4 && R() < dt * (this.broken ? 14 : 7)) { this.m.body.localToWorld(p.set(0, .95, -1.7)); fx.puff(p, { c: h < .15 ? PC.dark : PC.smoke, s0: .2, s1: 1.8, life: 1.7, a: .4, vy: 1.7, j: .5 }); }
    const pl = G.player, se = pl?.driving ? pl.seat || 0 : 0; this.driver.root.position.set(se & 1 ? .38 : -.38, -.31, se > 1 ? 1.03 : .16); this.driver.root.visible = !!pl?.driving && G.camMode !== 'cockpit' || G.mode === 'menu'; if (this.driver.root.visible) { this.driver.animate(dt, 'sit', 0, { look: -this.steer }); this.driver.bones[3].rotation.x = 1.0 + this.steer * .5; this.driver.bones[5].rotation.x = 1.0 - this.steer * .5; }
  },
};
