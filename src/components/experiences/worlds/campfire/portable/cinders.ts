import type { Vec3 } from '../fields'
import type { InstantMeasurement } from '../measurements'
import { clamp, Grid, interpolate, U } from './grid'

export type Fleck = {
  x: number; y: number; z: number; u: number; v: number; w: number
  temperature: number; diameter: number; age: number; life: number
}

/** Small suspended charcoal fragments. Wind cuts and changes in gravity
 * act on each particle, including those that left the fire before the edit. */
export class Cinders {
  readonly sparks: Fleck[] = []
  private readonly vel = new Float32Array(3)
  private seed = 72
  private carry = 0
  private random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  burst(strength: number) {
    this.carry = Math.min(54, this.carry + Math.floor(3 + 21 * clamp(strength)))
  }

  advance(dt: number, grid: Grid, field: Float32Array, power: number, fuel: number, gravity: number) {
    this.carry = fuel > 0 ? this.carry + dt * Math.min(48, .23 * power) : 0
    const burst = this.carry > 3
    while (this.carry >= 1) {
      this.carry -= 1
      if (this.sparks.length >= 160) continue
      const a = Math.PI * 2 * this.random(), r = .04 + this.random() * .15
      const diameter = .18 + this.random() ** 2 * .68
      this.sparks.push({
        x: r * Math.cos(a), y: .10 + .095 * this.random(), z: r * Math.sin(a),
        u: (this.random() - .5) * (burst ? 2.6 : .8), v: (burst ? 2 : .35) + 2.5 * this.random(),
        w: (this.random() - .5) * (burst ? 2.6 : .8), diameter, age: 0,
        life: .35 + diameter * (1.1 + 1.2 * this.random()), temperature: 1160 + this.random() * 640,
      })
    }

    const { dx } = grid
    let live = 0
    for (const p of this.sparks) {
      p.age += dt
      if (p.age >= p.life || p.temperature < 720 || p.y < .01 || p.y > 2.2 || Math.hypot(p.x, p.z) > 1.3) continue
      if (p.y < 1.8 && Math.abs(p.x) < .6 && Math.abs(p.z) < .6) {
        interpolate(grid, field, (p.x + .6) / dx - .5, p.y / dx - .5, (p.z + .6) / dx - .5, this.vel, 0, 3, U)
      } else this.vel.fill(0)
      // Drag relaxes toward local gas velocity. Diameters are in mm.
      const drag = 1 - Math.exp(-dt / (.016 + .09 * p.diameter))
      p.u += (this.vel[0] - p.u) * drag
      p.v += (this.vel[1] - p.v) * drag - dt * 9.81 * gravity
      p.w += (this.vel[2] - p.w) * drag
      p.x += dt * p.u
      p.y += dt * p.v
      p.z += dt * p.w
      p.temperature -= dt * (275 + 760 * p.age / p.life) / (.48 + p.diameter)
      this.sparks[live++] = p
    }
    this.sparks.length = live
  }

  measure(): InstantMeasurement['spark'] {
    let top: Fleck | undefined, count = 0
    for (const p of this.sparks) {
      if (p.y >= 0 && p.y < 1.8 && Math.abs(p.x) < .6 && Math.abs(p.z) < .6) {
        count++
        if (!top || p.temperature > top.temperature) top = p
      }
    }
    const position: Vec3 = top ? [top.x, top.y, top.z] : [0, 0, 0]
    return { count, position, diameter: top?.diameter ?? 0, temperature: top?.temperature ?? 0 }
  }
}
