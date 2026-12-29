import { describe, expect, it } from 'vitest'

import { Fleet, type Ship } from './fleet'
import type { GateId } from './network'

const scale = { ppu: 7, length: 25, rate: 1 }
const shut = (...gates: GateId[]) => new Set<GateId>(gates)
const run = (fleet: Fleet, seconds: number, watch?: () => void) => { for (let t = 0; t < seconds; t += 1 / 30) { fleet.step(1 / 30, scale); watch?.() } }
const has = (ship: Ship) => [ship.x, ship.y, ship.heading, ship.pace, ship.size].every(Number.isFinite)
/** Ships that crossed a gate between two moments. */
const side = (ship: Ship) => Math.sign(ship.s - ship.edge.gateAt)

describe('fleet', () => {
  it('sails several hundred ships without losing one', () => {
    const fleet = new Fleet(340)
    expect(fleet.ships.length).toBeGreaterThan(300)
    run(fleet, 60)
    expect(fleet.ships.every(has)).toBe(true)
    expect(fleet.ships.filter(ship => ship.port <= 0 && ship.pace > .5).length).toBeGreaterThan(fleet.ships.length * .85)
  })
  it('first piles up at a gate that shuts, then turns round one by one', () => {
    const fleet = new Fleet(340)
    run(fleet, 4)
    fleet.set(shut('suez'))
    let most = 0
    const counts: number[] = []
    run(fleet, 26, () => { most = Math.max(most, fleet.waiting); counts.push(fleet.waiting) })
    expect(most).toBeGreaterThanOrEqual(5)
    expect(fleet.waiting).toBe(0)
    // Never more than a couple leave at the same moment.
    for (let i = 1; i < counts.length; i++) expect(counts[i - 1] - counts[i]).toBeLessThanOrEqual(2)
  })
  it('lets no ship through a shut gate', () => {
    const fleet = new Fleet(340)
    run(fleet, 3)
    fleet.set(shut('suez', 'panama', 'hormuz'))
    let before = fleet.ships.map(ship => ({ edge: ship.edge, side: side(ship) })), leaks = 0
    run(fleet, 40, () => {
      const now = fleet.ships.map(ship => ({ edge: ship.edge, side: side(ship) }))
      now.forEach((ship, i) => { if (ship.edge.gate && fleet.closed.has(ship.edge.gate) && ship.edge === before[i].edge && ship.side * before[i].side < 0) leaks++ })
      before = now
    })
    expect(leaks).toBe(0)
  })
  it('sends the Suez fleet round Africa, and back again when the canal opens', () => {
    const fleet = new Fleet(340)
    /** Ships off southern Africa, on average over twenty days. */
    const round = () => { let sum = 0, n = 0; run(fleet, 20, () => { sum += fleet.ships.filter(ship => ship.port <= 0 && ship.x > -20 && ship.x < 45 && ship.y < -12).length; n++ }); return sum / n }
    const usual = round()
    fleet.set(shut('suez')); run(fleet, 25)
    expect(round()).toBeGreaterThan(usual * 1.8)
    fleet.set(shut()); run(fleet, 45)
    expect(round()).toBeLessThan(usual * 1.4)
  })
  it('holds the line while a ship is stuck', () => {
    const fleet = new Fleet(340)
    fleet.hold = true; fleet.set(shut('suez'), 11); fleet.settle(14, scale)
    const { waiting } = fleet
    expect(waiting).toBeGreaterThanOrEqual(12)
    run(fleet, 10)
    expect(fleet.waiting).toBeGreaterThanOrEqual(waiting)
    fleet.hold = false; fleet.set(shut()); run(fleet, 5)
    expect(fleet.waiting).toBe(0)
  })
  it('starts a new chapter with every ship on her usual route, and a full line at the canal', () => {
    const fleet = new Fleet(340)
    fleet.set(shut('suez')); run(fleet, 40)
    expect(fleet.disturbed).toBe(true)
    fleet.reset()
    expect(fleet.disturbed).toBe(false)
    expect(fleet.ships.every(ship => has(ship) || Number.isNaN(ship.heading))).toBe(true)
    fleet.hold = true; fleet.set(shut('suez'), 16); fleet.settle(14, scale)
    expect(fleet.waiting).toBeGreaterThanOrEqual(12)
  })
  it('fills the Persian Gulf with ships that cannot leave once Hormuz is shut', () => {
    const fleet = new Fleet(340), inside = () => fleet.ships.filter(ship => ship.gate === 'hormuz' && ship.dir > 0 && ship.waited > 0).length
    run(fleet, 3)
    fleet.set(shut('hormuz')); run(fleet, 8)
    const early = inside()
    run(fleet, 30)
    expect(inside()).toBeGreaterThanOrEqual(Math.max(8, early))
    expect(fleet.ships.filter(ship => ship.gate === 'hormuz' && ship.edge.gate === 'hormuz' && (ship.s - ship.edge.gateAt) * ship.dir > 0)).toHaveLength(0)
  })
  it('keeps every ship afloat with everything shut', () => {
    const fleet = new Fleet(250)
    fleet.set(shut('suez', 'bab', 'hormuz', 'malacca', 'panama', 'bosporus', 'danish')); run(fleet, 60)
    expect(fleet.ships.every(has)).toBe(true)
  })
})
