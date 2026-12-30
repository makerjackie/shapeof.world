import * as T from 'three'
import { build, group, sign, TAU, seeded, type Workshop, type XYZ } from './workshop'
import { balustrade, type DetailBands } from './detail'
import { mark, trace } from './flow'
import { waterSheet, discharge, PUMPS, SPOUT_Y, OUTLET_Y } from './discharge'
import { clamp, mix, smooth } from './model'
import { ripples } from './ripples'
import type { StepId } from './story'

const teal = 0x2f7f86, iron = 0x7e8c90, pale = 0xd9d4c9, concrete = 0xc6c1b6
/** The river falls between these two levels from high to low water. */
export const tideLevel = (tide: number) => mix(1.5, 5.75, tide)
export const wellFloor = .84, wellTop = 8.3
/** Both pumps hang under the footway, clear of the traffic lanes. */
const pumps = PUMPS

function station(c: Workshop) {
  for (const [x, z] of pumps) {
    c.rod([x, 1.5, z], [x, 2.7, z], .62, teal, 'paint', 28)
    c.rod([x, 1.42, z], [x, 1.62, z], .74, iron, 'steel')
    c.rod([x, 2.62, z], [x, 2.8, z], .72, iron, 'steel')
    c.rod([x, 2.7, z], [x, 9.8, z], .3, 0x4d949a, 'paint', 24)
    for (const y of [4.4, 6.2, 8]) c.rod([x, y, z], [x, y + .16, z], .4, iron, 'steel', 20)
    // Motor on the deck, discharge elbow through the quay.
    c.rod([x, 9.86, z], [x, 10.1, z], .62, iron, 'steel')
    c.rod([x, 10.1, z], [x, 11.4, z], .5, teal, 'paint', 28)
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU
      c.rod([x + .5 * Math.sin(a), 10.2, z + .5 * Math.cos(a)], [x + .5 * Math.sin(a), 11.3, z + .5 * Math.cos(a)], .034, 0x4b969b, 'paint', 6)
    }
    c.rod([x, 11.4, z], [x, 11.52, z], .56, iron, 'steel')
    c.bend([[x, 8.05, z], [60.9, 8.05, z], [62.1, 8.05, z], [62.1, SPOUT_Y, z]], .3, 0x4d949a, 'paint', .8, 20)
    c.rod([62.1, SPOUT_Y + .12, z], [62.1, SPOUT_Y - .02, z], .36, iron, 'steel')
  }
  // Deck, light roof and cabinets.
  c.box(56.2, 9.5, 8.35, 7.8, .34, 3.3, pale, 'wall')
  c.box(56.2, 9.3, 4.8, 7.8, .2, 3.8, concrete, 'wall')
  for (const x of [52.7, 59.7]) for (const z of [6.95, 9.75]) c.box(x, 11.4, z, .16, 3.5, .16, 0x6d7b82, 'steel')
  c.box(56.2, 13.24, 8.35, 8.2, .2, 3.7, 0xe9e5db, 'wall')
  c.box(56.2, 13.02, 8.35, 7.6, .16, 3.2, 0x6d7b82, 'steel')
  c.box(56.2, 11.3, 6.86, 7, 3.3, .12, 0xdcd8cc, 'wall')
  for (let i = 0; i < 3; i++) {
    c.box(55.5 + i * .84, 10.6, 7.12, .78, 1.8, .4, 0xd6d8d0)
    c.box(55.5 + i * .84, 11.05, 7.33, .5, .3, .03, 0x24343b, 'black')
  }
  c.rail(52.7, 59.5, 9.68, 9.84, 0xd9a62b)
}

