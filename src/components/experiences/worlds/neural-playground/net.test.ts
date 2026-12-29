import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { Engine, PLACES } from './engine'
import { ground, inside, numbersAt, openLand, START, STRIDES, Walker, type Land } from './land'
import { answer, count, off, parts, place, SIZES, WIDTH, type Picture } from './net'
import { takeApart } from './pieces'
import { BOARD, FISH, pack, PIECES, unpack, type Stroke } from './strokes'

const file = (name: string) => { const b = readFileSync(join(import.meta.dirname, 'art', name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
/** A small picture with an edge, a slope and a spot. */
const picture: Picture = (() => { const wide = 40, high = 48, rgb = new Float32Array(wide * high * 3); for (let i = 0; i < wide * high; i++) { const [x, y] = place({ wide, high }, i); rgb.set([x > 0.1 ? 0.7 : -0.6, y, Math.hypot(x + 0.3, y - 0.2) < 0.3 ? 0.9 : -0.2], 3 * i) } return { wide, high, rgb } })()

describe('the network', () => {
  let fast: Engine, plain: Engine
  beforeAll(async () => { fast = await Engine.open(file('net.wasm')); plain = await Engine.open(file('net-plain.wasm')) })

  it('has as many numbers as the page says', () => expect(Object.values(SIZES).map(count)).toEqual([643, 8707, 33795]))
  it('gives the same answer in the kernel and written out plainly', () => {
    fast.begin(WIDTH, 5); const n = fast.numbers.slice(), wide = 9, high = 11, bytes = fast.paint(wide, high, wide / high).slice()
    for (let i = 0; i < wide * high; i++) { const [x, y] = place({ wide, high }, i); answer(n, WIDTH, x, y).forEach((v, c) => expect(Math.abs(Math.max(0, Math.min(255, (v * 0.5 + 0.5) * 255)) - bytes[4 * i + c])).toBeLessThan(1.1)) }
  })
  it('knows which way to change every number: the slopes agree with trying it out', () => {
    fast.begin(16, 2); fast.show(picture); for (let k = 0; k < 40; k++) fast.learn(256)
    const at = Array.from({ length: 200 }, (_, i) => (i * 97) % (picture.wide * picture.high)); fast.fix(at.flatMap(i => place(picture, i)), at.flatMap(i => [...picture.rgb.subarray(3 * i, 3 * i + 3)]))
    fast.measure(at.length, true); const slopes = fast.slopes.slice(), o = parts(16)
    const n = fast.numbers.slice(), exact = (m: Float64Array) => { let s = 0; for (const i of at) { const [x, y] = place(picture, i); answer(m, 16, x, y).forEach((v, c) => { s += (v - picture.rgb[3 * i + c]) ** 2 }) } return s / at.length / 3 }
    for (const i of [o.A + 3, o.a + 1, o.B + 20, o.b + 2, o.C + 77, o.c + 5, o.D + 9, o.d + 1]) { const m = Float64Array.from(n), h = 1e-5; m[i] += h; const up = exact(m); m[i] -= 2 * h; const down = exact(m); expect(slopes[i]).toBeCloseTo((up - down) / (2 * h), 3) }
  })
  it('learns, and learns the same on browsers old and new', () => {
    for (const e of [fast, plain]) { e.begin(WIDTH, 3); e.show(picture) }
    let first = 0, last = 0; for (let k = 0; k < 150; k++) { const a = fast.learn(), b = plain.learn(); expect(b).toBe(a); if (!k) first = a; last = a }
    expect(off(last)).toBeLessThan(off(first) / 4); expect([...plain.numbers.subarray(0, 300)]).toEqual([...fast.numbers.subarray(0, 300)])
  })
  it('never looks at places that are covered', () => {
    const allowed = Uint32Array.from({ length: 200 }, (_, i) => i * 3); fast.begin(16, 1); fast.show(picture, allowed); fast.learn()
    const seen = fast.looked, free = new Set([...allowed].map(i => place(picture, i).map(v => v.toFixed(4)).join()))
    for (let i = 0; i < PLACES; i++) expect(free.has([seen[2 * i], seen[2 * i + 1]].map(v => v.toFixed(4)).join())).toBe(true)
  })
})

describe('the mountain', () => {
  let land: Land, engine: Engine
  beforeAll(async () => { land = openLand(file('hill.bin')); engine = await Engine.open(file('net.wasm')); engine.begin(WIDTH, 1) })
  const error = (n: Float32Array) => { engine.fix(land.places, land.colours); engine.numbers.set(n); return engine.measure(PLACES) / 4 }

  it('is as high as the network there is wrong', () => {
    const n = land.size; for (const [i, j] of [[0, 0], [n - 1, 40], [90, 111], [130, 180], [70, 200]]) { const a = land.middle.a + (2 * i / (n - 1) - 1) * land.reach, b = land.middle.b + (2 * j / (n - 1) - 1) * land.reach; expect(land.heights[j * n + i]).toBeCloseTo(error(numbersAt(land, { a, b })), 4) }
  })
  it('has its three valleys where the three networks stand', () => land.valleys.forEach((v, k) => { const at = numbersAt(land, v); expect(Math.sqrt(error(at))).toBeLessThan(0.03); expect(Math.max(...at.map((x, i) => Math.abs(x - land.nets[k][i])))).toBeLessThan(1e-4); const p = inside(land, v); expect(ground(land, p.x, p.y)).toBeLessThan(0.004) }))
  it('lets the right stride arrive, a small one tire and a large one miss', () => {
    const go = (rate: number) => { const w = new Walker(land, engine); w.set(START); for (let k = 0; k < 200 && w.fate === 'walking'; k++) w.step(rate); return w }
    const right = go(STRIDES.right), small = go(STRIDES.small), large = go(STRIDES.large)
    expect(right.fate).toBe('arrived'); expect(right.error).toBeLessThan(0.05); expect(small.fate).toBe('tired'); expect(small.error).toBeGreaterThan(0.2); expect(large.fate).not.toBe('arrived'); expect(large.error).toBeGreaterThan(0.1); expect(go(0.5).fate).toBe('gone')
  })
  it('comes apart into 64 pieces that add up to the whole picture', () => {
    const p = takeApart(land.nets[0], land.places, land.colours, 4); expect(new Set(p.order).size).toBe(WIDTH); expect(p.after).toHaveLength(WIDTH + 1)
    // The ground has taken over the even part of every piece, so it alone is the average colour: a poor picture, but no longer a grey one.
    expect(p.mean).toHaveLength(WIDTH); expect(p.after[0]).toBeGreaterThan(0.1); expect(p.after[0]).toBeLessThan(0.25); expect(p.after[WIDTH]).toBeLessThan(0.035); for (const e of p.without) expect(e).toBeGreaterThan(p.after[WIDTH] - 0.003)
  })
})

describe('a drawing in a link', () => {
  it('comes back as it was, near enough', () => {
    const back = unpack(pack(FISH).join('')); expect(back).toHaveLength(FISH.length)
    back.forEach((s, i) => { expect([s.colour, s.size]).toEqual([FISH[i].colour, FISH[i].size]); expect(Math.abs(s.points[0][0] - FISH[i].points[0][0])).toBeLessThan(0.02); expect(Math.abs(s.points.at(-1)![1] - FISH[i].points.at(-1)![1])).toBeLessThan(0.02) })
  })
  it('stays short however much is drawn', () => {
    const many: Stroke[] = Array.from({ length: 60 }, (_, k) => ({ colour: k % 8, size: k % 3, points: Array.from({ length: 150 }, (_, i) => [BOARD * (0.5 + 0.4 * Math.sin(i * 0.2 + k)), 0.5 + 0.4 * Math.cos(i * 0.31 * (1 + k / 9))]) }))
    const p = pack(many); expect(p.length).toBeLessThanOrEqual(PIECES); expect(p.every(x => /^[\w-]{1,60}$/.test(x))).toBe(true); expect(unpack(p.join('')).length).toBeGreaterThan(3)
  })
  it('shrugs off nonsense', () => { expect(unpack('')).toEqual([]); expect(unpack('!!!!')).toEqual([]); expect(unpack('A_AA')).toEqual([]) })
})
