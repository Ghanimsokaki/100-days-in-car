// Boot, main loop, cameras and quality control.
import * as THREE from 'three';
import { G } from './core/state.js';
import { clamp, damp, lerp, smooth, R } from './core/util.js';
import { buildTextures, textureSteps } from './core/textures.js';
import { initMaterials, U, M } from './core/materials.js';
import { Post } from './core/post.js';
import { input } from './core/input.js';
import { audio } from './core/audio.js';
import { fx } from './core/particles.js';
import { sky } from './world/sky.js';
import { buildProps } from './world/props.js';
import { buildContainers } from './world/containers.js';
import { world } from './world/world.js';
import { biomeAt, height, roadX, roadY, roadYaw, SLOT, setSeed } from './world/path.js';
import { car } from './entities/vehicle.js';
import { player } from './entities/player.js';
import { enemies } from './entities/enemies.js';
import { weapons } from './entities/weapons.js';
import { deck } from './game/building.js';
import { game, DIFF } from './game/game.js';
import { ui } from './game/ui.js';
import { ITEMS, itemModel, renderIcons, UPGRADES } from './game/items.js';
import { PIECES, ORDER, pieceProto } from './game/pieces.js';
import { gunParts } from './entities/gunModels.js';
import { loose } from './game/loose.js';
import { meta, PAINTS } from './game/meta.js';
import { net } from './net/net.js';
import { app } from './app.js';
import { roll } from './net/words.js';
import { Builder } from './core/geo.js';
import { wheelParts } from './entities/vehicleModel.js';

const $ = i => document.getElementById(i), Q = { low: { pr: .75, ms: 0, ao: false, sh: 1024, ext: 34, shafts: false, bloom: 4 }, medium: { pr: 1, ms: 2, ao: false, sh: 2048, ext: 40, shafts: true, bloom: 5 }, high: { pr: 1.35, ms: 4, ao: true, sh: 2048, ext: 44, shafts: true, bloom: 5 }, ultra: { pr: 2, ms: 4, ao: true, sh: 4096, ext: 60, shafts: true, bloom: 6 } };
const params = new URLSearchParams(location.search), SK = '100days.settings.v1';
let renderer, post, scene, cam, last = 0, scaleK = 1, acc = 0, frames = 0;
const fxs = { sun: new THREE.Vector3(), shaft: new THREE.Color(), tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0), threshold: 1.1, exposure: 1, bloom: .4, time: 0, hurt: 0, speed: 0, heat: 0, sat: 1.06, vig: .5, fade: 1 };

try { Object.assign(G.settings, JSON.parse(localStorage.getItem(SK)) || {}); } catch { /* storage may be blocked */ }
if (!localStorageHas()) G.settings.quality = input.touch ? 'medium' : 'high';
function localStorageHas() { try { return !!localStorage.getItem(SK); } catch { return false; } }
if (Q[params.get('q')]) G.settings.quality = params.get('q');
G.saveSettings = () => { try { localStorage.setItem(SK, JSON.stringify(G.settings)); } catch { /* storage may be blocked */ } };
meta.load(); meta.apply(meta.cls); if (!meta.nick) { meta.nick = roll(); meta.save(); }
G.live = () => G.mode === 'play' || net.on && (G.mode === 'panel' || G.mode === 'paused');
G.players = () => { const L = player.down || player.dead ? [] : [player]; for (const o of net.others.values()) if (o.seen && !o.down) L.push(o); return L; };
Object.assign(G, { app, net, loose, meta, items: ITEMS, lobby: false, sky, player, enemies, weapons, deck, game, ui, audio, input, fx, world, car, camMode: 'chase', diff: DIFF.normal, stormDist: 1500, goal: SLOT * 242 });

