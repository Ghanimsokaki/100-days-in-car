// Hand-built vehicle meshes: the wagon, its wooden platform trailer, raider bikes and the saucer.
import * as THREE from 'three';
import { Builder, loft, rbox } from '../core/geo.js';
import { M } from '../core/materials.js';
import { signs } from '../world/props.js';
import { rng, clamp, lerp, smooth } from '../core/util.js';

const RA = -1.55, RB = 1.5, WR = .37;          // axle positions and wheel radius
const arch = z => { let y = .3; for (const c of [RA, RB]) { const d = Math.abs(z - c); if (d < .45) y = Math.max(y, WR + Math.sqrt(.45 * .45 - d * d)); } return y; };
const halfW = z => .95 * (1 - .07 * Math.pow(clamp(-z / 2.5), 3) - .045 * Math.pow(clamp(z / 2.5), 4)) * (1 - .5 * Math.pow(clamp((Math.abs(z) - 2.32) / .2), 2) * .16);
const shoulder = z => lerp(.83, .9, smooth(-2.5, 1.5, z)) - .05 * Math.pow(clamp((Math.abs(z) - 2.25) / .27), 2);
const top = z => (z < -.9 ? lerp(.86, .945, smooth(-2.5, -.95, z)) : .95) - .09 * Math.pow(clamp((-z - 2.2) / .3), 2) - .05 * Math.pow(clamp((z - 2.3) / .2), 2);

