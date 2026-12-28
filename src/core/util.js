// Small maths helpers, seeded randomness and noise shared by every module.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const sign = v => (v < 0 ? -1 : 1);

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.chance = p => f() < p;
  return f;
}
export const R = rng((Date.now() & 0xffffff) + 7);

const P = new Uint8Array(512);
{ const r = rng(1337), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const G2 = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);

/** Gradient noise in -1..1. With `per`, it tiles every `per` units. */
export function noise(x, y, per = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const m = v => ((v % per) + per) % per & 255;
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1), u = fade(xf), v = fade(yf);
  const g = (h, a, b) => { const q = G2[h & 7]; return q[0] * a + q[1] * b; };
  const a = g(P[P[x0] + y0], xf, yf), b = g(P[P[x1] + y0], xf - 1, yf);
  const c = g(P[P[x0] + y1], xf, yf - 1), d = g(P[P[x1] + y1], xf - 1, yf - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
export function fbm(x, y, oct = 4, per = 0) {
  let s = 0, a = .5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f, per ? per * f : 256); a *= .5; f *= 2; }
  return s;
}
export const ridge = (x, y, oct = 4, per = 0) => {
  let s = 0, a = .5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(noise(x * f, y * f, per ? per * f : 256))); a *= .5; f *= 2; }
  return s;
};
export const fmtTime = h => { const H = Math.floor(h) % 24, M = Math.floor((h % 1) * 60); return `${((H + 11) % 12) + 1}:${String(M).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
