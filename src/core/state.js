// One shared object that the systems hang off, so modules never import in circles.
export const G = {
  mode: 'loading',        // loading | menu | play | panel | paused | dead | won
  scene: null, camera: null, renderer: null,
  day: 1, clock: .12,     // clock: 0 = 6 AM, 1 = next 6 AM
  dayLength: 100, difficulty: 'normal',
  goal: 80000, elapsed: 0, real: 0,
  stats: { kills: 0, roadkill: 0, looted: 0, built: 0, crafted: 0, shots: 0, hits: 0 },
  shake: 0, hurt: 0, night: 0, blood: 0, storm: 0,
  settings: { quality: 'high', sens: 1, volume: .8, music: .6, invert: false },
};
export const DAY_PART = .62;  // share of the cycle that is daylight
if (typeof window !== 'undefined') window.__G = G;
