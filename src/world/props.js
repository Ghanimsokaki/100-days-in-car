// Roadside prop prototypes and sign artwork.
import * as THREE from 'three';
import { Builder, loft, rbox } from '../core/geo.js';
import { signTexture, weather } from '../core/textures.js';
import { rng, noise, fbm, TAU } from '../core/util.js';

const F = '"Barlow Condensed", sans-serif';
export const PROPS = {};   // name -> { parts:[{k,g}], r, h, hp, solid, drop }

function rockGeo(seed, flat = 1) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3(), r = rng(seed), ox = r() * 20;
  const planes = Array.from({ length: 9 }, () => { const q = new THREE.Vector3(r.range(-1, 1), r.range(-.4, 1), r.range(-1, 1)).normalize(); return [q, r.range(.62, .9)]; });
  const col = new Float32Array(p.count * 3), uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = v.clone();
    v.multiplyScalar(1 + fbm(n.x * 1.6 + ox, n.y * 1.6 + n.z * 1.3, 3) * .35);
    for (const [q, d] of planes) { const k = v.dot(q); if (k > d) v.addScaledVector(q, (d - k) * .9); }
    v.y = v.y * .72 * flat + .22; p.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, n.x * 1.2 + n.z, n.y * 1.4);
    const b = .7 + .3 * Math.min(1, Math.max(0, v.y * .8 + .35)) + noise(v.y * 9, ox) * .08; col.set([b, b * .97, b * .93], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function ribbed(rings, seg = 22) {
  const g = loft(rings, seg), p = g.attributes.position, c = g.attributes.color, w = seg + 1;
  for (let j = 0; j < rings.length; j++) for (let i = 0; i <= seg; i++) if (i & 1) { const k = j * w + i, r = rings[j]; p.setX(k, (p.getX(k) - (r.x || 0)) * .84 + (r.x || 0)); p.setZ(k, (p.getZ(k) - (r.z || 0)) * .84 + (r.z || 0)); c.setXYZ(k, c.getX(k) * .55, c.getY(k) * .6, c.getZ(k) * .55); }
  g.computeVertexNormals(); return g;
}
function branch(b, mk, r, p, dir, len, rad, depth, col, tips) {
  const q = p.clone().addScaledVector(dir, len);
  const g = loft([{ y: 0, rx: rad }, { y: .5, rx: rad * .82, x: r.range(-.04, .04) }, { y: 1, rx: rad * .6 }], depth > 2 ? 7 : 5, { capA: false });
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, len, 1)); g.applyMatrix4(m); b.geo(mk, g, 0, 0, 0, { c: col });
  if (depth <= 0) { tips?.push([q, dir.clone()]); return; }
  const n = depth > 2 ? 3 : 2;
  for (let i = 0; i < n; i++) { const d = dir.clone().add(new THREE.Vector3(r.range(-.9, .9), r.range(-.1, .7), r.range(-.9, .9))).normalize(); branch(b, mk, r, q.clone().addScaledVector(dir, -len * r.range(0, .3)), d, len * r.range(.55, .8), rad * .6, depth - 1, col, tips); }
}
const leaf = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, 0, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, .8, .6, 0, .8, .6, 0, .9, .3], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2)); return g; })();

