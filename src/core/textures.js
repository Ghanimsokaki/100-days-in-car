// Every surface in the game is generated here at load: no image files are shipped.
import * as THREE from 'three';
import { noise, fbm, ridge, clamp, smooth, rng, lerp } from './util.js';

export const T = {};
let maxAniso = 8;

function data(size, rgba, srgb) {
  const t = new THREE.DataTexture(rgba, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** fn(u,v) -> [height, r, g, b] with u,v in 0..1 and colours in 0..1. */
function surface(size, strength, fn) {
  const h = new Float32Array(size * size), c = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const r = fn(x / size, y / size);
    h[i] = r[0];
    c[i * 4] = clamp(r[1]) * 255; c[i * 4 + 1] = clamp(r[2]) * 255; c[i * 4 + 2] = clamp(r[3]) * 255; c[i * 4 + 3] = 255;
  }
  const n = new Uint8Array(size * size * 4), w = size - 1;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (h[y * size + ((x - 1) & w)] - h[y * size + ((x + 1) & w)]) * strength;
    const dy = (h[((y - 1) & w) * size + x] - h[((y + 1) & w) * size + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    n[i * 4] = (dx * l * .5 + .5) * 255; n[i * 4 + 1] = (dy * l * .5 + .5) * 255; n[i * 4 + 2] = (l * .5 + .5) * 255; n[i * 4 + 3] = 255;
  }
  return { map: data(size, c, true), normalMap: data(size, n, false) };
}

const steps = [
  ['noise', () => {
    const S = 256, d = new Uint8Array(S * S * 4);
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const u = x / S, v = y / S;
      d[i * 4] = clamp(fbm(u * 4, v * 4, 5, 4) * .9 + .5) * 255;
      d[i * 4 + 1] = clamp(fbm(u * 16 + 9, v * 16, 4, 16) * .9 + .5) * 255;
      d[i * 4 + 2] = clamp(fbm(u * 24, v * 3 + 4, 4, 0 || 24) * .9 + .5) * 255;
      d[i * 4 + 3] = clamp(ridge(u * 6, v * 6, 4, 6)) * 255;
    }
    T.noise = data(S, d, false);
  }],
  ['asphalt', () => {
    const r = rng(5), S = 512;
    const speck = new Float32Array(S * S).map(() => r());
    Object.assign(T, { asphalt: surface(S, 2.2, (u, v) => {
      const s = speck[(v * S | 0) * S + (u * S | 0)];
      const jx = noise(u * 26, v * 26, 26) * .11 + noise(u * 64, v * 64, 64) * .05, jy = noise(u * 26 + 9, v * 26, 26) * .11;
      const crack = smooth(.978, .997, 1 - Math.abs(noise(u * 4 + jx, v * 4 + 3 + jy, 4)));
      const crack2 = smooth(.984, .998, 1 - Math.abs(noise(u * 11 + 5 + jx * 2, v * 11 + jy * 2, 11))) * .75;
      const c = Math.max(crack * smooth(-.05, .3, noise(u * 3, v * 3 + 7, 3)), crack2 * smooth(.12, .4, noise(u * 2 + 4, v * 2, 2)));
      const g = .25 + (s - .5) * .13 + fbm(u * 6, v * 6, 4, 6) * .06 - c * .17;
      return [s * .9 - c * 1.6, g * 1.03, g, g * .97];
    }) });
  }],
  ['sand', () => {
    T.sand = surface(512, 3.2, (u, v) => {
      const warp = fbm(u * 4, v * 4, 3, 4) * .9;
      const rip = Math.sin((v * 22 + warp * 2.4 + Math.sin(u * 6.283) * .25) * 6.283) * .5 + .5;
      const f = fbm(u * 24, v * 24, 3, 24);
      const peb = smooth(.52, .7, noise(u * 46, v * 46 + 3, 46));
      const l = .93 + f * .15 + rip * .04 - peb * .05;
      return [rip * .32 * smooth(-.3, .25, noise(u * 3, v * 3, 3)) + f * .4 + peb * .3, l, l * .985, l * .965];
    });
  }],
  ['wood', () => {
    // Four boards across, long grain along v.
    const tone = [.92, 1.06, .84, 1.0];
    T.wood = surface(512, 3, (u, v) => {
      const b = Math.floor(u * 4), f = u * 4 - b;
      const gap = smooth(0, .035, f) * smooth(1, .965, f);
      const off = b * 7.3;
      const g = noise(u * 40 + off, v * 3 + off, 256) * .5 + noise(u * 110, v * 6 + off, 256) * .35;
      const kx = f - (.3 + .4 * ((b * .37) % 1)), ky = ((v + b * .29) % 1) - .5;
      const kd = Math.hypot(kx * 1.1, ky * 5), knot = smooth(.22, .02, kd);
      const ring = Math.sin(kd * 60) * smooth(.45, .1, kd) * .3;
      const nail = smooth(.045, .02, Math.hypot(Math.abs(f - .5) - .32, (Math.abs(((v * 1) % 1) - .5) - .46) * 4));
      const l = tone[b] * (.78 + g * .28 + ring * .3) * (.25 + .75 * gap) * (1 - knot * .5) * (1 - nail * .6);
      return [gap * 1.6 + g * .35 - knot * .3 + nail * .2, l, l * .97, l * .92];
    });
    const st = [1, .93, 1.05, .9, 1.02, .95, 1, .9];
    T.siding = surface(256, 3, (u, v) => {
      const b = Math.floor(v * 8), f = v * 8 - b;
      const lap = smooth(0, .12, f), g = noise(u * 6 + b * 3, v * 90, 256) * .5;
      const peel = smooth(.2, .62, fbm(u * 5 + 2, v * 5, 4, 5)) * .7;
      const l = st[b] * (.86 + g * .12) * (.45 + .55 * lap);
      return [f * -.9 + lap * 1.6 + g * .3 - peel * .25, lerp(l, l * .62, peel), lerp(l, l * .54, peel), lerp(l, l * .46, peel)];
    });
  }],
  ['metal', () => {
    T.corr = surface(256, 2.4, (u, v) => {
      const w = Math.sin(u * 6.283 * 12), sm = smooth(.94, .99, Math.abs(((v * 2) % 1) - .5) * 2);
      const l = .84 + w * .1 + fbm(u * 8, v * 2, 3, 8) * .16 - sm * .2;
      return [w * 1.1 - sm, l, l, l];
    });
    T.plate = surface(256, 1.6, (u, v) => {
      const s = noise(u * 80, v * 5, 80) * .4 + noise(u * 6, v * 70, 70) * .3;
      const rv = smooth(.028, .018, Math.hypot(((u * 4) % 1 - .5) / 4, (Math.abs(v - .5) - .47)));
      const l = .92 + s * .09 + fbm(u * 5, v * 5, 3, 5) * .1;
      return [s * .15 + rv * 2, l, l, l];
    });
  }],
  ['masonry', () => {
    T.plaster = surface(512, 2.2, (u, v) => {
      const f = fbm(u * 12, v * 12, 5, 12), big = fbm(u * 3 + 4, v * 3, 3, 3);
      const cr = smooth(.965, .995, 1 - Math.abs(noise(u * 4 + f * .4, v * 4 + 9, 4))) * smooth(0, .3, big);
      const l = .93 + f * .13 + big * .1 - cr * .4;
      return [f * .9 - cr * 2, l, l * .99, l * .97];
    });
    T.block = surface(256, 2.6, (u, v) => {
      const ry = Math.floor(v * 8), uu = u * 4 + (ry & 1) * .5, bx = Math.floor(uu), fx = uu - bx, fy = v * 8 - ry;
      const m = smooth(0, .05, fx) * smooth(1, .95, fx) * smooth(0, .1, fy) * smooth(1, .9, fy);
      const t = .9 + (((bx % 4) * 13 + ry * 7) % 5) * .035, f = fbm(u * 20, v * 20, 3, 20);
      const l = (t + f * .16) * (.62 + .38 * m);
      return [m * 1.5 + f * .4, l, l, l];
    });
    T.tile = surface(256, 1.5, (u, v) => {
      const a = Math.floor(u * 4), b = Math.floor(v * 4), fx = u * 4 - a, fy = v * 4 - b;
      const m = smooth(0, .03, fx) * smooth(1, .97, fx) * smooth(0, .03, fy) * smooth(1, .97, fy);
      const l = ((a + b) & 1 ? .95 : .34) * (.55 + .45 * m) + fbm(u * 7, v * 7, 4, 7) * .16;
      return [m, l, l * .98, l * .94];
    });
    T.roof = surface(256, 3, (u, v) => {
      const ry = Math.floor(v * 8), uu = u * 6 + (ry & 1) * .5, bx = Math.floor(uu), fx = uu - bx, fy = v * 8 - ry;
      const m = smooth(0, .05, fx) * smooth(1, .95, fx), t = .8 + (((bx % 6) * 5 + ry * 11) % 7) * .05;
      const l = t * (.5 + .5 * m) * (.55 + .45 * smooth(0, .3, fy)) + noise(u * 60, v * 60, 60) * .08;
      return [fy * 1.4 + m * .5, l, l, l];
    });
    T.cloth = surface(256, 1.4, (u, v) => {
      const w = Math.sin(u * 6.283 * 64) * Math.sin(v * 6.283 * 64), f = fbm(u * 6, v * 6, 4, 6);
      const l = .92 + w * .02 + f * .17;
      return [w * .16 + f * 1.7, l, l, l];
    });
  }],
  ['sprites', () => {
    const cv = (s, draw) => { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    // Soft smoke puff, lit from above, with noisy edges.
    const S = 128, d = new Uint8Array(S * S * 4);
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const u = x / S * 2 - 1, v = y / S * 2 - 1, r = Math.hypot(u, v);
      const n = fbm(u * 2.2 + 5, v * 2.2 + 3, 5) * .9;
      const a = smooth(1, .15, r + n * .55) * smooth(1, .8, r);
      const l = clamp(.78 + v * .18 + n * .35);
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = l * 255; d[i * 4 + 3] = a * 255;
    }
    T.smoke = data(S, d, true); T.smoke.wrapS = T.smoke.wrapT = THREE.ClampToEdgeWrapping;
    T.glow = cv(128, (g, s) => { const q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.18, 'rgba(255,255,255,.55)'); q.addColorStop(.5, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); });
    T.flash = cv(128, (g, s) => {
      g.translate(s / 2, s / 2); const r = rng(8);
      for (let i = 0; i < 11; i++) { g.rotate(r.range(.4, .8)); const l = r.range(.55, .98) * s / 2, q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,255,240,1)'); q.addColorStop(.4, 'rgba(255,210,110,.8)'); q.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -s * .05); g.lineTo(l, 0); g.lineTo(0, s * .05); g.fill(); }
      const q = g.createRadialGradient(0, 0, 0, 0, 0, s * .22); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = q; g.fillRect(-s / 2, -s / 2, s, s);
    });
    T.shadow = cv(64, (g, s) => { const q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); q.addColorStop(0, 'rgba(0,0,0,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); });
  }],
];
export const textureSteps = steps.length;
export function buildTextures(renderer, i) { maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); steps[i][1](); return steps[i][0]; }

// Text and paint surfaces: signs, plates, billboards.
const signCache = new Map();
export function signTexture(key, w, h, draw) {
  if (signCache.has(key)) return signCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  signCache.set(key, t);
  return t;
}
export function weather(g, w, h, amt = .35, seed = 1) {
  const r = rng(seed);
  g.save(); g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26 * amt * 3; i++) { const x = r() * w, y = r() * h, q = g.createRadialGradient(x, y, 0, x, y, r.range(.03, .16) * w); q.addColorStop(0, `rgba(110,62,30,${amt * r.range(.3, .9)})`); q.addColorStop(1, 'rgba(110,62,30,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  for (let i = 0; i < 24; i++) { const x = r() * w; g.fillStyle = `rgba(90,56,30,${amt * r() * .5})`; g.fillRect(x, 0, r.range(1, 5), h * r.range(.2, 1)); }
  g.restore();
}
