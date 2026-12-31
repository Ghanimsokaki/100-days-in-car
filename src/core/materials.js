// Shared PBR materials. One shader patch adds sun-tinted fog, grime, wind and
// "hot" vertex colours (any channel above 1 glows) to every standard material.
import * as THREE from 'three';
import { T } from './textures.js';

export const U = {
  uTime: { value: 0 }, uSunView: { value: new THREE.Vector3(0, 1, 0) }, uFogSun: { value: new THREE.Color(1, .7, .4) },
  uNoise: { value: null }, uWind: { value: 1 }, uGlow: { value: 1 }, uDust: { value: new THREE.Color(.5, .34, .2) },
};

const VERT_PARS = `
varying vec3 vObjP; varying vec3 vObjN; varying vec3 vFogPos; uniform float uTime; uniform float uWind;`;
const FRAG_PARS = `
varying vec3 vObjP; varying vec3 vObjN; varying vec3 vFogPos;
uniform float uTime; uniform vec3 uSunView; uniform vec3 uFogSun; uniform sampler2D uNoise; uniform float uGlow; uniform vec3 uDust;`;

export const FOG_GLSL = `
  float fogD = length(vFogPos);
  float fogF = 1.0 - exp(-pow(fogD * fogDensity * FOG_K, 1.35));
  float fogS = pow(max(dot(vFogPos / max(fogD, .001), uSunView), 0.0), 6.0);
  vec3 fogC = mix(fogColor, uFogSun, fogS * .75);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, min(fogF, FOG_MAX));`;

const f = v => Number(v).toFixed(4);

