import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CupFrame, Impact } from '../frame'
import { createSound } from './sound'
import { reaction, type ReactionId } from '../chemistry/atlas'
import { coating, pigment, sourceSite, stoneScale } from './materials'
import { cloudFocus, distribution } from './snow'
import { dye } from './liquid'
import type { Pen, View } from './draw'
import { Volume } from './volume'

function impact(values: Partial<Impact> = {}): Impact {
  return {
    id: 1, reagent: 'carbonate', age: 1.32, x: .05, ml: 1,
    solid: .0283, gas: 0, before: null, after: null, ...values,
  }
}
function sample(values: Partial<CupFrame> = {}): CupFrame {
  return {
    id: 'A', active: true, frozen: false, cx: 325, bottom: 610, width: 360, height: 417.6,
    surface: 365.2, tip: { x: 343, y: 88 }, focus: { x: 325, y: 437 }, aim: .05,
    fall: null, experiment: 'snow', reagent: 'carbonate', seed: 11027, time: 1.8,
    volume: 61, capacity: 100, solid: .0283, gas: 0, escaped: 0, ph: null, color: null,
    ions: { Ca: .211, CO3: .00014, Na: .06, Cl: .48, C: 0, H: 0, OH: 0 },
    acetic: 0, acetate: 0, impacts: [impact()], stir: 0, stirAge: Infinity, ...values,
  }
}

describe('additional material presets', () => {
  function frame(id: ReactionId, doses: number, age = 1) {
    const r = reaction(id, doses)
    const impacts = Array.from({ length: doses }, (_, i) => {
      const before = reaction(id, i), after = reaction(id, i + 1)
      return impact({ id: i + 1, age: age + .4 * (doses - i - 1), solid: after.solid - before.solid,
        gas: after.gas - before.gas, before: before.color, after: after.color })
    })
    return sample({ reaction: r, impacts, solid: r.solid, color: r.color, ph: r.ph })
  }
  it('keeps metal on the strip and grows its coverage with the supplied solid', () => {
    const first = frame('plate', 1)
    expect(coating(frame('plate', 1, 0))).toBe(0)
    expect(coating(first)).toBeCloseTo(1 / 8)
    expect(coating(frame('plate', 4))).toBeCloseTo(.5)
    expect(coating(frame('plate', 8))).toBeCloseTo(1)
    expect(coating(frame('plate', 16))).toBeCloseTo(1)
    expect(coating(frame('copper', 6))).toBe(0)
    expect(cloudFocus(first).y).toBeCloseTo(first.bottom - .283 * first.width)
  })
  it('shrinks limestone by remaining volume, keeping the catalyst present', () => {
    expect(stoneScale(frame('chalk', 0))).toBe(1)
    expect(stoneScale(frame('chalk', 8)) ** 3).toBeCloseTo(.5)
    expect(stoneScale(frame('chalk', 16))).toBe(0)
    expect(stoneScale(frame('oxygen', 24))).toBe(1)
    for (const id of ['chalk', 'oxygen'] as const) {
      const cup = frame(id, 2)
      const at = sourceSite(cup, 42)
      expect(Math.abs(at.x)).toBeLessThan(420)
      expect(at.y).toBeLessThan(-85)
      expect(at.y).toBeGreaterThan(-300)
    }
  })
  it('starts limewater haze at the inlet and removes it after the second stage', () => {
    const first = frame('lime', 1, 0)
    const plume = distribution(first, 569).plumes[0]
    expect(plume.fall).toBe(569 - 102)
    expect(plume.x).toBeCloseTo(sourceSite(first, 0).x)
    for (const n of [4, 8, 12, 16, 24]) {
      const cup = frame('lime', n)
      const { plumes, bed, haze } = distribution(cup, 569)
      expect(bed + haze + plumes.reduce((sum, x) => sum + x.power * .0283, 0)).toBeCloseTo(cup.solid, 8)
      if (n >= 16) expect([plumes.length, bed, haze]).toEqual([0, 0, 0])
    }
  })
  it('distinguishes aqueous indicator changes from the three precipitate colours', () => {
    const water = frame('neutral', 8)
    expect(pigment(water)).toBeUndefined()
    expect(dye(water).patches[0].color).toBe(water.color)
    const blue = pigment(frame('copper', 6))!.bright
    const brown = pigment(frame('iron', 6))!.bright
    const white = pigment(frame('silver', 6))!.bright
    expect(blue[2] - blue[0]).toBeGreaterThan(150)
    expect(brown[0] - brown[2]).toBeGreaterThan(150)
    expect(Math.min(...white)).toBeGreaterThan(220)
  })
})

