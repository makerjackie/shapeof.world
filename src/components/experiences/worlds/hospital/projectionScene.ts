import * as T from 'three'
import { Parts, clearDrafts, panel, texture, signal, steel, gold, rail, X, type V } from './geometry'
import { TAU } from './model'
import { drawDensity } from './imaging/sections'
import { ANGLES, createReconstruction } from './tomography'

/** The dial below the image is an abstract parallel-beam teaching instrument.
 * It is deliberately separated from the cutaway of the real fan-beam scanner. */
export function createDial() {
  const root = new T.Group()
  const b = new Parts()
  b.cyl('#1a1f22', 0, -.156, 0, 2.491, .27, 'enamel', undefined, 96)
  b.loop(rail, 0, -.003, 0, 2.471, .05, 'alloy', X, 96)
  b.loop('#aeb6b6', 0, -.001, 0, 1.925, .013, 'lamp', X, 96)
  b.loop(steel, 0, -.002, 0, 2.117, .019, 'alloy', X, 96)
  for (let i = 0; i < ANGLES; i++) {
    const a = i * TAU / ANGLES
    b.at(0, 0, 0, a)
    b.box(i % 15 ? '#657e92' : '#b0ffed', 0, 0, 2.325, .018, .02, i % 15 ? .118 : .236, 'lamp')
    b.back()
  }
  b.finish(root)
  const image = texture(512, 512, () => {})
  const c = (image.image as HTMLCanvasElement).getContext('2d')!
  const tile = panel(root, image, 0, .002, 0, 3.962, 3.962)
  tile.rotation.x = -Math.PI / 2
  const rays = new Parts()
  for (const i of [-1, 1]) {
    rays.box('#122331', 0, .141, i * 2.235, 2.522, .238, .173)
    rays.box(i > 0 ? signal : gold, 0, .207, i * 2.147, 2.308, .059, .031, 'lamp')
    for (let j = 0; j < 19; j++) {
      rays.box(steel, (j - 9) * .121, .251, i * 2.238, .098, .033, .091, 'alloy')
    }
  }
  const cradles = rays.finish(root)
  const lines = new Float32Array(13 * 6)
  for (let j = 0; j < 13; j++) lines.set([.168 * (j - 6), .135, -2.158, .168 * (j - 6), .135, 2.158], j * 6)
  const geo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(lines, 3))
  const beam = new T.LineSegments(geo, new T.LineBasicMaterial({
    color: 0xffb26a, transparent: true, opacity: .277, depthWrite: false,
  }))
  beam.renderOrder = 4; cradles.add(beam)
  const marks = new T.InstancedMesh(new T.BoxGeometry(.025, .028, .201),
    new T.MeshBasicMaterial({ color: 0xe9e6dd }), ANGLES * 2)
  const o = new T.Object3D()
  root.add(marks)
  const render = createReconstruction(drawDensity)
  const pin: V = [0, .126, -2.047]
  const bars = new T.InstancedMesh(new T.BoxGeometry(.079, .021, 1),
    new T.MeshBasicMaterial({ color: 0xf1eee6 }), 39)
  bars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  bars.frustumCulled = false
  cradles.add(bars)
  let lastAngle = -1
  let prev = 0
  clearDrafts()
  return {
    root, pin,
    update(t: number, progress: number) {
      const count = Math.round(progress * (ANGLES - 1)) + 1
      if (count !== prev) {
        render(c, count); image.needsUpdate = true
        for (let i = 0; i < count * 2; i++) {
          const a = -Math.floor(i * ANGLES / count) * Math.PI / ANGLES
          o.position.set(2.311 * Math.sin(a), .023, 2.311 * Math.cos(a))
          o.rotation.y = a; o.updateMatrix(); marks.setMatrixAt(i, o.matrix)
        }
        marks.count = 2 * count; marks.instanceMatrix.needsUpdate = true
        prev = count
      }
      const i = Math.floor((t * .276 % 1) * count)
      const angle = Math.floor(i * ANGLES / count)
      if (angle !== lastAngle) {
        // In the horizontal plane, image y increases along +z. The rays
        // at angle a must point along (-sin(a), cos(a)), perpendicular
        // to the projected coordinate x cos(a) + z sin(a).
        const a = -angle * Math.PI / ANGLES
        cradles.rotation.y = a
        pin[0] = -2.047 * Math.sin(a); pin[2] = -2.047 * Math.cos(a)
        for (let j = 0; j < bars.count; j++) {
          const u = j / (bars.count - 1)
          const len = .007 + render.profile(angle, u) * .87
          o.position.set((u - .5) * 3.962, .272, 2.115 - len / 2)
          o.rotation.y = 0; o.scale.set(1, 1, len); o.updateMatrix()
          bars.setMatrixAt(j, o.matrix)
        }
        o.scale.set(1, 1, 1)
        bars.instanceMatrix.needsUpdate = true; lastAngle = angle
      }
      beam.material.opacity = .168 + .065 * Math.sin(t * 4.419)
    },
  }
}