function stations() { const a = []; for (let z = -2.5; z <= 2.501; z += .05) a.push(+z.toFixed(3)); for (const c of [RA, RB]) for (const e of [-.449, -.435, -.41, .41, .435, .449]) a.push(c + e); return a.sort((p, q) => p - q); }
function skin(section, zs, col, us = 1, cut) {
  const pos = [], uv = [], c = [], idx = [], k = new THREE.Color(col), n = section(0).length;
  for (const z of zs) for (const [x, y] of section(z)) { pos.push(x, y, z); uv.push(z * us, y * us); c.push(k.r, k.g, k.b); }
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < n - 1; j++) { if (cut?.(zs[i], j, n)) continue; const a = i * n + j, b = a + 1, d = a + n, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const mirror = g => { const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, i = m.index.array.slice(); for (let k = 0; k < p.count; k++) { p.setX(k, -p.getX(k)); n.setX(k, -n.getX(k)); } for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; m.setIndex([...i]); return m; };

export function wheelParts(b, r = WR, w = .24, o = {}) {
  const T = 0x1d1c1b, seg = 44, pos = [], nor = [], uv = [], col = [], idx = [];
  const prof = [[-.5, .62], [-.5, .8], [-.44, .93], [-.3, .985], [0, 1], [.3, .985], [.44, .93], [.5, .8], [.5, .62]];
  const c = new THREE.Color(T);
  for (let i = 0; i <= seg; i++) for (let j = 0; j < prof.length; j++) { const a = i / seg * Math.PI * 2, tr = j > 1 && j < 7 && i & 1 ? .955 : 1, q = r * prof[j][1] * tr; pos.push(prof[j][0] * w, Math.cos(a) * q, Math.sin(a) * q); uv.push(j, i); const l = j === 1 || j === 7 ? 2.4 : 1; col.push(c.r * l, c.g * l, c.b * l); nor.push(0, 0, 0); }
  const n = prof.length; for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const A = i * n + j, B = A + 1, D = A + n; idx.push(A, D, B, B, D, D + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.geo('rubber', g);
  for (const s of [-1, 1]) {
    b.cyl(o.steel ? 'metal' : 'chrome', r * .64, r * .64, w * .5, s * w * .14, 0, 0, { rz: Math.PI / 2, seg: 24, c: o.rim ?? 0xcfc8b8 });
    b.torus(o.steel ? 'metal' : 'chrome', r * .6, r * .05, s * w * .46, 0, 0, { ry: Math.PI / 2, seg: 24, c: o.rim ?? 0xd8d2c4 });
    b.sph(o.steel ? 'metal' : 'chrome', r * .22, s * w * .38, 0, 0, { sx: .5, c: 0xded8ca });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.cyl('rubber', r * .075, r * .075, .02, s * w * .4, Math.cos(a) * r * .42, Math.sin(a) * r * .42, { rz: Math.PI / 2, seg: 8, c: 0x0c0c0c }); }
  }
  return b;
}
const mesh = b => b.bake().group();

const PAINT = { body: 0x2f7772, roof: 0xe6d8b8 };
function shell(b, paint = PAINT, wreck = false) {
  const zs = stations(), t = [0, .05, .2, .42, .64, .82, .93, 1];
  const mk = wreck ? 'paint' : 'car';
  const sec = z => { const W = halfW(z), yb = arch(z), ys = shoulder(z), yt = top(z), P = [[W * .84, yb - .005], [W * .985, yb]]; for (const q of t) { const y = lerp(yb, ys, q); P.push([W * (1 + .018 * Math.sin(clamp((y - .3) / .6) * Math.PI) - (q > .9 ? (q - .9) * .3 : 0)), y]); } P.push([W * .9, ys + .022], [W * .62, yt - .004], [W * .3, yt + .006], [0, yt + .008]); return P; };
  const side = skin(sec, zs, paint.body, 1, (z, j, n) => z >= -.94 && z < 2.29 && j >= n - 4); // open the shell under the greenhouse
  b.geo(mk, side); b.geo(mk, mirror(side));
  for (const s of [-1, 1]) { const z = 2.5 * s, P = sec(z), pts = [...P, ...P.slice(0, -1).reverse().map(([x, y]) => [-x, y])], pos = [0, .6, z], uv = [0, 0], idx = []; for (const [x, y] of pts) { pos.push(x, y, z); uv.push(x, y); } for (let i = 1; i < pts.length; i++) s < 0 ? idx.push(0, i, i + 1) : idx.push(0, i + 1, i); idx.push(...(s < 0 ? [0, pts.length, 1] : [0, 1, pts.length])); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); b.geo(mk, g, 0, 0, 0, { c: paint.body }); }
  // dark wheel wells and floor pan
  b.box('rubber', 1.5, .1, 4.7, 0, .27, 0, { c: 0x141312 }); for (const z of [RA, RB]) b.box('rubber', 1.56, .5, .92, 0, .3, z, { c: 0x0d0c0c });
  // wood-grain flanks between chrome mouldings
  if (!wreck) {
    const pan = skin(z => { const W = halfW(z), lo = Math.min(.745, Math.max(.44, arch(z) + .045)); return [0, .5, 1].map(q => { const y = lerp(lo, .75, q); return [W * (1 + .018 * Math.sin(clamp((y - .3) / .6) * Math.PI)) + .006, y]; }); }, zs.filter(z => z > -2.36 && z < 2.38), 0xa86f3e, 1);
    b.geo('panel', pan); b.geo('panel', mirror(pan));
    const strip = skin(z => { const W = halfW(z) * 1.016 + .012; return [[W - .01, .745], [W, .755], [W, .772], [W - .01, .782]]; }, zs.filter(z => z > -2.4 && z < 2.42), 0xd9d3c6); b.geo('chrome', strip); b.geo('chrome', mirror(strip));
  }
  // greenhouse
  const rf = rbox(1.46, .09, 2.62, .042, 3), p = rf.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - p.getX(i) ** 2 * .07 - Math.max(0, -p.getZ(i) - .9) ** 2 * .16); rf.computeVertexNormals(); b.geo(mk, rf, 0, 1.455, .95, { c: paint.roof });
  const pil = [[[.83, .92, -.98], [.685, 1.44, -.3]], [[.86, .92, .36], [.7, 1.44, .42]], [[.86, .92, 1.34], [.7, 1.44, 1.36]], [[.82, .93, 2.36], [.68, 1.43, 2.16]]];
  for (const s of [-1, 1]) for (const [a, c] of pil) b.bar(mk, .034, [a[0] * s, a[1], a[2]], [c[0] * s, c[1], c[2]], { c: paint.body, seg: 6 });
  for (const s of [-1, 1]) b.bar(mk, .03, [.86 * s, .945, -.95], [.84 * s, .955, 2.36], { c: paint.body, seg: 6 });
  if (!wreck) {
    const pane = (a, c, d, e) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...c, ...d, ...a, ...d, ...e, ...a, ...d, ...c, ...a, ...e, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2)); g.computeVertexNormals(); b.geo('glass', g, 0, 0, 0, { c: 0x5f7672 }); };
    pane([-.8, .94, -.97], [.8, .94, -.97], [.67, 1.42, -.31], [-.67, 1.42, -.31]); pane([.79, .95, 2.35], [-.79, .95, 2.35], [-.66, 1.41, 2.17], [.66, 1.41, 2.17]);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [A, B] = pil[i], [C, D] = pil[i + 1]; const q = v => [v[0] * s, v[1] + .02, v[2]]; pane(q(A), q(C), q(D), q(B)); }
  }
  // cabin
  const IN = 0x3a2a20, SE = 0x7a4a2c;
  b.box('cloth', 1.62, .06, 3.3, 0, .36, .72, { c: 0x241a14 }); for (const s of [-1, 1]) b.box('cloth', .05, .56, 3.3, s * .845, .38, .72, { c: IN });
  b.box('cloth', 1.6, .3, .34, 0, .66, -.86, { c: 0x2a1f19, r: .06 }); b.box('metal', 1.2, .09, .02, 0, .78, -.68, { c: 0x6f675a });
  for (const z of [.18, 1.05]) { b.box('cloth', 1.44, .17, .56, 0, .4, z, { c: SE, r: .06 }); b.box('cloth', 1.44, .6, .17, 0, .5, z + .33, { c: SE, r: .06, rx: -.18 }); }
  for (const s of [-.36, .36]) b.box('cloth', .32, .16, .1, s, 1.08, .6, { c: SE, r: .04 });
  b.box('wood', 1.5, .12, .75, 0, .5, 1.92, { c: 0x8a6848 });
  if (!wreck) {
    b.box('rubber', 1.1, .17, .05, 0, .55, -2.5, { c: 0x0f0f0f }); for (let i = 0; i < 15; i++) b.box('chrome', .014, .165, .03, -.46 + i * .0657, .553, -2.53, { c: 0xdad4c6 }); for (const y of [.54, .715]) b.box('chrome', 1.16, .022, .05, 0, y, -2.52, { c: 0xe0dacb, r: .008 });
    for (const s of [-1, 1]) for (const x of [.62, .8]) { b.torus('chrome', .088, .017, s * x, .635, -2.52, { c: 0xe4decf, seg: 22 }); b.cyl('chrome', .085, .085, .05, s * x, .635, -2.49, { rx: Math.PI / 2, c: 0x8c897f, seg: 18 }); }
    for (const z of [-2.56, 2.56]) { b.box('chrome', 1.88, .13, .14, 0, .36, z, { c: 0xddd7c9, r: .05, seg: 2 }); for (const s of [-1, 1]) { b.box('rubber', .07, .19, .1, s * .5, .33, z + Math.sign(z) * .04, { c: 0x1a1918, r: .02 }); b.box('chrome', .12, .12, .34, s * .9, .365, z - Math.sign(z) * .16, { c: 0xddd7c9, r: .04 }); } }
    for (const s of [-1, 1]) {
      for (const z of [-.86, .37, 1.35]) b.box('rubber', .012, .5, .012, s * (halfW(z) * 1.012 + .001), .34, z, { c: 0x120e0c });
      for (const z of [.2, 1.18]) b.box('chrome', .03, .028, .15, s * .965, .81, z, { c: 0xe2dccd, r: .01 });
      b.bar('chrome', .012, [s * .86, .95, -.78], [s * .99, 1.02, -.8]); b.box('chrome', .17, .11, .06, s * 1.05, .97, -.8, { c: 0xddd7c9, r: .03, seg: 2 });
      b.bar('rubber', .008, [s * .1, .965, -1.0], [s * .1 + .42, 1.12, -.78], { c: 0x111 });
      b.box('chrome', .13, .34, .04, s * .8, .5, 2.5, { c: 0xddd7c9, r: .015 });
    }
    b.bar('chrome', .006, [.72, .92, -1.2], [.86, 1.75, -1.05]); b.bar('metal', .035, [-.55, .27, 1.2], [-.55, .27, 2.72], { c: 0x5b544c });
    b.box('metal', .12, .06, .4, 0, .28, 2.65, { c: 0x3b3834 }); b.sph('chrome', .05, 0, .39, 2.82);
    // longhorns on the nose
    b.sph('clean', .085, 0, .82, -2.55, { c: 0xdfd2b4, sy: 1.3, sz: .7 }); for (const s of [-1, 1]) { const pts = [[.06, .87, -2.55], [.24, .9, -2.6], [.42, .95, -2.63], [.55, 1.05, -2.64], [.6, 1.18, -2.63]]; for (let i = 0; i < 4; i++) b.bar('clean', .038 - i * .008, [pts[i][0] * s, pts[i][1], pts[i][2]], [pts[i + 1][0] * s, pts[i + 1][1], pts[i + 1][2]], { c: i < 2 ? 0xe5d9bd : 0x8a7355, seg: 9 }); }
    // roof rack and luggage
    for (const s of [-1, 1]) { b.bar('chrome', .017, [s * .6, 1.6, .1], [s * .6, 1.6, 2.05]); for (const z of [.15, .75, 1.4, 2]) b.bar('chrome', .013, [s * .6, 1.47, z], [s * .6, 1.6, z]); }
    for (const z of [.15, .75, 1.4, 2]) b.bar('chrome', .013, [-.6, 1.6, z], [.6, 1.6, z]);
    b.box('cloth', .62, .2, .44, -.22, 1.615, .42, { c: 0x8a4a2a, r: .05 }); b.box('metal', .02, .205, .45, -.4, 1.613, .42, { c: 0x5a3a22 }); b.box('metal', .02, .205, .45, -.05, 1.613, .42, { c: 0x5a3a22 });
    b.box('cloth', .4, .15, .5, .32, 1.615, .5, { c: 0x46604a, r: .05, ry: .2 }); b.cyl('cloth', .11, .11, 1.02, 0, 1.73, 1.02, { c: 0x9a8a62, rz: Math.PI / 2, seg: 14 }); for (const x of [-.3, .3]) b.torus('cloth', .112, .012, x, 1.73, 1.02, { c: 0x4a3524, ry: Math.PI / 2 });
    b.box('paint', .2, .42, .34, .4, 1.61, 1.68, { c: 0x9c2f22, r: .03 }); b.box('metal', .03, .04, .2, .4, 2.03, 1.68, { c: 0x6a1f16 });
  } else { for (let i = 0; i < 4; i++) b.torus('rubber', .3, .09, i & 1 ? .82 : -.82, .16, i < 2 ? RA : RB, { ry: Math.PI / 2, rx: .2, c: 0x171513 }); }
}

