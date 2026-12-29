import { describe, expect, it } from 'vitest'
import {
  arrayPose, EVENTS, flight, hexRadius, hinge, mirrorLayout, OPTICS, pitch, primary, SIDES, SOLAR, tripod,
  wingAngle, type Point,
} from './model'

const distance = (a: Point, b: Point) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2])

describe('Flight log and scrubbing', () => {
  it('follows the actual launch-relative dates, including the wait before tensioning', () => {
    expect(EVENTS.map(([key, , ,day]) => key+'@'+day)).toEqual([
      'solar@0', 'antenna@1', 'forward@3', 'aft@3', 'tower@4', 'flap@5', 'covers@5',
      'portBoom@6', 'starboardBoom@6', 'layer1@9', 'layer2@9', 'layer3@9', 'layer4@10', 'layer5@10',
      'tripod@11', 'radiator@12', 'portWing@13', 'starboardWing@14',
    ])
    expect(flight(-1)).toEqual(flight(0))
    expect(flight(2)).toEqual(flight(1))
    expect(flight(1).lift).toBeCloseTo(48*.0254,2)
  })

  it('finishes each actuator before starting the next, in both directions', () => {
    let last = 0
    for (const [i,[key,a,b,day]] of EVENTS.entries()) {
      expect(a).toBe(last)
      expect(flight(a)[key]).toBe(0)
      expect(flight(b)[key]).toBe(1)
      const pose = flight((a+b)/2)
      expect(pose.day).toBe(day)
      EVENTS.forEach(([part],j) => expect(pose[part]).toBeCloseTo(j<i ? 1 : j===i ? .5 : 0,10))
      last=b
    }
    expect(last).toBe(1)
    const times = Array.from({length:161},(_,i) => i/160)
    expect(times.map(flight)).toEqual(times.reverse().map(flight).reverse())
  })
})

describe('Off-axis mirror and four-bar linkage', () => {
  it('places 18 different curved segments around the empty centre with two three-segment wings', () => {
    const segments = mirrorLayout()
    expect(segments).toHaveLength(18)
    expect(segments.some(({x,y}) => x===0 && y===0)).toBe(false)
    for (const s of SIDES) expect(segments.filter(o => o.wing===s)).toHaveLength(3)
    expect(hexRadius*Math.sqrt(3)).toBeCloseTo(1.32,10)
    for (const a of segments) {
      const nearest = Math.min(...segments.filter(b => a!==b).map(b => Math.hypot(a.x-b.x,a.y-b.y)))
      expect(nearest-OPTICS.flat).toBeCloseTo(.007,10)
      const [x,y,z] = primary(a.x,a.y)
      expect(x*x+y*y+(1+OPTICS.conic)*z*z).toBeCloseTo(2*OPTICS.radius*z,9)
    }
    const height = primary(0,2*pitch+OPTICS.flat/2)[1]*2
    expect(Math.abs(height-6.575)).toBeLessThan(.012)
  })

  it('swings the two wings about parallel vertical pins and closes the port wing first', () => {
    for (const side of SIDES) {
      expect(wingAngle(side,flight(0))).toBe(side*hinge.sweep)
      expect(Math.abs(wingAngle(side,flight(1)))).toBe(0)
    }
    const first = flight(EVENTS.at(-2)![2])
    expect(wingAngle(1,first)).toBe(0)
    expect(wingAngle(-1,first)).toBe(-hinge.sweep)
  })

  it('keeps both lower legs, both upper links and the mirror cell rigid throughout the arc', () => {
    const lengths = (s: ReturnType<typeof tripod>) => [
      distance(s.crown,s.knee),distance(s.knee,s.joint),distance(s.joint,s.centre),
      distance(s.left.base,s.left.head),distance(s.right.base,s.right.head),
      distance(s.rods[0],s.rods[1]),distance(s.rods[2],s.rods[3]),
    ]
    const open = tripod(1), known = lengths(open)
    let previous = tripod(0)
    for (let i=0; i<=200; i++) {
      const pose = tripod(i/200)
      lengths(pose).forEach((x,j) => expect(x).toBeCloseTo(known[j],9))
      expect(pose.angle+1e-10).toBeGreaterThan(previous.angle)
      expect(distance(pose.knee,previous.knee)).toBeLessThan(.09)
      expect(distance(pose.centre,previous.centre)).toBeLessThan(.085)
      previous=pose
    }
    expect(open.centre[1]).toBeCloseTo(0,10)
    expect(open.centre[2]).toBeCloseTo(7.169,10)
    expect(OPTICS.secondary).toBe(.738)
    expect(known[0]+known[1]).toBeCloseTo(distance(open.crown, open.joint),9)
  })
})

describe('Solar array', () => {
  it('opens five 1.2 m panels with coincident pins and no panel overlap', () => {
    expect(SOLAR.length*SOLAR.width).toBeCloseTo(12.9)
    const l = SOLAR.length/SOLAR.panels/2
    type Panel = ReturnType<typeof arrayPose>[number]
    const hingePoint = ({y,z,angle,pin}: Panel, end: number): Point => [
      0, y+end*(l*Math.sin(angle)-pin*Math.cos(angle)), z-end*(l*Math.cos(angle)+pin*Math.sin(angle)),
    ]
    const projection = (p: Panel, angle: number) => .025*Math.abs(Math.cos(angle-p.angle)) + (l-.022)*Math.abs(Math.sin(angle-p.angle))
    let least = Infinity
    for (let i=0;i<=120;i++) {
      const panels = arrayPose(i/120)
      expect(panels).toHaveLength(5)
      panels.forEach((p,k) => {
        if (k) expect(distance(hingePoint(panels[k-1],1),hingePoint(p,-1))).toBeLessThan(1e-10)
        for (const q of panels.slice(k+1)) {
          const axes = [p.angle,p.angle+Math.PI/2,q.angle,q.angle+Math.PI/2]
          const gaps = axes.map(a => Math.abs((p.y-q.y)*Math.cos(a)+(p.z-q.z)*Math.sin(a))-projection(p,a)-projection(q,a))
          least = Math.min(least,Math.max(...gaps))
        }
      })
    }
    expect(least).toBeGreaterThan(0)
    const [a,,,,b] = arrayPose(1)
    expect(Math.hypot(a.y-b.y,a.z-b.z)+2*l).toBeCloseTo(6,10)
  })
})