export function buildProps() {
  const def = (n, b, o) => { b.bake(); PROPS[n] = { parts: b.baked, r: .5, h: 2, hp: 30, ...o }; };
  // saguaro x2
  for (let v = 0; v < 2; v++) {
    const b = new Builder(), r = rng(v + 40), H = v ? 5.6 : 4.2, G1 = 0x5d7a45, G2 = 0x7f9a58;
    b.geo('cactus', ribbed([{ y: -.3, rx: .3, c: 0x6d6a45 }, { y: .6, rx: .33, c: G1 }, { y: H * .5, rx: .37, c: G1 }, { y: H * .85, rx: .33, c: G2 }, { y: H * .96, rx: .22, c: G2 }, { y: H, rx: .05, c: G2 }]));
    for (let i = 0; i < 2 + v; i++) {
      const a = i * 2.4 + v, y = H * r.range(.34, .55), L = r.range(.65, .9), up = r.range(1.1, 2.1), ca = Math.cos(a), sa = Math.sin(a);
      b.geo('cactus', ribbed([{ y: 0, rx: .19, c: G1 }, { y: L, rx: .22, c: G1 }], 16), ca * .2, y, sa * .2, { rz: -Math.PI / 2, ry: -a, order: 'YXZ' });
      b.geo('cactus', ribbed([{ y: -.24, rx: .08, c: G1 }, { y: -.12, rx: .2, c: G1 }, { y: .1, rx: .23, c: G1 }, { y: up * .8, rx: .22, c: G2 }, { y: up * .96, rx: .13, c: G2 }, { y: up, rx: .03, c: G2 }], 16), ca * (L + .16), y, sa * (L + .16));
    }
    def('saguaro' + v, b, { r: .42, h: H, hp: 60, drop: 'water', soft: true, tint: .12 });
  }
  { const b = new Builder(), r = rng(3);   // prickly pear
    const pad = (x, y, z, s, a, t, d) => { b.sph('cactus', .3, x, y + s * .3, z, { c: d ? 0x7c9a5c : 0x5f7f48, sx: s, sy: s * 1.25, sz: s * .28, ry: a, rz: t, seg: 10 }); if (d) b.sph('cactus', .05, x + Math.sin(t) * -.3 * s, y + s * .68, z, { c: 0xb8325a, seg: 6 }); if (d < 2) for (let i = 0; i < 2; i++) pad(x + r.range(-.25, .25), y + s * .5, z + r.range(-.2, .2), s * .78, a + r.range(-1, 1), r.range(-.6, .6), d + 1); };
    for (let i = 0; i < 3; i++) pad(r.range(-.4, .4), 0, r.range(-.4, .4), r.range(.8, 1.1), r.range(0, 3), r.range(-.3, .3), 0);
    def('pear', b, { r: .5, h: 1, hp: 25, drop: 'food', soft: true, tint: .15 }); }
  { const b = new Builder(), r = rng(12), tips = [];   // joshua tree
    branch(b, 'rock', r, new THREE.Vector3(0, -.2, 0), new THREE.Vector3(.05, 1, 0).normalize(), 1.7, .24, 3, 0x7a6450, tips);
    for (const [p, d] of tips) for (let i = 0; i < 26; i++) { const e = new THREE.Vector3(r.range(-1, 1), r.range(-.6, 1), r.range(-1, 1)).normalize().add(d.clone().multiplyScalar(.5)).normalize(), l = r.range(.35, .55); const g = leaf.clone(); g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e), new THREE.Vector3(.055, l, 1))); b.geo('plant', g, 0, 0, 0, { c: i % 3 ? 0x7d8a52 : 0x9a9a62 }); }
    def('joshua', b, { r: .35, h: 3.4, hp: 70, drop: 'wood', tint: .1 }); }
  for (let v = 0; v < 2; v++) { const b = new Builder(), r = rng(21 + v);   // dead pines
    const H = 6.5 + v * 2; b.geo('rock', loft([{ y: -.4, rx: .34 }, { y: .5, rx: .25 }, { y: H * .5, rx: .17, x: .08 }, { y: H, rx: .03 }], 9), 0, 0, 0, { c: 0x5a4a3c });
    for (let i = 0; i < 24; i++) { const y = H * (.24 + i / 24 * .72), a = i * 2.4, l = (1 - y / H) * 2 + .35, e = [Math.cos(a) * l, y - l * .22, Math.sin(a) * l]; b.bar('rock', .028, [0, y, 0], e, { c: 0x52443a, seg: 5 }); if (l > .8) b.bar('rock', .016, [e[0] * .6, y - l * .14, e[2] * .6], [e[0] * .75 + Math.cos(a + 1) * .4, y - l * .3, e[2] * .75 + Math.sin(a + 1) * .4], { c: 0x4c4038, seg: 4 }); }
    def('deadtree' + v, b, { r: .32, h: H, hp: 80, drop: 'wood', tint: .1 }); }
  for (let v = 0; v < 3; v++) { const b = new Builder(); b.geo('rock', rockGeo(v * 7 + 3, v === 2 ? .6 : 1.1)); def('rock' + v, b, { r: .92, h: 1, hp: 1e9, solid: true, tint: .1, biomeTint: true }); }
  { const b = new Builder(), r = rng(9);   // sagebrush
    for (let i = 0; i < 90; i++) { const a = r() * TAU, t = r.range(.1, .95), g = leaf.clone(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * t * .35, r.range(0, .3), Math.sin(a) * t * .35), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(a) * t * .9 * 1, r() * 6, -Math.cos(a) * t * .9)), new THREE.Vector3(.05, r.range(.3, .6), 1))); b.geo('plant', g, 0, 0, 0, { c: r.pick([0x8a8a5c, 0x9c945f, 0x73774e, 0xa8925c]) }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05; b.bar('plant', .012, [0, 0, 0], [Math.cos(a) * .3, .4, Math.sin(a) * .3], { c: 0x6b5540, seg: 4 }); }
    def('bush', b, { r: .4, h: .7, hp: 10, soft: true, ghost: true, tint: .2, far: 260 }); }
  { const b = new Builder(), r = rng(15);
    for (let i = 0; i < 16; i++) { const a = r() * TAU, g = leaf.clone(), lean = r.range(.1, .6); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(r.range(-.12, .12), 0, r.range(-.12, .12)), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(a) * lean, a, Math.sin(a) * lean)), new THREE.Vector3(.035, r.range(.25, .55), 1))); b.geo('grass', g, 0, 0, 0, { c: r.pick([0xb8a468, 0xc9b27a, 0x9c8f58, 0xa79a5e]) }); }
    def('grass', b, { ghost: true, noShadow: true, tint: .18, far: 150 }); }
  { const b = new Builder();   // bones
    for (let i = 0; i < 6; i++) b.torus('clean', .34 - Math.abs(i - 2) * .04, .022, 0, .12, i * .19 - .5, { c: 0xe0d6c0, arc: Math.PI * .85, rz: .25, seg: 12 });
    b.bar('clean', .035, [0, .42, -.65], [0, .38, .75], { c: 0xd8cdb4 }); b.geo('clean', loft([{ y: 0, rx: .06, rz: .05 }, { y: .2, rx: .1, rz: .08 }, { y: .38, rx: .16, rz: .12 }, { y: .5, rx: .1, rz: .08 }], 9), 0, .16, -.7, { c: 0xe6dcc6, rx: -1.9 });
    for (const s of [-1, 1]) b.bar('clean', .022, [s * .12, .2, -1.12], [s * .42, .4, -1.2], { c: 0xcabd9f });
    def('bones', b, { r: .5, h: .5, ghost: true }); }
  { const b = new Builder(), r = rng(6);   // alien crystal
    for (let i = 0; i < 7; i++) { const a = r() * TAU, l = r.range(.7, 2.2), g = new THREE.CylinderGeometry(.02, .16, l, 6).toNonIndexed(); g.computeVertexNormals(); b.geo('alien', g, Math.cos(a) * .3, l * .42, Math.sin(a) * .3, { c: 0x37ff9a, glow: r.range(1.4, 2.6), rx: Math.sin(a) * .45, rz: -Math.cos(a) * .45 }); }
    def('crystal', b, { r: .6, h: 1.6, hp: 60, drop: 'parts', light: 0x40ffa0 }); }
  { const b = new Builder();   // utility pole
    b.cyl('wood', .12, .17, 8.6, 0, -.6, 0, { c: 0x6d5946, seg: 9, us: .7 }); b.box('wood', 2.5, .14, .14, 0, 7.1, 0, { c: 0x65513f }); b.box('wood', 1.7, .12, .12, 0, 6.4, 0, { c: 0x65513f });
    for (const x of [-1.1, -.5, .5, 1.1]) b.cyl('clean', .045, .06, .16, x, 7.24, 0, { c: 0x6fa39a, seg: 8 }); b.cyl('metal', .24, .24, .7, .36, 5.4, 0, { c: 0x8d8c84 }); b.bar('wood', .04, [0, 6.4, .1], [.9, 7.1, .1], { c: 0x54463a });
    def('pole', b, { r: .2, h: 8, hp: 1e9, solid: true }); }
  { const b = new Builder(), Y = 0xd8d2c2;   // guard rail 4 m
    for (const z of [-1.9, 0, 1.9]) b.box('wood', .14, .75, .16, .1, -.15, z, { c: 0x6f5e4c }); b.box('metal', .05, .13, 4, 0, .36, 0, { c: Y }); b.box('metal', .05, .13, 4, 0, .54, 0, { c: Y }); b.box('metal', .03, .08, 4, .03, .48, 0, { c: 0x9d988c });
    def('rail', b, { r: .3, h: .7, hp: 1e9, ghost: true }); }
  { const b = new Builder();   // roadside junk
    const r = rng(33);
    b.torus('rubber', .3, .12, 0, .12, 0, { c: 0x2a2826, rx: Math.PI / 2 }); b.torus('rubber', .3, .12, .08, .34, .05, { c: 0x2a2826, rx: Math.PI / 2 }); b.box('paint', .5, .5, .4, .8, 0, .2, { c: 0x6b5a48, ry: .4 }); for (let i = 0; i < 5; i++) b.cyl('metal', .035, .035, .12, r.range(-.8, 1.2), 0, r.range(-.8, .8), { c: r.pick([0xb23b2e, 0x2f6b8f, 0xd2c9b0]), rx: 1.57, ry: r() * 3, seg: 8 });
    def('junk', b, { r: .7, h: .5, hp: 20, drop: 'scrap', soft: true }); }
  return PROPS;
}