export function patch(m, o = {}) {
  const { grime = 0, dust = 0, wind = 0, fogK = 1, fogMax = 1, terrain = false, vm = false, blood = 0, road = false } = o;
  const key = [grime, dust, wind, fogK, fogMax, terrain, vm, blood, road].join('|');
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS);
    v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
      vObjP = position; vObjN = normal;
      ${wind ? `
      #ifdef USE_INSTANCING
        vec2 wp = instanceMatrix[3].xz;
      #else
        vec2 wp = vec2(0.0);
      #endif
      float wk = ${f(wind)} * uWind * position.y * position.y;
      transformed.x += (sin(uTime * 1.9 + wp.x * .35 + wp.y * .21) + sin(uTime * 4.7 + wp.y) * .35) * wk;
      transformed.z += cos(uTime * 1.4 + wp.x * .2) * wk * .6;` : ''}`);
    v = v.replace('#include <fog_vertex>', '#include <fog_vertex>\n vFogPos = mvPosition.xyz;');
    if (vm) v = v.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = gl_Position.z * .05 - .95 * gl_Position.w;');
    sh.vertexShader = v;

    let s = sh.fragmentShader.replace('#include <common>', `#include <common>
      #define FOG_K ${f(fogK)}
      #define FOG_MAX ${f(fogMax)}` + FRAG_PARS);
    s = s.replace('#include <color_fragment>', `
      float gm = 0.0;
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        diffuseColor.rgb *= min(vColor.rgb, vec3(1.0));
      #endif
      ${grime || dust || blood ? `
      { vec3 an = abs(vObjN);
        vec2 gp = an.y > .6 ? vObjP.xz : (an.x > an.z ? vObjP.zy : vObjP.xy);
        vec4 g1 = texture2D(uNoise, gp * .21), g2 = texture2D(uNoise, gp.yx * vec2(.07, .55) + .3), g3 = texture2D(uNoise, gp * .83);
        gm = smoothstep(.46, .9, g1.r * .62 + g3.g * .42) * ${f(grime)};
        float st = smoothstep(.52, .82, g2.b) * (1.0 - an.y) * ${f(grime)} * .55;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.42, .33, .26) + vec3(.012, .005, .001), clamp(gm * .85 + st, 0.0, 1.0));
        float du = (smoothstep(1.0, .0, vObjP.y + (g3.r - .5) * .9) * .75 + max(vObjN.y, 0.0) * smoothstep(.42, .7, g1.g) * .5) * ${f(dust)};
        diffuseColor.rgb = mix(diffuseColor.rgb, uDust * (.75 + g3.r * .5), clamp(du, 0.0, .85));
        ${blood ? `float bl = smoothstep(.56, .66, g1.g * .5 + g3.r * .55) * ${f(blood)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .006, .004), bl);` : ''}
      }` : ''}
      ${terrain ? `
      { vec4 a = texture2D(uNoise, vMapUv * .04), b = texture2D(uNoise, vMapUv * .2 + .37), c = texture2D(uNoise, vMapUv * 1.0);
        float slope = 1.0 - smoothstep(.72, .93, vObjN.y);
        float grav = smoothstep(.5, .66, a.r * .55 + b.g * .45);
        vec3 base = diffuseColor.rgb;
        base *= .84 + a.g * .3;
        base = mix(base, base * vec3(.66, .62, .60), grav * .7);
        float band = texture2D(uNoise, vec2(vObjP.y * .09 + a.r * .12, .4)).r;
        vec3 rock = vColor.rgb * mix(vec3(.62, .46, .38), vec3(.98, .78, .64), smoothstep(.35, .65, band)) * (.7 + c.a * .45);
        diffuseColor.rgb = mix(base, rock, slope);
        gm = grav * .3; }` : ''}
      ${road ? `
      { vec4 a = texture2D(uNoise, vMapUv * vec2(.5, .2)), b = texture2D(uNoise, vMapUv * vec2(2.0, 1.0));
        float ed = abs(vMapUv.x - .5) * 2.0;
        diffuseColor.rgb *= .82 + a.r * .42;
        float tr = smoothstep(.10, .0, abs(abs(ed - .5) - .17)) * .22; diffuseColor.rgb *= 1.0 - tr;
        float sandy = smoothstep(.62, 1.0, ed + (b.r - .5) * .55 + (a.g - .5) * .5) * .95 + smoothstep(.56, .8, a.g * .6 + b.r * .4) * .2;
        float aw = fwidth(vMapUv.x) + .001, wear = smoothstep(.34, .52, b.g * .6 + a.r * .5);
        float cl = 1.0 - smoothstep(.0075, .0075 + aw, abs(vMapUv.x - .5)); cl *= smoothstep(.0, .02, fract(vMapUv.y * 1.2)) * (1.0 - smoothstep(.42, .44, fract(vMapUv.y * 1.2)));
        float el = 1.0 - smoothstep(.006, .006 + aw, abs(ed * .5 - .435));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .40, .07), cl * wear * .9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .60, .54), el * wear * .8);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDust * (.8 + b.g * .4), clamp(sandy, 0.0, 1.0)); gm = -tr; }` : ''}`);
    s = s.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + gm * .4, .04, 1.0);');
    s = s.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - clamp(gm, 0.0, 1.0) * .8;');
    s = s.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        totalEmissiveRadiance += max(vColor.rgb - 1.0, vec3(0.0)) * uGlow;
      #endif`);
    s = s.replace('#include <fog_fragment>', `#ifdef USE_FOG\n${FOG_GLSL}\n#endif`);
    sh.fragmentShader = s;
  };
  return m;
}

export function mat(p = {}, o = {}) {
  const C = p.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return patch(new C({ vertexColors: true, roughness: .9, metalness: 0, ...p }), o);
}

