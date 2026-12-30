import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { imageOf } from './balls'
import { standMesh } from './stand'
import { bambooChair } from './chair'
import { pennants } from './flags'
import { Geometry, STRIDE } from './geometry'
import { atPass, Journey, restore, type Visit } from './journey'
import { END, MOUTH, START } from './model'
import { coverage, frame, HOME, turnedCoverage } from './projection'
import { pomegranate } from './tree'

function trip(state = '') {
  const path = new Journey(restore(decodeShareState(state)))
  const visits: Visit[] = []
  path.onChange = v => visits.push(v)
  return { path, visits, current: () => visits.at(-1)! }
}

describe('walking around and through the mouth', () => {
  it('opens old gallery links in the courtyard and round-trips a new pose', () => {
    const old = trip('scene:blackhole,step:3,portrait:einstein,az:1.4,at:1')
    expect(old.path.pose).toEqual(HOME)
    expect(restore({ trip: 'unrelated', at: '10' }).step).toBe('court')
    const { path, current } = trip('trip:walk')
    path.press(100, 420)
    path.drag(218, 420, 390, 844)
    path.release()
    path.enter('cross')
    path.tick(2)
    path.push(.46)
    const { step, travel, yaw } = current()
    const link = encodeShareState({ trip: step, at: travel, az: yaw })
    const copy = trip(link).path.pose
    expect(copy.yaw).toBeCloseTo(path.pose.yaw, 5)
    expect(copy.travel).toBeCloseTo(.46)
    expect(copy.centre).toBe(1)
  })

  it('responds to a finger during an animation and completes a full orbit', () => {
    const { path, current } = trip()
    path.press(20, 420)
    path.drag(31, 420, 390, 844)
    expect(current().step).toBe('walk')
    expect(current().seen).toBe(false)
    path.tick(.27)
    const d = 390 * .73
    path.drag(20 + d / 2, 420, 390, 844)
    expect(current().seen).toBe(true)
    path.tick(2)
    expect(path.pose.yaw).toBeCloseTo(Math.PI / 2)
    path.drag(20 + d * 2, 420, 390, 844)
    path.release()
    expect(current().yaw).toBeCloseTo(0)
    expect(current().seen).toBe(true)
    path.enter('court')
    path.tick(2)
    expect(path.pose).toEqual(HOME)
  })

  it('keeps a continuous path, reports the crossing during a push and reverses at once', () => {
    const { path, current } = trip()
    path.press(700, 650)
    path.drag(700, 570, 1440, 900)
    path.tick(.21)
    expect(current().step).toBe('cross')
    expect(path.pose.travel).toBeCloseTo(.2)
    expect(atPass(path.pose.travel)).toBe(false)
    path.drag(700, 450, 1440, 900)
    expect(atPass(current().travel)).toBe(true)
    path.drag(700, 50, 1440, 900)
    expect(current().travel).toBe(1)
    path.drag(700, 54, 1440, 900)
    path.tick(2)
    expect(path.pose.travel).toBeCloseTo(.99)
    path.drag(700, 654, 1440, 900)
    path.release()
    expect(current().travel).toBe(0)
  })

  it('shows the answer at the side and preserves that bearing when entering', () => {
    const { path, current } = trip('trip:walk,az:-0.36')
    path.show()
    path.tick(.35)
    expect(current().seen).toBe(false)
    path.tick(1.3)
    expect(current().seen).toBe(true)
    expect(current().yaw).toBeCloseTo(-Math.PI / 2)
    path.enter('cross')
    path.tick(2)
    path.show()
    path.tick(.8)
    expect(atPass(current().travel)).toBe(true)
    path.tick(1)
    expect(current().travel).toBe(1)
    expect(current().yaw).toBeCloseTo(-Math.PI / 2)
    expect(path.moving).toBe(false)
  })
})

