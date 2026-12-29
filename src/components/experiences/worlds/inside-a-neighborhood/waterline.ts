import * as T from 'three'
import { box, group, mat, mesh, pipe, rod, shade } from './kit'
import { bound, lerp } from './model'
import { floorY, LEVELS, ROOF, type P } from './plan'

/** 0.28 MPa in the street holds up a column of about 28.5 m of water. */
export const MAIN_MPA = .28
export const headOf = (mpa: number) => mpa * 1e6 / (1000 * 9.81)
export const TAP = 1.05
/** The highest floor whose kitchen tap still runs, with some pressure to spare. */
export function reachOf(mpa: number, spare = 0) {
  let floor = 0
  for (let f = 1; f <= LEVELS; f++) if (floorY(f) + TAP <= headOf(mpa - spare)) floor = f
  return floor
}
/** Height of the water in the riser, from the street alone and with the pump. */
export const LOW = headOf(MAIN_MPA), HIGH = ROOF - .9
export const levelAt = (pumped: number) => lerp(LOW, HIGH, bound(pumped))

const RISER: P = [6, 0, 6.25], PUMP: P = [15.2, 0, 8.1]
/** One pipe, drawn far too thick, from the street to the top floor. */
export function waterline(parent: T.Object3D) {
  const root = new T.Group(), fixed = group(root)
  parent.add(root)
  const seconds = { value: 0 }, on = { value: 1 }
  const flow = (speed: number) => {
    const m = new T.MeshStandardMaterial({ color: 0x1f8fd6, roughness: .2, metalness: .1, emissive: 0x0b62b4, emissiveIntensity: .55 })
    m.userData.noBatch = true
    m.onBeforeCompile = s => {
      s.uniforms.uSeconds = seconds; s.uniforms.uOn = on
      s.vertexShader = 'varying float vAlong;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vAlong = ${speed > 0 ? '(modelMatrix * vec4(position, 1.)).y' : 'position.x - position.z * .8'};`)
      s.fragmentShader = 'uniform float uSeconds, uOn;\nvarying float vAlong;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float dash = smoothstep(.52, .9, sin(vAlong * 1.5 - uSeconds * mix(.6, 5., uOn)));
  totalEmissiveRadiance += vec3(.18, .50, .78) * dash * mix(.25, .8, uOn);`)
    }
    return m
  }
  const glass = mat(0xd8ecf2, .06, .1, { transparent: true, opacity: .27, depthWrite: false })
  const steel = 0x8b9aa0, dark = 0x2c3a40, blue = 0x2476b8
  const bottom = 1.1
  // The riser stands in front of the wall between the two homes.
  const casing = mesh(root, new T.CylinderGeometry(.62, .62, HIGH - bottom + .9, 24, 1, true), glass, [RISER[0], (HIGH + bottom + .9) / 2, RISER[2]])
  casing.renderOrder = 3
  const column = mesh(root, new T.CylinderGeometry(.47, .47, 1, 20), flow(1), [RISER[0], 0, RISER[2]])
  column.castShadow = false
  for (let f = 1; f <= LEVELS; f++) {
    const y = floorY(f) + TAP
    for (const s of [-1, 1]) rod(fixed, [RISER[0] + s * .6, y, RISER[2]], [RISER[0] + s * .6, y, 4.7], .1, steel)
    rod(fixed, [RISER[0], y - .1, RISER[2]], [RISER[0], y + .1, RISER[2]], .68, f % 4 === 0 ? blue : 0xb9c6ca, undefined, 20)
  }
  // From the main in the street, past the pump, to the foot of the riser.
  const y = .62
  pipe(root, [[21.5, y, 57], [21.5, y, 12.6], [PUMP[0] + 1.4, y, PUMP[2] + 1.8], [PUMP[0] + 1.4, y, PUMP[2]]], .4, flow(0), undefined, 1.6, 12)
  pipe(root, [[PUMP[0] - 1.5, y, PUMP[2]], [RISER[0], y, PUMP[2]], [RISER[0], y, RISER[2]], [RISER[0], 1.6, RISER[2]]], .4, flow(0), undefined, .8, 12)
  for (let z = 16; z < 56; z += 4.6) rod(fixed, [21.5, y, z - .16], [21.5, y, z + .16], .47, steel, undefined, 18)
  // The pump: a flanged casing, a finned motor and a lamp that says whether it runs.
  const plinth = group(fixed, [PUMP[0], 0, PUMP[2]])
  box(plinth, [0, .16, 0], [5.4, .32, 3.4], 0xcfc6b5, .05)
  for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) box(plinth, [s * 2.5, 1.75, z], [.12, 3.2, .12], dark)
  box(plinth, [0, 3.42, 0], [5.8, .18, 3.8], 0x6d5140, .04)
  rod(plinth, [-.2, 1.05, -.1], [.75, 1.05, -.1], .92, blue, undefined, 32)
  rod(plinth, [.75, 1.05, -.1], [.95, 1.05, -.1], 1.02, steel, undefined, 32)
  rod(plinth, [-.62, 1.05, -.1], [-.2, 1.05, -.1], .34, steel, undefined, 20)
  rod(plinth, [-2.2, 1.05, -.1], [-.62, 1.05, -.1], .66, 0x2f7d74, undefined, 28)
  for (let i = 0; i < 9; i++) rod(plinth, [-2.1 + i * .17, 1.05, -.1], [-2.02 + i * .17, 1.05, -.1], .75, 0x3b8c82, undefined, 28)
  for (const x of [-1.9, -.9, .4]) box(plinth, [x, .4, -.1], [.32, .5, 1.1], dark, .03)
  shade(plinth, [0, .335, 0], 5.2, 3.2, .4)
  for (const z of [-1.5, 1.5]) mesh(root, new T.PlaneGeometry(4.9, 2.9), glass, [PUMP[0], 1.8, PUMP[2] + z]).renderOrder = 4
  const fan = group(root, [PUMP[0] - 2.24, 1.05, PUMP[2] - .1])
  for (let i = 0; i < 5; i++) {
    const blade = box(fan, [0, 0, 0], [.05, 1.15, .2], 0xdfe7e4, .02)
    blade.rotation.x = i * Math.PI / 5
  }
  const lampOn = new T.MeshStandardMaterial({ color: 0x334036, emissive: 0x47e08a, emissiveIntensity: 2 })
  const signal = mesh(root, new T.SphereGeometry(.26, 16, 12), lampOn, [PUMP[0] + 2, 3.86, PUMP[2] + 1.4])
  root.traverse(o => { o.raycast = () => {} })
  let turn = 0
  return {
    root, lamp: signal,
    update(show: boolean, level: number, pumping: number, t: number, dt: number) {
      root.visible = show
      if (!show) return
      seconds.value = t
      on.value = pumping
      turn += dt * pumping * 9
      fan.rotation.x = turn
      column.scale.y = Math.max(.1, level - bottom)
      column.position.y = (level + bottom) / 2
      lampOn.emissive.setHex(pumping > .5 ? 0x47e08a : 0xff5a36)
      lampOn.emissiveIntensity = 2.2
    },
  }
}
