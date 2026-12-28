// Yaw-rotated groups of axis-aligned boxes: enough for buildings, the car and everything built on the platform.
import * as THREE from 'three';
import { height } from '../world/path.js';

export const groups = new Set();
export class BoxGroup {
  constructor(x, y, z, yaw, boxes = [], tag = '') { this.boxes = boxes; this.tag = tag; this.sx = 0; this.sz = 0; this.set(x, y, z, yaw); this.bound(); }
  set(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); return this; }
  bound() { let r = 0; for (const b of this.boxes) r = Math.max(r, Math.hypot(Math.max(Math.abs(b.x0), Math.abs(b.x1)), Math.max(Math.abs(b.z0), Math.abs(b.z1)))); this.r = r; return this; }
  local(p, o) { const dx = p.x - this.x, dz = p.z - this.z; o.x = dx * this.c - dz * this.s; o.z = dx * this.s + dz * this.c; o.y = p.y - this.y - (o.z * this.sz + o.x * this.sx); return o; }
  world(p, o) { const x = p.x, z = p.z, y = p.y; o.x = this.x + x * this.c + z * this.s; o.z = this.z - x * this.s + z * this.c; o.y = this.y + y + z * this.sz + x * this.sx; return o; }
}
const L = new THREE.Vector3(), D = new THREE.Vector3(), O = new THREE.Vector3();

/** Push a standing cylinder (feet at p) out of every box; returns the ground under it. */
export function resolve(p, r, h, step, skip) {
  let ground = height(p.x, p.z), on = null, hit = null, hitBox = null;
  for (const g of groups) {
    if (g === skip || g.off) continue;
    const dx = p.x - g.x, dz = p.z - g.z, R = g.r + r; if (dx * dx + dz * dz > R * R) continue;
    g.local(p, L); let moved = false;
    for (const b of g.boxes) {
      if (b.off) continue;
      if (L.y + h <= b.y0) continue;
      const cx = L.x < b.x0 ? b.x0 : L.x > b.x1 ? b.x1 : L.x, cz = L.z < b.z0 ? b.z0 : L.z > b.z1 ? b.z1 : L.z;
      const ex = L.x - cx, ez = L.z - cz, d2 = ex * ex + ez * ez;
      if (d2 >= r * r) continue;
      if (b.y1 <= L.y + step) {
        if (d2 < r * r * .6) { const gy = g.y + b.y1 + L.z * g.sz + L.x * g.sx; if (gy > ground) { ground = gy; on = g; } }
        continue;
      }
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; L.x += ex * k; L.z += ez * k; }
      else {
        const a = L.x - b.x0, c = b.x1 - L.x, e = L.z - b.z0, f = b.z1 - L.z, m = Math.min(a, c, e, f);
        if (m === a) L.x = b.x0 - r; else if (m === c) L.x = b.x1 + r; else if (m === e) L.z = b.z0 - r; else L.z = b.z1 + r;
      }
      moved = true; hit = g; hitBox = b;
    }
    if (moved) { const y = p.y; g.world(L, p); p.y = y; }
  }
  return RES.set(ground, on, hit, hitBox);
}
const RES = { ground: 0, on: null, hit: null, box: null, set(a, b, c, d) { this.ground = a; this.on = b; this.hit = c; this.box = d; return this; } };

/** Ray against boxes and terrain. Returns {t, g, box, n} or null. */
export function raycast(o, d, max = 200, opt = {}) {
  let best = max, res = null;
  for (const g of groups) {
    if (g === opt.skip || g.off) continue;
    const dx = g.x - o.x, dz = g.z - o.z, along = dx * d.x + dz * d.z;
    if (along < -g.r || along > best + g.r) continue;
    const dh2 = d.x * d.x + d.z * d.z, t0 = dh2 > 1e-6 ? along / dh2 : 0, qx = dx - d.x * t0, qz = dz - d.z * t0;
    if (dh2 > 1e-6 && qx * qx + qz * qz > g.r * g.r + 1) continue;
    g.local(o, L); D.set(d.x * g.c - d.z * g.s, d.y, d.x * g.s + d.z * g.c);
    for (const b of g.boxes) {
      if (b.off || (opt.glass === false && b.tag === 'glass')) continue;
      let t1 = 0, t2 = best, ax = -1, ok = true;
      for (let k = 0; k < 3; k++) {
        const oo = k === 0 ? L.x : k === 1 ? L.y : L.z, dd = k === 0 ? D.x : k === 1 ? D.y : D.z, lo = k === 0 ? b.x0 : k === 1 ? b.y0 : b.z0, hi = k === 0 ? b.x1 : k === 1 ? b.y1 : b.z1;
        if (Math.abs(dd) < 1e-7) { if (oo < lo || oo > hi) { ok = false; break; } continue; }
        let a = (lo - oo) / dd, c = (hi - oo) / dd; if (a > c) [a, c] = [c, a];
        if (a > t1) { t1 = a; ax = k; } if (c < t2) t2 = c; if (t1 > t2) { ok = false; break; }
      }
      if (ok && ax >= 0 && t1 < best) { best = t1; O.set(ax === 0 ? -Math.sign(D.x) : 0, ax === 1 ? -Math.sign(D.y) : 0, ax === 2 ? -Math.sign(D.z) : 0); res = { t: t1, g, box: b, n: new THREE.Vector3(O.x * g.c + O.z * g.s, O.y, -O.x * g.s + O.z * g.c) }; }
    }
  }
  if (opt.terrain !== false && d.y < .35) {
    let t = 0; const st = 1.5;
    while (t < best) { t += st + t * .02; const y = o.y + d.y * t; if (y < height(o.x + d.x * t, o.z + d.z * t)) {
      let a = Math.max(0, t - st - t * .02), b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; o.y + d.y * m < height(o.x + d.x * m, o.z + d.z * m) ? b = m : a = m; }
      if (b < best) { best = b; res = { t: b, g: null, n: new THREE.Vector3(0, 1, 0), terrain: true }; } break; } if (y > 60 && d.y > 0) break; }
  }
  return res;
}
/** Is the straight line between two points free of solid boxes? */
export function clear(a, b, skip) { D.copy(b).sub(a); const l = D.length(); const dir = D.multiplyScalar(1 / l).clone(); return !raycast(a, dir, l - .2, { skip, glass: false, terrain: false }); }
