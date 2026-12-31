// Items, recipes and their little 3D models (used for icons and dropped pickups).
import * as THREE from 'three';
import { Builder, rbox } from '../core/geo.js';
import { M } from '../core/materials.js';
import { gunParts } from '../entities/gunModels.js';

const W = 'wood', S = 'metal', C = 'clean', K = 'cloth';
export const ITEMS = {
  wood: { name: 'Wood', w: 1, price: 3, tip: 'Planks for building.', draw: b => { for (let i = 0; i < 3; i++) b.box(W, .22, .06, 1, -.24 + i * .24, i === 1 ? .06 : 0, 0, { c: [0xb98a5a, 0xc99a68, 0xa87a4e][i], rot: true, r: .01 }); b.box(W, .22, .06, 1, 0, .13, .02, { c: 0xc49a6c, ry: .5, rot: true, r: .01 }); } },
  scrap: { name: 'Scrap', w: 1, price: 4, tip: 'Metal for repairs and parts.', draw: b => { b.box('plate', .5, .05, .4, 0, 0, 0, { c: 0xa09a90, ry: .4 }); b.cyl(S, .16, .16, .07, .15, .06, .1, { c: 0x8a857a, seg: 10 }); b.cyl(S, .07, .07, .075, .15, .062, .1, { c: 0x2a2826, seg: 10 }); b.bar(S, .035, [-.3, .08, -.2], [.25, .2, .2], { c: 0xa3392a }); b.torus(S, .12, .03, -.18, .1, .16, { c: 0xb8b0a0, rx: 1.2 }); } },
  cloth: { name: 'Cloth', w: .5, price: 3, tip: 'Bandages, beds and awnings.', draw: b => { b.box(K, .7, .11, .5, 0, 0, 0, { c: 0x6a7f7a, r: .05, seg: 2 }); b.box(K, .66, .11, .46, .02, .1, 0, { c: 0xb8a884, r: .05, seg: 2 }); b.box(K, .6, .1, .42, -.02, .2, .02, { c: 0x9a4a34, r: .05, seg: 2 }); } },
  parts: { name: 'Parts', w: .5, price: 14, tip: 'Rare. Turrets, engines and guns.', draw: b => { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; b.box(S, .1, .1, .1, Math.cos(a) * .3, .0, Math.sin(a) * .3, { c: 0xc9a24a, ry: -a }); } b.cyl(S, .29, .29, .09, 0, 0, 0, { c: 0xc9a24a, seg: 24 }); b.cyl('rubber', .1, .1, .1, 0, 0, 0, { c: 0x1a1816 }); b.cyl(S, .15, .15, .16, .22, .06, .2, { c: 0x8f9a98, seg: 8 }); } },
  beans: { name: 'Canned beans', w: .5, price: 6, food: 34, tip: 'Food +34.', draw: b => { b.cyl(S, .2, .2, .5, 0, 0, 0, { c: 0xd2ccc0, seg: 24 }); b.cyl(C, .205, .205, .36, 0, .07, 0, { c: 0xb23b2e, seg: 24, open: 1 }); b.cyl(C, .207, .207, .12, 0, .19, 0, { c: 0xf0dcae, seg: 24, open: 1 }); } },
  corn: { name: 'Corn', w: .5, price: 4, food: 22, tip: 'Food +22. Also feeds the fuel still.', draw: b => { b.sph(C, .15, 0, .16, 0, { c: 0xe8b838, sx: 1, sy: 1, sz: 2.6 }); for (const s of [-1, 1]) b.sph('plant', .13, s * .11, .1, .16, { c: 0x7d9a4c, sx: .5, sz: 2.4, ry: s * .3 }); } },
  meat: { name: 'Raw meat', w: .5, price: 5, food: 10, hurt: 14, tip: 'Cook it on a stove first.', draw: b => { b.box(K, .5, .16, .34, 0, 0, 0, { c: 0xb0383a, r: .08, seg: 3 }); b.box(K, .52, .05, .12, 0, .1, -.12, { c: 0xe8cdb8, r: .02 }); b.cyl(C, .045, .045, .5, .3, .08, 0, { c: 0xeee4d0, rz: 1.57 }); } },
  steak: { name: 'Cooked steak', w: .5, price: 12, food: 52, hp: 8, tip: 'Food +52, health +8.', draw: b => { b.box(K, .5, .16, .34, 0, 0, 0, { c: 0x6a3a20, r: .08, seg: 3 }); for (let i = 0; i < 4; i++) b.box(K, .03, .03, .3, -.16 + i * .11, .145, 0, { c: 0x24140c, ry: .3 }); b.cyl(C, .045, .045, .5, .3, .08, 0, { c: 0xeee4d0, rz: 1.57 }); } },
  water: { name: 'Water', w: .5, price: 5, water: 36, tip: 'Water +36.', draw: b => { b.cyl('glass', .15, .16, .44, 0, 0, 0, { c: 0x8fd0e0, seg: 22 }); b.cyl(C, .13, .14, .34, 0, .02, 0, { c: 0x4fa8c4, seg: 22 }); b.cyl(C, .152, .152, .14, 0, .14, 0, { c: 0xeae4d4, seg: 22, open: 1 }); b.cyl('glass', .06, .14, .12, 0, .44, 0, { c: 0x8fd0e0, seg: 22 }); b.cyl(C, .065, .065, .07, 0, .55, 0, { c: 0x2f6b8f }); } },
  cola: { name: 'Buzz Cola', w: .5, price: 7, water: 24, food: 8, boost: 1, tip: 'Water +24, food +8, quick feet.', draw: b => { b.cyl('glass', .11, .13, .3, 0, 0, 0, { c: 0x4a2418, seg: 20 }); b.cyl(C, .1, .12, .3, 0, .01, 0, { c: 0x3a1610, seg: 20 }); b.cyl(C, .128, .128, .12, 0, .1, 0, { c: 0xc23a2a, seg: 20, open: 1 }); b.cyl('glass', .045, .11, .2, 0, .3, 0, { c: 0x4a2418, seg: 20 }); b.cyl('chrome', .055, .055, .04, 0, .5, 0); } },
  seeds: { name: 'Seeds', w: .2, price: 5, tip: 'Plant in a planter box.', draw: b => { b.box(K, .4, .5, .08, 0, 0, 0, { c: 0xd9c490, r: .03 }); b.sph(C, .09, 0, .28, .06, { c: 0xe8b838, sy: 1.6, sz: .4 }); b.box(C, .3, .06, .01, 0, .06, .045, { c: 0x4d7a4a }); } },
  bandage: { name: 'Bandage', w: .3, price: 8, hp: 25, tip: 'Health +25.', draw: b => { b.cyl(K, .2, .2, .22, 0, .0, 0, { c: 0xeee6d2, seg: 26 }); b.cyl('rubber', .06, .06, .225, 0, 0, 0, { c: 0x6a6050 }); b.box(K, .3, .2, .015, .3, .01, .15, { c: 0xeee6d2, ry: .3 }); } },
  medkit: { name: 'First-aid kit', w: 1, price: 26, hp: 80, tip: 'Health +80.', draw: b => { b.box('paint', .6, .38, .22, 0, 0, 0, { c: 0xe8e2d2, r: .05, seg: 2 }); b.box(C, .08, .24, .01, 0, .07, .115, { c: 0xc23a2a }); b.box(C, .24, .08, .01, 0, .15, .116, { c: 0xc23a2a }); b.box('rubber', .2, .05, .05, 0, .38, 0, { c: 0x3a3632, r: .02 }); } },
  fuel: { name: 'Fuel can', w: 2, price: 14, tip: 'Pour into the car: +18 litres.', draw: b => { b.box('paint', .42, .5, .22, 0, 0, 0, { c: 0xb3361f, r: .04, seg: 2 }); for (const s of [-1, 1]) b.bar('paint', .018, [-.15, .06, s * .115], [.15, .42, s * .115], { c: 0x7f2413 }), b.bar('paint', .018, [.15, .06, s * .115], [-.15, .42, s * .115], { c: 0x7f2413 }); b.box('paint', .26, .04, .05, -.04, .56, 0, { c: 0x7f2413, r: .015 }); b.cyl(S, .035, .04, .13, .15, .48, 0, { c: 0xd8b84a, rz: -.4 }); } },
  pistol: { name: '.45 rounds', w: .05, price: 1, ammo: 1, tip: 'Revolver and turret ammo.', draw: b => { for (let i = 0; i < 5; i++) bullet(b, -.22 + i * .11, (i & 1) * .09, .05, .26, 0xd8a94a, 0xb87a4a); } },
  shells: { name: 'Shotgun shells', w: .08, price: 2, ammo: 1, tip: 'For the shotgun.', draw: b => { for (let i = 0; i < 4; i++) { const x = -.2 + i * .14, z = (i & 1) * .1; b.cyl(C, .06, .06, .26, x, .06, z, { c: 0xb8301f, seg: 14 }); b.cyl(S, .064, .064, .08, x, 0, z, { c: 0xd8a94a, seg: 14 }); } } },
  rifle: { name: 'Rifle rounds', w: .08, price: 2, ammo: 1, tip: 'For the lever rifle.', draw: b => { for (let i = 0; i < 4; i++) bullet(b, -.2 + i * .13, (i & 1) * .09, .05, .42, 0xc9983a, 0xb0693a); } },
  dynamite: { name: 'Dynamite', w: .5, price: 18, tip: 'Light it and throw it.', draw: b => { for (const [x, z] of [[-.08, 0], [.08, 0], [0, .13]]) b.cyl(K, .075, .075, .5, x, 0, z, { c: 0xb3301f, seg: 14 }); b.cyl('rubber', .17, .17, .05, 0, .22, .04, { c: 0x1c1a18, seg: 18 }); b.bar(K, .012, [0, .5, .04], [.1, .7, .06], { c: 0xcabd9f }); b.sph(C, .03, .1, .71, .06, { c: 0xffc060, glow: 6 }); } },
  watch: { name: 'Gold watch', w: .2, price: 22, sell: 1, tip: 'Sell it in town.', draw: b => { b.cyl('chrome', .17, .17, .06, 0, 0, 0, { c: 0xe8b84a, seg: 26 }); b.cyl(C, .14, .14, .065, 0, 0, 0, { c: 0xf2ead6, seg: 26 }); b.box(C, .012, .07, .09, 0, 0, -.03, { c: 0x1a1816 }); for (const s of [-1, 1]) b.box('chrome', .16, .03, .26, 0, .01, s * .27, { c: 0xe0ae42, r: .012 }); } },
  gold: { name: 'Gold bar', w: 2, price: 60, sell: 1, tip: 'Heavy. Sell it in town.', draw: b => { const g = rbox(.66, .2, .3, .03, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * .84); p.setZ(i, p.getZ(i) * .74); } g.computeVertexNormals(); b.geo('chrome', g, 0, .1, 0, { c: 0xffc23a }); b.box('chrome', .3, .01, .1, 0, .2, 0, { c: 0xd89a24 }); } },
  core: { name: 'Alien core', w: .5, price: 45, tip: 'Hums. Powers impossible machines.', draw: b => { b.sph(C, .2, 0, .24, 0, { c: 0x40ff9a, glow: 1.5, seg: 20 }); for (const r of [0, 1, 2]) b.torus(S, .27, .02, 0, .24, 0, { c: 0x5a6a64, rx: r * 1.05, ry: r * .9, seg: 30 }); } },
  gnome: { name: 'Garden gnome', price: 18, sell: 1, tip: 'Somebody loved him. Sell him.', draw: b => { b.cyl('paint', .13, .2, .3, 0, 0, 0, { c: 0x3f6a8f, seg: 16 }); b.sph(C, .13, 0, .38, 0, { c: 0xe0b08a }); b.sph(C, .12, 0, .32, .07, { c: 0xf0ead8, sy: 1.3, sz: .7 }); b.cyl('paint', .005, .14, .34, 0, .44, 0, { c: 0xb8301f, seg: 16 }); b.sph(C, .035, 0, .38, .14, { c: 0xd88a6a }); } },
  vase: { name: 'Painted vase', price: 28, sell: 1, tip: 'Fragile. Worth something in town.', draw: b => { const L = [[0, .1], [.08, .17], [.24, .21], [.4, .13], [.5, .08], [.56, .12]]; for (let i = 0; i < 5; i++) b.cyl('paint', L[i + 1][1], L[i][1], L[i + 1][0] - L[i][0], 0, L[i][0], 0, { c: i & 1 ? 0x2f6b8f : 0xe8e0cc, seg: 22 }); } },
  silver: { name: 'Silver cup', price: 34, sell: 1, tip: 'Real silver. Sell it in town.', draw: b => { b.cyl('chrome', .14, .16, .05, 0, 0, 0, { seg: 22 }); b.cyl('chrome', .03, .05, .16, 0, .05, 0); b.cyl('chrome', .17, .07, .24, 0, .2, 0, { c: 0xdfe3e4, seg: 22 }); for (const q of [-1, 1]) b.torus('chrome', .08, .016, q * .18, .33, 0, {}); } },
  camera: { name: 'Old camera', price: 24, sell: 1, tip: 'Still has film in it.', draw: b => { b.box('paint', .4, .26, .16, 0, 0, 0, { c: 0x2a2724, r: .03 }); b.box('chrome', .4, .05, .17, 0, .2, 0, { r: .02 }); b.cyl(S, .09, .1, .12, 0, .12, .13, { rx: 1.57, c: 0x57524b, seg: 20 }); b.cyl('glass', .07, .07, .02, 0, .12, .2, { rx: 1.57, c: 0x3a6a8a, seg: 20 }); b.cyl('chrome', .03, .03, .04, .13, .26, 0); } },
  tv: { name: 'Television', price: 52, sell: 1, tip: 'Too big for the backpack. Haul it to town.', draw: b => { b.box('wood', .72, .52, .44, 0, .1, 0, { c: 0x8a5a36, r: .04, seg: 2 }); b.box('rubber', .46, .38, .03, -.08, .17, .215, { c: 0x1d2a2a, r: .03, seg: 2 }); b.box('metal', .12, .36, .02, .25, .18, .22, { c: 0xb8b0a0 }); for (const y of [.42, .3]) b.cyl('chrome', .03, .03, .03, .25, y, .24, { rx: 1.57 }); for (const x of [-.28, .28]) b.bar('metal', .015, [x, .1, .1], [x * 1.2, 0, .14], { c: 0x3a3632 }); for (const q of [-1, 1]) b.bar('chrome', .007, [0, .62, 0], [q * .24, 1, -.05]); } },
  painting: { name: 'Oil painting', price: 75, sell: 1, tip: 'Too big for the backpack. Haul it to town.', draw: b => { b.box('wood', 1, .72, .05, 0, 0, 0, { c: 0xc9983a, r: .02 }); b.box('clean', .84, .56, .02, 0, .08, .022, { c: 0xe8b070 }); b.box('clean', .84, .2, .022, 0, .08, .023, { c: 0xa85a36 }); b.box('clean', .3, .16, .024, -.16, .26, .023, { c: 0x8a4630 }); b.sph('clean', .06, .22, .5, .02, { c: 0xfff0c0, sz: .3 }); } },
  drum: { name: 'Fuel drum', price: 40, tip: 'Heavy. Pour it into the car or the grinder.', draw: b => { b.cyl('paint', .27, .27, .8, 0, 0, 0, { c: 0xa33b22, seg: 22 }); for (const y of [.02, .27, .54, .79]) b.torus('paint', .275, .014, 0, y, 0, { rx: 1.57, c: 0x7f2a16, seg: 26 }); b.box('clean', .2, .15, .01, 0, .36, .27, { c: 0xe2b23a }); b.cyl(S, .035, .035, .04, .13, .8, 0, { c: 0x2a2724 }); } },
  pack: { name: 'Backpack', hidden: 1, draw: b => { b.box(K, .5, .62, .28, 0, 0, 0, { c: 0x7a6a3e, r: .1, seg: 3 }); b.box(K, .52, .2, .3, 0, .46, 0, { c: 0x6a5a34, r: .09, seg: 3 }); b.box(K, .34, .22, .1, 0, .08, .17, { c: 0x8a7848, r: .04, seg: 2 }); for (const x of [-.13, .13]) { b.box(K, .045, .5, .02, x, .14, .16, { c: 0x4a3524 }); b.box('chrome', .06, .05, .03, x, .34, .17, { c: 0xd8b84a }); } b.cyl(K, .1, .1, .54, 0, .72, 0, { rz: 1.57, c: 0xa8452e, seg: 16 }); } },
  cash: { name: 'Cash', w: 0, price: 1, hidden: 1, draw: b => { for (let i = 0; i < 3; i++) b.box(K, .6, .05, .28, i * .03, i * .05, 0, { c: 0x7d9a72, ry: i * .1 }); } },
  revolver: { name: 'Revolver', w: 2, price: 45, gun: 1, tip: 'Six shots of .45.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 2.2); gunParts(b, 'revolver', S, W); b.pop(); } },
  shotgun: { name: 'Pump shotgun', w: 3, price: 95, gun: 1, tip: 'Clears a doorway.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 1); gunParts(b, 'shotgun', S, W); b.pop(); } },
  riflegun: { name: 'Lever rifle', w: 3, price: 130, gun: 1, tip: 'Accurate and hard-hitting.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 1); gunParts(b, 'rifle', S, W); b.pop(); } },
  axe: { name: 'Fire axe', price: 40, gun: 1, tip: 'Replaces the crowbar. Chops trees in half the swings.', draw: b => { b.push(0, .3, 0, 0, 1); gunParts(b, 'axe', S, W); b.pop(); } },
  smg: { name: 'Grease gun', price: 160, gun: 1, tip: 'Fully automatic. Eats .45 rounds.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 1.6); gunParts(b, 'smg', S, W); b.pop(); } },
  vest: { name: 'Body armour', price: 90, gun: 1, tip: 'Always worn. Takes 30% off every hit.', draw: b => { b.box(K, .5, .56, .24, 0, 0, 0, { c: 0x4a5038, r: .1, seg: 3 }); b.box('plate', .38, .34, .04, 0, .12, .12, { c: 0x8a857a, r: .03 }); for (const x of [-.17, .17]) b.box(K, .1, .2, .22, x, .5, 0, { c: 0x3a4030, r: .04 }); for (const y of [.06, .2]) b.box(K, .52, .05, .26, 0, y, 0, { c: 0x2c3024, r: .02 }); } },
  kit: { name: 'Repair kit', price: 24, tip: 'Fixes 70 hull. Use it next to the car.', draw: b => { b.box('paint', .56, .3, .26, 0, 0, 0, { c: 0x2f6b8f, r: .03 }); b.box('metal', .3, .04, .06, 0, .34, 0, { c: 0x57524b, r: .015 }); for (const x of [-.13, .13]) b.box('metal', .03, .06, .05, x, .3, 0, { c: 0x57524b }); b.box(C, .2, .05, .01, 0, .12, .135, { c: 0xe8e0cc }); b.box(C, .05, .2, .01, 0, .045, .135, { c: 0xe8e0cc }); } },
  stew: { name: 'Road stew', price: 20, food: 70, water: 35, tip: 'Food +70, water +35.', draw: b => { b.cyl(S, .22, .18, .2, 0, 0, 0, { c: 0x3a3836, seg: 22 }); b.cyl(C, .2, .2, .02, 0, .185, 0, { c: 0x9a4a22, seg: 22 }); for (let i = 0; i < 6; i++) b.sph(C, .035, Math.cos(i) * .11, .205, Math.sin(i * 1.7) * .11, { c: i & 1 ? 0xe8b838 : 0x6a3a20, seg: 7 }); b.bar(S, .012, [.08, .22, 0], [.3, .42, .05], { c: 0xb8b2a6 }); } },
  raygun: { name: 'Ray gun', w: 2, price: 400, gun: 1, tip: 'Recharges itself. Do not lick.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 2); gunParts(b, 'raygun', S, W); b.pop(); } },
};
// Backpack rules. `stack` per slot, `pouch` items use no slot, `bulky` ones are carried by hand, `burn` is litres in the grinder.
const META = { wood: { stack: 10, burn: 1.2 }, scrap: { stack: 10 }, cloth: { stack: 10, burn: .5 }, parts: { stack: 6 }, beans: { stack: 4 }, corn: { stack: 6, burn: 1.6 }, meat: { stack: 4, burn: 2 }, steak: { stack: 4 }, water: { stack: 4 }, cola: { stack: 4 }, bandage: { stack: 5 }, medkit: { stack: 2 }, fuel: { stack: 1, burn: 18 }, watch: { stack: 4 }, gold: { stack: 2 }, core: { stack: 3 }, gnome: { stack: 2 }, vase: { stack: 1 }, silver: { stack: 2 }, camera: { stack: 2 }, kit: { stack: 3 }, stew: { stack: 2 }, tv: { bulky: 1 }, painting: { bulky: 1, burn: 3 }, drum: { bulky: 1, burn: 36 } };
for (const k in ITEMS) Object.assign(ITEMS[k], META[k] || { pouch: 1 });
export const PACKS = [{ slots: 10, name: 'Canvas backpack' }, { slots: 14, name: 'Rucksack', cost: 60 }, { slots: 18, name: 'Expedition pack', cost: 150 }];
function bullet(b, x, z, r, h, c1, c2) { b.cyl(S, r, r, h * .66, x, 0, z, { c: c1, seg: 12 }); b.sph(S, r * .92, x, h * .66, z, { c: c2, sy: h * .34 / r, seg: 12 }); }

export const WEAPONS = {
  crowbar: { name: 'Crowbar', melee: 1, dmg: 38, rate: .52, range: 2.5 },
  revolver: { name: 'Revolver', dmg: 42, rate: .3, mag: 6, reload: 1.7, spread: .006, ammo: 'pistol', kick: .05, range: 120 },
  axe: { name: 'Fire axe', melee: 1, dmg: 64, rate: .6, range: 2.6, chop: 2 },
  smg: { name: 'Grease gun', dmg: 19, rate: .085, mag: 30, reload: 2, spread: .017, ammo: 'pistol', kick: .017, range: 80, auto: 1 },
  shotgun: { name: 'Shotgun', dmg: 15, pellets: 9, rate: .82, mag: 6, reload: .48, shell: 1, spread: .05, ammo: 'shells', kick: .11, range: 45 },
  riflegun: { name: 'Lever rifle', dmg: 105, rate: .8, mag: 8, reload: 2.1, spread: .0015, ammo: 'rifle', kick: .08, range: 260, zoom: 30 },
  raygun: { name: 'Ray gun', dmg: 70, rate: .24, mag: 20, reload: 2.4, spread: .004, ammo: null, kick: .025, range: 160, plasma: 1 },
  dynamite: { name: 'Dynamite', thrown: 1, rate: .9 },
};
export const SLOTS = ['crowbar', 'axe', 'revolver', 'smg', 'shotgun', 'riflegun', 'raygun', 'dynamite'];

// tab: weapons, ammo, survival. `hand` recipes need no table.
export const RECIPES = [
  { id: 'axe', tab: 'weapons', out: ['axe', 1], need: { scrap: 5, wood: 4 }, once: 1 },
  { id: 'revolver', tab: 'weapons', out: ['revolver', 1], need: { scrap: 8, parts: 2, wood: 1 }, once: 1 },
  { id: 'smg', tab: 'weapons', out: ['smg', 1], need: { scrap: 14, parts: 5 }, once: 1 },
  { id: 'shotgun', tab: 'weapons', out: ['shotgun', 1], need: { scrap: 12, parts: 4, wood: 3 }, once: 1 },
  { id: 'riflegun', tab: 'weapons', out: ['riflegun', 1], need: { scrap: 14, parts: 6, wood: 4 }, once: 1 },
  { id: 'raygun', tab: 'weapons', out: ['raygun', 1], need: { core: 4, parts: 8, scrap: 10 }, once: 1 },
  { id: 'vest', tab: 'weapons', out: ['vest', 1], need: { cloth: 6, scrap: 8 }, once: 1 },
  { id: 'pistol', tab: 'ammo', out: ['pistol', 12], need: { scrap: 2 } },
  { id: 'shells', tab: 'ammo', out: ['shells', 6], need: { scrap: 2, cloth: 1 } },
  { id: 'rifle', tab: 'ammo', out: ['rifle', 6], need: { scrap: 3 } },
  { id: 'dynamite', tab: 'ammo', out: ['dynamite', 1], need: { scrap: 2, cloth: 1, fuel: 1 } },
  { id: 'bandage', tab: 'survival', out: ['bandage', 1], need: { cloth: 2 }, hand: 1 },
  { id: 'medkit', tab: 'survival', out: ['medkit', 1], need: { bandage: 2, water: 1, cloth: 1 } },
  { id: 'stew', tab: 'survival', out: ['stew', 1], need: { meat: 1, corn: 1, water: 1 } },
  { id: 'kit', tab: 'survival', out: ['kit', 1], need: { scrap: 5, parts: 1 } },
  { id: 'fuelcan', tab: 'survival', out: ['fuel', 1], need: { wood: 8, scrap: 1 } },
];
export const UPGRADES = [
  { id: 'engine', name: 'Engine', tip: ['Blower: faster and stronger', 'Side pipes: top speed'], cost: [{ scrap: 10, parts: 4 }, { scrap: 18, parts: 9 }] },
  { id: 'armor', name: 'Armour', tip: ['Door plates: +60 hull', 'Window bars: +80 hull'], cost: [{ scrap: 14, wood: 4 }, { scrap: 26, parts: 4 }] },
  { id: 'ram', name: 'Ram bar', tip: ['Hit things without the bill'], cost: [{ scrap: 12, parts: 1 }] },
  { id: 'tank', name: 'Fuel tank', tip: ['+30 L', '+40 L'], cost: [{ scrap: 8, parts: 1 }, { scrap: 14, parts: 3 }] },
  { id: 'lights', name: 'Roof lights', tip: ['Turn the night into day'], cost: [{ scrap: 6, parts: 3 }] },
  { id: 'deck', name: 'Bigger platform', tip: ['Two more rows', 'Wider and longer'], cost: [{ wood: 24, scrap: 10 }, { wood: 40, scrap: 20, parts: 4 }] },
];

// One merged, single-material mesh per item keeps loose loot cheap to draw.
const merged = {};
export function itemMesh(id) {
  if (!merged[id]) { const b = new Builder(); ITEMS[id].draw(b); b.bake(); const o = { position: [], normal: [], uv: [], color: [] }, idx = []; let n = 0; for (const { g } of b.baked) { for (const k in o) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i++) o[k].push(a[i]); } for (let i = 0; i < g.index.count; i++) idx.push(n + g.index.getX(i)); n += g.attributes.position.count; } const g = new THREE.BufferGeometry(); for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k], k === 'uv' ? 2 : 3)); g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere(); merged[id] = g; }
  const m = new THREE.Mesh(merged[id], M.item); m.castShadow = m.receiveShadow = true; return m;
}
const models = {};
export function itemModel(id) { if (!models[id]) { const b = new Builder(); ITEMS[id].draw(b); models[id] = b.bake(); } const g = models[id].group(); return g; }

