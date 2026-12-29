/**
 * The fire on the deck and the smoke and steam it throws up, from flipbooks rendered offline from
 * fluid simulations (tools/vfx/: Blender's Mantaflow, a 0.9 m jet of burning gas onto a steel
 * plate; a billowing puff). Everything here is drawn in the ship frame.
 *
 * - Deck fire: one card showing the simulated sheet of fire from the side (7 degrees above the
 *   deck), turned about the vertical toward the camera, and a second one lying on the deck seen
 *   from above, cross-faded by how high the camera looks down. The side card is pulled toward the
 *   camera by about the fire's reach (its depth only, not its place on screen), so the deck in
 *   front does not cut the near rim; the stage and its legs hide what is behind them by an
 *   analytic soft occlusion. Size follows the nozzle height (deckFireReach), brightness the
 *   throttle; the flame light of each frame drives the deck lamp.
 * - Smoke and steam: puffs born at the rim of the fire, thrown out along the deck, rising as they
 *   slow, growing, and carried off by the 7.5 m/s wind; each plays the simulated billow over its
 *   life. Lit by the low sun, the sky and the fire with the six-way light maps, so the side toward
 *   the sun brightens and the thin edges glow when the sun is behind them. Driven by simulation
 *   time only (pausing freezes them; a jump re-simulates the last seconds from the same seeds).
 * Colours (soot #3B2E26, steam #E6E3DE, flame ramp near-white to orange-red), rates and sizes are
 * 示意, tuned by eye against photographs of real landings.
 */

import * as T from 'three'

import { disposeFlipbook, emitMeanAt, FLIPBOOK_GLSL, loadFlipbook, OCCLUDER_GLSL, occluderUniforms, type Flipbook } from './flipbook'
import { FIRE_SIDE, FIRE_TOP, PUFF, VFX_ASSET_BASE } from './deck-vfx-books'
import type { EmitterState } from './particles'
import { BOOSTER_LENGTH, LEG, legFoot, STATIONS } from './rocket-geometry'

const FIRE_COMMON = /* glsl */ `
uniform sampler2D fbA;
uniform sampler2D fbB;
uniform vec4 fbGrid;
uniform float frame;
uniform vec3 camLocal;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 glowColor;
uniform vec3 smokeTint;
uniform float lightScale;
uniform float emitGain;
uniform float fade;
uniform float weight;
${FLIPBOOK_GLSL}
${OCCLUDER_GLSL}
uniform float detailTime;
float vxHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vxNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vxHash(i), vxHash(i + vec2(1.0, 0.0)), f.x), mix(vxHash(i + vec2(0.0, 1.0)), vxHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Tongues finer than the simulation's 14 cm cells (metres: x across, y up): a domain-warped field
// drawn out upward and carried up fast, so edges are crisp and the licks rise and break off.
float flameTongues(vec2 m) {
  float t = detailTime;
  vec2 q = vec2(m.x * 0.85, m.y * 0.5 - 2.1 * t);
  vec2 w = vec2(vxNoise(q * 1.6 + vec2(3.1, -0.8 * t)), vxNoise(q * 1.6 + vec2(-5.2, 1.3 - 1.1 * t))) - 0.5;
  q += w * 1.1;
  return 0.55 * vxNoise(q * 1.2) + 0.3 * vxNoise(q * 2.7 + 7.0) + 0.15 * vxNoise(q * 6.1 + 13.0);
}
// Kerosene flame in linear light, from its own brightness: orange-red where thin and cool,
// yellow-orange through the body, near-white only in the hottest core.
vec3 flameRamp(float e) {
  vec3 c = mix(vec3(0.85, 0.13, 0.025), vec3(1.0, 0.36, 0.06), smoothstep(0.0, 0.18, e));
  c = mix(c, vec3(1.0, 0.6, 0.2), smoothstep(0.18, 0.55, e));
  return mix(c, vec3(1.0, 0.9, 0.74), smoothstep(0.62, 1.0, e));
}
vec4 shadeFire(vec2 uv, vec2 metres, vec3 basisX, vec3 basisY, vec3 basisZ, float k) {
  float f0 = floor(frame);
  float fr = frame - f0;
  float f1 = mod(f0 + 1.0, fbGrid.z);
  f0 = mod(f0, fbGrid.z);
  vec2 uv0 = fbFrameUv(uv, f0, fbGrid);
  vec2 uv1 = fbFrameUv(uv, f1, fbGrid);
  vec4 a = mix(texture2D(fbA, uv0), texture2D(fbA, uv1), fr);
  vec3 b = mix(texture2D(fbB, uv0).rgb, texture2D(fbB, uv1).rgb, fr);
  float cover = a.a * k;
  float e = b.g;
  if (cover < 0.002 && e * k < 0.0005) discard;
  // Smoke: sun from its side; sky from above; the flame's glow inside it.
  vec3 ls = vec3(dot(sunDir, basisX), dot(sunDir, basisY), dot(sunDir, basisZ));
  vec3 neg = vec3(b.r, 0.5 * (a.r + b.r), b.b);
  float sunLit = fbSixWay(a.rgb, neg, ls);
  float around = 0.25 * (a.r + b.r + a.b + b.b);
  vec3 smoke = smokeTint * lightScale * (sunColor * sunLit + skyColor * (0.55 * a.g + 0.45 * around) + glowColor * around);
  // Flame: the simulated sheet says where it burns and how hot; the tongues are drawn here with
  // crisp edges (the photographs: a band of yellow-orange tongues over a white-hot pool where the
  // jet lands, orange-red at the tips). Only the pool reaches white.
  float n = flameTongues(metres);
  // The rim of the sheet burns only where the field is high (tongues with gaps between); inside
  // it the simulated flame stays whole. Colour from the flame's own heat.
  float rim = 1.0 - smoothstep(0.2, 0.62, e);
  float burn = e * (1.0 + rim * (2.2 * n - 1.1));
  float lick = smoothstep(0.05, 0.13, burn);
  float temp = clamp(burn * 1.08, 0.0, 1.0);
  vec3 flame = flameRamp(temp) * (0.12 + 1.7 * temp * temp) * lick * emitGain;
  return vec4((smoke + flame) * k, cover);
}
`