const tick = () => new Promise(r => setTimeout(r, 0));
async function boot() {
  const bar = (k, t) => { $('lbar').style.width = k * 100 + '%'; if (t) $('lmsg').textContent = t; };
  try { await Promise.all(['600', '700', '800'].map(w => document.fonts.load(`${w} 40px "Barlow Condensed"`))); } catch { /* fall back to Arial Narrow */ }
  renderer = G.renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor(0, 1); renderer.info.autoReset = false;
  const inv = params.get('join'); const names = ['Laying down dust', 'Cracking the asphalt', 'Raking the sand', 'Sawing planks', 'Rusting metal', 'Pouring concrete', 'Lighting the smoke']; for (let i = 0; i < textureSteps; i++) { bar(i / textureSteps * .45, names[i]); await tick(); buildTextures(renderer, i); }
  bar(.48, 'Planting cacti'); await tick(); initMaterials(); scene = G.scene = new THREE.Scene(); cam = G.camera = new THREE.PerspectiveCamera(62, 1, .1, 6000); scene.add(cam); buildProps(); bar(.56, 'Hiding the loot'); await tick(); buildContainers(); sky.init(scene, renderer); fx.init(scene); world.init(scene);
  bar(.64, 'Tuning the engine'); await tick(); car.init(scene); player.init(); weapons.init(cam); game.init(scene); deck.init(); input.init($('view')); ui.init(); post = new Post(renderer); setQuality(G.settings.quality, true); addEventListener('resize', resize);
  bar(.74, 'Painting signs'); await tick(); sky.update(0, cam, new THREE.Vector3()); renderer.__env = scene.environment; ui.icons = renderIcons(renderer, iconList()); bar(.86, 'Paving the highway'); await tick(); toMenu(); await tick();
  world.update(0, car.root.position, true); bar(.95, 'Turning the key'); await tick(); input.onKey = onKey; input.onUnlock = () => { if (G.mode === 'play') ui.panel('pause'); }; G.start = start; G.setQuality = q => { setQuality(q); G.saveSettings(); };
  if (params.has('debug')) G.dbg = { step, render, start, fxs, THREE, renderer, cam: () => cam }; if (!params.has('manual')) requestAnimationFrame(loop); else { step(.016); render(); }
  bar(1); $('load').classList.add('off'); setTimeout(() => $('load').remove(), 800); window.ready = true; if (inv) ui.opt.code = inv.slice(0, 12); if (inv || params.has('party')) ui.panel('party');
}
function iconList() { const L = Object.keys(ITEMS).map(k => [k, () => itemModel(k)]); L.push(['crowbar', () => gunParts(new Builder().push(0, 0, 0, .6), 'crowbar', 'metal', 'wood').bake().group()]); for (const k of ORDER) L.push(['p_' + k, () => { const g = new THREE.Group(), P = PIECES[k]; g.add(pieceProto(k).group()); if (P.leaf) g.add(pieceProto(k, 'leaf').group()); if (P.spin) for (const z of [-.13, .13]) { const h = pieceProto(k, 'spin').group(); h.position.set(0, .83, z); g.add(h); } if (P.head) { const h = pieceProto(k, 'head').group(); h.position.y = .9; h.rotation.y = 2.4; g.add(h); } if (P.kind === 'edge') g.rotation.y = .35; return g; }]);
  const up = { engine: b => { b.box('metal', .6, .4, .5, 0, 0, 0, { c: 0x6a645c, r: .04 }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.cyl('chrome', .05, .05, .3, s * .22, .4, -.18 + i * .12, { seg: 12 }); b.box('metal', .3, .16, .42, 0, .4, 0, { c: 0xa3301f, r: .03 }); b.cyl('chrome', .16, .12, .12, 0, .56, 0); }, armor: b => { b.box('corr', .8, .7, .05, 0, 0, 0, { c: 0x9a9388 }); for (const x of [-.34, .34]) for (const y of [.08, .6]) b.sph('metal', .035, x, y, .04, { c: 0xd8cdb0 }); b.box('metal', .84, .08, .08, 0, .3, .02, { c: 0x57524b }); }, ram: b => { for (const y of [.1, .35, .6]) b.bar('metal', .045, [-.5, y, 0], [.5, y, 0], { c: 0x8a857c }); for (const x of [-.45, 0, .45]) b.bar('metal', .045, [x, 0, 0], [x, .68, 0], { c: 0x8a857c }); for (const x of [-.3, 0, .3]) b.cyl('metal', .001, .05, .3, x, .35, .16, { rx: 1.57, c: 0xc9c2b2 }); }, tank: b => { b.cyl('paint', .26, .26, .9, 0, .26, 0, { rz: 1.57, c: 0xb3361f, seg: 22 }); b.cyl('metal', .06, .06, .1, .2, .5, 0, { c: 0xd8b84a }); for (const x of [-.25, .25]) b.torus('metal', .265, .02, x, .26, 0, { ry: 1.57, c: 0x57524b }); }, lights: b => { b.box('metal', 1, .08, .1, 0, 0, 0, { c: 0x3a3632 }); for (let i = 0; i < 3; i++) { b.cyl('metal', .15, .1, .14, -.33 + i * .33, .22, -.04, { rx: 1.57, c: 0x57524b, seg: 20 }); b.cyl('clean', .13, .13, .03, -.33 + i * .33, .22, .05, { rx: 1.57, c: 0xfff0c0, glow: 2, seg: 20 }); } }, deck: b => { for (let i = 0; i < 6; i++) b.box('deck', 1, .06, .18, 0, .2, -.5 + i * .2, { c: [0xb98a5a, 0xc99a68, 0xa87a4e][i % 3], rot: true, r: .01 }); wheelParts(b.push(.4, .14, 0), .16, .1, { steel: true, rim: 0xb7ae9c }).pop(); b.push(-.4, .14, 0); wheelParts(b, .16, .1, { steel: true, rim: 0xb7ae9c }); b.pop(); } }; for (const u of UPGRADES) L.push(['u_' + u.id, () => { const b = new Builder(); up[u.id](b); return b.bake().group(); }]); return L; }
function setQuality(q, first) { const s = Q[q] || Q.high; G.settings.quality = q; G.quality = q; Object.assign(post.cfg, { samples: s.ms, ao: s.ao, shafts: s.shafts, bloom: s.bloom }); sky.setShadow(s.sh, s.ext); scaleK = 1; if (!first) { world.clear(); if (G.mode !== 'menu') world.update(0, player.pos, true); } resize(); }
function resize() { const w = innerWidth, h = innerHeight, s = Q[G.settings.quality], pr = Math.min(devicePixelRatio || 1, s.pr) * scaleK; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); post.setSize(Math.round(w * pr), Math.round(h * pr)); }