/** Render every item and piece to a data URL once, with the real materials. */
export function renderIcons(renderer, entries) {
  const S = 144, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 50), rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace }), px = new Uint8Array(S * S * 4), out = {}, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  const k = new THREE.DirectionalLight(0xfff0d8, 4.2), f = new THREE.DirectionalLight(0x9fc4d8, 1.6); k.position.set(-2, 4, 3); f.position.set(3, 1, -2); scene.add(k, f, new THREE.HemisphereLight(0xfff4e0, 0x8a6a4a, 1.7)); scene.environment = renderer.__env || null; scene.environmentIntensity = 1.1;
  const old = renderer.getRenderTarget(), oa = renderer.getClearAlpha(), oc = new THREE.Color(); renderer.getClearColor(oc); renderer.setClearColor(0, 0); const box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  for (const [id, make] of entries) {
    const o = make(); scene.add(o); o.updateMatrixWorld(true); box.setFromObject(o); box.getCenter(c); box.getSize(s); const r = s.length() / 2, d = r / Math.sin(cam.fov * Math.PI / 360) * .92; cam.position.set(c.x + d * .52, c.y + d * .5, c.z + d * .7); cam.lookAt(c); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); const im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S * 4; x += 4) { const a = ((S - 1 - y) * S * 4) + x, b = y * S * 4 + x; for (let j = 0; j < 3; j++) im.data[b + j] = px[a + j]; im.data[b + 3] = px[a + 3]; } g.putImageData(im, 0, 0); out[id] = cv.toDataURL('image/png'); scene.remove(o);
  }
  renderer.setRenderTarget(old); renderer.setClearColor(oc, oa); rt.dispose(); return out;
}
