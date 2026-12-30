import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { coast, DEEPEST, dive, framing, gesture, pointAt, STAR, trace } from './mandelbrot-model'
import { address, places, preferred, readCoast, shareCoast, type Arrival } from './places'
import { real, site } from './precision'
import { FINISH, POUR, RISE, Spray } from './spray'

function restore(view: Arrival) {
  return readCoast(decodeShareState(encodeShareState(shareCoast(view))))
}

describe('visiting a coast', () => {
  it('round trips all six addresses through the public URL format', () => {
    expect(places).toHaveLength(6)
    expect(places.filter(p => p.named).map(p => p.name)).toEqual(['海马谷', '象鼻谷'])
    places.forEach(({ camera }, i) => {
      const result = restore({ chapter: 'free', camera })
      expect(result.chapter).toBe('free')
      expect(result.camera?.depth).toBe(camera.depth)
      expect(preferred(result.camera!)).toBe(i)
      expect(address(result.camera!)).toEqual(address(camera))
    })
  })

  it('keeps a single pixel drag even at the highest magnification', () => {
    const f = framing(1440, 900), island = dive(DEEPEST)
    const camera = gesture(f, island, f.anchor, { x: f.anchor.x + 1, y: f.anchor.y }, 1)
    const saved = restore({ chapter: 'free', camera }).camera!
    expect(preferred(saved)).toBe(-1)
    expect(address(saved)).not.toEqual(address(island))
    expect(real(saved.center.re)).toBe(real(island.center.re))
    const label = site(...address(camera))
    for (const key of ['re', 'im'] as const) {
      expect(Math.abs(real(saved.center[key]-camera.center[key]))).toBeLessThan(1e-60)
      expect(Math.abs(real(label[key]-camera.center[key]))*f.scale*1e32).toBeLessThan(.001)
    }
    expect(restore({ chapter: 'coast', camera }).camera).toEqual(saved)
  })

  it('keeps the exact bead, the completed scatter, the overlay and a paused descent', () => {
    expect(restore({ chapter: 'bead', seed: STAR })).toEqual({ chapter: 'bead', seed: STAR })
    expect(restore({ chapter: 'scatter', marked: true })).toEqual({ chapter: 'scatter', marked: true })
    expect(restore({ chapter: 'islet', marked: false })).toEqual({ chapter: 'islet', marked: false })
    const camera = dive(21.459999981)
    expect(restore({ chapter: 'dive', camera })).toEqual({ chapter: 'dive', camera })
  })

  it('opens old, incomplete and malformed addresses at the start', () => {
    for (const s of [
      '', 'x:1.25,y:0.4,zoom:1000', 'at:free,x:1.0,y:0.0,d:8', 'v:shore,at:unknown,d:3',
      'v:shore,at:free,d:5,x:Infinity,y:0.0', 'v:shore,at:free,d:32,x:-1.0,y:1.0x',
      'v:shore,at:free,d:5,x:-1.0', 'v:shore,at:free,d:5,x:1.0,y:2.3',
      'v:shore,at:free,d:NaN,x:1.0,y:1.0', 'v:shore,at:free,d:2,x:0.'+'9'.repeat(61)+',y:0.0',
    ]) expect(readCoast(decodeShareState(s))).toEqual({ chapter: 'coast' })
    expect(readCoast({ v: 'shore', at: 'dive', d: '999' }).camera?.depth).toBe(DEEPEST)
    expect(readCoast({ v: 'shore', at: 'islet', see: 'garbage' }).marked).toBe(false)
    expect(readCoast({ v: 'shore', at: 'bead', x: '99', y: '1' }).seed).toBeUndefined()
  })
})

