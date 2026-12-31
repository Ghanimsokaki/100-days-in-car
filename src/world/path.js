// The route: a deterministic road, terrain height field, biomes and where every structure sits.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { noise, fbm, ridge, smooth, clamp, lerp, rng } from '../core/util.js';

export const ROAD_W = 9.4, SLOT = 330, CHUNK = 100;
const rawX = s => 62 * Math.sin(s / 410) + 20 * Math.sin(s / 163 + 1.3) - 19.27;
const rawDX = s => 62 / 410 * Math.cos(s / 410) + 20 / 163 * Math.cos(s / 163 + 1.3);
const rawY = s => 5.5 * Math.sin(s / 520) + 2.2 * Math.sin(s / 223 + 2);
// Towns sit on every eighth slot; the road runs straight and level through them.
const townC = s => { const k = Math.round((s - 4 * SLOT) / (8 * SLOT)); return k < 0 ? -1e9 : (8 * k + 4) * SLOT; };
const townW = (s, c) => 1 - smooth(96, 215, Math.abs(s - c));
export const roadX = s => { const c = townC(s), w = townW(s, c); return w > 0 ? lerp(rawX(s), rawX(c) + rawDX(c) * (s - c), w) : rawX(s); };
export const roadDX = s => { const c = townC(s); return Math.abs(s - c) < 216 ? roadX(s + .5) - roadX(s - .5) : rawDX(s); };
export const roadY = s => { const c = townC(s), w = townW(s, c); return w > 0 ? lerp(rawY(s), rawY(c), w) : rawY(s); };
export const roadYaw = s => -Math.atan(roadDX(s));
export const lateral = (x, s) => (x - roadX(s)) * Math.cos(roadYaw(s));

const c = h => new THREE.Color(h);
export const BIOMES = [
  { id: 'dust', name: 'Dust Flats', from: 0, ground: c(0xc79a63), rock: c(0xa87a52), dust: c(0xb98d5a), haze: c(0xe2c49a), hill: 16, tint: [1.03, 1, .95], p: { saguaro: 5, joshua: 1.4, bush: 16, grass: 90, rock: 9, pear: 5, bones: .3 } },
  { id: 'mesa', name: 'Red Mesa', from: .2, ground: c(0xb97a50), rock: c(0xa35a38), dust: c(0xab6c45), haze: c(0xe6b691), hill: 34, tint: [1.05, .985, .93], p: { saguaro: 1.5, joshua: 3.5, bush: 11, grass: 45, rock: 20, pear: 3, bones: .4 } },
  { id: 'pines', name: 'Dead Pines', from: .42, ground: c(0x7d6c4c), rock: c(0x6a6258), dust: c(0x77684c), haze: c(0xb9b7a6), hill: 26, tint: [.98, 1.01, .98], p: { deadtree: 22, bush: 14, grass: 170, rock: 10, bones: .3 } },
  { id: 'salt', name: 'Salt White', from: .62, ground: c(0xd9d2c4), rock: c(0xa39a90), dust: c(0xd6cdbd), haze: c(0xe9e6e0), hill: 7, tint: [.99, 1, 1.03], p: { bush: 3, grass: 14, rock: 6, deadtree: 1.2, bones: 1 } },
  { id: 'zone', name: 'Restricted Zone', from: .8, ground: c(0x6f705c), rock: c(0x57584f), dust: c(0x6b6b57), haze: c(0x9db39a), hill: 22, tint: [.95, 1.03, .97], p: { deadtree: 7, bush: 7, grass: 60, rock: 14, crystal: 5, bones: .8 } },
];
const mixed = { ground: c(0), rock: c(0), dust: c(0), haze: c(0), tint: [1, 1, 1], p: {}, hill: 0, i: 0, name: '' };
export function biomeIndex(s) { const f = s / G.goal; let i = 0; while (i < 4 && f >= BIOMES[i + 1].from) i++; return i; }
export function biomeAt(s, out = mixed) {
  const f = clamp(s / G.goal, 0, 1.2), i = biomeIndex(s), a = BIOMES[i], b = BIOMES[Math.min(4, i + 1)];
  const t = i < 4 ? smooth(b.from - .03, b.from, f) : 0;
  for (const k of ['ground', 'rock', 'dust', 'haze']) out[k].copy(a[k]).lerp(b[k], t);
  out.hill = lerp(a.hill, b.hill, t); out.i = i; out.t = t; out.name = a.name; out.id = a.id; out.a = a; out.b = b;
  for (let k = 0; k < 3; k++) out.tint[k] = lerp(a.tint[k], b.tint[k], t);
  return out;
}

