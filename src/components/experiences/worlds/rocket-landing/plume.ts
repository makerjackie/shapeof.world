/**
 * The landing-burn exhaust, ray-marched inside simple bounding meshes.
 *
 * - Main jet: a kerosene flame at sea level. A pale yellow core whose brightness rises and falls
 *   along the axis in the first six metres (shock diamonds, about 1.3 m apart), a yellow-orange
 *   body that stays about 1.3 m across for the first 10 m with a crisp edge, then widens to about
 *   3 m by 25 m and breaks up, with an orange-red, slightly sooty fringe. Clipped at the deck.
 * - Gas-generator exhaust: a thin, dull, smoky orange flame beside the lit nozzle.
 * - Deck fire: when the jet reaches the deck it turns and spreads as a thin glowing disc, about
 *   0.6 x (25 - height) + 3 m across in radius, yellow at the centre, orange at the rim, streaked
 *   outward, with a short splash where the jet lands; it fades within a fraction of a second when
 *   the engine stops.
 * Colours (#FFF1C8 core, #FFC566 to #FF8A2B body, #D9541A fringe; deck #FFC060 to #FF7A1A) and
 * every shape here are 示意, tuned by eye against landing photographs, not computed from a flow
 * solver.
 */

import * as T from 'three'

import { NOISE_GLSL } from './glsl'

const VOLUME_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vCameraLocal;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vLocal = position;
  vCameraLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}