describe('growing the island', () => {
  for (const [width, height, limit] of [[1440, 900, 1152], [390, 844, 640]]) {
    it('puts thousands of starts on the exact opening projection at ' + width, () => {
      const f = framing(width, height), rain = new Spray(f)
      expect(rain.rows*rain.cols).toBeGreaterThan(8000)
      let sea = 0, land = 0
      for (let i = 0; i < rain.seeds.length; i += 4*31) {
        const x = (i/4 % rain.cols + rain.seeds[i+2])*width/rain.cols
        const y = (Math.floor(i/4/rain.cols) + rain.seeds[i+3])*height/rain.rows
        const pos = pointAt(f, coast(f), { x, y })
        const { escaped } = trace({ x: real(pos.re), y: real(pos.im) }, limit)
        expect(rain.seeds[i+1]).toBe(escaped)
        if (escaped) sea++
        else land++
      }
      expect(Math.min(sea,land)).toBeGreaterThan(12)
    })
  }
  it('lets a viewer pause between the printed starts and the relief', () => {
    const rain = new Spray(framing(390,844))
    rain.fill(true)
    rain.tick(0, true)
    expect(rain.active).toBe(false)
    expect(rain.full).toBeCloseTo(RISE)
    const marks = rain.seeds.slice()
    rain.develop()
    expect(rain.active).toBe(true)
    rain.tick(0, true)
    expect(rain.full).toBeCloseTo(FINISH)
    expect(rain.active).toBe(false)
    expect(rain.seeds.every((item,i) => item === marks[i])).toBe(true)
  })
  it('coalesces brush uploads between frames without losing a changed cell', () => {
    const rain = new Spray(framing(390,844))
    const original = rain.seeds.slice(), start = { x: 167, y: 408 }, end = { x: 237, y: 468 }
    expect(rain.takePatch()).toBeUndefined()
    rain.brush(start)
    rain.brush(end, start)
    const { left, top, right, bottom } = rain.takePatch()!
    expect((right-left)*(bottom-top)).toBeLessThan(rain.rows*rain.cols/5)
    const copy = original.slice()
    for (let y = top; y < bottom; ++y) {
      const at = 4*(y*rain.cols+left)
      copy.set(rain.seeds.subarray(at,at+4*(right-left)), at)
    }
    expect(copy.some((v,i) => v !== original[i])).toBe(true)
    expect(copy.every((v,i) => v === rain.seeds[i])).toBe(true)
    expect(rain.takePatch()).toBeUndefined()
    rain.tick(3, false)
    rain.brush(end,start)
    expect(rain.takePatch()).toBeUndefined()
    rain.fill()
    expect(rain.takePatch()).toEqual({ left: 0, top: 0, right: rain.cols, bottom: rain.rows })
  })

  it('interpolates a quick stroke, leaves distant water bare, then fills once', () => {
    const f = framing(390, 844), rain = new Spray(f)
    expect(rain.active).toBe(false)
    rain.brush({ x: 330, y: 422 }, { x: 60, y: 422 })
    for (const x of [60,195,330]) {
      const index = Math.floor(x*rain.cols/f.w) + rain.cols*Math.floor(rain.rows/2)
      expect(rain.seeds[4*index]).toBeLessThan(.25)
    }
    expect(rain.seeds[0]).toBeGreaterThan(FINISH)
    rain.tick(0, true)
    expect(rain.active).toBe(false)
    expect(rain.full).toBeLessThan(0)
    const before = rain.seeds.slice()
    rain.fill()
    expect(rain.active).toBe(true)
    const waits = rain.seeds.filter((_,i) => i%4 === 0)
    expect(Math.max(...waits)).toBeLessThanOrEqual(rain.time+POUR+.38)
    expect(Math.max(...waits)-rain.time).toBeGreaterThan(1.5)
    for (let i=0; i<before.length; i+=4*67) expect(rain.seeds[i]).toBeLessThanOrEqual(before[i])
    rain.tick(RISE, false)
    const turned = new Spray(framing(844, 390), rain)
    expect(turned.full).toBeCloseTo(RISE)
    turned.fill()
    expect(turned.full).toBeCloseTo(RISE)
    turned.tick(.01, true)
    expect(turned.full).toBeCloseTo(FINISH)
    expect(turned.active).toBe(false)
  })
})