// ---- modes ---------------------------------------------------------------
let menuT = 0;
function toMenu() { G.lobby = false; G.goal = SLOT * 242; setSeed(51); game.wipe(); car.up = { engine: 0, armor: 0, ram: 0, tank: 0, lights: 0, deck: 0 }; car.applyUpgrades(); car.reset(420, 2.2); car.fuel = 50; car.hull = 100; car.broken = car.dry = false; car.driving = false; player.driving = false; player.torch = false; deck.clear(); for (const p of [['wall', 0, 6, 0], ['window', 1, 6, 0], ['wall', 2, 6, 0], ['wall', 3, 6, 0], ['wall', 0, 6, 3], ['window', 0, 5, 3], ['wall', 3, 6, 1], ['wall', 3, 5, 1], ['roof', 0, 6, 0], ['roof', 1, 6, 0], ['roof', 2, 6, 0], ['roof', 3, 6, 0], ['roof', 0, 5, 0], ['roof', 1, 5, 0], ['roof', 2, 5, 0], ['roof', 3, 5, 0], ['bed', 0, 5, 0], ['stove', 2, 5, 0], ['chest', 3, 4, 3], ['lantern', 0, 3, 0], ['turret', 2, 1, 0], ['bench', 3, 2, 3], ['planter', 0, 1, 0], ['grinder', 1, 1, 0], ['fence', 0, 0, 2], ['fence', 1, 0, 2], ['fence', 2, 0, 2], ['fence', 3, 0, 2], ['fence', 0, 0, 3], ['fence', 0, 1, 3], ['fence', 3, 0, 1], ['fence', 3, 1, 1]]) deck.add(...p); meta.apply(meta.cls); car.setDriver(meta.class.look); car.setPaint(PAINTS[meta.paint][1]); G.day = 1; G.clock = .565; G.stormDist = 3000; G.mode = 'menu'; car.cruise = true; car.v = 11; const f = car.fwd(); car.vx = f.x * 11; car.vz = f.z * 11; menuT = 0; ui.menu(); }
function start(k, d) { audio.start(); if (k === 'menu') { input.unlock(); if (net.on) net.close(); toMenu(); return; } app.play(); if (k === 'guest') net.loading = true; else if (net.host) net.moving = true; $('black').classList.add('on'); setTimeout(() => { if (k === 'continue') { if (!game.resume()) { toMenu(); $('black').classList.remove('on'); return; } } else if (k === 'guest') { if (!net.on) { $('black').classList.remove('on'); return; } game.guest(d); } else if (k === 'lobby') game.lobby(ui.opt); else game.fresh(ui.opt); G.camMode = 'chase'; ui.pk = null; $('menu').classList.add('off'); $('panel').hidden = true; ui.hud.hidden = false; world.update(0, player.pos, true); G.mode = 'play'; input.pressed.clear(); ui.weapon(); if (k === 'guest') net.ready(); if (k === 'new') game.save(); setTimeout(() => $('black').classList.remove('on'), 200); }, 650); input.lock(); }
function onKey(c, e) {
  if (G.mode === 'play' && player.down && !['Escape', 'KeyP', 'Enter', 'KeyT'].includes(c)) return;
  if (net.on && G.mode === 'play' && (c === 'Enter' || c === 'KeyT')) { e.preventDefault(); ui.typing(); return; }
  if (ui.talking && G.mode === 'play') { if (/^Digit\d$/.test(c)) { ui.act('say', (+c[5] + 9) % 10); return; } if (c === 'Escape') { ui.talk(false); return; } }
  if (G.mode === 'play') {
    const n = { Digit1: weapons.melee, Digit2: 'revolver', Digit3: 'smg', Digit4: 'shotgun', Digit5: 'riflegun', Digit6: 'raygun', Digit7: 'dynamite' }[c]; if (n && !player.driving && !loose.held) weapons.select(n); if (c === 'Tab' || c === 'KeyI') { e.preventDefault(); ui.panel(G.lobby ? 'pause' : 'bag'); } else if (c === 'KeyG' && !player.driving && !G.lobby) game.unloadLast(); else if (c === 'KeyB' && !player.driving) { if (G.lobby) return; if (loose.held) loose.drop(); deck.toggle(); } else if (c === 'KeyQ') weapons.cycle(1); else if (c === 'KeyZ') game.best('food'); else if (c === 'KeyX' && !(deck.on && deck.hover)) game.best('water'); else if (c === 'KeyH') game.best('hp'); else if (c === 'KeyL') { player.torch = !player.torch; audio.play('tick'); } else if (c === 'KeyP' || c === 'Escape') ui.panel('pause');
    else if (c === 'KeyV' && player.driving) { G.camMode = { chase: 'cockpit', cockpit: 'side', side: 'chase' }[G.camMode]; player.camYaw = 0; player.camPitch = G.camMode === 'cockpit' ? 0 : .2; audio.play('tick'); } else if (c === 'KeyC' && player.driving && !player.seat) { car.cruise = !car.cruise && car.fuel > 0 && !car.broken; audio.play('ui'); ui.toast(car.cruise ? 'Cruise on. Press E to walk back to the platform.' : 'Cruise off', car.cruise ? 'good' : ''); }
  } else if ((G.mode === 'panel' || G.mode === 'paused') && ['Tab', 'KeyI', 'KeyP', 'Escape', 'KeyE'].includes(c) && !(document.activeElement?.tagName === 'INPUT' && c !== 'Escape') && !document.getElementById('panel').hidden) { e.preventDefault(); ui.panel(null); }
}
// ---- simulation ----------------------------------------------------------
const drive = { throttle: 0, steer: 0, brake: false }, focus = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
const idle = { mx: 0, my: 0, moveX: 0, moveY: 0, fire: false, aim: false, wheel: 0, touch: false, down: () => false, hit: () => false };
function step(dt) {
  const m = G.mode;
  if (m === 'play' || m === 'dead' || m === 'won' || G.live()) {
    const on = G.live(), inp = m === 'play' ? input : idle, wheel = player.driving && player.seat === 0; drive.throttle = inp.moveY; drive.steer = inp.moveX; drive.brake = inp.down('Space'); if (on) { if (m === 'play') { game.interact(dt, input); deck.updateBuild(dt, input); } }
    // exactly one machine simulates the car: its driver, or the host when nobody is at the wheel
    player.before(); const mine = wheel || !net.client && (car.seats[0] === null || !net.on); if (mine) car.update(dt, wheel && on ? drive : null); else car.follow(dt); player.after(); enemies.carry(e => player.carry(e)); if (on) player.update(dt, inp); enemies.update(dt); weapons.update(dt, inp, on && !player.driving && !player.down && !deck.on && !loose.held); deck.update(dt); if (on) game.update(dt); else loose.update(dt); net.update(dt); world.update(dt, player.driving ? car.root.position : player.pos);
    if (m === 'won' && game.saucer) { game.winT += dt; const s = game.saucer, t = game.winT; s.position.y += dt * (2 + t * t * 1.4); s.position.z -= dt * t * t * 2; s.rotation.y += dt * 3; } else if (m === 'dead') { player.deadT = (player.deadT || 0) + dt; }
  } else if (m === 'menu') { car.v = Math.hypot(car.vx, car.vz); car.cruise = true; car.fuel = 50; car.hull = 100; car.update(dt, null); deck.update(dt); world.update(dt, car.root.position); G.clock = .555 + Math.sin(menuT * .02) * .02; menuT += dt; G.storm = 0; G.hurt = 0; if (car.s > G.goal * .17) { car.reset(420, 2.2); } }
  fx.update((m === 'panel' || m === 'paused') && !net.on ? 0 : dt, cam); camera(dt); if (m !== 'panel' && m !== 'paused') input.endFrame(); else input.endFrame(); audio.update(dt, car); if (m === 'play' || net.on && m !== 'menu') ui.frame(dt);
}
function camera(dt) {
  const m = G.mode; if (m === 'play' || m === 'panel' || m === 'paused') { player.deadT = 0; if (m === 'play' || net.on) player.camera(dt, cam, m === 'play' ? input : idle); } else if (m === 'dead') { if (!player.driving) { const t = clamp((player.deadT || 0) / .9), e = t * t; cam.position.set(player.pos.x, player.pos.y + lerp(1.64, .32, e), player.pos.z); cam.quaternion.setFromEuler(new THREE.Euler(player.pitch * (1 - e) + e * .12, player.yaw, e * 1.25, 'YXZ')); } } else if (m === 'won') { const s = game.saucer, t = game.winT = game.saucer ? game.winT : (game.winT || 0) + dt; if (s) { cam.position.lerp(a.set(s.userData.x ??= s.position.x + 16, s.userData.y ??= s.position.y + 1, s.userData.z ??= s.position.z + 26), 1 - Math.exp(-dt * .9)); cam.lookAt(s.position); cam.fov = damp(cam.fov, 50, 1, dt); } else { const p = car.root.position, q = t * .12; cam.position.set(p.x + Math.sin(q) * 15, p.y + 4 + t * .5, p.z + Math.cos(q) * 15); cam.lookAt(p.x, p.y + 1.4, p.z); cam.fov = 52; } cam.updateProjectionMatrix(); }
  else if (m === 'menu') { // four slow dolly shots around the moving car
    const SH = 13, n = Math.floor(menuT / SH) % 4, k = (menuT % SH) / SH, p = car.root.position, f = car.fwd(b), rx = -f.z, rz = f.x, at = (fw, si, up) => a.set(p.x + f.x * fw + rx * si, p.y + up, p.z + f.z * fw + rz * si); const S = [[[9, -6.5, 1.3], [5.5, -7.5, 2.1], [-3, 2.4, 1.2]], [[-19, 5.5, 5.2], [-15, 8, 4.1], [2, 1.5, 1]], [[2, -8, .9], [-8, -7.2, 1.7], [-3.5, 2, 1.2]], [[-5, -9, 7.5], [3, -10, 5.5], [-3, 1.5, .8]]][n], e = k; at(lerp(S[0][0], S[1][0], e), lerp(S[0][1], S[1][1], e), lerp(S[0][2], S[1][2], e)); a.y = Math.max(a.y, height(a.x, a.z) + .5); cam.position.copy(a); at(S[2][0], S[2][1], S[2][2]); cam.lookAt(a); cam.fov = innerWidth < 900 ? 62 : 46; const W = innerWidth, H = innerHeight; if (W >= 900) cam.setViewOffset(W, H, -W * .16, 0, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
  if (m !== 'menu' && cam.view?.enabled) cam.clearViewOffset();
  cam.updateMatrixWorld();
}
function render() {
  const drv = player.driving || G.mode === 'menu', dt = 0, s = -cam.position.z; cam.getWorldDirection(a); focus.copy(drv ? car.root.position : cam.position).addScaledVector(a.setY(0).normalize(), drv ? 8 : sky.ext * .55); focus.y = drv ? car.y : roadY(-focus.z) + 1; sky.update(render.dt || .016, cam, focus); U.uSunView.value.copy(sky.elev > -.05 ? sky.sunDir : sky.u.uMoon.value).transformDirection(cam.matrixWorldInverse); sky.sunScreen(cam, fxs.sun); const B = biomeAt(s), n = G.night, d = sky.day;
  fxs.time = U.uTime.value; fxs.shaft.copy(sky.u.uGlowC.value).multiplyScalar(lerp(.62, .28, d) * (1 - n * .8)); fxs.exposure = damp(fxs.exposure, lerp(lerp(1.22, 1.34, d), 1.7, n) * (G.blood * n > .3 ? 1.15 : 1), 2, render.dt || .016); fxs.bloom = lerp(.32, .55, n) + sky.dusk * .12; fxs.threshold = lerp(1.35, .75, n); fxs.hurt = G.hurt; fxs.speed = player.driving ? smooth(18, 40, Math.abs(car.v)) * .8 : 0; fxs.heat = d * (B.i === 4 ? .3 : 1) * (1 - G.storm); fxs.tint.setRGB(B.tint[0], B.tint[1], B.tint[2]).lerp(new THREE.Color(.9, .98, 1.1), n * .7); if (G.blood * n > .1) fxs.tint.lerp(new THREE.Color(1.15, .9, .86), G.blood * n); fxs.lift.setRGB(.004, .006, .014).multiplyScalar(1 + n * 1.4); fxs.sat = G.mode === 'dead' ? .35 : lerp(1.08, .96, n); fxs.vig = .42 + n * .16;
  renderer.info.reset(); post.render(scene, cam, fxs);
}
function loop(t) {
  requestAnimationFrame(loop); const raw = Math.min(.25, (t - last) / 1000 || .016); last = t; if (document.hidden) { hiddenAt = t; return; } const dt = Math.min(raw, .066); render.dt = dt; const n = dt > .034 ? 2 : 1; for (let i = 0; i < n; i++) step(dt / n); render();
  // adaptive resolution keeps the frame rate up without touching the art
  acc += raw; if (++frames >= 50) { const ms = acc / frames * 1000; acc = 0; frames = 0; const o = scaleK; if (ms > 23 && scaleK > .55) scaleK = Math.max(.55, scaleK * .88); else if (ms < 12.5 && scaleK < 1) scaleK = Math.min(1, scaleK * 1.08); if (Math.abs(o - scaleK) > .01) resize(); G.fps = 1000 / ms; }
}
// A hidden tab gets no animation frames. If we are hosting, a worker keeps the world turning for the others.
let hiddenAt = 0; const pulse = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 40)'], { type: 'text/javascript' }))); let beat = performance.now(); pulse.onmessage = () => { const t = performance.now(), dt = Math.min(.1, (t - beat) / 1000); beat = t; if (document.hidden && net.on && !params.has('manual')) for (let i = 0; i < 2; i++) step(dt / 2); };
addEventListener('beforeunload', () => { if (net.on) net.peer?.destroy(); if (G.mode === 'play' || G.mode === 'paused' || G.mode === 'panel') game.save(); });
boot().catch(e => { console.error(e); window.failed = true; $('lmsg').textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari.' : 'Something broke while loading: ' + e.message; });
