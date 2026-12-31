// Procedural skinned characters: one draw call each, organic lofted limbs, code-driven animation.
import * as THREE from 'three';
import { loft, rbox } from '../core/geo.js';
import { M } from '../core/materials.js';
import { rng, clamp, lerp, smooth } from '../core/util.js';

const J = [[0, .95, 0, -1], [0, 1.16, 0, 0], [0, 1.52, 0, 1], [-.205, 1.42, 0, 1], [-.225, 1.13, 0, 3], [.205, 1.42, 0, 1], [.225, 1.13, 0, 5], [-.1, .93, 0, 0], [-.105, .5, 0, 7], [.1, .93, 0, 0], [.105, .5, 0, 9]];
const C = new THREE.Color();
class Skin {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.si = []; this.sw = []; this.i = []; }
  add(g, w, o = {}) {
    if (o.m) g = g.clone().applyMatrix4(o.m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color, b = this.p.length / 3, gl = o.glow || 1; C.set(o.c ?? 0xffffff);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); this.p.push(x, y, z); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); U ? this.u.push(U.getX(i), U.getY(i)) : this.u.push(0, 0);
      const k = K ? [K.getX(i), K.getY(i), K.getZ(i)] : [1, 1, 1]; this.c.push(k[0] * C.r * gl, k[1] * C.g * gl, k[2] * C.b * gl);
      const q = typeof w === 'function' ? w(x, y, z) : [w, w, 0]; this.si.push(q[0], q[1], 0, 0); this.sw.push(1 - q[2], q[2], 0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(b + i);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.u, 2)); g.setAttribute('color', new F(this.c, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new F(this.sw, 4)); g.setIndex(this.i); return g;
  }
}
const T = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
const bar = (a, b, r0, r1, c, seg = 6) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); return loft([{ y: 0, rx: r0, c }, { y: L, rx: r1, c }], seg).applyMatrix4(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()), new THREE.Vector3(1, 1, 1))); };

