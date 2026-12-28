// Pooled effects: lit smoke/dust, additive sparks and fire, tumbling debris and bullet tracers.
import * as THREE from 'three';
import { T } from './textures.js';
import { G } from './state.js';
import { M, FOG_GLSL, U } from './materials.js';
import { R, clamp, lerp } from './util.js';
import { height } from '../world/path.js';

class Sprites {
  constructor(max, tex, add) {
    this.max = max; this.n = 0; this.p = Array.from({ length: max }, () => ({ life: 0, t: 1 })); this.cur = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.r = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iC', this.c); g.setAttribute('iR', this.r);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: tex }, uAmb: { value: new THREE.Color(1, 1, 1) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, uSunView: U.uSunView, uFogSun: U.uFogSun }, defines: { FOG_K: '1.0', FOG_MAX: '1.0' },
      vertexShader: `attribute vec4 iA, iC, iR; varying vec2 vUv; varying vec4 vC; varying vec3 vFogPos;
        void main(){ vUv = uv; vC = iC; vec4 mv = viewMatrix * vec4(iA.xyz, 1.0); float s = sin(iR.x), c = cos(iR.x); vec2 q = position.xy;
          if (iR.y > 0.0) { vec3 v = (viewMatrix * vec4(iR.yzw - 1000.0, 0.0)).xyz; float l = length(v.xy); vec2 d = l > .001 ? v.xy / l : vec2(1.0, 0.0); q = d * q.x * iA.w * (1.0 + length(v) * .06) + vec2(-d.y, d.x) * q.y * iA.w * .35; mv.xy += q; }
          else mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iA.w;
          vC.a *= smoothstep(.15, 1.1, -mv.z); vFogPos = mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uAmb, fogColor, uSunView, uFogSun; uniform float fogDensity; varying vec2 vUv; varying vec4 vC; varying vec3 vFogPos;
        void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * vC.rgb ${add ? '' : '* uAmb'}, t.a * vC.a); if (gl_FragColor.a < .003) discard; ${add ? '' : FOG_GLSL} }` }));
    this.m.frustumCulled = false; this.m.renderOrder = add ? 6 : 5;
  }
  add(o) { const p = this.p[this.cur = (this.cur + 1) % this.max]; Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, life: 1, t: 0, r: R() * 6.28, vr: 0, g: 0, drag: 0, a: 1, c: WHITE, c1: null, fade: .15, st: false, floor: false }, o); p.t = 0; return p; }
  update(dt) {
    const A = this.a.array, C = this.c.array, Q = this.r.array; let n = 0;
    for (const p of this.p) {
      if (p.t >= p.life) continue; p.t += dt; if (p.t >= p.life) continue; const k = p.t / p.life, d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt;
      if (p.floor) { const h = height(p.x, p.z) + .04; if (p.y < h) { p.y = h; p.vy *= -.35; p.vx *= .6; p.vz *= .6; } }
      const i = n * 4, al = p.a * Math.min(1, k / p.fade) * (1 - k) ** (p.pow || 1); A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = lerp(p.s0, p.s1, 1 - (1 - k) ** 2);
      const c = p.c, e = p.c1 || c; C[i] = lerp(c.r, e.r, k); C[i + 1] = lerp(c.g, e.g, k); C[i + 2] = lerp(c.b, e.b, k); C[i + 3] = al; Q[i] = p.r; Q[i + 1] = p.st ? p.vx + 1000 : 0; Q[i + 2] = p.vy + 1000; Q[i + 3] = p.vz + 1000; n++;
    }
    this.m.geometry.instanceCount = n; this.m.visible = n > 0; this.a.needsUpdate = this.c.needsUpdate = this.r.needsUpdate = true;
  }
}
const col = h => new THREE.Color(h), WHITE = col(0xffffff);
export const PC = { dust: col(0xb98d5a), smoke: col(0x5a5450), dark: col(0x1c1917), blood: col(0x4a0a06), goo: col(0x1d6a3a), fire: col(0xffb347).multiplyScalar(5), ember: col(0xff5a18).multiplyScalar(4), spark: col(0xffd890).multiplyScalar(7), plasma: col(0x50ff9a).multiplyScalar(6), steam: col(0xd8d4cc), red: col(0xd8402a), loot: col(0xffd070).multiplyScalar(3) };

