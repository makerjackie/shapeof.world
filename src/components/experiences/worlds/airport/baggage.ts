import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Batch, group, painted, panel, pi, shadow, type XYZ } from './craft'
import { lerp } from './model'
import { beltPose, beltY, diverter, neighbour, routeLength } from './connections'
import { signTexture } from './pavement'

const yellow = '#ffba0a', graphite = '#262c32', steel = '#a3b3b6'
const colors = ['#a24d45', '#67848b', '#c1b299', '#324c77', '#3c4d50', '#816853', '#3b3b52']

/** The same physical case moves from induction to the hold. Its colour is
 * for the visitor. A fictional, deliberately non-readable tag routes it. */
export function suitcase(map: T.Texture) {
  const root = group()
  const geo = new RoundedBoxGeometry(.734, .315, .487, 4, .069)
  const bag = new T.Mesh(geo, new T.MeshStandardMaterial({ color: yellow, roughness: .355, metalness: .14 }))
  bag.position.y = .17; bag.castShadow = bag.receiveShadow = true
  root.add(bag)
  const b = new Batch()
  for (const k of [-1, 1]) {
    for (let j = 1; j < 5; j++) {
      const z = j * .047 * k
      b.beam([-.284, .322, z], [.251, .322, z], .012, '#fbb50d', 'paint')
      b.beam([-.253, .32, z], [.247, .32, z], .008, '#dc960e', 'paint')
    }
    b.beam([-.315, .158, k * .243], [.315, .158, k * .243], .013, graphite, 'matte')
    b.beam([k * .367, .158, -.18], [k * .367, .158, .18], .013, graphite, 'matte')
    b.beam([-.307, .297, .107 * k], [.409, .297, .107 * k], .014, steel)
    for (const l of [-1, 1]) {
      const x = k * .32, z = l * .189
      b.orb(x, .058, z, .047, .044, .045, graphite)
      b.box(x, .04, z, .106, .032, .041, '#d7980e')
      for (let i = 0; i < 6; i++) {
        const u = i * pi / 12, v = (i + 1) * pi / 12
        b.beam([x + k * .047 * Math.sin(u), .158, l * (.18 + .063 * Math.cos(u))],
          [x + k * .047 * Math.sin(v), .158, l * (.18 + .063 * Math.cos(v))], .013, graphite, 'matte')
      }
      const wx = -.384
      b.beam([wx, .17 + .088 * k, z - .018], [wx, .17 + .088 * k, z + .018], .036, graphite, 'matte')
      b.beam([wx, .17 + .088 * k, z - .019], [wx, .17 + .088 * k, z + .019], .016, alloy)
    }
  }
  b.beam([.406, .295, -.119], [.406, .295, .119], .021, graphite)
  b.box(.026, .23, .246, .163, .038, .019, graphite)
  b.box(.022, .16, .251, .071, .024, .014, steel)
  b.box(.211, .254, .244, .084, .04, .011, graphite)
  b.box(.214, .255, .252, .041, .012, .006, steel)
  b.box(.044, .328, -.059, .154, .02, .077, '#bd7b14')
  b.box(.044, .34, -.059, .13, .01, .064, graphite)
  b.box(.075, .316, .159, .035, .091, .11, '#e8ebdf')
  b.finish(root, true)
  const tag = painted(512, 200, (g, w, h) => {
    g.fillStyle = '#fbfbf0'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#204b4d'; g.fillRect(0, 0, 133, h)
    g.fillStyle = '#fdf7db'; g.font = 'bold 58px Arial'; g.fillText('A12', 15, 95)
    g.font = 'bold 24px Arial'; g.fillText('TRANSFER', 4, 134, 126)
    g.fillStyle = '#12292d'; g.font = 'bold 69px Arial'; g.fillText('BY 218', 150, 81)
    g.font = '26px Menlo, monospace'; g.fillText('BAY AIR  /  017', 152, 119)
    for (let i = 0; i < 61; i++) g.fillRect(151 + i * 5.6, 132, 1.2 + (i * 71 % 4), 54)
    g.fillStyle = '#00a793'; g.fillRect(487, 0, 25, 200)
  })
  panel(root, tag, .336, .131, [.197, .358, .115], -.12, -pi / 2)
  shadow(root, map, 0, .008, 0, 1.02, .68, .81)
  return root
}
const alloy = '#b4c0c0'

function rollers() {
  return painted(256, 256, (g, w, h) => {
    g.fillStyle = '#263238'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 10; i++) {
      const y = i * 25.6
      const m = g.createLinearGradient(0, y, 0, y + 24)
      m.addColorStop(0, '#293840'); m.addColorStop(.28, '#758287')
      m.addColorStop(.61, '#9da4a3'); m.addColorStop(.94, '#475257')
      g.fillStyle = m; g.fillRect(0, y, w, 23)
    }
    g.fillStyle = '#c88430'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h)
  }, true)
}