`

const VOLUME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uThrottle;
uniform float uLength;
uniform float uRadius;
uniform float uExitRadius;
uniform float uMode; // 0 main jet, 1 gas generator, 2 wall jet
uniform float uSteps;
uniform vec4 uDeck; // plane in local coords: dot(n, p) + d = 0, n points up (away from the deck)
uniform float uImpinge;
uniform float uSoot;
uniform float uSqueeze;
uniform float uHeight;
varying vec3 vLocal;
varying vec3 vCameraLocal;
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE_GLSL}

// 0 = cool fringe .. 1 = hot core. Linear-light colours after the art colours (#D9541A fringe,
// #FF8A2B to #FFC566 body, #FFF1C8 core), pushed a little toward yellow because the AgX curve
// turns bright saturated orange salmon-pink on screen.
vec3 flameRamp(float t) {
  vec3 fringe = vec3(0.75, 0.16, 0.02);
  vec3 orange = vec3(1.0, 0.36, 0.05);
  vec3 yellow = vec3(1.0, 0.68, 0.2);
  vec3 core = vec3(1.0, 0.92, 0.66);
  vec3 c = mix(fringe, orange, smoothstep(0.0, 0.35, t));
  c = mix(c, yellow, smoothstep(0.35, 0.72, t));
  return mix(c, core, smoothstep(0.72, 1.0, t));
}

// Cylinder along -Y from y = 0 to y = -len (modes 0, 1); or a disc slab 0 < y < len (mode 2).
vec2 bounds(vec3 ro, vec3 rd, float radius, float len, float mode) {
  float a = dot(rd.xz, rd.xz);
  float b = dot(ro.xz, rd.xz);
  float c = dot(ro.xz, ro.xz) - radius * radius;
  float h = b * b - a * c;
  if (h < 0.0 || a < 1e-8) return vec2(1.0, -1.0);
  h = sqrt(h);
  vec2 t = vec2(-b - h, -b + h) / a;
  float y0 = mode > 1.5 ? 0.0 : -len;
  float y1 = mode > 1.5 ? len : 0.0;
  vec2 ty = vec2((y0 - ro.y) / rd.y, (y1 - ro.y) / rd.y);
  if (abs(rd.y) < 1e-6) ty = vec2(-1e9, 1e9);
  vec2 tys = vec2(min(ty.x, ty.y), max(ty.x, ty.y));
  return vec2(max(t.x, tys.x), min(t.y, tys.y));
}

void sampleJet(vec3 p, out vec3 emit, out float absorb) {
  float z = -p.y;
  float len = uLength;
  // Eddies carried downstream fast; small near the exit, growing past about 10 m.
  vec3 q = vec3(p.x * 0.9, p.y * 0.18 + uTime * 11.0, p.z * 0.9);
  vec3 warp = vec3(rlNoise3(q), rlNoise3(q + 17.1), rlNoise3(q + 31.7)) - 0.5;
  float grow = smoothstep(9.0, 22.0, z);
  vec3 pw = p + warp * (0.02 + 0.075 * max(z, 0.0)) * (0.06 + 0.94 * grow);
  float r = length(pw.xz);
  float edgeNoise = rlFbm3(vec3(q.x * 2.2, q.y * 1.3, q.z * 2.2) + 5.0, 3);
  // About 1.3 m across for the first 10 m, then widening to about 3 m at 25 m.
  float R = uExitRadius * 1.02 + 0.017 * min(max(z, 0.0), 10.0) + 0.055 * max(z - 10.0, 0.0);
  R *= 1.0 + 0.2 * uSqueeze;
  float soft = mix(0.12, 0.5, grow);
  float shell = 1.0 - smoothstep(1.0 - soft - 0.3 * grow * edgeNoise, 1.0 + 0.05 * edgeNoise, r / R);
  float cool = exp(-max(z, 0.0) / (0.42 * len));
  // Pale core, its brightness rising and falling along the axis: shock diamonds about 1.3 m apart.
  float coreR = R * mix(0.55, 0.34, smoothstep(0.0, 12.0, z));
  float core = exp(-(r * r) / (coreR * coreR)) * exp(-max(z, 0.0) / 9.0);
  core *= 1.0 + 0.25 * cos(6.2831853 * z / 1.3) * exp(-max(z, 0.0) / 3.2);
  // Yellow-orange body (#FFC566), orange-red only at the fringe and far down, a pale core.
  float rim = smoothstep(0.55, 1.0, r / R);
  float t = clamp(0.4 * shell + 0.4 * shell * cool - 0.25 * rim * shell + 0.9 * core, 0.0, 1.0);
  float density = shell * (0.35 + 0.65 * cool) * (0.8 + 0.4 * edgeNoise) + core * 1.7;
  density *= smoothstep(-0.05, 0.3, z) * smoothstep(len, len * 0.5, z + 3.0 * (edgeNoise - 0.5));
  // Near the deck the jet slows, piles up and brightens before turning.
  float deckDist = dot(uDeck.xyz, p) + uDeck.w;
  density += uImpinge * 1.4 * exp(-max(deckDist, 0.0) / 1.4) * (1.0 - smoothstep(0.3, 1.6, r / R));
  emit = flameRamp(t) * density * 0.24;
  absorb = uSoot * shell * (1.0 - cool) * smoothstep(0.5, 0.8, edgeNoise) * 0.08;
}

void sampleGG(vec3 p, out vec3 emit, out float absorb) {
  float z = max(-p.y, 0.0);
  float r = length(p.xz);
  vec3 q = vec3(p.x, p.y + uTime * 18.0, p.z) * 1.2;
  float turb = rlFbm3(q, 4);
  float width = 0.08 + 0.1 * z;
  float rr = r / (width * (0.7 + 0.7 * turb));
  float body = exp(-rr * rr * 1.6) / (1.0 + (z * z) / (0.09 * uLength * uLength));
  body *= smoothstep(0.0, 0.25, z);
  // Fuel-rich turbine exhaust: a short, dull, smoky flame.
  // Fade to nothing well inside the bounding cylinder, so its edge never shows.
  float inside = 1.0 - smoothstep(uRadius * 0.45, uRadius * 0.9, r);
  emit = flameRamp(0.12 + 0.3 * body) * body * 0.1 * exp(-z / 3.0) * inside;
  absorb = uSoot * exp(-rr * rr * 1.2) * (0.5 + turb) * smoothstep(0.3, 2.0, z) * 0.18 * inside;
}

void sampleWall(vec3 p, out vec3 emit, out float absorb) {
  float r = length(p.xz);
  float y = max(p.y, 0.0);
  float ang = atan(p.z, p.x);
  float reach = 0.6 * max(25.0 - max(uHeight, 0.0), 0.0) + 3.0;
  // Outflow: noise in polar coordinates moving outward.
  vec3 q = vec3(ang * 4.0, y * 0.9, r * 0.5 - uTime * 9.0);
  float turb = rlFbm3(q, 3);
  float streak = rlNoise2(vec2(ang * 22.0, r * 0.08 - uTime * 2.0));
  float thick = 0.45 + 0.05 * r;
  float sheet = exp(-(y * y) / (thick * thick));
  float radial = 1.0 - smoothstep(reach * 0.55, reach, r * (0.85 + 0.3 * turb));
  float centre = exp(-(r * r) / 12.0);
  // A short splash where the jet arrives.
  float column = exp(-(r * r) / 2.6) * exp(-y / 2.2);
  float t = clamp(0.32 + 0.5 * centre + 0.3 * column - 0.3 * smoothstep(0.3, 1.0, r / reach), 0.0, 1.0);
  float dens = sheet * radial * (0.55 + 0.6 * turb) * (0.7 + 0.6 * streak) + column * 1.6 + centre * sheet;
  vec3 rim = vec3(1.0, 0.3, 0.03);
  vec3 hot = vec3(1.0, 0.66, 0.18);
  vec3 col = mix(rim, hot, smoothstep(0.2, 0.75, t));
  col = mix(col, vec3(1.0, 0.82, 0.5), smoothstep(0.85, 1.0, t));
  emit = col * dens * 0.34 * uImpinge;
  absorb = uSoot * sheet * smoothstep(0.4, 0.9, turb) * smoothstep(reach * 0.5, reach * 1.2, r) * 0.16 * uImpinge;
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 ro = vCameraLocal;
  vec3 rd = normalize(vLocal - vCameraLocal);
  vec2 span = bounds(ro, rd, uRadius, uLength, uMode);
  span.x = max(span.x, 0.0);
  // Stop at the deck plane.
  float denom = dot(uDeck.xyz, rd);
  float tDeck = -(dot(uDeck.xyz, ro) + uDeck.w) / denom;
  if (denom < 0.0 && tDeck > 0.0) span.y = min(span.y, tDeck);
  if (denom > 0.0 && tDeck > 0.0) span.x = max(span.x, tDeck);
  if (span.y <= span.x) discard;
  float steps = uSteps;
  float dt = (span.y - span.x) / steps;
  float jitter = rlHash12(gl_FragCoord.xy + fract(uTime * 7.13) * 91.0);
  vec3 color = vec3(0.0);
  float transmittance = 1.0;
  for (int i = 0; i < 64; i++) {
    if (float(i) >= steps) break;
    vec3 p = ro + rd * (span.x + (float(i) + jitter) * dt);
    vec3 emit;
    float absorb;
    if (uMode < 0.5) sampleJet(p, emit, absorb);
    else if (uMode < 1.5) sampleGG(p, emit, absorb);
    else sampleWall(p, emit, absorb);
    float a = 1.0 - exp(-absorb * dt);
    color += transmittance * emit * dt;
    transmittance *= 1.0 - a;
    if (transmittance < 0.02) break;
  }
  color *= uIntensity * uThrottle;
  gl_FragColor = vec4(color, 1.0 - transmittance);
}
`

