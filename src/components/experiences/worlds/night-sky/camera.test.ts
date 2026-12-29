import { expect, it } from 'vitest'
import { basis, camera, grab, interpolate, project, unproject, type View } from './camera'
import { direction, dot, lightsAt, rotate, skyAt, wrap, type Vec } from './model'
import { tonight } from './tonight'

const base = { az: 359, alt: 35, x: .5, y: .5, focal: .8 }
const delta = (a: number, b: number) => Math.abs(wrap(a - b + 180) - 180)
const pixel = (v: View, x: number, y: number) => unproject(v, 1440, 900, x, y)

it('keeps the same direction under a grabbed star, including after zooming', () => {
  const start = pixel(base, 820, 440)
  for (const focal of [.66, .8, 1.5, 3.2]) {
    const zoom = { ...base, focal }
    for (const [x,y] of [[650,350],[500,420],[810,710],[1020,510]]) {
      const end = pixel(zoom,x,y)
      const next = grab(zoom,start,end)
      expect(dot(rotate(basis(base),start),rotate(basis(next),end))).toBeCloseTo(1,10)
    }
  }
})

it('does not flip at first contact, including rays beyond the zenith', () => {
  for (const alt of [7,35,60,86,89.9]) for (const focal of [.42,.8,3.2]) {
    const view = { ...base, alt, focal }
    for (const x of [10,600,720,800,1410]) for (const y of [3,137,330,450,820]) {
      const start = pixel(view,x,y), next = grab(view,start,start)
      expect(delta(next.az,view.az)).toBeLessThan(.00001)
      expect(next.alt).toBeCloseTo(view.alt,5)
    }
  }
})

it('looks at the visible pole in either hemisphere and pans across north by the short arc', () => {
  for (const lat of [31.23, -33.87]) {
    const sky = skyAt(new Date('2026-12-29T13:00Z'),lat,121.47)
    for (const portrait of [true,false]) {
      const view = camera(sky, lightsAt(sky), portrait, true)
      const p = rotate(basis(view),[0,0,1])
      expect(dot(p,sky.pole)).toBeCloseTo(Math.sign(lat),8)
      expect(p[2]).toBeGreaterThan(0)
    }
  }
  const halfway = interpolate(base,{ ...base, az: 1 },.5)
  expect(delta(halfway.az,0)).toBeLessThan(1e-6)
})

it('projects every point of a polar trail onto the same circle before refraction', () => {
  const view = { ...base, az: 0, alt: 31.23 }
  const m = basis(view)
  for (const radius of [.65,15,45]) {
    const distances = []
    for (let i=0; i<360; i+=5) {
      const world = rotate(m, direction(i,90-radius))
      const [x,y,z] = [0,3,6].map(j => dot(world,m.slice(j,j+3) as Vec))
      distances.push(Math.hypot(x,y) / (1+z))
    }
    expect(Math.max(...distances) - Math.min(...distances)).toBeLessThan(1e-12)
  }
})

it('uses the local calendar day at 21:00 on either side of 9 pm and resolves IANA aliases', () => {
  for (const hour of [0,20,21,23]) {
    const now = new Date(2026,11,29,hour,59)
    const result = tonight(now,'Asia/Shanghai')
    expect(result).toEqual({name: '上海', lat: 31.23333, lon: 121.46667, date: new Date(2026,11,29,21)})
    expect(now.getHours()).toBe(hour)
    expect(tonight(now,'Asia/Calcutta').name).toBe('加尔各答')
  }
})

it('frames the belt of Orion and the Galactic centre over the southern horizon in their seasons', () => {
  for (const [iso,ra,dec] of [['2027-01-29',84,-1],['2027-08-01',266.4,-29]] as const) {
    const sky = skyAt(new Date(iso + 'T13:00Z'),31.23333,121.46667)
    const ray = rotate(sky.rotation,direction(-ra,dec))
    for (const portrait of [true,false]) {
      const v = camera(sky,lightsAt(sky),portrait,false)
      expect(Math.abs(v.az-180)).toBeLessThan(2)
      const m = basis(v)
      const y = v.y - 2*v.focal*dot(m.slice(3,6) as Vec,ray) / (1+dot(m.slice(6,9) as Vec,ray))
      expect(y).toBeGreaterThan(.21)
      expect(y).toBeLessThan(.64)
    }
  }
})

it('keeps a near-zenith Sun and the flat horizon in a single wide frame',()=>{
  const sky=skyAt(new Date('2026-03-20T12:07:00Z'),0,0)
  const lights=lightsAt(sky)
  expect(lights.sun.alt).toBeGreaterThan(89)
  for (const aspect of [1440/900,844/390,390/844]) {
    const view=camera(sky,lights,aspect<.9,false)
    const sun=project(view,aspect,lights.sun.ray)
    expect(sun.y).toBeGreaterThan(.15)
    expect(sun.y).toBeLessThan(.56)
    const horizon=project(view,aspect,direction(view.az,0))
    expect(horizon.y).toBeCloseTo(aspect<.9?.88:.93,5)
    for(const side of [0,1]){
      const p=unproject(view,aspect,1,side*aspect,.4)
      expect(rotate(basis(view),p)[2]).toBeGreaterThan(0)
    }
  }
})
