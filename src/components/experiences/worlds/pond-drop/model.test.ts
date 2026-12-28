import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { arcAt, arcLength, bodyFrame, bodyPoint, girth, plantCilia, seeded, tAtArc } from './body'
import { bacterium, besideWords, between, bodyLengthsPerSecond, euglena, guestHalfHeight, halfHeights, hangingDrop, lastStation, nearestStation, paramecium, phage, residents, ringSlices, scaleBar, slowdown, stations, statorTeeth, statorTurn, tardigrade, tripSeconds, virusShare, volvox, vorticella } from './model'
import { measured, middleLine, motorSeat, roots } from './Bacterium'
import { fullness } from './Cell'
import { plastidShare } from './Chloroplast'
import { unpack } from './protein'
import { stalk } from './Vorticella'
import { createPaths, onPath, wallAt } from './Water'
import { onLoop, strands, weed } from './Weed'
import { layers } from './Motor'

it('swims six body lengths a second', () => {
  expect(Math.round(bodyLengthsPerSecond)).toBe(6)
})

it('hangs a drop of ordinary size that narrows towards the leaf', () => {
  const drop = hangingDrop()
  expect(drop.microlitres).toBeGreaterThan(15)
  expect(drop.microlitres).toBeLessThan(50)
  expect(drop.outline.at(-1)!.r).toBeLessThan(drop.radius / 2)
})

it('keeps every swimmer in the water', () => {
  for (const path of createPaths(seeded(77))) {
    for (let i = 0; i < 200; i++) {
      const { x, y, z } = onPath(path, i / 200 * Math.PI * 2, new Vector3())
      expect(Math.hypot(x, z)).toBeLessThan(wallAt(y) - paramecium.length / 2)
    }
  }
})

it('keeps the measured length and width', () => {
  expect(bodyPoint(0, 0).x - bodyPoint(1, 0).x).toBeCloseTo(paramecium.length)
  const widest = Math.max(...Array.from({ length: 200 }, (_, i) => girth(i / 200) * 2))
  expect(widest).toBeCloseTo(paramecium.width, 0)
})

it('points every normal outward and measures along the skin', () => {
  const normal = new Vector3(), back = new Vector3()
  for (const t of [0.05, 0.3, 0.5, 0.9]) {
    for (const turn of [0, 1.5, 3, 4.6]) {
      bodyFrame(t, turn, normal, back)
      expect(normal.length()).toBeCloseTo(1)
      expect(Math.abs(normal.dot(back))).toBeLessThan(0.02)
      expect(back.x).toBeLessThan(0.1)
    }
  }
  expect(tAtArc(arcAt(0.4))).toBeCloseTo(0.4, 2)
  expect(arcLength).toBeGreaterThan(paramecium.length)
})

it('plants thousands of cilia, not hundreds', () => {
  const count = plantCilia(seeded(1)).length
  expect(count).toBeGreaterThan(3500)
  expect(count).toBeLessThan(7000)
})

it('slows down as it closes in and labels with round lengths', () => {
  expect(slowdown(0)).toBeCloseTo(1)
  expect(slowdown(stations.length - 1)).toBeCloseTo(stations.at(-1)!.slow)
  expect(between([100, 1], 0.5)).toBeCloseTo(10)
  expect(scaleBar(2, 130)).toEqual({ micrometres: 50, pixels: 100 })
})

it('gets closer at every station', () => {
  for (const [aspect, tilt] of [[1.6, 0.31], [0.46, 1.06]] as const) {
    const heights = halfHeights(aspect, { width: 0.76, height: 0.86 }, tilt)
    expect(heights).toHaveLength(stations.length)
    heights.slice(1).forEach((height, i) => expect(height).toBeLessThan(heights[i]!))
  }
})

it('turns the stators the same way whichever way the ring goes', () => {
  const step = 0.01, gear = ringSlices / statorTeeth
  const forward = statorTurn(1 + step, 0.5, 0) - statorTurn(1, 0.5, 0)
  const reversed = statorTurn(1 - step, 0.5, 1) - statorTurn(1, 0.5, 1)
  expect(forward).toBeCloseTo(-gear * step, 6)
  expect(Math.sign(reversed)).toBe(Math.sign(forward))
  for (let round = 0; round < 6; round += 0.37) expect(Math.abs(statorTurn(round, 0.5, 1) - statorTurn(round, 0.5, 0))).toBeLessThanOrEqual(Math.PI / statorTeeth + 1e-9)
})

