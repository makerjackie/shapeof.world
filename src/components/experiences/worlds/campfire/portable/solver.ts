import { SIM_DEFAULTS as P } from '../engine/sim.js'
import { CALIBRATED_SOURCE as source, EARTH_BUOYANCY } from '../calibration'
import { STILL, type Effects } from '../bed'
import { gustEnvelope, WIND_X, WIND_Z } from '../wind'
import { FUEL_PLANE, HEAT_OF_COMBUSTION } from '../measurements'
import { AGE, BED, D, F, Grid, HEAT, ROOM, S, SMOKE, STRIDE, T, U, V, W, clamp, interpolate, ramp } from './grid'

// The coarse transport step mixes cold air into a hot cell much faster
// than the fine solver. Reduce unresolved cooling and retain 9.2 MJ/kg
// as sensible heat with a nominal cp of 1 kJ/(kg K). Both are assumptions.
const COOLING = 1.35
const SENSIBLE_HEAT = 9200

/**
 * Reduced grid solver for browsers without the WebGPU storage formats.
 * Reaction and soot closures adapted from Leon Lin's procedural-fire, MIT
 * (see engine/LICENSE). Semi-Lagrangian advection and an approximate
 * open-boundary pressure projection replace the full multigrid solver.
 * The grid is also the source of the cross sections and the probes.
 */
export class Plume {
  readonly grid: Grid
  field: Float32Array
  private previous: Float32Array
  private readonly rhs: Float32Array
  private readonly potential: Float32Array
  private readonly woodWeight: number
  private readonly bedWeight: number
  time = 0
  fuel = 1
  gravity = 1
  gustUntil = 0
  effects: Effects = STILL
  chemicalKw = 0
  thermalKw = 0
  tip = 0

  constructor(grid: Grid) {
    this.grid = grid
    this.field = new Float32Array(grid.length * STRIDE)
    this.previous = new Float32Array(this.field.length)
    this.rhs = new Float32Array(grid.length)
    this.potential = new Float32Array(grid.length)
    this.woodWeight = Math.max(1, grid.emitter.reduce((a, b) => a + b, 0))
    this.bedWeight = Math.max(1, grid.coal.reduce((a, b) => a + b, 0))
  }

