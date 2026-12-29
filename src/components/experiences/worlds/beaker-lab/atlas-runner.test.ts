import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { Reactor, ids, reactorFrom } from './atlas-runner'
import { reaction } from './chemistry/atlas'
import { book, story } from './reactionWords'

const desk = { width:1440, height:900, dpr:1, quality:'high', clean:false, locale:'zh' } as const
const touch = { ...desk, width:390, height:844, dpr:2 }
function run(r:Reactor, seconds=1) {
  for (let i=0; i<seconds*50; i++) r.tick(.02)
}
function restore(r:Reactor) {
  const packed = encodeShareState(r.share())
  expect(packed.length).toBeGreaterThan(0)
  expect(packed.length).toBeLessThanOrEqual(600)
  return reactorFrom(decodeShareState(packed))!
}

/** The kept beaker. Only one stands on the bench at a time. */
function kept(r:Reactor) {
  const now=r.state.cup
  r.select('B')
  const cup=r.frame(desk).active
  r.select(now)
  return cup
}
/** The picture without the hand: a bottle goes back to its place even while the beaker is held still. */
function beaker(r:Reactor) {
  const { bottles, ...rest } = r.frame(desk)
  return { ...rest, bottles:bottles?.map(b=>({...b,reach:0})) }
}

describe('investigation table', () => {
  it.each(ids)('%s shares its full reading and both samples at all doses', id => {
    const r = new Reactor(id)
    for (const stock of [4,8,12]) for (let n=0; n<=24; n++) {
      r.amount(n,stock)
      const a = r.frame(desk).active
      expect(a.reaction).toEqual(reaction(id,n,stock))
      expect(a.gas+a.escaped).toBeCloseTo(r.reading.gas,11)
      expect(a.impacts.reduce((sum,x)=>sum+x.solid,0)).toBeCloseTo(r.reading.solid,11)
      expect(a.impacts.reduce((sum,x)=>sum+x.ml,60)).toEqual(a.volume)
      expect(book[id].stages).toContain(story(r.reading))
      r.snapshot()
      r.state.paused=true
      r.state.slow=true
      r.select('B')
      r.zoom(true)
      r.seek(.634)
      const q=restore(r)
      expect(q.reading).toEqual(r.reading)
      expect(q.state.cup).toBe('B')
      expect(q.state.lens.open).toBe(n>0)
      if (n) expect(q.state.lens.progress).toBe(.634)
      expect(q.frame(touch).active.frozen).toBe(true)
      expect(q.frame(desk).cups.map(c=>c.id)).toEqual(['B'])
      q.zoom(false);q.select('A')
      expect(q.frame(desk).cups.map(c=>c.id)).toEqual(['A'])
      r.zoom(false)
      r.snapshot()
    }
  })
  it('stops at the peak and clears on the second demonstration',()=>{
    const r=new Reactor('lime')
    r.show(); run(r,5)
    expect(r.doses).toBe(8)
    expect(r.shown).toBe(false)
    r.snapshot()
    const stored=kept(r)
    expect(stored.id).toBe('B')
    r.show(); run(r,5)
    expect(r.doses).toBe(16)
    expect(r.shown).toBe(true)
    expect(r.reading.solid).toBe(0)
    expect(kept(r)).toEqual(stored)
    expect(r.frame(desk).active.impacts.at(-1)!.solid).toBeCloseTo(-.01,12)
    r.undo()
    expect(r.reading.solid).toBeCloseTo(.01,12)
    expect(r.reading.secondary).toBeCloseTo(.07,12)
    r.reset()
    expect(kept(r)).toEqual(stored)
    expect(r.doses).toBe(0)
  })
  it('discards in-flight drops on undo, never allowing paused time to add material',()=>{
    const r=new Reactor('plate')
    r.drop(); run(r,.12); r.pause()
    const f=beaker(r)
    run(r,3)
    expect(beaker(r)).toEqual(f)
    expect(restore(r).doses).toEqual(0)
    r.undo();r.pause();run(r,2)
    expect(r.doses).toBe(0)
    r.drop();run(r)
    expect(r.reading.solid).toBe(.01)
  })
  it('keeps a separate micro clock and opens on the same beaker sample',()=>{
    const r=new Reactor('oxygen')
    r.drop();run(r)
    const before=r.frame(desk).active
    r.zoom(true);run(r,5);r.seek(.89);run(r,3)
    expect(r.frame(desk).active).toEqual(before)
    r.zoom(false); run(r,.78)
    expect(r.frame(desk).active.gas).toBeCloseTo(before.gas,10)
    run(r,1)
    expect(r.frame(desk).active.gas).toBeLessThan(before.gas)
    r.undo()
    const a=r.frame(desk).active
    expect(a.impacts.length+a.gas+a.escaped).toEqual(0)
  })
  it('preserves different impact positions and a released hold',()=>{
    const r=new Reactor('iron')
    r.aim(-.8);r.drop();run(r)
    r.aim(.12);r.startFlow();run(r,1.1);r.stopFlow();run(r,2)
    const n=r.doses
    expect(n).toBeGreaterThan(1)
    expect(n).toBeLessThan(8)
    run(r,4)
    expect(r.doses).toEqual(n)
    const f=restore(r).frame(touch).active
    expect(f.impacts[0].x).toBe(-.32)
    expect(f.impacts.at(-1)?.x).toBe(.12)
  })
  it('limits rapid additions, undoes stirs and freezes an indicator independently',()=>{
    const r=new Reactor('neutral')
    for(let i=0;i<100;i++)r.drop()
    run(r,15)
    expect(r.doses).toBe(24)
    expect(r.busy).toBe(false)
    r.edit({type:'stir',cup:'A'})
    r.undo()
    expect(r.doses).toBe(24)
    expect(r.frame(desk).active.stir).toBe(0)
    r.snapshot()
    r.A.dye=false
    const q=restore(r), a=q.frame(desk).active, b=kept(q)
    expect(a.color).toBe(null)
    expect(b.color).not.toBe(null)
    expect(a.ph).toBe(b.ph)
  })
  it('rejects unknown scenes and bounds damaged parameters',()=>{
    expect(reactorFrom({rx:'future'})).toBeNull()
    const r=reactorFrom({rx:'copper',n:'999',stock:'0',path:'?',gaps:'!!!',x:'NaN',age:'Infinity',side:'B'})!
    expect(r.doses).toBe(24)
    expect(r.frozen).toBe(false)
    expect(r.reading.stock).toBe(8)
    expect(r.frame(desk).active.impacts.every(e=>Number.isFinite(e.x+e.age))).toBe(true)
  })
})