// Registry. `tile` is metres per texture repeat, used by the geometry builder.
export const M = {};
export const TILE = { wood: 1, siding: 1.6, corr: 2, plate: 1.5, plaster: 3, block: 1.6, tile: 1.6, roof: 2, cloth: 1, conc: 4, bark: 1.4 };
export function initMaterials() {
  U.uNoise.value = T.noise;
  const n = v => new THREE.Vector2(v, v);
  M.terrain = mat({ ...T.sand, roughness: .97, normalScale: n(1.1) }, { terrain: true });
  M.road = mat({ ...T.asphalt, roughness: .88, normalScale: n(.42), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, { road: true });
  M.wood = mat({ ...T.wood, roughness: .88, normalScale: n(1.1) }, { grime: .4, dust: .35 });
  M.deck = mat({ ...T.wood, roughness: .82, normalScale: n(1.2) }, { grime: .35 });
  M.siding = mat({ ...T.siding, roughness: .85, normalScale: n(1) }, { grime: .42, dust: .7 });
  M.corr = mat({ ...T.corr, roughness: .5, metalness: .65, normalScale: n(1.2) }, { grime: 1.1, dust: .5 });
  M.plate = mat({ ...T.plate, roughness: .45, metalness: .75, normalScale: n(.7) }, { grime: .8, dust: .3 });
  M.plaster = mat({ ...T.plaster, roughness: .95, normalScale: n(.9) }, { grime: .7, dust: .9 });
  M.block = mat({ ...T.block, roughness: .93, normalScale: n(1) }, { grime: .65, dust: .7 });
  M.tile = mat({ ...T.tile, roughness: .4, normalScale: n(.6) }, { grime: .8, dust: .4 });
  M.roof = mat({ ...T.roof, roughness: .95, normalScale: n(1) }, { grime: .6 });
  M.cloth = mat({ ...T.cloth, roughness: .97, normalScale: n(.8), side: THREE.DoubleSide }, { grime: .5, dust: .3 });
  M.conc = mat({ ...T.plaster, roughness: .92, normalScale: n(.7) }, { grime: .6, dust: .4 });
  M.paint = mat({ roughness: .55, metalness: .1 }, { grime: .7, dust: .4 });
  M.clean = mat({ roughness: .6 }, {});
  M.metal = mat({ roughness: .38, metalness: .9 }, { grime: .55 });
  M.chrome = mat({ roughness: .14, metalness: 1 }, { grime: .35, dust: .15 });
  M.rubber = mat({ roughness: .92 }, { dust: .5 });
  M.glass = mat({ roughness: .06, metalness: .1, transparent: true, opacity: .34, envMapIntensity: 1.6, depthWrite: false }, { dust: .5 });
  M.car = mat({ roughness: .42, metalness: .28, clearcoat: .7, clearcoatRoughness: .22 }, { grime: .75, dust: .8 });
  M.panel = mat({ ...T.wood, roughness: .46, normalScale: n(.5) }, { grime: .7, dust: .5 });
  M.skin = mat({ ...T.cloth, roughness: .82, normalScale: n(.55) }, { grime: .35, blood: .75 });
  M.folk = mat({ ...T.cloth, roughness: .85, normalScale: n(.5) }, { grime: .3 });
  M.alien = mat({ roughness: .38 }, { grime: .25 });
  M.rock = mat({ ...T.plaster, roughness: .95, normalScale: n(2) }, { grime: .5 });
  M.plant = mat({ roughness: .8, side: THREE.DoubleSide }, { wind: .05 });
  M.grass = mat({ roughness: .9, side: THREE.DoubleSide }, { wind: .35 });
  M.cactus = mat({ roughness: .75 }, { grime: .3 });
  M.gun = mat({ roughness: .34, metalness: .85 }, { grime: .35, vm: true });
  M.gunwood = mat({ ...T.wood, roughness: .5, normalScale: n(.5) }, { grime: .3, vm: true });
  M.arm = mat({ ...T.cloth, roughness: .85, normalScale: n(.8) }, { grime: .4, vm: true });
  M.item = mat({ roughness: .55, metalness: .12 }, { grime: .22 });
  M.itemHi = mat({ roughness: .5, metalness: .12, emissive: 0xffd890, emissiveIntensity: .32 }, { grime: .2 });
  M.ghostOk = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: .42, depthWrite: false, fog: false });
  M.ghostNo = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: .42, depthWrite: false, fog: false });
  for (const k in M) M[k].name = k;
  return M;
}