export type PlumeQuality = 'high' | 'low'

function volumeMaterial(mode: number, steps: number) {
  return new T.ShaderMaterial({
    vertexShader: VOLUME_VERT,
    fragmentShader: VOLUME_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uThrottle: { value: 0 },
      uLength: { value: 30 },
      uRadius: { value: 4 },
      uExitRadius: { value: 0.465 },
      uMode: { value: mode },
      uSteps: { value: steps },
      uDeck: { value: new T.Vector4(0, 1, 0, 1e5) },
      uImpinge: { value: 0 },
      uSoot: { value: 1 },
      uSqueeze: { value: 0 },
      uHeight: { value: 30 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: T.FrontSide,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  })
}

/** Volumes for one lit engine. Attach `jet` and `gg` to the booster frame, `wall` to the ship frame. */
export function buildPlume(quality: PlumeQuality) {
  const high = quality === 'high'
  const jetLength = 54
  const jetRadius = 5.2
  const jetMaterial = volumeMaterial(0, high ? 28 : 16)
  const jet = new T.Mesh(new T.CylinderGeometry(jetRadius, jetRadius, jetLength, 32, 1, false).translate(0, -jetLength / 2, 0), jetMaterial)
  // Drawn after the smoke: the flame shows through it, as it does on camera.
  jet.renderOrder = 7
  jet.frustumCulled = false
  jetMaterial.uniforms.uLength.value = jetLength
  jetMaterial.uniforms.uRadius.value = jetRadius
  const ggLength = 14
  const ggMaterial = volumeMaterial(1, high ? 18 : 10)
  const gg = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, ggLength, 20, 1, false).translate(0, -ggLength / 2, 0), ggMaterial)
  gg.renderOrder = 8
  gg.frustumCulled = false
  ggMaterial.uniforms.uLength.value = ggLength
  ggMaterial.uniforms.uRadius.value = 1.7
  const wallRadius = 21
  const wallHeight = 7
  const wallMaterial = volumeMaterial(2, high ? 18 : 10)
  const wall = new T.Mesh(new T.CylinderGeometry(wallRadius, wallRadius, wallHeight, 48, 1, false).translate(0, wallHeight / 2, 0), wallMaterial)
  wall.renderOrder = 6
  wall.frustumCulled = false
  wallMaterial.uniforms.uLength.value = wallHeight
  wallMaterial.uniforms.uRadius.value = wallRadius
  const materials = [jetMaterial, ggMaterial, wallMaterial]
  return {
    jet,
    gg,
    wall,
    materials,
    jetLength,
    setTime(time: number) {
      for (const m of materials) m.uniforms.uTime.value = time
    },
    dispose() {
      for (const m of [jet, gg, wall]) {
        m.geometry.dispose()
        ;(m.material as T.Material).dispose()
      }
    },
  }
}

export type Plume = ReturnType<typeof buildPlume>
