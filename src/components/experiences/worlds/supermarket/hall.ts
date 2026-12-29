import * as THREE from 'three'
import { Batch, plain } from './geometry'
import { randomStream } from './model'
import { Print } from './print'

/* The whole shop from above the shelves: row behind row of small packs. Every
   pack runs down at its own pace and comes back with the next trip. */

const AIR = '#f6f0e3'
const ROWS = 11
const GAP = 3.05
const HALF = 19
const TIERS = [0.16, 0.5, 0.82, 1.12, 1.4]
const TALL = 1.78
const TILES = 8

const PALETTE = [
  ['#d8402b', '#ffd23f'], ['#f2a71b', '#7a2d12'], ['#1f62b8', '#ffffff'], ['#2f8f5b', '#f7e36b'], ['#f3ead8', '#c43a2a'], ['#e36a8a', '#fff4ec'], ['#6a4a9c', '#f6d44d'], ['#fdfaf2', '#2456a6'],
  ['#0f7d86', '#ffe9b0'], ['#b5271f', '#ffffff'], ['#f7d046', '#c62f17'], ['#8c5a2e', '#f8e7c2'], ['#5aa9d6', '#ffffff'], ['#8fb845', '#fffbe6'], ['#ef7f31', '#fff4da'], ['#2a2f3d', '#e9c46a'],
]

function packs() {
  const p = new Print(1024), s = 1024 / TILES, random = randomStream(2024)
  for (let i = 0; i < TILES * TILES; i++) {
    const [ground, mark] = PALETTE[Math.floor(random() * PALETTE.length)]
    const shape = i % 6
    p.tile((i % TILES) * s, Math.floor(i / TILES) * s, s, s, () => {
      p.rect(0, 0, s, s, ground)
      if (shape === 0) p.oval(s / 2, s * 0.56, s * 0.3, s * 0.3, mark)
      if (shape === 1) p.rect(0, s * 0.34, s, s * 0.3, mark)
      if (shape === 2) p.path(`M0 ${s} L${s * 0.5} ${s * 0.36} L${s} ${s}Z`, mark)
      if (shape === 3) for (let y = 0.4; y < 1; y += 0.2) p.rect(0, s * y, s, s * 0.09, mark)
      if (shape === 4) for (let k = 0; k < 7; k++) p.oval(random() * s, s * (0.45 + random() * 0.5), s * 0.09, s * 0.09, mark)
      if (shape === 5) p.path(`M0 ${s * 0.5} Q${s * 0.5} ${s * 0.2} ${s} ${s * 0.6} V${s} H0Z`, mark)
      // A name plate; at this distance letters are only strokes.
      p.rect(s * 0.14, s * 0.12, s * 0.72, s * 0.17, shape === 1 ? mark : '#fffdf6')
      p.rect(s * 0.22, s * 0.17, s * (0.3 + random() * 0.26), s * 0.07, shape === 1 ? ground : '#33302b')
    })
  }
  const map = p.texture()
  map.anisotropy = 8
  return map
}

const vertexShader = `
attribute vec3 spot; attribute vec3 size; attribute vec2 tile; attribute vec3 cycle;
uniform float time, every;
varying vec2 vUv; varying float vLight; varying float vFar;
void main() {
  // cycle: which carton of its block this is (0 to 1), how long a full block lasts, where in the round it starts.
  float since = mod(time + cycle.z * every, every);
  float gone = step(cycle.x, since / cycle.y);
  vec3 p = spot + position * size * vec3(1. - gone);
  vUv = (tile + vec2(uv.x, uv.y)) / ${TILES}.;
  vLight = normal.y > .5 ? 1.04 : normal.z > .5 ? mix(.8, .99, uv.y) : .66;
  vec4 eye = modelViewMatrix * vec4(p, 1.);
  vFar = -eye.z;
  gl_Position = projectionMatrix * eye;
}`
const fragmentShader = `
uniform sampler2D map; uniform vec3 air; uniform vec2 reach;
varying vec2 vUv; varying float vLight; varying float vFar;
void main() {
  vec3 c = texture2D(map, vUv).rgb * vLight;
  c = mix(c, air, smoothstep(reach.x, reach.y, vFar) * .82);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`

