// Geometry toolkit: rounded boxes, lofted tubes, and a Builder that batches parts by material.
import * as THREE from 'three';
import { M, TILE } from './materials.js';

const C = new THREE.Color(), V = new THREE.Vector3(), NM = new THREE.Matrix3(), MX = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

export function rbox(w, h, d, r = .03, seg = 1) {
  const s = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, s, s, s).toNonIndexed();
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  r = Math.min(r, w / 2, h / 2, d / 2);
  const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r, half = .5 / s;
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i);
    const fn = [n.getX(i), n.getY(i), n.getZ(i)], sx = Math.sign(V.x), sy = Math.sign(V.y), sz = Math.sign(V.z);
    const ax = Math.abs(V.x), ay = Math.abs(V.y), az = Math.abs(V.z);
    const k = v => Math.max(0, (v - half) / (.5 - half));
    const nx = k(ax) * sx, ny = k(ay) * sy, nz = k(az) * sz, l = Math.hypot(nx, ny, nz) || 1;
    p.setXYZ(i, bx * sx * (ax > half ? 1 : 0) + nx / l * r, by * sy * (ay > half ? 1 : 0) + ny / l * r, bz * sz * (az > half ? 1 : 0) + nz / l * r);
    n.setXYZ(i, nx / l, ny / l, nz / l);
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
    if (Math.abs(fn[0]) > .5) uv.setXY(i, Z, Y); else if (Math.abs(fn[1]) > .5) uv.setXY(i, X, Z); else uv.setXY(i, X, Y);
  }
  return g;
}

/** Tube through elliptical rings: {y,x,z,rx,rz,c,p}; p squares the cross-section (2 = round). */
export function loft(rings, seg = 12, { capA = true, capB = true } = {}) {
  const pos = [], uv = [], col = [], idx = [], ringOf = [];
  rings.forEach((r, j) => {
    C.set(r.c ?? 0xffffff); const g = r.glow || 1, e = 2 / (r.p || 2);
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push((r.x || 0) + Math.sign(ca) * Math.abs(ca) ** e * r.rx, r.y, (r.z || 0) + Math.sign(sa) * Math.abs(sa) ** e * (r.rz ?? r.rx));
      uv.push(i / seg * 2, r.y * 2); col.push(C.r * g, C.g * g, C.b * g); ringOf.push(j);
    }
  });
  const w = seg + 1, up = rings[rings.length - 1].y > rings[0].y;
  const tri = (a, b, c) => up ? idx.push(a, b, c) : idx.push(a, c, b);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; tri(a, c, b); tri(b, c, d); }
  const cap = (j, flip) => {
    const r = rings[j], k = pos.length / 3; C.set(r.c ?? 0xffffff); const g = r.glow || 1;
    pos.push(r.x || 0, r.y, r.z || 0); uv.push(0, 0); col.push(C.r * g, C.g * g, C.b * g); ringOf.push(j);
    for (let i = 0; i < seg; i++) flip ? tri(k, j * w + i, j * w + i + 1) : tri(k, j * w + i + 1, j * w + i);
  };
  if (capA) cap(0, true); if (capB) cap(rings.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // Weld the seam's normals so no crease shows.
  const n = g.attributes.normal;
  for (let j = 0; j < rings.length; j++) { const a = j * w, b = a + seg; V.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, V.x, V.y, V.z); n.setXYZ(b, V.x, V.y, V.z); }
  g.userData.ringOf = ringOf;
  return g;
}

const cache = new Map();
const cached = (k, f) => { let g = cache.get(k); if (!g) cache.set(k, g = f()); return g; };

export class Builder {
  constructor() { this.parts = {}; this.cols = []; this.loots = []; this.spawns = []; this.lights = []; this.signs = []; this.uses = []; this.meta = {}; this.m = new THREE.Matrix4(); this.stack = []; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.stack.push(this.m.clone()); this.m.multiply(MX.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(s, s, s))); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
  yaw() { return Math.atan2(this.m.elements[8], this.m.elements[0]); }

