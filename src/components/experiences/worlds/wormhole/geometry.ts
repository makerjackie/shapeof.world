// The close objects are built in metres once on the client. They remain
// separate from the panoramic scenery so their silhouettes have parallax.
export type V = [number, number, number]
export type RGB = V
export const GROUND = -1.33
export const tau = Math.PI * 2
export const add = (a: V, b: V): V => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub = (a: V, b: V): V => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul = (a: V, k: number): V => [a[0]*k,a[1]*k,a[2]*k]
export const cross = (a: V,b: V): V => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
export const unit = (v: V) => mul(v, 1 / (Math.hypot(...v) || 1))
export const mix = (a: V, b: V, k: number) => add(a, mul(sub(b,a), k))

export function random(seed: number) {
  return (lo = 0, hi = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return lo + (hi - lo) * (seed / 4294967296)
  }
}

export const STRIDE = 12
export const CANE = 1, BARK = 2, LEAF = 3, PEEL = 4, ROCK = 5, POLE = 6, FABRIC = 7

export class Geometry {
  vertices: number[] = []
  indices: number[] = []

  vertex(p: V, n: V, color: RGB, kind: number, u = 0, v = 0) {
    const i = this.vertices.length / STRIDE
    this.vertices.push(...p, ...n, ...color, kind, u, v)
    return i
  }

  quad(a: number,b: number,c: number,d: number) {
    this.indices.push(a,b,c,a,c,d)
  }

  tube(path: V[], radii: number[], tint: RGB, kind: number, sides: number, irregular = 0) {
    // Parallel transport of the local section prevents twists along a cane.
    const start = this.vertices.length / STRIDE
    const axis = unit(sub(path[1],path[0]))
    let side = Math.abs(axis[0]) < .76 ? [1,0,0] as V : [0,0,1] as V
    let distance = 0
    for (let i = 0; i < path.length; i++) {
      const p = path[i], r = radii[i]
      const tangent = unit(sub(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]))
      const up = unit(cross(tangent,side))
      side = cross(up,tangent)
      if (i) distance += Math.hypot(...sub(path[i-1],p))
      const base = start + i * sides
      for (let j = 0; j < sides; j++) {
        const a = j*tau/sides
        const n = add(mul(side,Math.cos(a)),mul(up,Math.sin(a)))
        const rib = 1 + irregular*(.6*Math.cos(a*5+.26*i)+.4*Math.sin(a*3-.47*i))
        const v = add(p,mul(n,r*rib))
        this.vertex(v,n,mul(tint,rib),kind,j/sides,distance)
        if (i) {
          const next = base+(j+1)%sides
          this.quad(base+j-sides,next-sides,next,base+j)
        }
      }
    }
    if (kind === CANE || kind === POLE) {
      for (const end of [0,path.length-1]) {
        const a = start+end*sides
        const n = unit(sub(path[end],path[end ? end-1 : 1]))
        const mid = this.vertex(path[end],n,mul(tint,.48),kind)
        for (let j=0;j<sides;j++) this.indices.push(mid,a+j,a+(j+1)%sides)
      }
    }
  }

  ellipsoid(center: V, scale: V, color: RGB, kind: number, n: number) {
    const levels = Math.ceil(n*.67)
    const start = this.vertices.length / STRIDE
    for (let i=0;i<=levels;i++) {
      const t = Math.PI*(i/levels-.5), c = Math.cos(t), s = Math.sin(t)
      for (let j=0;j<n;j++) {
        const a = tau*j/n
        const normal: V = [Math.cos(a)*c,s,Math.sin(a)*c]
        const amount = 1+.023*Math.sin(a*7)
        const p = add(center,mul([scale[0]*normal[0],scale[1]*normal[1],scale[2]*normal[2]],amount))
        this.vertex(p,normal,mul(color,amount),kind,j/n,i/levels)
        if (i) {
          const l = start+i*n+j, r = start+i*n+(j+1)%n
          this.quad(l-n,l,r,r-n)
        }
      }
    }
  }
}
