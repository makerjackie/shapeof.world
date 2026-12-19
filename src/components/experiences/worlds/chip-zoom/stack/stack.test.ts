import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { decodeStack } from './czs'
import { BUILD_ORDER, FEED_KIND, FEED_NAMES, RESIST_THICKNESS, STACK, builtBelow, stackGaps, thickness } from './sky130'
import { FIELD, LIMITS, PORTRAIT_POSES, POSES, SCAN, SCAN_CYCLE, SCAN_LAYER, SCAN_PREP, SHOTS, ZOOM, ZOOM_CHAIN, exagLabel, fitPose, poseFor, scanState, slitRange, windowOpen, zoomNeighbour } from './shots'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import manifest from './data/manifest.json'
import dieManifest from './data/die/die.json'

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
  it('has every front-end layer under the whole scanned field', () => {
    const info = manifest.files.cells
    const [x0, y0, x1, y1] = info.windowUm.map((v, i) => v - (i % 2 === 0 ? manifest.files.corner.windowUm[0] : manifest.files.corner.windowUm[1]))
    expect(FIELD[0]).toBeGreaterThanOrEqual(x0)
    expect(FIELD[1]).toBeGreaterThanOrEqual(y0)
    expect(FIELD[2]).toBeLessThanOrEqual(x1)
    expect(FIELD[3]).toBeLessThanOrEqual(y1)
    for (const layer of ['diff', 'poly', 'licon', 'li1', 'mcon']) expect(info.layers).toContain(layer)
  })
  it('ships the whole-die images the die manifest describes, from the same pinned source', () => {
    expect(dieManifest.source.commit).toBe(manifest.source.commit)
    expect(dieManifest.source.gzSha256).toBe(manifest.source.gzSha256)
    expect(dieManifest.dieUm).toEqual([-0.035, 0, 3588.035, 5188])
    for (const level of ['hi', 'lo'] as const) {
      const info = dieManifest.images[level]
      // Every texel covers the die: size × texel reaches past both far edges.
      expect(info.size[0] * info.texelUm).toBeGreaterThanOrEqual(3588.07)
      expect(info.size[1] * info.texelUm).toBeGreaterThanOrEqual(5188)
      for (const key of dieManifest.classes) {
        const entry = (info.files as Record<string, { file: string; bytes: number; sha256: string }>)[key]
        const bytes = readFileSync(`${dir}/die/${entry.file}`)
        expect(bytes.length).toBe(entry.bytes)
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry.sha256)
      }
    }
    // The pad openings (glass cut) lie in the outer ring of the die.
    for (const [x0, y0, x1, y1] of dieManifest.padsUm) {
      const edge = Math.min(x0 + 0.035, y0, 3588.035 - x1, 5188 - y1)
      expect(edge).toBeGreaterThanOrEqual(0)
      expect(edge).toBeLessThan(130)
    }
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
  it('names the holes under each conductor the way SkyWater does', () => {
    expect(FEED_KIND).toEqual({ li1: 'contact', met1: 'contact', met2: 'via', met3: 'via', met4: 'via', met5: 'via' })
    expect(FEED_NAMES.li1).toBe('licon')
    expect(FEED_NAMES.met1).toBe('mcon')
    expect(FEED_NAMES.met5).toBe('via4')
    expect(STACK.li1.material).toBe('tin')
    expect(STACK.met3.material).toBe('aluminium')
    // SkyWater process criteria, PRTHICKN.
    expect(RESIST_THICKNESS).toBe(1.14)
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
  it('has four moments, each with a sane pose; phones get their own framing', () => {
    expect(SHOTS).toEqual(['die', 'corner', 'cells', 'scan'])
    for (const shot of SHOTS) {
      const pose = POSES[shot]
      expect(pose.elevation).toBeGreaterThanOrEqual(LIMITS.minElevation)
      expect(pose.elevation).toBeLessThanOrEqual(LIMITS.maxElevation)
      expect(pose.exag).toBeGreaterThanOrEqual(1)
      expect(fitPose(pose, 1).distance).toBeGreaterThan(pose.distance)
      expect(poseFor(shot, 0.46)).toBe(PORTRAIT_POSES[shot])
      expect(poseFor(shot, 16 / 9)).toEqual(pose)
    }
    expect(POSES.cells.exag).toBe(1)
  })
  it('zooms along die, corner, cell and opens the real 3D window only close in', () => {
    expect(ZOOM_CHAIN).toEqual(['die', 'corner', 'cells'])
    expect(zoomNeighbour('die', 1)).toBe('corner')
    expect(zoomNeighbour('corner', 1)).toBe('cells')
    expect(zoomNeighbour('cells', -1)).toBe('corner')
    expect(zoomNeighbour('die', -1)).toBeNull()
    expect(zoomNeighbour('scan', 1)).toBeNull()
    for (const shot of SHOTS) expect(ZOOM[shot][0]).toBeLessThan(1)
    // Out at the whole die the window is shut; at the corner it is fully open.
    expect(windowOpen(POSES.die.distance * ZOOM.die[0])).toBe(0)
    expect(windowOpen(POSES.corner.distance)).toBe(1)
    for (let d = 500; d < 5000; d += 100) expect(windowOpen(d + 100)).toBeLessThanOrEqual(windowOpen(d))
  })
  it('patterns one level at a time, bottom-up, in the order the process runs', () => {
    const order = ['rise', 'deposit', 'coat', 'sweep', 'card']
    let seen = -1
    for (let t = 0; t < SCAN_LAYER; t += 0.05) {
      const s = scanState(t, 'li1')
      expect(s.layer).toBe('li1')
      const index = order.indexOf(s.phase)
      expect(index).toBeGreaterThanOrEqual(seen)
      seen = index
    }
    expect(scanState(SCAN_LAYER + 0.01, 'li1').layer).toBe('met1')
    expect(scanState(0.01, 'met3').layer).toBe('met3')
    // After met5: pull back, rewind, then li1 again.
    expect(scanState(SCAN_LAYER * BUILD_ORDER.length + 0.5, 'li1').phase).toBe('pull')
    expect(scanState(SCAN_CYCLE - 0.1, 'li1').phase).toBe('rewind')
    expect(scanState(SCAN_CYCLE + 0.01, 'li1').layer).toBe('li1')
  })
  it('sweeps the slit across the whole field, left to right, in under four seconds a level', () => {
    expect(SCAN.sweep).toBeLessThanOrEqual(4)
    expect(SCAN.card).toBe(1)
    // Depositing and coating are quick, so the scan never sits on a blank film for long.
    expect(SCAN.deposit).toBeLessThanOrEqual(0.8)
    expect(SCAN.coat).toBeLessThanOrEqual(0.8)
    for (const [start, dir] of [['li1', 1], ['met1', 1]] as const) {
      const [a, b] = slitRange(dir)
      let last = a
      for (let t = SCAN_PREP; t <= SCAN_PREP + SCAN.sweep; t += 0.1) {
        const s = scanState(t, start)
        expect(s.dir).toBe(dir)
        expect((s.x - last) * dir).toBeGreaterThanOrEqual(-1e-9)
        last = s.x
      }
      expect(last).toBeCloseTo(b, 6)
      // By the end of the sweep the last front (strip) has crossed the whole field.
      const leftBehind = dir > 0 ? b - SCAN.fronts.strip - FIELD[2] : FIELD[0] - (b + SCAN.fronts.strip)
      expect(leftBehind).toBeGreaterThan(0)
    }
    expect(SCAN.fronts.develop).toBeLessThan(SCAN.fronts.etch)
    expect(SCAN.fronts.etch).toBeLessThan(SCAN.fronts.strip)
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