it('roots every flagellum in the skin and gathers them behind the cell', () => {
  const point = new Vector3(), seat = new Vector3()
  roots.forEach((root, i) => {
    middleLine(i, 0, 0.4, 2, 0, point)
    expect(point.x).toBeCloseTo(root.x, 3)
    expect(Math.hypot(point.y, point.z)).toBeCloseTo(bacterium.width / 2, 2)
    middleLine(i, 5, 0.4, 2, 0, point)
    expect(point.x).toBeLessThan(-bacterium.length)
    expect(Math.hypot(point.y, point.z)).toBeLessThan(0.3)
  })
  motorSeat(0.4, seat, new Quaternion())
  expect(middleLine(0, 0, 0.4, 2, 0, point).distanceTo(seat)).toBeLessThan(1e-6)
})

it('keeps the sizes of the neighbours in proportion', () => {
  expect(volvox.length).toBeGreaterThan(paramecium.length)
  expect(euglena.length).toBeLessThan(paramecium.length / 4)
  expect(euglena.whip / euglena.length).toBeCloseTo(0.95, 1)
})

it('fills the right share of a Euglena with chloroplasts', () => {
  expect(plastidShare()).toBeGreaterThan(0.15)
  expect(plastidShare()).toBeLessThan(0.18)
})

it('fills a vacuole slowly and empties it at once', () => {
  const round = Array.from({ length: 101 }, (_, i) => fullness(i / 100)), fullest = round.indexOf(Math.max(...round))
  expect(Math.max(...round) - Math.min(...round)).toBeGreaterThan(0.7)
  expect(fullest).toBeGreaterThan(60)
})

it('winds up the stalk of the Vorticella without stretching it', () => {
  for (const coil of [0, 0.4, 1]) {
    const { radius, height } = stalk(coil)
    expect(Math.hypot(height, Math.PI * 2 * 5 * radius)).toBeCloseTo(vorticella.stalk, 3)
  }
  expect(stalk(1).height).toBeLessThan(stalk(0).height * 0.35)
})

it('keeps the weed in the water and the water bear on it', () => {
  const at = new Vector3(), ahead = new Vector3()
  for (let angle = 0; angle < 6.3; angle += 0.3) {
    onLoop(angle, at, ahead)
    expect(Math.hypot(at.x, at.z) + tardigrade.length / 2).toBeLessThan(wallAt(at.y))
    expect(Math.abs(at.dot(ahead) - at.y * ahead.y)).toBeLessThan(1e-6)
  }
  const end = weed.bar.cells * weed.cell / 2 + Math.abs(weed.bar.at.x)
  expect(Math.hypot(end, weed.bar.at.z)).toBeLessThan(wallAt(weed.bar.at.y))
})

it('keeps the rest of the weed in the water and out of the way of the water bear', () => {
  for (const line of strands) for (const { x, y, z } of line.getSpacedPoints(200)) {
    expect(Math.hypot(x, z)).toBeLessThan(wallAt(y))
    // Nothing lies on the loop it walks along, nor in the space its body takes above it.
    const beside = Math.hypot(x, z) - weed.loop.radius, above = y - weed.loop.y
    if (Math.abs(beside) < weed.radius * 2) expect(above < -weed.radius * 2 || above > 130).toBe(true)
  }
})

it('shows every neighbour whole, upright and sideways', () => {
  for (const id of residents) for (const aspect of [0.46, 1.6, 2.2]) {
    const half = guestHalfHeight(id, aspect, { width: 0.9, height: 0.7 }, 0.31, aspect < 0.9 ? 1 : 0)
    expect(half).toBeGreaterThan(10)
    expect(half).toBeLessThan(700)
  }
})

