import * as T from 'three'
import { Batch, group, panel, pi, type XYZ } from './craft'
import { clamp, fade, lerp, STAND } from './model'
import { signTexture } from './pavement'

export const LOBBY = 4.4
const pivot = -10.25
export const GATE = -13.5
const joint = 3.83

// Run the service stairs along the facade, clear of the road under the bridge.
export const SERVICE_STAIRS = { x: 30.22, z: -11.89, width: 1.14, landing: .98, count: 19, tread: .251 }

/** Normalised gate walk from terminal to the aisle, also used for deplaning. */
export function bridgeWalk(f: number, z = 0) {
  const u = clamp(f)
  const a = clamp(u / .64), b = clamp((u - .64) / .29)
  return {
    x: lerp(32, STAND.door, a),
    y: lerp(LOBBY, joint, a) - (joint - STAND.sill) * b,
    z: z + lerp(GATE, pivot, a) + (-1.94 - pivot) * b + 1.94 * clamp((u - .93) / .07),
    yaw: lerp(-pi + .1763, -pi / 2, fade(u, .605, .676)),
  }
}

const trim = '#dfe3e3', steel = '#687e89', carbon = '#293a47', cyan = '#6294a7', yellow = '#ecab2c'

function section(parent: T.Group, from: XYZ, to: XYZ, detail: boolean, movable: boolean) {
  const xyz = new T.Vector3(...to).sub(new T.Vector3(...from))
  const length = Math.hypot(xyz.x, xyz.z)
  const s = group(parent, ...from)
  s.rotation.y = -Math.atan2(xyz.z, xyz.x)
  const room = group(s)
  room.rotation.z = Math.atan2(xyz.y, length)
  const roof = group(room)
  const frame = new Batch(), lid = new Batch()
  const w = movable ? 2.23 : 2.73, h = movable ? 2.5 : 2.82
  const n = detail ? Math.round(length / 1.46) : 6
  frame.box(length / 2, -.17, 0, length, .34, w, trim)
  frame.box(length / 2, .01, 0, length, .018, w - .1, '#616e73', 'matte')
  lid.box(length / 2, h, 0, length + .07, .17, w + .1, '#d3dcdf')
  for (let i = 0; i <= n; i++) {
    const x = i / n * length
    if (detail) {
      lid.box(x, h + .09, 0, .046, .035, w + .1, steel)
      lid.box(x, h - .11, 0, .081, .062, w - .15, trim)
      if (i < n) lid.box(x + length / (2 * n), h - .117, 0, .82, .028, .13, '#fff4d2', 'lit')
      frame.box(x, .025, 0, .026, .025, w - .1, '#3e494d')
    }
    for (const k of [-1, 1]) {
      const z = (w / 2 - .064) * k
      lid.box(x, h / 2, z, .084, h, .098, trim)
      if (i < n && detail) {
        const X = x + length / n, y = i % 2 ? h - .2 : .47
        lid.beam([x, y, z + k * .046], [X, h + .27 - y, z + k * .046], .054, trim, 'paint', true)
      }
      if (i) continue
      frame.box(length / 2, .19, z, length, .38, .1, trim)
      frame.box(length / 2, .432, z, length, .083, .11, steel, 'steel')
      lid.box(length / 2, h - .113, z, length, .216, .12, trim)
      lid.box(length / 2, h / 2, z, length, h - .41, .018, cyan, 'glass')
      if (detail) {
        frame.box(length / 2, -.29, z, length, .05, .15, carbon)
        lid.box(length / 2, h - .032, z, length, .084, .14, '#106776')
        lid.beam([0, 1, z - k * .15], [length, 1, z - k * .15], .028, '#c1c7c5')
        lid.box(length / 2, 1.26, z, length, .029, .04, '#d1e3e7')
      }
    }
  }
  frame.finish(room, detail); lid.finish(roof, detail)
  return { s, roof }
}