  step(dt: number) {
    if (!(dt > 0) || dt > .05) return
    const { grid, field: from, previous: to, rhs, time } = this
    const { n, h, dx, emitter, coal, phase, edge, solid, added, rim } = grid
    const { cover, kindle, vapour, steam } = this.effects
    // The cover closes the last gap at the end of its way down.
    const sealed = cover ** 3, smother = Math.exp(-7 * sealed * dt)
    const fuel = clamp(this.fuel, 0, 2), gravity = clamp(this.gravity)
    const wind = gustEnvelope(this.gustUntil - time)
    const stride = dt / dx
    const fuelLoss = Math.exp(-P.fuelDissip * dt), dilution = Math.exp(-P.vitDecay * dt)
    const smokeLoss = Math.exp(-P.smokeDissip * dt), drag = Math.exp(-.45 * dt)
    const dv = dx * dx * dx
    // The supply is a mass flow, not a fixed fraction in every hot cell.
    // Divide by cell mass and total patch weight so refining the grid does
    // not enlarge the burner. Heat of combustion remains an assumption.
    const woodRate = .034 * fuel * dt / (353 * dv * this.woodWeight)
    const bedRate = .012 * fuel * dt / (353 * dv * this.bedWeight)
    let burnt = 0, thermal = 0, tip = 0
    let i = 0, p = 0
    for (let z = 0; z < n; z++) for (let y = 0; y < h; y++) for (let x = 0; x < n; x++, i++, p += STRIDE) {
      if (solid[i]) continue
      const a = x - from[p + U] * stride, b = y - from[p + V] * stride, c = z - from[p + W] * stride
      const outside = a < -.5 || b < -.5 || c < -.5 || a > n - .5 || b > h - .5 || c > n - .5
      if (outside) {
        // Fresh air enters through the lateral boundaries of the domain.
        to.fill(0, p, p + STRIDE)
        to[p + U] = WIND_X * wind
        to[p + W] = WIND_Z * wind
      } else {
        interpolate(grid, from, a, b, c, to, p, HEAT)
      }

      let temp = to[p + T], f = to[p + F], d = to[p + D], soot = to[p + S]
      let weightedAge = to[p + AGE], smoke = to[p + SMOKE], tag = to[p + BED]
      let u = to[p + U], v = to[p + V], w = to[p + W]
      const burnSite = emitter[i] + kindle * added[i] * 1.5, bed = coal[i]
      if (fuel > 0 && (burnSite > 0 || bed > 0)) {
        // Patches remain attached to their log; the release rate, not the
        // position of the fuel, varies as each patch heats and cools.
        const t = phase[i]
        const patch = .06 + .94 * ramp(-.45, .52, Math.sin(t * 1.45 + .70 * Math.cos(time * 2.1 - t)))
        const pulse = .75 + .25 * Math.cos(time * 6.1 + t * 1.7 + .95 * Math.sin(time * 4.4 + t))
        const wood = burnSite * patch * pulse * 2.3 * woodRate
        const char = bed * bedRate * (1 + 1.4 * wind) * (1 + .78 * Math.sin(t * 2.5 + time * 5.1))
        const blend = 1 - Math.exp(-(wood + char) * (ROOM + temp))
        const woodMix = wood / (wood + char + 1e-10)
        const newFuel = (source.fuelSrc * woodMix + source.bedFuel * (1 - woodMix))
        f += (newFuel - f) * blend
        d += (1 - newFuel - d) * blend
        weightedAge *= 1 - blend
        soot *= 1 - blend
        tag += (1 - woodMix - tag) * blend
        const pilot = Math.max(bed * source.bedTemp, Math.sqrt(burnSite) * (.4 + .6 * patch) * .82)
        temp = Math.max(temp, pilot * 1000 * Math.min(1, fuel * 4))
        v = Math.max(v, P.srcVel * blend)
        smoke += dt * P.smolder * (1 - patch) * burnSite * fuel
      }
      // White smoke from the heated log: steam and unburnt gas, still too cool to flame.
      if (vapour > 0 && added[i] > 0) {
        const k = vapour * added[i]
        smoke += dt * .34 * k
        temp = Math.max(temp, 95 * k)
        v = Math.max(v, .55 * k)
      }
      // Water boiling off the coals takes their heat away and drives a cloud upward.
      if (steam > 0 && (bed > 0 || burnSite > 0)) {
        const k = steam * Math.min(1, bed + burnSite)
        smoke += dt * 1.1 * k
        temp += (100 - temp) * Math.min(1, dt * 16 * k)
        v = Math.max(v, 1.25 * k)
      }
      if (sealed > .5 && rim[i] > 0) {
        smoke += dt * .035 * rim[i]
        v = Math.max(v, .22 * rim[i])
      }

      // All fractions are local to this cell. An oxygen-starved parcel
      // cannot release more energy than its entrained air permits.
      const t0 = ROOM + temp
      const air = Math.max(0, 1 - f - d) * (1 - sealed)
      const age = Math.min(4, dt + weightedAge / Math.max(f + d, .0001))
      const ignition = ramp(P.ignT - 50, P.ignT + 50, t0)
      const burntHere = ignition > 0 ? Math.min(f, air / P.rs) * (1 - Math.exp(-P.kMix * ignition * dt)) : 0
      const rise = Math.min(SENSIBLE_HEAT * burntHere, Math.max(0, 2100 - t0))
      const q = rise / dt
      const hot = t0 + rise
      f -= burntHere
      d += (1 + P.rs) * burntHere
      if (hot > 1000) soot += P.sootForm * burntHere * ramp(.015, .05, age) * ramp(1000, 1400, hot) * (1 - tag)
      if (soot > 1e-6) {
        const loss = (.25 + air) * ramp(1100, 1400, hot)
          + .5 * air * ramp(850, 1100, hot) * (1 - ramp(1100, 1300, hot))
        soot *= Math.exp(-(P.sootDissip + P.sootOx * loss) * dt)
      } else soot = 0
      const th = hot * .001
      const radiation = clamp(P.radCool * 970 * soot * th * th * (th ** 4 - .00737), 0, 6000)
      const cooling = 1 - ramp(500, 5000, q)
      temp = Math.max(0, hot - ROOM - radiation * dt) * Math.exp(-COOLING * cooling * dt)
      if (sealed > 0) { temp *= smother; soot *= smother }
      f *= fuelLoss; d *= dilution
      to[p + T] = temp
      to[p + F] = f
      to[p + D] = d
      to[p + S] = soot
      to[p + AGE] = (f + d) * age
      to[p + SMOKE] = (smoke + (hot < 900 ? soot * .1 * dt : 0)) * smokeLoss
      to[p + BED] = tag
      to[p + HEAT] = q
      // Small transverse disturbances break symmetry at the fire. Their
      // effect is advected into the plume, never painted onto the screen.
      if (temp > 10 && y < n * .58) {
        const wobble = Math.min(1, temp * .001) * dt * gravity * 3.5
        u += wobble * Math.sin(time * 8.7 + z * dx * 21 + y * dx * 8)
        w += wobble * Math.cos(time * 7.3 + x * dx * 18 - y * dx * 12)
      }
      const relax = Math.min(1, dt * (4 - 3.4 * edge[i]))
      to[p + U] = u * drag + (wind * WIND_X - u) * relax
      to[p + V] = (v + EARTH_BUOYANCY * gravity * temp * .001 * dt) * drag
      to[p + W] = w * drag + (wind * WIND_Z - w) * relax
      rhs[i] = Math.min(P.expansion * q / hot, 60) * dx
      burnt += burntHere / t0
      thermal += q / (temp + ROOM)
      const visible = ROOM + temp * edge[i]
      if (visible > 1000 && soot * edge[i] > .02 || visible > 900 && q * edge[i] > 3000 && age < .05) tip = Math.max(tip, y + .5)
    }
    this.field = to
    this.previous = from
    this.chemicalKw = burnt * 353 * HEAT_OF_COMBUSTION * dv / dt / 1000
    this.thermalKw = thermal * 354800 * dv / 1000
    this.tip = Math.max(0, tip * dx - FUEL_PLANE)
    this.project()
    this.time += dt
  }

