import { Work, tau } from './stock.mjs'

// A brush is specified by its centre line and a varying half-width. Stroke ends
// taper into the casting. The writing is drawn here, without a typeface, scan
// or texture of a museum object. Each character has its own 100-unit square.
// prettier-ignore
const top = [
  [[47,1,.35],[55,4,4.5],[53,16,3],[51,22,2.7]],
  [[20,6,.4],[25,10,3.6],[24,20,3],[26,24,4],[28,24,2]],
  [[26,22,2],[49,19,3],[70,17,3],[76,17,1.7]],
  [[81,5,.4],[78,15,4],[72,21,3],[67,22,.2]],
  [[48,24,1],[56,28,4],[54,35,3],[53,39,1]],
  [[14,32,.5],[15,39,3.6],[8,49,4.7],[4,51,1]],
  [[14,40,2],[44,36,2.6],[71,33,3.8],[84,32,5],[94,38,4.9],[80,45,2],[76,48,.3]],
  [[31,50,.5],[39,51,3],[54,48,3.1],[68,44,4.2],[75,47,.3]],
  [[4,63,.5],[21,63,3.3],[47,60,3],[77,56,3],[88,54,5],[97,58,.3]],
  [[50,61,3],[53,69,3.8],[52,88,4],[48,96,3],[43,91,2],[34,86,.4]],
  [[31,69,.5],[33,76,4],[28,85,4],[22,91,.4]],
  [[67,68,.3],[79,73,3.3],[88,80,4.7],[89,85,.3]],
]
// prettier-ignore
const right = [
  [[47,1,.2],[53,5,4.3],[49,12,2.7],[46,15,.5]],
  [[12,10,.5],[11,16,3],[6,24,4.8],[3,28,.4]],
  [[9,17,1.8],[29,14,3],[64,10,2.8],[79,10,4],[90,16,4.7],[81,18,2],[74,19,.15]],
  [[24,24,.4],[32,30,3.2],[48,35,3.4],[63,33,2.7],[73,26,2.4],[72,24,.1]],
  [[44,19,.1],[51,22,3.6],[54,28,1]],
  [[16,27,.15],[15,32,3.2],[8,35,3.2],[5,35,.3]],
  [[77,26,.1],[86,29,3.6],[90,33,.5]],
  [[14,39,.5],[20,45,3.2],[23,57,3.1],[26,59,.2]],
  [[19,43,2.5],[42,40,3.1],[69,37,3],[77,39,4],[71,46,3.1],[66,50,2.7]],
  [[36,43,2.2],[40,52,2.6]],
  [[54,41,2.5],[53,52,2.7]],
  [[23,55,2.6],[47,52,2.7],[75,49,3.5],[81,52,.1]],
  [[2,65,.6],[11,67,4],[44,63,3.2],[76,59,3],[85,59,4.5],[97,65,.5]],
  [[46,64,3.4],[49,74,4],[48,91,3.6],[43,97,3.5],[32,94,1.8],[21,93,.2]],
]
// prettier-ignore
const lower = [
  [[31,8,.1],[42,10,3.5],[66,6,3.1],[76,6,4.8],[65,15,3.1],[58,21,2]],
  [[46,16,.2],[55,20,3.3],[60,26,3.1]],
  [[37,23,.2],[42,29,3.4],[41,47,3.4],[38,65,3.2],[34,72,.2]],
  [[41,30,2.8],[59,27,3.1],[76,25,4.3],[80,29,3.9],[79,51,3.2],[80,69,3.9],[76,76,3.4],[68,71,2],[64,69,.15]],
  [[58,30,2.8],[59,48,3.1],[59,65,3],[57,69,.1]],
  [[42,43,2],[60,40,2.6],[74,39,2.8]],
  [[40,56,2.3],[63,53,2.7],[78,51,2.3]],
  [[9,12,.1],[21,17,3],[26,24,4.4],[25,27,.5]],
  [[1,55,.2],[12,50,3],[20,44,4.6],[23,45,3],[20,58,3.2],[23,64,3.7],[28,65,2.4],[23,73,2.1],[19,78,1]],
  [[6,88,.1],[14,82,4.7],[23,80,3.1],[47,84,3.6],[67,89,4.7],[87,84,3.6],[100,78,.3]],
]
// prettier-ignore
const left = [
  [[45,1,.3],[50,4,4.3],[48,11,1.6]],
  [[13,8,.3],[12,14,3],[6,24,4],[2,28,.2]],
  [[11,15,2],[38,11,3.1],[71,7,3],[82,8,4.2],[92,14,5],[81,17,1.8],[76,18,.3]],
  [[17,24,.3],[23,24,3],[42,19,2.8],[45,20,.2]],
  [[28,25,2.9],[30,38,2.9]],
  [[11,33,.2],[20,33,2.5],[41,28,2.8]],
  [[7,43,.2],[16,43,3],[41,36,2.8],[46,33,.2]],
  [[61,15,.5],[58,23,3.4],[49,33,3.3],[44,36,.2]],
  [[58,22,2.2],[76,20,3.6],[89,24,.7]],
  [[53,27,2],[64,26,2.6],[64,33,3.1],[55,40,2.2],[50,40,.5]],
  [[64,30,1.3],[75,35,3.7],[91,40,4],[99,39,.4]],
  [[32,43,.5],[35,49,3],[32,69,3.3],[28,73,.3]],
  [[34,47,2],[57,43,3.2],[62,46,3.5],[62,64,3.5],[61,71,2.4]],
  [[34,55,2.1],[59,51,2.1]],
  [[33,62,2.5],[57,59,2.2]],
  [[31,69,2.5],[60,67,2.9]],
  [[42,72,.3],[41,77,3.5],[29,84,3.9],[14,95,.3]],
  [[53,74,.4],[62,77,3.3],[70,85,4.2],[81,94,.5]],
]