export function jetway(parent: T.Group, detail = true) {
  const root = group(parent)
  const A = section(root, [32, LOBBY, GATE], [STAND.door, joint, pivot], detail, false)
  const B = section(root, [STAND.door, joint, pivot], [STAND.door, STAND.sill, -2.37], detail, true)
  const base = new Batch(), collar = new Batch(), truck = new Batch()
  const cart = group(root, STAND.door, 0, 0)
  const head = group(cart, 0, STAND.sill, 0)
  const X = STAND.door
  const shell = group(root), end = group(cart), cover = group(head)
  const junction = new Batch(), cap = new Batch(), seal = new Batch()
  base.box(X, 1.75, pivot, 1.19, 3.5, 1.14, steel)
  base.box(X, .25, pivot, 2.25, .5, 2.25, '#d0d2d2')
  base.box(X, 3.55, pivot, 3.49, .56, 3.47, trim)
  for (const k of [-1, 1]) {
    if (k < 0) junction.box(X + k * 1.6, 5.16, pivot - .3, .13, 2.79, 2.79, trim)
    junction.box(X + k * 1.5, 5.15, pivot + 1.29, .14, 2.8, .16, steel)
    base.box(X + k * .61, 1.16, pivot - .58, .2, 1.92, .21, yellow)
    truck.box(k * .84, 1.65, -1.24, .39, 2.66, .39, trim)
    truck.box(k * .84, 2.76, -1.24, .27, 1.48, .27, steel, 'steel')
    truck.box(k * .84, 1.65, -1.24, .42, .13, .43, yellow)
    truck.beam([k * .45, .32, -1.27], [k * 1.08, .32, -1.27], .324, '#202528', 'matte')
    truck.beam([k * .98, .32, -1.27], [k * 1.11, .32, -1.27], .161, trim)
    truck.box(k * 1.1, 3.84, 0, .146, .84, 1.17, steel)
    cap.box(k * 1.075, 4.9, 0, .11, 1.41, 1.07, '#1d4353', 'glass')
    cap.box(k * 1.1, 4.8, -.58, .16, 2.53, .16, trim)
    if (detail) {
      truck.box(k * 1.19, 3.88, 0, .06, .1, 1.08, yellow)
      for (let j = 0; j < 9; j++) {
        const dz = (j - 4) * .064
        seal.box(k * (.817 + (j % 2) * .056), 1.15, dz + .68, .172, 2.3, .069, j % 2 ? '#3b464c' : '#737d82', 'matte')
        seal.box(0, 2.29 + (j % 2) * .054, dz + .68, 1.88, .16, .066, j % 2 ? '#445059' : '#222931', 'matte')
      }
      collar.box(k * .84, .22, .93, .23, .38, .12, yellow)
    }
  }
  junction.box(X, 5.18, pivot - 1.58, 3.18, 2.84, .11, '#82a7b1', 'glass')
  junction.box(X - 1.64, 5.16, pivot, .13, 2.71, 3.12, trim)
  junction.box(X, 6.62, pivot, 3.58, .26, 3.54, trim)
  truck.box(0, .7, -1.26, 2.08, .28, 1.12, steel)
  truck.box(0, 3.2, .17, 2.5, .46, 1.47, trim)
  cap.box(0, 5.86, -.04, 2.45, .26, 1.56, trim)
  truck.box(0, 3.41, .56, 1.54, .073, 1.19, '#636867')
  if (detail) {
    const { x, z, width, landing, count, tread } = SERVICE_STAIRS
    const height = lerp(LOBBY, joint, (32 - x) / (32 - X))
    const rise = height / (count + 1), top = z + landing, foot = top + count * tread
    const door = new Batch()
    door.box(2.05, 1.14, -1.47, 1.04, 2.28, .094, steel)
    door.box(2.05, 1.14, -1.53, .94, 2.19, .067, trim)
    door.box(2.05, 1.56, -1.57, .64, .82, .033, '#264654', 'glass')
    door.box(1.76, .98, -1.61, .29, .043, .079, carbon)
    door.finish(A.roof, true)
    base.box(x, height - .078, z + landing * .5, width, .156, landing, steel, 'steel')
    for (let i = 1; i <= count; i++) {
      const y = height - i * rise, at = top + (i - .5) * tread
      base.box(x, y - .036, at, width, .072, tread + .015, '#909a9e', 'steel')
      base.box(x, y + .004, at + .10, width, .011, .045, yellow)
    }
    for (const k of [-1, 1]) {
      const side = x + k * width * .47
      base.beam([side, height - .15, top], [side, .083, foot], .084, steel, 'steel', true)
      base.beam([side, .04, top], [side, height, top], .067, steel)
      for (const h of [.51, .99]) {
        base.beam([side, height + h, z + .21], [side, height + h, top], .029, yellow)
        base.beam([side, height + h, top], [side, rise + h, foot], .029, yellow)
      }
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, y = lerp(height, rise, t), at = lerp(top, foot, t)
        base.beam([side, y - .15, at], [side, y + 1, at], .031, yellow)
      }
    }
    for (let i = 0; i < 6; i++) {
      base.box(13.76, .54 + .11 * i, pivot - .625, 1.2, .06, .05, i % 2 ? carbon : yellow)
    }
    const placard = signTexture('BAYPORT', '#09556a', '#fbf7e6', 56, 'INTERNATIONAL', 4)
    for (const k of [-1, 1]) panel(A.roof, placard, 3.93, .99, [8.2, .96, 1.475 * k], k === 1 ? 0 : pi, 0, true)
  }
  base.finish(root, detail); truck.finish(cart, detail); collar.finish(head, detail)
  junction.finish(shell, detail); cap.finish(end, detail); seal.finish(cover, detail)
  function update(ext: number, cut = false) {
    const tip = lerp(-6.7, -2.86, ext)
    B.s.scale.x = (tip - pivot) / (-2.37 - pivot)
    cart.position.z = tip
    A.roof.visible = B.roof.visible = shell.visible = end.visible = cover.visible = !cut
  }
  update(1)
  return { root, update }
}
