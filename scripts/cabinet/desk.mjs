import { Work, turned, samples, tau, bead } from './stock.mjs'
import * as T from 'three'

// The plan is ruled in quarters of a millimetre, just like the case.
// The rubbed pencil has been sharpened down to 122 mm. A flat rests on
// the desk. The cap, ferrule and two flashes all share its centreline.
export function desktop({ pencil: [x, z, angle], cup, chest }) {
  const work = new Work(20)
  const pencil = [x, 14, z]
  function part(profile, kind, n = 72) {
    const m = turned(profile, n).rotateZ(n === 6 ? Math.PI / 6 : 0)
    if (n === 6) {
      const faces = m.toNonIndexed()
      faces.computeVertexNormals()
      work.add(faces.rotateY(Math.PI / 2 + angle), kind, ...pencil)
    } else work.add(m.rotateY(Math.PI / 2 + angle), kind, ...pencil)
  }
  if (chest === 'nature') {
    // A 16 cm ink brush, its bamboo handle joined to two dark horn caps.
    // Use the two caps as feet so the soft tip misses the desk.
    part(
      [
        [0, -269],
        [12, -269],
        [12.7, -268],
        [12.15, -200],
        [12.94, 44],
        [12.61, 181],
        [12.3, 198],
        [0, 198],
      ],
      61,
    )
    part(
      [
        [0, -303],
        [6, -302],
        [10, -299],
        [13.62, -296],
        [14, -293],
        [14, -268],
        [13.4, -266],
        [0, -266],
      ],
      63,
    )
    part(
      [
        [0, 192],
        [13.1, 192],
        [14, 194],
        [14, 224],
        [13.6, 225],
        [12.84, 226],
        [0, 226],
      ],
      63,
    )
    for (const t of [-280, -271, 197, 203, 217])
      part(
        [
          [13.8, t],
          [14.24, t + 0.5],
          [14.24, t + 1.87],
          [13.81, t + 2.25],
        ],
        65,
      )
    // Slightly hollow bundle behind an ink-stained fine point.
    part(
      [
        [0, 225],
        [11.63, 225],
        [11.84, 234],
        [11.87, 242],
        [11.1, 255],
        [10.7, 263],
        [9.7, 274],
        [8.27, 283],
        [6.34, 293],
        [3.61, 305],
        [1.2, 318],
        [0.4, 327],
        [0, 328],
      ],
      62,
    )
    return work
  }
  const r = 14 / Math.cos(Math.PI / 6)
  part(
    [
      [r, -166],
      [r, 172],
    ],
    61,
    6,
  )
  // The sharpener cuts a cone into the hexagonal paint. Its boundary
  // reaches farther along the centre of each flat than at the vertices.
  const skin = [],
    wood = []
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * tau) / 6
    const point = (f, z) => [14 * Math.cos(a) - f * Math.sin(a), 14 * Math.sin(a) + f * Math.cos(a), z]
    for (let j = 0; j < 20; j++) {
      const x = 14 * Math.tan(Math.PI / 6) * (j / 10 - 1),
        y = 14 * Math.tan(Math.PI / 6) * ((j + 1) / 10 - 1)
      const line = (v) => 237 - 3.92 * Math.hypot(14, v) + Math.sin(v * 1.8 + i) * 0.67
      const corner = (v) => point(v, line(v))
      const end = (v) => {
        const [u, w] = point(v, 0),
          k = 3.9 / Math.hypot(14, v)
        return [u * k, w * k, 221.7 + 0.48 * Math.sin(v * 1.4 + i)]
      }
      skin.push(...point(x, 172), ...point(y, 172), ...corner(y), ...point(x, 172), ...corner(y), ...corner(x))
      wood.push(...corner(x), ...corner(y), ...end(y), ...corner(x), ...end(y), ...end(x))
    }
  }
  for (const [p, k] of [
    [skin, 61],
    [wood, 62],
  ]) {
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    mesh.computeVertexNormals()
    work.add(mesh.rotateY(Math.PI / 2 + angle), k, ...pencil)
  }
  part(
    [
      [0, 218],
      [4.03, 218],
      [3.97, 221.7],
      [0.89, 235.66],
      [0, 236],
    ],
    63,
    32,
  )
  part(
    [
      [0, -252],
      [10, -252],
      [12, -250],
      [13.48, -247.8],
      [13.48, -212],
    ],
    64,
  )
  const band = [
    [12, -219],
    [13, -219],
    [14, -217],
  ]
  for (const z of [-213, -207, -200, -193, -183, -176]) {
    if (z === -200 || z === -193) {
      band.push([14, z - 1.45], [13.1, z - 1.28], [13.1, z + 1.28], [14, z + 1.45])
      // Recessed enamel, flush with the brass and clear of the desk.
      part(
        [
          [13.04, z - 1.24],
          [13.96, z - 1.1],
          [14, z - 0.59],
          [14, z + 0.59],
          [13.96, z + 1.1],
          [13.04, z + 1.24],
        ],
        63,
      )
    } else band.push([14, z - 2], [13.17, z - 1], [13.17, z], [14, z + 1])
  }
  band.push([14, -167], [13.625, -166], [0, -166])
  part(band, 65, 48)
  // Translucent celadon, with a foot ring, a recessed foot, a fine lip
  // and a tea meniscus. Just a portion of the rim enters the picture.
  if (cup.length) {
    const centre = [cup[0], 0, cup[1]]
    const add = (profile, k) => work.add(turned(profile, 128).rotateX(-Math.PI / 2), k, ...centre)
    add(
      [
        [0, 9],
        [69, 9],
        [71, 7],
        [72, 2],
        [74, 0.4],
        [81, 0],
        [84, 0.6],
        [85, 1.9],
        [86, 7],
        [88, 10],
        [101, 15],
        [117, 24],
        [130, 37],
        [140, 54],
        [147, 76],
        [152, 105],
        [155, 136],
        [157, 152],
        [159, 162],
        [159.1, 164],
        [158.2, 166],
        [156, 166.7],
        [154, 166.5],
        [152, 164.4],
        [150.7, 157],
        [147, 131],
        [143, 108],
        [137, 84],
        [130, 65],
        [122, 50],
        [112, 39],
        [97, 30],
        [75, 24],
        [52, 21],
        [0, 21],
      ],
      66,
    )
    add(
      [
        [146.3, 122.6],
        [145, 121.3],
        [141, 120.7],
        [136, 120.5],
        [0, 120.5],
      ],
      67,
    )
    for (const h of [158, 151])
      work.add(bead(h === 158 ? 158.36 : 156.9, 1.25, 128).rotateX(Math.PI / 2), 68, centre[0], h, centre[2])
  }
  return work
}