  private project() {
    const { grid, field, rhs, potential: p } = this
    const { n, h, plane: l, solid } = grid
    const dn = n * STRIDE, dl = l * STRIDE
    // Pressure is scaled by dt/dx. Ambient gauge pressure at open faces,
    // zero normal flow at the ground. Warm-start from the preceding step.
    for (let z = 1; z < n - 1; z++) for (let y = 1; y < h - 1; y++) {
      const row = z * l + y * n
      for (let i = row + 1; i < row + n - 1; i++) {
        if (solid[i]) continue
        const a = i * STRIDE
        rhs[i] -= .5 * (field[a + STRIDE + U] - field[a - STRIDE + U]
          + field[a + dn + V] - field[a - dn + V] + field[a + dl + W] - field[a - dl + W])
      }
    }
    for (let k = 0; k < 5; k++) {
      for (let z = 1; z < n - 1; z++) for (let y = 1; y < h - 1; y++) {
        const row = z * l + y * n
        for (let i = row + 1; i < row + n - 1; i++) {
          if (solid[i]) continue
          const self = p[i]
          const v = (solid[i - 1] ? self : p[i - 1]) + (solid[i + 1] ? self : p[i + 1])
            + (y === 1 || solid[i - n] ? self : p[i - n]) + (solid[i + n] ? self : p[i + n])
            + (solid[i - l] ? self : p[i - l]) + (solid[i + l] ? self : p[i + l])
          p[i] = (v + rhs[i]) / 6
        }
      }
    }
    for (let z = 1; z < n - 1; z++) for (let y = 1; y < h - 1; y++) {
      const row = z * l + y * n
      for (let i = row + 1; i < row + n - 1; i++) {
        if (solid[i]) continue
        const a = i * STRIDE
        const u = field[a + U] - .5 * (p[i + 1] - p[i - 1])
        const v = field[a + V] - .5 * (p[i + n] - (y === 1 ? p[i] : p[i - n]))
        const w = field[a + W] - .5 * (p[i + l] - p[i - l])
        field[a + U] = clamp(u, solid[i - 1] ? 0 : -6, solid[i + 1] ? 0 : 6)
        field[a + V] = clamp(v, y === 1 || solid[i - n] ? 0 : -3, solid[i + n] ? 0 : 8)
        field[a + W] = clamp(w, solid[i - l] ? 0 : -6, solid[i + l] ? 0 : 6)
      }
    }
  }
}
