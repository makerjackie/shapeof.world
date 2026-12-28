import { describe, expect, it } from 'vitest'
import { Box3, Group, Line3, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { lockingContact, PITCH, stageMarks, TEETH } from './escapement'
import { Hairspring, indexPins } from './hairspring'
import { impacts } from './impacts'
import {
  advance, arborAngle, balanceAngle, carry, crossing, DEFAULT_SETTINGS as settings, escapeAdvance, ESCAPEMENT_TURN,
  forkAngle, handSeconds, runFree, smallSeconds, TAU, wheel, wheelAngle, WHEELS, wind, type WatchState,
} from './model'
import { BLADE, jammed, probeFor, ProbeTap, referenceTooth, release, repeatAtWheel, sourceOf, stepLock, STOP, TOOTH_MARKS } from './repair'
import { progress, seek, seekReplay } from './slowmo'
import { lengthFor } from './share'
import { makeStop } from './stop'

const train = (s: WatchState) => WHEELS.map(w => wheelAngle(w, s))
const moving = (s: WatchState) => [...train(s), forkAngle(s, settings), balanceAngle(s, settings), handSeconds(s), smallSeconds(s)]
const degrees = (angle: number) => angle * 360 / TAU

describe('a wound train held at the fourth wheel', () => {
  it('blocks the whole train even if the visitor keeps winding or tries to run it free', () => {
    const s = jammed(), more = wind(s, 2)
    expect(smallSeconds(s) % 60).toBeCloseTo(24, 9)
    expect(more.reserve).toBeGreaterThan(s.reserve)
    expect(arborAngle(more)).not.toBe(arborAngle(s))
    expect(moving(more)).toEqual(moving(s))
    expect(balanceAngle(more, settings)).toBe(0)
    expect(advance(more, 144000, settings)).toBe(more)
    expect(runFree(more, 0)).toBe(more)
    expect(carry(more, 60)).toBe(more)
    expect(seek(more, .65)).toBe(more)
    expect(seekReplay(more, .65)).toBe(more)
    expect(stepLock(more, 2)).toBe(more)
    expect(impacts(s, more, settings)).toEqual([])
  })

  it('fits the physical tongue against the advancing flank without reaching the next tooth', () => {
    const fourth = wheel('fourth'), pitch = TAU / fourth.teeth
    const tooth = (BLADE.angle - wheelAngle(fourth, jammed())) / pitch - .46 / 2
    expect(tooth).toBeCloseTo(Math.round(tooth), 9)
    expect(BLADE.width).toBeLessThan(BLADE.root * Math.sin(pitch * (1 - .46)))
    expect(BLADE.z - BLADE.thickness / 2).toBeGreaterThan(1.17 + .02)
    expect(BLADE.z + BLADE.thickness / 2).toBeLessThan(1.33 - .028)
    expect(Math.hypot(STOP[0] - fourth.x, STOP[1] - fourth.y) - .67).toBeGreaterThan(BLADE.tip)
    // Cast along a passing tooth, rather than testing only the logical flag.
    const fixture = makeStop(), x = Math.cos(BLADE.angle), y = Math.sin(BLADE.angle)
    const tangent = new Vector3(-y, x, 0)
    const point = new Vector3(fourth.x + x * BLADE.radius, fourth.y + y * BLADE.radius, BLADE.z)
    const ray = new Raycaster(point.addScaledVector(tangent, -.035), tangent, 0, .16)
    const check = () => { fixture.root.updateMatrixWorld(true); return ray.intersectObject(fixture.pin, true) }
    fixture.update(true, true, false, true, 0)
    const seated = new Box3().setFromObject(fixture.root)
    expect(seated.min.z).toBeCloseTo(0, 6) // main plate
    expect(seated.max.z).toBeLessThan(2.2) // bridge underside
    expect(check()[0].distance).toBeCloseTo(.035, 6)
    fixture.update(true, false, false, false, .01)
    expect(check()).toHaveLength(0)
    fixture.update(true, true, true, true, 0)
    expect(check()[0].distance).toBeCloseTo(.035, 6)
    fixture.update(true, false, true, false, 0)
    expect(fixture.pin.visible).toBe(false)
    fixture.dispose()
  })

  it('withdraws the stop without jumping, then drives all five wheels and the dial from eight locks', () => {
    for (const reserve of [.76, 1]) {
      const blocked = { ...jammed(), reserve }, free = release(blocked), later = advance(free, 1, settings)
      expect(moving(free)).toEqual(moving(blocked))
      expect(release(free)).toBe(free)
      expect(later.reserve).toBeLessThan(free.reserve)
      expect(smallSeconds(later) - smallSeconds(free)).toBeCloseTo(1, 6)
      for (const w of WHEELS) {
        const rotation = wheelAngle(w, later) - wheelAngle(w, free)
        expect(rotation / TAU).toBeCloseTo(w.ratio / 3600, 8)
      }
      const heard = impacts(free, later, settings).filter(e => e.contact === 'lock')
      expect(heard.map(e => e.side)).toEqual(Array(4).fill(['entry', 'exit']).flat())
      expect(impacts(later, jammed(), settings)).toEqual([])
    }
  })

  it('keeps the breathing coil between its curb pins and clear of the balance and cock', () => {
    const material = new MeshBasicMaterial(), spring = new Hairspring(material)
    const arm = new Group(), fixed = new Group(), pins = indexPins(arm, material, fixed, material)
    pins.lift(0)
    const stud = fixed.children[0].position.clone().setZ(0)
    const pinsXY = [-1, 0, 1].flatMap(rate => arm.children.map(pin =>
      pin.position.clone().setZ(0).applyAxisAngle(new Vector3(0, 0, 1), (lengthFor(rate) - 1) * 1.15)))
    const wire = spring.mesh.geometry.getAttribute('position')
    const segment = new Line3(), nearest = new Vector3()
    for (const swing of [-300, -200, -100, 0, 100, 200, 300]) {
      spring.set(swing * TAU / 360)
      let low = Infinity, high = -Infinity, clearance = Infinity
      // Eight vertices around each cross-section. Trace the actual centre
      // line and allow for both the ribbon half-width and the curb radius.
      for (let i = 0; i < wire.count; i += 8) {
        low = Math.min(low, wire.getZ(i))
        high = Math.max(high, wire.getZ(i + 1))
        segment.start.copy(segment.end)
        segment.end.set((wire.getX(i) + wire.getX(i + 4)) / 2, (wire.getY(i) + wire.getY(i + 4)) / 2, 0)
        if (!i) continue
        for (const pin of pinsXY) {
          segment.closestPointToPoint(pin, true, nearest)
          clearance = Math.min(clearance, pin.distanceTo(nearest) - .017 - .042)
        }
      }
      expect(low).toBeGreaterThan(3.02) // top of the balance rim, mm
      expect(high).toBeLessThan(3.72) // underside of its cock
      expect(segment.end.distanceTo(stud)).toBeLessThan(.0001)
      expect(clearance).toBeGreaterThan(.005)
    }
    pins.dispose(); spring.dispose(); material.dispose()
  })

  it('shows the actual source and needs a separate tap on the stop after choosing the fourth wheel', () => {
    const path = ['barrel', 'center', 'third', 'fourth', 'escape', 'fork', 'balance'] as const
    for (const [i, part] of path.entries()) {
      expect(sourceOf(part)).toBe(path[i - 1])
      expect(probeFor(part, 'fourth')).toBe(part)
      expect(probeFor('stop', part)).toBe(part === 'fourth' ? 'stop' : 'fourth')
    }
    expect(probeFor('stop', null)).toBe('fourth')
    expect(probeFor('stop', null, false)).toBe('fourth')
    expect(probeFor('stop', 'fourth', false)).toBeUndefined()
    expect(probeFor('stop', 'fourth', true)).toBe('stop')
    expect(probeFor('hairspring', null)).toBe('balance')
    expect(probeFor('collet', 'fourth')).toBe('balance')
    for (const other of ['', 'plate', 'trainBridge', 'secondHand', 'glass']) expect(probeFor(other, 'fourth')).toBeUndefined()
  })

  it('requires a new press when the close-up instantly replaces the wide view under the finger', () => {
    const a = { clientX: 98, clientY: 551, timeStamp: 700 }
    expect(repeatAtWheel(a, { ...a, clientY: 544, timeStamp: 810 })).toBe(true)
    expect(repeatAtWheel(a, { ...a, clientX: 132, timeStamp: 810 })).toBe(false)
    expect(repeatAtWheel(a, { ...a, timeStamp: 1050 })).toBe(false)
    expect(repeatAtWheel(undefined, a)).toBe(false)
    expect(repeatAtWheel(a, undefined)).toBe(false)
  })

  it('ignores cancelled, multi-touch, long and out-and-back gestures and consumes a good tap once', () => {
    const tap = new ProbeTap(), p = { pointerId: 1, clientX: 40, clientY: 30, timeStamp: 0 }
    tap.start(p, 'stop'); tap.move({ ...p, clientX: 50 }); expect(tap.finish(p, 'stop')).toBe(false)
    tap.start(p, 'stop'); tap.move({ ...p, pointerId: 2 }); expect(tap.finish(p, 'stop')).toBe(false)
    tap.start(p, 'stop'); tap.cancel(); expect(tap.finish(p, 'stop')).toBe(false)
    tap.start(p, 'stop'); expect(tap.finish({ ...p, timeStamp: 1100 }, 'stop')).toBe(false)
    tap.start(p, 'stop'); expect(tap.finish(p, 'fourth')).toBe(false)
    tap.start(p, 'stop'); expect(tap.finish({ ...p, timeStamp: 150 }, 'stop')).toBe(true)
    expect(tap.finish(p, 'stop')).toBe(false)
  })
})

describe('stepping on the actual landing of a pallet stone', () => {
  it('brings each successive toe onto the opposite stone at the calculated lock', () => {
    const contacts = (s: WatchState) => {
      const side = crossing(s, settings).side, angle = degrees(wheelAngle(wheel('escape'), s) - ESCAPEMENT_TURN)
      const fork = degrees(forkAngle(s, settings))
      return {
        landing: lockingContact(angle, fork, side === 'entry' ? 'exit' : 'entry'),
        freed: lockingContact(angle, fork, side),
      }
    }
    for (const beat of [0, 1]) {
      let at = stepLock({ ...release(jammed()), beats: beat }, 0)
      const first = contacts(at).landing.tooth
      for (let i = 0; i < TEETH; i++) {
        const { landing, freed } = contacts(at)
        expect(landing.tooth).toBe((first + i) % TEETH)
        expect(referenceTooth(at)).toBe(landing.tooth)
        const r = Math.hypot(...TOOTH_MARKS[landing.tooth])
        // Never paint a marker across the polished bevel or a hole in the rim.
        expect(r - .071).toBeGreaterThan(1.44 + .022)
        expect(r + .071).toBeLessThan(1.79 - .022)
        expect(landing.gap).toBeLessThan(.001)
        expect(freed.gap).toBeGreaterThan(.02)
        at = stepLock(at, 2)
      }
    }
  })
  it('reverses by one or two beats without inventing a sound on reverse or after a held contact', () => {
    for (const beat of [0, 1, 42, 49173, 99999996]) {
      const s = stepLock({ ...release(jammed()), beats: beat, elapsed: beat / 8 }, 0)
      const mark = crossing(s, settings)
      expect(mark.stage).toBe('lock')
      expect(mark.swing).toBeCloseTo(stageMarks(mark.side).lock, 5)
      expect(impacts(s, advance(s, .001, settings), settings)).toEqual([])
      const half = stepLock(s, 1), tooth = stepLock(s, 2)
      expect(crossing(half, settings).side).not.toBe(mark.side)
      expect(crossing(tooth, settings).side).toBe(mark.side)
      expect(escapeAdvance(tooth) - escapeAdvance(s)).toBeCloseTo(2, 6)
      expect(degrees(wheelAngle(wheel('escape'), tooth) - wheelAngle(wheel('escape'), s))).toBeCloseTo(-PITCH, 5)
      expect(degrees(wheelAngle(wheel('fourth'), tooth) - wheelAngle(wheel('fourth'), s))).toBeCloseTo(1.5, 5)
      expect(smallSeconds(tooth) - smallSeconds(s)).toBeCloseTo(.25, 6)
      expect(impacts(s, tooth, settings).filter(e => e.contact === 'lock')).toHaveLength(2)
      expect(impacts(tooth, s, settings)).toEqual([])
      for (const back of [stepLock(half, -1), stepLock(tooth, -2)]) {
        expect(back.beats).toBe(s.beats)
        expect(back.phase).toBeCloseTo(s.phase, 10)
        expect(back.reserve).toBeCloseTo(s.reserve, 10)
        expect(train(back)).toEqual(train(s))
      }
    }
  })
  it('stays put at both physical limits', () => {
    const first = stepLock(release(jammed()), 0), empty = { ...first, reserve: 0 }
    expect(stepLock(first, -2)).toBe(first)
    expect(stepLock(empty, 1)).toBe(empty)
  })
  it('scrubs on the same pair even at the first lock, without rewinding before the repair', () => {
    const repaired = release(jammed()), first = stepLock(repaired, 0)
    const after = stepLock(first, 2), back = stepLock(after, -2)
    const held = seekReplay(back, progress(back))
    expect(held.beats).toBe(0)
    expect(held.phase).toBeCloseTo(first.phase, 9)
    expect(held.reserve).toBeCloseTo(first.reserve, 10)
    const zero = seekReplay(held, 0)
    expect(zero.beats).toBe(0)
    expect(zero.phase).toBe(0)
    expect(zero.elapsed).toBeCloseTo(0, 10)
    expect(zero.reserve).toBeCloseTo(repaired.reserve, 10)
    for (const v of [.37, .55, .65, .88]) {
      const at = seekReplay(held, v)
      expect(progress(at)).toBeCloseTo(v, 6)
      expect(at.indicated).toBe(at.beats / 8)
      expect(at.elapsed).toBeCloseTo((at.beats + at.phase) / 8, 10)
      expect(at.reserve).toBeCloseTo(repaired.reserve - at.elapsed / 144000, 10)
    }
    expect(seekReplay(held, NaN)).toBe(held)
    expect(seekReplay(held, Infinity)).toBe(held)
  })
})
