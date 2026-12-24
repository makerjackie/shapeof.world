import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState, readNumber } from '~/lib/share-state'
import answers from './answers.json'
import { CARDS, written } from './classroom'
import { countSoFar, NUMBERS, openNet, openSchool, order, ranked, readyThree, readyTwo, think, THREE } from './model'
import { closing, digits, letterA, openSheet, packSheet, scribble, sheetOf, three } from './strokes'

const file = (name: string) => { const b = readFileSync(resolve(process.cwd(), 'src/components/experiences/worlds/cnn-vision/art', name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const net = openNet(file('net.bin')), say = (sheet: Float32Array) => think(net, sheet), first = (sheet: Float32Array) => ranked(say(sheet).shares)[0]
const adds = (from: Float32Array, maps: number) => Array.from({ length: maps }, (_, k) => { const n = from.length / maps; let s = 0; for (let i = k * n; i < (k + 1) * n; i++) s += from[i]; return s })

describe('the network in the browser', () => {
  it('says the same as PyTorch, round by round', () => {
    answers.sheets.forEach((code, i) => {
      const t = say(Float32Array.from(Buffer.from(code, 'base64'), v => v / 255))
      for (const [mine, theirs] of [[adds(t.one, 9), answers.one[i]], [adds(t.two, 16), answers.two[i]], [adds(t.three, THREE), answers.three[i]], [[...t.sums], answers.sums[i]]] as const) mine.forEach((v, k) => expect(Math.abs(v - theirs[k])).toBeLessThan(0.002 + Math.abs(theirs[k]) * 1e-4))
      t.shares.forEach((v, d) => expect(Math.abs(v - answers.shares[i][d])).toBeLessThan(2e-4))
    })
  })
  it('has the number of weights the page mentions', () => expect(NUMBERS).toBe(9440))
  it('is sure of the 3 it opens with, and calls it an 8 once the gaps are closed', () => {
    const a = say(sheetOf(three)); expect(ranked(a.shares)[0]).toBe(3); expect(a.shares[3]).toBeGreaterThan(0.99)
    const b = say(sheetOf([...three, ...closing])); expect(ranked(b.shares)[0]).toBe(8); expect(b.shares[8]).toBeGreaterThan(0.99)
  })
  it('reads our own handwriting', () => { let right = 0; for (let k = 0; k < 500; k++) if (first(scribble(k % 10, k + 1)) === k % 10) right++; expect(right / 500).toBeGreaterThan(0.97) })
  it('reads it thin, thick, small and off centre', () => {
    for (const [pen, size, dx] of [[0.8, 1, 0], [2.1, 1, 0], [1.35, 0.5, 0], [1.35, 1.2, 0], [1.35, 0.7, 5], [1.35, 0.7, -5]] as const) { let right = 0, n = 0; digits.forEach((forms, d) => forms.forEach(f => { n++; if (first(sheetOf(f, pen, (x, y) => [14 + (x - 14) * size + dx, 14 + (y - 14) * size])) === d) right++ })); expect(right / n, `pen ${pen}, size ${size}, shift ${dx}`).toBeGreaterThan(0.9) }
  })
  it('never says it does not know: a letter gets a confident digit, a blank sheet an even spread', () => {
    const a = say(sheetOf(letterA)); expect(ranked(a.shares)[0]).toBe(4); expect(Math.max(...a.shares)).toBeGreaterThan(0.9); expect(a.shares.reduce((s, v) => s + v)).toBeCloseTo(1, 5)
    expect(Math.max(...say(new Float32Array(784)).shares)).toBeLessThan(0.15)
  })
})

describe('a drawing in a link', () => {
  it('fits, comes back whole and still reads the same', () => {
    for (let k = 0; k < 40; k++) {
      const sheet = scribble(k % 10, 900 + k), numbers = packSheet(sheet), link = decodeShareState(encodeShareState({ mode: 'write', ...Object.fromEntries(numbers.flatMap((n, i) => n ? [[`c${i}`, n]] : [])) }))
      const back = openSheet(numbers.map((_, i) => readNumber(link, `c${i}`, 0, { min: 0, max: 2 ** 36 - 1 }))); expect(packSheet(back)).toEqual(numbers); expect(first(back)).toBe(first(sheet))
    }
  })
})

describe('looking piece by piece', () => {
  it('visits every cell once and moves one cell at a time', () => { const at = [...order].map((step, cell) => [step, cell]).sort((a, b) => a[0] - b[0]).map(x => x[1]); expect(new Set(order).size).toBe(784); for (let i = 1; i < 784; i++) expect(Math.abs((at[i] % 28) - (at[i - 1] % 28)) + Math.abs(Math.floor(at[i] / 28) - Math.floor(at[i - 1] / 28))).toBe(1) })
  it('never shows a later answer before everything it depends on has been looked at', () => {
    const sheet = sheetOf(three), whole = say(sheet)
    for (const step of [250, 420, 600]) { const rest = say(sheet.map((v, i) => order[i] < step ? v : 1 - v)); whole.two.forEach((v, i) => { if (readyTwo[i % 196] + 58 < step) expect(rest.two[i]).toBeCloseTo(v, 5) }); whole.three.forEach((v, i) => { if (readyThree[i % 49] + 58 < step) expect(rest.three[i]).toBeCloseTo(v, 5) }) }
  })
  it('ends with the full answer', () => { const t = say(sheetOf(three)), sums = new Float32Array(10), shares = new Float32Array(10); countSoFar(net, t, 784, sums, shares); expect([...shares]).toEqual([...t.shares]) })
})

describe('the lesson', () => {
  const school = openSchool(file('school.bin')), cards = (n: number) => written.map((_, c) => ranked(think(school.nets[n], scribble(written[c], 200 + c * 3)).shares)[0])
  it('starts by saying the same digit nearly every time and ends with the network the visitor uses', () => {
    const said = cards(0), most = Math.max(...Array.from({ length: 10 }, (_, d) => said.filter(x => x === d).length)); expect(most).toBeGreaterThan(CARDS * 0.8); expect(school.seen[0]).toBe(0); expect(school.right[0]).toBeLessThan(0.15)
    expect([...school.nets.at(-1)!.three.weights]).toEqual([...net.three.weights]); expect(school.right.at(-1)).toBeCloseTo(answers.right10k, 4); expect(school.right.at(-1)).toBeGreaterThan(0.99); expect(cards(school.nets.length - 1).filter((x, c) => x === written[c]).length).toBeGreaterThanOrEqual(CARDS - 1)
  })
})