describe('screen area and scene budget', () => {
  it('counts only the visible fraction of the snow sky for sound', () => {
    expect(coverage(2, 2, 1, 1, 1)).toBeCloseTo(Math.PI / 4)
    expect(coverage(2, 2, 0, 0, 1)).toBeCloseTo(Math.PI / 16)
    expect(coverage(4, 4, 2, 0, 2)).toBeCloseTo(Math.PI / 8)
    expect(coverage(2, 3, .7, 1, 20)).toBe(1)
    for (const [w, h] of [[1440, 900], [390, 844], [667, 375]]) {
      let previous = 0
      for (let i = 0; i <= 200; i++) {
        const view = frame(w, h, { ...HOME, centre: 1, travel: i / 200 })
        expect(view.fraction).toBeGreaterThanOrEqual(previous - 1e-8)
        expect(view.fraction).toBeLessThanOrEqual(1)
        if (view.l >= -MOUTH.a) expect(view.fraction).toBe(1)
        previous = view.fraction
      }
      expect(frame(w, h, HOME).l).toBe(START)
      expect(frame(w, h, { ...HOME, travel: 1 }).l).toBeCloseTo(END)
    }
  })

  it('has finite, indexed geometry and fits both lensed images and the reflection', () => {
    const data = new Geometry()
    bambooChair(data)
    pomegranate(data)
    const reflection = data.indices.length / 3
    pennants(data)
    const count = data.vertices.length / STRIDE
    expect(Number.isInteger(count)).toBe(true)
    expect(data.vertices.every(Number.isFinite)).toBe(true)
    expect(data.indices.every(i => i >= 0 && i < count)).toBe(true)
    expect(data.indices.length % 3).toBe(0)
    const { g: stand, support } = standMesh()
    const flags = data.indices.length/3 - reflection
    expect(stand.vertices.every(Number.isFinite)).toBe(true)
    expect(stand.indices.every(i => i >= 0 && i < stand.vertices.length/STRIDE)).toBe(true)
    const ceiling = 3*reflection + 3*flags + (stand.indices.length+support)/3 + 2 + 40
    expect(ceiling).toBeLessThanOrEqual(600000)
  })
})

