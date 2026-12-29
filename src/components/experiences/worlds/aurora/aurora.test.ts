import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { stopsAt, survives, waits } from './air'
import { fromMagnetic, toMagnetic } from './curtain'
import { openHeights } from './land'
import { edgeAt, edgeFor, heightInSky, noseAt, ringOver, ringWidth, sightAt } from './place'
import { cities, places, placeStep, readPlace } from './places'
import { pullOut, type Eye } from './pull'
import { burstAt, burstSeconds, climbAt, climbTo, electronSpeed, levelAt, levels, levelStop, storm, stormKpAt, thinner, untilBump } from './story'

const place = (id: string) => places.find(p => p.id === id)!

describe('where electrons stop', () => {
  it('goes deeper the faster they are', () => {
    const peaks = [0.2, 0.5, 1, 4, 10, 30, 100].map(e => stopsAt(e).peak)
    expect([...peaks].sort((a, b) => b - a)).toEqual(peaks)
  })
  it('puts ordinary aurora a little above 100 km and only the fastest below it', () => {
    expect(stopsAt(4).peak).toBeGreaterThan(105); expect(stopsAt(4).peak).toBeLessThan(125)
    expect(stopsAt(0.3).peak).toBeGreaterThan(200)
    expect(stopsAt(60).peak).toBeLessThan(95)
  })
  it('lets oxygen shine green low down and red only high up', () => {
    expect(survives(110).red).toBeLessThan(0.01); expect(survives(110).green).toBeGreaterThan(0.2)
    expect(survives(300).red).toBeGreaterThan(0.4); expect(survives(80).green).toBeLessThan(survives(100).green / 2)
    expect(waits.red / waits.green).toBeGreaterThan(100)
  })
  it('gives electron speeds that stay below light', () => {
    expect(electronSpeed(4)).toBeCloseTo(37300, -3); expect(electronSpeed(100)).toBeLessThan(299792)
  })
})

describe('who can see it', () => {
  it('keeps the precise city from older links while grouping all three in one stop', () => {
    expect(cities.map(c => c.id)).toEqual(['mohe', 'altay', 'beijing'])
    expect(cities.map(c => sightAt(place(c.id).magnetic, 5))).toEqual(['low', 'camera', 'none'])
    for (const city of cities) {
      const id = readPlace({ mode: 'where', place: city.id, kp: '5' })
      expect(id).toBe(city.id)
      expect(placeStep(id)).toBe('china')
    }
    expect(placeStep(readPlace({ place: 'tromso' }))).toBe('tromso')
    expect(readPlace({ place: 'nowhere' })).toBe('tromso')
  })
  it('follows NOAA’s rule for the edge of the ring', () => {
    expect(edgeAt(0)).toBe(66); expect(edgeAt(9)).toBe(48); expect(edgeFor(48)).toBe(9)
    // Tromsø stays under the ring; farther south nothing changes.
    expect(edgeAt(5) + ringOver(67.2, 5)).toBeGreaterThan(68.2); expect(ringOver(49, 9)).toBe(ringWidth(9))
  })
  it('hides the green from Beijing and leaves the red', () => {
    const { magnetic } = place('beijing')
    expect(sightAt(magnetic, 9)).toBe('camera'); expect(sightAt(magnetic, 3)).toBe('none')
    expect(heightInSky(edgeAt(9) - magnetic, 110)).toBeLessThan(0)
    expect(heightInSky(edgeAt(9) - magnetic, 400)).toBeCloseTo(11, 0)
  })
  it('shows green in Altay and Mohe in a great storm, and in Tromsø on any night', () => {
    expect(sightAt(place('altay').magnetic, 9)).toBe('low'); expect(sightAt(place('mohe').magnetic, 9)).toBe('overhead')
    expect(sightAt(place('tromso').magnetic, 0)).toBe('overhead')
  })
  it('fades out on the way south on the same night', () => {
    const seen = ['tromso', 'mohe', 'altay', 'beijing'].map(id => sightAt(places.find(p => p.id === id)!.magnetic, 5)); expect(seen).toEqual(['overhead', 'low', 'camera', 'none'])
  })
  it('turns magnetic positions into the drawing frame and back', () => {
    for (const [lat, lon] of [[66, 100], [55, -40], [48, 170]] as const) {
      const a = fromMagnetic(lat, lon), b = toMagnetic(a.x, a.y)
      expect((Math.acos(Math.hypot(b.x, b.y)) * 180) / Math.PI).toBeCloseTo(lat, 0)
    }
  })
})

