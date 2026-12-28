// HDR pipeline: scene (MSAA) -> ambient occlusion -> sun shafts -> bloom -> filmic grade.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pass = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });

export class Post {
  constructor(r) {
    this.r = r;
    this.ao = pass(`
      uniform sampler2D tDepth; uniform vec2 uRes; uniform vec4 uP; uniform vec2 uNF; uniform float uRad;
      float lz(vec2 u){ float d = texture2D(tDepth, u).x; return uNF.x * uNF.y / ((uNF.y - uNF.x) * d - uNF.y); }
      vec3 vp(vec2 u){ float z = lz(u); return vec3((u * 2.0 - 1.0) * uP.xy * -z, z); }
      void main(){
        float raw = texture2D(tDepth, vUv).x;
        if (raw > .99999 || raw < .06) { gl_FragColor = vec4(1.0); return; }
        vec3 p = vp(vUv); vec2 px = 1.0 / uRes;
        vec3 r = vp(vUv + vec2(px.x, 0.0)) - p, l = p - vp(vUv - vec2(px.x, 0.0)), t = vp(vUv + vec2(0.0, px.y)) - p, b = p - vp(vUv - vec2(0.0, px.y));
        vec3 dx = abs(r.z) < abs(l.z) ? r : l, dy = abs(t.z) < abs(b.z) ? t : b;
        vec3 n = normalize(cross(dx, dy));
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        float rad = uRad, sr = clamp(rad / (-p.z * uP.y) * .5, .003, .16), o = 0.0;
        for (int i = 0; i < 12; i++) {
          float a = (float(i) + ign) * 2.39996, q = sqrt((float(i) + ign) / 12.0) * sr;
          vec3 s = vp(vUv + vec2(cos(a) * uRes.y / uRes.x, sin(a)) * q) - p; float d = length(s);
          o += max(dot(n, s / max(d, .0001)) - .06 - .0015 * -p.z / max(d, .02), 0.0) * smoothstep(rad * 1.6, 0.0, d);
        }
        float ao = 1.0 - o / 12.0 * 2.5; ao = mix(clamp(ao, 0.0, 1.0), 1.0, smoothstep(60.0, 130.0, -p.z));
        gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
      }`, { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() }, uRad: { value: 1.1 } });
    this.aoBlur = pass(`
      uniform sampler2D tAO, tDepth; uniform vec2 uRes; uniform vec2 uNF;
      float lz(float d){ return uNF.x * uNF.y / (uNF.y - (uNF.y - uNF.x) * d); }
      void main(){ float z = lz(texture2D(tDepth, vUv).x), s = 0.0, w = 0.0;
        for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 u = vUv + (vec2(x, y) + .5) / uRes; float k = 1.0 / (.02 + abs(lz(texture2D(tDepth, u).x) - z) / z * 12.0); s += texture2D(tAO, u).r * k; w += k; }
        gl_FragColor = vec4(s / w); }`, { tAO: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } });
    this.shaft = pass(`
      uniform sampler2D tDepth; uniform vec3 uSun; uniform float uAsp;
      void main(){
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        vec2 d = (uSun.xy - vUv) / 28.0 * .9, u = vUv + d * ign; float a = 0.0, w = 1.0;
        for (int i = 0; i < 28; i++) { vec2 q = (u - uSun.xy) * vec2(uAsp, 1.0); a += step(.99999, texture2D(tDepth, clamp(u, .001, .999)).x) * w * exp(-dot(q, q) * 9.0); u += d; w *= .955; }
        gl_FragColor = vec4(a / 28.0 * uSun.z); }`, { tDepth: { value: null }, uSun: { value: new THREE.Vector3() }, uAsp: { value: 1 } });
    this.down = pass(`
      uniform sampler2D t; uniform vec2 px; uniform float th;
      vec3 s(vec2 o){ vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); if (th > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th * .6, th * 1.7, l); } return c; }
      void main(){ vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)); gl_FragColor = vec4(c / 8.0, 1.0); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = pass(`
      uniform sampler2D t; uniform vec2 px; uniform float k;
      vec3 s(float x, float y){ return texture2D(t, vUv + vec2(x, y) * px).rgb; }
      void main(){ vec3 c = s(-2.,0.) + s(2.,0.) + s(0.,2.) + s(0.,-2.) + 2. * (s(-1.,1.) + s(1.,1.) + s(1.,-1.) + s(-1.,-1.)); gl_FragColor = vec4(c / 12.0 * k, 1.0); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = pass(`
      uniform sampler2D tC, tAO, tB, tS, tDepth; uniform vec3 uShaft, uTint, uLift; uniform float uExp, uBloom, uTime, uHurt, uSpeed, uHeat, uSat, uVig, uAOon, uFade, uStorm; uniform vec2 uRes;
      vec3 aces(vec3 v){ v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * v; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * (a / b), 0.0, 1.0); }
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec2 u = vUv, c = u - .5; float r2 = dot(c, c);
        float dep = texture2D(tDepth, u).x;
        if (uHeat > 0.0) { float far = smoothstep(.9965, .9998, dep) * smoothstep(.16, .0, abs(u.y - .5)) * uHeat; u.x += sin(u.y * 240.0 + uTime * 7.0) * .00045 * far; u.y += sin(u.x * 90.0 + uTime * 5.0) * .0004 * far; }
        vec3 col;
        float ca = .0009 + uHurt * .006 + uSpeed * .0012;
        vec2 o = c * r2 * ca * 8.0;
        col = vec3(texture2D(tC, u + o).r, texture2D(tC, u).g, texture2D(tC, u - o).b);
        if (uSpeed > .01) { vec3 s = col; float k = uSpeed * smoothstep(.08, .42, r2); for (int i = 1; i < 6; i++) s += texture2D(tC, u - c * float(i) * .011 * k).rgb; col = s / 6.0; }
        if (uAOon > 0.0) { float ao = texture2D(tAO, vUv).r; float l = dot(col, vec3(.3, .6, .1)); col *= mix(vec3(ao), vec3(1.0), clamp(l * .35, 0.0, .6)); }
        col += texture2D(tB, u).rgb * uBloom;
        col += uShaft * texture2D(tS, u).r;
        col *= uExp;
        col = aces(col);
        float l = dot(col, vec3(.2126, .7152, .0722));
        col = mix(vec3(l), col, uSat) * uTint + uLift * (1.0 - l) * (1.0 - l);
        col = mix(col, col * col * (3.0 - 2.0 * col), .22);
        col *= 1.0 - uVig * smoothstep(.12, .62, r2);
        col = mix(col, vec3(.42, .015, .0) * (l + .1), uHurt * smoothstep(.06, .42, r2) * .9);
        col = pow(max(col, 0.0), vec3(1.0 / 2.2));
        col += (h(gl_FragCoord.xy + fract(uTime) * 91.0) - .5) * .022;
        gl_FragColor = vec4(col * uFade, 1.0);
      }`, { tC: { value: null }, tAO: { value: null }, tB: { value: null }, tS: { value: null }, tDepth: { value: null }, uShaft: { value: new THREE.Color() }, uTint: { value: new THREE.Color(1, 1, 1) }, uLift: { value: new THREE.Color(0, 0, 0) }, uExp: { value: 1 }, uBloom: { value: .5 }, uTime: { value: 0 }, uHurt: { value: 0 }, uSpeed: { value: 0 }, uHeat: { value: 0 }, uSat: { value: 1.06 }, uVig: { value: .5 }, uAOon: { value: 1 }, uFade: { value: 1 }, uStorm: { value: 0 }, uRes: { value: new THREE.Vector2() } });
    this.cfg = { samples: 4, ao: true, shafts: true, bloom: 5 };
  }
  setSize(w, h) {
    this.w = w = Math.max(2, w | 0); this.h = h = Math.max(2, h | 0);
    this.dispose();
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.cfg.samples, depthTexture: dt, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const f = (d, o = hf) => new THREE.WebGLRenderTarget(Math.max(1, w / d | 0), Math.max(1, h / d | 0), o);
    const by = { ...hf, type: THREE.UnsignedByteType };
    this.rtAO = f(2, by); this.rtAO2 = f(2, by); this.rtS = f(4, by);
    this.mips = Array.from({ length: this.cfg.bloom }, (_, i) => f(2 ** (i + 1)));
  }
  dispose() { for (const t of [this.rt, this.rtAO, this.rtAO2, this.rtS, ...(this.mips || [])]) t?.dispose(); this.rt?.depthTexture?.dispose(); }
  blit(m, target) { quad.material = m; this.r.setRenderTarget(target); this.r.render(quad, cam); }
  render(scene, camera, fx) {
    const r = this.r, { ao, aoBlur, shaft, down, up, final } = this, rt = this.rt;
    r.setRenderTarget(rt); r.clear(); r.render(scene, camera);
    const ac = r.autoClear; r.autoClear = false;
    const ty = Math.tan(camera.fov * Math.PI / 360), D = rt.depthTexture;
    if (this.cfg.ao) {
      const u = ao.uniforms; u.tDepth.value = D; u.uRes.value.set(this.rtAO.width, this.rtAO.height); u.uP.value.set(ty * camera.aspect, ty, 0, 0); u.uNF.value.set(camera.near, camera.far);
      this.blit(ao, this.rtAO);
      const b = aoBlur.uniforms; b.tAO.value = this.rtAO.texture; b.tDepth.value = D; b.uRes.value.copy(u.uRes.value); b.uNF.value.copy(u.uNF.value);
      this.blit(aoBlur, this.rtAO2);
    }
    const sh = this.cfg.shafts && fx.sun.z > .01;
    if (sh) { shaft.uniforms.tDepth.value = D; shaft.uniforms.uSun.value.copy(fx.sun); shaft.uniforms.uAsp.value = camera.aspect; this.blit(shaft, this.rtS); }
    let src = rt.texture;
    this.mips.forEach((m, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / m.width, 1 / m.height).multiplyScalar(.75); down.uniforms.th.value = i ? 0 : fx.threshold; this.blit(down, m); src = m.texture; });
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; up.uniforms.t.value = m.texture; up.uniforms.px.value.set(1 / m.width, 1 / m.height); up.uniforms.k.value = .85; this.blit(up, this.mips[i - 1]); }
    const u = final.uniforms;
    u.tC.value = rt.texture; u.tAO.value = this.rtAO2.texture; u.tB.value = this.mips[0].texture; u.tS.value = this.rtS.texture; u.tDepth.value = D; u.uAOon.value = this.cfg.ao ? 1 : 0;
    u.uShaft.value.copy(fx.shaft).multiplyScalar(sh ? 1 : 0); u.uTint.value.copy(fx.tint); u.uLift.value.copy(fx.lift); u.uExp.value = fx.exposure; u.uBloom.value = fx.bloom; u.uTime.value = fx.time; u.uHurt.value = fx.hurt; u.uSpeed.value = fx.speed; u.uHeat.value = fx.heat; u.uSat.value = fx.sat; u.uVig.value = fx.vig; u.uFade.value = fx.fade;
    this.blit(final, null);
    r.autoClear = ac;
  }
}
