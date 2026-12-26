import * as THREE from 'three'

export type Point = [number, number, number]
export type Pair = [number, number]
export type Face = -1 | 1
export const sides = [-1, 1] as const
export const { PI, sin, cos, sqrt, abs, atan2 } = Math
export const TAU = 2 * PI
export const lerp = (a: number, b: number, f: number) => a + (b - a) * f
export const mix = (a: Point, b: Point, f: number): Point => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]
export const sum = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Point, f: number): Point => [a[0] * f, a[1] * f, a[2] * f]
export const cross = (a: Point, b: Point): Point => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]
export const unit = (a: Point) => scale(a, 1 / (Math.hypot(...a) || 1))

const colours = new Map<number, THREE.Color>()
function ink(hex: number) {
  let c = colours.get(hex)
  if (!c) {
    c = new THREE.Color(hex)
    colours.set(hex, c)
  }
  return c
}

/** One indexed mesh per finish or joint. Curved grids share vertices, box faces keep a crease. */
export class Skin {
  pos: number[] = []
  rgb: number[] = []
  uv: number[] = []
  faces: number[] = []
  private normals: number[] = []

  vertex(p: Point, colour: number, tex?: Pair, n?: Point) {
    const c = ink(colour)
    const i = this.pos.length / 3
    this.pos.push(...p)
    this.rgb.push(c.r, c.g, c.b)
    if (tex) {
      while(this.uv.length < 2*i) this.uv.push(0, 0)
      this.uv.push(...tex)
    }
    if (n) this.normals.push(i, ...n)
    return i
  }

  quad(a: number, b: number, c: number, d: number, reverse = false) {
    if (reverse) this.faces.push(a, d, c, a, c, b)
    else this.faces.push(a, b, c, a, c, d)
  }

  patch(nu: number, nv: number, colour: number, p: (u: number, v: number) => Point, reverse = false, tex?: (u:number,v:number)=>Pair) {
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i/nu, v = j/nv
        const k = this.vertex(p(u,v), colour, tex?.(u,v))
        if (i && j) this.quad(k-nu-2, k-nu-1, k, k-1, reverse)
      }
    }
  }

  panel(a: Point, b: Point, c: Point, d: Point, colour: number) {
    this.quad(this.vertex(a,colour), this.vertex(b,colour), this.vertex(c,colour), this.vertex(d,colour))
  }

  block(center: Point, size: Point, colour: number, tilt = 0) {
    const [x, y, z] = scale(size, 0.5)
    const dx: Point = [x*cos(tilt), x*sin(tilt), 0]
    const dy: Point = [-y*sin(tilt), y*cos(tilt), 0]
    const dz: Point = [0, 0, z]
    const wall = (out: Point, u: Point, v: Point) => {
      const o = sum(center,out)
      this.panel(sub(sub(o,u),v), sub(sum(o,u),v), sum(sum(o,u),v), sum(sub(o,u),v), colour)
    }
    for (const s of sides) {
      wall(scale(dz,s), scale(dx,s), dy)
      wall(scale(dx,s), scale(dy,s), dz)
      wall(scale(dy,s), scale(dz,s), dx)
    }
  }

  /** A turned part, listed from back to front as [distance along axle, radius]. */
  lathe(o: Point, axis: Point, profile: Pair[], colour: number, segments = 20) {
    const a = unit(axis)
    const u = unit(cross(abs(a[1]) < .98 ? [0,1,0] : [1,0,0], a))
    const v = cross(a,u)
    const first = this.pos.length/3
    for (let j=0; j<profile.length; j++) {
      const [l, r] = profile[j]
      const centre = sum(o, scale(a,l))
      for (let i=0; i<segments; i++) {
        const t = i*TAU/segments
        const p = sum(centre, sum(scale(u, r*cos(t)),scale(v, r*sin(t))))
        const k = this.vertex(p,colour)
        if (j) {
          const next = i+1 === segments ? first + j*segments : k+1
          this.quad(k-segments, next-segments, next, k)
        }
      }
    }
  }

  rod(a: Point, b: Point, radius: number, colour: number, segments = 6, cap = false) {
    const axis = sub(b,a)
    const h = Math.hypot(...axis)
    if (h < 1e-6) return
    this.lathe(a, axis, cap ? [[0,0],[0,radius],[h,radius],[h,0]] : [[0,radius],[h,radius]], colour,segments)
  }

  ball(center: Point, radius: Point, colour: number, segments = 12, levels = 7) {
    this.patch(segments, levels, colour, (u,v)=>{
      const angle = (v-.5)*PI
      return sum(center, [radius[0]*cos(angle)*sin(u*TAU), radius[1]*sin(angle), radius[2]*cos(angle)*cos(u*TAU)])
    })
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos,3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb,3))
    if(this.uv.length) {
      while(this.uv.length < this.pos.length*2/3) this.uv.push(0,0)
      g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2))
    }
    g.setIndex(this.faces)
    g.computeVertexNormals()
    const n = g.getAttribute('normal')
    for (let j=0; j<this.normals.length; j+=4) n.setXYZ(this.normals[j],this.normals[j+1],this.normals[j+2],this.normals[j+3])
    return g
  }

  finish(parent: THREE.Object3D, material: THREE.Material, name: string, shadow = true) {
    const m = new THREE.Mesh(this.geometry(), material)
    m.name = name
    m.receiveShadow = true
    m.castShadow = shadow
    parent.add(m)
    return m
  }
}