const r = 34.3 / 2
function cast(n) {
  const grid = new Float32Array(n * n),
    cell = (2 * r) / (n - 1)
  const put = (x, y, pressure) => {
    x = (x + r) / cell
    y = (y + r) / cell
    const radius = (pressure + 0.115) / cell
    for (let i = Math.max(0, Math.floor(x - radius)); i <= Math.min(n - 1, x + radius); i++) {
      for (let j = Math.max(0, Math.floor(y - radius)); j <= Math.min(n - 1, y + radius); j++) {
        const d = Math.hypot(i - x, j - y) * cell
        const h = Math.min(0.36, pressure * 0.9) * (1 - 0.32 * (d / pressure) ** 2) - 1.18 * Math.max(0, d - pressure * 0.73)
        grid[i + j * n] = Math.max(grid[i + j * n], h)
      }
    }
  }
  const brush = (strokes, x, y, w, h) => {
    for (const points of strokes)
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 2] ?? points[i - 1],
          b = points[i - 1],
          c = points[i],
          d = points[i + 1] ?? c
        const count = Math.ceil(Math.hypot(...b.map((v, k) => v - c[k])) * 6)
        for (let k = 0; k <= count; k++) {
          const t = k / count
          const [u, v, p] = b.map((m, j) => {
            const l = (c[j] - a[j]) * 0.38,
              f = (d[j] - b[j]) * 0.38,
              diff = c[j] - m
            return m + t * (l + t * (3 * diff - 2 * l - f + t * (l + f - 2 * diff)))
          })
          put(x + (u * w) / 100, y - (v * h) / 100, Math.max(0.05, p * 0.105))
        }
      }
  }
  brush(top, -5.35, 15.5, 10.4, 10)
  brush(right, 5.35, 5.85, 9.7, 11.85)
  brush(lower, -5.75, -5.25, 12.1, 10.45)
  brush(left, -14.68, 5.95, 9.6, 12.82)
  return { grid, cell }
}

