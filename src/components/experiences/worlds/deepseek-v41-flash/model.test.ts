import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import type { Lang, MiniInput } from './contract'
import { examples, imageTypes, layers, planGrid } from './evidence'
import { candidates, createMini, draw, IMAGE_END, IMAGE_ROW, IMAGE_START, vocabulary } from './mini'
import { createTrack } from './lab'
import { chapters, demonstrate, edit, enter, feedback, initial, MAX_TAIL, pct, pieceInfo, prefixFor, publish, restore, stageOf, stops, textInput, visible, type Setup } from './model'
import { featuresFromPixels, slotOf } from './picture'
import { contour } from './sound'

it('keeps small probabilities distinct from a causal zero or an exact argmax', () => {
  expect([0, 1e-18, .000499, .001, .367469, .999, .99984, 1].map(pct))
    .toEqual(['0.0%', '<0.1%', '<0.1%', '0.1%', '36.7%', '99.9%', '>99.9%', '100.0%'])
})

it('keeps manual picks distinct from seeded draws when leaving and re-entering the text views',()=>{
  const c = {...vocabulary.zh[0], logit:0, p:.3}
  const manual:Setup = {...initial,at:'sample',manual:true,choice:c.id}
  expect(demonstrate(manual,c).manual).toBe(true)
  for(const at of ['tokens','context','crop','merge'] as const) {
    const again=enter(manual,at)
    expect(again.choice).toBe(-1)
    expect(enter(again,'flow').manual).toBe(false)
  }
})

const roundTrip = (s: Setup, lang: Lang, local = false) => restore(decodeShareState(encodeShareState(publish(s,lang,local))),lang)
function getChoice(s: Setup, lang: Lang) {
  const state = createMini().run({key:lang, lang, ids:textInput(s,lang).ids}).steps.at(-1)!
  const options = candidates(lang, state.logits, s.temp)
  return options.find(c=>c.id === s.choice) ?? draw(options, s.seed)
}

