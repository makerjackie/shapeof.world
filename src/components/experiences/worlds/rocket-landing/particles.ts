/**
 * Smoke and steam thrown out across the deck when the landing plume reaches it, beyond the fire
 * volume (plume.ts draws the fire itself and the lit cloud right over it).
 *
 * Particles live in the ship frame and are driven by simulation time only: pausing freezes
 * them, scrubbing or looping re-simulates the last few seconds from the same seeds, so a given
 * moment always looks the same. Emission strength follows how hard the jet hits the deck.
 * Puffs are born near the rim of the fire and rush out along a handful of slowly wandering lobes
 * (clumps along radial streamlines, not an even ring) at 15-35 m/s, slow within a second or two,
 * and drift off with the wind; steam born near the fire rises 5-15 m. Sizes are log-normal
 * (about 1.5 to 9 m at birth, growing two to three times). Each puff is a billowed, normal-mapped
 * sprite lit by the low sun, the sky and the fire below; young, fast puffs stretch along their
 * motion; the bottom of each fades softly into the deck. Rates, sizes and colours are 示意
 * (soot #3B2E26, steam #E6E3DE, firelight #FFB070), tuned by eye against photographs.
 */

import * as T from 'three'

import { bakeTextures } from './bake'

export type EmitterState = {
  /** Strength 0..1 of the jet hitting the deck. */
  impinge: number
  /** Where the jet axis meets the deck, ship frame. */
  center: T.Vector3
  /** Engine lit. */
  firing: boolean
  /** Seconds since the engine stopped at touchdown (0 while it runs). */
  cutoff: number
  /** Reach of the deck fire, m. */
  reach: number
}

export function newEmitterState(): EmitterState {
  return { impinge: 0, center: new T.Vector3(), firing: false, cutoff: 0, reach: 3 }
}

const KIND_SMOKE = 0
const KIND_STEAM = 1
const KIND_FIRE = 2

