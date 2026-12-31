// Searchable containers: a closed and an opened look for each, plus what they tend to hold.
import * as THREE from 'three';
import { Builder } from '../core/geo.js';
import { R as RND } from '../core/util.js';

const defs = {
  crate: { name: 'Crate', size: [.85, .7, .6], t: 'general', draw(b, o) {
    b.box('wood', .8, .55, .55, 0, .02, 0, { c: 0xa57b50, us: .8 }); for (const x of [-.39, .39]) for (const z of [-.26, .26]) b.box('wood', .07, .62, .07, x, 0, z, { c: 0x7d5a3a }); for (const y of [.04, .5]) for (const z of [-.285, .285]) b.box('wood', .84, .08, .03, 0, y, z, { c: 0x8a6544, rot: true });
    if (o) { b.box('rubber', .72, .02, .47, 0, .56, 0, { c: 0x120d09 }); b.box('wood', .84, .05, .6, .3, .3, .5, { c: 0xa57b50, rx: 1.1 }); } else b.box('wood', .86, .05, .62, 0, .58, 0, { c: 0xb28758 }); } },
  shelf: { name: 'Shelves', size: [1.5, 1.7, .45], t: 'pantry', draw(b, o) {
    for (const x of [-.72, .72]) b.box('metal', .04, 1.7, .42, x, 0, 0, { c: 0x8f8a80 }); const cols = [0xb23b2e, 0x2f6b8f, 0xd2a23c, 0x4d7a4a, 0xc9c0a8, 0x8a4a7a];
    for (let i = 0; i < 4; i++) { b.box('metal', 1.46, .03, .42, 0, .15 + i * .48, 0, { c: 0xa39d90 }); const n = o ? 2 : 8; for (let k = 0; k < n; k++) { const x = -.6 + (o ? k * .9 + i * .1 : k * .17), c = cols[(k * 3 + i * 2) % 6]; (k + i) % 3 ? b.cyl('clean', .05, .05, .13, x, .18 + i * .48, .06 * ((k % 3) - 1), { c, seg: 10, ...(o ? { rx: 1.57, ry: 1 } : {}) }) : b.box('clean', .12, .2, .07, x, .18 + i * .48, 0, { c }); } } } },
  fridge: { name: 'Fridge', size: [.8, 1.75, .7], t: 'food', draw(b, o) {
    b.box('paint', .78, 1.72, .6, 0, .02, -.04, { c: 0xd8d6c4, r: .06, seg: 2 }); if (o) { b.box('rubber', .66, 1.5, .02, 0, .14, .262, { c: 0x1a1c1c }); b.box('paint', .07, 1.64, .7, -.42, .05, .58, { c: 0xe2e0cf, r: .03 }); for (let i = 0; i < 3; i++) b.box('metal', .64, .015, .03, 0, .45 + i * .36, .27, { c: 0x9a978c }); } else { b.box('paint', .78, 1.16, .07, 0, .04, .3, { c: 0xe2e0cf, r: .03 }); b.box('paint', .78, .46, .07, 0, 1.24, .3, { c: 0xe2e0cf, r: .03 }); b.box('chrome', .03, .4, .05, .3, .62, .36, { r: .01 }); b.box('chrome', .03, .2, .05, .3, 1.36, .36, { r: .01 }); } } },
  drawers: { name: 'Dresser', size: [1.0, .85, .5], t: 'home', draw(b, o) {
    b.box('wood', 1, .8, .46, 0, .05, 0, { c: 0x7a5236, r: .015 }); b.box('wood', 1.06, .04, .52, 0, .84, 0, { c: 0x8a6242 }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const op = o && (i + (s > 0 ? 1 : 0)) % 2; b.box('wood', .45, .21, .03, s * .235, .1 + i * .245, op ? .42 : .24, { c: 0x966c48, r: .01 }); if (op) b.box('rubber', .4, .14, .2, s * .235, .12 + i * .245, .32, { c: 0x1a120c }); b.sph('chrome', .02, s * .235, .2 + i * .245, op ? .445 : .265, { seg: 6 }); } } },
  locker: { name: 'Locker', size: [.95, 1.85, .5], t: 'gear', draw(b, o) {
    b.box('paint', .92, 1.82, .44, 0, .02, 0, { c: 0x5c6e68 }); for (const s of [-1, 1]) { if (o) { b.box('rubber', .4, 1.66, .02, s * .23, .1, .225, { c: 0x11100f }); b.box('paint', .03, 1.7, .42, s * .45, .08, .42, { c: 0x6d807a }); } else { b.box('paint', .43, 1.72, .03, s * .23, .07, .235, { c: 0x6d807a, r: .01 }); for (let i = 0; i < 4; i++) b.box('rubber', .24, .018, .01, s * .23, 1.42 + i * .06, .254, { c: 0x23302c }); b.box('chrome', .03, .13, .03, s * .08, .9, .26); } } } },
  toolbox: { name: 'Tool chest', size: [.95, .95, .5], t: 'tools', draw(b, o) {
    b.box('paint', .9, .74, .44, 0, .12, 0, { c: 0x9a2b20, r: .02 }); for (const x of [-.36, .36]) for (const z of [-.16, .16]) b.cyl('rubber', .05, .05, .05, x, .05, z, { rz: 1.57, c: 0x1a1a1a }); for (let i = 0; i < 4; i++) { const op = o && i & 1; b.box('paint', .82, .14, .03, 0, .16 + i * .17, op ? .42 : .225, { c: 0xb03626, r: .01 }); b.box('chrome', .4, .02, .03, 0, .24 + i * .17, op ? .44 : .245); if (op) b.box('rubber', .78, .1, .2, 0, .17 + i * .17, .31, { c: 0x181412 }); } if (!o) { b.box('metal', .3, .06, .1, -.15, .87, 0, { c: 0x9a958a, ry: .3 }); b.cyl('metal', .03, .03, .2, .25, .9, .05, { rx: 1.57, ry: .6, c: 0x7a756c }); } } },
  ammo: { name: 'Ammo box', size: [.75, .42, .42], t: 'ammo', draw(b, o) {
    b.box('metal', .7, .34, .36, 0, .01, 0, { c: 0x56603c, r: .02 }); b.box('clean', .3, .1, .005, 0, .12, .184, { c: 0xd8b84a }); if (o) { b.box('rubber', .62, .02, .28, 0, .34, 0, { c: 0x0e0f0a }); b.box('metal', .72, .05, .38, 0, .5, -.24, { c: 0x5f6a43, rx: -1.3 }); } else { b.box('metal', .73, .06, .39, 0, .345, 0, { c: 0x5f6a43, r: .015 }); b.bar('metal', .012, [-.14, .43, 0], [.14, .43, 0], { c: 0x2e3222 }); } } },
  medkit: { name: 'Medical cabinet', size: [.6, .75, .25], t: 'med', draw(b, o) {
    b.box('paint', .56, .7, .18, 0, .02, 0, { c: 0xe4e0d2, r: .02 }); if (o) { b.box('rubber', .48, .6, .01, 0, .07, .092, { c: 0x2a2624 }); b.box('paint', .03, .66, .5, -.28, .04, .32, { c: 0xece8da }); } else { b.box('paint', .52, .66, .02, 0, .04, .1, { c: 0xeeeadd }); b.box('clean', .08, .28, .01, 0, .24, .113, { c: 0xc23a2a }); b.box('clean', .28, .08, .01, 0, .34, .113, { c: 0xc23a2a }); } } },
  safe: { name: 'Safe', size: [.7, .8, .6], t: 'rich', draw(b, o) {
    b.box('metal', .66, .74, .56, 0, .04, 0, { c: 0x3a4644, r: .03, seg: 2 }); if (o) { b.box('rubber', .5, .56, .02, 0, .13, .275, { c: 0x0b0c0c }); b.box('metal', .08, .62, .56, -.38, .1, .5, { c: 0x4a5855, r: .02 }); } else { b.box('metal', .56, .62, .04, 0, .1, .28, { c: 0x4a5855, r: .015 }); b.cyl('chrome', .075, .075, .04, .05, .46, .32, { rx: 1.57 }); b.torus('chrome', .07, .012, -.15, .4, .34, {}); } } },
  barrel: { name: 'Fuel drum', size: [.62, .95, .62], t: 'fuel', draw(b, o) {
    b.cyl('paint', .29, .29, .9, 0, .02, 0, { c: o ? 0x5a4634 : 0xa33b22, seg: 22 }); for (const y of [.05, .32, .62, .9]) b.torus('paint', .292, .014, 0, y, 0, { rx: 1.57, c: o ? 0x4a3a2c : 0x8a2f1a, seg: 26 }); b.cyl('metal', .03, .03, .03, .15, .92, 0, { c: 0x2a2724 }); if (!o) { b.box('clean', .22, .16, .01, 0, .42, .29, { c: 0xe2b23a }); } } },
  suitcase: { name: 'Luggage', size: [.75, .32, .5], t: 'home', draw(b, o) {
    b.box('cloth', .7, .13, .46, 0, 0, 0, { c: 0x7a3f26, r: .04 }); if (o) { b.box('rubber', .62, .02, .38, 0, .115, 0, { c: 0x241610 }); b.box('cloth', .7, .1, .46, 0, .2, -.28, { c: 0x8a4a2e, r: .04, rx: -1.35 }); b.box('cloth', .3, .06, .3, .3, 0, .38, { c: 0xb9ac8e, ry: .5, r: .02 }); } else { b.box('cloth', .7, .13, .46, 0, .13, 0, { c: 0x8a4a2e, r: .04 }); for (const x of [-.2, .2]) b.box('chrome', .05, .06, .02, x, .1, .235); } } },
  military: { name: 'Military crate', size: [1.2, .6, .6], t: 'mil', draw(b, o) {
    b.box('paint', 1.15, .46, .54, 0, .04, 0, { c: 0x4c5636, r: .02 }); for (const x of [-.45, 0, .45]) b.box('metal', .06, .5, .58, x, .02, 0, { c: 0x3a422a }); if (o) { b.box('rubber', 1.05, .02, .44, 0, .5, 0, { c: 0x0c0d09 }); b.box('paint', 1.17, .08, .56, 0, .74, -.36, { c: 0x566140, rx: -1.25 }); } else { b.box('paint', 1.18, .09, .58, 0, .5, 0, { c: 0x566140, r: .02 }); b.box('clean', .4, .1, .005, .1, .2, .28, { c: 0xd8d2b8 }); } } },
  alien: { name: 'Containment pod', size: [.9, 1.5, .8], t: 'alien', draw(b, o) {
    b.cyl('metal', .42, .46, .25, 0, 0, 0, { c: 0x4a524e, seg: 20 }); b.cyl('metal', .4, .42, .18, 0, 1.25, 0, { c: 0x4a524e, seg: 20 }); b.cyl('clean', .3, .3, 1.0, 0, .25, 0, { c: o ? 0x16301f : 0x2cff90, glow: o ? 1 : 1.7, seg: 18 }); for (let i = 0; i < 5; i++) { const a = i * 1.257; b.box('metal', .05, 1.02, .05, Math.cos(a) * .38, .25, Math.sin(a) * .38, { c: 0x59625d }); } } },
  trash: { name: 'Trash can', size: [.55, .8, .55], t: 'junk', draw(b, o) {
    b.cyl('corr', .25, .21, .7, 0, 0, 0, { c: 0x8d928c, seg: 18 }); if (o) { b.cyl('rubber', .22, .22, .02, 0, .69, 0, { c: 0x120f0d }); b.cyl('corr', .27, .27, .05, .38, .1, .1, { rz: 1.2, c: 0x9aa09a, seg: 18 }); } else { b.cyl('corr', .27, .27, .06, 0, .7, 0, { c: 0x9aa09a, seg: 18 }); b.box('metal', .12, .04, .03, 0, .76, 0, { c: 0x5a5e5a }); } } },
};
export const CONTAINERS = {};
export function buildContainers() {
  for (const k in defs) { const d = defs[k], a = new Builder(), b = new Builder(); d.draw(a, false); d.draw(b, true); CONTAINERS[k] = { ...d, closed: a.bake(), open: b.bake() }; }
}

