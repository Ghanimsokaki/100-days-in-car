// Sky dome, sun/moon light, fog colours, reflections, storm wall and distant mesas.
import * as THREE from 'three';
import { G, DAY_PART } from '../core/state.js';
import { U, mat } from '../core/materials.js';
import { T } from '../core/textures.js';
import { clamp, lerp, smooth, rng, fbm, noise, ridge } from '../core/util.js';
import { biomeAt, roadX, roadY, lateral, roadYaw } from './path.js';

const c = h => new THREE.Color(h);
const KEY = {
  night: { zen: c(0x03060f), hor: c(0x142036), sun: c(0x8fb0e8), fog: c(0x0f1826), glow: c(0x1a2a44) },
  dusk: { zen: c(0x27406f), hor: c(0xf0874a), sun: c(0xff8a3e), fog: c(0xb86b4a), glow: c(0xffa050) },
  day: { zen: c(0x2a68ad), hor: c(0xd8cdb4), sun: c(0xfff0d8), fog: c(0xcdbd9f), glow: c(0xffe6b8) },
};
const mix3 = (o, k, n, d, y) => o.copy(KEY.night[k]).lerp(KEY.dusk[k], n).lerp(KEY.day[k], d);

export const sky = {
  sunDir: new THREE.Vector3(0, 1, 0), lightDir: new THREE.Vector3(0, 1, 0), elev: 1, day: 1, dusk: 0, envT: 0, flash: 0,
  init(scene, renderer) {
    this.scene = scene;
    this.u = {
      uZen: { value: c(0) }, uHor: { value: c(0) }, uSunC: { value: c(0) }, uGlowC: { value: c(0) }, uGround: { value: c(0) }, uSun: { value: this.sunDir }, uMoon: { value: new THREE.Vector3() },
      uNight: { value: 0 }, uTime: { value: 0 }, uNoise: { value: T.noise }, uBlood: { value: 0 }, uCloud: { value: .5 }, uStorm: { value: 0 }, uScroll: { value: 0 }, uFlash: { value: 0 },
    };
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `
      varying vec3 vD; uniform vec3 uZen, uHor, uSunC, uGlowC, uGround, uSun, uMoon; uniform float uNight, uTime, uBlood, uCloud, uStorm, uScroll, uFlash; uniform sampler2D uNoise;
      float h3(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.0), sd = max(dot(d, uSun), 0.0);
        float hz = pow(1.0 - y, 5.0), hz2 = pow(1.0 - y, 16.0);
        vec3 col = mix(uZen, uHor, clamp(hz * .85 + hz2 * .3, 0.0, 1.0));
        float az = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), 0.0);
        col += uGlowC * (pow(sd, 6.0) * .32 + pow(sd, 48.0) * .6) * (1.0 - uNight) + uGlowC * hz2 * az * az * .28 * (1.0 - uNight);
        // stars and milky way
        if (uNight > .02 && d.y > 0.0) {
          vec3 q = d * 190.0, id = floor(q); float s = h3(id * .013 + .1);
          float st = smoothstep(.9925, 1.0, s) * smoothstep(.55, .0, length(fract(q) - .5));
          st *= .6 + .4 * sin(uTime * (2.0 + s * 6.0) + s * 900.0);
          vec3 bandN = normalize(vec3(.5, .45, -.74)); float mw = exp(-pow(dot(d, bandN) * 3.4, 2.0));
          float n = texture2D(uNoise, d.xz * .7 + d.y * .3).r, n2 = texture2D(uNoise, d.xy * 1.7).g;
          vec3 mwc = mix(vec3(.10, .12, .22), vec3(.32, .23, .20), n2) * mw * smoothstep(.3, .8, n) * .5;
          col += (vec3(1.0, .95, .9) * st * 3.4 * (1.0 + mw) + mwc) * uNight * smoothstep(0.0, .22, d.y) * (1.0 - uBlood * .6);
          float md = dot(d, uMoon);
          float disc = smoothstep(.99925, .9994, md);
          vec3 mc = mix(vec3(.95, .97, 1.0), vec3(1.0, .22, .10), uBlood);
          float cr = texture2D(uNoise, (d.xy - uMoon.xy) * 9.0 + .3).r;
          col += mc * (disc * (1.0 + cr * 1.6) * 1.8 + pow(max(md, 0.0), 350.0) * .35 + pow(max(md, 0.0), 24.0) * (.06 + uBlood * .25)) * uNight;
        }
        // sun disc
        col += uSunC * smoothstep(.99955, .9998, sd) * 26.0 * (1.0 - uNight) * step(-.02, d.y);
        // clouds on a plane
        if (d.y > .015) {
          vec2 p = d.xz / (d.y + .09); p.y += uScroll; float t = uTime * .004;
          float a = texture2D(uNoise, p * .055 + t).r, b = texture2D(uNoise, p * .17 - t * 1.6).r, e = texture2D(uNoise, p * vec2(.03, .11) + t * .5).g;
          float den = smoothstep(.60 - uCloud * .22, .92 - uCloud * .15, a * .68 + b * .36), cir = smoothstep(.45, .85, e) * .3;
          float lit = smoothstep(.75, .35, a) * .6 + .4;
          vec3 cc = mix(uHor * 1.05, uSunC, .35) * lit + uGlowC * pow(sd, 5.0) * 1.3; cc = mix(cc, uHor * .25 + vec3(.004, .007, .012), uNight * .85);
          float f = smoothstep(.015, .16, d.y);
          col = mix(col, cc, den * f * .8); col = mix(col, cc * 1.1, cir * f * (1.0 - den));
        }
        col = mix(col, col * vec3(1.6, .35, .22) + vec3(.05, .003, 0.0) * hz, uBlood * uNight);
        col = mix(uGround, col, smoothstep(-.06, .004, d.y));
        col = mix(col, uHor * .8, uStorm * .85);
        col += vec3(.7, .8, 1.0) * uFlash * (.25 + hz);
        gl_FragColor = vec4(col, 1.0);
      }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.near = 1; sc.far = 260; this.setShadow(2048, 46);
    this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .045;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x806040, .6);
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, .0012);
    this.pm = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene(); const d2 = new THREE.Mesh(this.dome.geometry, new THREE.ShaderMaterial({ ...{ side: THREE.BackSide, depthWrite: false, uniforms: this.u, fragmentShader: this.mat.fragmentShader, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 10.0, 1.0); }' } })); this.envScene.add(d2);
    this.mesas(scene); this.stormWall(scene);
  },
  setShadow(size, ext) {
    const s = this.sun.shadow, cam = s.camera; this.ext = ext; this.size = size;
    cam.left = cam.bottom = -ext; cam.right = cam.top = ext; cam.updateProjectionMatrix();
    if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
  },
  mesas(scene) {
    // Flat-topped buttes with strata, scattered along the horizon and recycled as you drive.
    this.mesaMat = mat({ ...T.plaster, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) }, { fogK: .27, fogMax: .93, grime: .3 });
    const geos = [];
    for (let k = 0; k < 4; k++) {
      const r = rng(k * 31 + 5), S = 44, RY = 13, pos = [], col = [], uv = [], idx = [], H = r.range(90, 210), W = r.range(120, 250), A = r.range(.45, .8);
      for (let j = 0; j <= RY; j++) for (let i = 0; i <= S; i++) {
        const a = i / S * Math.PI * 2, v = j / RY, n = fbm(Math.cos(a) * 2 + k * 9, Math.sin(a) * 2, 4) * .55, fl = Math.abs(noise(a * 6, k * 3)) * .12;
        const prof = v < .42 ? lerp(1.55, 1.02, Math.pow(v / .42, .7)) : v < .97 ? 1 - Math.floor((v - .42) * 9) * .014 : .55;
        const R0 = W * (1 + n + fl) * prof, y = v >= .97 ? H * (1 + noise(a * 2, k) * .03) : H * v;
        pos.push(Math.cos(a) * R0, y - 14, Math.sin(a) * R0 * A); uv.push(i / S * 22, v * 9);
        const b = .62 + .38 * smooth(-.4, .5, noise(v * 26 + n * 1.2, k * 5)); col.push(b, b * (.9 + v * .06), b * (.84 + v * .06));
      }
      for (let j = 0; j < RY; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, d = a + S + 1; idx.push(a, d, b, b, d, d + 1); }
      const top = pos.length / 3; pos.push(0, H - 12, 0); uv.push(0, 0); col.push(1, .95, .9); for (let i = 0; i < S; i++) idx.push(top, RY * (S + 1) + i + 1, RY * (S + 1) + i);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); geos.push(g);
    }
    this.mesh = [];
    for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(geos[i % 4], this.mesaMat); m.matrixAutoUpdate = true; this.mesh.push(m); scene.add(m); }
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(5200, 40), mat({ roughness: 1, vertexColors: false }, { fogK: .8 })); this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = false; scene.add(this.ground);
  },
  placeMesas(s) {
    const GAP = 420, first = Math.floor((s - 1600) / GAP);
    for (let n = 0; n < this.mesh.length; n++) {
      const k = first + n, m = this.mesh[((k % this.mesh.length) + this.mesh.length) % this.mesh.length]; if (m.userData.k === k) continue; m.userData.k = k;
      const r = rng(k * 77 + 13), side = k & 1 ? 1 : -1, sc = r.range(.55, 1.5), ms = k * GAP + r.range(-160, 160);
      m.position.set(roadX(ms) + side * (560 + r.range(80, 900) + 260 * sc), roadY(ms) - 6, -ms); m.rotation.y = r.range(0, 6.28); m.scale.set(sc, sc * r.range(.6, 1.1), sc);
    }
  },
  stormWall(scene) {
    this.stormU = { uTime: U.uTime, uNoise: { value: T.noise }, uCol: { value: c(0x8a5a35) }, uLit: { value: c(0xffb070) }, uFlash: { value: 0 }, uAlpha: { value: 1 } };
    const g = new THREE.CylinderGeometry(900, 900, 330, 64, 12, true, Math.PI * .5 - 1.25, 2.5), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.stormU,
      vertexShader: 'varying vec2 vUv; uniform float uTime; void main(){ vUv = uv; vec3 p = position; p.xz *= 1.0 + sin(uv.y * 5.0 + uTime * .3) * .02 + (1.0 - uv.y) * .06; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime, uFlash, uAlpha; uniform vec3 uCol, uLit;
      void main(){ vec2 p = vUv * vec2(7.0, 1.5); float t = uTime * .02;
        float a = texture2D(uNoise, p * .33 + vec2(t, -t * 1.4)).r, b = texture2D(uNoise, p * .9 + vec2(-t * 1.6, -t * 2.2) + a * .25).r, e = texture2D(uNoise, p * 2.1 + vec2(t * 2.0, -t * 3.0)).g;
        float n = a * .55 + b * .35 + e * .15; float al = smoothstep(1.0, .8, vUv.y + (n - .5) * .7) * smoothstep(0.0, .12, vUv.x) * smoothstep(1.0, .88, vUv.x);
        float sh = smoothstep(.3, .78, b * .5 + a * .4 + e * .12 + vUv.y * .14 - .04); vec3 c = mix(uCol * .5, uLit, sh * .7); c = mix(c * .7, c, smoothstep(0.0, .35, vUv.y));
        c += vec3(.7, .8, 1.0) * uFlash * smoothstep(.55, .75, a) * 3.0;
        gl_FragColor = vec4(c, al * uAlpha); }` });
    this.wall = [0, 1].map(i => { const w = new THREE.Mesh(g, m); w.frustumCulled = false; w.renderOrder = 1; w.scale.setScalar(1 - i * .09); scene.add(w); return w; });
  },
  /** clock 0..1 -> sun angle; call every frame. */
  update(dt, cam, focus) {
    const k = G.clock, u = this.u, day = k < DAY_PART, a = day ? k / DAY_PART * Math.PI : Math.PI + (k - DAY_PART) / (1 - DAY_PART) * Math.PI;
    const ce = Math.cos(a), se = Math.sin(a);
    this.sunDir.set(ce * .42 + se * .34, se, ce * .95).normalize(); this.elev = this.sunDir.y;
    const ma = clamp((k - DAY_PART) / (1 - DAY_PART), 0, 1) * Math.PI, moon = u.uMoon.value.set(-Math.cos(ma) * .5 - .25, Math.sin(ma) * .62 + .16, -.85).normalize();
    const dusk = smooth(-.2, .05, this.elev), dayK = smooth(.03, .34, this.elev), night = 1 - smooth(-.16, .08, this.elev);
    this.day = dayK; this.dusk = dusk * (1 - dayK); G.night = night;
    const s = -focus.z, B = biomeAt(s), bl = G.blood * night;
    mix3(u.uZen.value, 'zen', dusk, dayK); mix3(u.uHor.value, 'hor', dusk, dayK); mix3(u.uSunC.value, 'sun', dusk, dayK); mix3(u.uGlowC.value, 'glow', dusk, dayK);
    u.uHor.value.lerp(tc.copy(B.haze).multiplyScalar(dayK), dayK * .55);
    u.uNight.value = night; u.uTime.value += dt; u.uBlood.value = G.blood; u.uCloud.value = .5 + Math.sin(G.day * 1.7) * .35; u.uScroll.value = focus.z * .0002; u.uStorm.value = G.storm;
    this.flash *= Math.exp(-dt * 7); if (G.stormDist < 700 && Math.random() < dt * .25) this.flash = 1; u.uFlash.value = this.flash * (G.storm * .8 + .06); this.stormU.uFlash.value = this.flash;
    const fog = this.scene.fog;
    mix3(fog.color, 'fog', dusk, dayK).lerp(tc.copy(B.haze).multiplyScalar(.82), dayK * .7); if (bl) fog.color.lerp(tc.set(0x3a0d08), bl * .75);
    fog.color.lerp(tc.copy(B.dust).multiplyScalar(.12 + dayK * .5 + this.dusk * .3), G.storm * .9);
    fog.density = lerp(lerp(.00105, .0022, night), .034, G.storm * G.storm) * (B.i === 4 ? 1.4 : B.i === 2 ? 1.25 : 1);
    U.uFogSun.value.copy(u.uGlowC.value).multiplyScalar(lerp(.12, .95, 1 - night)); U.uDust.value.copy(B.dust).multiplyScalar(.8);
    u.uGround.value.copy(B.ground).multiplyScalar(.03 + dayK * .4 + this.dusk * .18);
    // key light: sun by day, moon by night
    const useMoon = this.elev < -.03; this.lightDir.copy(useMoon ? moon : this.sunDir); if (!useMoon) { this.lightDir.y = Math.max(this.lightDir.y, .07); this.lightDir.normalize(); }
    this.sun.color.copy(useMoon ? tc.set(bl > .3 ? 0xff5a3a : 0x86a8e6) : u.uSunC.value);
    const edge = useMoon ? smooth(-.03, -.2, this.elev) : smooth(-.03, .1, this.elev);
    this.sun.intensity = (useMoon ? .62 + bl * .3 : lerp(2.6, 3.9, dayK)) * edge * (1 - G.storm * .85);
    this.hemi.color.copy(u.uZen.value).lerp(u.uHor.value, .55); this.hemi.groundColor.copy(B.ground).multiplyScalar(.55); this.hemi.intensity = lerp(1.1, .55, dayK) + this.flash * 1.5;
    this.scene.environmentIntensity = lerp(1.5, .62, dayK);
    // texel-snapped shadow frustum
    const f = tv.set(focus.x, focus.y, focus.z), texel = this.ext * 2 / this.size;
    const L = this.lightDir, rt = tr.set(0, 1, 0).cross(L).normalize(), up = tu.copy(L).cross(rt), dx = f.dot(rt), dy = f.dot(up);
    f.addScaledVector(rt, Math.round(dx / texel) * texel - dx).addScaledVector(up, Math.round(dy / texel) * texel - dy);
    this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(L, 130); this.sun.target.updateMatrixWorld();
    this.dome.position.copy(cam.position); this.placeMesas(s); this.ground.position.set(focus.x, roadY(s) - 5.5, focus.z); this.ground.material.color.copy(B.ground).multiplyScalar(.8); this.mesaMat.color.copy(B.rock).lerp(tc.set(0xffffff), .12);
    // storm wall
    const ws = -G.camera.position.z - G.stormDist; for (let i = 0; i < 2; i++) { const w = this.wall[i]; w.position.set(roadX(ws), roadY(ws) + 120 - i * 14, -ws + 900 - 60 + i * 40); w.rotation.y = Math.PI / 2; w.visible = G.stormDist < 3200 && G.stormOn !== false; }
    this.stormU.uCol.value.copy(B.dust).multiplyScalar(.06 + dayK * .5 + this.dusk * .3); this.stormU.uLit.value.copy(B.dust).multiplyScalar(.1 + dayK * 1.0).lerp(u.uGlowC.value, .35 * (1 - night)); this.stormU.uAlpha.value = smooth(3200, 2400, G.stormDist) * (1 - smooth(120, -40, G.stormDist) * .9);
    U.uTime.value += dt; U.uGlow.value = lerp(.35, 1.15, Math.max(night, this.dusk * .8)) ;
    this.envT -= dt; if (this.envT <= 0 && G.renderer) { this.envT = 2.6; const old = this.env; this.env = this.pm.fromScene(this.envScene, .02, .1, 100); this.scene.environment = this.env.texture; old?.dispose(); }
  },
  /** Screen-space sun for light shafts. */
  sunScreen(cam, out) {
    const d = this.elev > -.05 ? this.sunDir : this.u.uMoon.value; tv.copy(cam.position).addScaledVector(d, 1000).project(cam);
    const facing = d.dot(cam.getWorldDirection(tr)); const off = Math.max(Math.abs(tv.x), Math.abs(tv.y));
    return out.set(tv.x * .5 + .5, tv.y * .5 + .5, facing > 0 ? smooth(1.9, .9, off) * (1 - G.storm) : 0);
  },
};
const tc = new THREE.Color(), tv = new THREE.Vector3(), tr = new THREE.Vector3(), tu = new THREE.Vector3();
