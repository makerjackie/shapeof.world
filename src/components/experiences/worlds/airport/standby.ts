import * as T from 'three'
import { Batch, pi, random, type XYZ } from './craft'

/** Closed carts are staged in the strip between adjacent aircraft safety
 * envelopes. The two rows beside A12 are close enough to see under the roof. */
export function reserveCarts(scene: T.Scene, yard: Batch, map: T.Texture) {
  const rand = random(102)
  const contacts: [number, number, number, number][] = []
  const silver = '#bfc7ca', rail = '#647581', tyre = '#20262a', teal = '#146b72'
  const sides = [-1, 1]
  for (let i = -6; i <= 6; i++) {
    const z = i * 54 + 26.1
    const count = i ? 5 : 4
    const near = i === -1 || i === 0
    const last = 7 - (count - 1) * 4.24
    for (const side of sides) {
      const edge = z + side * 1.09
      yard.stripe(last - 2, edge, 9.14, edge, .105, '#ede8cd', .04)
      yard.stripe(9.14, edge, 9.14, z + side * .44, .105, '#ede8cd', .04)
    }
    for (let j = 0; j < count; j++) {
      const x = 7 - j * 4.24
      const light = rand() > .45
      contacts.push([x, z, 5.2, 2.98])
      if (!near) {
        yard.box(x, .44, z, 3.35, .18, 1.67, rail, 'steel')
        yard.box(x, 1.125, z, 3.35, 1.25, 1.67, light ? '#afb7ae' : '#466e7b', 'matte')
        yard.box(x, 1.725, z, 3.45, .103, 1.72, silver)
        for (const k of sides) {
          yard.box(x, .65, z + k * .851, 3.23, .109, .026, '#e2ac45')
          for (const l of sides)
            yard.beam([x + l * 1.2, .234, z + .53 * k], [x + l * 1.2, .234, z + .856 * k], .228, tyre, 'matte')
        }
        continue
      }

      // Axles and a continuous chassis rail. The drawbar of each following
      // cart meets the pintle of the cart in front. The first one folds up.
      yard.box(x, .496, z, 3.36, .136, 1.67, rail, 'steel')
      yard.box(x, .577, z, 3.26, .036, 1.59, '#3f484d', 'matte')
      yard.box(x, .359, z, 3.55, .132, .208, '#32404b')
      const eye: XYZ = j ? [x + 4.24 - 1.75, .371, z] : [x + 1.85, 1.22, z]
      for (const k of sides) {
        const end = x + k * 1.62
        yard.beam([x + 1.69, .371, z + k * .51], eye, .038, '#e5a527', 'paint')
        yard.box(end, 1.125, z, .06, 1.11, 1.55, teal)
        for (const t of [-.57, -.29, .29, .57])
          yard.box(end + k * .047, 1.10, z + t, .034, .98, .036, '#357b81')
        yard.box(end + .046 * k, 1.048, z, .035, .139, 1.52, '#e9ba4c')
        yard.box(end + .071 * k, .55, z, .072, .123, 1.73, silver, 'steel')
        const hub = x + k * 1.18
        yard.beam([hub, .24, z - .8], [hub, .24, z + .8], .063, '#27333c')
        for (const s of sides) {
          yard.box(end, 1.14, z + s * .785, .095, 1.16, .096, silver, 'steel')
          yard.box(end + .115 * k, .55, z + s * .59, .024, .075, .246, k > 0 ? '#f5b021' : '#c63029')
          yard.beam([hub, .24, z + s * .60], [hub, .24, z + s * .819], .238, tyre, 'matte')
          yard.beam([hub, .24, z + s * .819], [hub, .24, z + s * .832], .145, silver, 'steel')
          yard.beam([hub, .24, z + s * .832], [hub, .24, z + s * .864], .071, rail)
          contacts.push([hub, z + s * .70, .92, .63])
        }
      }
      yard.beam([eye[0], eye[1] - .057, z], [eye[0], eye[1] + .067, z], .064, '#665c4a', 'steel')
      yard.box(x, 1.743, z, 3.47, .079, 1.768, '#b5c1c6', 'steel')
      yard.box(x, 1.79, z, 3.31, .036, 1.63, '#d5d6cc')
      for (const s of sides) {
        // Alternating valleys and ridges pick up the low sun on the fabric.
        const curtain = light ? '#9aa9a5' : '#30616f'
        const open = (j + i + 1) % 3 === 0
        const width = open ? .524 : 3.17
        const fold = (n: number, y: number): XYZ =>
          [x + s * (-1.59 + n * width / 20), y, z + s * (.802 - (n % 2 ? .04 : 0))]
        for (let n = 0; n < 20; n++)
          yard.quad(fold(n, 1.674), fold(n, .615), fold(n + 1, .615), fold(n + 1, 1.674), curtain, 'matte')
        if (open) {
          yard.beam([x - 1.57, 1.605, z + s * .74], [x + 1.57, 1.605, z + s * .74], .064, curtain, 'matte')
          yard.box(x + .14, .826, z + s * .76, 2.92, .046, .046, '#4e5553')
        } else {
          for (const dx of [-1.35, -.47, .47, 1.35]) {
            yard.box(x + dx, 1.15, z + s * .814, .049, 1.103, .022, '#263b46', 'matte')
            yard.box(x + dx, .754, z + s * .835, .082, .13, .032, silver, 'steel')
          }
        }
        yard.box(x, 1.689, z + .838 * s, 3.36, .07, .052, teal)
        for (let n = -4; n <= 4; n++)
          yard.box(x + n * .347, .504, z + s * .842, .344, .062, .021, n % 2 ? '#eee9ce' : '#d64628')
      }
    }
  }

  // Reuse the same feathered footprint as the aircraft. One call for every
  // parked cart and the wheel contact patches of the two near rows.
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: .72,
    polygonOffset: true, polygonOffsetFactor: -1 })
  const footprints = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, contacts.length)
  const obj = new T.Object3D()
  obj.rotation.x = -pi / 2
  for (const [i, [x, z, w, h]] of contacts.entries()) {
    obj.position.set(x, w < 1 ? .067 : .059, z)
    obj.scale.set(w, h, 1)
    obj.updateMatrix()
    footprints.setMatrixAt(i, obj.matrix)
  }
  scene.add(footprints)
}
