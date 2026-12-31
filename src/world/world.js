// Streams terrain chunks, props and structures around the player.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { Builder } from '../core/geo.js';
import { M, U } from '../core/materials.js';
import { rng, clamp, lerp, smooth, noise } from '../core/util.js';
import { BoxGroup, groups } from '../core/physics.js';
import { PROPS, signs, billboard, billboardCount } from './props.js';
import { roadX, roadY, roadYaw, roadDX, height, normalAt, onPad, biomeAt, slot, SLOT, CHUNK, ROAD_W, biomeIndex, lateral, townName } from './path.js';
import { CLASSES, STARTERS } from '../game/meta.js';
import { itemMesh, ITEMS } from '../game/items.js';
import { structure, NAMES } from './structures.js';
import { CONTAINERS, rollLoot } from './containers.js';
import { wreckBuilder } from '../entities/vehicleModel.js';
import { Humanoid } from '../entities/humanoid.js';
import { buildSaucer } from '../entities/vehicleModel.js';
import { fx, PC } from '../core/particles.js';

const COLS = [440, 340, 260, 200, 160, 130, 106, 88, 74, 63, 54, 47, 41, 36, 31.5, 27.5, 24, 20.5, 17.5, 14.5, 12, 9.8, 7.8, 6.2, 4.9];
const D = [...COLS.map(d => -d), 0, ...COLS.slice().reverse()], ROWS = 25;
const wires = new THREE.LineBasicMaterial({ color: 0x14110f, transparent: true, opacity: .75 });
let boardTex, boardC;
function boardTexture() { boardC ||= Object.assign(document.createElement('canvas'), { width: 1024, height: 512 }); const g = boardC.getContext('2d'), m = G.meta, F = '"Barlow Condensed", sans-serif', t = (s, x, y, px, w = 700, c = '#f0e7d0', a = 'left') => { g.fillStyle = c; g.font = `${w} ${px}px ${F}`; g.textAlign = a; g.fillText(s, x, y); }; g.fillStyle = '#1f4a42'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#e2d4b0'; g.lineWidth = 10; g.strokeRect(18, 18, 988, 476); t('ROAD RECORDS', 512, 104, 84, 800, '#f6e3b4', 'center'); [['Longest run', m.best ? `${m.best} days` : 'None yet'], ['Furthest', `${m.km.toFixed(1)} km`], ['Runs', String(m.runs)], ['Survived', String(m.wins)], ['Road tokens', String(m.tokens)]].forEach(([a, b], i) => { t(a, 84, 186 + i * 66, 56, 600); t(b, 940, 186 + i * 66, 60, 800, '#ffcf6a', 'right'); }); boardTex ||= Object.assign(new THREE.CanvasTexture(boardC), { colorSpace: THREE.SRGBColorSpace }); boardTex.needsUpdate = true; return boardTex; }
const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tv = new THREE.Vector3(), ts = new THREE.Vector3(), tc = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
let wreckProtos;

export const world = {
  chunks: new Map(), sites: new Map(), opened: new Set(), lightPool: [], extraLights: [], targets: [], gone: new Set(),
  init(scene) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root); wreckProtos = [1, 2, 3].map(wreckBuilder);
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 2); scene.add(l); this.lightPool.push(l); }
    // tumbleweeds
    const b = new Builder(), r = rng(4); for (let i = 0; i < 60; i++) { const a = r() * 6.28, e = Math.acos(r() * 2 - 1), q = a + r.range(.4, 1.2), f = e + r.range(-.5, .5), p = (x, y) => [Math.sin(y) * Math.cos(x) * .42, Math.cos(y) * .42, Math.sin(y) * Math.sin(x) * .42]; b.bar('plant', .008, p(a, e), p(q, f), { c: r.pick([0x8a6c44, 0xa5824e, 0x6e5436]), seg: 3 }); }
    b.bake(); this.weeds = Array.from({ length: 5 }, () => { const m = b.group(); m.userData = { v: 3 + Math.random() * 3, on: false }; scene.add(m); return m; });
  },
  clear() { for (const c of [...this.chunks.values()]) this.dropChunk(c); for (const s of [...this.sites.values()]) this.dropSite(s); this.extraLights.length = 0; this.gone.clear(); },
  update(dt, pos, force) {
    const s = -pos.z, far = { low: 5, medium: 7, high: 9, ultra: 11 }[G.settings.quality] || 9, c0 = Math.floor((s - 230) / CHUNK), c1 = Math.floor(s / CHUNK) + far; let built = 0;
    const cc = Math.floor(s / CHUNK); for (let k = 0; k <= c1 - c0; k++) for (const i of k ? [cc + k, cc - k] : [cc]) if (i >= c0 && i <= c1 && !this.chunks.has(i) && (force || built < 1)) { this.chunks.set(i, this.makeChunk(i)); built++; }
    for (const c of this.chunks.values()) if (c.i < c0 - 1 || c.i > c1 + 1) this.dropChunk(c);
    const a = Math.floor((s - 260) / SLOT), z = Math.floor((s + Math.min(far * 100, 800)) / SLOT) + 1;
    for (let i = Math.max(0, a); i <= z; i++) { const q = slot(i); if (!q || this.sites.has(i) || Math.abs(q.s - s) > 760 || (built && !force)) continue; this.sites.set(i, this.makeSite(q)); built++; }
    for (const t of this.sites.values()) if (Math.abs(t.slot.s - s) > 900 || t.slot.s < s - 420) this.dropSite(t);
    this.animate(dt, pos);
  },
  // ---- terrain -----------------------------------------------------------
  makeChunk(i) {
    const s0 = i * CHUNK, g = new THREE.Group(); g.position.set(0, 0, -s0);
    const w = D.length, pos = [], nor = [], uv = [], col = [], idx = [];
    for (let r = 0; r <= ROWS; r++) {
      const s = s0 + r * CHUNK / ROWS, rx = roadX(s), B = biomeAt(s);
      for (let c = 0; c < w; c++) {
        const d = D[c], x = rx + d, n = normalAt(x, -s, Math.abs(d) > 60 ? 4 : 1.4); let y = height(x, -s); if (Math.abs(d) < 5) y -= .16;
        pos.push(x, y, -(s - s0)); nor.push(n.x, n.y, n.z); uv.push(x / 4, (s - s0) / 4); const v = .93 + noise(x * .03, s * .03) * .14; tc.copy(B.ground); if (n.y < .9) tc.lerp(B.rock, smooth(.93, .75, n.y)); col.push(tc.r * v, tc.g * v, tc.b * v);
      }
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c, b = a + 1, e = a + w, f = e + 1; idx.push(a, b, e, b, f, e); }
    g.add(this.surf(pos, nor, uv, col, idx, M.terrain));
    const rp = [], rn = [], ru = [], rc = [], ri = [], RD = [-1, -.5, 0, .5, 1], N = 40;
    for (let r = 0; r <= N; r++) { const s = s0 + r * CHUNK / N, yaw = roadYaw(s), cx = roadX(s), co = Math.cos(yaw), si = Math.sin(yaw); for (const e of RD) { const d = e * (ROAD_W / 2 + .35), x = cx + co * d, z = -s - si * d; rp.push(x, height(x, z) + .05 + (1 - e * e) * .05, z + s0); rn.push(0, 1, 0); ru.push(.5 + d / (ROAD_W + .7), r * 10 / N); rc.push(1, 1, 1); } }
    for (let r = 0; r < N; r++) for (let c = 0; c < 4; c++) { const a = r * 5 + c, b = a + 1, e = a + 5, f = e + 1; ri.push(a, b, e, b, f, e); }
    g.add(this.surf(rp, rn, ru, rc, ri, M.road));
    const ch = { i, g, props: [], inst: [], groups: [], own: [] };
    this.scatter(ch, s0); if (this.gone.size) for (const p of ch.props) if (this.gone.has(p.key)) this.hide(p); this.root.add(g); g.updateMatrixWorld(true); return ch;
  },
  surf(p, n, u, c, i, m) { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('uv', new F(u, 2)); g.setAttribute('color', new F(c, 3)); g.setIndex(i); g.computeBoundingSphere(); const q = new THREE.Mesh(g, m); q.receiveShadow = true; return q; },
  scatter(ch, s0) {
    const r = rng(ch.i * 131 + 77), B = biomeAt(s0 + 50), t = B.t, lists = {}, qk = { low: .35, medium: .65, high: 1, ultra: 1.5 }[G.settings.quality] || 1;
    const r1 = r, r2 = rng(ch.i * 977 + 5); const put = (kind, n, near, far, s0r, s1r, sink = 0, r = r1) => {
      for (let k = 0; k < n; k++) {
        const s = s0 + r() * CHUNK, sd = r() < .5 ? -1 : 1, d = lerp(near, far, Math.pow(r(), 1.7)), x = roadX(s) + sd * d, z = -s, sc = r.range(s0r, s1r) * (kind === 'rock' && d > 40 ? 1.8 : 1), ry = r() * 6.28, v = r();
        if (onPad(x, z, kind === 'grass' ? 0 : 3)) continue; const name = PROPS[kind] ? kind : kind + Math.floor(v * (kind === 'rock' ? 3 : 2)); const y = height(x, z) - sink * sc;
        (lists[name] ||= []).push({ x, y, z, sc, ry, tilt: kind === 'rock' ? r.range(-.3, .3) : r.range(-.06, .06), v });
      }
    };
    const dens = {}; for (const [b, k] of [[B.a, 1 - t], [B.b, t]]) for (const p in b.p) dens[p] = (dens[p] || 0) + b.p[p] * k;
    const cnt = (k, m = 1) => { const v = (dens[k] || 0) * m; return Math.floor(v) + (r() < v % 1 ? 1 : 0); };
    put('rock', cnt('rock'), 8, 120, .25, 1.3, .15); put('saguaro', cnt('saguaro'), 11, 130, .7, 1.25); put('joshua', cnt('joshua'), 10, 110, .8, 1.35); put('deadtree', cnt('deadtree'), 10, 130, .65, 1.25); put('pear', cnt('pear'), 8, 60, .7, 1.4); put('bush', Math.round((dens.bush || 0) * Math.max(.6, qk)), 6.5, 80, .7, 1.7, 0, r2); put('grass', Math.round((dens.grass || 0) * qk * 1.6), 5.6, 42, .7, 1.8, 0, r2); put('bones', cnt('bones'), 7, 26, .9, 1.3); put('crystal', cnt('crystal'), 9, 70, .6, 1.5); put('junk', r() < .4 ? 1 : 0, 6.6, 12, .9, 1.1);
    // utility poles march down the right shoulder
    const pole = s => { const yaw = roadYaw(s), x = roadX(s) + Math.cos(yaw) * 8.6, z = -s - Math.sin(yaw) * 8.6; return { x, z, y: height(x, z), yaw }; };
    if (s0 < G.goal - 60 && s0 > -400) {
      const ps = [0, 50, 100].map(o => pole(s0 + o)), pts = []; for (const p of ps.slice(0, 2)) (lists.pole ||= []).push({ ...p, sc: 1, ry: p.yaw, tilt: noise(p.z * .1, 3) * .05, v: .5 });
      for (let k = 0; k < 2; k++) for (const o of [-1.1, -.5, .5, 1.1]) { const A = ps[k], C = ps[k + 1]; for (let q = 0; q < 10; q++) for (const e of [q / 10, (q + 1) / 10]) pts.push(lerp(A.x + Math.cos(A.yaw) * o, C.x + Math.cos(C.yaw) * o, e), lerp(A.y, C.y, e) + 7.36 - Math.sin(e * Math.PI) * 1.1, lerp(A.z - Math.sin(A.yaw) * o, C.z - Math.sin(C.yaw) * o, e) + s0); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); ch.g.add(new THREE.LineSegments(lg, wires));
      const cv = roadDX(s0 + 50); if (Math.abs(cv) > .17) for (let k = 0; k < 9; k++) { const s = s0 + 30 + k * 4, sd = -Math.sign(Math.sin(s0 / 410)) || 1, yaw = roadYaw(s), x = roadX(s) + Math.cos(yaw) * sd * 5.7, z = -s - Math.sin(yaw) * sd * 5.7; if (!onPad(x, z, 4)) (lists.rail ||= []).push({ x, z, y: height(x, z), sc: 1, ry: yaw + (sd > 0 ? 0 : Math.PI), tilt: 0, v: .5 }); }
    }
    for (const name in lists) {
      const P = PROPS[name], L = lists[name], ims = P.parts.map(({ k, g }) => { const m = new THREE.InstancedMesh(g, M[k], L.length); m.castShadow = !P.noShadow; m.receiveShadow = true; return m; });
      L.forEach((q, i) => {
        tm.compose(tv.set(q.x, q.y, q.z + s0), tq.setFromEuler(new THREE.Euler(q.tilt, q.ry, q.tilt * .7)), ts.setScalar(q.sc)); const t = P.tint || 0; if (P.biomeTint) tc.copy(B.rock).multiplyScalar(1.5 + (q.v - .5) * .4); else tc.setRGB(1 + (q.v - .5) * t * 2, 1 + ((q.v * 7) % 1 - .5) * t * 1.4, 1 + ((q.v * 13) % 1 - .5) * t);
        for (const m of ims) { m.setMatrixAt(i, tm); m.setColorAt(i, tc); } if (!P.ghost || P.soft) ch.props.push({ name, x: q.x, y: q.y, z: q.z, r: P.r * q.sc, h: P.h * q.sc, hp: P.hp, ims, i, P, sc: q.sc, key: ch.i + name + i });
      });
      for (const m of ims) { m.computeBoundingSphere(); ch.g.add(m); ch.inst.push(m); }
      if (P.light) for (const q of L.slice(0, 2)) ch.own.push({ light: { x: q.x, y: q.y + 1.4, z: q.z, c: P.light, i: 12, r: 10 } });
    }
    this.roadside(ch, s0, r);
  },
  roadside(ch, s0, r) {
    if (s0 > G.goal - 90 || s0 < 60) return; const place = (b, s, d, ry, solid) => { const yaw = roadYaw(s), x = roadX(s) + Math.cos(yaw) * d, z = -s - Math.sin(yaw) * d; if (onPad(x, z, 1) && solid !== 'any') return; b.bake(); const g = b.group(); g.position.set(x, height(x, z), z + s0); g.rotation.y = yaw + ry; ch.g.add(g); ch.own.push({ geo: b.baked }); if (b.cols.length) { const q = new BoxGroup(x, height(x, z), z, yaw + ry, b.cols, 'sign'); groups.add(q); ch.groups.push(q); } return g; };
    const n = ch.i, post = (b, h, xs = [0]) => { for (const x of xs) b.cyl('metal', .045, .045, h, x, -.3, -.05, { c: 0x7a756a, seg: 8 }); };
    if (n % 4 === 1) {
      const next = []; for (let i = Math.floor((s0 + 90) / SLOT); next.length < 2 && i < Math.floor((s0 + 90) / SLOT) + 5; i++) { const q = slot(i); if (q && q.s > s0 + 110 && q.type !== 'area51') next.push(q); }
      const km = v => (v / 1000).toFixed(1), b = new Builder(), L = next.map(q => `${q.type === 'town' ? townName(q.i) : NAMES[q.type].replace('Last Chance ', '').replace('Abandoned f', 'F')}\t${km(q.s - s0)}`); L.push(`AREA 51\t${Math.max(1, Math.round((G.goal - s0) / 1000))}`);
      const h = 1.02 * L.length; post(b, 2.1 + h, [-1.4, 1.4]); b.box('metal', 4.2, h, .05, 0, 1.75, -.02, { c: 0x6a6860 }); b.panel(signs.highway(L), 4.2, h, 0, 1.75 + h / 2, .01); place(b, s0 + 40, 8.4 + (n % 8 === 1 ? 0 : -16.8), 0);
    } else if (n % 5 === 2) { const b = new Builder(), bi = biomeIndex(s0); post(b, 2.7); const k = r.int(0, 3); if (k === 0) b.panel(signs.speed(['65', '75', '51', '55', '51'][bi]), .85, 1.06, 0, 2.1, 0); else if (k === 1) b.panel(signs.shield(['93', '95', '375', '6', '51'][bi]), 1, 1, 0, 2.2, 0); else b.panel(signs.warn(['CATTLE', 'ROCK|SLIDE', 'NO|HOPE', 'SOFT|SALT', 'LOW|SAUCERS'][bi]), 1.3, 1.3, 0, 2.1, 0, 0, { alpha: true }); place(b, s0 + 70, r() < .5 ? 7 : -7, 0); }
    if (n % 6 === 3) { const b = new Builder(); for (const x of [-3, 0, 3]) b.box('wood', .22, 7.4, .22, x, -.4, -.3, { c: 0x5a4636, col: true }); b.box('wood', 9.4, 3.8, .12, 0, 3.1, -.1, { c: 0x6a5442, rot: true }); b.panel(billboard(Math.floor(n / 6) % billboardCount), 9, 3.5, 0, 5, 0); for (const x of [-3, 3]) { b.bar('metal', .03, [x, 3.1, 0], [x, 2.8, 1.2], { c: 0x4a453e }); b.box('metal', .5, .12, .2, x, 2.74, 1.25, { c: 0x4a453e }); } b.box('wood', 9.4, .08, .8, 0, 2.86, .3, { c: 0x6a5442 }); const sd = r() < .5 ? 1 : -1; place(b, s0 + 60, sd * 19, sd * -.42); }
    if (r() < .3) { const s = s0 + r.range(15, 85), sd = r() < .72 ? -1 : 1, x = roadX(s) + sd * r.range(3.2, 8.4), ry = r() * 6.28, v = r.int(0, 2); if (!onPad(x, -s, 5)) this.addWreck(ch.g, ch.groups, x, -s, ry, v, s0, 'w' + n); }
  },
  addWreck(parent, list, x, z, ry, v, s0, key) {
    if (this.opened.has(key)) return; const y = height(x, z) - .12, g = wreckProtos[v].group(); g.position.set(x, y, z + s0); g.rotation.set(.02, ry, .05); parent.add(g);
    const q = new BoxGroup(x, y, z, ry, [{ x0: -.95, y0: 0, z0: -2.5, x1: .95, y1: .95, z1: 2.5 }, { x0: -.72, y0: .9, z0: -.7, x1: .72, y1: 1.45, z1: 2.3 }], 'wreck'); q.harvest = { hp: 90, drop: 'scrap', key, mesh: g, name: 'Wreck' }; groups.add(q); list.push(q); return q;
  },
  dropChunk(c) { this.root.remove(c.g); c.g.children.forEach(m => { if (m.isInstancedMesh) m.dispose(); else if (m.geometry && (m.material === M.terrain || m.material === M.road || m.isLineSegments)) m.geometry.dispose(); }); for (const o of c.own) o.geo?.forEach(q => q.g.dispose()); for (const q of c.groups) groups.delete(q); this.chunks.delete(c.i); },
  // ---- structures --------------------------------------------------------
  makeSite(q) {
    const def = structure(q.type === 'home' && !G.lobby ? 'myhome' : q.type, q.variant, q.seed), g = def.group(); g.position.set(q.x, q.y, q.z); g.rotation.y = q.yaw; this.root.add(g);
    const boxes = def.cols.map(b => ({ ...b })), col = new BoxGroup(q.x, q.y, q.z, q.yaw, boxes, 'site'); col.site = true; groups.add(col);
    const st = { slot: q, def, g, col, containers: [], uses: [], lights: [], groups: [], npc: [], guards: [], spawned: false, meta: def.meta, name: q.type === 'town' ? townName(q.i) : q.type === 'home' && !G.lobby ? 'Your house' : NAMES[q.type] }, W = p => col.world(p, new THREE.Vector3());
    def.loots.forEach((l, i) => { const C = CONTAINERS[l.kind], key = q.i + ':' + i, op = this.opened.has(key), m = (op ? C.open : C.closed).group(); m.position.set(l.x, l.y, l.z); m.rotation.y = l.ry; g.add(m); const [w, h, d] = C.size, sw = Math.abs(Math.sin(l.ry)) > .7, hx = (sw ? d : w) / 2, hz = (sw ? w : d) / 2; if (h > .5) boxes.push({ x0: l.x - hx, x1: l.x + hx, y0: l.y, y1: l.y + h, z0: l.z - hz, z1: l.z + hz }); st.containers.push({ st, key, kind: l.kind, C, table: l.table || C.t, mesh: m, opened: op, local: l, pos: W({ x: l.x, y: l.y + h * .55, z: l.z }), parent: g }); }); col.bound();
    def.uses.forEach((u, i) => { const p = W(u), o = { ...u, pos: p, key: q.i + 'u' + i, st }; if (u.type === 'wreck') { const w = this.addWreck(this.root, st.groups, p.x, p.z, q.yaw + (u.ry || 0), q.seed % 3, 0, o.key); if (w) st.npc.push({ root: w.harvest.mesh }); return; } const npc = (look, pos, yaw, tick) => { const h = new Humanoid(look); h.root.position.copy(pos); h.root.rotation.y = yaw; this.root.add(h.root); const n = { h, root: h.root, tick }; st.npc.push(n); return n; };
      if (u.npc) npc(u.npc, W({ x: u.x + (u.nx - u.ox) * Math.cos(u.yaw) + (u.nz - u.oz) * Math.sin(u.yaw), y: u.y - u.oy, z: u.z - (u.nx - u.ox) * Math.sin(u.yaw) + (u.nz - u.oz) * Math.cos(u.yaw) }), q.yaw + u.yaw + Math.PI, (n, dt) => n.h.animate(dt, 'talk'));
      if (u.type === 'class') { if (!G.lobby) return; const c = CLASSES[u.n]; o.c = c; npc(c.look, W({ x: u.x, y: u.y - 1.08, z: u.z }), q.yaw + u.yaw + Math.PI, (n, dt) => { n.h.animate(dt, 'idle'); }); }
      if (['paint', 'board', 'bottle'].includes(u.type) && !G.lobby) return;
      if (u.type === 'bottle') { const m = itemMesh('cola'); m.scale.setScalar(.62); m.position.copy(p); this.root.add(m); st.npc.push({ root: m }); this.targets.push({ m, pos: p.clone().setY(p.y + .15), r: .16, site: q.i, t: 0 }); return; }
      if (u.type === 'starter') { const c = STARTERS[u.n]; o.c = c; const m = itemMesh(c.icon); m.scale.setScalar(ITEMS[c.icon].gun ? .8 : .6); m.position.copy(p); m.rotation.y = q.yaw + u.yaw + .4; m.visible = !G.game.starter; this.root.add(m); st.npc.push({ root: m, tick: (n, dt) => { n.root.visible = !G.game.starter; n.root.rotation.y += dt * .6; } }); }
      if (u.type === 'board') { const g = new Builder(); g.panel(boardTexture(), u.bw, u.bh, 0, 0, 0, 0, { glow: .35 }); const m = g.bake().group(); m.position.copy(p); m.rotation.y = q.yaw + u.yaw; this.root.add(m); st.npc.push({ root: m }); return; }
      if (u.type === 'guard') { const n = npc('guard', p, q.yaw + (u.face > 0 ? Math.PI : 0), (n, dt) => n.h.animate(dt, 'aim', 0, { recoil: n.rec = Math.max(0, (n.rec || 0) - dt * 5) })); st.guards.push(n); return; }
      if (u.type === 'folk') { const pts = u.pts.map(([x, z]) => W({ x: u.x + (x) * Math.cos(u.yaw) + z * Math.sin(u.yaw), y: u.y + (u.pts.length > 1 || u.line !== undefined ? .04 : 0), z: u.z - x * Math.sin(u.yaw) + z * Math.cos(u.yaw) })), n = npc(u.look, pts[0], q.yaw + u.yaw + (u.face || Math.random() * 6)); n.i = 0; n.w = Math.random() * 4; n.tick = pts.length < 2 ? (k, dt) => k.h.animate(dt, k.talk > 0 ? (k.talk -= dt, 'talk') : 'idle') : (k, dt) => { const t = pts[k.i], a = k.root.position, dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz); if (k.talk > 0) { k.talk -= dt; k.h.animate(dt, 'talk'); return; } if (k.w > 0) { k.w -= dt; k.h.animate(dt, 'idle'); return; } if (d < .3) { k.i = (k.i + 1) % pts.length; k.w = 2 + Math.random() * 6; return; } a.x += dx / d * dt * 1.15; a.z += dz / d * dt * 1.15; k.root.rotation.y += Math.atan2(Math.sin(Math.atan2(-dx, -dz) - k.root.rotation.y), Math.cos(Math.atan2(-dx, -dz) - k.root.rotation.y)) * Math.min(1, dt * 5); k.h.animate(dt, 'walk', 1.15); }; o.n = n; o.pos = n.root.position; if (u.line === undefined) return; }
      if (u.type === 'saucer') { const s = buildSaucer(); s.position.copy(p); this.root.add(s); st.npc.push({ root: s }); st.saucer = s; s.userData.beam.visible = false; } st.uses.push(o); });
    st.lights = def.lights.map(l => { const p = W(l); return { ...l, x: p.x, y: p.y, z: p.z, ph: Math.random() * 9 }; }); g.updateMatrixWorld(true);
    if (q.type === 'town') for (const z of [76.4, -76.4]) { const b = new Builder(); b.panel(signs.text(st.name.toUpperCase(), { bg: '#d8c39a', fg: '#4a2a1a', w: 768, h: 120, px: 108 }), 8, 1.2, 0, 0, 0, 0, { glow: .25 }); const m = b.bake().group(); m.position.copy(W({ x: 0, y: 5.55, z: z + Math.sign(z) * .1 })); m.rotation.y = q.yaw + (z > 0 ? 0 : Math.PI); this.root.add(m); st.npc.push({ root: m }); }
    this.scatterLoot(st); return st;
  },
  /** Loose things on the floors: what makes a building worth walking through. */
  scatterLoot(st) { const q = st.slot; if (G.lobby || G.net.client || ['town', 'home'].includes(q.type)) return; const r = rng(q.seed + 5), S = st.def.spawns, n = S.length ? 3 + r.int(0, 3) : 0; for (let i = 0; i < n; i++) { const p = S[i % S.length], a = r() * 6.28, d = r.range(.3, 1.3), key = q.i + 'L' + i; const L = rollLoot('floor', -1, r), id = Object.keys(L)[0]; if (this.opened.has(key) || !id) continue; G.loose.spawn(id, L[id], st.col.world({ x: p.x + Math.cos(a) * d, y: p.y + .5, z: p.z + Math.sin(a) * d }, new THREE.Vector3()), { key, site: q.i }); } },
  openContainer(c) { c.opened = true; if (!this.opened.has(c.key)) { this.opened.add(c.key); G.net.share('mark', c.key); } const m = c.C.open.group(); m.position.copy(c.mesh.position); m.rotation.copy(c.mesh.rotation); c.parent.remove(c.mesh); c.parent.add(m); c.mesh = m; },
  dropSite(s) { this.root.remove(s.g); groups.delete(s.col); for (const q of s.groups) groups.delete(q); for (const n of s.npc) this.root.remove(n.root); this.sites.delete(s.slot.i); this.targets = this.targets.filter(t => t.site !== s.slot.i); G.loose?.dropSite(s.slot.i); },
  /** Props near a point (for collisions and melee). */
  near(x, z, rad, fn) { const s = -z, a = Math.floor((s - rad) / CHUNK), b = Math.floor((s + rad) / CHUNK); for (let i = a; i <= b; i++) { const c = this.chunks.get(i); if (!c) continue; for (const p of c.props) { if (p.gone) continue; const dx = p.x - x, dz = p.z - z, R = rad + p.r; if (dx * dx + dz * dz < R * R) fn(p, dx, dz); } } },
  /** Knock out a prop here and for everyone else. */
  removeProp(p) { this.hide(p); this.gone.add(p.key); if (this.gone.size > 400) this.gone.delete(this.gone.values().next().value); G.net.share('prop', p.key); },
  dropProp(key) { this.gone.add(key); const p = this.chunks.get(parseInt(key))?.props.find(q => q.key === key); if (p && !p.gone) { this.hide(p); fx.debris(tv.set(p.x, p.y + .8, p.z), 0x6a5440, 10, 5, .16); } },
  /** Remember that something was opened or used up, and show it. */
  mark(key, quiet) { if (this.opened.has(key)) return; this.opened.add(key); if (key[0] === 'w' || /^\d+u\d+$/.test(key)) for (const g of [...groups]) if (g.harvest?.key === key) { g.harvest.mesh.parent?.remove(g.harvest.mesh); groups.delete(g); } for (const s of this.sites.values()) for (const c of s.containers) if (c.key === key && !c.opened) this.openContainer(c); if (!quiet) G.net.share('mark', key); },
  hide(p) { p.gone = true; tm.makeScale(0, 0, 0); for (const m of p.ims) { m.setMatrixAt(p.i, tm); m.instanceMatrix.needsUpdate = true; } },
  animate(dt, pos) {
    const cand = []; for (const s of this.sites.values()) { for (const l of s.lights) cand.push(l); { const near = Math.abs(s.slot.z - pos.z) < 150; if (near) for (const n of s.npc) n.tick?.(n, dt); } if (s.def.uses) for (const u of s.uses) if (u.type === 'smoke' && Math.hypot(u.pos.x - pos.x, u.pos.z - pos.z) < 160) { fx.fire(u.pos, 1.4, dt); if (Math.random() < dt * 5) fx.puff(u.pos, { c: PC.dark, s0: 1, s1: 7, life: 6, a: .4, vy: 3.4, vx: 1.2, j: .6, drag: .2 }); } for (const l of s.lights) if (l.fire && Math.hypot(l.x - pos.x, l.z - pos.z) < 60) fx.fire(tv.set(l.x, l.y - .5, l.z), 1, dt); if (s.saucer && !s.saucer.userData.fly) { s.saucer.position.y = s.slot.y + 4.2 + Math.sin(U.uTime.value * .7) * .25; s.saucer.rotation.y += dt * .25; } }
    for (const t of this.targets) { if (t.t > 0 && (t.t -= dt) <= 0) t.m.visible = true; }
    for (const c of this.chunks.values()) for (const o of c.own) if (o.light) cand.push(o.light); cand.push(...this.extraLights);
    for (const l of cand) l._d = (l.x - pos.x) ** 2 + (l.y - pos.y) ** 2 * .5 + (l.z - pos.z) ** 2; cand.sort((a, b) => a._d - b._d); const nk = .55 + .45 * smooth(.05, .6, G.night), T = U.uTime.value;
    this.lightPool.forEach((p, i) => { const l = cand[i]; if (!l || l._d > 3600) { p.intensity = 0; return; } p.position.set(l.x, l.y, l.z); p.color.set(l.c); p.distance = l.r * 1.5; let k = l.i * nk * 1.5; if (l.fire) k *= .8 + .2 * Math.sin(T * 13 + l.x) + .12 * Math.sin(T * 29); if (l.blink) k *= Math.sin(T * 2.4) > 0 ? 1 : .05; p.intensity = k * clamp((3600 - l._d) / 900); });
    for (const w of this.weeds) { const u = w.userData; if (!u.on || Math.abs(w.position.z - pos.z) > 130 || Math.abs(w.position.x - pos.x) > 90) { u.on = true; const z = pos.z - 20 - Math.random() * 90, x = roadX(-z) - 30 - Math.random() * 40; w.position.set(x, height(x, z) + .42, z); u.vy = 0; u.v = 2.5 + Math.random() * 4; } w.position.x += u.v * dt * (1 + G.storm * 2); w.position.z += u.v * .3 * dt; const h = height(w.position.x, w.position.z) + .4; u.vy -= 9 * dt; w.position.y += u.vy * dt; if (w.position.y < h) { w.position.y = h; u.vy = Math.random() * u.v * .5; } w.rotation.z -= u.v / .42 * dt; w.rotation.y += dt * .3; }
  },
  siteAt(pos, pad = 0) { for (const s of this.sites.values()) { const q = s.slot, dx = pos.x - q.x, dz = pos.z - q.z; if (Math.abs(dx * q.cos - dz * q.sin) < q.hw + pad && Math.abs(dx * q.sin + dz * q.cos) < q.hd + pad) return s; } return null; },
};