export function buildCar() {
  
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const b = new Builder(); shell(b); const g = mesh(b); body.add(g);
  { const pl = new Builder(); pl.panel(signs.plate(), .34, .17, 0, .47, 2.64, 0); pl.panel(signs.plate(), .34, .17, 0, .43, -2.645, Math.PI); body.add(pl.group()); }
  // spare on the roof
  { const w = mesh(wheelParts(new Builder(), .33, .2)); w.rotation.z = Math.PI / 2; w.position.set(-.24, 1.72, 1.66); body.add(w); }
  const wheels = [[-.8, RA], [.8, RA], [-.8, RB], [.8, RB]].map(([x, z]) => { const p = new THREE.Group(), w = mesh(wheelParts(new Builder())); p.add(w); p.position.set(x, WR, z); p.userData = { spin: w, front: z < 0 }; root.add(p); return p; });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffe6b0, emissiveIntensity: 0, roughness: .2 }), tailMat = new THREE.MeshStandardMaterial({ color: 0x7a0f0a, emissive: 0xff2010, emissiveIntensity: .1, roughness: .3 });
  const lg = new THREE.SphereGeometry(.075, 16, 10), tg = rbox(.095, .29, .03, .012);
  for (const s of [-1, 1]) { for (const x of [.62, .8]) { const l = new THREE.Mesh(lg, lampMat); l.scale.z = .4; l.position.set(s * x, .635, -2.52); body.add(l); } const t = new THREE.Mesh(tg, tailMat); t.position.set(s * .8, .67, 2.525); body.add(t); }
  // steering wheel
  const sw = new THREE.Group(), sb = new Builder(); sb.torus('rubber', .19, .016, 0, 0, 0, { c: 0x2a1c14, seg: 30 }); for (let i = 0; i < 3; i++) sb.box('metal', .19, .024, .012, Math.cos(i * 2.094 + Math.PI / 2) * .095, Math.sin(i * 2.094 + Math.PI / 2) * .095 - .012, 0, { rz: i * 2.094 + Math.PI / 2, c: 0x9a948a }); sb.cyl('metal', .045, .045, .03, 0, 0, 0, { rx: Math.PI / 2, c: 0x3a322c });
  sw.add(mesh(sb)); sw.position.set(-.38, .93, -.42); sw.rotation.x = -.42; body.add(sw);
  // upgrades
  const up = {};
  { const q = new Builder(); for (const y of [.42, .72, 1.0]) q.bar('metal', .035, [-.82, y, -2.78], [.82, y, -2.78], { c: 0x4a4744 }); for (const x of [-.82, -.35, .35, .82]) q.bar('metal', .035, [x, .3, -2.78], [x, 1.02, -2.74], { c: 0x4a4744 }); for (let i = 0; i < 7; i++) q.cyl('metal', .001, .035, .24, -.72 + i * .24, .62, -2.92, { rx: -Math.PI / 2, c: 0x7c776f, seg: 7 }); for (const s of [-.4, .4]) q.box('metal', .06, .1, .32, s, .36, -2.62, { c: 0x3c3a37 }); up.ram = mesh(q); }
  { const q = new Builder(); for (const s of [-1, 1]) { q.box('corr', .035, .52, 1.12, s * .99, .36, -.25, { c: 0x8d8579 }); q.box('plate', .035, .5, .9, s * .99, .37, .86, { c: 0x77706a }); for (const [y, z] of [[.42, -.7], [.8, -.7], [.42, .2], [.8, .2], [.42, 1.2], [.8, 1.2]]) q.sph('metal', .022, s * 1.01, y, z, { seg: 6 }); } q.box('plate', 1.4, .03, .9, 0, .95, -1.7, { c: 0x7f7a72, rx: -.03 }); up.armor1 = mesh(q); }
  { const q = new Builder(); for (const s of [-1, 1]) for (const z of [-.2, .85, 1.75]) for (const y of [1.06, 1.18, 1.3]) q.bar('metal', .013, [s * (.86 - (y - .95) * .3), y, z - .42], [s * (.86 - (y - .95) * .3), y, z + .4], { c: 0x5a5652 }); q.box('plate', 1.5, .1, .03, 0, 1.08, -.98, { rx: -.95, c: 0x6d6862 }); for (let i = 0; i < 6; i++) q.bar('metal', .011, [-.6 + i * .24, .96, -1], [-.52 + i * .21, 1.42, -.36], { c: 0x55514d }); up.armor2 = mesh(q); }
  { const q = new Builder(); q.box('chrome', .42, .16, .5, 0, .93, -1.6, { r: .04 }); q.box('metal', .36, .12, .38, 0, 1.08, -1.6, { c: 0x8a3326, r: .03 }); for (const s of [-.1, .1]) q.cyl('chrome', .075, .055, .12, s, 1.19, -1.6); up.engine1 = mesh(q); }
  { const q = new Builder(); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { q.bar('chrome', .026, [s * .72, .8, -2.05 + i * .2], [s * 1.02, .86, -1.95 + i * .2]); q.bar('chrome', .026, [s * 1.02, .86, -1.95 + i * .2], [s * 1.06, 1.12, -1.86 + i * .2]); } up.engine2 = mesh(q); }
  { const q = new Builder(); q.box('metal', 1.3, .08, .1, 0, 1.53, -.22, { c: 0x2c2a28 }); for (let i = 0; i < 4; i++) q.cyl('clean', .1, .08, .1, -.48 + i * .32, 1.66, -.26, { rx: Math.PI / 2, c: 0xfff0cc, glow: 1.6 }); up.lights = mesh(q); }
  for (const k in up) { up[k].visible = false; body.add(up[k]); }
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.material !== M.glass; o.receiveShadow = true; } });
  return { root, body, wheels, lampMat, tailMat, steer: sw, up };
}
export function wreckBuilder(seed) {
  const b = new Builder(), r = rng(seed); shell(b, { body: r.pick([0x6d4630, 0x5a3a2a, 0x7a5a42, 0x54606a]), roof: r.pick([0x6a4028, 0x4a3a30]) }, true); return b.bake();
}

