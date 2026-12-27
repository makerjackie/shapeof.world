import * as T from 'three'
import { Batch, group, painted, pi, random, type XYZ } from './craft'

/** The departure shot also sees the land side. Roads, shaded blocks and the
 * towers above them share a plan. One mesh carries every window in town. */
function windows(lit: boolean) {
  const rnd = random(1308)
  return painted(512, 512, (ctx, w) => {
    ctx.fillStyle = lit ? '#000' : '#e2e7e5'
    ctx.fillRect(0, 0, w, w)
    for (let j = 0; j < w; j += 16) {
      const blind = rnd() > .74
      const line = rnd() > .76
      if (!lit) {
        ctx.fillStyle = blind ? '#a8b2b3' : '#bec9d0'
        ctx.fillRect(0, j, w, 2)
        ctx.fillStyle = '#768188'; ctx.fillRect(0, j + 13, w, 1)
      }
      for (let i = 0; i < w; i += 8) {
        const on = rnd() > (line ? .42 : .91)
        const tone = rnd(), shade = rnd()
        ctx.fillStyle = lit ? !on ? '#000' : tone > .82 ? '#aedaff' : tone > .41 ? '#ffedbe' : '#ff9f47'
          : blind ? '#a7b9bf' : tone > .8 ? '#506875' : tone > .46 ? '#9aa9af' : '#718797'
        ctx.globalAlpha = lit ? .26 + .74 * shade : 1
        ctx.fillRect(i, j + 3, 6, blind ? 6 : 9)
        ctx.globalAlpha = 1
      }
    }
  }, true)
}