describe.each(['zh','en'] as const)('%s · interaction → trace', lang => {
  it('follows both verified endings and their UTF-8 boundaries exactly', () => {
    const pairs = examples[lang]
    for (const scene of [0,1] as const) {
      const last = pairs[scene].ids.length - 1
      const span = pieceInfo(lang,scene,last)
      expect(span.hex).toBe(lang === 'zh' ? 'E8 8B B9 E6 9E 9C' : '20 62 61 6E 6B')
      expect(span.end).toBe(new TextEncoder().encode(pairs[scene].text).length)
      expect(pairs[scene].ids.at(-1)).toBe(lang==='zh' ? 19416 : 6939)
      expect(visible(pairs[scene].pieces.at(-1)!)).toBe(lang==='en' ? '▁bank' : '苹果')
    }
  })

  it('walks each show/enter pair and appends one valid candidate with an unchanged prefix', () => {
    let setup = initial
    const visits = new Set<string>()
    for (const at of stops) {
      setup = enter(setup, at)
      visits.add(chapters[at])
      const before = textInput(setup, lang)
      expect(setup.shown).toBe(false)
      if (at === 'crop') expect(stageOf(setup)).toBe('vision')
      if (at === 'merge') expect(setup.image).toBe(true)
      const selected = getChoice(setup, lang)
      setup = demonstrate(setup,selected)
      expect(setup.shown).toBe(true)
      const shared = roundTrip(setup,lang)
      expect(shared.at).toBe(at)
      expect(shared.shown).toBe(true)
      expect(stageOf(shared)).toBe(stageOf(setup))
      if (at === 'again') {
        expect(stageOf(setup)).toBe('tokens')
        expect(textInput(shared,lang).ids).toEqual([...before.ids, selected.id])
        expect(shared.tail).toHaveLength(1)
      }
    }
    expect(visits.size).toBe(5)
  })

  it('validates every retained context against a cold causal pass with punctuation to the right', () => {
    const tracker = createTrack()
    for (const scene of [0,1] as const) {
      const sample = examples[lang][scene]
      for (let cut=0; cut<sample.ids.length; cut++) {
        const s = { ...enter(initial,'context'), scene, cut }
        const {ids, end} = textInput(s,lang)
        const input:MiniInput = { key:'test',ids,lang }
        const original = tracker.read(input)
        const withPeriod = textInput({...s, future:true},lang)
        expect(withPeriod.ids.slice(0,-1)).toEqual(ids)
        expect(withPeriod.selected).toBe(end)
        const hot = tracker.read({...input, ids:withPeriod.ids})
        const cold = createMini().run({...input, ids:withPeriod.ids})
        expect(hot.reused).toBe(ids.length)
        expect(hot.steps[end].hidden).toEqual(original.steps[end].hidden)
        expect(cold.steps[end].hidden).toEqual(original.steps[end].hidden)
        expect(hot.steps[end].attention.length).toBe(ids.length)
        expect(hot.steps[end].logits).toEqual(cold.steps[end].logits)
      }
    }
  })

  it('holds the forward trace constant while changing sampling settings', () => {
    const tracker = createTrack()
    const start = enter(initial,'sample')
    const key = 'test'
    let a = tracker.read({key, lang, ids:textInput(start,lang).ids})
    const currents = a.steps.at(-1)!
    for (const temp of [0, .4, 1, 1.7, 2]) {
      const s = {...start, temp, seed: 7654321}
      const b = tracker.read({key, lang, ids:textInput(s,lang).ids})
      expect(b).toBe(a)
      const dist = candidates(lang, currents.logits, temp)
      expect(Math.abs(dist.reduce((total,x)=>total+x.p,0) - 1)).toBeLessThan(1e-12)
      const manual = {...s, choice:dist[4].id, manual:true, shown:true}
      expect(roundTrip(manual, lang)).toEqual(manual)
      const after = feedback(manual, dist[4])
      const c = tracker.read({key,lang,ids:textInput(after,lang).ids})
      expect(c.reused).toBe(a.steps.length)
      expect(edit(after, {scene:1}).tail).toEqual([])
      a = tracker.read({key,lang,ids:textInput(start,lang).ids})
    }
  })

  it('aligns the two endings, including after changing the selected side', () => {
    const at = enter(initial,'context')
    const one = { ...at, cut: examples[lang][0].ids.length-2 }
    const two = { ...at, scene:1 as const, cut:prefixFor(one,lang,1) }
    const [x,y] = [one,two].map(s=>textInput(s,lang))
    expect(x.ids).toHaveLength(2)
    expect(y.ids).toHaveLength(2)
    expect(x.ids[0]).not.toBe(y.ids[0])
    expect(x.ids[1]).toBe(y.ids[1])
    expect(prefixFor(two,lang,0)).toEqual(one.cut)
    const [a,b] = [x,y].map(t=>createMini().run({lang,ids:t.ids,key:'matched'}).steps[1])
    expect(a.embedding).toEqual(b.embedding)
    expect(a.hidden).not.toEqual(b.hidden)
  })
  it('keeps repeated additions reproducible within the share protocol budget', () => {
    let s = enter(initial,'sample')
    for(let i=0;i<MAX_TAIL+4;i++) s=feedback(s,{...vocabulary[lang][i%6],p:.1,logit:0})
    expect(s.tail.length).toBe(64)
    expect(roundTrip(s,lang).tail).toEqual(s.tail)
  })
  it('an edited prefix invalidates only after the actual common prefix', () => {
    const tracker = createTrack()
    tracker.read({ key:'first', lang, ids:examples[lang][0].ids })
    const changed = tracker.read({ key:'second', lang, ids:examples[lang][1].ids })
    expect(changed.reused).toBe(lang==='zh'?0:1)
  })

  it('keeps private image data and derived choices out of the share wire format', () => {
    const id = vocabulary[lang][3].id
    const s: Setup & {name:string; photo:string; colors:number[]} = {
      ...initial, at:'sample', shown:true, crop:58, image:true, scene:1,
      name:'private.jpg', photo:'blob:photo', colors:[0.8746,0.3829], patch:83, choice:id, manual:true, tail:[id],
    }
    const data = publish(s,lang,true)
    expect(data).toEqual({ at:'sample', scene:1, image:true })
    expect(roundTrip(s,lang,true).tail).toEqual([])
    expect(roundTrip(s,lang,true).choice).toBe(-1)
    expect(roundTrip(s,lang,true).shown).toBe(false)
  })
  it('clamps corrupt URLs and never resolves ids outside the candidate list', () => {
    const s = restore({ at:'?javascript', pick:'infinite', scene:'4', cut:'-4', patch:'1e40', seed:'-1', c:'9',
      cursor:'9000000', t:'../../oops', marker:'Infinity', layer:'100', temp:'not a temperature' }, lang)
    expect(textInput(s,lang).ids).toEqual(examples[lang][1].ids)
    expect([s.at, s.seed, s.cursor, s.temp, s.layer, s.choice]).toEqual(['tokens',0,1048575,1,39,-1])
    expect(layers[restore({at:'engram',layer:'20'}, lang).layer].engram).toBe(true)
    for (const layer of [1,14]) expect(roundTrip({...initial, at:'engram', layer}, lang).layer).toBe(layer)
    for (const layer of ['01','+14','14x','1.4e1','']) expect(restore({ at:'engram', layer },lang).layer).toBe(1)
    expect(restore({ at:'merge' },lang).image).toBe(true)
  })
})

describe('image projection and address correspondence', () => {
  it('preserves the sample crop threshold and sequence length', () => {
    expect([100,60,58].map(pct=>planGrid(Math.round(840*pct/100),588).count)).toEqual([296,184,197])
  })
  it.each([[840,588],[487,588],[1,65535],[65535,1],[1024,1024]])('routes every merged cell and row break at %i × %i', (w,h) => {
    const g = planGrid(w,h), types = imageTypes(g)
    const white = new Uint8ClampedArray(g.width/14 * g.height/14 * 4).fill(255)
    const input = featuresFromPixels(g,white,types)
    expect(input[0]).toBe(IMAGE_START)
    expect(input.at(-1)).toBe(IMAGE_END)
    expect(input.filter(x=>x===IMAGE_ROW)).toHaveLength(g.h)
    for(let i=0;i<g.w*g.h;i++) {
      const { row,col,slot } = slotOf(g,i)
      const covered = Math.min(3,g.width/14-col*3) * Math.min(3,g.height/14-row*3)
      expect(types[slot]).toBe(1)
      expect(Math.abs(input[slot] - covered/9)).toBeLessThan(1e-12)
    }
    expect(() => featuresFromPixels(g,white.subarray(1),types)).toThrow()
  })
})

it('bounds the original movement-to-sound mappings even for missing inputs', () => {
  for (const cue of ['pick','gather','draw','edit','back'] as const) for (const x of [NaN, -1, 0, .25, 1, 10]) {
    const {from,to,end} = contour(cue,x)
    expect(Math.min(from,to)).toBeGreaterThanOrEqual(150)
    expect(Math.max(from,to)).toBeLessThan(1100)
    expect(end).toBeGreaterThan(0)
    expect(end).toBeLessThan(.25)
  }
})