export function createHall(small: boolean) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(AIR)
  scene.fog = new THREE.Fog(AIR, 12, 44)
  const random = randomStream(77)

  const spot: number[] = [], size: number[] = [], tile: number[] = [], cycle: number[] = []
  const half = small ? 11 : HALF
  for (let row = 0; row < ROWS; row++) {
    const z = -row * GAP
    for (const [tier, y] of TIERS.entries()) {
      const room = (TIERS[tier + 1] ?? TALL - 0.02) - y - 0.05
      for (let x = -half + random() * 0.3; x < half;) {
        const w = 0.085 + random() * 0.085, h = room * (0.62 + random() * 0.34), many = 3 + Math.floor(random() * 6)
        const kind = Math.floor(random() * TILES * TILES), phase = random()
        // Slow sellers last for hours, a few run out within the hour.
        const lasts = 22 * Math.exp(random() ** 0.72 * 3.4)
        const order = Array.from({ length: many }, (_, i) => i).sort(() => random() - 0.5)
        for (let i = 0; i < many; i++, x += w + 0.006) {
          spot.push(x, y, z)
          size.push(w, h, 0.2)
          tile.push(kind % TILES, Math.floor(kind / TILES))
          cycle.push((order[i] + 1) / many, lasts, phase)
        }
        x += 0.02
      }
    }
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const packsGeometry = new THREE.InstancedBufferGeometry()
  packsGeometry.index = box.index
  packsGeometry.setAttribute('position', box.getAttribute('position'))
  packsGeometry.setAttribute('normal', box.getAttribute('normal'))
  packsGeometry.setAttribute('uv', box.getAttribute('uv'))
  packsGeometry.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spot), 3))
  packsGeometry.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(size), 3))
  packsGeometry.setAttribute('tile', new THREE.InstancedBufferAttribute(new Float32Array(tile), 2))
  packsGeometry.setAttribute('cycle', new THREE.InstancedBufferAttribute(new Float32Array(cycle), 3))
  packsGeometry.instanceCount = spot.length / 3
  const uniforms = {
    map: { value: packs() }, time: { value: 0 }, every: { value: 60 },
    air: { value: new THREE.Color(AIR) }, reach: { value: new THREE.Vector2(12, 44) },
  }
  const stock = new THREE.Mesh(packsGeometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }))
  stock.frustumCulled = false
  scene.add(stock)

  const b = new Batch(), lamps = new Batch()
  const shelf = '#fbf7ec'
  for (let row = 0; row < ROWS; row++) {
    const z = -row * GAP
    b.quad([-half, 0.08, z - 0.12], [half, 0.08, z - 0.12], [half, TALL, z - 0.12], [-half, TALL, z - 0.12], shelf, plain, 0.86, 1)
    b.box(0, 0.05, z, half * 2, 0.1, 0.32, '#cfc6b4')
    b.box(0, TALL, z - 0.02, half * 2, 0.03, 0.26, '#fffdf6')
    for (const y of TIERS) {
      b.box(0, y - 0.012, z + 0.02, half * 2, 0.02, 0.26, shelf)
      b.box(0, y - 0.03, z + 0.152, half * 2, 0.04, 0.006, row % 3 === 1 ? '#ffd23f' : '#fffdf6', plain, 0.95, 1)
    }
  }
  b.quad([-60, 0, 14], [60, 0, 14], [60, 0, -70], [-60, 0, -70], '#e7dfcf', plain, 1, 1)
  b.quad([-60, 4.6, -70], [60, 4.6, -70], [60, 4.6, 14], [-60, 4.6, 14], '#efe8d9', plain, 1, 1)
  for (let z = 4; z > -44; z -= GAP) lamps.box(0, 4.5, z - GAP / 2, 46, 0.06, 0.2, '#ffffff')
  b.add(scene, new THREE.MeshBasicMaterial({ vertexColors: true }), false, false)
  lamps.add(scene, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), false, false)

  return {
    scene,
    update(time: number, every: number, dt: number, still: boolean) {
      uniforms.time.value = time
      const gap = every - uniforms.every.value
      uniforms.every.value = still || Math.abs(gap) < 0.05 ? every : uniforms.every.value + gap * Math.min(1, dt * 8)
      return uniforms.every.value !== every
    },
    dispose() {
      uniforms.map.value.dispose()
    },
  }
}