describe('the storm of May 2024', () => {
  it('jumps at the shock and reaches the top of the scale', () => {
    expect(stormKpAt(storm.hit - 60000)).toBeLessThan(4); expect(stormKpAt(storm.hit + 60000)).toBeGreaterThan(7)
    let top = 0; for (let t = storm.from; t <= storm.to; t += 600000) top = Math.max(top, stormKpAt(t))
    expect(top).toBeCloseTo(9, 1); expect(noseAt(9)).toBeCloseTo(5.04, 2)
  })
})

describe('the climb', () => {
  it('only goes up, from the shore to the space station', () => {
    let last = 0
    for (let i = 0; i <= 200; i++) { const { height } = climbAt(i / 200); expect(height).toBeGreaterThanOrEqual(last); last = height }
    expect(last).toBeCloseTo(420, 0)
  })
  it('stops where the buttons say', () => { for (const l of levels) expect(levelAt(climbAt(climbTo(levelStop[l])).height + 0.01)).toBe(l) })
  it('meets thinner air and fewer collisions with height', () => {
    expect(thinner(0)).toBeCloseTo(1); expect(thinner(10)).toBeCloseTo(2.96, 1); expect(thinner(100)).toBeGreaterThan(1e6)
    expect(untilBump(20)).toBeNull(); expect(untilBump(110)!).toBeLessThan(1); expect(untilBump(300)!).toBeGreaterThan(waits.red)
  })
  it('lets a burst rise, dance and fade away', () => {
    expect(burstAt(-1).part).toBeNull(); expect(burstAt(8).power).toBeCloseTo(1); expect(burstAt(burstSeconds).power).toBeCloseTo(0); expect(burstAt(burstSeconds + 1).part).toBeNull()
  })
})

describe('the way out to the magnetic field', () => {
  const c = climbAt(1), up = new Vector3(0.38, 0, 0.92).normalize(), tilt = c.tilt * Math.PI / 180, from: Eye = { at: up.clone().multiplyScalar(1 + c.height / 6371), ahead: new Vector3(-up.z, 0, up.x).multiplyScalar(Math.cos(tilt)).addScaledVector(up, Math.sin(tilt)), up, fov: c.fov }, look = new Vector3(3, -2, 0), at = new Vector3(20, 48, 9), to: Eye = { at, ahead: look.clone().sub(at).normalize(), up: new Vector3(0, 0, 1), fov: 32 }
  it('starts with the view it leaves and ends with the view it reaches', () => {
    const a = pullOut(from, to, look, 0), b = pullOut(from, to, look, 1)
    expect(a.at.distanceTo(from.at)).toBeLessThan(1e-9); expect(a.ahead.distanceTo(from.ahead.clone().normalize())).toBeLessThan(1e-9); expect(a.fov).toBe(from.fov)
    expect(b.at.distanceTo(to.at)).toBeLessThan(1e-6); expect(b.ahead.distanceTo(to.ahead)).toBeLessThan(1e-6); expect(b.fov).toBe(32)
  })
  it('only moves away, and never loses the Earth', () => {
    let last = 0; for (let t = 0; t <= 1; t += 0.02) { const e = pullOut(from, to, look, t), far = e.at.length(); expect(far).toBeGreaterThan(last); last = far; const off = Math.acos(e.at.clone().negate().normalize().dot(e.ahead)), size = Math.asin(1 / far); expect((off - size) * 57.3).toBeLessThan(e.fov / 2) }
  })
})

describe('the fjord', () => {
  it('unpacks to heights that make sense, with sea in the west', async () => {
    const file = readFileSync(resolve(process.cwd(), 'src/components/experiences/worlds/aurora/art/land.bin')), heights = await openHeights(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
    expect(heights).toHaveLength(1024 * 256)
    let top = 0, sea = 0; for (const h of heights) { top = Math.max(top, h); if (h === 0) sea++ }
    expect(top).toBeGreaterThan(900); expect(top).toBeLessThan(1900); expect(sea / heights.length).toBeGreaterThan(0.2)
  })
})
