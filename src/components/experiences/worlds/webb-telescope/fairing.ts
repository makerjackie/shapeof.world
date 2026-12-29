import type * as T from 'three'
import { clamp, DEG, ease, FAIRING, SIDES, type Point, type Side } from './model'
import { finish as m, group, Parts } from './parts'

export const splitDirection = -54 * DEG
const { floor, shoulder, diameter, height } = FAIRING
const top = floor + height
const rows = 16, columns = 10
const r = diameter / 2
function profile(y: number) {
  const v = clamp((y - shoulder) / (top - shoulder))
  return r * Math.sqrt(1 - v * v * v)
}

function shell(side: Side, material: T.Material, parent: T.Object3D) {
  const b = new Parts()
  const at = (y: number, phi: number, inset = 0): Point => {
    const radius = Math.max(.001, profile(y) - inset)
    return [side * Math.sin(phi) * radius, y, Math.cos(phi) * radius]
  }
  const band = (y: number, z: number, depth: number, kind: number, start = 0, stop = Math.PI, ends = 64, taper = depth, inner = false) => {
    const flip = (side === 1) === inner
    const radial = (h: number, angle: number, d: number, v: number) => {
      const slope = y === z ? (depth - taper > 0 ? 1 : -1) : (profile(y) - profile(z) + taper - depth) / (z - y)
      const normal = (inner ? -1 : 1) / Math.hypot(1, slope)
      const n: Point = y === z ? [0, -slope, 0] : [side * Math.sin(angle) * normal, slope * normal, Math.cos(angle) * normal]
      return b.v(at(h, angle, d), n, kind, (angle - start) / (stop - start), v)
    }
    let last = 0
    for (let i = 0; i <= ends; i++) {
      const angle = start + (stop - start) * i / ends
      const k = radial(y, angle, depth, 0)
      radial(z, angle, taper, 1)
      if (i) {
        if (flip) b.face(last, last + 1, k + 1, k)
        else b.face(last, k, k + 1, last + 1)
      }
      last = k
    }
  }
  const edge = (y: number, h: number, pad: number, finish: number) => {
    band(y - h, y, -.002, finish, 0, Math.PI, 64, -pad)
    band(y, y + h, -pad, finish, 0, Math.PI, 64, -.002)
  }

  // A continuous ogive with separate skins, insulation and closure flanges.
  const levels = [floor, shoulder]
  for (let i = 1; i <= 36; i++) levels.push(shoulder + (top - shoulder) * Math.sin(Math.PI / 2 * i / 36))
  for (let i = 1; i < levels.length; i++) {
    const lo = levels[i - 1], hi = levels[i]
    band(lo, hi, 0, m.pearl, .002, Math.PI - .002)
    band(lo, hi, .082, m.carbon, 0, Math.PI, 64, .082, true)
    for (const angle of [0, Math.PI]) {
      b.quad(at(lo,angle), at(hi,angle), at(hi,angle,.082), at(lo,angle,.082), m.steel)
      if (hi > shoulder) {
        b.tube(at(lo,angle,.014), at(hi,angle,.014), .013, m.nickel, 6)
        b.tube(at(lo,angle,.063), at(hi,angle,.063), .018, m.brass, 6)
      }
    }
  }
  // Acoustic lining follows the inner wall. Separate pads and their turned
  // edges catch the sun where the joint between the halves opens.
  const padTop = top - 1.42
  for (let j = 0; j < rows; j++) {
    const lo = floor + .208 + j * (padTop - floor - .208) / rows
    const hi = lo + (padTop - floor - .208) / rows - .048
    for (let i = 0; i < columns; i++) {
      const p = .032 + i * (Math.PI - .056) / columns, q = p + (Math.PI - .056) / columns - .014
      const deep = .192 + ((i + j * 7) % 5) * .002
      const steps = hi > shoulder ? 4 : 1
      for (let k = 0; k < steps; k++) {
        const y = lo + (hi - lo) * k / steps, z = lo + (hi - lo) * (k + 1) / steps
        band(y,z,deep,m.liner,p,q,6,deep,true)
        for (const [from,to] of [[p,p-.009],[q,q+.009]]) {
          b.quad(at(y,from,deep), at(y,to,.088), at(z,to,.088), at(z,from,deep), m.enamel)
        }
      }
      band(lo-.019,lo,.088,m.enamel,p,q,6,deep,true)
      band(hi,hi+.019,deep,m.enamel,p,q,6,.088,true)
    }
  }
  for (const y of [floor+.36, floor+3.3, floor+6.6, shoulder, shoulder+3.18, top-1.08]) {
    band(y-.014,y+.014,-.002,m.nickel)
    edge(y+.035,.014,.012,m.aluminium)
  }
  band(floor, floor+.246, -.009, m.nickel)
  band(floor, floor, .197, m.dark, 0, Math.PI, 64, -.009)
  band(floor+.198,floor+.286,-.012,m.black)
  band(floor+.304,floor+.347,-.011,m.brass)
  band(shoulder-.116,shoulder-.041,-.004,m.brass)
  for (const sign of SIDES) {
    const x = side * .036, z = sign * r
    b.box([x,(floor+shoulder)/2,z-sign*.061],[.063,shoulder-floor,.118],m.nickel,.009)
    b.box([x,(floor+shoulder)/2,z-sign*.018],[.068,shoulder-floor,.023],m.aluminium,.005)
    b.tube([x,floor+.03,z-sign*.129],[x,shoulder,z-sign*.129],.026,m.brass,8)
    b.box([side*.046,(floor+shoulder)/2,z-sign*.169],[.077,shoulder-floor,.058],m.dark,.009)
    for (let i = 0; i < 49; i++) {
      const y = floor + .112 + i * .204
      b.tube([side*.015,y,z-sign*.065],[side*.002,y,z-sign*.065],.022,m.steel,6)
      if (i % 6 === 1) {
        b.box([side*.085,y,z-sign*.052],[.144,.16,.154],m.steel,.013)
        b.box([side*.087,y,z+sign*.028],[.068,.107,.013],m.dark)
        b.bolt(side*.089,y,z+sign*.034,.023,m.nickel)
      }
    }
  }
  for (let i = 0; i < 38; i++) {
    const phi = .045 + i * .0824
    b.tube(at(floor+.121,phi,-.007), at(floor+.121,phi,-.035), .021, m.steel, 6)
  }
  for (const angle of [.39, 2.46]) {
    const y = angle < 2 ? .125 : 5.463
    b.tube(at(y,angle,0), at(y,angle,-.028), .164, m.nickel, 24, .152)
    b.tube(at(y,angle,-.028), at(y,angle,-.032), .142, m.case, 24)
    b.tube(at(y,angle,-.033), at(y,angle,-.038), .049, m.dark, 18)
  }
  return b.mesh(material, 'Fairing half', parent)
}