describe('optical state', () => {
  it('allocates only the solid in this snapshot, even after dilution, split or resuspension', () => {
    for (const solid of [0, .002, .01415, .0283, .241]) {
      for (const age of [0, 1.1, 4, 11.5, 17.2, 25]) {
        for (const stirAge of [.27, 1, 12, Infinity]) {
          const cup = sample({ solid, impacts: [impact({ age }), impact({ solid: -.004, age: 0 })], stirAge })
          const { bed, haze, plumes } = distribution(cup, 569)
          const visible = bed + haze + plumes.reduce((sum, p) => sum + p.power * .0283, 0)
          expect(visible).toBeCloseTo(solid, 7)
          expect(Math.min(bed, haze)).toBeGreaterThanOrEqual(0)
          if (!solid) expect(plumes).toHaveLength(0)
        }
      }
    }
  })
  it('resuspends an old bed temporarily and reproduces the same paused sample exactly', () => {
    const cup = sample({ impacts: [] })
    const settled = distribution(cup, 569)
    const moving = distribution({ ...cup, stirAge: 1 }, 569)
    expect(moving.haze).toBeGreaterThan(settled.haze)
    expect(moving.bed).toBeLessThan(settled.bed)
    expect(distribution({ ...cup, stirAge: 15 }, 569)).toEqual(settled)
    expect(distribution(sample(), 569)).toEqual(distribution(sample({ frozen: true }), 569))
  })
  it('preserves the suspended fraction, settling front and focus through consecutive stirs', () => {
    const cup = sample({ impacts: [], solid: .24 })
    for (const prior of [.13, 1, 5.4, 9]) {
      const before = { ...cup, stirAge: prior }
      const again = (t: number) => ({ ...cup, stirAge: t, stirAges: [t, prior + t] })
      expect(distribution(again(0), 569)).toEqual(distribution(before, 569))
      expect(cloudFocus(again(0))).toEqual(cloudFocus(before))
      let last = cloudFocus(before)
      for (let step = 1; step <= 50; step++) {
        const frame = again(step / 100)
        const focus = cloudFocus(frame)
        expect(Math.abs(focus.y - last.y)).toBeLessThan(5)
        last = focus
      }
      expect(distribution(again(.5), 569).haze).toBeCloseTo(cup.solid * .86)
      expect(distribution(again(10), 569)).toEqual(distribution(cup, 569))
    }
  })
  it('does not count the bed twice when repeated stirs overlap a fresh plume', () => {
    for (const t of [0, .16, .43, .94, 3, 7, 11]) {
      const cup = sample({ solid: .24, stirAge: t, stirAges: [t, t + .12, t + .46, t + 4] })
      const { bed, haze, plumes, front } = distribution(cup, 569)
      expect(bed).toBeGreaterThanOrEqual((cup.solid - .0283) * .14 - 1e-12)
      expect(front).toBeGreaterThanOrEqual(0)
      expect(front).toBeLessThanOrEqual(1)
      expect(haze + bed + plumes.reduce((sum, p) => sum + p.power * .0283, 0)).toBeCloseTo(cup.solid, 9)
    }
  })
  it('follows the cloud, ignoring a fresh but practically non-producing drop across the cup', () => {
    const first = impact({ x: -.32 })
    const extra = impact({ id: 2, x: .32, solid: .000009, age: .2 })
    const cup = sample({ impacts: [first, extra], solid: first.solid + extra.solid })
    const point = cloudFocus(cup)
    expect(point.x).toBeLessThan(cup.cx - .18 * cup.width)
    expect(point.y).toBeGreaterThan(cup.surface)
    expect(point.y).toBeLessThan(cup.bottom)
    expect(cloudFocus({ ...cup, impacts: [] }).y).toBeGreaterThan(cup.bottom - cup.width * .15)
    const doubled = cloudFocus({ ...cup, width: cup.width * 2, bottom: cup.bottom * 2, cx: cup.cx * 2, surface: cup.surface * 2 })
    expect(doubled.x).toBeCloseTo(point.x * 2)
    expect(doubled.y).toBeCloseTo(point.y * 2)
  })
  it('starts colour at the impact and converges to the model without mutating pH or recolouring clear liquid', () => {
    const before = '#f33e57', after = '#ffe052'
    const at = (age: number) => sample({ ph: 8.125, color: after, impacts: [impact({ x: .22, before, after, age })] })
    expect(dye(at(0)).tone).toBe(before)
    expect(dye(at(.55)).patches[0]).toMatchObject({ x: 220, color: after })
    expect(dye(at(2.4))).toEqual({ tone: after, patches: [] })
    const off = { ...at(.2), color: null }
    expect(dye(off)).toEqual({ tone: null, patches: [] })
    expect(off.ph).toBe(8.125)
  })
})

afterEach(() => { vi.unstubAllGlobals() })