export function skyline(scene: T.Scene) {
  const rng = random(3328), town = group(scene)
  const positions: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = []
  const rooftops = new Batch()
  const garden = random(1613)
  const trees: [number, number, number][] = []
  const lamps: number[] = []
  const palette = ['#bac8ce','#c6ced2','#bbaea2','#95b0bd','#d8cfc2','#9da8b4']
  const x0 = 320, z0 = -2275, width = 1560, depth = 4550, pitch = 130
  const shade = new T.Color()
  function wall(from: XYZ, to: XYZ, height: number, tint: string) {
    const offset = positions.length / 3
    const [x, , z] = from, [x2, , z2] = to
    positions.push(...from, ...to, x2, height, z2, x, height, z)
    shade.set(tint)
    const v = height / 198 + .38
    for (const s of [.38, .38, Math.min(v + .52, 1.12), Math.min(v + .52, 1.12)]) {
      colors.push(shade.r * s, shade.g * s, shade.b * s)
    }
    const u = Math.round(rng() * 64) / 64, du = Math.round(Math.hypot(x2 - x, z2 - z) * .63) / 64
    const dv = Math.round(height / 3.45) / 32
    const base = Math.floor(rng() * 32) / 32
    uv.push(u, base, u + du, base, u + du, base + dv, u, base + dv)
    indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
  }
  const ground = painted(1024, 2560, (ctx, w, h) => {
    ctx.scale(w / width, h / depth)
    ctx.translate(-x0, -z0)
    ctx.fillStyle = '#454c51'; ctx.fillRect(x0, z0, width, depth)
    for (let x = x0; x < x0 + width; x += pitch) {
      ctx.fillStyle = '#9c906d'
      ctx.fillRect(x - .76, z0, 1.52, depth)
    }
    for (let z = z0; z < z0 + depth; z += pitch) {
      ctx.fillStyle = '#827b62'
      ctx.fillRect(x0, z - .67, width, 1.34)
    }
    const planting = (a: number, b: number, radius: number) => {
      ctx.fillStyle = garden() > .5 ? '#475d45' : '#546e56'
      ctx.beginPath()
      ctx.ellipse(a - 1.1, b, radius * 1.55, radius * 1.31, garden() * pi, 0, 2 * pi)
      ctx.fill()
      if (a < 830 && Math.abs(b) < 1590) trees.push([a, b, radius])
    }
    for (let x = x0; x < x0 + width; x += pitch) for (let z = z0; z < z0 + depth; z += pitch) {
      const g = (x - x0) % 390 ? 7 : 11
      ctx.fillStyle = '#959688'; ctx.fillRect(x + g, z + g, pitch - g * 2, pitch - g * 2)
      const park = rng() > .91
      ctx.fillStyle = park ? '#65775d' : rng() > .65 ? '#7b8772' : '#737a78'
      ctx.fillRect(x + g + 3, z + g + 3, pitch - 2 * g - 6, pitch - 2 * g - 6)
      for (let i = 0; i < 8; i++) {
        const pos = garden() * 96 + 17
        if (i < 4) planting(x + g + 2, z + pos, 2.7 + garden() * 3.4)
        else planting(x + pos, z + pitch - g - 2, 2.3 + garden() * 2.6)
        if (i < 3 && garden() > .11) lamps.push(x + g - 1, 5.7, z + 15 + i * 44)
      }
      if (park) {
        for (let i = 0; i < 18; i++) planting(x + 20 + garden() * 90, z + 18 + garden() * 89, 4 + garden() * 5)
        continue
      }
      // A service yard, parking bays and entrances divide the larger plots.
      ctx.fillStyle = '#535a60'; ctx.fillRect(x + 12, z + 60, 118, 10)
      ctx.fillRect(x + 60, z, 8, 112)
      const city = .55 + 1.75 * Math.exp(-((z - 200) ** 2 + (x - 1070) ** 2) / 240000)
      for (let i = 0; i < 4; i++) {
        const a = x + 39 + (i % 2) * 52 + garden() * 4 - 2, b = z + 39 + (i > 1 ? 52 : 0) + garden() * 4 - 2
        if (rng() < .21) {
          ctx.fillStyle = '#595f60'; ctx.fillRect(a - 20, b - 21, 39, 41)
          for (let k = 0; k < 10; k++) {
            ctx.fillStyle = k % 2 ? '#a3a294' : '#697788'
            ctx.fillRect(a - 17, b - 18 + k * 4, 6, 2)
            ctx.fillRect(a + 11, b - 18 + k * 4, 6, 2)
          }
          continue
        }
        const s = 9.5 + rng() * 11, d = 9 + rng() * 12
        const tall = x > 580 && rng() > .65
        const height = 4.1 + 3.45 * Math.round(tall ? 6 + 24 * rng() ** 2 * city : 1 + 6 * rng())
        const tint = palette[Math.floor(rng() * palette.length)]
        const corners: XYZ[] = [[a - s, 0, b - d], [a - s, 0, b + d], [a + s, 0, b + d], [a + s, 0, b - d]]
        for (let j = 0; j < 4; j++) wall(corners[j], corners[(j + 1) % 4], height, tint)
        const roof = (j: number): XYZ => [corners[j][0], height, corners[j][2]]
        rooftops.quad(roof(0), roof(1), roof(2), roof(3), rng() > .75 ? '#b4ae9c' : '#858c8d', 'matte')
        if (tall && garden() > .45) {
          const crown = garden() * 9 + 3
          rooftops.box(a, height + crown * .49, b + d * .07, s * 1.44, crown, d * 1.55, tint, 'matte')
          rooftops.box(a, height + crown, b + d * .07, s * 1.5, .8, d * 1.61, '#466477', 'matte')
        } else if (x < 870 && garden() > .4) {
          for (let k = -1; k < 2; k++) {
            rooftops.box(a - s * .46, height + .7, b + d * .5 * k, 3.12, 1.53, 3.15, '#72777c', 'matte')
          }
        }
        if (tall || rng() > .81) {
          rooftops.box(a + s * .23, height + 1.16, b, s * .92, 2.6, d * 1.4, '#98a1a4', 'matte')
          if (height > 91) {
            rooftops.box(a, height + 8, b, 1.11, 12, 1.1, '#758591', 'matte')
            rooftops.box(a, height + 14, b, 1.92, 1.21, 1.92, '#ef6e45', 'lit')
          }
        }
        ctx.fillStyle = '#333c414b'
        ctx.beginPath()
        ctx.moveTo(a - s, b + d); ctx.lineTo(a + s, b - d)
        const length = Math.min(57, height * .81)
        ctx.lineTo(a + s - length, b - d - length); ctx.lineTo(a - s - length, b - d - length)
        ctx.lineTo(a - s - length, b + d - length); ctx.fill()
      }
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const facades = new T.MeshStandardMaterial({
    vertexColors: true, map: windows(false), roughness: .63, metalness: .09,
    emissive: 0xffffff, emissiveMap: windows(true), emissiveIntensity: 0,
  })
  const groundPlane = new T.Mesh(new T.PlaneGeometry(width, depth),
    new T.MeshStandardMaterial({ map: ground, roughness: .95 }))
  groundPlane.rotation.x = -pi / 2
  groundPlane.position.set(x0 + width / 2, .08, 0)
  town.add(groundPlane, new T.Mesh(geometry, facades))
  rooftops.finish(town, false)
  const crowns = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: .96 }), trees.length)
  const pose = new T.Object3D()
  for (const [i, [x, z, r]] of trees.entries()) {
    pose.position.set(x, .62 * r, z)
    pose.scale.set(r, r * (1.05 + garden()), r)
    pose.rotation.y = garden() * pi
    pose.updateMatrix()
    crowns.setMatrixAt(i, pose.matrix)
    crowns.setColorAt(i, shade.set(garden() > .6 ? '#53664b' : '#375347'))
  }
  const streets = new T.BufferGeometry()
  streets.setAttribute('position', new T.Float32BufferAttribute(lamps, 3))
  const glow = new T.PointsMaterial({ size: 3.16, opacity: 0, color: '#ffd29a', transparent: true, depthWrite: false })
  town.add(crowns, new T.Points(streets, glow))
  town.renderOrder = 11
  return (night: number) => {
    facades.emissiveIntensity = night * 1.65
    glow.opacity = .91 * night
    glow.visible = night > .03
  }
}
