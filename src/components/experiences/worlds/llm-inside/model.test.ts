import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { closed, ENDS, joined, sharesAt, unfold, type Node, type Packed } from './model'
import { Delta, LONG, WIDE } from './delta'
import { openAtlas, type PackedAtlas } from './tales'
import { Voyage } from './voyage'

const art = join(import.meta.dirname, 'art'), files = readdirSync(art), open = <D>(name: string) => JSON.parse(readFileSync(join(art, name), 'utf8')) as D
const trees = files.filter(f => !/^(gaze|map)-/.test(f)), all = (n: Node, see: (n: Node, up: Node | null) => void, up: Node | null = null) => { see(n, up); for (const k of [...n.kids, ...n.rare]) all(k, see, n) }
const plain = { wide: (word: string, tall: number) => word.length * tall }

describe('what the model said', () => {
  it.each(trees)('%s adds up at every fork', name => {
    const { root, given } = unfold(open<Packed>(name)); expect(given.length).toBeGreaterThan(2); expect(root.kids.length).toBeGreaterThan(0)
    all(root, n => {
      if (!n.kids.length) return
      for (const bold of [.5, 1, 1.5, 2]) { const { shares, rest } = sharesAt(n, bold), sum = shares.reduce((a, b) => a + b, 0) + rest; expect(sum).toBeCloseTo(1, 6); expect(rest).toBeGreaterThanOrEqual(0) }
      // The channels and everything that has none are the whole vocabulary at boldness 1.
      expect(Math.abs(n.kids.reduce((a, k) => a + Math.exp(k.log), 0) + Math.exp(n.tail[2]) - 1)).toBeLessThan(.12)
      for (let i = 1; i < n.kids.length; i++) expect(n.kids[i].log).toBeLessThanOrEqual(n.kids[i - 1].log + .051)
    })
  })
  it('gives everything to the first word when it is not bold at all, and spreads out when it is', () => {
    const { root } = unfold(open<Packed>('fridge-zh.json')), shy = sharesAt(root, 0), plainly = sharesAt(root, 1), bold = sharesAt(root, 2)
    expect(shy.shares[0]).toBeGreaterThan(.99); expect(bold.shares[0]).toBeLessThan(plainly.shares[0]); expect(bold.rest).toBeGreaterThan(plainly.rest)
  })
})

describe('sentences', () => {
  it('joins words the way each language does', () => {
    const say = (w: string[], lang: 'zh' | 'en') => w.map((x, i) => joined(w, i, lang) + x).join('')
    expect(say(['冰箱门', '一打开', '，', '里面'], 'zh')).toBe('冰箱门一打开，里面'); expect(say(['a', 'new', 'hat', '.'], 'en')).toBe('a new hat.')
  })
  it('closes what was left open', () => { expect(closed(['说', '：', '“', '好', '。'])).toBe('”'); expect(closed(['好', '。'])).toBe(''); expect(closed(['好'])).toBe('……') })
})

describe('the river', () => {
  it('is divided exactly by chance', () => {
    const { root, given } = unfold(open<Packed>('fridge-zh.json')), d = new Delta(n => sharesAt(n, 1)); d.begin(root, given.length); for (let i = 0; i < 40; i++) d.flow(1, 0)
    const { shares } = sharesAt(root, 1); d.root.kids.forEach((k, i) => { expect(k.share).toBeCloseTo(shares[i], 9); expect(k.wide0).toBeGreaterThanOrEqual(WIDE * shares[i] * .99) })
    // Side by side, never on top of each other.
    const row = [...d.root.kids].sort((a, b) => a.side - b.side); for (let i = 1; i < row.length; i++) expect(row[i].side - row[i].share).toBeGreaterThanOrEqual(row[i - 1].side + row[i - 1].share - 1e-9)
    expect(LONG).toBeGreaterThan(WIDE)
  })
  it.each(trees)('%s can be sailed to the end at any boldness', name => {
    const tale = unfold(open<Packed>(name)); let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (const bold of [0, 1, 2]) for (let trip = 0; trip < 4; trip++) {
      const v = new Voyage(tale, trip % 2 > 0, plain, random); v.bold = bold; v.auto = true
      for (let i = 0; i < 4000 && v.phase !== 'done'; i++) { v.delta.flow(.1, 0); v.step(.1, false) }
      expect(v.phase).toBe('done'); expect(v.words.length).toBeGreaterThan(0)
      const n = v.words.length; v.undo(); for (let i = 0; i < 30 && v.phase === 'back'; i++) v.step(.1, false); expect(v.words.length).toBe(n - 1)
    }
  })
  it('goes on after a full stop when the model did', () => {
    const { root } = unfold(open<Packed>('poem-zh.json')); let mid = 0; all(root, n => { if (ENDS.includes(n.word) && n.kids.length) mid++ }); expect(mid).toBeGreaterThan(0)
  })
})

describe('looking back and the islands', () => {
  it.each(['zh', 'en'])('%s attention only looks back and adds up', lang => {
    for (const g of Object.values(open<Record<string, { words: string[]; look: number[][]; ask: number }>>(`gaze-${lang}.json`))) { expect(g.look).toHaveLength(g.words.length); expect(g.ask).toBeLessThan(g.words.length); g.look.forEach((row, i) => { expect(row).toHaveLength(i + 1); if (i) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1) }) }
  })
  it.each(['zh', 'en'])('%s map has a place and neighbours for every word', lang => {
    const a = openAtlas(open<PackedAtlas>(`map-${lang}.json`)), n = a.words.length; expect(n).toBeGreaterThan(900); expect(new Set(a.words).size).toBe(n); expect(a.x).toHaveLength(n); expect(a.z).toHaveLength(n)
    a.near.forEach((l, i) => { expect(l.length).toBe(6); expect(l).not.toContain(i); for (const j of l) expect(j).toBeLessThan(n) }); for (const v of [...a.x, ...a.z]) expect(Math.abs(v)).toBeLessThanOrEqual(1)
  })
})