export const LOOKS = {
  trucker: { skin: 0x93a07e, shirt: 0x8c3a2c, sleeve: .55, pants: 0x3b4658, shoes: 0x3a2a1e, hat: 'cap', hatC: 0x2f5a4a, stripe: 0x3a2420, eye: 0xffb040 },
  drifter: { skin: 0x9aa088, shirt: 0xb9ac8e, sleeve: .3, pants: 0x5d5040, shoes: 0x2b2420, hair: 0x3a2f26, eye: 0xffa030, torn: 1 },
  waitress: { skin: 0xa3a890, shirt: 0x6fa39a, sleeve: .22, pants: 0x6fa39a, skirt: 1, apron: 0xd8cfb8, shoes: 0xbdb39c, hair: 0x8a4a26, bun: 1, eye: 0xffc050, slim: 1 },
  worker: { skin: 0x8d9878, shirt: 0xc86a22, sleeve: .8, pants: 0x46443c, shoes: 0x2b2420, hat: 'hard', hatC: 0xd8a428, vest: 0xe8e0b0, eye: 0xffa030 },
  soldier: { skin: 0x87937a, shirt: 0x59603f, sleeve: .95, pants: 0x565a3e, shoes: 0x1e1b17, hat: 'helmet', hatC: 0x474d34, vest: 0x3e4230, eye: 0xff6a30, pack: 0x4a4f36 },
  hazmat: { skin: 0xc9b13a, shirt: 0xc9b13a, sleeve: 1, pants: 0xbda634, shoes: 0x23221e, hat: 'hood', hatC: 0xc9b13a, eye: 0x7dff9a, vest: 0x2e2e2a },
  brute: { skin: 0x7f8a68, shirt: 0x54473c, sleeve: .12, pants: 0x3a3a40, shoes: 0x1e1a17, bulk: 1.5, eye: 0xff4020, torn: 1, scar: 1 },
  bandit: { skin: 0xc08a62, shirt: 0x6a4a36, sleeve: .95, pants: 0x3c3630, shoes: 0x4a2c1a, hat: 'cowboy', hatC: 0x2c221c, vest: 0x2a2420, mask: 0xa3271d, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  trader: { skin: 0xb57f58, shirt: 0xc4663a, sleeve: .95, pants: 0x4a4238, shoes: 0x4a2c1a, hat: 'cowboy', hatC: 0xc9a66c, poncho: 0xb8462c, beard: 0x8b8274, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  mechanic: { skin: 0xb07c56, shirt: 0x3f5a72, sleeve: .5, pants: 0x3f5a72, shoes: 0x2b2420, hat: 'cap', hatC: 0xa3392a, beard: 0x3a2a1c, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  butcher: { skin: 0xc89468, shirt: 0x7a2f26, sleeve: .3, pants: 0x3c3630, apron: 0xc9b8a0, shoes: 0x2b2420, beard: 0x5a3a22, eye: 0x1a1210, eyeGlow: 1, human: 1, bulk: 1.12 },
  medic: { skin: 0x8a5a3c, shirt: 0xe8e4d8, sleeve: .95, pants: 0x3a4a52, shoes: 0x2b2420, hair: 0x1c1512, eye: 0x1a1210, eyeGlow: 1, human: 1, cross: 1 },
  cook: { skin: 0xd0a07a, shirt: 0xe4dcc8, sleeve: .4, pants: 0x4a4a50, apron: 0xf0ead8, shoes: 0x2b2420, hat: 'chef', hatC: 0xf2ecdc, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  packrat: { skin: 0xb98560, shirt: 0x6a7a4a, sleeve: .8, pants: 0x6a5a40, shoes: 0x4a2c1a, hat: 'cap', hatC: 0x8a7848, pack: 0x7a6a3e, bigpack: 1, beard: 0x8b6a4a, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  gunslinger: { skin: 0xb07c56, shirt: 0x26211e, sleeve: .95, pants: 0x3a2a20, shoes: 0x4a2c1a, hat: 'cowboy', hatC: 0x1c1815, vest: 0x6a3420, eye: 0x1a1210, eyeGlow: 1, human: 1, star: 1 },
  agent: { skin: 0xd8b090, shirt: 0x1b1d20, sleeve: .97, pants: 0x17181b, shoes: 0x0e0e0f, hair: 0x15110f, eye: 0x101010, eyeGlow: 1, human: 1, shades: 1, tie: 1 },
  sheriff: { skin: 0xc08a62, shirt: 0xb09a70, sleeve: .95, pants: 0x4a3a2a, shoes: 0x3a2418, hat: 'cowboy', hatC: 0xd8c49a, vest: 0x5a3a24, beard: 0xb0a894, star: 1, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  smith: { skin: 0x9a6a48, shirt: 0x5a5248, sleeve: .3, pants: 0x3a3632, apron: 0x5a3a24, shoes: 0x2b2420, beard: 0x2a1c14, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  keeper: { skin: 0xd0a07a, shirt: 0xe4dcc8, sleeve: .7, pants: 0x2c2826, vest: 0x7a2f26, shoes: 0x1e1a17, hair: 0x4a2f1c, eye: 0x1a1210, eyeGlow: 1, human: 1, slim: 1 },
  guard: { skin: 0xb07c56, shirt: 0x5a6a72, sleeve: .95, pants: 0x4a4238, shoes: 0x3a2418, hat: 'cowboy', hatC: 0x7a5a3a, vest: 0x3a3a34, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  folkA: { skin: 0xd0a07a, shirt: 0x8a9a6a, sleeve: .8, pants: 0x4a4a58, shoes: 0x3a2a1e, hat: 'cowboy', hatC: 0xb0905a, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  folkB: { skin: 0xb98560, shirt: 0xa84a5a, sleeve: .5, pants: 0xa84a5a, skirt: 1, shoes: 0x3a2a1e, hair: 0x2a1a12, bun: 1, slim: 1, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  folkC: { skin: 0x7a4e34, shirt: 0xc89a3c, sleeve: .4, pants: 0x3a4a5a, shoes: 0x3a2a1e, hair: 0x15100d, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  worker2: { skin: 0xb07c56, shirt: 0xb86a2a, sleeve: .8, pants: 0x46443c, shoes: 0x2b2420, hat: 'hard', hatC: 0xd8a428, vest: 0x3f6a5a, eye: 0x1a1210, eyeGlow: 1, human: 1 },
  alien: { skin: 0x8f9c94, shirt: 0x8f9c94, sleeve: 0, pants: 0x8f9c94, shoes: 0x7c8982, alien: 1, eye: 0x050706, eyeGlow: 1 },
};
const geoCache = {};
function makeGeo(name) {
  if (geoCache[name]) return geoCache[name];
  const L = LOOKS[name], s = new Skin(), bk = L.bulk || 1, sl = L.slim ? .9 : 1, al = L.alien, r = rng(name.length * 91 + 7);
  const dark = (h, k = .7) => { C.set(h).multiplyScalar(k); return C.getHex(); };
  const torsoW = (x, y) => [0, 1, smooth(.98, 1.2, y)], w = al ? .72 : sl * (1 + (bk - 1) * .8);
  // torso and pelvis
  const st = i => L.stripe && i % 2 ? L.stripe : L.shirt, rings = [];
  const prof = al ? [[.9, .085, .07], [1.0, .075, .06], [1.12, .09, .07], [1.26, .12, .085], [1.38, .13, .085], [1.45, .1, .07], [1.5, .05, .05]] : [[.9, .165, .115], [.98, .16, .112], [1.06, .158, .112], [1.14, .17, .118], [1.22, .185, .128], [1.3, .2, .134], [1.38, .205, .13], [1.44, .175, .112], [1.49, .1, .085], [1.52, .062, .066]];
  prof.forEach(([y, a, d], i) => { rings.push({ y, rx: a * w, rz: d * w, p: 2.5, z: y > 1.1 ? -.008 : 0, c: st(i) }); if (L.stripe) rings.push({ y: y + .028, rx: a * w, rz: d * w, p: 2.5, c: st(i) }); });
  s.add(loft(rings, 16), torsoW);
  if (!al) { s.add(loft([{ y: .8, rx: .15 * w, rz: .115 * w }, { y: .88, rx: .172 * w, rz: .128 * w }, { y: .985, rx: .164 * w, rz: .12 * w }], 14), 0, { c: L.pants }); s.add(loft([{ y: .955, rx: .17 * w, rz: .125 * w }, { y: .995, rx: .168 * w, rz: .123 * w }], 14), 0, { c: 0x2a1d14 }); s.add(rbox(.05, .04, .02, .006), 0, { m: T(0, .975, -.125 * w), c: 0xb8a070 }); }
  if (L.skirt) s.add(loft([{ y: .56, rx: .25, rz: .2 }, { y: .75, rx: .21, rz: .165 }, { y: .97, rx: .163, rz: .122 }], 16), (x, y) => [0, x < 0 ? 7 : 9, smooth(.9, .6, y) * .6], { c: L.pants });
  if (L.apron) s.add(rbox(.24, .5, .02, .01), torsoW, { m: T(0, .92, -.142), c: L.apron });
  if (L.vest) s.add(loft([{ y: 1.0, rx: .19 * w, rz: .14 * w }, { y: 1.2, rx: .205 * w, rz: .15 * w }, { y: 1.4, rx: .215 * w, rz: .145 * w }, { y: 1.455, rx: .16 * w, rz: .115 * w }], 14, { capA: false, capB: false }), torsoW, { c: L.vest });
  if (L.vest && L.hat === 'helmet') for (const x of [-.09, 0, .09]) s.add(rbox(.075, .1, .05, .012), torsoW, { m: T(x, 1.1, -.165), c: 0x343826 });
  if (L.poncho) s.add(loft([{ y: .92, rx: .4, rz: .3, c: L.poncho }, { y: .98, rx: .385, rz: .29, c: 0xe2c89a }, { y: 1.02, rx: .37, rz: .28, c: L.poncho }, { y: 1.2, rx: .33, rz: .23, c: L.poncho }, { y: 1.24, rx: .32, rz: .22, c: 0x2f6b66 }, { y: 1.28, rx: .31, rz: .21, c: L.poncho }, { y: 1.46, rx: .2, rz: .14, c: L.poncho }, { y: 1.53, rx: .1, rz: .1, c: 0xe2c89a }], 20, { capA: false, capB: false }), torsoW);
  if (L.pack) { s.add(rbox(.3, .4, .17, .05, 2), 1, { m: T(0, 1.24, .2), c: L.pack }); if (L.bigpack) { s.add(rbox(.4, .56, .26, .08, 2), 1, { m: T(0, 1.3, .27), c: L.pack }); s.add(loft([{ y: -.26, rx: .08 }, { y: .26, rx: .08 }], 12), 1, { m: T(0, 1.65, .25, 0, 0, Math.PI / 2), c: 0xa8452e }); } }
  if (L.star) { s.add(loft([{ y: 0, rx: .035 }, { y: .012, rx: .035 }], 5), 1, { m: T(-.09, 1.33, -.155, Math.PI / 2), c: 0xe0b84a }); }
  if (L.cross) { s.add(rbox(.09, .028, .02, .004), 1, { m: T(.08, 1.34, -.135), c: 0xc23a2a }); s.add(rbox(.028, .09, .021, .004), 1, { m: T(.08, 1.34, -.135), c: 0xc23a2a }); }
  if (L.tie) { s.add(rbox(.13, .26, .02, .01), torsoW, { m: T(0, 1.36, -.128), c: 0xe8e4d8 }); s.add(rbox(.038, .25, .02, .006), torsoW, { m: T(0, 1.35, -.14), c: 0x16181c }); }
  if (L.torn) for (let i = 0; i < 5; i++) s.add(rbox(.07, .05, .02, .008), torsoW, { m: T(r.range(-.1, .1), r.range(1.02, 1.35), -.118 * w, 0, 0, r()), c: dark(L.skin, .55) });
  // neck and head
  s.add(loft([{ y: 1.46, rx: .062 * (al ? .55 : w) }, { y: 1.6, rx: .055 * (al ? .55 : w) }], 10), (x, y) => [1, 2, smooth(1.48, 1.56, y)], { c: L.skin });
  if (al) {
    const h = new THREE.SphereGeometry(.17, 24, 20), p = h.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = y < 0 ? 1 + y * 3.4 : 1.08; x *= k; z *= k * 1.1; y = y < 0 ? y * 1.15 : y * 1.12; p.setXYZ(i, x, y, z); } h.computeVertexNormals(); s.add(h, 2, { m: T(0, 1.75, 0), c: L.skin });
    for (const q of [-1, 1]) s.add(new THREE.SphereGeometry(.055, 14, 10), 2, { m: T(q * .066, 1.725, -.135, .25, q * -.45, q * -.55, [.72, 1.25, .5]), c: L.eye }); s.add(rbox(.04, .006, .01, .002), 2, { m: T(0, 1.63, -.1), c: 0x4d5953 });
  } else {
    const h = new THREE.SphereGeometry(.118, 22, 18), p = h.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); y *= 1.17; if (y < -.02) x *= 1 - (-.02 - y) * 1.5; if (z < 0 && y < .03 && y > -.02) { const e = Math.abs(Math.abs(x) - .042); if (e < .03) z += (.03 - e) * .75; } if (y < -.07 && z < 0) z *= 1.06; if (y > .03 && z < 0) z *= .97; z *= 1.05; p.setXYZ(i, x, y, z); } h.computeVertexNormals();
    s.add(h, 2, { m: T(0, 1.69, -.012), c: L.skin }); s.add(rbox(.032, .055, .042, .012, 2), 2, { m: T(0, 1.68, -.142, .2), c: dark(L.skin, .92) });
    for (const q of [-1, 1]) { s.add(rbox(.02, .055, .035, .009), 2, { m: T(q * .118, 1.69, 0), c: dark(L.skin, .9) }); s.add(new THREE.SphereGeometry(.0165, 10, 8), 2, { m: T(q * .042, 1.705, -.112), c: L.eye, glow: L.eyeGlow || 5 }); s.add(rbox(.05, .014, .02, .005), 2, { m: T(q * .042, 1.733, -.122, 0, 0, q * (L.human ? .05 : -.28)), c: dark(L.human ? 0x3a2a1c : L.skin, .55) }); }
    if (!L.human) { s.add(rbox(.075, .042, .03, .012), 2, { m: T(0, 1.618, -.112), c: 0x200a08 }); for (let i = 0; i < 5; i++) s.add(rbox(.011, .013, .008, .002), 2, { m: T(-.027 + i * .0135, i & 1 ? 1.63 : 1.608, -.13), c: 0xc9be96 }); } else s.add(rbox(.055, .009, .01, .003), 2, { m: T(0, 1.627, -.127), c: 0x6a3a2a });
    if (L.hair) { s.add(new THREE.SphereGeometry(.126, 16, 12, 0, 7, 0, 1.5), 2, { m: T(0, 1.7, .008, .35, 0, 0, [1, 1.16, 1.06]), c: L.hair }); if (L.bun) s.add(new THREE.SphereGeometry(.055, 10, 8), 2, { m: T(0, 1.8, .1), c: L.hair }); }
    if (L.beard) s.add(new THREE.SphereGeometry(.085, 14, 10), 2, { m: T(0, 1.6, -.075, 0, 0, 0, [.95, 1.15, .7]), c: L.beard });
    if (L.mask) s.add(loft([{ y: 1.52, rx: .05, rz: .06, z: -.05 }, { y: 1.6, rx: .105, rz: .118, z: -.02 }, { y: 1.68, rx: .121, rz: .133, z: -.014 }], 16, { capB: false }), 2, { c: L.mask });
    if (L.scar) s.add(rbox(.014, .15, .02, .005), 2, { m: T(.05, 1.72, -.118, 0, 0, .3), c: 0x5a1a14 });
    const H = L.hatC; if (L.shades) { for (const q of [-1, 1]) s.add(rbox(.062, .036, .02, .008), 2, { m: T(q * .042, 1.706, -.128), c: 0x08090a }); s.add(rbox(.2, .01, .02, .003), 2, { m: T(0, 1.718, -.122), c: 0x08090a }); }
    if (L.hat === 'chef') { s.add(loft([{ y: 0, rx: .13 }, { y: .1, rx: .135 }, { y: .14, rx: .185 }, { y: .24, rx: .19 }, { y: .29, rx: .12 }, { y: .3, rx: .02 }], 18), 2, { m: T(0, 1.75, .005), c: H }); }
    if (L.hat === 'cap') { s.add(new THREE.SphereGeometry(.129, 18, 10, 0, 7, 0, 1.45), 2, { m: T(0, 1.715, -.005, 0, 0, 0, [1, 1.05, 1.06]), c: H }); s.add(rbox(.17, .014, .12, .006), 2, { m: T(0, 1.735, -.18, .12), c: dark(H, .8) }); s.add(rbox(.09, .055, .01, .004), 2, { m: T(0, 1.785, -.127, -.25), c: 0xd8cfb8 }); }
    if (L.hat === 'hard' || L.hat === 'helmet') { s.add(new THREE.SphereGeometry(.142, 20, 12, 0, 7, 0, L.hat === 'helmet' ? 1.75 : 1.5), 2, { m: T(0, 1.715, 0, 0, 0, 0, [1.02, 1.05, 1.14]), c: H }); if (L.hat === 'hard') { s.add(loft([{ y: 0, rx: .165, rz: .185 }, { y: .014, rx: .16, rz: .18 }], 20), 2, { m: T(0, 1.72, -.01), c: H }); s.add(rbox(.03, .02, .28, .008), 2, { m: T(0, 1.865, 0), c: H }); } }
    if (L.hat === 'cowboy') { const bg = loft([{ y: 0, rx: .24, rz: .275 }, { y: .012, rx: .235, rz: .27 }], 28), p = bg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.pow(Math.abs(p.getX(i)) / .24, 2.4) * .085 - Math.pow(Math.abs(p.getZ(i)) / .27, 3) * .03); bg.computeVertexNormals(); s.add(bg, 2, { m: T(0, 1.745, -.005), c: H }); const cr = loft([{ y: 0, rx: .13, rz: .15 }, { y: .08, rx: .122, rz: .142 }, { y: .135, rx: .098, rz: .125 }, { y: .145, rx: .05, rz: .09 }, { y: .12, rx: .01, rz: .06 }], 20); s.add(cr, 2, { m: T(0, 1.75, -.005), c: H }); s.add(loft([{ y: 0, rx: .133, rz: .153 }, { y: .028, rx: .13, rz: .15 }], 20, { capA: false, capB: false }), 2, { m: T(0, 1.76, -.005), c: 0x5a3018 }); }
    if (L.hat === 'hood') { s.add(new THREE.SphereGeometry(.158, 20, 16), 2, { m: T(0, 1.69, .01, 0, 0, 0, [1, 1.15, 1.02]), c: H }); s.add(rbox(.19, .12, .03, .014, 2), 2, { m: T(0, 1.71, -.155), c: 0x0e1512 }); s.add(rbox(.15, .02, .01, .004), 2, { m: T(0, 1.725, -.175), c: 0x7dff9a, glow: 3 }); s.add(loft([{ y: 0, rx: .035 }, { y: .05, rx: .04 }], 12), 2, { m: T(0, 1.61, -.15, -1.57), c: 0x2a2a26 }); }
  }
  // limbs
  for (const q of [-1, 1]) {
    const up = q < 0 ? 3 : 5, fo = up + 1, ax = q * .205 * w, ex = q * .225 * w, aw = al ? .5 : 1 + (bk - 1) * 1.3, len = al ? 1.16 : 1;
    const cut = 1.46 - L.sleeve * .56, col = y => y >= cut ? L.shirt : L.skin;
    const ar = [[1.47, .035], [1.445, .062], [1.38, .066], [1.28, .056], [1.18, .05], [1.13, .047], [1.08, .05], [1.0, .046], [.92, .037], [.885, .033]].map(([y, rad]) => ({ y: 1.42 - (1.42 - y) * len, x: lerp(ax, ex, clamp((1.42 - y) / .5)), rx: rad * aw * (y >= cut && !al ? 1.14 : 1), c: col(y) }));
    if (!al && L.sleeve > 0) { const k = ar.findIndex(a => a.y < cut); if (k > 0) ar.splice(k, 0, { ...ar[k - 1], y: cut + .004, c: L.shirt }, { ...ar[k - 1], y: cut, rx: ar[k - 1].rx * .82, c: L.skin }); }
    const aW = (x, y) => [up, fo, smooth(1.13 + .06, 1.13 - .06, y)]; s.add(loft(ar, 11), aW);
    const hy = 1.42 - .56 * len, hs = al ? .8 : 1 + (bk - 1) * .8; s.add(rbox(.045 * hs, .1 * hs, .085 * hs, .018, 2), fo, { m: T(ex, hy - .02, -.004), c: L.skin });
    for (let i = 0; i < (al ? 3 : 4); i++) { const z = -.034 * hs + i * .023 * hs, fl = al ? .13 : .075; s.add(bar([ex, hy - .06, z], [ex + q * -.004, hy - .06 - fl * .55 * hs, z - .004], .0115 * hs, .0105 * hs, L.skin), fo); s.add(bar([ex + q * -.004, hy - .06 - fl * .55 * hs, z - .004], [ex - q * .02, hy - .06 - fl * hs, z - .006], .0105 * hs, L.human ? .008 : .004, L.skin), fo); }
    s.add(bar([ex, hy - .02, -.04 * hs], [ex - q * .012, hy - .075, -.066 * hs], .013 * hs, .009, L.skin), fo);
    const th = q < 0 ? 7 : 9, sh = th + 1, lx = q * .1 * w, kx = q * .105 * w, lw = al ? .52 : 1 + (bk - 1) * .8, bare = L.skirt ? L.skin : L.pants;
    s.add(loft([[.96, .075], [.9, .093], [.78, .087], [.62, .069], [.5, .058], [.42, .061], [.32, .056], [.16, .043], [.08, .042]].map(([y, rad]) => ({ y, x: lerp(lx, kx, clamp((.93 - y) / .43)), rx: rad * lw * (L.skirt ? .85 : 1), rz: rad * lw * 1.06 * (L.skirt ? .85 : 1), c: bare })), 12), (x, y) => [th, sh, smooth(.56, .44, y)]);
    if (al) s.add(rbox(.06, .04, .19, .018, 2), sh, { m: T(kx, .025, -.05), c: L.shoes }); else { s.add(rbox(.1 * lw, .085, .26, .034, 2), sh, { m: T(kx, .045, -.045), c: L.shoes }); s.add(rbox(.104 * lw, .025, .27, .01), sh, { m: T(kx, .013, -.045), c: 0x14110f }); s.add(loft([{ y: .07, rx: .054 * lw }, { y: .19, rx: .056 * lw }], 10), sh, { m: T(kx, 0, .012), c: L.shoes }); }
  }
  return geoCache[name] = s.build();
}
const SPH = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.6);

export class Humanoid {
  constructor(look) {
    this.look = look; const L = LOOKS[look], g = makeGeo(look), w = L.alien ? .72 : (L.slim ? .9 : 1) * (1 + ((L.bulk || 1) - 1) * .8);
    this.bones = J.map(([x, y, z, p], i) => { const b = new THREE.Bone(), q = p < 0 ? [0, 0, 0] : J[p], sx = i >= 3 ? w : 1, px = p >= 3 ? w : 1; b.position.set(x * sx - q[0] * px, y - q[1], z - q[2]); return b; });
    J.forEach(([, , , p], i) => { if (p >= 0) this.bones[p].add(this.bones[i]); });
    this.mesh = new THREE.SkinnedMesh(g, L.alien ? M.alien : L.human ? M.folk : M.skin); this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = SPH; this.root = new THREE.Group(); this.root.add(this.mesh); this.t = Math.random() * 10; this.ph = Math.random() * 6; this.k = .85 + Math.random() * .3; this.hurt = 0; this.w = {};
    this.hold = new THREE.Group(); this.bones[6].add(this.hold); this.hold.position.set(0, -.33, -.02);
  }
  pose(i, x, y = 0, z = 0) { const r = this.bones[i].rotation, k = this.kk; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; }
  /** state: idle walk run attack aim climb sit dead talk. */
  animate(dt, state, speed = 0, o = {}) {
    this.t += dt; this.hurt = Math.max(0, this.hurt - dt * 4); this.kk = 1 - Math.exp(-dt * (o.snap || 11)); const t = this.t * this.k, L = LOOKS[this.look], Z = !L.human && !L.alien, hips = this.bones[0], h = this.hurt;
    if (state === 'dead') { const f = o.fall || 0; this.pose(0, 0); this.pose(1, .15 + f * .2, 0, .1); this.pose(2, .5, .5); this.pose(3, .5 + f, 0, -1.1); this.pose(4, .5); this.pose(5, -.2, 0, 1.3); this.pose(6, .9); this.pose(7, .25, 0, -.12); this.pose(8, -.7); this.pose(9, -.1, 0, .2); this.pose(10, -.35); return; }
    if (state === 'sit') { this.pose(0, 0); this.pose(1, -.32 + Math.sin(t * 9) * .02); this.pose(2, .25, o.look || 0); this.pose(3, 1.05, 0, -.1); this.pose(4, .35); if (o.aim) { this.pose(5, 1.5, -(o.look || 0), .1); this.pose(6, .05); } else { this.pose(5, 1.05, 0, .1); this.pose(6, .35); } this.pose(7, 1.15, 0, -.22); this.pose(8, -1.3); this.pose(9, 1.15, 0, .22); this.pose(10, -1.3); return; }
    const mv = clamp(speed / 1.2), run = clamp((speed - 2.2) / 3); this.ph += dt * (2.4 + speed * 1.75) * mv; const p = this.ph, s = Math.sin(p), c = Math.cos(p);
    const limp = Z ? .55 : 1, A = lerp(.42, .95, run) * mv;
    hips.position.y = .95 + Math.abs(c) * .035 * mv - .02 * mv - (L.alien ? .02 : 0) - run * .03; hips.rotation.z = s * .05 * mv * (Z ? 2 : 1); hips.rotation.y = s * .12 * mv;
    this.pose(7, s * A); this.pose(8, -Math.max(0, -c) * A * 1.5 - .06 - run * .2); this.pose(9, -s * A * limp); this.pose(10, -Math.max(0, c) * A * 1.5 * limp - .06 - run * .2);
    const br = Math.sin(t * 1.7) * .03;
    if (Z) {
      this.pose(1, -.16 - run * .35 + br + h * .5, Math.sin(p * .5) * .1, Math.sin(t * .8 + this.k * 9) * .07 + h * .2); this.pose(2, .12 + run * .3 + Math.sin(t * 1.3) * .08, Math.sin(t * .7) * .22, .22 * Math.sin(this.k * 30));
      const re = lerp(.35, 1.35, clamp(o.alert ?? 0)); if (state === 'attack') { const q = o.swing ?? 0, w = Math.sin(q * Math.PI); this.kk = 1 - Math.exp(-dt * 26); this.pose(1, -.3 - w * .4, w * .4 - .2); this.pose(3, 1.2 + w * 1.1 - (q > .5 ? 1.2 : 0), .3); this.pose(4, .5); this.pose(5, 1.5 + w * .9 - (q > .4 ? 1.4 : 0), -.3); this.pose(6, .4); }
      else if (state === 'climb') { this.pose(3, 2.6 + s * .2); this.pose(4, .5 + c * .5); this.pose(5, 2.6 - s * .2); this.pose(6, .5 - c * .5); this.pose(7, 1.3 + Math.sin(t * 9) * .5); this.pose(8, -1.4); }
      else { this.pose(3, re + Math.sin(t * 1.9) * .13 + run * s * .5, 0, -.06); this.pose(4, .3 + Math.sin(t * 2.3) * .15); this.pose(5, re * .8 + Math.cos(t * 1.6) * .16 - run * s * .5, 0, .06); this.pose(6, .45 + Math.cos(t * 2.1) * .15); }
    } else if (state === 'aim') { const rc = o.recoil || 0; this.pose(1, -.05 + rc * .2, .35); this.pose(2, 0, -.35); this.pose(5, 1.45 + (o.pitch || 0) + rc * .3, -.32); this.pose(6, .1); this.pose(3, 1.3 + (o.pitch || 0), -.62); this.pose(4, .45); }
    else { this.pose(1, -.04 - run * .22 + br, s * .1 * mv); this.pose(2, .04 + run * .15, o.look || Math.sin(t * .5) * .2 * (1 - mv)); this.pose(3, -s * A * .8 + .06, 0, -.09); this.pose(4, .22 + run * .9); this.pose(5, s * A * .8 + .06, 0, .09); this.pose(6, .22 + run * .9); if (state === 'talk') { this.pose(5, .9 + Math.sin(t * 2.4) * .25, .2, .1); this.pose(6, .9 + Math.cos(t * 3) * .3); } }
  }
}

// ---- coyote --------------------------------------------------------------
let coyG = null; const CJ = [[0, .56, 0, -1], [0, .68, -.36, 0], [-.09, .5, -.26, 0], [.09, .5, -.26, 0], [-.09, .52, .27, 0], [.09, .52, .27, 0], [-.09, .27, -.25, 2], [.09, .27, -.25, 3], [-.09, .27, .33, 4], [.09, .27, .33, 5], [0, .6, .38, 0]];
export class Coyote {
  constructor() {
    if (!coyG) {
      const s = new Skin(), F = 0x9a7d58, D = 0x6a5238, B = 0xb9a27c, ax = g => g.applyMatrix4(T(0, 0, 0, -Math.PI / 2)), at = (g, y, z) => g.applyMatrix4(T(0, y, z));
      s.add(at(ax(loft([{ y: -.42, rx: .06, c: F }, { y: -.34, rx: .11, rz: .12, c: F }, { y: -.1, rx: .1, rz: .115, c: D }, { y: .14, rx: .115, rz: .15, c: D }, { y: .3, rx: .115, rz: .15, c: F }, { y: .4, rx: .075, rz: .09, c: F }], 12)), .56, 0), 0);
      s.add(bar([0, .6, -.32], [0, .78, -.5], .085, .06, F, 10), (x, y) => [0, 1, smooth(.6, .7, y)]); s.add(new THREE.SphereGeometry(.082, 12, 10), 1, { m: T(0, .82, -.55, 0, 0, 0, [.95, .95, 1.15]), c: F }); s.add(bar([0, .805, -.6], [0, .775, -.78], .05, .026, B, 10), 1); s.add(new THREE.SphereGeometry(.02, 8, 6), 1, { m: T(0, .785, -.79), c: 0x14100e });
      for (const q of [-1, 1]) { s.add(new THREE.ConeGeometry(.035, .13, 6), 1, { m: T(q * .05, .93, -.53, .1, 0, q * -.2), c: D }); s.add(new THREE.SphereGeometry(.0135, 8, 6), 1, { m: T(q * .04, .84, -.625), c: 0xffc040, glow: 5 }); for (const [z, i, k] of [[-.26, q < 0 ? 2 : 3, q < 0 ? 6 : 7], [.27, q < 0 ? 4 : 5, q < 0 ? 8 : 9]]) { const kz = z < 0 ? -.25 : .33; s.add(bar([q * .09, .56, z], [q * .09, .27, kz], z < 0 ? .05 : .065, .03, F, 8), i); s.add(bar([q * .09, .28, kz], [q * .09, .03, z < 0 ? -.27 : .28], .028, .02, B, 8), k); s.add(rbox(.045, .035, .08, .012), k, { m: T(q * .09, .02, (z < 0 ? -.29 : .26)), c: D }); } }
      s.add(bar([0, .6, .38], [0, .42, .62], .04, .06, D, 8), 10); s.add(bar([0, .42, .62], [0, .32, .74], .06, .012, D, 8), 10); coyG = s.build();
    }
    this.bones = CJ.map(([x, y, z, p]) => { const b = new THREE.Bone(), q = p < 0 ? [0, 0, 0] : CJ[p]; b.position.set(x - q[0], y - q[1], z - q[2]); return b; }); CJ.forEach(([, , , p], i) => { if (p >= 0) this.bones[p].add(this.bones[i]); });
    this.mesh = new THREE.SkinnedMesh(coyG, M.folk); this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, 0), 1.2); this.root = new THREE.Group(); this.root.add(this.mesh); this.ph = Math.random() * 6; this.t = Math.random() * 9; this.hurt = 0;
  }
  animate(dt, state, speed = 0, o = {}) {
    this.t += dt; const B = this.bones, k = 1 - Math.exp(-dt * 12), set = (i, x, z = 0) => { B[i].rotation.x += (x - B[i].rotation.x) * k; B[i].rotation.z += (z - B[i].rotation.z) * k; };
    if (state === 'dead') { for (let i = 2; i < 6; i++) set(i, i < 4 ? .5 : -.4); for (let i = 6; i < 10; i++) set(i, -.5); set(1, -.4); return; }
    this.ph += dt * (3 + speed * 1.9) * clamp(speed); const p = this.ph, A = clamp(speed / 4) * .85, g = speed > 3 ? .5 : Math.PI;
    set(2, Math.sin(p) * A); set(3, Math.sin(p + g) * A); set(4, Math.sin(p + 2.6) * A); set(5, Math.sin(p + 2.6 + g) * A); set(6, -Math.max(0, Math.cos(p)) * A * 1.3); set(7, -Math.max(0, Math.cos(p + g)) * A * 1.3); set(8, Math.max(0, Math.cos(p + 2.6)) * A * 1.1); set(9, Math.max(0, Math.cos(p + 2.6 + g)) * A * 1.1);
    B[0].position.y = .56 + Math.abs(Math.sin(p)) * .06 * A; B[0].rotation.x = Math.sin(p + 1) * .1 * A; set(1, state === 'attack' ? Math.sin((o.swing || 0) * Math.PI) * -.6 : -.08 + Math.sin(this.t * 2) * .04); B[10].rotation.x = .2 + Math.sin(this.t * 3) * .15; }
}