export function buildOutfall(parent: T.Group, detail: DetailBands) {
  const dock = group(parent, 'Tidal river and lift station')
  const rand = seeded(137)
  build(dock, 'Quays', c => {
    for (const s of [-1, 1]) {
      const x = 68.25 + s * 8.06
      c.box(x, 4.3, -14.5, .62, 11.5, 49, concrete, 'wall')
      c.box(x, 10.02, -14.5, .96, .3, 49, pale, 'wall')
      for (let z = -37; z < 10; z += 3) {
        c.box(x - s * .33, 4.2, z, .09, 10.4, .4, 0xb0ab9f, 'wall')
      }
    }
    balustrade(detail, dock, true, 48.2, [60.19,10.58,-14.5], [76.31,10.58,-14.5], rail => {
      for(const x of [60.19,76.31]){
        for (let i = 0; i <= 16; i++) rail.box(x, 10.6, -38.6 + 48.2*i/16, .07, .9, .07, 0x55636a, 'steel')
        for (const y of [10.55, 11.04]) rail.rod([x, y, -38.6], [x, y, 9.6], .035, 0x55636a, 'steel', 8)
      }
    })
    c.box(68.25, -1.2, -14.5, 15.6, .5, 49, 0x857c6d, 'wall')
    for (let i = 0; i < 60; i++) c.ellipsoid(61.6 + rand() * 13.4, -.9, 9.4 - rand() * 14, .25 + rand() * .5, .2 + rand() * .3, .3 + rand() * .4, [0x7f7769, 0x938a7b, 0x6b665c][i % 3], 'wall')
    // Gravity outlet through the quay, with its flap frame.
    c.rod([58.9, OUTLET_Y, 8.4], [61, OUTLET_Y, 8.4], .98, 0xb3aea2, 'wall', 36)
    c.rod([60.98, OUTLET_Y, 8.4], [61.02, OUTLET_Y, 8.4], .84, 0x2b3a3f, 'black', 36)
    c.rod([61.1, OUTLET_Y + 1.02, 7.5], [61.1, OUTLET_Y + 1.02, 9.3], .08, iron, 'steel')
    // Staff gauge on the cut end of the wall.
    for (let i = 0; i < 20; i++) c.box(60.19, .6 + i * .42, 10.02, i % 5 ? .22 : .42, .05, .03, i % 5 ? 0x4c4a44 : 0xb9402a)
    station(c)
  })
  const flap = build(dock, 'Non-return flap', c => {
    c.rod([.05, -1, 0], [.16, -1, 0], .95, teal, 'paint', 36)
    c.box(.2, -1, 0, .07, 1.6, .13, iron, 'steel')
    c.box(.2, -1, 0, .07, .13, 1.6, iron, 'steel')
  }, [61.06, OUTLET_Y + 1.02, 8.4])
  const water = waterSheet(15.4, 48.9)
  water.position.set(68.25, 2, -14.5)
  dock.add(water)
  const cut = (w: number, tint: [number, number, number][]) => {
    const uniforms = { clock: { value: 0 }, size: { value: new T.Vector2(w, 1) } }
    const [low, high] = tint.map(([r, g, b]) => `vec3(${r},${g},${b})`)
    const mesh = new T.Mesh(new T.PlaneGeometry(w, 1), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, uniforms,
      vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 st;\nuniform float clock;\nuniform vec2 size;\n' + ripples + `
        void main() {
          vec2 p = st * size;
          float swell = wetNoise(vec2(p.x * .7 - clock * .35, p.y * 2.1 + clock * .1));
          vec3 c = mix(${low}, ${high}, pow(st.y, .8));
          c += .07 * smoothstep(.55, .85, swell);
          float brim = 1. - smoothstep(0., .11, (1. - st.y) * size.y);
          c = mix(c, vec3(.94,.985,1.), brim * .9);
          gl_FragColor = vec4(c, mix(.90, .74, st.y) + .2 * brim);
          #include <colorspace_fragment>
        }
      `,
    }))
    mesh.renderOrder = 1
    dock.add(mesh)
    return (floor: number, level: number, x: number, z: number, t: number) => {
      const h = Math.max(.01, level - floor)
      mesh.scale.y = h
      mesh.position.set(x, floor + h / 2, z)
      uniforms.size.value.y = h
      uniforms.clock.value = t
    }
  }
  const river = cut(15.5, [[.10, .30, .36], [.24, .55, .60]])
  const wet = cut(6.9, [[.13, .42, .55], [.30, .66, .78]])
  const well = waterSheet(6.9, 6.9, false)
  dock.add(well)
  const rotors = pumps.map(([x, z]) => build(dock, 'Pump impeller', c => {
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU
      c.box(.3 * Math.cos(a), 0, .3 * Math.sin(a), .5, .07, .2, 0xe6b56b, 'steel', 0, .5, -a)
    }
  }, [x, 1.34, z]))
  const jets = discharge(dock)
  const lamps = pumps.map(([x, z]) => {
    const lamp = new T.Mesh(new T.SphereGeometry(.13, 14, 9), new T.MeshBasicMaterial({ color: 0x3fc26d, toneMapped: false }))
    lamp.position.set(x, 11.66, z)
    dock.add(lamp)
    return lamp
  })
  const lifts = pumps.map(([x, z], i) => {
    const path: XYZ[] = [[x, 1.7, z + .02], [x, 8.05, z + .02], [60.9, 8.05, z + .02], [62.1, 8.05, z + .02], [62.1, SPOUT_Y, z + .02]]
    return trace(dock, 'Lifted water ' + i, path, .33, 0x6fd7f2, ['tide', 'storm', 'outfall'], 5)
  })
  sign(dock, [56.2, 13.62, 10.28], 4.6, .66, '潮湾泵站  PUMP 02', '#2b5a5e', '#f6f1e2')
  build(dock, 'Sign frame', c => c.box(56.2, 13.62, 10.2, 4.8, .8, .1, 0x4c5a5e, 'steel'))
  mark(dock, 'outfall')
  let last = 0, turn = 0
  return (t: number, stage: StepId, tide: number, pump: number, fill: number, gravity: number, halted: boolean) => {
    const y = tideLevel(tide)
    water.position.y = y
    river(-.95, y, 68.25, 9.96, t)
    const level = mix(wellFloor + .5, wellTop, clamp(fill))
    well.position.set(56.3, level, 6.45)
    wet(wellFloor, level, 56.3, 9.9, t)
    water.material.uniforms.time.value = well.material.uniforms.time.value = t
    const falling = gravity * (1 - smooth(OUTLET_Y - 1.2, OUTLET_Y - .2, y))
    well.material.uniforms.power.value.set(.4 * pump, pump * .3)
    water.material.uniforms.power.value.set(pump, falling)
    flap.rotation.z = 1.2 * clamp(gravity)
    jets(t, y, pump, falling)
    turn = t < last ? 0 : (turn + Math.min(.2, t - last) * pump * 9) % TAU
    last = t
    for (const r of rotors) r.rotation.y = turn
    for (const l of lamps) l.material.color.setHex(halted ? 0xd8361f : pump > .1 ? 0x38c46a : 0xe9b23a)
    for (const lift of lifts) lift(t, stage, pump)
  }
}
