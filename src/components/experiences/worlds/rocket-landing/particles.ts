/**
 * Smoke, steam and fire thrown up when the landing plume reaches the deck.
 *
 * Particles live in the ship frame and are driven by simulation time only: pausing freezes
 * them, scrubbing or looping re-simulates the last few seconds from the same seeds, so a given
 * moment always looks the same. Emission strength follows the throttle and how close the
 * nozzle is to the deck. Nothing is born within 2.5 m of the jet axis, so the flame is never
 * buried. A low ring of brown soot and white steam rushes out across the deck at 20-40 m/s,
 * slows within a second or two, hugs the first few metres above the deck, and drifts off with
 * the wind once the engine stops; its underside takes the firelight. Rates, sizes and colours
 * are 示意 (soot #5E5048, steam #D8D5CF, firelight #FFB070), tuned by eye against photographs.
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
}

const KIND_SMOKE = 0
const KIND_STEAM = 1
const KIND_FIRE = 2

const PUFF_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[1]) {
  vec2 cell = floor(uv * 2.0);
  vec2 p = fract(uv * 2.0) * 2.0 - 1.0;
  float seed = cell.x + cell.y * 2.0;
  float r = length(p);
  float n = rlFbm2(p * 2.2 + seed * 7.3, 5);
  float n2 = rlFbm2(p * 5.0 - seed * 3.1, 4);
  float n3 = rlFbm2(p * 11.0 + seed * 1.7, 4);
  // Billowed, torn edge: lumps of several sizes eat into a puff, and fine noise erodes it.
  float shape = smoothstep(1.0, 0.3, r + 0.9 * (n - 0.5) + 0.4 * (n2 - 0.5));
  float density = shape * (0.35 + 0.75 * n2) * smoothstep(0.25, 0.7, n3 + 0.5 * shape - 0.2);
  // Lit-from-above hint: brighter toward the top edge of each billow, with lumpy self-shadow.
  float top = clamp(0.45 + 0.6 * p.y + 0.55 * (n - 0.5) + 0.25 * (n2 - 0.5), 0.0, 1.0);
  c[0] = vec4(top, n2, 0.0, clamp(density, 0.0, 1.0));
}
`

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iData; // size, rotation, alpha, kind
attribute vec2 iHeat; // heat (fire proximity), variant
varying vec2 vUv;
varying vec4 vData;
varying float vHeat;
varying float vVariant;
varying float vShipY;
varying float vViewZ;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = uv;
  vData = iData;
  vHeat = iHeat.x;
  vVariant = iHeat.y;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iData.y);
  float s = sin(iData.y);
  vec2 corner = (uv - 0.5) * iData.x;
  mv.xy += vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
  vViewZ = -mv.z;
  // Approximate ship-frame height of this corner for the deck fade.
  vShipY = iPos.y + (uv.y - 0.5) * iData.x * 0.7;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`

const FRAG = /* glsl */ `
uniform sampler2D puff;
uniform vec3 sunViewDir;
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
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 cell = vec2(mod(vVariant, 2.0), floor(vVariant / 2.0));
  vec4 t = texture2D(puff, (cell + vUv) * 0.5);
  float kind = vData.w;
  float alpha = t.a * vData.z;
  alpha *= smoothstep(-0.2, 1.2, vShipY);
  alpha *= smoothstep(near, near * 3.0, vViewZ);
  if (alpha < 0.004) discard;
  // Sphere-ish normal from the sprite for a soft lit side.
  vec2 p = vUv * 2.0 - 1.0;
  vec3 n = normalize(vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))) + 0.3));
  float lambert = clamp(dot(n, sunViewDir) * 0.5 + 0.5, 0.0, 1.0);
  float forward = pow(clamp(-sunViewDir.z, 0.0, 1.0), 3.0);
  vec3 color;
  // Firelight from the deck below: on the underside of each puff, strongest near the flame.
  float under = (0.35 + 0.65 * pow(1.0 - t.r, 2.0)) * smoothstep(10.0, 0.0, vShipY);
  if (kind < 0.5) {
    // Kerosene soot (#5E5048).
    vec3 albedo = vec3(0.11, 0.08, 0.062) * (0.8 + 0.4 * t.g);
    color = albedo * (sunColor * (0.12 + 0.88 * lambert * t.r) + ambient * (0.5 + 0.5 * t.r) + fireColor * vHeat * under * 3.0);
  } else if (kind < 1.5) {
    // Steam (#D8D5CF), bright toward the sun.
    vec3 albedo = vec3(0.69, 0.66, 0.62);
    color = albedo * (sunColor * (0.1 + 0.8 * lambert * t.r + forward * 0.9) + ambient * (0.55 + 0.45 * t.r) + fireColor * vHeat * under * 1.6);
  } else {
    float core = smoothstep(0.2, 0.9, t.a);
    color = fireColor * (0.5 + 1.2 * core) * vData.z * 1.6;
    gl_FragColor = vec4(color * alpha, alpha * 0.2);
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

export function buildParticles(renderer: T.WebGLRenderer, quality: 'high' | 'low') {
  const capacity = quality === 'high' ? 1400 : 560
  const rateScale = quality === 'high' ? 1 : 0.4
  const [puff] = bakeTextures(renderer, { width: 512, height: 512, outputs: 1, shader: PUFF_BAKE })
  puff.wrapS = T.ClampToEdgeWrapping
  const geometry = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setAttribute('uv', quad.getAttribute('uv'))
  const posArray = new Float32Array(capacity * 3)
  const dataArray = new Float32Array(capacity * 4)
  const heatArray = new Float32Array(capacity * 2)
  const iPos = new T.InstancedBufferAttribute(posArray, 3).setUsage(T.DynamicDrawUsage)
  const iData = new T.InstancedBufferAttribute(dataArray, 4).setUsage(T.DynamicDrawUsage)
  const iHeat = new T.InstancedBufferAttribute(heatArray, 2).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('iPos', iPos)
  geometry.setAttribute('iData', iData)
  geometry.setAttribute('iHeat', iHeat)
  geometry.instanceCount = 0
  const material = new T.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      puff: { value: puff },
      sunViewDir: { value: new T.Vector3(0, 0, 1) },
      sunColor: { value: new T.Vector3(1, 1, 1) },
      ambient: { value: new T.Vector3(0.1, 0.1, 0.1) },
      fireColor: { value: new T.Vector3(1, 0.5, 0.2) },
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
  const wind = new T.Vector3(2.6, 0, 4.2)

  function spawn(kind: number, state: EmitterState, random: () => number) {
    const p = pool[cursor]
    cursor = (cursor + 1) % capacity
    const a = random() * Math.PI * 2
    const c = state.center
    p.alive = true
    p.kind = kind
    p.age = 0
    p.variant = Math.floor(random() * 4)
    p.rot = random() * Math.PI * 2
    p.spin = (random() - 0.5) * 0.6
    if (kind === KIND_FIRE) {
      // Burning gas thrown out along the deck with the wall jet.
      const r = 2.5 + random() * 3
      const speed = 22 + random() * 20
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.4 + random() * 1.0
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 0.3 + random() * 1.2
      p.life = 0.35 + random() * 0.5
      p.size0 = 1.6 + random() * 1.4
      p.size1 = 4 + random() * 3
      p.drag = 1.8
      p.buoyancy = 1
      p.opacity = 0.75
    } else if (kind === KIND_SMOKE) {
      const r = 3 + random() * 5
      const speed = 20 + random() * 20
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.5 + random() * 1.6
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 0.2 + random() * 1.0
      p.life = 4 + random() * 4
      p.size0 = 2 + random() * 2.5
      p.size1 = 7 + random() * 7
      p.drag = 1.3
      p.buoyancy = 0.7
      p.opacity = 0.24
    } else {
      const r = 3 + random() * 7
      const speed = 16 + random() * 20
      p.x = c.x + Math.cos(a) * r
      p.z = c.z + Math.sin(a) * r
      p.y = 0.4 + random() * 1.4
      p.vx = Math.cos(a) * speed
      p.vz = Math.sin(a) * speed
      p.vy = 0.4 + random() * 1.4
      p.life = 3 + random() * 3.5
      p.size0 = 2.5 + random() * 3
      p.size1 = 8 + random() * 7
      p.drag = 1.1
      p.buoyancy = 1.0
      p.opacity = 0.12
    }
  }

  function step(dt: number, state: EmitterState, time: number) {
    const random = rng(Math.floor(time * 240) * 2654435761)
    const s = state.firing ? state.impinge : 0
    const rates = [60 * s * rateScale, 34 * s * rateScale, 70 * s * rateScale]
    for (let kind = 0; kind < 3; kind++) {
      carry[kind] += rates[kind] * dt
      while (carry[kind] >= 1) {
        carry[kind] -= 1
        spawn(kind, state, random)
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

  /** Sort and upload for this camera. `heatAt` gives the fire glow on a particle. */
  function upload(camera: T.Camera, heatAt: (x: number, y: number, z: number) => number) {
    order.length = 0
    mesh.updateMatrixWorld()
    const mv = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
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
    order.sort((a, b) => depth[a] - depth[b])
    let n = 0
    for (const i of order) {
      const p = pool[i]
      const u = p.age / p.life
      const size = p.size0 + (p.size1 - p.size0) * Math.sqrt(u)
      const fadeIn = Math.min(1, p.age / (p.kind === KIND_FIRE ? 0.05 : 0.2))
      const fadeOut = p.kind === KIND_FIRE ? 1 - u : Math.pow(1 - u, 1.4)
      posArray[n * 3] = p.x
      posArray[n * 3 + 1] = p.y
      posArray[n * 3 + 2] = p.z
      dataArray[n * 4] = size
      dataArray[n * 4 + 1] = p.rot
      dataArray[n * 4 + 2] = p.opacity * fadeIn * fadeOut
      dataArray[n * 4 + 3] = p.kind
      heatArray[n * 2] = p.kind === KIND_FIRE ? 1 : heatAt(p.x, p.y, p.z)
      heatArray[n * 2 + 1] = p.variant
      n++
    }
    geometry.instanceCount = n
    iPos.needsUpdate = true
    iData.needsUpdate = true
    iHeat.needsUpdate = true
    iPos.clearUpdateRanges()
    iPos.addUpdateRange(0, n * 3)
    iData.clearUpdateRanges()
    iData.addUpdateRange(0, n * 4)
    iHeat.clearUpdateRanges()
    iHeat.addUpdateRange(0, n * 2)
    return n
  }

  return {
    mesh,
    material,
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