// X longitudinal, Y up, Z to starboard. Dimensions in metres. These stations are the
// original loft of our fictional narrow-body, not production airframe geometry.
export const LENGTH = 37.6
export const HALF = LENGTH / 2
export const DECK = 3.45
export const CY = 3.54
export const RY = 2.05
export const RZ = 1.975
export const ARC = PI * RZ
export const rad = (y: number) => Math.asin((y-CY)/RY)

// [station, keel, crown, half-breadth]
export const frames: [number,number,number,number][] = [
  [-18.80, 4.13, 4.51, .187], [-18.6,4.075,4.575,.247], [-17.45,3.74,4.92,.582],
  [-15.8,3.165,5.16,.986], [-14.4,2.55,5.33,1.38], [-13.2,2.025,5.49,1.68],
  [-12.05,1.662,5.55,1.885], [-11.22,1.536,5.58,1.946], [-10.05,CY-RY,CY+RY,RZ],
  [12.60,CY-RY,CY+RY,RZ], [13.7,1.53,5.567,1.944], [14.58,1.606,5.51,1.864],
  [15.18,1.694,5.379,1.769], [15.60,1.761,5.208,1.679], [15.94,1.836,5.003,1.59],
  [16.25,1.923,4.79,1.485], [16.78,2.061,4.274,1.312], [16.94,2.116,4.213,1.254],
  [17.49,2.294,4.106,1.132], [17.99,2.488,3.969,.952], [18.35,2.669,3.803,.743],
  [18.583,2.811,3.655,.535], [18.732,3.006,3.483,.318], [18.783,3.122,3.372,.171],
  [18.8,3.247,3.249,.001],
]

// A frame is evaluated at many azimuths, but its breadth and height never
// vary between the panes, hatch edges and shell vertices at a given station.
const barrel = [CY,RY,RZ]
const stationCache = new Map<number,number[]>()
function frameAt(x: number) {
  if (x >= -10.05 && x <= 12.60) return barrel
  const frame=stationCache.get(x)
  if(frame) return frame
  const i = Math.max(1,frames.findIndex(k=>k[0]>=x))
  const a = frames[i-1], b = frames[i]
  const t = (x-a[0])/(b[0]-a[0])
  // Monotone cubic segments avoid dimples at the cylinder / tail-cone join.
  const f = (p: number) => {
    const slope = (u: number, v: number) => (frames[v][p]-frames[u][p])/(frames[v][0]-frames[u][0])
    const middle = (u: number) => {
      if (u === 0 || u === frames.length-1) return slope(i-1,i)
      const l = slope(u-1,u), r = slope(u,u+1)
      return l*r > 0 ? 2*l*r/(l+r) : 0
    }
    return lerp(a[p], b[p], t*t*(3-2*t)) + (b[0]-a[0])*t*(1-t)*((1-t)*middle(i-1)-t*middle(i))
  }
  const keel = f(1), crown = f(2)
  const shape=[(keel+crown)*.5,(crown-keel)*.5,f(3)]
  stationCache.set(x,shape)
  return shape
}

export function hull(x: number, t: number, s: Face, offset = 0): Point {
  const [y,h,b] = frameAt(Math.max(-HALF, Math.min(HALF, x)))
  return [x, y+(h+offset)*sin(t), s*(b+offset)*cos(t)]
}

export function normalAt(x: number,t: number,s: Face): Point {
  if(x>=-10.05 && x<=12.60) return unit([0,RZ*sin(t),s*RY*cos(t)])
  const dx = sub(hull(x+.002,t,s), hull(x-.002,t,s))
  const dt = sub(hull(x,t+.002,s), hull(x,t-.002,s))
  return scale(unit(cross(dx,dt)),s)
}

/** Outboard rise at full visual wing load. Keeps the inboard engine pylons rigid. */
export const wingRise = (span:number) => .46*Math.max(0,(Math.abs(span)-6.27)/11.63)**2

export type Hatch = { x: number; y: number; width: number; height: number; side: Face; cargo: boolean }
export const hatches: Hatch[] = [
  { x: 13.76, y: DECK, width: .81, height: 1.85, side: -1, cargo: false },
  { x: 13.76, y: DECK, width: .81, height: 1.85, side: 1, cargo: false },
  { x: -10.73, y: DECK, width: .81, height: 1.85, side: 1, cargo: false },
  { x: 10.64, y: 1.86, width: 1.82, height: 1.24, side: 1, cargo: true },
  { x: -3.89, y: 1.93, width: 1.82, height: 1.24, side: 1, cargo: true },
]
