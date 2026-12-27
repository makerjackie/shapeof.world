import * as T from 'three'
import { place, texture, type Parts, type Tint, rail, ivory, steel, teal, oak, X } from './geometry'
import { randomSeed } from './model'

/** Footprints below are in hospital coordinates. Baked edge shade, light pools and
 * fine aggregate live in one mipmapped, 3-channel surface per storey. */
export function clinicalFloor(
  parent: T.Object3D,
  level: number,
  zones: readonly (readonly [number, number, string])[],
) {
  const start = -14.95, width = 27.6, rear = -4.78, depth = 9.39
  const floor = texture(1792, 608, (ctx, w, h) => {
    const rng = randomSeed(806 + level)
    const scale = w / width
    ctx.scale(scale, h / depth)
    ctx.translate(-start, -rear)
    ctx.fillStyle = '#bdcecc'
    ctx.fillRect(start, rear, width, depth)
    const falloff = (x: number, z: number, radiusX: number, radiusZ: number, c: string, opacity: number) => {
      ctx.save()
      ctx.globalAlpha = opacity
      ctx.translate(x, z); ctx.scale(radiusX, radiusZ)
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      grad.addColorStop(0, c); grad.addColorStop(1, c + '00')
      ctx.fillStyle = grad; ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    for (const [left, right, col] of zones) {
      const mid = (left + right) / 2
      ctx.fillStyle = col
      ctx.fillRect(left, rear, right - left + .01, 7.71)
      falloff(mid, -.6, right - left, 6.5, '#233644', .185)
      for (const z of [-2.84, 1.238]) {
        falloff(mid, z, (right - left) * .715, 2.56, '#fffada', .4)
        falloff(mid, z + .18, (right - left) * .61, .95, '#ffffff', .265)
      }
      for (const x of [left, right]) {
        falloff(x, -2.55, 1.81, 6.633, '#182d39', .38)
        falloff(x, -1.877, .386, 4.34, '#0b1c25', .42)
      }
    }
    const wall = ctx.createLinearGradient(0, rear, 0, -2.56)
    wall.addColorStop(0, '#101e2dd8')
    wall.addColorStop(.29, '#1627336e')
    wall.addColorStop(1, '#16273300')
    ctx.fillStyle = wall; ctx.fillRect(start, rear, width, 2.226)
    const wet = ctx.createLinearGradient(0, 2.79, 0, 4.65)
    wet.addColorStop(0, '#f4fcfe13'); wet.addColorStop(.62, '#f2fffe4c'); wet.addColorStop(.96, '#39627359')
    ctx.fillStyle = wet; ctx.fillRect(start, 2.79, width, 1.97)
    // Expansion joints, including a slim highlight on the bevel.
    for (let x = start; x < 12.65; x += 1.38) for (let z = rear; z < 4.61; z += 1.38) {
      ctx.fillStyle = 'rgba(13,40,57,' + (rng() * .043).toFixed(3) + ')'
      ctx.fillRect(x, z, 1.38, 1.38)
      ctx.strokeStyle = '#324b5038'; ctx.lineWidth = .009; ctx.strokeRect(x, z, 1.38, 1.38)
      ctx.strokeStyle = '#fdffff5c'; ctx.strokeRect(x + .013, z + .014, 1.38, 1.38)
    }
    ctx.save()
    ctx.globalAlpha = .78
    for (const left of [-14.2, -7.35, 2.134, 9.887]) {
      for (let i = 0; i < 3; i++) {
        const x = left + i * .195, z = 3.646
        ctx.strokeStyle = level === 2 ? '#976c42' : '#32757b'; ctx.lineWidth = .042
        ctx.beginPath(); ctx.moveTo(x, z - .146); ctx.lineTo(x + .119, z)
        ctx.lineTo(x, z + .146); ctx.stroke()
      }
    }
    ctx.restore()
    // Multiply a small repeating stipple pattern instead of sampling a second noise texture.
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const aggregate = document.createElement('canvas')
    aggregate.width = 283; aggregate.height = 117
    const ink = aggregate.getContext('2d')!
    const data = ink.createImageData(aggregate.width, aggregate.height)
    for (let i = 0; i < data.data.length; i += 4) {
      const k = rng()
      const c = k < .41 ? 45 : 254
      data.data[i] = data.data[i + 1] = data.data[i + 2] = c
      data.data[i + 3] = k < .07 ? 29 : Math.floor(13 * rng())
    }
    ink.putImageData(data, 0, 0)
    ctx.fillStyle = ctx.createPattern(aggregate, 'repeat')!
    ctx.fillRect(0, 0, w, h)
  })
  const material = new T.MeshStandardMaterial({ map: floor, roughness: .413, metalness: .074 })
  const mesh = place(parent, new T.Mesh(new T.PlaneGeometry(width, depth), material),
    start + width / 2, .0027, rear + depth / 2)
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  return mesh
}

export function wallFrames(b: Parts, x: number, y: number, z: number, accent: Tint, n: number) {
  // Small, non-diagnostic teaching diagrams. The frame has real depth and mounts.
  for (let i = 0; i < n; i++) {
    const xx = x + (i - (n - 1) / 2) * .822
    b.box(rail, xx, y, z, .705, .951, .064, 'alloy')
    b.box(ivory, xx, y, z + .037, .667, .909, .034)
    b.box(accent, xx, y + .324, z + .058, .55, .101, .009)
    for (let j = 0; j < 5; j++) {
      const w = .216 + (((3 * j + 7 * i) % 5) / 5) * .323
      b.box(steel, xx - .257 + w / 2, y - .165 - j * .045, z + .062, w, .012, .004, 'matte')
    }
    b.loop(teal, xx, y + .073, z + .061, .141, .012, 'matte', undefined, 24)
    if (i % 2) b.cross(oak, xx, y + .079, z + .065, .158, .023, 'matte')
    else {
      for (const s of [-1, 1]) b.ball(accent, xx + s * .047, y + .072, z + .066, .069, .157, .016, 'matte', [0, 0, s * .125])
    }
  }
}

/** A handle and a narrow window on the two sides of the pneumatic terminal. */
export function capsuleBadge(b: Parts, x: number, y: number, z: number) {
  b.soft(rail, x, y, z, .146, .045, .034, .016, 'alloy')
  for (const s of [-1, 1]) b.cyl(steel, x + s * .054, y, z + .019, .006, .009, 'alloy', X, 8)
}