export const CELL = .9, DECK_Y = .86;
export const DECKS = [[4, 7], [4, 9], [5, 10]];
/** The wooden platform. Local origin is the deck centre at ground level; front is -z. */
export function buildTrailer(level) {
  const [cx, cz] = DECKS[level], W = cx * CELL, L = cz * CELL, b = new Builder(), r = rng(77);
  const tones = [0xb98a5a, 0xa87a4e, 0xc49a6c, 0x9a6f48, 0xb07f50, 0xc7a47c, 0x8f6a4a];
  const n = Math.round(L / .225), pw = L / n;
  for (let i = 0; i < n; i++) { const z = -L / 2 + (i + .5) * pw, split = r.chance(.3) ? r.range(-.5, .5) : null; const mk = (w, x) => b.box('deck', w - .008, .058, pw - .012, x, DECK_Y - .058 + r.range(-.004, .004), z, { c: r.pick(tones), rot: true, r: .008, uo: r(), us: 1 / .9 }); if (split === null) mk(W + r.range(-.02, .06), 0); else { const a = W / 2 + split; mk(a, -W / 2 + a / 2); mk(W - a, W / 2 - (W - a) / 2); } }
  for (const s of [-1, 1]) { b.box('metal', .09, .16, L, s * W * .34, DECK_Y - .22, 0, { c: 0x4a4038 }); b.box('wood', .07, .15, L + .06, s * (W / 2 + .02), DECK_Y - .16, 0, { c: 0x7a5a3e, rot: true }); for (let i = 0; i <= cz; i += 2) b.box('metal', .05, .17, .08, s * (W / 2 + .065), DECK_Y - .17, -L / 2 + i * CELL, { c: 0x3a3632 }); }
  for (let i = 0; i <= 5; i++) b.box('metal', W, .1, .07, 0, DECK_Y - .16, -L / 2 + i * L / 5, { c: 0x453d36 });
  for (const s of [-1, 1]) { b.box('wood', W + .1, .15, .07, 0, DECK_Y - .16, s * (L / 2 + .02), { c: 0x7a5a3e, us: .9 }); }
  // A-frame drawbar
  for (const s of [-1, 1]) b.bar('metal', .05, [s * W * .33, DECK_Y - .16, -L / 2 + .3], [0, .4, -L / 2 - 1.22], { c: 0x4a4038 }); b.box('metal', .13, .1, .26, 0, .37, -L / 2 - 1.25, { c: 0x37332f, r: .02 }); b.bar('metal', .025, [.12, .05, -L / 2 - .7], [.12, .75, -L / 2 - .7], { c: 0x6a645c }); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) b.torus('metal', .03, .008, s * .1, .34 - Math.sin(i / 6 * Math.PI) * .09, -L / 2 - 1.3 + i * .07, { c: 0x77716a, ry: i & 1 ? 1.5 : 0, seg: 8 });
  // steps at both sides and the back
  for (const s of [-1, 1]) for (const [y, o] of [[.28, .2], [.56, .1]]) b.box('wood', .24, .05, .8, s * (W / 2 + o), y, L * .3, { c: 0x9c744c, r: .01, rot: true }); for (const s of [-1, 1]) for (const z of [-.36, .36]) b.box('metal', .04, .5, .04, s * (W / 2 + .1), .28, L * .3 + z, { c: 0x3a3632 });
  for (const [y, o] of [[.28, .24], [.56, .12]]) b.box('wood', .9, .05, .24, 0, y, L / 2 + o, { c: 0x9c744c, r: .01, us: .9 });
  for (const z of [L * .1, L * .1 + .82]) for (const s of [-1, 1]) b.box('metal', .3, .03, .8, s * (W / 2 - .16), DECK_Y - .1, z, { c: 0x4d463f });
  const root = mesh(b), axle = L * .1 + .41, wheels = [];
  for (const s of [-1, 1]) for (const z of [axle - .41, axle + .41]) { const w = mesh(wheelParts(new Builder(), .345, .22, { steel: true, rim: 0xb7ae9c })); w.position.set(s * (W / 2 - .15), .345, z); root.add(w); wheels.push(w); }
  const tail = new THREE.MeshStandardMaterial({ color: 0x7a0f0a, emissive: 0xff2010, emissiveIntensity: .1, roughness: .3 });
  for (const s of [-1, 1]) { const t = new THREE.Mesh(rbox(.16, .07, .03, .01), tail); t.position.set(s * (W / 2 - .2), DECK_Y - .08, L / 2 + .07); root.add(t); }
  root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { root, wheels, tail, W, L, cx, cz, axle, hitch: L / 2 + 1.27 };
}