// [item, weight, min, max]
export const LOOT = {
  general: [['wood', 6, 2, 5], ['scrap', 5, 1, 4], ['cloth', 3, 1, 3], ['beans', 2, 1, 2], ['water', 2, 1, 2], ['parts', 1.4, 1, 1], ['pistol', 2, 6, 12]],
  pantry: [['beans', 6, 1, 3], ['corn', 3, 1, 2], ['water', 6, 1, 3], ['seeds', 1.2, 1, 2], ['cloth', 1, 1, 2], ['bandage', 1, 1, 1]],
  food: [['water', 6, 1, 3], ['meat', 4, 1, 2], ['beans', 3, 1, 2], ['corn', 2, 1, 2], ['cola', 3, 1, 2]],
  home: [['cloth', 6, 1, 4], ['bandage', 3, 1, 2], ['watch', 1.6, 1, 1], ['pistol', 2, 4, 10], ['cash', 3, 5, 25], ['seeds', 1, 1, 2], ['gnome', 1.3, 1, 1], ['vase', 1.4, 1, 1], ['camera', 1.4, 1, 1], ['silver', 1, 1, 1]],
  gear: [['cloth', 3, 1, 3], ['pistol', 3, 6, 14], ['shells', 2.4, 2, 6], ['bandage', 2, 1, 2], ['parts', 2, 1, 2], ['shotgun', .5, 1, 1], ['revolver', .6, 1, 1], ['vest', .35, 1, 1]],
  tools: [['scrap', 6, 2, 6], ['parts', 4, 1, 2], ['fuel', 2.4, 1, 1], ['wood', 2, 1, 4], ['dynamite', .7, 1, 2], ['kit', 1, 1, 1], ['axe', .5, 1, 1]],
  ammo: [['pistol', 5, 8, 18], ['shells', 4, 4, 8], ['rifle', 3, 4, 10], ['dynamite', 1.2, 1, 2]],
  med: [['bandage', 6, 1, 3], ['medkit', 3, 1, 1], ['water', 1, 1, 1]],
  rich: [['gold', 5, 1, 2], ['silver', 3, 1, 2], ['cash', 5, 25, 90], ['watch', 3, 1, 2], ['revolver', .7, 1, 1]],
  fuel: [['fuel', 9, 1, 2], ['scrap', 1, 1, 3]],
  mil: [['rifle', 4, 6, 14], ['shells', 3, 4, 10], ['dynamite', 2.6, 1, 3], ['medkit', 2, 1, 1], ['parts', 3, 1, 3], ['riflegun', 1, 1, 1], ['shotgun', .8, 1, 1]],
  alien: [['core', 5, 1, 1], ['parts', 4, 2, 4], ['gold', 2, 1, 2], ['medkit', 1.5, 1, 2]],
  junk: [['scrap', 5, 1, 3], ['cloth', 3, 1, 2], ['cola', 1, 1, 1], ['watch', .3, 1, 1]],
  // things left lying around a building
  floor: [['wood', 5, 1, 4], ['scrap', 5, 1, 3], ['cloth', 3, 1, 2], ['beans', 2, 1, 1], ['water', 2.4, 1, 1], ['corn', 1.4, 1, 2], ['bandage', 1.2, 1, 1], ['gnome', .8, 1, 1], ['vase', .7, 1, 1], ['camera', .7, 1, 1], ['silver', .6, 1, 1], ['fuel', 1, 1, 1], ['pistol', 1.6, 4, 8], ['tv', .8, 1, 1], ['painting', .5, 1, 1], ['drum', .8, 1, 1]],
  supply: [['medkit', 4, 1, 2], ['fuel', 5, 2, 3], ['beans', 5, 3, 5], ['water', 5, 3, 5], ['rifle', 4, 10, 20], ['shells', 4, 8, 14], ['parts', 4, 2, 4], ['riflegun', 1.4, 1, 1]],
};
export function rollLoot(table, luck = 0, R = RND) {
  const L = LOOT[table] || LOOT.general, out = {}, n = table === 'supply' ? 5 : luck < 0 ? 1 : 1 + (R() < .55 + luck ? 1 : 0) + (R() < .16 + luck ? 1 : 0), tot = L.reduce((a, b) => a + b[1], 0);
  for (let i = 0; i < n; i++) { let t = R() * tot; for (const [k, w, lo, hi] of L) if ((t -= w) <= 0) { out[k] = (out[k] || 0) + R.int(lo, hi); break; } }
  return out;
}
