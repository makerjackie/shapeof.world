import * as T from 'three'
import { Parts, Pools, place, steel, rail, ink, ivory } from './geometry'
import { FLOOR, type Demand } from './model'

/** A separate teaching rack on the lab floor. The peak count is encoded with
 * sealed samples here. Patients in the image waiting area are counted separately. */
export function labBacklog() {
  const root = new T.Group()
  root.position.set(-9.338, FLOOR, 2.497)
  const shelf = new Parts(), glass = new Parts(), shade = new Pools()
  shelf.soft('#839b9e', 0, .719, 0, 7.278, .109, .722, .046, 'alloy')
  shelf.soft(ink, 0, .813, 0, 7.055, .088, .633, .029)
  for (let j = 0; j < 4; j++) {
    const x = -3.291 + j * 2.194
    shelf.bar(rail, [x, .05, 0], [x, .707, 0], .054)
    shelf.box(steel, x, .05, 0, .157, .084, .663, 'alloy')
    shade.add(x, .014, 0, 1.17, 1.092, '#0f2231')
  }
  for (let i = 0; i < 16; i++) {
    const x = (i - 7.5) * .436
    shelf.box(i % 4 ? '#546d75' : steel, x, .875, 0, .416, .059, .654, 'alloy')
    shelf.box(ivory, x, .741, .362, .317, .043, .014)
  }
  shelf.finish(root)
  shade.finish(root, true)
  glass.cyl('#752e35', 0, .154, 0, .094, .29, 'enamel', undefined, 14)
  glass.cyl(ivory, 0, .189, 0, .097, .135, 'matte')
  glass.cyl('#f07351', 0, .367, 0, .12, .135, 'lamp')
  glass.cyl('#ffb174', 0, .429, 0, .114, .027, 'lamp')
  const bottle = glass.finish()
  const rows: T.InstancedMesh[] = []
  const obj = new T.Object3D()
  for (const item of bottle.children as T.Mesh[]) {
    const mesh = place(root, new T.InstancedMesh(item.geometry, item.material, 32))
    for (let i = 0; i < 32; i++) {
      obj.position.set((i % 16 - 7.5) * .436, .905 + Math.floor(i / 16) * .197, i < 16 ? .151 : -.151)
      obj.updateMatrix(); mesh.setMatrixAt(i, obj.matrix)
    }
    rows.push(mesh)
  }
  return {
    root,
    update(busy: boolean, demand: Demand) {
      const n = demand.rows.analysis.peak
      root.visible = busy && n > 0
      if (root.visible) for (const mesh of rows) mesh.count = Math.min(n, 32)
    },
  }
}
