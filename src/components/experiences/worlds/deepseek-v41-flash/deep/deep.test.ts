import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { config } from '../config'
import { lexicon } from '../reader/corpus'
import { source, scored, tell } from './copy'
import { FAR, looked, NEAR, picks, SHEET, TOTAL, wall, wordsAt } from './far'
import { CALLED, descend, EXPERTS } from './layers'
import { cut, fold } from './Leaf'
import { route } from './path'
import { arranged, lines, nearest, sort, span, words } from './pick'
import { depths, isUnder, LAYERS, LONGEST, moved, newcomers, open, publish, restore, SHORTEST, told, top, verbs, type Under } from './state'
import { HAN, LATIN, SIZE } from './vocab'

const langs = ['zh', 'en'] as const
const trip = (p: Under) => restore(decodeShareState(encodeShareState(publish(p))))

describe('links under the page', () => {
  it('bring back every sheet as it was left', () => {
    const left: Under[] = [
      top, { ...top, verb: 3, layer: 17 }, { ...top, layer: LAYERS }, { ...open(top, 'far'), long: 13.37 }, { ...open(top, 'far'), long: LONGEST },
      { ...open(top, 'path'), verb: 4 }, { ...open(top, 'pick'), verb: 1, picked: true },
    ]
    for (const p of left) { expect(isUnder(decodeShareState(encodeShareState(publish(p))))).toBe(true); expect(trip(p)).toEqual(p) }
  })

  it('open the views of the first version on the sheet that tells the same thing', () => {
    // Every stop the first version could link to.
    const stops = ['machine', 'board', 'neurons', 'tokens', 'crop', 'merge', 'context', 'sparse', 'ced', 'engram', 'moe', 'sample', 'again', 'flow']
    expect(Object.keys(moved).sort()).toEqual([...stops].sort())
    for (const at of stops) { expect(isUnder({ at })).toBe(true); expect(depths).toContain(restore({ at }).at) }
    expect(restore({ at: 'machine', depth: '2', layer: '20', scene: '1', v: '1' })).toEqual({ ...top, verb: 1, layer: 20 })
    expect(restore({ at: 'context', layer: '20' })).toEqual(open(top, 'far'))
  })

  it('survive nonsense', () => {
    expect(restore({ at: 'stack', v: '9', n: '400' })).toEqual({ ...top, layer: LAYERS })
    expect(restore({ at: 'far', len: 'NaN' })).toEqual({ ...open(top, 'far'), long: SHORTEST })
    expect(restore({ at: 'constructor' })).toEqual(top)
    expect(isUnder({ at: 'constructor' })).toBe(false)
  })
})

describe('the published sizes', () => {
  it('are the ones that are drawn', () => {
    expect([LAYERS, EXPERTS, CALLED]).toEqual([config.num_hidden_layers, config.n_routed_experts, config.num_experts_per_tok])
    expect([NEAR, FAR, TOTAL, SHEET * SHEET]).toEqual([config.sliding_window, config.index_topk, config.max_position_embeddings, TOTAL])
    expect(SIZE).toBe(config.vocab_size)
    expect(config.compress_ratios.slice(0, LAYERS).filter(r => !r)).toHaveLength(2)
  })

  it('add up to what the words say', () => {
    const line = (zh: string) => zh, path = tell('zh', line, open(top, 'path'), null)
    expect(path.text).toContain((LAYERS * (EXPERTS + config.n_shared_experts)).toLocaleString('en-US'))
    expect(path.text).toContain(String(LAYERS * (CALLED + config.n_shared_experts)))
    expect(tell('zh', line, { ...open(top, 'far'), long: LONGEST }, null).text).toContain(String(NEAR + FAR))
    expect(tell('zh', line, open(top, 'pick'), null).text).toContain(SIZE.toLocaleString('en-US'))
    expect(LATIN).toBeGreaterThan(SIZE / 2); expect(HAN).toBeGreaterThan(SIZE / 4)
  })
})

describe('the way down', () => {
  it('calls six different experts in each of 40 layers, and the same ones every time', () => {
    for (const lang of langs) verbs(lang).forEach((_, verb) => {
      const { floors, reading, gaze } = told(lang, verb)
      expect(floors).toHaveLength(LAYERS)
      for (const floor of floors) {
        expect(new Set(floor.experts).size).toBe(CALLED)
        expect(floor.experts.every(id => id >= 0 && id < EXPERTS)).toBe(true)
        expect(floor.look.reduce((a, b) => a + b)).toBeCloseTo(1, 9)
      }
      expect(descend(reading.state, gaze)).toEqual(floors)
    })
  })

  it('takes another route when a word is swapped', () => {
    for (const lang of langs) expect(newcomers(told(lang, 0).floors, told(lang, 1).floors)).toBeGreaterThan(LAYERS)
    expect(newcomers(told('zh', 0).floors, told('zh', 0).floors)).toBe(0)
  })
})