  /** Append any geometry. opts: c colour, glow multiplier, rx ry rz, sx sy sz, tile override. */
  geo(mk, g, x = 0, y = 0, z = 0, o = {}) {
    const part = this.parts[mk] || (this.parts[mk] = { p: [], n: [], u: [], c: [], i: [] });
    MX.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')), new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)).premultiply(this.m);
    NM.getNormalMatrix(MX);
    const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, CL = g.attributes.color, base = part.p.length / 3, gl = o.glow || 1;
    C.set(o.c ?? 0xffffff);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(MX); part.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); part.n.push(V.x, V.y, V.z);
      const us = o.us || 1, uo = o.uo || 0;
      if (UV) o.rot ? part.u.push(UV.getY(i) * us + uo, UV.getX(i) * us) : part.u.push(UV.getX(i) * us + uo, UV.getY(i) * us); else part.u.push(0, 0);
      if (CL) part.c.push(CL.getX(i) * C.r * gl, CL.getY(i) * C.g * gl, CL.getZ(i) * C.b * gl); else part.c.push(C.r * gl, C.g * gl, C.b * gl);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) part.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) part.i.push(base + i);
    return this;
  }
  /** Box by centre x/z and BOTTOM y. opts.col adds a collider; opts.r rounds the edges. */
  box(mk, w, h, d, x, y, z, o = {}) {
    const g = o.r ? cached(`r${w},${h},${d},${o.r},${o.seg || 1}`, () => rbox(w, h, d, o.r, o.seg || 1)) : cached(`b${w},${h},${d}`, () => {
      const b = new THREE.BoxGeometry(w, h, d), p = b.attributes.position, n = b.attributes.normal, u = b.attributes.uv;
      for (let i = 0; i < p.count; i++) Math.abs(n.getX(i)) > .5 ? u.setXY(i, p.getZ(i), p.getY(i)) : Math.abs(n.getY(i)) > .5 ? u.setXY(i, p.getX(i), p.getZ(i)) : u.setXY(i, p.getX(i), p.getY(i));
      return b;
    });
    this.geo(mk, g, x, y + h / 2, z, { us: 1 / (o.tile || TILE[mk] || 1), uo: (x * 3.7 + z * 1.9) % 1, ...o });
    if (o.col) this.col(w, h, d, x, y, z, o);
    return this;
  }
  cyl(mk, rt, rb, h, x, y, z, o = {}) {
    const s = o.seg || 14, g = cached(`c${rt},${rb},${h},${s},${o.open || 0}`, () => { const c = new THREE.CylinderGeometry(rt, rb, h, s, 1, !!o.open), u = c.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.max(rt, rb) * 6, u.getY(i) * h); return c; });
    this.geo(mk, g, x, o.rx || o.rz ? y : y + h / 2, z, { us: 1 / (o.tile || TILE[mk] || 1), ...o });
    if (o.col) this.col(rb * 1.8, h, rb * 1.8, x, y, z);
    return this;
  }
  sph(mk, r, x, y, z, o = {}) { return this.geo(mk, cached(`s${r},${o.seg || 14}`, () => new THREE.SphereGeometry(r, o.seg || 14, Math.ceil((o.seg || 14) * .7))), x, y, z, o); }
  torus(mk, R, r, x, y, z, o = {}) { return this.geo(mk, cached(`t${R},${r},${o.seg || 20},${o.arc || 0}`, () => new THREE.TorusGeometry(R, r, 8, o.seg || 20, o.arc || Math.PI * 2)), x, y, z, o); }
  /** Thin bar between two points. */
  bar(mk, r, a, b, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const g = cached(`c${r},${r},1,${o.seg || 8},bar`, () => new THREE.CylinderGeometry(r, r, 1, o.seg || 8)).clone();
    g.applyMatrix4(MX.compose(A.clone().add(B).multiplyScalar(.5), Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()), new THREE.Vector3(1, L, 1)));
    return this.geo(mk, g, 0, 0, 0, o);
  }
  col(w, h, d, x, y, z, o = {}) {
    const min = new THREE.Vector3(1e9, 1e9, 1e9), max = new THREE.Vector3(-1e9, -1e9, -1e9), cr = Math.cos(o.ry || 0), sr = Math.sin(o.ry || 0);
    for (let i = 0; i < 8; i++) { const lx = (i & 1 ? .5 : -.5) * w, lz = (i & 4 ? .5 : -.5) * d; V.set(x + lx * cr + lz * sr, y + (i & 2 ? h : 0), z - lx * sr + lz * cr).applyMatrix4(this.m); min.min(V); max.max(V); }
    this.cols.push({ x0: min.x, y0: min.y, z0: min.z, x1: max.x, y1: max.y, z1: max.z, tag: o.tag });
    return this;
  }
  /** Straight wall along local x or z with rectangular openings [{a, w, y0, y1, glass}] measured from its start. */
  wall(mk, x0, z0, x1, z1, h, t, openings = [], o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0), y = o.y || 0;
    this.push(x0, y, z0, ang);
    const seg = (a, b, ya, yb) => { if (b - a < .01 || yb - ya < .01) return; this.box(mk, b - a, yb - ya, t, (a + b) / 2, ya, 0, { ...o, y: 0 }); this.col(b - a, yb - ya, t, (a + b) / 2, ya, 0); };
    let cur = 0;
    for (const q of [...openings].sort((a, b) => a.a - b.a)) {
      const a = q.a, b = q.a + q.w, lo = q.y0 || 0, hi = q.y1 || 2.2;
      seg(cur, a, 0, h); seg(a, b, 0, lo); seg(a, b, hi, h);
      const fr = o.frame ?? 0x6b5644, fm = o.frameMat || 'wood';
      this.box(fm, .1, hi - lo, t + .08, a + .03, lo, 0, { c: fr }); this.box(fm, .1, hi - lo, t + .08, b - .03, lo, 0, { c: fr }); this.box(fm, q.w + .16, .1, t + .1, (a + b) / 2, hi - .04, 0, { c: fr });
      if (lo > 0) { this.box(fm, q.w + .24, .07, t + .2, (a + b) / 2, lo - .05, 0, { c: fr });
        if (q.glass !== false) { this.box('glass', q.w, hi - lo, .03, (a + b) / 2, lo, 0, { c: q.gc ?? 0x6f8a8c }); this.col(q.w, hi - lo, .06, (a + b) / 2, lo, 0, { tag: 'glass' }); if (q.w > .9) this.box(fm, .05, hi - lo, .05, (a + b) / 2, lo, 0, { c: fr }); } }
      cur = b;
    }
    seg(cur, L, 0, h);
    return this.pop();
  }
  loot(kind, x, y, z, ry = 0, table) { const p = this.at(x, y, z); this.loots.push({ kind, x: p.x, y: p.y, z: p.z, ry: ry + this.yaw(), table }); return this; }
  spawn(x, z, y = 0) { const p = this.at(x, y, z); this.spawns.push({ x: p.x, y: p.y, z: p.z }); return this; }
  light(x, y, z, c, i = 20, r = 14, o = {}) { const p = this.at(x, y, z); this.lights.push({ x: p.x, y: p.y, z: p.z, c, i, r, ...o }); return this; }
  use(type, x, y, z, r, data = {}) { const p = this.at(x, y, z); this.uses.push({ type, x: p.x, y: p.y, z: p.z, r, yaw: this.yaw(), ox: x, oy: y, oz: z, ...data }); return this; }
  /** Textured panel (signs, posters). */
  panel(tex, w, h, x, y, z, ry = 0, o = {}) { const p = this.at(x, y, z); this.signs.push({ tex, w, h, x: p.x, y: p.y, z: p.z, ry: ry + this.yaw(), ...o }); return this; }

  geometry(mk) {
    const q = this.parts[mk], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3));
    g.setIndex(q.i); g.computeBoundingSphere();
    return g;
  }
  bake() { this.baked = Object.keys(this.parts).map(k => ({ k, g: this.geometry(k) })); this.parts = {}; return this; }
  /** New group sharing the baked geometry. */
  group() {
    if (!this.baked) this.bake();
    const G = new THREE.Group();
    for (const { k, g } of this.baked) { const m = new THREE.Mesh(g, M[k]); m.castShadow = k !== 'glass'; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 2; G.add(m); }
    for (const s of this.signs) {
      const m = new THREE.Mesh(PLANE, signMat(s)); m.scale.set(s.w, s.h, 1); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; if (s.rx) m.rotation.x = s.rx; G.add(m);
    }
    return G;
  }
}
const PLANE = new THREE.PlaneGeometry(1, 1);
const signMats = new Map();
import { patch } from './materials.js';
export function signMat(s) {
  const k = s.tex.uuid + (s.glow || 0) + (s.alpha ? 'a' : '');
  if (!signMats.has(k)) signMats.set(k, patch(new THREE.MeshStandardMaterial({ map: s.tex, roughness: .6, metalness: .1, emissive: s.glow ? 0xffffff : 0, emissiveMap: s.glow ? s.tex : null, emissiveIntensity: s.glow || 0, transparent: !!s.alpha, alphaTest: s.alpha ? .05 : 0, side: s.glow ? THREE.FrontSide : THREE.DoubleSide }), {}));
  return signMats.get(k);
}