/** Small fittings and a paper strip stay in one instance per suitcase. */
function hardware(count: number) {
  const b = new Batch()
  for (const k of [-1, 1]) {
    b.box(0, -.012, .239 * k, .566, .021, .009, graphite)
    b.box(.328 * k, -.012, 0, .007, .021, .383, graphite)
    for (const h of [-1, 1])
      b.beam([-.344, .079 * k, .164 * h], [-.344, .079 * k, .194 * h], .028, graphite, 'paint')
  }
  b.box(.045, .01, .243, .148, .049, .016, graphite)
  b.box(.348, .078, 0, .021, .024, .193, graphite)
  b.box(.193, .148, .076, .209, .012, .079, '#f0ede0', 'paint', -.085)
  b.box(.258, .155, .084, .033, .004, .079, '#237e8a', 'paint', -.085)
  for (let j = 0; j < 7; j++) b.box(.113 + j * .015, .155, .072, .007, .004, .056, graphite)
  const [proto] = b.finish(group())
  const trim = new T.InstancedMesh(proto.geometry, proto.material, count)
  trim.frustumCulled = false
  trim.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return trim
}

/** Inbound sorter. The A12 branch is curved; the other trays continue straight. */
export function sorter(scene: T.Scene, contact: T.Texture) {
  const root = group(scene), detail = new Batch(), belt = new Batch()
  const map = rollers(), along = map.clone()
  along.needsUpdate = true
  const m1 = new T.MeshStandardMaterial({ map, roughness: .52, metalness: .38 })
  const m2 = new T.MeshStandardMaterial({ map: along, roughness: .52, metalness: .38 })
  function span(x: number, z: number, length: number, yaw = 0) {
    const geo = new T.PlaneGeometry(1.06, length)
    const uv = geo.attributes.uv
    for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) * length)
    const ribbon = new T.Mesh(geo, yaw ? m2 : m1)
    ribbon.position.set(x, beltY - .003, z); ribbon.rotation.set(-pi / 2, yaw, 0, 'YXZ')
    ribbon.receiveShadow = true; root.add(ribbon)
    const pos = (u: number, v: number): [number, number] => [x + u * Math.cos(yaw) + v * Math.sin(yaw), z - u * Math.sin(yaw) + v * Math.cos(yaw)]
    belt.box(x, .716, z, 1.24, .296, length, '#253641', 'paint', yaw)
    for (const k of [-1, 1]) {
      const [X, Z] = pos(k * .91, 0)
      belt.box(X, .015, Z, .069, .011, length, '#bb8d3a', 'matte', yaw)
      for (let j = -length / 2 + 3; j < length / 2; j += 6) {
        const [a, b] = pos(k * .634, j)
        belt.box(a, .625, b, .1, .227, .417, '#78858c', 'paint', yaw)
        belt.box(a, .704, b, .135, .033, .26, graphite, 'paint', yaw)
        const [e, f] = pos(k * .697, j + .085)
        belt.box(e, .618, f, .035, .056, .066, '#a1f0a9', 'lit', yaw)
      }
    }
    for (const k of [-1, 1]) {
      const [X, Z] = pos(k * .57, 0)
      belt.box(X, .589, Z, .088, .136, length, '#e0a135', 'paint', yaw)
      for (let j = 0; j < length; j += 1.5) {
        const [a, b] = pos(k * .563, j - length / 2 + .75)
        belt.box(a, .36, b, .096, .72, .072, steel, 'steel', yaw)
        belt.box(a, .058, b, .158, .116, .24, graphite, 'matte', yaw)
        const gap = k === -1 && x === 44 && Math.abs(b + 22.5) < 2.86
        if (gap) continue
        belt.box(a, .9, b, .097, .166, 1.5, steel, 'steel', yaw)
        belt.box(a, .998, b, .058, .032, 1.5, '#426c80', 'paint', yaw)
      }
    }
  }
  for (const x of [40, 44, 48, 52.5, 56.5, 61]) {
    if (x === 40) span(x, -45.5, 39)
    else span(x, -26, 78)
  }
  span(36.5, -21, 9, -pi / 2)
  // A bank of live rollers leads out to the open side of the waiting dolly.
  // The last 2.32 m slope gently down to its deck.
  const bed = (x: number) => .715 + Math.min(1, Math.max(0, (x - 26.58) / 2.32)) * (beltY - .715)
  for (let j = 0; j < 46; j++) {
    const x = 31.94 - .118 * j
    belt.beam([x, bed(x) - .052, -21.53], [x, bed(x) - .052, -20.47], .054, j % 5 ? steel : '#818e98', 'steel')
  }
  for (const z of [-21.58, -20.42]) {
    for (const [a, b] of [[32.05, 28.9], [28.9, 26.58]]) {
      belt.beam([a, bed(a) - .103, z], [b, bed(b) - .103, z], .104, graphite, 'paint', true)
      belt.beam([a, bed(a) + .023, z], [b, bed(b) + .023, z], .041, yellow)
      belt.beam([b + .077, .04, z], [b + .077, bed(b) - .14, z], .06, steel, 'steel', true)
    }
  }
  for (let k = 0; k < 5; k++) belt.box(29.87 + k * .19, .713, -20.305, .092, .17, .01, '#f0b340', 'paint', 0, -.33)
  const stop = signTexture('A12', '#f3bd3b', '#1f3037', 78)
  panel(root, stop, 1.18, .59, [31.8, 2.63, -21.77], -pi / 2, 0, true)
  detail.beam([31.89, 2.63, -22.08], [31.89, 3.86, -22.08], .048, graphite)
  for (let j = 0; j <= 48; j++) {
    const a = j * pi / 96
    const pt = (radius: number, h: number): XYZ => [41 + radius * Math.cos(a), h, -24 + radius * Math.sin(a)]
    // Stop at the edge of the live through belt, leaving its path open.
    const limit = Math.min(3.57, 2.47 / Math.max(.001, Math.cos(a)))
    if (limit > 2.426) belt.beam(pt(2.42, beltY - .034), pt(limit, beltY - .034), .038, steel)
    for (const r of [2.43, 3.58]) {
      const p = pt(r, .78)
      if (r > 3 && p[0] > 43.44) continue
      belt.box(...p, .102, .28, .146, '#2c5264', 'steel', -a)
      if (r < 3) belt.box(...pt(r, .953), .092, .093, .146, '#f8b537', 'paint', -a)
    }
  }

  // Concourse structure, low cable trays and numbered transfer portals.
  detail.box(62, 1.96, -27, 1, 3.89, 106, '#536266')
  for (let j = -7; j <= 2; j++) {
    const z = j * 9
    for (const x of [36.8, 46, 54.5, 59]) {
      detail.box(x, 2, z, .418, 4, .472, '#acb5b0')
      for (let i = 0; i < 5; i++) detail.box(x, .23 + i * .24, z, .432, .219, .485, i % 2 ? graphite : '#f6b443')
      detail.box(x, 3.8, z + 4.5, .47, .224, 9, '#53616c')
      detail.box(x, 3.68, z + 4.5, .214, .056, 6.9, '#fff4de', 'lit')
      for (let k = 0; k < 3; k++)
        detail.beam([x - .41 - k * .17, 3.64, z], [x - .41 - k * .17, 3.64, z + 9], .06, ['#975f45', steel, '#395a65'][k])
    }
  }
  for (const x of [40, 44, 48, 52.5, 56.5]) {
    const z = x === 44 ? -30.1 : -33.1
    for (const k of [-1, 1]) {
      detail.box(x + k * .74, 1.28, z, .24, 2.46, .86, '#106269')
      detail.box(x + k * .61, 1.36, z, .056, .8, .251, graphite)
      detail.box(x + k * .613, 1.47, z - .39, .055, .696, .072, '#76ffe2', 'lit')
      detail.box(x + k * .771, 2.58, z, .16, .28, .16, '#5adbb3', 'lit')
    }
    detail.box(x, 2.341, z, 1.768, .464, .94, '#0b545b')
    detail.box(x, 2.085, z, .75, .067, .619, graphite)
    detail.box(x, 2.048, z, .641, .013, .1, '#f35940', 'lit')
  }
  // Housings, inspection panels, emergency stops and markings on the floor.
  for (const x of [40, 44, 48, 52.5, 56.5]) {
    const z = x === 44 ? -30.1 : -33.1
    for (const s of [-1, 1]) {
      detail.box(x + s * .85, 1.51, z, .046, .824, .586, '#435862')
      for (let j = 0; j < 7; j++)
        detail.box(x + s * .877, 1.29 + j * .036, z, .017, .014, .402, '#162834')
      detail.box(x + s * .738, 1.16, z - .454, .159, .22, .072, '#fab535')
      detail.beam([x + s * .738, 1.16, z - .461], [x + s * .738, 1.16, z - .54], .058, '#cf3f2e', 'paint')
      detail.box(x + s * .738, .12, z, .434, .243, 1.075, '#1d3640')
      for (let i = 0; i < 8; i++)
        detail.stripe(x + s * 1.02, z - 1.12 + i * .296, x + s * 1.27, z - .94 + i * .296, .116, '#d39d3f', .025)
    }
  }
  for (const x of [38.27, 42.05, 50.46, 58.27]) {
    for (let k = 0; k < 10; k++) {
      const z = -58 + k * 6.9
      detail.box(x, .024, z, .924, .021, .439, '#56656b', 'matte')
      for (let j = -4; j <= 4; j++) detail.box(x + j * .095, .037, z, .031, .013, .352, '#293c48', 'matte')
    }
  }
  detail.box(44.534, 1.04, -23.7, .162, .422, .22, '#394e57')
  detail.beam([44.48, 1.108, -23.7], [44.48, 1.266, -23.7], .073, steel)
  const arrow = group(root, 44.48, 1.03, -23.7)
  const arm = new Batch()
  arm.box(0, 0, .685, .067, .23, 1.383, yellow)
  for (let j = 0; j < 5; j++) arm.box(.004, 0, .19 + j * .237, .077, .237, .096, graphite)
  arm.finish(arrow)
  const portal = signTexture('BY 218', '#0c212e', '#fff1b5', 71, 'A12     /     017', 3)
  for (const k of [-1, 1]) panel(root, portal, 1.15, .383, [44, 2.35, -30.1 + k * .487], k < 0 ? pi : 0, 0, true)
  const mouth = signTexture('←    A12', '#fcc040', '#132631', 82, '', 3)
  panel(root, mouth, 2.25, .75, [40.87, 2.68, -21], pi / 2, 0, true)
  for (const k of [-.82, .82]) detail.beam([40.87, 3.93, -21 + k], [40.87, 3, -21 + k], .031, steel)
  belt.finish(root); detail.finish(root)
  const green = new T.PointLight(0x8dfcf0, 5, 3.4, 2)
  green.position.set(44, 1.82, -30.23)
  root.add(green)
  const flash = new T.Mesh(new T.PlaneGeometry(1.07, 1.29), new T.MeshBasicMaterial({
    color: '#ff4c2d', transparent: true, opacity: .12, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
  }))
  flash.position.set(44, 1.465, -30.07)
  root.add(flash)
  const line = new T.Mesh(new T.PlaneGeometry(.505, .025), new T.MeshBasicMaterial({ color: '#ff3c26', toneMapped: false }))
  line.rotation.x = -pi / 2; root.add(line)
  const proto = new RoundedBoxGeometry(.657, .287, .476, 1, .06)
  const crowd = new T.InstancedMesh(proto, new T.MeshStandardMaterial({ roughness: .49 }), 112)
  crowd.castShadow = crowd.receiveShadow = true
  crowd.instanceMatrix.setUsage(T.DynamicDrawUsage); crowd.frustumCulled = false; root.add(crowd)
  const fittings = hardware(crowd.count)
  const occlusion = new T.InstancedMesh(new T.PlaneGeometry(.99, .72).rotateX(-pi / 2),
    new T.MeshBasicMaterial({ map: contact, transparent: true, opacity: .85, depthWrite: false }), crowd.count)
  occlusion.frustumCulled = false
  occlusion.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(fittings, occlusion)
  const dummy = new T.Object3D(), tint = new T.Color()
  for (let i = 0; i < crowd.count; i++) crowd.setColorAt(i, tint.set(colors[i % colors.length]))

  return {
    root,
    update(u: number, seconds: number) {
      const distance = lerp(8, routeLength, u)
      const here = beltPose(distance)
      map.offset.y = distance % 1; along.offset.y = distance % 1
      arrow.rotation.y = diverter(distance)
      const scanning = Math.abs(distance - 16.93) < .37
      flash.visible = Math.abs(distance - 16.93) < 1.6
      line.visible = scanning
      line.position.set(44, beltY + .36, -30.07)
      green.color.set(scanning ? '#ff6549' : '#b5ffee')
      green.intensity = scanning ? 7 : 3.2
      let count = 0
      for (let row = 0; row < 5; row++) {
        for (let i = 0; i < 20; i++) {
          const x = [40, 44, 48, 52.5, 56.5][row]
          const j = row === 1 ? neighbour(distance, i - 8) : (i * 3.3 + seconds * 1.37 + row * 2.3) % 66 - 17
          if (row === 1 && (i === 8 || j > 59 || j < -17) || row === 0 && j > 19) continue
          const pose = beltPose(j, false)
          const size = .87 + .16 * Math.sin(i * 3.1 + row)
          dummy.rotation.y = -pi / 2 + .15 * Math.cos(i + row * 4)
          dummy.scale.set(size, size + .14 * Math.sin(i * 2), size + .084 * Math.cos(i + row))
          dummy.position.set(x, beltY + .1435 * dummy.scale.y, pose.z)
          dummy.updateMatrix()
          crowd.setMatrixAt(count, dummy.matrix); fittings.setMatrixAt(count, dummy.matrix)
          dummy.position.y = beltY + .002
          dummy.updateMatrix(); occlusion.setMatrixAt(count++, dummy.matrix)
        }
      }
      for (const layer of [crowd, fittings, occlusion]) {
        layer.count = count
        layer.instanceMatrix.needsUpdate = true
      }
      return here
    },
  }
}