describe('throws, looking back and releasing support', () => {
  function seconds(path: Journey, n: number) {
    for(let i=0;i<Math.ceil(n*60);i++) path.tick(1/60)
  }

  it('can play all seven chapters by keyboard, including all three gestures', () => {
    const { path, current } = trip()
    const events: string[] = []
    path.onCue = (kind,weight) => events.push(kind+':'+weight)
    for (const step of ['walk','throw','cross','back','size','length','edge','close'] as const) {
      path.enter(step)
      seconds(path,2.44)
      expect(current().step).toBe(step)
      expect(path.shown).toBe(false)
      path.show()
      seconds(path,step==='close'?6:step==='throw'?3.33:2.17)
      expect(path.shown).toBe(true)
      if (step==='back') expect(path.latest?.homeAgain).toBe(true)
      if (step==='length') expect(path.pose.throat).toBeGreaterThan(2)
      if (step==='edge') {
        expect(path.pose.edge).toBeGreaterThan(.1)
        expect(path.pose.throat).toBeGreaterThan(2)
        expect(path.pose.travel).toBe(0)
      }
    }
    expect(events.filter(x=>x.startsWith('snow:'))).toHaveLength(3)
    expect(events.filter(x=>x.startsWith('cross:'))).toHaveLength(2)
    expect(events.filter(x=>x.startsWith('close:'))).toEqual(['close:0','close:0.42'])
    expect(path.moving).toBe(false)
    path.enter('court')
    seconds(path,1.8)
    expect(path.pose).toEqual(HOME)
    expect(path.share()).toEqual({})
  })

  it('accepts repeated aimed throws, round-trips positions and never reveals snow through a closed mouth', () => {
    const { path } = trip('trip:throw,az:-2.76')
    path.resize(390,844)
    path.press(88,565)
    path.tick(.25)
    path.drag(261,312,390,844)
    path.release()
    seconds(path,.38)
    for (const x of [157,281,123]) {
      path.press(x,412)
      path.release()
      seconds(path,.78)
    }
    const packed = encodeShareState(path.share())
    expect(packed).toContain('ball3:')
    expect(packed.length).toBeLessThan(600)
    const restored = trip(packed).path
    const positions = (p: Journey) => p.cast().bodies.filter(b=>!b.frost).map(b=>b.p)
    const points = positions(path)
    expect(points).toHaveLength(4)
    for (const [i,point] of positions(restored).entries()) {
      expect(Math.hypot(...point.map((x,j)=>x-points[i][j]))).toBeLessThan(.01)
    }
    restored.enter('back')
    seconds(restored,4.7)
    restored.enter('close')
    seconds(restored,2.7)
    restored.hold()
    seconds(restored,3)
    expect(restored.pose.open).toBe(1)
    restored.drop()
    seconds(restored,1.65)
    expect(restored.pose.open).toBe(0)
    const closed = frame(390,844,restored.pose)
    const visible = restored.cast().bodies.filter(b => imageOf(b,closed))
    expect(visible).toHaveLength(1)
    expect(visible[0].l).toBeLessThan(0)
    expect(restored.silent).toBe(false)
    seconds(restored,3.5)
    expect(restored.silent).toBe(true)
    expect(trip(encodeShareState(restored.share())).path.silent).toBe(true)
  })

  it('uses radial drag, two fingers, pull-down and a lateral push without crossing their axes', () => {
    const { path } = trip('trip:size')
    path.resize(390,844)
    path.press(338,442)
    path.drag(310,442,390,844)
    path.release()
    expect(path.pose.size).toBeLessThan(1)
    path.press(311,443)
    path.scale(187)
    path.scale(244)
    path.release()
    expect(path.pose.size).toBeGreaterThan(1)
    expect(path.pose.throat).toBe(MOUTH.a)
    path.enter('length')
    path.tick(2)
    path.press(193,411)
    path.drag(193,542,390,844)
    path.release()
    const pulled = path.pose.throat
    expect(pulled).toBeGreaterThan(1.9)
    path.enter('edge')
    seconds(path,2.5)
    path.press(180,360)
    path.drag(289,359,390,844)
    path.release()
    expect(path.pose.edge).toBeGreaterThan(.2)
    expect(path.pose.throat).toBe(pulled)
    const back = trip(encodeShareState(path.share())).path
    expect(back.pose.throat).toBeCloseTo(pulled,4)
    expect(back.pose.edge).toBeCloseTo(path.pose.edge,4)
  })

  it('honours a release during arrival and keeps a held opening stable', () => {
    const { path } = trip('trip:length,throat:2.1')
    path.enter('close')
    path.tick(.19)
    const before = { ...path.pose }
    path.press(140,350)
    expect(path.pose).toEqual(before)
    path.release()
    seconds(path,2.53)
    expect(path.pose.open).toBeGreaterThan(0)
    expect(path.pose.open).toBeLessThan(1)
    seconds(path,5)
    expect(path.silent).toBe(true)
    path.enter('close')
    path.tick(2)
    path.press(898,395)
    seconds(path,9)
    expect(path.pose.open).toBe(1)
    path.release()
    seconds(path,5.3)
    expect(path.silent).toBe(true)
  })

  it('does not propagate invalid links, and settles hidden movement in reduced motion', () => {
    expect(trip('trip:edge,edge:9,throat:Infinity,size:-4,ball0:x').path.pose.edge).toBe(.48)
    const { path } = trip('trip:throw')
    path.nudge(.1)
    path.tick(.05,true)
    expect(path.moving).toBe(true)
    path.enter('back')
    path.tick(.016,true)
    expect(path.moving).toBe(false)
    expect(path.latest?.homeAgain).toBe(true)
  })
})


describe('off-axis field of view', () => {
  it('mixes the clipped cone area through the turn and meets the on-axis limit', () => {
    for (const [w,h] of [[1440,900],[390,844]]) {
      const v = frame(w,h,{ ...HOME,travel:1,turn:1 })
      const estimate = turnedCoverage(w,h,v.cx,v.cy,v.f,v.r,1)
      expect(Math.abs(estimate-(1-v.fraction))).toBeLessThan(.0012)
      for (const turn of [-.946,-.86,.24,.77,.87,.952]) {
        const f = frame(w,h,{ ...HOME,travel:1,turn })
        let hits = 0
        const angle = turn*Math.PI
        for (let ix=0;ix<225;ix++) for (let iy=0;iy<225;iy++) {
          const u = (ix+.5)*w/225-f.cx, y = (iy+.5)*h/225-f.cy
          const x = u*Math.cos(angle) + f.f*Math.sin(angle)
          const z = f.f*Math.cos(angle) - u*Math.sin(angle)
          if (z < 0 && f.r*f.r*(x*x+y*y) < u*u+y*y+f.f*f.f) hits++
        }
        expect(Math.abs(f.fraction-(1-hits/(225*225)))).toBeLessThan(.0018)
      }
    }
  })
})
