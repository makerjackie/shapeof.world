/**
 * Where the four heaviest galaxies of our neighbourhood go next.
 *
 * The method is the one published by Sawala et al. (2025), written from the equations in the paper: every galaxy is
 * a dark halo pulled by the others, slowed by dynamical friction inside a heavier halo. Lengths in kpc, speeds in
 * km/s, times in billions of years, masses in suns.
 */
export type V3 = [number, number, number]
export const G = 4.30091e-6
/** kpc covered in a billion years at 1 km/s. */
export const KMS = 1.0227122
/** One kpc in light-years. */
export const LY = 3261.564
const RAD = Math.PI / 180, CRITICAL = 3 * 0.07 ** 2 / (8 * Math.PI * G)

export type Halo = { mass: number; concentration: number }
/** Radius holding a mean density 200 times the critical one, and the scale radius of the profile. */
export const edgeOf = (h: Halo) => Math.cbrt(h.mass / (4 / 3 * Math.PI * 200 * CRITICAL))
const mu = (x: number) => Math.log(1 + x) - x / (1 + x)

/** Position on the sky, distance, drift across the sky (microarcseconds a year, east then north) and speed along the line of sight. */
export type Seen = { ra: number; dec: number; modulus: number; east: number; north: number; away: number }
export type Body = Halo & { at: V3; v: V3 }

/** Rows: directions of the galactic x, y and z axes in the usual sky frame. x points from the Sun to the centre. */
const TO_GALAXY = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]]
export const turn = (v: V3): V3 => TO_GALAXY.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V3
/** Distance of the Sun from the centre, and its velocity (GRAVITY 2018, Drimmel & Poggio 2018), as in Sawala et al. */
export const SUN = { at: 8.122, v: [12.9, 245.6, 7.78] as V3 }

export function place(s: Seen): { at: V3; v: V3; east: V3; north: V3 } {
  const a = s.ra * RAD, d = s.dec * RAD, r = 10 ** (s.modulus / 5 - 2), perMas = 4.740471 * r / 1000
  const out: V3 = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)], east: V3 = [-Math.sin(a), Math.cos(a), 0], north: V3 = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)]
  const at = turn(out.map(x => x * r) as V3), v = turn(out.map((x, i) => x * s.away + east[i] * s.east * perMas + north[i] * s.north * perMas) as V3)
  at[0] -= SUN.at
  return { at, v: v.map((x, i) => x + SUN.v[i]) as V3, east: turn(east), north: turn(north) }
}

export const names = ['milkyway', 'andromeda', 'm33', 'lmc'] as const
/** Measured values. Masses, distances and speeds along the line of sight: Sawala et al. (2025), table 1; concentration of Andromeda and drift of M33: Wu et al. (2026). */
export const halos: Record<(typeof names)[number], Halo> = { milkyway: { mass: 1e12, concentration: 10 }, andromeda: { mass: 1.3e12, concentration: 15 }, m33: { mass: 3e11, concentration: 10 }, lmc: { mass: 1.5e11, concentration: 10 } }
export const seen: Record<'andromeda' | 'm33' | 'lmc', Seen> = {
  andromeda: { ra: 10.6847, dec: 41.2687, modulus: 24.407, east: 36.57, north: -24.93, away: -301 },
  m33: { ra: 23.4621, dec: 30.6599, modulus: 24.67, east: 54.39, north: 10.19, away: -179.2 },
  lmc: { ra: 78.76, dec: -69.19, modulus: 18.477, east: 1910, north: 229, away: 262.2 },
}

export type Rules = { step: number; until: number; soft: number; drag: number; meet: number }
export const published: Rules = { step: 0.001, until: 10, soft: 20, drag: 1, meet: 20 }
export type Run = { /** Distance between us and Andromeda at every kept step. */ apart: Float32Array; every: number; /** When the two become one, or null. */ merged: number | null; nearest: { time: number; apart: number; speed: number }; /** Places of us, Andromeda, M33 and the LMC. */ track: Float32Array }

/** Speeds of dark matter particles along one direction (Zentner & Bullock 2003). */
const spread = (h: { top: number; scale: number }, r: number) => { const x = r / h.scale; return h.top * 1.4393 * x ** 0.354 / (1 + 1.1756 * x ** 0.725) }

