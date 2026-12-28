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
  fuel: { name: 'Fuel can', w: 2, price: 14, tip: 'Pour into the car: +18 L.', draw: b => { b.box('paint', .42, .5, .22, 0, 0, 0, { c: 0xb3361f, r: .04, seg: 2 }); for (const s of [-1, 1]) b.bar('paint', .018, [-.15, .06, s * .115], [.15, .42, s * .115], { c: 0x7f2413 }), b.bar('paint', .018, [.15, .06, s * .115], [-.15, .42, s * .115], { c: 0x7f2413 }); b.box('paint', .26, .04, .05, -.04, .56, 0, { c: 0x7f2413, r: .015 }); b.cyl(S, .035, .04, .13, .15, .48, 0, { c: 0xd8b84a, rz: -.4 }); } },
  pistol: { name: '.45 rounds', w: .05, price: 1, ammo: 1, tip: 'Revolver and turret ammo.', draw: b => { for (let i = 0; i < 5; i++) bullet(b, -.22 + i * .11, (i & 1) * .09, .05, .26, 0xd8a94a, 0xb87a4a); } },
  shells: { name: 'Shotgun shells', w: .08, price: 2, ammo: 1, tip: 'For the shotgun.', draw: b => { for (let i = 0; i < 4; i++) { const x = -.2 + i * .14, z = (i & 1) * .1; b.cyl(C, .06, .06, .26, x, .06, z, { c: 0xb8301f, seg: 14 }); b.cyl(S, .064, .064, .08, x, 0, z, { c: 0xd8a94a, seg: 14 }); } } },
  rifle: { name: 'Rifle rounds', w: .08, price: 2, ammo: 1, tip: 'For the lever rifle.', draw: b => { for (let i = 0; i < 4; i++) bullet(b, -.2 + i * .13, (i & 1) * .09, .05, .42, 0xc9983a, 0xb0693a); } },
  dynamite: { name: 'Dynamite', w: .5, price: 18, tip: 'Light it and throw it.', draw: b => { for (const [x, z] of [[-.08, 0], [.08, 0], [0, .13]]) b.cyl(K, .075, .075, .5, x, 0, z, { c: 0xb3301f, seg: 14 }); b.cyl('rubber', .17, .17, .05, 0, .22, .04, { c: 0x1c1a18, seg: 18 }); b.bar(K, .012, [0, .5, .04], [.1, .7, .06], { c: 0xcabd9f }); b.sph(C, .03, .1, .71, .06, { c: 0xffc060, glow: 6 }); } },
  watch: { name: 'Gold watch', w: .2, price: 22, sell: 1, tip: 'Sell it at a trading post.', draw: b => { b.cyl('chrome', .17, .17, .06, 0, 0, 0, { c: 0xe8b84a, seg: 26 }); b.cyl(C, .14, .14, .065, 0, 0, 0, { c: 0xf2ead6, seg: 26 }); b.box(C, .012, .07, .09, 0, 0, -.03, { c: 0x1a1816 }); for (const s of [-1, 1]) b.box('chrome', .16, .03, .26, 0, .01, s * .27, { c: 0xe0ae42, r: .012 }); } },
  gold: { name: 'Gold bar', w: 2, price: 60, sell: 1, tip: 'Heavy. Sell it at a trading post.', draw: b => { const g = rbox(.66, .2, .3, .03, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * .84); p.setZ(i, p.getZ(i) * .74); } g.computeVertexNormals(); b.geo('chrome', g, 0, .1, 0, { c: 0xffc23a }); b.box('chrome', .3, .01, .1, 0, .2, 0, { c: 0xd89a24 }); } },
  core: { name: 'Alien core', w: .5, price: 45, tip: 'Hums. Powers impossible machines.', draw: b => { b.sph(C, .2, 0, .24, 0, { c: 0x40ff9a, glow: 1.5, seg: 20 }); for (const r of [0, 1, 2]) b.torus(S, .27, .02, 0, .24, 0, { c: 0x5a6a64, rx: r * 1.05, ry: r * .9, seg: 30 }); } },
  cash: { name: 'Cash', w: 0, price: 1, hidden: 1, draw: b => { for (let i = 0; i < 3; i++) b.box(K, .6, .05, .28, i * .03, i * .05, 0, { c: 0x7d9a72, ry: i * .1 }); } },
  revolver: { name: 'Revolver', w: 2, price: 45, gun: 1, tip: 'Six shots of .45.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 2.2); gunParts(b, 'revolver', S, W); b.pop(); } },
  shotgun: { name: 'Pump shotgun', w: 3, price: 95, gun: 1, tip: 'Clears a doorway.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 1); gunParts(b, 'shotgun', S, W); b.pop(); } },
  riflegun: { name: 'Lever rifle', w: 3, price: 130, gun: 1, tip: 'Accurate and hard-hitting.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 1); gunParts(b, 'rifle', S, W); b.pop(); } },
  raygun: { name: 'Ray gun', w: 2, price: 400, gun: 1, tip: 'Recharges itself. Do not lick.', draw: b => { b.push(0, .2, 0, Math.PI / 2, 2); gunParts(b, 'raygun', S, W); b.pop(); } },
};
function bullet(b, x, z, r, h, c1, c2) { b.cyl(S, r, r, h * .66, x, 0, z, { c: c1, seg: 12 }); b.sph(S, r * .92, x, h * .66, z, { c: c2, sy: h * .34 / r, seg: 12 }); }

export const WEAPONS = {
  crowbar: { name: 'Crowbar', melee: 1, dmg: 38, rate: .52, range: 2.5 },
  revolver: { name: 'Revolver', dmg: 42, rate: .3, mag: 6, reload: 1.7, spread: .006, ammo: 'pistol', kick: .05, range: 120 },
  shotgun: { name: 'Shotgun', dmg: 15, pellets: 9, rate: .82, mag: 6, reload: .48, shell: 1, spread: .05, ammo: 'shells', kick: .11, range: 45 },
  riflegun: { name: 'Lever rifle', dmg: 105, rate: .8, mag: 8, reload: 2.1, spread: .0015, ammo: 'rifle', kick: .08, range: 260, zoom: 30 },
  raygun: { name: 'Ray gun', dmg: 70, rate: .24, mag: 20, reload: 2.4, spread: .004, ammo: null, kick: .025, range: 160, plasma: 1 },
  dynamite: { name: 'Dynamite', thrown: 1, rate: .9 },
};
export const SLOTS = ['crowbar', 'revolver', 'shotgun', 'riflegun', 'raygun', 'dynamite'];

export const RECIPES = [
  { id: 'bandage', out: ['bandage', 1], need: { cloth: 2 }, hand: 1 },
  { id: 'pistol', out: ['pistol', 12], need: { scrap: 2 } },
  { id: 'shells', out: ['shells', 6], need: { scrap: 2, cloth: 1 } },
  { id: 'rifle', out: ['rifle', 6], need: { scrap: 3 } },
  { id: 'medkit', out: ['medkit', 1], need: { bandage: 2, water: 1, cloth: 1 } },
  { id: 'dynamite', out: ['dynamite', 1], need: { scrap: 2, cloth: 1, fuel: 1 } },
  { id: 'revolver', out: ['revolver', 1], need: { scrap: 8, parts: 2, wood: 1 }, once: 1 },
  { id: 'shotgun', out: ['shotgun', 1], need: { scrap: 12, parts: 4, wood: 3 }, once: 1 },
  { id: 'riflegun', out: ['riflegun', 1], need: { scrap: 14, parts: 6, wood: 4 }, once: 1 },
  { id: 'raygun', out: ['raygun', 1], need: { core: 4, parts: 8, scrap: 10 }, once: 1 },
];
export const UPGRADES = [
  { id: 'engine', name: 'Engine', tip: ['Blower: faster and stronger', 'Side pipes: top speed'], cost: [{ scrap: 10, parts: 4 }, { scrap: 18, parts: 9 }] },
  { id: 'armor', name: 'Armour', tip: ['Door plates: +60 hull', 'Window bars: +80 hull'], cost: [{ scrap: 14, wood: 4 }, { scrap: 26, parts: 4 }] },
  { id: 'ram', name: 'Ram bar', tip: ['Hit things without the bill'], cost: [{ scrap: 12, parts: 1 }] },
  { id: 'tank', name: 'Fuel tank', tip: ['+30 L', '+40 L'], cost: [{ scrap: 8, parts: 1 }, { scrap: 14, parts: 3 }] },
  { id: 'lights', name: 'Roof lights', tip: ['Turn the night into day'], cost: [{ scrap: 6, parts: 3 }] },
  { id: 'deck', name: 'Bigger platform', tip: ['Two more rows', 'Wider and longer'], cost: [{ wood: 24, scrap: 10 }, { wood: 40, scrap: 20, parts: 4 }] },
];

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