// ---- structure placement -------------------------------------------------
export const SIZES = { home: [27, 17], gas: [19, 13], motel: [24, 13], diner: [16, 11], farm: [24, 18], garage: [15, 11], town: [47, 82], checkpoint: [21, 13], crash: [22, 14], church: [13, 15], house: [15, 13], lab: [18, 13], tower: [12, 12], area51: [70, 80] };
const WEIGHTS = [
  { gas: 3, diner: 3, house: 3, garage: 2.4, farm: 2, motel: 2, church: .7, checkpoint: .5, crash: .6 },
  { gas: 2.6, motel: 2.5, garage: 2.4, diner: 1.5, crash: 1.5, checkpoint: 1.4, house: 1.2, tower: 1.2 },
  { house: 3, farm: 3, church: 2, gas: 2, garage: 1.6, checkpoint: 1.2, motel: 1, tower: 1 },
  { crash: 2.6, gas: 2, tower: 2, garage: 2, checkpoint: 2, motel: 1.2, lab: 1 },
  { lab: 3.5, checkpoint: 3.5, tower: 2, crash: 1.6, gas: 1.8, garage: 1.4 },
];
const slots = new Map();
let seedBase = 1;
export function setSeed(v) { seedBase = v; slots.clear(); }
export const getSeed = () => seedBase;
export function slot(i) {
  if (i < 0) return null;
  if (slots.has(i)) return slots.get(i);
  const r = rng(i * 7919 + seedBase * 104729 + 17), last = Math.floor(G.goal / SLOT);
  let o = null, s = i * SLOT + r.range(-55, 55), type;
  if (i === 0) { type = 'home'; s = 40; }
  else if (i === last) { type = 'area51'; s = G.goal + 80; }
  else if (i > last || i === last - 1) type = null;
  else if (i === 1) { type = 'gas'; s = 310; }
  else if (i % 8 === 4) { type = 'town'; s = i * SLOT; }
  else if (r() < .1) type = null;
  else { const w = WEIGHTS[biomeIndex(s)]; let t = r() * Object.values(w).reduce((a, b) => a + b); for (const k in w) if ((t -= w[k]) <= 0) { type = k; break; } type ||= 'gas'; }
  if (type) {
    const [hw, hd] = SIZES[type], side = i === 0 ? 1 : r() < .5 ? -1 : 1, yaw = roadYaw(s);
    const mid = type === 'area51' || type === 'town', lat = mid ? 0 : side * (ROAD_W / 2 + 7 + hd + r.range(0, 5));
    o = { i, type, s, side, hw, hd, lat, x: roadX(s) + Math.cos(yaw) * lat, z: -s - Math.sin(yaw) * lat, y: 0, yaw: mid ? yaw : yaw - side * Math.PI / 2, seed: r.int(1, 1e6), variant: r.int(0, 2) };
    o.cos = Math.cos(o.yaw); o.sin = Math.sin(o.yaw); o.y = roadY(s);
  }
  slots.set(i, o);
  return o;
}

/** Terrain height at world x/z. */
export function height(x, z) {
  const s = -z, d = Math.abs(lateral(x, s)), base = roadY(s);
  let h = base + noise(x * .07, z * .07) * .38 * smooth(5, 14, d) + noise(x * .021 + 40, z * .021) * 1.3 * smooth(14, 46, d);
  if (d > 40) {
    const m = smooth(40, 170, d) * smooth(440, 330, d), hill = biomeAt(s).hill;
    const a = fbm(x * .0052, z * .0052, 4), b = ridge(x * .0061 + 9, z * .0061, 3);
    h += m * hill * (a * 1.1 + Math.max(0, b - .62) * 3.4 + .1);
  }
  const k = Math.round(s / SLOT);
  for (let i = k - 1; i <= k + 1; i++) {
    const q = slot(i); if (!q) continue;
    const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) > 130 || Math.abs(dz) > 130) continue;
    const e = Math.max(Math.abs(dx * q.cos - dz * q.sin) - q.hw, Math.abs(dx * q.sin + dz * q.cos) - q.hd);
    if (e < 14) h = lerp(h, q.y, 1 - smooth(1, 14, e));
  }
  return h;
}
const nA = new THREE.Vector3();
export function normalAt(x, z, e = 1.2, out = nA) { return out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); }
/** True if a point is within `pad` metres of a structure pad. */
const TOWNS = ['Safe Harbor', 'Dry Creek', 'Mercy', 'Copper Bend', 'Last Light', 'Tin Cup', 'Salvation', 'Halfway', 'Broken Bow', 'New Hope'];
export const townName = i => TOWNS[Math.floor(i / 8) % TOWNS.length];
export function onPad(x, z, pad = 2) {
  const k = Math.round(-z / SLOT);
  for (let i = k - 1; i <= k + 1; i++) { const q = slot(i); if (!q) continue; const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.cos - dz * q.sin) < q.hw + pad && Math.abs(dx * q.sin + dz * q.cos) < q.hd + pad) return q; }
  return null;
}