const SIDE_VERT = /* glsl */ `
uniform vec3 center;
uniform vec2 size;
uniform float below;
uniform float elev;
uniform float bias;
uniform vec3 camLocal;
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vBack;
varying vec2 vMetres;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = uv;
  vMetres = vec2(uv.x - 0.5, uv.y) * size;
  vec2 h = center.xz - camLocal.xz;
  float hl = length(h);
  vec3 f = hl > 1e-4 ? vec3(h.x / hl, 0.0, h.y / hl) : vec3(0.0, 0.0, -1.0);
  vec3 right = vec3(-f.z, 0.0, f.x);
  float se = sin(elev);
  float ce = cos(elev);
  vec3 up = se * f + vec3(0.0, ce, 0.0);
  vec3 back = vec3(0.0, se, 0.0) - ce * f;
  vec3 p = center + right * (uv.x - 0.5) * size.x + up * (uv.y * size.y - below);
  vLocal = p;
  vRight = right;
  vUp = up;
  vBack = back;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // Pulled toward the eye by the reach of the fire (at most 45% of the way from a close camera):
  // same place on screen, nearer in depth.
  float d = length(mv.xyz);
  float pull = min(bias, 0.45 * length(center - camLocal));
  mv.xyz *= max(0.05, (d - pull) / max(d, 1e-3));
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`

const SIDE_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vBack;
varying vec2 vMetres;
#include <common>
#include <logdepthbuf_pars_fragment>
${FIRE_COMMON}
void main() {
  #include <logdepthbuf_fragment>
  vec3 rd = vLocal - camLocal;
  float tFrag = length(rd);
  rd /= tFrag;
  // The stage and the legs: soft occlusion where the card passes behind them.
  float occ = smoothstep(0.0, 1.2, occSceneDepth(camLocal, rd, false) - tFrag);
  float k = fbEdge(vUv, vec2(0.08, 0.05)) * occ * fade * weight;
  if (k < 0.002) discard;
  gl_FragColor = shadeFire(vUv, vMetres, vRight, vUp, vBack, k);
}
`

const TOP_VERT = /* glsl */ `
uniform vec3 center;
uniform float width;
uniform float lift;
varying vec2 vUv;
varying vec3 vLocal;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  // Plane in x-z: frame right = +x, frame up = -z, toward the viewer = +y.
  vec3 p = center + vec3((uv.x - 0.5) * width, lift, -(uv.y - 0.5) * width);
  vUv = uv;
  vLocal = p;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`

const TOP_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocal;
#include <common>
#include <logdepthbuf_pars_fragment>
${FIRE_COMMON}
void main() {
  #include <logdepthbuf_fragment>
  vec2 c = vUv - 0.5;
  float k = smoothstep(0.5, 0.42, length(c)) * fade * weight;
  if (k < 0.002) discard;
  gl_FragColor = shadeFire(vUv, vLocal.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, -1.0), vec3(0.0, 1.0, 0.0), k);
}
`