export function buildBike() {
  const root = new THREE.Group(), b = new Builder(), wheels = [];
  for (const z of [-.72, .68]) { const w = mesh(wheelParts(new Builder(), .33, .13, { steel: true, rim: 0x8c867c })); w.position.set(0, .33, z); root.add(w); wheels.push(w); }
  const K = 0x35302c; b.box('metal', .26, .34, .42, 0, .32, .02, { c: 0x57524b, r: .05 }); for (let i = 0; i < 5; i++) b.box('metal', .32, .015, .3, 0, .4 + i * .05, .02, { c: 0x8a847a });
  b.box('car', .26, .2, .5, 0, .72, -.16, { c: 0x7c2418, r: .09, seg: 2 }); b.box('cloth', .24, .1, .62, 0, .7, .38, { c: 0x1e1916, r: .05 }); b.box('car', .2, .05, .5, 0, .66, .72, { c: 0x2a2624, r: .02, rx: -.2 });
  for (const s of [-1, 1]) { b.bar('metal', .024, [s * .1, .33, -.72], [s * .09, .95, -.44], { c: 0xa39c90 }); b.bar('metal', .02, [s * .09, .33, .68], [s * .09, .7, .3], { c: K }); b.bar('chrome', .018, [s * .07, .95, -.44], [s * .36, 1.06, -.3]); b.cyl('rubber', .024, .024, .13, s * .4, 1.07, -.28, { rz: 1.57 }); b.bar('metal', .03, [s * .16, .3, .1], [s * .18, .34, .9], { c: 0x7a6a58 }); for (let i = 0; i < 3; i++) b.cyl('metal', .001, .02, .14, s * .12, .55 + i * .08, .86, { rx: 1.2, c: 0x8a847a, seg: 6 }); }
  b.cyl('metal', .1, .08, .08, 0, .86, -.6, { rx: Math.PI / 2, c: 0x3a3632 }); b.cyl('clean', .08, .08, .03, 0, .86, -.66, { rx: Math.PI / 2, c: 0xffe2a8, glow: 5 }); b.bar('metal', .03, [0, .5, -.35], [0, .5, .6], { c: K });
  root.add(mesh(b)); return { root, wheels };
}
export function buildSaucer() {
  const b = new Builder(), prof = [[0, -.55], [1.2, -.55], [1.9, -.42], [3.6, -.05], [4.6, .06], [4.7, .14], [4.4, .22], [2.8, .62], [1.7, .92], [0, 1.0]];
  const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(Math.max(.001, x), y)), 48); b.geo('chrome', g, 0, 0, 0, { c: 0x9aa09c });
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.sph('clean', .13, Math.cos(a) * 4.1, -.05, Math.sin(a) * 4.1, { c: 0x6affb0, glow: 5, sy: .6 }); b.box('metal', .05, .03, 1.4, Math.cos(a) * 3, .5, Math.sin(a) * 3, { ry: -a + Math.PI / 2, c: 0x555a57 }); }
  b.cyl('clean', 1.0, 1.0, .05, 0, -.62, 0, { c: 0xa8ffd0, glow: 6, seg: 28 }); b.torus('metal', 1.75, .09, 0, .93, 0, { rx: Math.PI / 2, seg: 36, c: 0x4a4f4c });
  const root = mesh(b), dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 28, 12, 0, 6.3, 0, 1.45), new THREE.MeshStandardMaterial({ color: 0x7dffc4, roughness: .05, metalness: .2, transparent: true, opacity: .4, depthWrite: false })); dome.position.y = .82; root.add(dome);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 3.4, 1, 28, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 }, t: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 v; uniform float k, t; void main(){ float s = .7 + .3 * sin(v.y * 40.0 + t * 9.0); gl_FragColor = vec4(vec3(.3, 1.0, .62) * s, 1.0) * (.10 + v.y * .3) * k; }' }));
  beam.name = 'beam'; root.add(beam); root.userData = { beam }; root.traverse(o => { if (o.isMesh && o !== beam) o.castShadow = true; }); return root;
}