export function fairing(parent: T.Object3D, material: T.Material) {
  const housing = group(parent, 'Ariane 5')
  housing.rotation.y = splitDirection
  const halves = SIDES.map(side => shell(side, material, housing))
  const a = new Parts()
  // Launcher interface and the top of the upper stage.
  a.tube([0,floor-7.38,0], [0,floor-.035,0], r, m.pearl, 100)
  a.tube([0,floor-.084,0], [0,floor-.02,0], r+.013, m.graphite, 100)
  a.tube([0,floor-.013,0], [0,floor+.067,0], 2.316, m.dark, 88)
  a.tube([0,floor+.067,0], [0,-1.965,0], 1.998, m.black, 72, 1.288)
  a.tube([0,-1.965,0], [0,-1.853,0], 1.318, m.nickel, 72)
  a.tube([0,-1.853,0], [0,-1.812,0], 1.329, m.trim, 72)
  for (let i = 0; i < 48; i++) {
    const ang = i * Math.PI / 24, x = Math.cos(ang), z = Math.sin(ang)
    a.tube([2.05*x,floor+.062,2.05*z], [1.308*x,-1.96,1.308*z], .024, m.nickel, 6)
    a.tube([1.288*x,-1.89,1.288*z], [1.348*x,-1.89,1.348*z], .018, m.brass, 6)
  }
  const stage = a.mesh(material, 'Launch adapter', housing)
  return (close: number, release: number) => {
    const open = 1 - close, depart = ease(0, .67, release)
    housing.visible = release < 1
    halves.forEach((part, i) => {
      const s = SIDES[i]
      part.visible = depart < 1
      part.position.set(s * (open * 2.917 + depart * 28), -depart * 7.4, 0)
      part.rotation.set(0, s * 11 * DEG * open, -s * DEG * (4.73 * open + 26 * depart))
    })
    stage.position.y = -15 * ease(.39, 1, release)
    stage.visible = release < 1
  }
}
