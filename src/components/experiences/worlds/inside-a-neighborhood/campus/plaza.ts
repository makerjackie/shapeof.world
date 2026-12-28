import * as T from 'three'
import { bake, box, group, mat, rod, shade } from '../kit'
import { plaza } from '../folk'
import { ink, type Holder } from './drawing'

/** The square inside the south gate, where people exercise and dance. */
export function square(parent: Holder) {
  const g = group(parent, [plaza.x, 0, plaza.z], 'garden'), { w, d } = plaza
  box(g, [0, .03, 0], [w + .5, .1, d + .5], 0x9f8f7a)
  const n = Math.round(w), m = Math.round(d), tile = new T.InstancedMesh(new T.BoxGeometry(), mat(0xffffff, .84, 0), n * m)
  const at = new T.Matrix4(), c = new T.Color()
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const x = (i + .5 - n / 2) * w / n, z = (k + .5 - m / 2) * d / m, r = Math.hypot(x, z * 1.1)
    const tint = r < 1.1 ? 0xb4654a : Math.abs(r - 3) < .55 ? 0xb98668 : i === 0 || k === 0 || i === n - 1 || k === m - 1 ? 0xb98668 : (i + k) % 2 ? 0xdccfb9 : 0xd2c3ab
    tile.setMatrixAt(i * m + k, at.makeScale(w / n - .02, .05, d / m - .02).setPosition(x, .08, z))
    tile.setColorAt(i * m + k, c.setHex(tint))
  }
  tile.receiveShadow = true
  tile.computeBoundingSphere()
  // Benches along the north edge and a loudspeaker on a trolley for the dancers.
  for (const x of [-9, -3.4, 3.4, 9]) {
    for (const s of [-1, 1]) box(g, [x + s * .8, .3, -d / 2 + .5], [.12, .42, .46], ink)
    for (let k = 0; k < 4; k++) box(g, [x, .54, -d / 2 + .31 + k * .13], [2.1, .06, .11], k % 2 ? 0x996336 : 0xc18e55)
    shade(g, [x, .11, -d / 2 + .5], 2.9, 1.5, .4)
  }
  box(g, [-6.6, .52, 1.9], [.42, .72, .36], 0x22282c, .03)
  for (const y of [.38, .68]) rod(g, [-6.36, y, 1.9], [-6.38, y, 1.9], .13, 0x59676c, undefined, 18)
  bake(g)
  g.add(tile)
}