// Four billows in a 2 x 2 atlas: rgb = normal (tangent space), a = density. Soft overlapping
// blobs eroded by noise: a lumpy, feathered cloud of smoke, not a set of balls.
const PUFF_BAKE = /* glsl */ `
float billows(vec2 p, float seed) {
  float h = 0.0;
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    vec2 c = (vec2(rlHash11(seed * 13.1 + fi * 3.7), rlHash11(seed * 7.9 + fi * 5.3)) - 0.5) * 1.05;
    float rr = 0.14 + 0.2 * rlHash11(seed * 3.3 + fi * 11.9);
    h += exp(-dot(p - c, p - c) / (rr * rr)) * rr;
  }
  return h + 0.06 * (rlFbm2(p * 6.0 + seed * 5.1, 5) - 0.5);
}
// A soft mass densest in its middle (no hollow centre, no ring), lumpy at the edge, eroded by noise.
float mass(vec2 p, float seed) {
  vec2 q = p * vec2(1.0, 1.2) + 0.3 * (vec2(rlFbm2(p * 1.6 + seed, 3), rlFbm2(p * 1.6 - seed, 3)) - 0.5);
  float core = exp(-dot(q, q) * 2.4);
  return core * (0.65 + 0.7 * rlFbm2(p * 3.0 + seed * 2.3, 5)) + 0.18 * billows(p * 0.85, seed) * core;
}
void bake(vec2 uv, out vec4 c[1]) {
  vec2 cell = floor(uv * 2.0);
  vec2 p = fract(uv * 2.0) * 2.0 - 1.0;
  float seed = 1.0 + cell.x + cell.y * 2.0;
  float e = 2.0 / 128.0;
  float h0 = mass(p, seed);
  float hx = mass(p + vec2(e, 0.0), seed);
  float hy = mass(p + vec2(0.0, e), seed);
  vec3 n = normalize(vec3(-(hx - h0) / e * 0.6, -(hy - h0) / e * 0.6, 1.0));
  float wisp = rlFbm2(p * 6.0 - seed * 1.7, 4);
  float density = smoothstep(0.06, 0.75, h0) * (0.75 + 0.25 * wisp) * smoothstep(1.0, 0.75, length(p));
  c[0] = vec4(n * 0.5 + 0.5, clamp(density, 0.0, 1.0));
}
`

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iData; // size, rotation, alpha, kind
attribute vec2 iHeat; // fire light, variant
attribute vec3 iVel;  // ship-frame velocity, m/s
uniform vec3 fireShip;
varying vec2 vUv;
varying vec4 vData;
varying float vHeat;
varying float vVariant;
varying float vShipY;
varying float vViewZ;
varying vec3 vFireDir;
varying vec2 vRot;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = uv;
  vData = iData;
  vHeat = iHeat.x;
  vVariant = iHeat.y;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  mat3 toView = mat3(modelViewMatrix);
  float c = cos(iData.y);
  float s = sin(iData.y);
  vRot = vec2(c, s);
  vec2 corner = (uv - 0.5) * iData.x;
  vec2 cr = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
  // Fast young puffs stretch along their motion on screen: along the deck only (stretching the
  // rising steam drew a row of upright columns, like incense sticks).
  vec3 hv = vec3(iVel.x, 0.0, iVel.z);
  vec3 vv = toView * hv;
  float vl = length(vv.xy);
  float speed = length(hv);
  if (vl > 0.5) {
    vec2 axis = vv.xy / vl;
    float along = dot(cr, axis);
    cr += axis * along * clamp((speed - 6.0) / 22.0, 0.0, 1.0) * 0.9 * (vl / max(speed, 1e-3));
  }
  mv.xy += cr;
  vViewZ = -mv.z;
  // Ship-frame height of this corner (the model-view rotation is orthonormal: its inverse is
  // its transpose), for the soft fade into the deck.
  vShipY = iPos.y + (transpose(toView) * vec3(cr, 0.0)).y;
  vec3 fireView = (modelViewMatrix * vec4(fireShip, 1.0)).xyz;
  vFireDir = normalize(fireView - mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`

const FRAG = /* glsl */ `
uniform sampler2D puff;
uniform vec3 sunViewDir;
uniform vec3 upView;
uniform vec3 sunColor;
uniform vec3 ambient;
uniform vec3 fireColor;
uniform float near;
varying vec2 vUv;
varying vec4 vData;
varying float vHeat;
varying float vVariant;
varying float vShipY;
varying float vViewZ;
varying vec3 vFireDir;
varying vec2 vRot;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 cell = vec2(mod(vVariant, 2.0), floor(vVariant / 2.0));
  vec4 t = texture2D(puff, (cell + vUv) * 0.5);
  float kind = vData.w;
  float size = vData.x;
  float alpha = t.a * vData.z;
  alpha *= smoothstep(0.0, 0.5 + 0.22 * size, vShipY);
  alpha *= smoothstep(near, near * 3.0, vViewZ);
  if (alpha < 0.004) discard;
  vec2 nt = t.rg * 2.0 - 1.0;
  vec3 n = normalize(vec3(vRot.x * nt.x - vRot.y * nt.y, vRot.y * nt.x + vRot.x * nt.y, max(t.b * 2.0 - 1.0, 0.05)));
  float sunWrap = clamp((dot(n, sunViewDir) + 0.3) / 1.3, 0.0, 1.0);
  float fireWrap = clamp((dot(n, vFireDir) + 0.55) / 1.55, 0.0, 1.0);
  float sky = 0.55 + 0.45 * clamp(dot(n, upView), -1.0, 1.0);
  // Thin parts let the light through: bright rims toward the sun, dark dense cores.
  float thin = 1.0 - t.a;
  float toward = pow(clamp(-sunViewDir.z, 0.0, 1.0), 4.0) * thin;
  vec3 color;
  if (kind < 0.5) {
    // Kerosene soot (#3B2E26).
    vec3 albedo = vec3(0.052, 0.04, 0.032);
    color = albedo * (sunColor * (0.15 + 0.95 * sunWrap) + ambient * sky + fireColor * vHeat * fireWrap * 4.5);
  } else if (kind < 1.5) {
    // Steam (#E6E3DE): white, bright toward the sun, orange where the fire lights it.
    vec3 albedo = vec3(0.78, 0.76, 0.72);
    color = albedo * (sunColor * (0.08 + 0.9 * sunWrap + 0.8 * toward) + ambient * sky + fireColor * vHeat * fireWrap * 2.2);
  } else {
    // Burning gas: light of its own.
    float core = smoothstep(0.25, 0.95, t.a);
    color = fireColor * (0.5 + 1.2 * core) * vData.z * 1.6;
    gl_FragColor = vec4(color * alpha, alpha * 0.25);
    return;
  }
  gl_FragColor = vec4(color * alpha, alpha);
}
`

type Particle = {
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
  size0: number
  size1: number
  rot: number
  spin: number
  buoyancy: number
  drag: number
  variant: number
  opacity: number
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

/** Outflow lobes: the smoke leaves in a few clumps whose directions wander slowly. 示意 */
const LOBES = 7

export function buildParticles(renderer: T.WebGLRenderer, quality: 'high' | 'low') {
  const capacity = quality === 'high' ? 900 : 380
  const rateScale = quality === 'high' ? 1 : 0.42
  const [puff] = bakeTextures(renderer, { width: quality === 'high' ? 1024 : 512, height: quality === 'high' ? 1024 : 512, outputs: 1, shader: PUFF_BAKE })
  puff.wrapS = T.ClampToEdgeWrapping
  const geometry = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setAttribute('uv', quad.getAttribute('uv'))
  const posArray = new Float32Array(capacity * 3)
  const dataArray = new Float32Array(capacity * 4)
  const heatArray = new Float32Array(capacity * 2)
  const velArray = new Float32Array(capacity * 3)
  const iPos = new T.InstancedBufferAttribute(posArray, 3).setUsage(T.DynamicDrawUsage)
  const iData = new T.InstancedBufferAttribute(dataArray, 4).setUsage(T.DynamicDrawUsage)
  const iHeat = new T.InstancedBufferAttribute(heatArray, 2).setUsage(T.DynamicDrawUsage)
  const iVel = new T.InstancedBufferAttribute(velArray, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('iPos', iPos)
  geometry.setAttribute('iData', iData)
  geometry.setAttribute('iHeat', iHeat)
  geometry.setAttribute('iVel', iVel)
  geometry.instanceCount = 0
  const material = new T.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      puff: { value: puff },
      sunViewDir: { value: new T.Vector3(0, 0, 1) },
      upView: { value: new T.Vector3(0, 1, 0) },
      sunColor: { value: new T.Vector3(1, 1, 1) },
      ambient: { value: new T.Vector3(0.1, 0.1, 0.1) },
      fireColor: { value: new T.Vector3(1, 0.5, 0.2) },
      fireShip: { value: new T.Vector3(0, 1.5, 0) },
      near: { value: 1.5 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 5

  const pool: Array<Particle> = Array.from({ length: capacity }, () => ({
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
    size0: 1,
    size1: 1,
    rot: 0,
    spin: 0,
    buoyancy: 0,
    drag: 0,
    variant: 0,
    opacity: 1,
  }))
  let cursor = 0
  const carry = [0, 0, 0]
  let simTime = -1e9
  // 7.5 m/s (sea state 3) toward the bow and port side.
  const wind = new T.Vector3(3.95, 0, 6.38)

  function gauss(random: () => number) {
    return (random() + random() + random() + random() - 2) * 1.73
  }

  function spawn(kind: number, state: EmitterState, random: () => number, time: number) {
    const p = pool[cursor]
    cursor = (cursor + 1) % capacity
    // Direction: mostly along one of the wandering lobes, some anywhere.
    let a: number
    if (random() < 0.78) {
      const k = Math.floor(random() * LOBES)
      a = (k * 2 * Math.PI) / LOBES + 0.4 * Math.sin(time * 0.55 + k * 1.93) + 0.2 * gauss(random)
    } else a = random() * Math.PI * 2
    const c = state.center
    const reach = Math.max(3, state.reach)
    p.alive = true
    p.kind = kind
    p.age = 0
    p.variant = Math.floor(random() * 4)
    p.rot = random() * Math.PI * 2
    p.spin = (random() - 0.5) * 0.5
    const logNormal = (median: number, sigma: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, median * Math.exp(sigma * gauss(random))))
    if (kind === KIND_FIRE) {
      // Burning gas thrown out past the rim of the fire.
      const r = reach * (0.55 + 0.35 * random())
      const speed = 16 + random() * 16
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.5 + random() * 1.2
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 0.5 + random() * 1.5
      // Small, short and thin: tongues licking past the rim, not balls of fire.
      p.life = 0.25 + random() * 0.3
      p.size0 = logNormal(1.4, 0.3, 0.8, 2.6)
      p.size1 = p.size0 * (1.5 + 0.6 * random())
      p.drag = 2.2
      p.buoyancy = 0.8
      p.opacity = 0.28
    } else if (kind === KIND_SMOKE) {
      // Larger, fewer and thinner than before: a low layer 2-6 m deep that the wind leans over
      // and thins out within a few seconds, not a field of separate puffs.
      const r = reach * (0.6 + 0.5 * random())
      const speed = 14 + random() * 16
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.8 + random() * 1.6
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 0.2 + random() * 0.6
      p.life = 3.5 + random() * 2
      p.size0 = logNormal(6.5, 0.35, 3, 14)
      p.size1 = p.size0 * (1.8 + 0.8 * random())
      p.drag = 1.1
      p.buoyancy = 0.25
      p.opacity = 0.1 + 0.08 * random()
    } else {
      const r = reach * (0.45 + 0.6 * random())
      const speed = 12 + random() * 14
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.6 + random() * 1.4
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      // Steam born close to the fire is warmer and lifts a little; it stays a low, leaning layer.
      const hot = 1 - r / (reach * 1.05)
      p.vy = 0.5 + random() * 1.0 + 1.2 * Math.max(0, hot)
      p.life = 3 + random() * 2
      p.size0 = logNormal(7.5, 0.35, 3.5, 16)
      p.size1 = p.size0 * (1.9 + 0.8 * random())
      p.drag = 1.0
      p.buoyancy = 0.35 + 0.5 * Math.max(0, hot)
      p.opacity = 0.06 + 0.06 * random()
    }
  }

  function step(dt: number, state: EmitterState, time: number) {
    const random = rng(Math.floor(time * 240) * 2654435761)
    const s = state.firing ? state.impinge : 0
    const rates = [11 * s * rateScale, 9 * s * rateScale, 18 * s * rateScale]
    for (let kind = 0; kind < 3; kind++) {
      carry[kind] += rates[kind] * dt
      while (carry[kind] >= 1) {
        carry[kind] -= 1
        spawn(kind, state, random, time)
      }
    }
    for (const p of pool) {
      if (!p.alive) continue
      p.age += dt
      if (p.age >= p.life) {
        p.alive = false
        continue
      }
      const k = Math.exp(-p.drag * dt)
      p.vx = wind.x + (p.vx - wind.x) * k
      p.vz = wind.z + (p.vz - wind.z) * k
      p.vy = p.vy * Math.exp(-0.35 * dt) + p.buoyancy * dt * (1 - p.age / p.life)
      p.x += p.vx * dt
      p.y = Math.max(0.6, p.y + p.vy * dt)
      p.z += p.vz * dt
      p.rot += p.spin * dt
    }
  }

  function reset() {
    for (const p of pool) p.alive = false
    carry[0] = carry[1] = carry[2] = 0
  }

  const order: Array<number> = []
  const view = new T.Vector3()
  const depth = new Float32Array(capacity)
  const mv = new T.Matrix4()

  /**
   * Advance to `time`. `stateAt(t)` gives the emitter at any time, so a jump can re-simulate the
   * last seconds from scratch.
   */
  function advance(time: number, stateAt: (t: number) => EmitterState) {
    const delta = time - simTime
    if (delta < 0 || delta > 0.5) {
      reset()
      const start = time - 9
      const h = 1 / 30
      let alive = false
      for (let t = start; t < time - 1e-6; t += h) {
        const state = stateAt(t)
        // Nothing emitted and nothing alive yet: no work for this step.
        if (!alive && (!state.firing || state.impinge <= 0)) continue
        alive = true
        step(Math.min(h, time - t), state, t)
      }
    } else if (delta > 0) {
      const n = Math.max(1, Math.ceil(delta / (1 / 30)))
      for (let i = 0; i < n; i++) step(delta / n, stateAt(simTime + (delta * (i + 1)) / n), simTime + (delta * (i + 1)) / n)
    }
    simTime = time
  }

  /**
   * Sort and upload for this camera. `heatAt` gives the fire light on a particle. `budget` caps
   * how many are drawn (the touchdown tier lowers it on slow devices): the nearest go first.
   */
  function upload(camera: T.Camera, heatAt: (x: number, y: number, z: number) => number, budget = capacity) {
    order.length = 0
    mesh.updateMatrixWorld()
    mv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    for (let i = 0; i < capacity; i++) {
      const p = pool[i]
      if (!p.alive) continue
      view.set(p.x, p.y, p.z).applyMatrix4(mv)
      // Behind the camera, or so close that one puff would cover the screen: skip it (the
      // overdraw dropped the low camera to about 33 fps when the smoke rolled over it).
      const u = p.age / p.life
      const size = p.size0 + (p.size1 - p.size0) * Math.sqrt(u)
      if (-view.z < size * 0.75) continue
      depth[i] = view.z
      order.push(i)
    }
    // Far to near for blending; over budget, drop the farthest.
    order.sort((a, b) => depth[a] - depth[b])
    const skip = Math.max(0, order.length - budget)
    let n = 0
    for (let j = skip; j < order.length; j++) {
      const i = order[j]
      const p = pool[i]
      const u = p.age / p.life
      const size = p.size0 + (p.size1 - p.size0) * Math.sqrt(u)
      const fadeIn = Math.min(1, p.age / (p.kind === KIND_FIRE ? 0.05 : 0.25))
      const fadeOut = p.kind === KIND_FIRE ? 1 - u : Math.pow(1 - u, 1.3)
      posArray[n * 3] = p.x
      posArray[n * 3 + 1] = p.y
      posArray[n * 3 + 2] = p.z
      dataArray[n * 4] = size
      dataArray[n * 4 + 1] = p.rot
      dataArray[n * 4 + 2] = p.opacity * fadeIn * fadeOut
      dataArray[n * 4 + 3] = p.kind
      heatArray[n * 2] = p.kind === KIND_FIRE ? 1 : heatAt(p.x, p.y, p.z)
      heatArray[n * 2 + 1] = p.variant
      velArray[n * 3] = p.vx
      velArray[n * 3 + 1] = p.vy
      velArray[n * 3 + 2] = p.vz
      n++
    }
    geometry.instanceCount = n
    for (const [attribute, width] of [
      [iPos, 3],
      [iData, 4],
      [iHeat, 2],
      [iVel, 3],
    ] as const) {
      attribute.needsUpdate = true
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, n * width)
    }
    return n
  }

  return {
    mesh,
    material,
    capacity,
    advance,
    upload,
    reset,
    dispose() {
      geometry.dispose()
      quad.dispose()
      material.dispose()
      puff.dispose()
    },
  }
}

export type Particles = ReturnType<typeof buildParticles>