it('shortens the tail of the virus enough to push its tube through the skin', () => {
  expect(phage.sheath + 1.5 - phage.short).toBeGreaterThan(phage.plate)
  expect(phage.long + phage.sheath + phage.plate).toBeLessThan(bacterium.width * 1000 / 3)
})

it('joins the hook to the filament with measured proteins and leaves no gap', () => {
  const { parts, quantum } = unpack(new Uint8Array(gunzipSync(readFileSync('public/assets/pond-drop/motor-v2.bin.gz'))))
  /** The lowest and highest point of all copies. */
  const reach = (name: string) => {
    const { at, faces, moves } = parts.find(part => part.name === name)!, heights: number[] = [], turn = new Quaternion(), point = new Vector3()
    for (let i = 0; i < moves!.length / 3; i++) for (let k = 0; k < at.length; k += 4) heights.push(point.fromArray(at, k).multiplyScalar(quantum).applyQuaternion(turn.fromArray(faces!, i * 4)).y + moves![i * 3 + 1]!)
    return [heights.reduce((a, b) => Math.min(a, b)), heights.reduce((a, b) => Math.max(a, b))] as const
  }
  const hook = reach('hook'), first = reach('flgK'), second = reach('flgL'), filament = reach('fliC')
  expect(parts.find(part => part.name === 'flgK')!.moves!.length / 3).toBe(11)
  expect(parts.find(part => part.name === 'flgL')!.moves!.length / 3).toBe(11)
  expect(first[0]).toBeLessThan(hook[1])
  expect(second[0]).toBeLessThan(first[1])
  expect(filament[0]).toBeLessThan(second[1])
  // The tube starts, thin, inside the last turns of them.
  expect(layers.outer + measured[0] * 1000).toBeGreaterThan(filament[0])
  expect(layers.outer + measured[0] * 1000).toBeLessThan(filament[1] - 5)
})

it('unpacks the motor from its small file', () => {
  const { slices, parts } = unpack(new Uint8Array(gunzipSync(readFileSync('public/assets/pond-drop/motor-v2.bin.gz'))))
  expect(slices).toBe(ringSlices)
  for (const { at, index } of parts) {
    expect(index.length % 3).toBe(0)
    expect(index.reduce((most, corner) => Math.max(most, corner), 0)).toBeLessThan(at.length / 4)
  }
})

it('has the motor alone in the picture, half of it high, by the time it is named', () => {
  // From the hook above the outer skin down to the end of the gear below the inner one.
  const tall = 0.056, share = (zoom: number, aspect: number, room: { width: number; height: number }, tilt: number) => tall / 2 / between(halfHeights(aspect, room, tilt), zoom)
  for (const [aspect, room, tilt] of [[1.6, { width: 0.76, height: 0.86 }, 0.31], [844 / 390, besideWords, 0.31], [667 / 375, besideWords, 0.31], [390 / 844, { width: 0.98, height: 0.6 }, 1.06], [360 / 640, { width: 0.98, height: 0.6 }, 1.06]] as const) {
    expect(share(lastStation, aspect, room, tilt)).toBeGreaterThan(aspect < 1 ? 0.3 : 0.47)
    // While it is still small the words are about the bacterium, and once they are about the motor no virus stands beside it.
    for (let zoom = 3; zoom <= lastStation; zoom += 0.05) {
      if (nearestStation(zoom) === 'motor') { expect(share(zoom, aspect, room, tilt)).toBeGreaterThan(0.1); expect(virusShare(zoom)).toBe(0) }
      if (share(zoom, aspect, room, tilt) < 0.09) expect(nearestStation(zoom)).toBe('bacterium')
    }
  }
  expect(virusShare(3)).toBe(1); expect(stations.map((_, i) => nearestStation(i))).toEqual(stations.map(({ id }) => id))
})

it('takes the short last leg quickly and the long ones at their old pace', () => {
  expect(tripSeconds(3, 4)).toBeLessThan(3); expect(tripSeconds(4, 3)).toBeLessThan(3)
  expect(tripSeconds(0, 1)).toBeCloseTo(4.4); expect(tripSeconds(1, 4)).toBeGreaterThan(tripSeconds(1, 2))
})