const PUFF_VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iData; // size, rotation, opacity, frame
attribute vec4 iLook; // soot share, fire light, mirror (+1 or -1), horizontal stretch
uniform vec3 camLocal;
varying vec2 vUv;
varying vec4 vData;
varying vec4 vLook;
varying vec3 vLocal;
varying vec3 vView;
varying vec2 vRot;
varying float vViewZ;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = vec2(iLook.z < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vData = iData;
  vLook = iLook;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iData.y);
  float s = sin(iData.y);
  vRot = vec2(c, s);
  // Stretched along the deck (a rolling cloud is wider than tall), mirrored at random for variety.
  vec2 corner = (uv - 0.5) * iData.x * vec2(iLook.w, 1.0);
  vec2 cr = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
  mv.xy += cr;
  vViewZ = -mv.z;
  vView = mv.xyz;
  // Ship-frame position of this corner (the model-view rotation is orthonormal).
  vLocal = iPos + transpose(mat3(modelViewMatrix)) * vec3(cr, 0.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`

const PUFF_FRAG = /* glsl */ `
uniform sampler2D fbA;
uniform sampler2D fbB;
uniform vec4 fbGrid;
uniform vec3 camLocal;
uniform vec3 sunView;
uniform vec3 upView;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 fireColor;
uniform vec3 fireView;
uniform float lightScale;
uniform float near;
varying vec2 vUv;
varying vec4 vData;
varying vec4 vLook;
varying vec3 vLocal;
varying vec3 vView;
varying vec2 vRot;
varying float vViewZ;
#include <common>
#include <logdepthbuf_pars_fragment>
${FLIPBOOK_GLSL}
${OCCLUDER_GLSL}
// A direction in view space into the frame basis (rotated by the sprite's roll).
vec3 toFrame(vec3 v) {
  vec3 f = vec3(vRot.x * v.x + vRot.y * v.y, -vRot.y * v.x + vRot.x * v.y, v.z);
  f.x *= vLook.z < 0.0 ? -1.0 : 1.0;
  return f;
}
void main() {
  #include <logdepthbuf_fragment>
  // The wind carries the smoke toward the bow-port camera: a puff thins out as it comes within a
  // couple of its own sizes of the lens instead of filling the sky with one blurred cloud. Tested
  // first: a close puff covers the whole frame, and its texture taps and occluder tests are wasted
  // where it is invisible (the cost of the foot close-up).
  float nearFade = smoothstep(near + 0.3 * vData.x, near + 2.0 * vData.x, vViewZ);
  if (nearFade * vData.z < 0.003) discard;
  float frame = vData.w;
  float f0 = floor(frame);
  float fr = frame - f0;
  float f1 = min(f0 + 1.0, fbGrid.z - 1.0);
  vec2 uv0 = fbFrameUv(vUv, f0, fbGrid);
  vec2 uv1 = fbFrameUv(vUv, f1, fbGrid);
  vec4 a = mix(texture2D(fbA, uv0), texture2D(fbA, uv1), fr);
  vec3 b = mix(texture2D(fbB, uv0).rgb, texture2D(fbB, uv1).rgb, fr);
  float alpha = a.a * vData.z * fbEdge(vUv, vec2(0.06));
  // Soft against the deck, the stage and the legs (analytic depth along the view ray), and
  // fading as the camera comes into the puff.
  vec3 rd = vLocal - camLocal;
  float tFrag = length(rd);
  rd /= tFrag;
  float soft = 0.25 * vData.x;
  alpha *= smoothstep(0.0, soft, occSceneDepth(camLocal, rd, true) - tFrag);
  alpha *= nearFade;
  if (alpha < 0.003) discard;
  // The light maps carry the coverage already: scale them by what scaled it.
  float k = alpha / max(a.a, 1e-4);
  float sunLit = fbSixWay(a.rgb, b, toFrame(sunView));
  float skyLit = fbSixWay(a.rgb, b, toFrame(upView));
  // Fire light from where the jet meets the deck.
  float fireLit = fbSixWay(a.rgb, b, toFrame(normalize(fireView - vView)));
  float soot = vLook.x;
  float spray = 1.0 - smoothstep(.1, .39, soot);
  vec3 albedo = mix(vec3(1.0, 0.99, 0.96), vec3(0.075, 0.058, 0.047), soot);
  // Low droplets pick up the sky as the hot exhaust fades.
  vec3 light = sunColor * sunLit * (1.0 - .34 * spray)
             + skyColor * (0.6 * skyLit + 0.4 * 0.25 * (a.r + b.r + a.b + b.b)) * (1.0 + 3.9 * spray)
             + fireColor * vLook.y * fireLit;
  vec3 color = albedo * lightScale * light;
  gl_FragColor = vec4(color * k, alpha);
}
`

const KIND_RIM = 0
const KIND_STEAM = 1
const KIND_BURST = 2
const KIND_LINGER = 3

type Puff = {
  alive: boolean
  kind: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  grow: number
  rot: number
  spin: number
  lift: number
  drag: number
  soot: number
  opacity: number
  rate: number
  start: number
  stretch: number
  mirror: number
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 'off' never loads the flipbooks (the volume fire and procedural puffs stay). */
export type DeckVfxQuality = 'high' | 'low' | 'off'

export type DeckVfxInput = {
  /** Simulation time, s. */
  time: number
  /** Effects clock, s (frozen when the viewer asked for less motion). */
  fxTime: number
  camera: T.Camera
  /** The droneship is in the scene (the landing, not the boost-back far away). */
  nearShip: boolean
  emitter: EmitterState
  /** Emitter state at any time (to re-simulate after a jump). */
  stateAt: (time: number) => EmitterState
  /** Strength of the fire on the deck, 0..1 (throttle, nozzle height, afterglow). */
  deckFire: number
  /** Toward the sun, world frame. */
  sunWorld: T.Vector3
  /** Sun light colour (irradiance) on the stage. */
  sunColor: T.Color
  /** World matrix of the stage frame (origin at the nozzle exit, +Y up the body). */
  boosterFrame: T.Matrix4
  legs: number
  stroke?: number
  haze?: number
  /** Puffs drawn at most (the touchdown tier lowers it). */
  budget?: number
  /** Development gain on the fire's light (?rlfx). */
  gain?: number
}

/** The wind over the deck, ship frame, m/s: across the deck-edge camera's view. 示意 */
const WIND = new T.Vector3(-5.6, 0, 2.6)

/**
 * Set by eye against the photographs (示意). `?rlvfx=flame,smoke,glow,puff,fireLight,sheet`
 * multiplies them (development): flame light, smoke light, the flame's glow in its smoke, puff
 * opacity, the fire's lamp, and the size of the sheet.
 */
const TUNE = (() => {
  const base = { flame: 0.39, smoke: 0.61, glow: 0.79, puff: 1.78, fireLight: 1, sheet: 1 }
  if (typeof window === 'undefined') return base
  const raw = (new URLSearchParams(window.location.search).get('rlvfx') ?? '').split(',')
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    const v = Number(raw[i])
    if (raw[i] !== undefined && raw[i] !== '' && Number.isFinite(v) && v >= 0) base[key] = v
  })
  return base
})()
const DEBUG = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('rlvfxdebug')
/** Puffs closer to the camera than this plus 0.3 of their size are fully faded out, m. */
const PUFF_NEAR = 1.5
/** Flame light of the books at full fire, relative to the sun's light. */
const FLAME_GAIN = { side: 2.4, top: 1.9 }
/**
 * The sheet's size against deckFireReach: 1.3 x reach / the simulated reach, so at touchdown the
 * bright sheet is about 10 m in radius (the photographs: three to four stage diameters for the
 * bright pool, licks and glowing steam further out).
 */
export const SHEET_SCALE = { gain: 1.65, min: 0.6, max: 4.4 }
/** The sheet grows wider faster than it grows taller (a thin layer of fire, not a wall). */
const SHEET_RISE = 0.72

export function buildDeckVfx(quality: DeckVfxQuality, renderer?: T.WebGLRenderer, invalidate?: () => void) {
  const high = quality === 'high'
  const off = quality === 'off'
  const base = `${VFX_ASSET_BASE}${high ? '' : '1k/'}`
  const group = new T.Group()
  group.name = 'deck-vfx'
  group.visible = false
  let ready = false
  let failed = false
  const books: { side: Flipbook | null; top: Flipbook | null; puff: Flipbook | null } = { side: null, top: null, puff: null }

  const fireUniforms = (book: { cols: number; rows: number; frames: number }) => ({
    fbA: { value: null as T.Texture | null },
    fbB: { value: null as T.Texture | null },
    fbGrid: { value: new T.Vector4(book.cols, book.rows, book.frames, 0.004) },
    frame: { value: 0 },
    camLocal: { value: new T.Vector3() },
    sunDir: { value: new T.Vector3(0, 0.1, -1) },
    sunColor: { value: new T.Vector3(1, 1, 1) },
    skyColor: { value: new T.Vector3(0.1, 0.12, 0.16) },
    glowColor: { value: new T.Vector3() },
    smokeTint: { value: new T.Vector3(0.3, 0.26, 0.22) },
    lightScale: { value: 1 },
    emitGain: { value: 1 },
    fade: { value: 0 },
    weight: { value: 1 },
    detailTime: { value: 0 },
    center: { value: new T.Vector3() },
    ...occluderUniforms(),
  })
  const blending = {
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  } as const

  const sideMaterial = new T.ShaderMaterial({
    vertexShader: SIDE_VERT,
    fragmentShader: SIDE_FRAG,
    uniforms: {
      ...fireUniforms(FIRE_SIDE),
      size: { value: new T.Vector2(FIRE_SIDE.width, FIRE_SIDE.height) },
      below: { value: FIRE_SIDE.below },
      elev: { value: (FIRE_SIDE.elevationDeg * Math.PI) / 180 },
      bias: { value: 8 },
    },
    side: T.DoubleSide,
    ...blending,
  })
  const side = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 1), sideMaterial)
  side.frustumCulled = false
  side.renderOrder = 6

  const topMaterial = new T.ShaderMaterial({
    vertexShader: TOP_VERT,
    fragmentShader: TOP_FRAG,
    uniforms: {
      ...fireUniforms(FIRE_TOP),
      width: { value: FIRE_TOP.width },
      lift: { value: 0.25 },
    },
    side: T.DoubleSide,
    ...blending,
  })
  const top = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 1), topMaterial)
  top.frustumCulled = false
  top.renderOrder = 6

  // Puffs.
  const capacity = high ? 260 : 110
  const geometry = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setAttribute('uv', quad.getAttribute('uv'))
  const posArray = new Float32Array(capacity * 3)
  const dataArray = new Float32Array(capacity * 4)
  const lookArray = new Float32Array(capacity * 4)
  const iPos = new T.InstancedBufferAttribute(posArray, 3).setUsage(T.DynamicDrawUsage)
  const iData = new T.InstancedBufferAttribute(dataArray, 4).setUsage(T.DynamicDrawUsage)
  const iLook = new T.InstancedBufferAttribute(lookArray, 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('iPos', iPos)
  geometry.setAttribute('iData', iData)
  geometry.setAttribute('iLook', iLook)
  geometry.instanceCount = 0
  const puffMaterial = new T.ShaderMaterial({
    vertexShader: PUFF_VERT,
    fragmentShader: PUFF_FRAG,
    uniforms: {
      fbA: { value: null as T.Texture | null },
      fbB: { value: null as T.Texture | null },
      fbGrid: { value: new T.Vector4(PUFF.cols, PUFF.rows, PUFF.frames, 0.004) },
      camLocal: { value: new T.Vector3() },
      sunView: { value: new T.Vector3(0, 0, 1) },
      upView: { value: new T.Vector3(0, 1, 0) },
      sunColor: { value: new T.Vector3(1, 1, 1) },
      skyColor: { value: new T.Vector3(0.1, 0.12, 0.16) },
      fireColor: { value: new T.Vector3(1, 0.5, 0.2) },
      fireView: { value: new T.Vector3() },
      lightScale: { value: 1 },
      near: { value: PUFF_NEAR },
      ...occluderUniforms(),
    },
    ...blending,
  })
  const puffs = new T.Mesh(geometry, puffMaterial)
  puffs.frustumCulled = false
  puffs.renderOrder = 5
  group.add(puffs, side, top)

  // Loaded from the frame loop's first call, so the downloads never compete with the first frame.
  // dispose() frees the textures but the object stays usable (React's development double effects
  // dispose it once while it is still in use): the next update() loads them again.
  let loading = false
  let generation = 0
  const pending: Array<T.Texture> = []
  function startLoading() {
    if (loading || off) return
    loading = true
    const mine = generation
    void Promise.all([loadFlipbook(`${base}fire-side`, FIRE_SIDE), loadFlipbook(`${base}fire-top`, FIRE_TOP), loadFlipbook(`${base}puff`, PUFF)])
      .then(([s, t, p]) => {
        if (mine !== generation) {
          ;[s, t, p].forEach(disposeFlipbook)
          return
        }
        books.side = s
        books.top = t
        books.puff = p
        sideMaterial.uniforms.fbA.value = s.a
        sideMaterial.uniforms.fbB.value = s.b
        sideMaterial.uniforms.lightScale.value = FIRE_SIDE.lightScale
        topMaterial.uniforms.fbA.value = t.a
        topMaterial.uniforms.fbB.value = t.b
        topMaterial.uniforms.lightScale.value = FIRE_TOP.lightScale
        puffMaterial.uniforms.fbA.value = p.a
        puffMaterial.uniforms.fbB.value = p.b
        puffMaterial.uniforms.lightScale.value = PUFF.lightScale
        if (renderer) pending.push(s.a, s.b, t.a, t.b, p.a, p.b)
        else ready = true
        invalidate?.()
      })
      .catch((error: unknown) => {
        if (mine !== generation) return
        failed = true
        console.error('deck-vfx: flipbooks did not load', error)
      })
  }

  // --- Puff simulation ---------------------------------------------------------------------------
  const pool: Array<Puff> = Array.from({ length: capacity }, () => ({
    alive: false,
    kind: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1,
    size: 1,
    grow: 1,
    rot: 0,
    spin: 0,
    lift: 0,
    drag: 1,
    soot: 0,
    opacity: 1,
    rate: 1,
    start: 0,
    stretch: 1,
    mirror: 1,
  }))
  let cursor = 0
  const carry = [0, 0, 0, 0]
  let simTime = -1e9
  let lastFiring = false
  const gauss = (random: () => number) => (random() + random() + random() + random() - 2) * 1.73

  function spawn(kind: number, state: EmitterState, random: () => number) {
    const p = pool[cursor]
    cursor = (cursor + 1) % capacity
    const reach = Math.max(3, state.reach)
    const a = random() * Math.PI * 2
    const c = state.center
    p.alive = true
    p.kind = kind
    p.age = 0
    // Upright (the simulated billow rises; its flat underside stays down), tipped a little.
    p.rot = (random() - 0.5) * 0.6
    p.spin = (random() - 0.5) * 0.12
    p.rate = 0.85 + 0.3 * random()
    p.start = 0.25 * random()
    p.stretch = (kind === KIND_STEAM ? 1.76 : 1.3) + 0.7 * random()
    p.mirror = random() < 0.5 ? -1 : 1
    if (kind === KIND_RIM) {
      // Thrown out past the rim of the fire along the deck, curling up as it slows.
      const r = reach * (0.75 + 0.35 * random())
      const speed = 9 + 9 * random()
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 1.2 + random()
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 1 + 2 * random()
      p.life = 6 + 3 * random()
      p.size = 3.4 + 3 * random()
      p.grow = 1.8 + 0.7 * random()
      p.lift = 0.4 + 0.6 * random()
      p.drag = 0.9
      p.soot = 0.4 + 0.45 * random()
      p.opacity = 0.32 + 0.2 * random()
    } else if (kind === KIND_STEAM) {
      // Steam off the wet deck round the fire: white, buoyant, rolling up to the stage's middle.
      const r = reach * (0.4 + 0.7 * random())
      const speed = 11 + 8 * random()
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 1 + 1.5 * random()
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = .28 + 1.1 * random()
      p.life = 7 + 3 * random()
      p.size = 5.3 + 4.2 * random()
      p.grow = 1.9 + 0.8 * random()
      p.lift = 0.28 + 0.38 * random()
      p.drag = 0.8
      p.soot = 0.12 * random()
      p.opacity = 0.28 + 0.2 * random()
    } else if (kind === KIND_BURST) {
      // At cutoff the last sheet of exhaust sweeps grit and spray along
      // the deck. Give the denser droplets less lift than the hot steam.
      const r = reach * (0.56 + 0.44 * random())
      const speed = 19 + 16 * random()
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.54 + 0.37 * random()
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 0.05 + 0.56 * random()
      p.life = 1.21 + 1.05 * random()
      p.size = 1.61 + 1.83 * random()
      p.stretch = 2.43 + 0.71 * random()
      p.grow = 1.45 + 0.63 * random()
      p.rot *= 0.31
      p.lift = 0.27 + 0.52 * random()
      p.drag = 1.64
      p.soot = random() < 0.26 ? 0.65 : 0.07
      p.opacity = 0.52 + 0.29 * random()
    } else {
      // At shutdown (and for a few seconds after): steam and smoke left round the feet off the
      // hot, wet deck, lifting slowly; sheltered by the stage, slow to take up the wind.
      const r = reach * 0.85 * Math.sqrt(random())
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 1 + 1.5 * random()
      p.vx = Math.cos(a) * 2.5
      p.vz = Math.sin(a) * 2.5
      p.vy = 0.5 + 1 * random()
      p.life = 7.5 + 3 * random()
      p.size = 4.4 + 3.6 * random()
      p.grow = 1.7 + 0.6 * random()
      p.lift = 0.35 + 0.5 * random()
      p.drag = 0.22
      p.soot = 0.05 + 0.2 * random()
      p.opacity = 0.4 + 0.25 * random()
    }
  }

  function step(dt: number, state: EmitterState, time: number) {
    const random = rng(Math.floor(time * 240) * 2654435761 + 977)
    const s = state.firing ? state.impinge : 0
    const scale = high ? 1 : 0.5
    // Lingering steam for a few seconds after the engine stops.
    const linger = !state.firing && state.cutoff > 0 && state.cutoff < 5 ? 10 * Math.exp(-state.cutoff / 2.2) : 0
    const rates = [28 * s * scale, 30 * s * scale, 0, 1.4 * linger * scale]
    for (const kind of [KIND_RIM, KIND_STEAM, KIND_LINGER]) {
      carry[kind] += rates[kind] * dt
      while (carry[kind] >= 1) {
        carry[kind] -= 1
        spawn(kind, state, random)
      }
    }
    // Shutdown burst.
    if (lastFiring && !state.firing && state.cutoff > 0 && state.cutoff < 0.5) {
      const n = high ? 32 : 24
      for (let i = 0; i < n; i++) spawn(KIND_BURST, state, random)
    }
    lastFiring = state.firing
    for (const p of pool) {
      if (!p.alive) continue
      p.age += dt
      if (p.age >= p.life) {
        p.alive = false
        continue
      }
      const k = Math.exp(-p.drag * dt)
      p.vx = WIND.x + (p.vx - WIND.x) * k
      p.vz = WIND.z + (p.vz - WIND.z) * k
      // Buoyant: rises as it slows down, less as it cools.
      p.vy = p.vy * Math.exp(-0.25 * dt) + p.lift * dt * (1 - p.age / p.life)
      p.x += p.vx * dt
      p.y = Math.max(0.5, p.y + p.vy * dt)
      p.z += p.vz * dt
      p.rot += p.spin * dt
    }
  }

  function reset() {
    simTime = -1e9
    cursor = 0
    for (const p of pool) p.alive = false
    carry[0] = carry[1] = carry[2] = carry[3] = 0
    lastFiring = false
  }

  function advance(time: number, stateAt: (t: number) => EmitterState) {
    const delta = time - simTime
    if (delta < 0 || delta > 0.5) {
      reset()
      const h = 1 / 30
      let alive = false
      for (let t = time - 11; t < time - 1e-6; t += h) {
        const state = stateAt(t)
        if (!alive && (!state.firing || state.impinge <= 0)) {
          lastFiring = state.firing
          continue
        }
        alive = true
        step(Math.min(h, time - t), state, t)
      }
    } else if (delta > 0) {
      const n = Math.max(1, Math.ceil(delta / (1 / 30)))
      for (let i = 0; i < n; i++) {
        const t = simTime + (delta * (i + 1)) / n
        step(delta / n, stateAt(t), t)
      }
    }
    simTime = time
  }

  const order: Array<number> = []
  const depth = new Float32Array(capacity)
  const mv = new T.Matrix4()
  const v = new T.Vector3()
  const shipInverse = new T.Matrix4()
  const local = new T.Matrix4()
  const fireWorld = new T.Vector3()

  function upload(input: DeckVfxInput, budget: number) {
    order.length = 0
    mv.multiplyMatrices(input.camera.matrixWorldInverse, group.matrixWorld)
    for (let i = 0; i < capacity; i++) {
      const p = pool[i]
      if (!p.alive) continue
      v.set(p.x, p.y, p.z).applyMatrix4(mv)
      const size = p.size * (1 + (p.grow - 1) * Math.sqrt(p.age / p.life))
      // Behind the camera, or close enough that the shader's near fade hides it all: skip it.
      if (-v.z < Math.max(size * 0.45, PUFF_NEAR + 0.3 * size)) continue
      depth[i] = v.z
      order.push(i)
    }
    order.sort((a, b) => depth[a] - depth[b])
    const skip = Math.max(0, order.length - budget)
    const heatReach = (input.emitter.reach + 8) ** 2
    let n = 0
    for (let j = skip; j < order.length; j++) {
      const p = pool[order[j]]
      const u = p.age / p.life
      const size = p.size * (1 + (p.grow - 1) * Math.sqrt(u))
      const fadeIn = Math.min(1, p.age / (p.kind === KIND_BURST ? 0.064 : 0.35))
      const fadeOut = Math.min(1, (1 - u) / 0.5)
      posArray[n * 3] = p.x
      posArray[n * 3 + 1] = p.y
      posArray[n * 3 + 2] = p.z
      dataArray[n * 4] = size
      dataArray[n * 4 + 1] = p.rot
      // Thinner as it grows old and spreads (a haze, not a cloud bank).
      dataArray[n * 4 + 2] = Math.min(1, 1.15 * p.opacity * fadeIn * fadeOut * (1 - 0.5 * u) * TUNE.puff) * (input.haze ?? 1)
      // The billow plays over the life (a little faster for some).
      dataArray[n * 4 + 3] = Math.min(PUFF.frames - 1.001, (p.start + (1 - p.start) * u * p.rate) * (PUFF.frames - 1))
      const dx = p.x - input.emitter.center.x
      const dz = p.z - input.emitter.center.z
      lookArray[n * 4] = p.soot
      lookArray[n * 4 + 1] = Math.exp(-(dx * dx + dz * dz + p.y * p.y) / heatReach)
      lookArray[n * 4 + 2] = p.mirror
      lookArray[n * 4 + 3] = p.stretch
      n++
    }
    geometry.instanceCount = n
    for (const [attribute, width] of [
      [iPos, 3],
      [iData, 4],
      [iLook, 4],
    ] as const) {
      attribute.needsUpdate = true
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, n * width)
    }
    return n
  }

  function setOccluders(uniforms: Record<string, T.IUniform>, input: DeckVfxInput) {
    local.multiplyMatrices(shipInverse, input.boosterFrame)
    ;(uniforms.occBodyA.value as T.Vector3).set(0, -0.05, 0).applyMatrix4(local)
    ;(uniforms.occBodyB.value as T.Vector3).set(0, BOOSTER_LENGTH, 0).applyMatrix4(local)
    const foot = legFoot(input.legs, input.stroke)
    STATIONS.forEach((angle, k) => {
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      ;(uniforms.occLegA.value as Array<T.Vector3>)[k].set(c * LEG.hingeRadius, LEG.hingeHeight, s * LEG.hingeRadius).applyMatrix4(local)
      ;(uniforms.occLegB.value as Array<T.Vector3>)[k].set(c * foot.radial, foot.axial, s * foot.radial).applyMatrix4(local)
    })
    uniforms.occOn.value = 1
  }

  let fireLight = 1
  const camLocal = new T.Vector3()
  const sunShip = new T.Vector3()
  const sky = new T.Vector3()

  // Decode during shader compilation. The theatre shares a single upload
  // per frame between sky maps and the six deck atlases, including mipmaps.
  startLoading()
  function uploadAtlas() {
    if (!renderer || !pending.length) return false
    renderer.initTexture(pending.shift()!)
    if (!pending.length) ready = true
    return true
  }
  function update(input: DeckVfxInput) {
    startLoading()
    if (DEBUG) {
      const w = window as unknown as { __rlvfxState: unknown }
      w.__rlvfxState = { loading, ready, failed, off, nearShip: input.nearShip, fire: input.deckFire }
    }
    if (!ready || !input.nearShip) {
      group.visible = false
      reset()
      fireLight = 1
      return
    }
    const fire = Math.max(0, Math.min(1, input.deckFire))
    advance(input.time, input.stateAt)
    group.updateMatrixWorld()
    shipInverse.copy(group.matrixWorld).invert()
    camLocal.setFromMatrixPosition(input.camera.matrixWorld).applyMatrix4(shipInverse)
    sunShip.copy(input.sunWorld).transformDirection(shipInverse)
    const center = input.emitter.center
    const gain = input.gain ?? 1
    const sunE = (input.sunColor.r + input.sunColor.g + input.sunColor.b) / 3 || 1
    sky.set(0.13, 0.17, 0.25).multiplyScalar(sunE)

    // Deck fire.
    const showFire = fire > 0.003
    side.visible = showFire
    top.visible = showFire
    if (showFire) {
      // The sheet grows as the stage comes down: the simulated sheet at its reach, scaled.
      const scale = Math.max(SHEET_SCALE.min, Math.min(SHEET_SCALE.max, (SHEET_SCALE.gain * input.emitter.reach) / FIRE_SIDE.reach)) * TUNE.sheet
      const frame = (input.fxTime * FIRE_SIDE.fps) % FIRE_SIDE.frames
      fireLight = emitMeanAt(FIRE_SIDE, frame)
      const dx = camLocal.x - center.x
      const dz = camLocal.z - center.z
      const elevation = Math.atan2(camLocal.y, Math.hypot(dx, dz))
      // The side card shows the sheet's tongues, the top card its footprint on the deck: from about
      // 4 degrees up the footprint fades in (seen from above the side card squeezes the near half
      // of the sheet into a wall at the centre); above about 40 degrees the side card fades out.
      const topWeight = T.MathUtils.smoothstep(elevation, 0.07, 0.5)
      const sideWeight = (1 - T.MathUtils.smoothstep(elevation, 0.45, 0.95)) * (1 - 0.35 * topWeight)
      const fireBooks: Array<[T.ShaderMaterial, { fps: number; frames: number }, number]> = [
        [sideMaterial, FIRE_SIDE, FLAME_GAIN.side],
        [topMaterial, FIRE_TOP, FLAME_GAIN.top],
      ]
      for (const [mat, book, flameGain] of fireBooks) {
        const u = mat.uniforms
        u.frame.value = (input.fxTime * book.fps) % book.frames
        u.detailTime.value = input.fxTime % 1000
        u.camLocal.value.copy(camLocal)
        u.sunDir.value.copy(sunShip)
        u.sunColor.value.set(input.sunColor.r, input.sunColor.g, input.sunColor.b)
        u.skyColor.value.copy(sky)
        u.glowColor.value.set(1, 0.42, 0.12).multiplyScalar(2 * sunE * fire * gain * TUNE.glow)
        u.emitGain.value = flameGain * sunE * gain * TUNE.flame
        u.sunColor.value.multiplyScalar(TUNE.smoke)
        u.skyColor.value.multiplyScalar(TUNE.smoke)
        u.fade.value = fire
        u.center.value.set(center.x, 0, center.z)
        setOccluders(u, input)
      }
      // A camera inside the sheet sees it from within: the side card fades out there.
      const inside = T.MathUtils.smoothstep(Math.hypot(dx, dz), FIRE_SIDE.reach * scale * 0.9, FIRE_SIDE.reach * scale * 1.7)
      sideMaterial.uniforms.weight.value = sideWeight * inside
      const scaleUp = scale ** SHEET_RISE
      sideMaterial.uniforms.size.value.set(FIRE_SIDE.width * scale, FIRE_SIDE.height * scaleUp)
      sideMaterial.uniforms.below.value = FIRE_SIDE.below * scaleUp
      sideMaterial.uniforms.bias.value = 1.15 * FIRE_SIDE.reach * scale + 2
      topMaterial.uniforms.weight.value = topWeight
      topMaterial.uniforms.width.value = FIRE_TOP.width * scale
      side.visible = sideWeight * inside > 0.002
      top.visible = topWeight > 0.002
    } else fireLight = 1

    // Smoke and steam.
    const n = upload(input, input.budget ?? capacity)
    puffs.visible = n > 0
    if (n > 0) {
      const u = puffMaterial.uniforms
      const view = input.camera.matrixWorldInverse
      u.camLocal.value.copy(camLocal)
      u.sunView.value.copy(input.sunWorld).transformDirection(view)
      u.upView.value.set(0, 1, 0).transformDirection(group.matrixWorld).transformDirection(view)
      u.sunColor.value.set(input.sunColor.r, input.sunColor.g, input.sunColor.b).multiplyScalar(TUNE.smoke)
      u.skyColor.value.copy(sky).multiplyScalar(TUNE.smoke)
      u.fireColor.value.set(1, 0.5, 0.2).multiplyScalar(4.8 * sunE * fire * gain * TUNE.glow)
      fireWorld.set(center.x, 1.5, center.z).applyMatrix4(group.matrixWorld).applyMatrix4(view)
      u.fireView.value.copy(fireWorld)
      setOccluders(u, input)
    }
    group.visible = showFire || n > 0
    if (DEBUG) (window as unknown as { __rlvfx: unknown }).__rlvfx = { sunE, fire, puffs: n, reach: input.emitter.reach, fireLight }
  }

  return {
    group,
    update,
    uploadAtlas,
    /** Flipbooks loaded and drawing (the old volume fire and particles can stand down). */
    get ready() {
      return ready
    },
    get failed() {
      return failed
    },
    /** Brightness of the current fire frame relative to the loop's mean, for the deck lamp. */
    get fireLight() {
      // Half the simulated swing (0.5 to 1 of the brightest frame): a lamp, not a strobe.
      return TUNE.fireLight * (0.5 + (0.5 * fireLight) / FIRE_SIDE.emitMeanAverage)
    },
    reset,
    dispose() {
      generation++
      ready = false
      loading = false
      pending.length = 0
      disposeFlipbook(books.side)
      disposeFlipbook(books.top)
      disposeFlipbook(books.puff)
      books.side = books.top = books.puff = null
      side.geometry.dispose()
      top.geometry.dispose()
      geometry.dispose()
      quad.dispose()
      sideMaterial.dispose()
      topMaterial.dispose()
      puffMaterial.dispose()
    },
  }
}

export type DeckVfx = ReturnType<typeof buildDeckVfx>
