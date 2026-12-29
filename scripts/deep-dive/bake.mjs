// Offline visibility integration. Rasterise orthographic depth maps around the hull, then
// test the vertices against them. The sky uses a cosine-weighted hemisphere at each vertex.
import { around, add, frame, norm, TAU } from './workshop.mjs'
import { SUN, TUNNELS } from '../../src/components/experiences/worlds/deep-dive/model.ts'

import { M } from '../../src/components/experiences/worlds/deep-dive/materials.ts'

// The real-time shader opens the fairing over three transverse tunnels and two side bays.
// Do the same for the depth samples, or the unopened skin would shade every interior black.
function opening(x, y) {
  if (Math.abs(x - .06) < .781 && Math.abs(y - .632) < .252) return true
  for (const [cx, cy, radius] of TUNNELS) {
    if ((x - cx) ** 2 + (y - cy) ** 2 < radius ** 2) return true
  }
  return false
}

function raster(depth, res, proj, indices, pos, cut) {
  depth.fill(-1e6)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3
    const x = proj[a], y = proj[a + 1], z = proj[a + 2]
    const x1 = proj[b], x2 = proj[c], y1 = proj[b + 1], y2 = proj[c + 1]
    const left = Math.ceil(Math.min(x, x1, x2)), right = Math.floor(Math.max(x, x1, x2))
    const low = Math.ceil(Math.min(y, y1, y2)), high = Math.floor(Math.max(y, y1, y2))
    if (left > right || low > high) continue
    const ux = x1 - x, uy = y1 - y, uz = proj[b + 2] - z
    const vx = x2 - x, vy = y2 - y, vz = proj[c + 2] - z, det = ux * vy - uy * vx
    if (Math.abs(det) < 1e-8) continue
    const du = vy / det, dv = -uy / det, check = cut[i / 3]
    for (let py = low; py <= high; py++) {
      let u = ((left - x) * vy - (py - y) * vx) / det
      let v = ((py - y) * ux - (left - x) * uy) / det
      for (let px = left; px <= right; px++, u += du, v += dv) {
        if (u < 0 || v < 0 || u + v > 1) continue
        if (check && opening(pos[a] + u * (pos[b] - pos[a]) + v * (pos[c] - pos[a]),
          pos[a + 1] + u * (pos[b + 1] - pos[a + 1]) + v * (pos[c + 1] - pos[a + 1]))) continue
        const index = py * res + px, d = z + u * uz + v * vz
        if (depth[index] < d) depth[index] = d
      }
    }
  }
}

export function bake(sections) {
  const pos = [], normal = [], indices = [], cut = []
  for (const mesh of sections.values()) {
    mesh.offset = pos.length / 3
    for (const num of mesh.p) pos.push(num)
    for (const num of mesh.n) normal.push(num)
    for (const num of mesh.i) indices.push(mesh.offset + num)
    for (let i = 0; i < mesh.i.length; i += 3) {
      const v = mesh.i[i], x = mesh.p[3 * v], y = mesh.p[3 * v + 1]
      cut.push(mesh.material[v] === M.fairing && ((Math.abs(x) < 1.24 && y < 1.14)
        || TUNNELS.some(([a, b, r]) => Math.abs(x - a) < r + .22 && Math.abs(y - b) < r + .09)))
    }
  }
  const res = 1536, scale = (res - 6) / 11.98, count = pos.length / 3
  const z = new Float32Array(res ** 2), proj = new Float32Array(pos.length)
  const shadow = new Float32Array(count), sky = new Float32Array(count), total = new Float32Array(count)
  function sample(dir, direct) {
    const [u, v, w] = frame(dir)
    for (let k = 0; k < pos.length; k += 3) {
      const x = pos[k], y = pos[k + 1] - 2.2, d = pos[k + 2]
      proj[k] = (u[0] * x + u[1] * y + u[2] * d) * scale + res / 2
      proj[k + 1] = (v[0] * x + v[1] * y + v[2] * d) * scale + res / 2
      proj[k + 2] = w[0] * x + w[1] * y + w[2] * d
    }
    raster(z, res, proj, indices, pos, cut)
    for (let j = 0; j < count; j++) {
      const k = j * 3, weight = normal[k] * w[0] + normal[k + 1] * w[1] + normal[k + 2] * w[2]
      if (weight <= .01) continue
      const closest = z[Math.round(proj[k]) + Math.round(proj[k + 1]) * res]
      const dz = closest - proj[k + 2] - .006 / Math.max(.13, weight)
      if (direct) {
        if (dz <= 0) shadow[j]++
      } else {
        total[j] += weight
        if (dz <= 0) sky[j] += weight
      }
    }
  }
  const samples = 88, sunSamples = 15, basis = frame(SUN)
  for (let j = 0; j < samples; j++) {
    const y = ((j + .5) * 2 / samples) - 1, l = Math.sqrt(1 - y * y), a = j * TAU * .61803399
    sample([Math.sin(a) * l, y, Math.cos(a) * l], false)
  }
  for (let j = 0; j < sunSamples; j++) sample(norm(add(SUN, around(basis, j * 2.4, .068 * Math.sqrt(j / sunSamples)))), true)
  for (const part of sections.values()) {
    part.light = part.material.map((_, j) => {
      const i = j + part.offset
      return [Math.round(63 * sky[i] / Math.max(.1, total[i])), Math.round(31 * shadow[i] / sunSamples)]
    })
  }
}