describe('the long text', () => {
  it('is studied in full while it is short, then in 640 places at most', () => {
    for (const n of [4, 100, 128, 129, 400, 640, 641, 5000, 70000, TOTAL]) {
      const list = picks(n)
      expect(list).toHaveLength(Math.max(0, Math.min(FAR, n - NEAR)))
      expect(looked(n)).toBe(Math.min(n, NEAR) + list.length)
      expect(new Set(list).size).toBe(list.length)
      expect(list.every(back => back >= NEAR && back < n)).toBe(true)
    }
    expect([wordsAt(SHORTEST), wordsAt(SHORTEST, 5), wordsAt(LONGEST, 5)]).toEqual([3, 5, TOTAL])
  })
})

describe('the wall of sheets', () => {
  it('has a place for each of the 1,024, and stays compact as it grows', () => {
    for (const wide of [true, false]) {
      const cells = Array.from({ length: SHEET }, (_, i) => wall(i, wide))
      expect(new Set(cells.map(String)).size).toBe(SHEET)
      expect([Math.max(...cells.map(c => c[0])), Math.max(...cells.map(c => c[1]))]).toEqual(wide ? [63, 15] : [31, 31])
      for (const n of [2, 4, 16, 64]) expect((Math.max(...cells.slice(0, n).map(c => c[0])) + 1) * (Math.max(...cells.slice(0, n).map(c => c[1])) + 1)).toBe(n)
    }
  })
})

describe('the red thread', () => {
  it('takes the shortest way through the six', () => {
    const spots = [[5, 0], [1, 0], [3, 0], [0, 0], [4, 0], [2, 0]].map(([x, y]) => ({ x, y }))
    expect(route(spots, { x: -1, y: 0 }, { x: 6, y: 0 }).map(i => spots[i].x)).toEqual([0, 1, 2, 3, 4, 5])
  })
})

describe('the vocabulary', () => {
  it('has the official number of every word of the lessons', () => {
    for (const lang of langs) for (const [word, id] of Object.entries(lexicon[lang])) expect(nearest(id)).toEqual({ id, text: word.trim() })
  })
  it('gives each entry one of three kinds', () => {
    const count = [0, 0, 0]
    for (let id = 0; id < SIZE; id++) count[sort(id)]++
    expect(count).toEqual([SIZE - HAN - LATIN, LATIN, HAN])
    expect([...arranged()].sort((a, b) => a - b).every((id, i) => id === i)).toBe(true)
    expect([sort(arranged()[0]), sort(arranged()[HAN]), sort(arranged()[SIZE - 1])]).toEqual([2, 1, 0])
    expect(words().every((w, i, all) => !i || all[i - 1].id < w.id)).toBe(true)
  })
  it('knows how long each entry is written', () => {
    // Up to 1, 2 or 3 characters in Chinese; up to 2, 5 or 8 letters.
    const steps = [[1, 2, 4], [2, 5, 8], [1, 2, 3]]
    for (const { id, text } of words()) expect(span(id)).toBe(steps[sort(id)].filter(most => [...text].length > most).length)
  })
  it('sets every entry once, line after line, and none beyond the edge', () => {
    const at = new Float32Array(SIZE), starts = lines(HAN, LATIN, 1, 120, 2, at)
    expect(starts[0]).toBe(HAN)
    starts.forEach((k, i) => { expect(at[k]).toBe(0); for (let j = k + 1; j < (starts[i + 1] ?? HAN + LATIN); j++) if (!(at[j] > at[j - 1] && at[j] < 120)) throw new Error('entry ' + j) })
  })
})

describe('the turning page', () => {
  const area = (list: readonly (readonly [number, number])[]) => Math.abs(list.reduce((sum, [x, y], i) => { const [u, v] = list[(i + 1) % list.length]; return sum + x * v - u * y }, 0)) / 2
  it('loses nothing: what no longer lies flat is folded over', () => {
    for (const t of [.05, .3, .6, .9]) { const f = fold(1200, 800, t); expect(area(f.lying) + area(f.flap)).toBeCloseTo(960000, 3) }
  })
  it('starts flat and ends gone', () => {
    expect(area(fold(1200, 800, 0).lying)).toBeCloseTo(960000, 3)
    expect(area(fold(1200, 800, 1).lying)).toBeCloseTo(0, 3)
    expect(cut([[0, 0], [2, 0], [2, 2], [0, 2]], [1, 0], [1, 0]).map(p => p[0])).not.toContain(0)
  })
})

describe('the words beside the drawings', () => {
  it('are plain, and never claim the tiny model’s numbers for the real one', () => {
    for (const lang of langs) for (const at of depths) for (const p of [open(top, at), { ...open(top, at), layer: at === 'stack' ? LAYERS : 0, long: LONGEST, picked: true }]) {
      const { title, text } = tell(lang, (zh, en) => lang === 'zh' ? zh : en, p, null)
      expect(title + text).not.toMatch(/[—–Σ#Δ]|token|logit|attention|注意力|向量|MoE/)
    }
    for (const said of [source.stack, source.path, scored]) { expect(said[0]).toContain('小模型'); expect(said[1]).toContain('tiny model') }
    expect(source.far[0]).toContain('示意')
  })
  it('say what a swap changed', () => {
    const line = (zh: string) => zh, p = { ...open(top, 'path'), verb: 1 }
    expect(tell('zh', line, p, 0).text).toContain('换了 ' + newcomers(told('zh', 0).floors, told('zh', 1).floors) + ' 位')
    expect(tell('zh', line, p, 0).text).toContain(told('zh', 1).next.text)
  })
})
