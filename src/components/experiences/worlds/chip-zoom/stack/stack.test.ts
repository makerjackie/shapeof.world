import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { decodeStack } from './czs'
import { BUILD_ORDER, STACK, builtBelow, stackGaps, thickness } from './sky130'
import { POSES, SCAN, SHOTS, exagLabel, fitPose, scanState } from './shots'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import manifest from './data/manifest.json'

const dir = 'src/components/experiences/worlds/chip-zoom/stack/data'
const load = (name: string) => readFileSync(`${dir}/${name}.czs`)

describe('real Caravel layout data', () => {
  it('ships the files the manifest describes, from the pinned Apache-2.0 source', () => {
    expect(manifest.source.commit).toBe('27cbe49c90ba5362ad52c9968dd98e035c30c74f')
    expect(manifest.source.license).toBe('Apache-2.0')
    expect(manifest.source.topCell).toBe('caravel')
    for (const name of ['corner', 'cells'] as const) {
      const bytes = load(name)
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(manifest.files[name].sha256)
      expect(bytes.length).toBe(manifest.files[name].bytes)
    }
  })
  it('decodes every section to the counts written offline, inside its window', () => {
    for (const name of ['corner', 'cells'] as const) {
      const file = decodeStack(new Uint8Array(gunzipSync(load(name))))
      const info = manifest.files[name]
      expect(file.origin).toEqual([info.windowUm[0], info.windowUm[1]])
      expect(file.size[0]).toBeCloseTo(info.windowUm[2] - info.windowUm[0], 6)
      const stats = info.stats as Record<string, { posts?: number; trapezoids?: number }>
      for (const section of file.sections) {
        const expected = section.kind === 'post' ? stats[section.layer].posts : stats[section.layer].trapezoids
        expect(section.count, `${name}/${section.layer}/${section.kind}`).toBe(expected)
        const [w, h] = file.size
        // Bounds in one pass, then one assertion each (hundreds of thousands of shapes).
        let low = Infinity, xHigh = -Infinity, yHigh = -Infinity, empty = 0
        if (section.kind === 'post') {
          for (let i = 0; i < section.data.length; i += 2) {
            low = Math.min(low, section.data[i], section.data[i + 1])
            xHigh = Math.max(xHigh, section.data[i] + section.size); yHigh = Math.max(yHigh, section.data[i + 1] + section.size)
          }
        } else {
          for (let i = 0; i < section.data.length; i += 6) {
            if (!(section.data[i + 1] > section.data[i])) empty++
            const span = section.data[i + 1]
            const edge = Math.max(section.data[i + 3], section.data[i + 5])
            low = Math.min(low, section.data[i], section.data[i + 2], section.data[i + 4])
            if (section.axis === 'h') { yHigh = Math.max(yHigh, span); xHigh = Math.max(xHigh, edge) } else { xHigh = Math.max(xHigh, span); yHigh = Math.max(yHigh, edge) }
          }
        }
        expect(empty).toBe(0)
        expect(low).toBeGreaterThanOrEqual(-1e-3)
        expect(xHigh).toBeLessThanOrEqual(w + 1e-3)
        expect(yHigh).toBeLessThanOrEqual(h + 1e-3)
      }
    }
  })
  it('keeps the SKY130 contact and via squares at their drawn sizes', () => {
    const corner = decodeStack(new Uint8Array(gunzipSync(load('corner'))))
    const sizes = Object.fromEntries(corner.sections.filter((s) => s.kind === 'post').map((s) => [s.layer, s.kind === 'post' ? Math.round(s.size * 1000) : 0]))
    expect(sizes).toEqual({ via1: 150, via2: 200, via3: 200, via4: 800 })
  })
  it('rejects anything that is not a CZS1 file', () => {
    expect(() => decodeStack(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow()
  })
})

describe('SKY130 stack', () => {
  it('matches the thicknesses labelled in SkyWater metal_stack.svg', () => {
    expect(thickness('li1')).toBeCloseTo(0.1, 6)
    expect(thickness('met1')).toBeCloseTo(0.36, 6)
    expect(thickness('met2')).toBeCloseTo(0.36, 6)
    expect(thickness('met3')).toBeCloseTo(0.845, 6)
    expect(thickness('met4')).toBeCloseTo(0.845, 6)
    expect(thickness('met5')).toBeCloseTo(1.26, 6)
    expect(thickness('poly')).toBeCloseTo(0.18, 6)
    expect(STACK.met5.z1).toBeCloseTo(6.6311, 6)
  })
  it('leaves no gap between a via and the conductors it joins', () => {
    for (const { gapBelow, gapAbove } of stackGaps()) {
      expect(gapBelow).toBeCloseTo(0, 9)
      expect(gapAbove).toBeCloseTo(0, 9)
    }
  })
  it('builds bottom-up: while met3 grows, nothing above it exists yet', () => {
    expect(builtBelow('met2', 'met3')).toBe(true)
    expect(builtBelow('via2', 'met3')).toBe(true)
    expect(builtBelow('met3', 'met3')).toBe(true)
    expect(builtBelow('via3', 'met3')).toBe(false)
    expect(builtBelow('met5', 'met3')).toBe(false)
    expect(builtBelow('met5', null)).toBe(true)
  })
})

describe('camera moments and the scan', () => {
  it('has three moments, each with a sane pose; portrait backs off', () => {
    expect(SHOTS).toEqual(['corner', 'cells', 'scan'])
    for (const shot of SHOTS) {
      const pose = POSES[shot]
      expect(pose.elevation).toBeGreaterThan(5)
      expect(pose.exag).toBeGreaterThanOrEqual(1)
      expect(fitPose(pose, 0.46).distance).toBeGreaterThan(pose.distance)
    }
    expect(POSES.cells.exag).toBe(1)
  })
  it('sweeps one layer at a time, bottom-up, with the slit moving forward', () => {
    let last = -Infinity
    for (let t = 0; t < SCAN.seconds; t += 0.25) {
      const s = scanState(t, 'met3')
      expect(s.layer).toBe('met3')
      expect(s.x).toBeGreaterThanOrEqual(last)
      last = s.x
    }
    expect(scanState(SCAN.seconds + SCAN.hold + 0.1, 'met3').layer).toBe('met4')
    expect(scanState((SCAN.seconds + SCAN.hold) * BUILD_ORDER.length + 0.1, 'li1').layer).toBe('li1')
  })
  it('replaces the travelling slit by three still frames when motion is reduced', () => {
    const xs = new Set<number>()
    for (let t = 0; t < SCAN.seconds; t += 0.05) xs.add(Math.round(scanState(t, 'met3', true).x * 1000))
    expect(xs.size).toBe(3)
  })
  it('labels the vertical exaggeration plainly', () => {
    expect(exagLabel(1)).toBe('1')
    expect(exagLabel(5)).toBe('5')
    expect(exagLabel(2.5)).toBe('2.5')
  })
  it('round-trips the shared state through the shell encoding', () => {
    const packed = encodeShareState({ a: 'stack', v: 'scan', l: 'met3' })
    expect(packed).toBe('a:stack,v:scan,l:met3')
    expect(decodeShareState(packed)).toEqual({ a: 'stack', v: 'scan', l: 'met3' })
  })
})