it('renders identical optical samples after a seek, reuses a frozen image and clears the former bounds', () => {
  const samples: { pixels: number; centroid: number; weight: number }[] = []
  const clearRect = vi.fn()
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
      clearRect,
      putImageData(image: ImageData, _x: number, _y: number, left: number, top: number, w: number, h: number) {
        let weight = 0, sum = 0
        for (let y = top; y < top + h; y++) for (let x = left; x < left + w; x++) {
          const alpha = image.data[4 * (y * canvas.width + x) + 3]
          weight += alpha
          sum += x * alpha
        }
        samples.push({ pixels: canvas.width * canvas.height, centroid: sum / weight / canvas.width - .5, weight })
      },
    }),
  }
  vi.stubGlobal('document', { createElement: () => canvas })
  const noop = () => undefined
  const p = { drawImage: noop, save: noop, restore: noop, beginPath: noop, ellipse: noop, fill: noop } as unknown as Pen
  const volume = new Volume()
  function render(x: number, low = false) {
    const cup = sample({ impacts: [impact({ x })] })
    const v: View = { cup, h: 1160, y: -680, t: cup.time, low, quiet: false }
    volume.draw(p, v, distribution(cup, 569).plumes)
  }
  render(.30)
  render(.30)
  expect(samples).toHaveLength(1)
  expect(samples[0].centroid).toBeGreaterThan(.18)
  render(-.27)
  expect(samples[1].centroid).toBeLessThan(-.18)
  render(.30)
  expect(samples[2]).toEqual(samples[0])
  render(.30, true)
  expect(samples[3].pixels).toBeLessThan(samples[0].pixels * .4)
  expect(Math.abs(samples[3].centroid - samples[0].centroid)).toBeLessThan(.06)
  expect(clearRect).toHaveBeenCalledTimes(4)
  volume.dispose()
  expect(canvas.width * canvas.height).toBe(1)
})

