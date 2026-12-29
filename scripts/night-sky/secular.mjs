// node scripts/night-sky/secular.mjs out/ephemeris
// Offline derivation of long-baseline orbital corrections. The raw Horizons
// responses are cached outside the source tree. Never request them in a page.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { AstroTime, GeoMoon, HelioVector } from 'astronomy-engine'
import { ecliptic, harmonics } from '../../src/components/experiences/worlds/night-sky/orbitBasis.ts'
const dir = process.argv[2]
mkdirSync(dir, { recursive: true })

function sample(id) {
  const params = new URLSearchParams({
    format: 'json',
    COMMAND: String(id),
    EPHEM_TYPE: 'VECTORS',
    CENTER: id === 301 ? '500@399' : '500@10',
    START_TIME: "'JD619295'",
    STOP_TIME: "'JD3553000'",
    STEP_SIZE: "'648 d'",
    REF_PLANE: 'FRAME',
    VEC_CORR: 'NONE',
    VEC_TABLE: '1',
    VEC_LABELS: 'NO',
    OUT_UNITS: 'AU-D',
    CSV_FORMAT: 'YES',
  })
  const file = dir + '/' + id + '.json'
  if (!existsSync(file)) {
    const url = 'https://ssd.jpl.nasa.gov/api/horizons.api?' + params
    writeFileSync(file, execFileSync('curl', ['-fsSL', '--max-time', '60', url], { maxBuffer: 3000000 }))
  }
  const info = JSON.parse(readFileSync(file)).result
  if (!info.includes('DE441')) throw Error('Unexpected ephemeris')
  return info.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n')
}

// The same design matrix for three independent least-squares fits.
// Eliminate with partial pivoting, then quantise to 1e-10 AU.
function regress(data) {
  const n = data[0].x.length
  const mat = Array.from({ length: n }, () => new Float64Array(n + 3))
  for (const { x, y } of data)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) mat[i][j] += x[i] * x[j]
      for (let j = 0; j < 3; j++) mat[i][n + j] += x[i] * y[j]
    }
  for (let i = 0; i < n; i++) {
    let pivot = i
    for (let j = i + 1; j < n; j++) if (Math.abs(mat[j][i]) > Math.abs(mat[pivot][i])) pivot = j
    const m = mat[pivot],
      a = m[i]
    mat[pivot] = mat[i]
    mat[i] = m
    if (Math.abs(a) < 1e-12) throw Error('Singular matrix')
    for (let j = i; j < n + 3; j++) m[j] /= a
    for (let u = 0; u < n; u++)
      if (u !== i) {
        const f = mat[u][i]
        for (let j = i; j < n + 3; j++) mat[u][j] -= m[j] * f
      }
  }
  return mat.map(row => Array.from(row.slice(n), x => Math.round(x * 1e10)))
}
const rows = {}
for (const [body, id] of Object.entries({
  Moon: 301,
  Earth: 399,
  Mercury: 1,
  Venus: 2,
  Mars: 4,
  Jupiter: 5,
  Saturn: 6,
})) {
  const records = sample(id).map(row => {
    const [jd, , X, Y, Z] = row.split(','),
      t = +jd - 2451545
    const time = AstroTime.FromTerrestrialTime(t)
    const v = body === 'Moon' ? GeoMoon(time) : HelioVector(body, time)
    const ref = ecliptic(+X, +Y, +Z),
      pos = ecliptic(v.x, v.y, v.z)
    const angle = Math.atan2(pos[1], pos[0]),
      cx = Math.cos(angle),
      sy = Math.sin(angle)
    const [a, b, z] = pos.map((p, i) => ref[i] - p)
    return { y: [a * cx + b * sy, b * cx - a * sy, z], x: harmonics(body, t, angle), r: Math.hypot(...ref) }
  })
  const coeff = (rows[body] = regress(records.filter((_, i) => i % 3 !== 0)))
  const withheld = records.filter((_, i) => i % 3 === 0)
  const residual = withheld.map(
    ({ y, x, r }) =>
      (Math.hypot(...y.map((val, i) => val - x.reduce((acc, v, j) => acc + v * coeff[j][i] * 1e-10, 0))) * 180) /
      Math.PI /
      r,
  )
  console.log(body, records.length, withheld.length, Math.max(...residual).toFixed(5))
  if (Math.max(...residual) > 0.05) throw Error('Unexpected holdout error')
}
writeFileSync(
  new URL('../../src/components/experiences/worlds/night-sky/secular.json', import.meta.url),
  JSON.stringify(rows) + '\n',
)