export function coin() {
  const batch = new Work(1500)
  // A small asymmetric wave in the field, the same under the lettering
  // and under the two lips. No decal or second coplanar face.
  const field = (x, y) => 0.74 + 0.017 * Math.sin(x * 0.61 + y * 0.31) + 0.023 * Math.sin(y * 0.53 - x * 0.21)
  const N = 272,
    edges = []
  for (let i = 0; i < N; i++) {
    const a = (tau * i) / N,
      u = Math.cos(a),
      v = Math.sin(a)
    const eccentricity = 0.016 * Math.sin(4 * a) + 0.026 * Math.cos(7 * a) + 0.009 * Math.cos(37 * a)
    const rh = 4.03 / (u ** 28 + v ** 28) ** (1 / 28) + 0.018 * Math.sin(a * 19)
    const lip = 0.77 + 0.05 * Math.cos(a * 6)
    const o = r + eccentricity
    const row = [
      [rh, 0, 0],
      [rh, 0.77, 0],
      [rh + 0.04, 1.027, 0.4],
      [rh + 0.17, 1.11, 1],
      [rh + lip, 1.108, 1],
      [rh + lip + 0.11, 1.065, 0.8],
      [rh + lip + 0.224, 0.833, 0.22],
      [rh + lip + 0.36, 0.74, 0.04],
      [9, 0.74, 0],
      [12, 0.74, 0],
      [o - 1.48, 0.74, 0],
      [o - 1.31, 0.798, 0.09],
      [o - 1.22, 1.039, 0.58],
      [o - 1.08, 1.113, 0.94],
      [o - 0.265, 1.15, 1],
      [o - 0.11, 1.116, 0.8],
      [o - 0.039, 1.032, 0.37],
      [o, 0.861, 0.13],
      [o, 0, 0],
    ]
    edges.push(
      [
        ...row,
        ...row
          .slice(1, -1)
          .reverse()
          .map(([x, y, z]) => [x, -y, z]),
      ].map(([d, z, w]) => [d * u, d * v, z + field(d * u, d * v) - 0.74, w]),
    )
  }
  const m = edges[0].length
  const rows = edges.map((row, i) =>
    row.map(([x, y, z, f], j) => {
      const a = edges[(i + 1) % N][j],
        b = edges[(i + N - 1) % N][j]
      const c = row[(j + 1) % m],
        d = row[(j + m - 1) % m]
      const da = Math.hypot(c[0] - x, c[1] - y, c[2] - z),
        db = Math.hypot(d[0] - x, d[1] - y, d[2] - z)
      const normal = [0, 1, 2].map(k => {
        const u = (k + 1) % 3,
          v = (k + 2) % 3
        const tangent = k => (c[k] - row[j][k]) / da + (row[j][k] - d[k]) / db
        return tangent(u) * (a[v] - b[v]) - tangent(v) * (a[u] - b[u])
      })
      const length = Math.hypot(...normal)
      return batch.point(x, y, z, ...normal.map(q => q / length), 30, f)
    }),
  )
  for (let i = 0; i < N; i++)
    for (let j = 0; j < m; j++) {
      const ma = rows[i],
        mb = rows[(i + 1) % N],
        k = (j + 1) % m
      batch.index.push(ma[j], ma[k], mb[k], ma[j], mb[k], mb[j])
    }
  const n = 364,
    { grid, cell } = cast(n)
  const ids = new Int32Array(n * n).fill(-1)
  const relief = k => {
    if (ids[k] >= 0) return ids[k]
    const x = (k % n) * cell - r,
      y = Math.floor(k / n) * cell - r
    const nx = grid[k - 1] - grid[k + 1],
      ny = grid[k - n] - grid[k + n],
      nz = cell * 2,
      l = Math.hypot(nx, ny, nz)
    const z = grid[k] === 0 ? -0.07 : grid[k]
    return (ids[k] = batch.point(x, y, field(x, y) + z, nx / l, ny / l, nz / l, 31, grid[k] / 0.36))
  }
  for (let k = 0; k < grid.length - n - 1; k++) {
    if (grid[k] + grid[k + 1] + grid[k + n] + grid[k + n + 1] === 0) continue
    const a = relief(k),
      b = relief(k + 1),
      c = relief(k + n + 1),
      d = relief(k + n)
    batch.index.push(a, b, c, a, c, d)
  }
  return batch
}