export const fx = {
  init(scene) {
    this.sm = new Sprites(620, T.smoke, false); this.gl = new Sprites(420, T.glow, true); this.fl = new Sprites(24, T.flash, true); scene.add(this.sm.m, this.gl.m, this.fl.m);
    this.deb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .8 }), 140); this.deb.frustumCulled = false; this.deb.castShadow = true; this.deb.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(420).fill(1), 3); this.dp = Array.from({ length: 140 }, () => ({ t: 9, life: 0, p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3(.1, .1, .1) })); this.dc = 0; scene.add(this.deb);
    this.tr = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, 1, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.visible = false; m.userData.t = 1; scene.add(m); return m; });
    this.flash = new THREE.PointLight(0xffc070, 0, 22, 2); scene.add(this.flash); this.wisp = 0;
  },
  puff(p, o = {}) { const n = o.n || 1; for (let i = 0; i < n; i++) { const q = o.spread ?? .3; this.sm.add({ x: p.x + (R() - .5) * q, y: p.y + (R() - .5) * q * .6, z: p.z + (R() - .5) * q, vx: (o.vx || 0) + (R() - .5) * (o.j ?? 1), vy: (o.vy ?? .6) + (R() - .5) * (o.j ?? 1) * .5, vz: (o.vz || 0) + (R() - .5) * (o.j ?? 1), s0: (o.s0 ?? .4) * R.range(.7, 1.3), s1: (o.s1 ?? 1.8) * R.range(.7, 1.3), life: (o.life ?? 1.2) * R.range(.7, 1.3), a: o.a ?? .5, c: o.c || PC.dust, c1: o.c1, drag: o.drag ?? 1.4, vr: (R() - .5) * 1.2, g: o.g || 0, fade: o.fade ?? .15 }); } },
  sparks(p, n = 10, c = PC.spark, sp = 6, dir) { for (let i = 0; i < n; i++) this.gl.add({ x: p.x, y: p.y, z: p.z, vx: (R() - .5) * sp + (dir ? dir.x * sp * .6 : 0), vy: R() * sp * .7 + (dir ? dir.y * sp * .6 : 0), vz: (R() - .5) * sp + (dir ? dir.z * sp * .6 : 0), s0: .13, s1: .03, life: R.range(.2, .6), c, g: 12, st: true, fade: .01, floor: true }); },
  blood(p, d, n = 8, c = PC.blood) { this.puff(p, { n: 3, c, s0: .16, s1: .75, life: .45, a: .75, vx: d.x * 2.4, vy: .8, vz: d.z * 2.4, spread: .08, g: 2 }); for (let i = 0; i < n; i++) this.sm.add({ x: p.x, y: p.y, z: p.z, vx: d.x * R.range(1, 5) + (R() - .5) * 2.4, vy: R.range(.5, 3.4), vz: d.z * R.range(1, 5) + (R() - .5) * 2.4, s0: .09, s1: .05, life: R.range(.5, .9), a: .95, c, g: 11, fade: .01, floor: true }); },
  debris(p, c, n = 8, sp = 4, size = .12) { for (let i = 0; i < n; i++) { const k = this.dc = (this.dc + 1) % 140, q = this.dp[k]; q.t = 0; q.life = R.range(2, 4); q.p.copy(p).add(tv.set((R() - .5) * .5, (R() - .5) * .5, (R() - .5) * .5)); q.v.set((R() - .5) * sp, R() * sp * .9, (R() - .5) * sp); q.w.set(R() * 12 - 6, R() * 12 - 6, R() * 12 - 6); q.s.set(size * R.range(.4, 1.4), size * R.range(.2, .6), size * R.range(.5, 2.4)); this.deb.setColorAt(k, tc.set(c).multiplyScalar(R.range(.7, 1.15))); } this.deb.instanceColor.needsUpdate = true; },
  tracer(a, b, c = 0xffd890, w = 1, life = .07) { const m = this.tr.find(q => !q.visible) || this.tr[0], l = a.distanceTo(b); m.visible = true; m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); m.scale.set(w, w, l); m.material.color.set(c).multiplyScalar(4); m.userData.t = 0; m.userData.life = life; },
  muzzle(p, d, s = 1) { this.fl.add({ x: p.x, y: p.y, z: p.z, s0: .5 * s, s1: .75 * s, life: .06, c: PC.fire, fade: .01 }); this.puff(p, { n: 2, c: PC.steam, s0: .08, s1: .6 * s, life: .6, a: .22, vx: d.x * 2, vy: .4, vz: d.z * 2, spread: .02, j: .3 }); this.light(p, 0xffc070, 17 * s); },
  light(p, c, i) { this.flash.position.copy(p); this.flash.color.set(c); this.flash.intensity = Math.max(this.flash.intensity, i); },
  explode(p, s = 1) {
    this.light(tv.copy(p).setY(p.y + 1.2), 0xffa040, 420 * s); this.fl.add({ x: p.x, y: p.y + .8, z: p.z, s0: 4 * s, s1: 8 * s, life: .14, c: PC.fire, fade: .01 });
    for (let i = 0; i < 22; i++) this.gl.add({ x: p.x, y: p.y + .5, z: p.z, vx: (R() - .5) * 13 * s, vy: R() * 9 * s, vz: (R() - .5) * 13 * s, s0: 1.6 * s, s1: 3.4 * s, life: R.range(.25, .6), c: PC.fire, c1: PC.ember, drag: 4, fade: .02 });
    this.puff(p, { n: 26, c: PC.smoke, c1: PC.dark, s0: 1.2 * s, s1: 5.5 * s, life: 2.4, a: .75, vy: 2.6, j: 8 * s, spread: 1, drag: 2.2 }); this.puff(p, { n: 14, c: PC.dust, s0: 1, s1: 6 * s, life: 1.6, a: .55, vy: .4, j: 14 * s, spread: 1.4, drag: 2.6 }); this.sparks(p, 40, PC.spark, 17 * s); this.debris(p, 0x3a322c, 14, 11 * s, .2); G.shake = Math.max(G.shake, clamp(1.6 - p.distanceTo(G.camera.position) / 34) * 1.2 * s);
  },
  fire(p, s = 1, dt = .016) { if (R() < dt * 26) this.gl.add({ x: p.x + (R() - .5) * .3 * s, y: p.y, z: p.z + (R() - .5) * .3 * s, vy: R.range(.7, 1.6) * s, vx: (R() - .5) * .3, vz: (R() - .5) * .3, s0: .46 * s, s1: .1 * s, life: R.range(.35, .75), c: PC.fire, c1: PC.ember, a: .8 }); if (R() < dt * 5) this.gl.add({ x: p.x, y: p.y + .3 * s, z: p.z, vy: R.range(1, 2.4), vx: (R() - .5), vz: (R() - .5), s0: .06, s1: .02, life: R.range(.8, 1.6), c: PC.spark }); if (R() < dt * 6) this.puff(p, { c: PC.smoke, s0: .2 * s, s1: 1.4 * s, life: 2, a: .22, vy: 1.4, j: .3 }); },
  update(dt, cam) {
    const sky = G.sky, amb = this.sm.m.material.uniforms.uAmb.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * .55).add(tc.copy(sky.sun.color).multiplyScalar(sky.sun.intensity * .24)); amb.addScalar(.012);
    const u = this.sm.m.material.uniforms; u.fogColor.value.copy(G.scene.fog.color); u.fogDensity.value = G.scene.fog.density;
    // sand drifting over the road
    this.wisp -= dt; if (this.wisp <= 0 && G.quality !== 'low') { this.wisp = .12 - G.storm * .09; const d = R.range(6, 46), a = R() * 6.28, x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d, w = 1 + G.storm * 5; this.sm.add({ x, y: height(x, z) + .3 + R() * G.storm * 5, z, vx: 3.2 * w, vy: .1, vz: .8, s0: 1.4, s1: 3.6 + G.storm * 3, life: 2.2, a: .10 + G.storm * .28, c: PC.dust, fade: .4 }); }
    this.sm.update(dt); this.gl.update(dt); this.fl.update(dt); this.flash.intensity *= Math.exp(-dt * 16); if (this.flash.intensity < .05) this.flash.intensity = 0;
    let any = false; for (let i = 0; i < 140; i++) { const q = this.dp[i]; if (q.t > q.life + .1) continue; any = true; q.t += dt; q.v.y -= 14 * dt; q.p.addScaledVector(q.v, dt); q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt; const h = height(q.p.x, q.p.z) + .04; if (q.p.y < h) { q.p.y = h; q.v.y *= -.3; q.v.x *= .6; q.v.z *= .6; q.w.multiplyScalar(.5); } const k = q.t > q.life ? 0 : clamp((q.life - q.t) * 3); tm.compose(q.p, tq.setFromEuler(q.r), ts.copy(q.s).multiplyScalar(k)); this.deb.setMatrixAt(i, tm); } this.deb.visible = any; this.deb.instanceMatrix.needsUpdate = any;
    for (const m of this.tr) if (m.visible) { m.userData.t += dt; const k = 1 - m.userData.t / m.userData.life; if (k <= 0) m.visible = false; else m.material.opacity = k; }
  },
};
const tv = new THREE.Vector3(), tc = new THREE.Color(), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), ts = new THREE.Vector3();