describe('gesture-gated synthesis', () => {
  function audio(routed = true) {
    const open = vi.fn(), link = vi.fn().mockResolvedValue(undefined)
    const close = vi.fn().mockResolvedValue(undefined)
    const starts = vi.fn(), stops = vi.fn(), releases = vi.fn()
    const parameter = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
    const node = () => ({
      connect: vi.fn().mockImplementation(x => x), disconnect: releases,
      gain: parameter(), frequency: parameter(), pan: parameter(),
      start: starts, stop: stops, onended: null,
    })
    class Direct extends EventTarget {
      constructor(options: AudioContextOptions) { super(); open(options) }
      state = 'running'
      currentTime = 41
      sampleRate = 8000
      createGain = node
      createStereoPanner = node
      createBufferSource = node
      createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
      createOscillator = node
      close = close
    }
    class Routed extends Direct {
      setSinkId(id: string) { return link(id) }
    }
    vi.stubGlobal('isSecureContext', true)
    vi.stubGlobal('AudioContext', routed ? Routed : Direct)
    return { open, link, close, starts, stops, releases, Routed }
  }
  const glass = { kind: 'glass', pan: 0, intensity: .6 } as const

  it('links only to the browser default and defers the last two distinct cues until ready', async () => {
    const { open, link, starts, Routed } = audio()
    const resume = vi.fn()
    let ready!: () => void
    vi.stubGlobal('AudioContext', class extends Routed {
      state = 'suspended'
      resume() {
        resume()
        return new Promise<void>(resolve => { ready = () => { this.state = 'running'; resolve() } })
      }
    })
    const player = createSound()
    player.unlock()
    player.unlock()
    expect(open).toHaveBeenCalledExactlyOnceWith({ latencyHint: 'interactive', sampleRate: 48000, sinkId: { type: 'none' } })
    expect(link).toHaveBeenCalledExactlyOnceWith('')
    expect(resume).toHaveBeenCalledTimes(1)
    for (const kind of ['drop', 'glass', 'glass', 'zoom'] as const) player.play({ ...glass, kind })
    await Promise.resolve()
    expect(starts).not.toHaveBeenCalled()
    ready()
    await Promise.resolve()
    expect(starts).toHaveBeenCalledTimes(5)
    player.unlock()
    expect(starts).toHaveBeenCalledTimes(5)
    player.dispose()
  })
  it('waits for running even when resume and routing both resolve while still suspended', async () => {
    const { starts, Routed } = audio()
    const detached = vi.spyOn(Routed.prototype, 'removeEventListener')
    let ready!: () => void
    let now = 0
    vi.stubGlobal('performance', { now: () => now })
    vi.stubGlobal('AudioContext', class extends Routed {
      state = 'suspended'
      resume() {
        ready = () => { this.state = 'running'; this.dispatchEvent(new Event('statechange')) }
        return Promise.resolve()
      }
    })
    const player = createSound()
    player.unlock()
    player.play(glass)
    player.play({ ...glass, kind: 'drop' })
    await Promise.resolve()
    expect(starts).not.toHaveBeenCalled()
    now = 280
    ready()
    ready()
    expect(starts).toHaveBeenCalledTimes(7)
    player.dispose()
    expect(detached).toHaveBeenCalledWith('statechange', expect.any(Function))
    detached.mockRestore()
  })
  it.each(['constructor', 'switch', 'rejection'])('falls back once after a %s failure', async failure => {
    const { open, link, close, starts } = audio()
    const deny = () => { throw new Error('denied') }
    if (failure === 'constructor') open.mockImplementationOnce(deny)
    if (failure === 'switch') link.mockImplementationOnce(deny)
    if (failure === 'rejection') link.mockRejectedValueOnce(new Error('denied'))
    const player = createSound()
    player.unlock()
    player.play(glass)
    await Promise.resolve()
    player.unlock()
    expect(open).toHaveBeenCalledTimes(2)
    expect(open).toHaveBeenLastCalledWith({ latencyHint: 'interactive' })
    expect(starts).toHaveBeenCalledTimes(3)
    player.dispose()
    expect(close).toHaveBeenCalledTimes(failure === 'constructor' ? 1 : 2)
  })
  it.each(['mute', 'blur', 'dispose', 'expiry'])('drops queued cues on %s', async reason => {
    const { open, starts, close } = audio()
    let now = 0
    vi.stubGlobal('performance', { now: () => now })
    vi.stubGlobal('window', new EventTarget())
    const player = createSound()
    player.unlock()
    player.play(glass)
    if (reason === 'mute') { player.mute(true); player.mute(false) }
    if (reason === 'blur') window.dispatchEvent(new Event('blur'))
    if (reason === 'dispose') player.dispose()
    if (reason === 'expiry') now += 400
    await Promise.resolve()
    expect(starts).not.toHaveBeenCalled()
    player.dispose()
    expect(open).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
  })
  it('keeps the ordinary gesture path outside secure contexts', () => {
    const { open, link, starts } = audio()
    vi.stubGlobal('isSecureContext', false)
    const player = createSound()
    player.unlock()
    player.play(glass)
    expect(open).toHaveBeenCalledExactlyOnceWith({ latencyHint: 'interactive' })
    expect(link).not.toHaveBeenCalled()
    expect(starts).toHaveBeenCalledTimes(3)
    player.dispose()
  })
  it('abandons a stalled switch and ignores its late rejection', async () => {
    const { open, link, close, starts } = audio()
    vi.useFakeTimers()
    const player = createSound()
    try {
      let reject!: (error: Error) => void
      link.mockReturnValue(new Promise<void>((_, fail) => { reject = fail }))
      player.unlock()
      vi.advanceTimersByTime(1501)
      player.play(glass)
      reject(new Error('late'))
      await Promise.resolve()
      expect(open).toHaveBeenCalledTimes(2)
      expect(close).toHaveBeenCalledTimes(1)
      expect(starts).toHaveBeenCalledTimes(3)
    } finally {
      player.dispose()
      vi.useRealTimers()
    }
  })
  it('never opens an audio session on load or after disposal', () => {
    const constructor = vi.fn()
    vi.stubGlobal('AudioContext', constructor)
    const player = createSound()
    player.play({ kind: 'drop', pan: 0, intensity: 1 })
    player.mute(true)
    player.unlock()
    player.dispose()
    player.unlock()
    expect(constructor).not.toHaveBeenCalled()
  })
  it('schedules finite event voices, bounds overlap and disconnects resources on mute and unmount', () => {
    const { close, starts, stops, releases } = audio(false)
    const player = createSound()
    player.unlock()
    const cue = (strength: number) => player.play({ kind: 'bubble', intensity: strength, pan: .2 })
    cue(0)
    expect(starts).not.toHaveBeenCalled()
    cue(.1)
    const quiet = starts.mock.calls.length
    cue(1)
    expect(starts.mock.calls.length).toBeGreaterThan(quiet * 2)
    for (const kind of ['drop', 'stir', 'glass', 'zoom'] as const) player.play({ kind, intensity: .5, pan: -.2 })
    expect(stops.mock.calls.every(([t]) => t > 41 && t < 42)).toBe(true)
    for (let i = 0; i < 17; i++) cue(.8)
    const before = starts.mock.calls.length
    expect(stops.mock.calls.filter(([t]) => t === undefined)).toHaveLength(before - 32)
    player.mute(true)
    expect(stops.mock.calls.filter(([t]) => t === undefined)).toHaveLength(before)
    expect(releases.mock.calls.length).toBeGreaterThan(before)
    cue(1)
    expect(starts).toHaveBeenCalledTimes(before)
    player.dispose()
    player.dispose()
    expect(close).toHaveBeenCalledTimes(1)
  })
})
