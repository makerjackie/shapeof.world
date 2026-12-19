/**
 * The landing-burn exhaust, ray-marched inside simple bounding meshes.
 *
 * - Main jet: a bright kerosene flame at sea level. A near-white core with a few shock diamonds
 *   just below the nozzle, an orange body that widens downstream, turbulence carried down the
 *   jet, and a sooty, darker fringe. Clipped at the deck plane.
 * - Gas-generator exhaust: a thinner, cooler, smokier orange flame beside the lit nozzle.
 * - Wall jet: when the jet reaches the deck it turns and spreads as a glowing, turbulent ring.
 * Colours start from the C0 storyboard (#FFF4D6 core, #FFB347 to #FF8A1F body); every shape
 * here is 示意, tuned by eye against landing footage, not computed from a flow solver.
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
varying vec3 vLocal;
varying vec3 vCameraLocal;
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE_GLSL}

vec3 flameColor(float t) {
  vec3 deep = vec3(1.0, 0.24, 0.05);
  vec3 orange = vec3(1.0, 0.46, 0.12);
  vec3 amber = vec3(1.0, 0.68, 0.28);
  vec3 white = vec3(1.0, 0.94, 0.82);
  vec3 c = mix(deep, orange, smoothstep(0.0, 0.35, t));
  c = mix(c, amber, smoothstep(0.35, 0.7, t));
  return mix(c, white, smoothstep(0.72, 0.98, t));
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
  // Eddies stretched along the jet and carried downstream fast; they grow with distance.
  vec3 q = vec3(p.x * 0.8, p.y * 0.16 + uTime * 9.0, p.z * 0.8);
  vec3 warp = vec3(rlNoise3(q), rlNoise3(q + 17.1), rlNoise3(q + 31.7)) - 0.5;
  float grow = smoothstep(0.0, 9.0, z);
  vec3 pw = p + warp * (0.18 + 0.05 * z) * grow;
  float r = length(pw.xz);
  float edge = rlFbm3(vec3(q.x * 2.4, q.y * 1.4, q.z * 2.4) + 5.0, 3);
  // Visible flame boundary: crisp, ragged by eddies drawn out along the flow.
  float R = uExitRadius * 1.02 + z * 0.056;
  float shell = smoothstep(1.0, 0.74 - 0.3 * edge * grow, r / R);
  float cool = exp(-z / (0.48 * len));
  // Hot core and a few shock diamonds right below the exit.
  float coreR = uExitRadius * (0.5 + 0.018 * z);
  float core = exp(-pow(r / coreR, 2.0)) * exp(-z / 7.5);
  float cell = z / 1.12;
  float knot = pow(0.5 + 0.5 * cos(6.2831853 * cell), 7.0) * exp(-z / 3.2) * exp(-pow(length(p.xz) / (uExitRadius * 0.42), 2.0));
  float temp = shell * (0.3 + 0.7 * cool) * (0.7 + 0.6 * edge) + core * 0.95 + knot * 1.3;
  temp *= smoothstep(-0.05, 0.25, z) * smoothstep(len, len * 0.62, z + 3.0 * (edge - 0.5));
  // Near the deck the jet slows, piles up and brightens before turning.
  float deckDist = dot(uDeck.xyz, p) + uDeck.w;
  temp += uImpinge * 0.7 * exp(-max(deckDist, 0.0) / 1.8) * smoothstep(1.4, 0.4, r / R);
  float t = clamp(temp, 0.0, 1.0);
  emit = flameColor(t) * (1.5 * temp * temp + 0.12 * temp);
  absorb = uSoot * shell * (1.0 - cool) * smoothstep(0.45, 0.75, edge) * 0.06;
}

void sampleGG(vec3 p, out vec3 emit, out float absorb) {
  float z = -p.y;
  float r = length(p.xz);
  vec3 q = vec3(p.x, p.y + uTime * 22.0, p.z) * 1.1;
  float turb = rlFbm3(q, 4);
  float width = 0.09 + 0.11 * z;
  float rr = r / (width * (0.7 + 0.7 * turb));
  float temp = exp(-rr * rr * 1.6) / (1.0 + pow(z / (0.35 * uLength), 2.0));
  temp *= smoothstep(0.0, 0.3, z);
  // Fuel-rich turbine exhaust: a short dull flame that turns to soot.
  emit = flameColor(clamp(temp * 0.45, 0.0, 0.45)) * temp * 0.32 * exp(-z / 4.0);
  absorb = uSoot * exp(-rr * rr * 0.8) * (0.5 + turb) * smoothstep(0.3, 2.5, z) * 0.75;
}

void sampleWall(vec3 p, out vec3 emit, out float absorb) {
  float r = length(p.xz);
  float y = p.y;
  float ang = atan(p.z, p.x);
  float reach = uRadius;
  // Radial flow outward: sample noise in polar coordinates that move with time.
  vec3 q = vec3(ang * 3.2, y * 0.8, r * 0.45 - uTime * 7.5);
  float turb = rlFbm3(q, 4);
  float thick = 0.6 + 0.14 * r;
  float sheet = exp(-pow(y / thick, 2.0) * 1.4);
  float ringR = 2.6 + 6.5 * uImpinge;
  float ring = exp(-pow((r - ringR) / (1.5 + 0.25 * r), 2.0));
  float decay = exp(-r / (0.32 * reach));
  float temp = (0.75 * ring + 0.45 * decay) * sheet * (0.55 + 0.9 * turb) * uImpinge;
  temp *= smoothstep(reach, reach * 0.6, r);
  // Amber rather than white: the deflected gas has lost much of its heat.
  emit = flameColor(clamp(temp * 0.8, 0.0, 0.72)) * pow(clamp(temp, 0.0, 1.4), 1.4) * 1.25;
  absorb = uSoot * sheet * smoothstep(0.35, 0.9, turb) * smoothstep(ringR * 0.7, ringR * 2.0, r) * 0.25 * uImpinge;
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
  const jetMaterial = volumeMaterial(0, high ? 26 : 16)
  const jet = new T.Mesh(new T.CylinderGeometry(jetRadius, jetRadius, jetLength, 32, 1, false).translate(0, -jetLength / 2, 0), jetMaterial)
  jet.renderOrder = 3
  jet.frustumCulled = false
  jetMaterial.uniforms.uLength.value = jetLength
  jetMaterial.uniforms.uRadius.value = jetRadius
  const ggLength = 14
  const ggMaterial = volumeMaterial(1, high ? 18 : 10)
  const gg = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, ggLength, 20, 1, false).translate(0, -ggLength / 2, 0), ggMaterial)
  gg.renderOrder = 4
  gg.frustumCulled = false
  ggMaterial.uniforms.uLength.value = ggLength
  ggMaterial.uniforms.uRadius.value = 1.7
  const wallRadius = 26
  const wallHeight = 7
  const wallMaterial = volumeMaterial(2, high ? 18 : 10)
  const wall = new T.Mesh(new T.CylinderGeometry(wallRadius, wallRadius, wallHeight, 48, 1, false).translate(0, wallHeight / 2, 0), wallMaterial)
  wall.renderOrder = 2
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