// ---- artwork -------------------------------------------------------------
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const txt = (g, t, x, y, px, w = 700, col = '#fff', al = 'center') => { g.fillStyle = col; g.font = `${w} ${px}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };

export const signs = {
  highway: lines => signTexture('hw' + lines.join('|'), 512, 88 * lines.length + 40, (g, w, h) => {
    g.fillStyle = '#17604a'; rr(g, 0, 0, w, h, 26); g.fill(); g.strokeStyle = '#eef3ea'; g.lineWidth = 7; rr(g, 10, 10, w - 20, h - 20, 18); g.stroke();
    lines.forEach((l, i) => { const [a, b] = l.split('\t'), y = 64 + i * 88; if (b) { txt(g, a, 38, y, 66, 700, '#f4f7f0', 'left'); txt(g, b, w - 38, y, 66, 700, '#f4f7f0', 'right'); } else txt(g, a, w / 2, y, 68, 700, '#f4f7f0'); });
    weather(g, w, h, .28, lines.length);
  }),
  speed: n => signTexture('sp' + n, 256, 320, (g, w, h) => { g.fillStyle = '#e9e4d6'; rr(g, 0, 0, w, h, 22); g.fill(); g.strokeStyle = '#1d1b18'; g.lineWidth = 8; rr(g, 12, 12, w - 24, h - 24, 14); g.stroke(); txt(g, 'SPEED', w / 2, 62, 62, 700, '#1d1b18'); txt(g, 'LIMIT', w / 2, 118, 62, 700, '#1d1b18'); txt(g, n, w / 2, 224, 150, 800, '#1d1b18'); weather(g, w, h, .45, 3); }),
  warn: (t, k) => signTexture('wn' + t, 320, 320, (g, w) => { g.translate(w / 2, w / 2); g.rotate(Math.PI / 4); g.fillStyle = '#e2a521'; rr(g, -108, -108, 216, 216, 18); g.fill(); g.strokeStyle = '#1d1b18'; g.lineWidth = 7; rr(g, -97, -97, 194, 194, 12); g.stroke(); g.rotate(-Math.PI / 4); const L = t.split('|'); L.forEach((l, i) => txt(g, l, 0, (i - (L.length - 1) / 2) * 52, L.length > 2 ? 50 : 58, 800, '#1d1b18')); }),
  shield: n => signTexture('sh' + n, 256, 256, (g, w) => { g.fillStyle = '#efeadb'; g.strokeStyle = '#1b1a17'; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 14); g.bezierCurveTo(160, 44, 205, 40, 222, 22); g.bezierCurveTo(262, 90, 236, 190, 128, 244); g.bezierCurveTo(20, 190, -6, 90, 34, 22); g.bezierCurveTo(51, 40, 96, 44, 128, 14); g.fill(); g.stroke(); txt(g, n, 128, 136, 128, 800, '#1b1a17'); }),
  text: (t, o = {}) => signTexture('tx' + t + JSON.stringify(o), o.w || 512, o.h || 128, (g, w, h) => { if (o.bg !== null) { g.fillStyle = o.bg || '#8f2f22'; rr(g, 0, 0, w, h, o.r ?? 8); g.fill(); } if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(0, h * .82, w, h * .07); g.fillRect(0, h * .11, w, h * .04); } const L = t.split('|'); L.forEach((l, i) => { let px = o.px || h * .72 / L.length; g.font = `${o.wt || 800} ${px}px ${F}`; px *= Math.min(1, w * .95 / g.measureText(l).width); if (o.shade) txt(g, l, w / 2 + px * .05, h * (i + .5) / L.length + px * .1, px, o.wt || 800, o.shade); txt(g, l, w / 2, h * (i + .5) / L.length + px * .05, px, o.wt || 800, o.fg || '#f6e9cd'); }); if (o.wear !== 0) weather(g, w, h, o.wear ?? .4, t.length); }),
  neon: (t, col = '#ff5a3c', o = {}) => signTexture('ne' + t + col, o.w || 512, o.h || 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = `${o.wt || 700} ${o.px || h * .72}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; for (const [lw, a, b] of [[14, .25, 22], [8, .6, 12], [4, 1, 4]]) { g.shadowColor = col; g.shadowBlur = b; g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw; g.strokeText(t, w / 2, h / 2); } g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = '#fff6ea'; g.lineWidth = 1.8; g.strokeText(t, w / 2, h / 2); }),
  plate: () => signTexture('plate', 256, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#f0b36a'); q.addColorStop(.55, '#f3dcb0'); q.addColorStop(1, '#e8d8b4'); g.fillStyle = q; rr(g, 0, 0, w, h, 12); g.fill(); g.fillStyle = '#b4623a'; g.beginPath(); g.moveTo(0, 52); g.lineTo(40, 34); g.lineTo(84, 34); g.lineTo(100, 50); g.lineTo(170, 48); g.lineTo(190, 30); g.lineTo(226, 30); g.lineTo(256, 54); g.lineTo(256, 60); g.lineTo(0, 60); g.fill(); txt(g, 'NEVADA', 128, 20, 24, 700, '#23405c'); txt(g, '100 DAYS', 128, 82, 66, 800, '#23405c'); weather(g, w, h, .2, 2); }),
};
const BB = [
  ['LAST CHANCE DINER', 'PIE. COFFEE. NO QUESTIONS.', '#d9b26a', '#7a2d1e', g => { g.fillStyle = '#7a2d1e'; g.beginPath(); g.arc(840, 210, 92, 0, 7); g.fill(); g.fillStyle = '#f2e3c2'; g.beginPath(); g.arc(840, 210, 74, 0, 7); g.fill(); g.fillStyle = '#b5522c'; g.beginPath(); g.moveTo(840, 210); g.arc(840, 210, 66, -.5, 4.6); g.fill(); }],
  ['THE TRUTH IS', 'STRAIGHT AHEAD', '#1f3a3d', '#d7f2c4', g => { g.fillStyle = '#d7f2c4'; g.beginPath(); g.ellipse(840, 200, 78, 100, 0, 0, 7); g.fill(); g.fillStyle = '#12201f'; for (const s of [-1, 1]) { g.save(); g.translate(840 + s * 34, 205); g.rotate(s * -.5); g.beginPath(); g.ellipse(0, 0, 17, 32, 0, 0, 7); g.fill(); g.restore(); } }],
  ['MIRAGE MOTOR LODGE', 'POOL (EMPTY)  TV (STATIC)', '#c5523a', '#f7e6c4', g => { g.fillStyle = '#f3b04a'; g.beginPath(); g.arc(840, 230, 90, Math.PI, 0); g.fill(); g.fillStyle = '#f7e6c4'; for (let i = 0; i < 4; i++) g.fillRect(730, 244 + i * 22, 220, 9); }],
  ['BUZZ COLA', 'STILL COLD SOMEWHERE', '#b3271f', '#fff2dc', g => { g.fillStyle = '#fff2dc'; g.beginPath(); g.moveTo(812, 90); g.lineTo(868, 90); g.lineTo(872, 150); g.quadraticCurveTo(906, 190, 896, 320); g.lineTo(784, 320); g.quadraticCurveTo(774, 190, 808, 150); g.fill(); g.fillStyle = '#5a1712'; g.fillRect(786, 200, 108, 60); }],
  ['PRAY FOR RAIN', 'DRIVE LIKE YOU MEAN IT', '#e8dcc0', '#2b3b52', g => { g.fillStyle = '#2b3b52'; g.fillRect(826, 90, 28, 230); g.fillRect(770, 150, 140, 28); }],
];
export const billboard = i => signTexture('bb' + i, 1024, 400, (g, w, h) => { const [a, b, bg, fg, art] = BB[i % BB.length]; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.globalAlpha = .12; for (let k = 0; k < 14; k++) { g.beginPath(); g.moveTo(840, 200); g.arc(840, 200, 900, k * .449, k * .449 + .22); g.fill(); } g.globalAlpha = 1; g.font = `800 100px ${F}`; const m = Math.min(1, 640 / g.measureText(a).width); txt(g, a, 56, 158, 100 * m, 800, fg, 'left'); g.font = `600 58px ${F}`; const m2 = Math.min(1, 640 / g.measureText(b).width); txt(g, b, 56, 262, 58 * m2, 600, fg, 'left'); art(g); weather(g, w, h, .42, i + 2); });
export const billboardCount = BB.length;
export { rbox };