export function run(start: Body[], rules: Rules = published, every = 10): Run {
  const n = start.length, x = new Float64Array(n * 3), v = new Float64Array(n * 3), a = new Float64Array(n * 3), alive = start.map(() => true), into = start.map((_, i) => i)
  const h = start.map(b => { const edge = edgeOf(b), scale = edge / b.concentration; return { mass: b.mass, edge, scale, c: b.concentration, rho: b.mass / (4 * Math.PI * scale ** 3 * mu(b.concentration)), top: 0, eps: 0 } })
  const settle = (k: typeof h[number]) => { k.top = Math.sqrt(G * k.mass / k.edge * 0.2162 * k.c / mu(k.c)); k.eps = k.scale >= 8 ? 2.2 * k.scale - 14 : 0.45 * k.scale }
  h.forEach(settle)
  let total = 0; const mean = [0, 0, 0, 0, 0, 0]
  for (const b of start) { total += b.mass; for (let k = 0; k < 3; k++) { mean[k] += b.at[k] * b.mass; mean[k + 3] += b.v[k] * b.mass } }
  start.forEach((b, i) => { for (let k = 0; k < 3; k++) { x[3 * i + k] = b.at[k] - mean[k] / total; v[3 * i + k] = b.v[k] - mean[k + 3] / total } })
  const pull = () => {
    a.fill(0)
    for (let i = 0; i < n; i++) if (alive[i]) for (let j = i + 1; j < n; j++) if (alive[j]) {
      const dx = x[3 * j] - x[3 * i], dy = x[3 * j + 1] - x[3 * i + 1], dz = x[3 * j + 2] - x[3 * i + 2], d2 = dx * dx + dy * dy + dz * dz, f = G / (d2 + rules.soft ** 2) ** 1.5 * KMS
      const p = f * h[j].mass, q = f * h[i].mass
      a[3 * i] += dx * p; a[3 * i + 1] += dy * p; a[3 * i + 2] += dz * p; a[3 * j] -= dx * q; a[3 * j + 1] -= dy * q; a[3 * j + 2] -= dz * q
      const [s, o] = h[i].mass < h[j].mass ? [i, j] : [j, i], host = h[o], d = Math.sqrt(d2)
      if (d < host.edge) {
        const ux = v[3 * s] - v[3 * o], uy = v[3 * s + 1] - v[3 * o + 1], uz = v[3 * s + 2] - v[3 * o + 2], u = Math.hypot(ux, uy, uz), X = u / (Math.SQRT2 * spread(host, Math.max(d, 0.1))), y = d / host.scale
        const log = Math.max(0, Math.log(d / h[s].eps)), k = rules.drag * 4 * Math.PI * G * G * h[s].mass * host.rho / (y * (1 + y) ** 2) * log / u ** 3 * (erf(X) - 2 * X / Math.sqrt(Math.PI) * Math.exp(-X * X)) * KMS, share = h[o].mass / (h[s].mass + h[o].mass)
        a[3 * s] -= k * ux * share; a[3 * s + 1] -= k * uy * share; a[3 * s + 2] -= k * uz * share
        a[3 * o] += k * ux * (1 - share); a[3 * o + 1] += k * uy * (1 - share); a[3 * o + 2] += k * uz * (1 - share)
      }
    }
  }
  const steps = Math.round(rules.until / rules.step), kept = Math.floor(steps / every) + 1, apart = new Float32Array(kept), track = new Float32Array(kept * n * 3), nearest = { time: 0, apart: 1e9, speed: 0 }
  let merged: number | null = null, falling = true
  const keep = (i: number, d: number) => { apart[i] = d; for (let b = 0; b < n; b++) for (let k = 0; k < 3; k++) track[(i * n + b) * 3 + k] = x[3 * into[b] + k] }
  pull()
  for (let s = 0; s <= steps; s++) {
    const i = into[0], j = into[1], d = Math.hypot(x[3 * j] - x[3 * i], x[3 * j + 1] - x[3 * i + 1], x[3 * j + 2] - x[3 * i + 2])
    if (s % every === 0) keep(s / every, d)
    // The first real approach. Before it the Magellanic Cloud swings us back and forth a little, which does not count.
    if (falling && merged === null) { if (d < nearest.apart) nearest.time = s * rules.step, nearest.apart = d, nearest.speed = Math.hypot(v[3 * j] - v[3 * i], v[3 * j + 1] - v[3 * i + 1], v[3 * j + 2] - v[3 * i + 2]); else if (nearest.apart < 300 && d > nearest.apart + 20) falling = false }
    const half = rules.step / 2
    for (let k = 0; k < 3 * n; k++) { v[k] += a[k] * half; x[k] += v[k] * KMS * rules.step }
    pull(); for (let k = 0; k < 3 * n; k++) v[k] += a[k] * half
    for (let p = 0; p < n; p++) if (alive[p]) for (let q = p + 1; q < n; q++) if (alive[q] && Math.hypot(x[3 * p] - x[3 * q], x[3 * p + 1] - x[3 * q + 1], x[3 * p + 2] - x[3 * q + 2]) < rules.meet) {
      const [big, small] = h[p].mass >= h[q].mass ? [p, q] : [q, p], sum = h[p].mass + h[q].mass
      for (let k = 0; k < 3; k++) { x[3 * big + k] = (x[3 * big + k] * h[big].mass + x[3 * small + k] * h[small].mass) / sum; v[3 * big + k] = (v[3 * big + k] * h[big].mass + v[3 * small + k] * h[small].mass) / sum }
      h[big].mass = sum; h[big].edge = Math.cbrt(sum / (4 / 3 * Math.PI * 200 * CRITICAL)); h[big].scale = h[big].edge / h[big].c; h[big].rho = sum / (4 * Math.PI * h[big].scale ** 3 * mu(h[big].c)); settle(h[big]); alive[small] = false
      for (let b = 0; b < n; b++) if (into[b] === small) into[b] = big
      if (merged === null && into[0] === into[1]) merged = s * rules.step
      pull()
    }
  }
  return { apart, every: rules.step * every, merged, nearest, track }
}
export function erf(x: number) { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y }

/** Radial speed and speed across the line between us, for a measured motion of Andromeda. */
export function motion(s: Seen) { const p = place(s), r = Math.hypot(...p.at), out = p.at.map(x => x / r) as V3, vr = p.v[0] * out[0] + p.v[1] * out[1] + p.v[2] * out[2]; return { apart: r, closing: -vr, across: Math.hypot(p.v[0] - vr * out[0], p.v[1] - vr * out[1], p.v[2] - vr * out[2]) } }
export function group(andromeda: Seen = seen.andromeda, h = halos): Body[] {
  return [{ ...h.milkyway, at: [0, 0, 0], v: [0, 0, 0] }, { ...h.andromeda, ...place(andromeda) }, { ...h.m33, ...place(seen.m33) }, { ...h.lmc, ...place(seen.lmc) }]
}
