import { describe, expect, it } from 'vitest'
import { hand, imageOf, Shot, type Cast } from './balls'
import { BALL, fromLocal, GRAVITY, launch, rolling } from './flight'
import { GROUND, sub, type V } from './geometry'
import { between, END, MOUTH, radius, START, trace } from './model'
import { frame, HOME } from './projection'

const palm = hand(1440,900)
const distance = (a: V,b: V) => Math.hypot(...sub(a,b))
const prepare = (x: number, y: number) => launch(palm,x,y,0,2.74)

describe('a freely moving ball', () => {
  it('keeps the spatial speed and angular momentum of James et al. A.7 on either side', () => {
    for (const x of [-1,-.51,0,.45,1]) {
      const { path } = prepare(x,.41)
      const b = path.impact
      expect(b).toBeLessThan(MOUTH.rho)
      for (let i=0;i<=100;i++) {
        const t = path.duration*i/100
        const q = path.at(t)
        const r = radius(q.l)
        expect(Math.hypot(...q.p)).toBeCloseTo(r,7)
        expect(Math.abs(q.radial**2 + (b/r)**2 - 1)).toBeLessThan(.000019)
        if (i > 0 && i < 100) {
          const rate = (path.at(t+.001).angle-path.at(t-.001).angle)/.002
          expect(Math.abs(rate*r*r/path.velocity-b)).toBeLessThan(.00013)
        }
      }
      const start = path.at(0), end = path.exit
      // Independent quadrature of the same spatial path. Subtract the
      // remaining sky tail at the exit to obtain a finite endpoint.
      const incoming = trace(start.l, Math.asin(b/radius(start.l)))
      const tail = trace(end.l, Math.asin(b/radius(end.l)))
      expect(Math.abs(end.angle-(incoming.phi-tail.phi))).toBeLessThan(.000012)
      expect(distance(start.p,palm)).toBeLessThan(1e-7)
    }
  })

  it('crosses the throat continuously in both directions, including its finite image', () => {
    const { path, landing } = prepare(.85,.3)
    const destination: V = [-2.24,GROUND+BALL,-1.81]
    const reverse = rolling(landing.rest,destination,4.2).arc
    expect(distance(reverse.exit.p,destination)).toBeLessThan(.00008)
    const view = frame(1440,900,{ ...HOME,pitch:1 })
    for (const flight of [path,reverse]) {
      const t = flight.crossing, before = flight.at(t-1e-6), after = flight.at(t+1e-6)
      expect(before.l*after.l).toBeLessThan(0)
      expect(distance(before.p,after.p)).toBeLessThan(.00001)
      expect(distance(before.speed,after.speed)).toBeLessThan(.00005)
      const shared = { radius: BALL, spin: 0, frost: false, opacity: 1, compression: 0 }
      const a = imageOf({ ...shared,...before },view)!, b = imageOf({ ...shared,...after },view)!
      expect(Math.hypot(a.x-b.x,a.y-b.y,a.radius-b.radius)).toBeLessThan(.026)
    }
    for (const [a,b] of [[START,-.1],[START,END],[.13,END]]) {
      for (const beta of [.02,.331,.89,1.66,2.84]) {
        expect(between(a,b,beta).impact).toBeCloseTo(between(b,a,beta).impact,6)
      }
    }
  })

  it('foreshortens a ball on the snow when the primary image grazes the rim', () => {
    // Independent finite differences of the lensed image in both directions.
    for (const [eye,target,beta] of [[START,.63,.5],[START,END,.46],[END,3.28,2.85]]) {
      const impact = (angle: number) => between(eye,target,angle).impact
      const reference = Math.abs(impact(beta+.004)-impact(beta-.004))/.008
      expect(between(eye,target,beta).derivative).toBeCloseTo(reference,3)
    }
    const shot = new Shot({ x:.403, y:.274, speed:3.115, hand:[-.074,-.253,radius(START)-1.16], angle:.126 })
    shot.advance(9,false)
    const cast: Cast = { bodies:[], snow:[], wet:[] }
    shot.put(cast)
    const view = frame(390,844,{ ...HOME, yaw:-2.76, centre:1, turn:1, travel:1 })
    const ball = imageOf(cast.bodies[0],view)!
    const clearance = Math.hypot(ball.x-view.cx,ball.y-view.cy) - view.aperture
    expect(ball.anisotropy).toBeGreaterThan(.84)
    expect(clearance).toBeGreaterThan(ball.radius*(1-ball.anisotropy))
    expect(clearance).toBeLessThan(ball.radius)
  })

  it('changes the landing place with the aim and rotates the entire trajectory with the thrower', () => {
    const left = prepare(-.83,.1), right = prepare(.83,.1)
    expect(left.landing.rest[0]).toBeLessThan(-.9)
    expect(right.landing.rest[0]).toBeGreaterThan(.9)
    const high = prepare(.83,.63), low = prepare(.83,-.82)
    expect(distance(high.landing.rest,low.landing.rest)).toBeGreaterThan(.54)
    const yaw = 1.62
    const around = launch(palm,.83,.1,yaw,2.74)
    expect(distance(around.landing.rest,fromLocal(right.landing.rest,yaw))).toBeLessThan(.0001)
    expect(around.path.impact).toBeCloseTo(right.path.impact,6)
  })

  it('lands under local gravity, leaves the snow twice and comes to rest', () => {
    for (const x of [-1,0,1]) for (const y of [-1,0,1]) {
      const { landing, path } = prepare(x,y)
      const [first,second,third] = landing.hops
      expect(distance(path.exit.p, landing.at(0).p)).toBeLessThan(1e-8)
      expect(landing.hops).toHaveLength(3)
      expect(first.impact).toBeGreaterThan(second.impact)
      expect(second.impact).toBeGreaterThan(third.impact)
      for (const h of landing.hops) {
        const t = h.end - h.t
        expect(h.p[1]+h.v[1]*t-.5*GRAVITY*t*t).toBeCloseTo(GROUND+BALL,8)
        expect(landing.at(h.end).compression).toBeGreaterThan(.025)
      }
      for (const h of [second,third]) {
        expect(landing.at((h.t+h.end)/2).p[1]).toBeGreaterThan(GROUND+BALL+.034)
      }
      expect(landing.at(20).p).toEqual(landing.rest)
    }
  })

  it('keeps both finite balls visible until melting leaves only a wet mark', () => {
    for (const [w,h] of [[1440,900],[390,844],[667,375]]) {
      const view = frame(w,h,{ ...HOME,pitch:1 })
      for (const x of [-1,.46,1]) {
        const shot = new Shot({ x,y:.3,speed:2.74,angle:view.angle,hand:hand(w,h) })
        const inspect = () => {
          const cast: Cast = { bodies:[], snow:[], wet:[] }
          shot.put(cast)
          return cast
        }
        let visible = false
        for (let k=0;k<110;k++) {
          const cast = inspect()
          const red = imageOf(cast.bodies[0],view)!
          expect(red.radius).toBeGreaterThan(2)
          expect(red.x).toBeGreaterThan(red.radius)
          expect(red.x+red.radius).toBeLessThan(w)
          const ice = cast.bodies[1]
          if (ice && ice.radius>.045) {
            const disc = imageOf(ice,view)!
            visible = true
            expect(disc.x+disc.radius).toBeLessThan(w)
          }
          shot.advance(.069,false)
        }
        shot.advance(2,false)
        expect(visible).toBe(true)
        const melted = inspect()
        expect(melted.bodies).toHaveLength(1)
        expect(melted.wet[2]).toBeCloseTo(.244)
        expect(melted.snow.filter((n,i)=>i%4===2 && n>0)).toHaveLength(3)
      }
    }
  })
})
