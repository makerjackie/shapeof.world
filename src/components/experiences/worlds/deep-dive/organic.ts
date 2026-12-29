import * as T from 'three'

export type XYZ = [number,number,number]
const { sin, cos } = Math

export function sequence(seed: number) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296)
}

/** Finish a partially prepared model synchronously on a depth jump. */
export function finish<T>(model:Generator<void,T>):T {
  let step=model.next()
  while(!step.done) step=model.next()
  return step.value
}

/** Loft closed contours into one indexed mesh. Nonrepeating cross sections
 * for bone ends, ribs, pebbles and soft tissue. Each contour shares normals. */
export class Shapes {
  private pos: number[] = []
  private mat: number[] = []
  private index: number[] = []
  private rand = sequence(74351)

  loft(rows:number, sides:number, kind:number, map:(i:number,a:number,t:number) => XYZ) {
    const start = this.mat.length
    for (let j=0;j<=rows;j++) {
      for (let k=0;k<sides;k++) {
        const p = map(j,k*2*Math.PI/sides,j/rows)
        this.pos.push(...p)
        this.mat.push(kind)
        if (j === 0) continue
        const i = start+j*sides+k, next = start+j*sides+(k+1)%sides
        this.index.push(i-sides,i,next,next,next-sides,i-sides)
      }
    }
    return start
  }

  pebble([x,y,z]:XYZ,[w,h,d]:XYZ,kind:number,rough=.15,sides=9,lean=0) {
    const phase = this.rand()*32
    this.loft(Math.ceil(sides*.54),sides,kind,(_i,a,t)=>{
      const b = Math.PI*t
      const r = sin(b)*(1+rough*(.38*sin(3*a+phase+.68*t)+.19*cos(5*a-1.7*t)+this.rand()-.5))
      const dx = w*r*cos(a), dz = d*r*sin(a)
      return [x+dx*cos(lean)-dz*sin(lean),y-h*cos(b)+h*r*rough*(this.rand()-.5),z+dz*cos(lean)+dx*sin(lean)]
    })
  }

  /** The moving binormal is parallel-transported along a centre line. */
  shaft(path:XYZ[],radii:number[],kind=1,ratio=1,sides=9,sections=path.length*3,rough=.12) {
    const curve = new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
    const normal = new T.Vector3(), tangent = new T.Vector3(), binormal = new T.Vector3()
    const node = new T.Vector3()
    const offset = this.rand()*72
    return this.loft(sections,sides,kind, (j,a,t) => {
      if (a === 0) {
        curve.getPoint(t,node)
        curve.getTangent(t,tangent)
        if (j===0) normal.set(0,Math.abs(tangent.y)>.924 ? 0 : 1,Math.abs(tangent.y)>.924 ? 1 : 0)
        binormal.crossVectors(normal,tangent).normalize()
        normal.crossVectors(tangent,binormal)
      }
      const index = t*(radii.length-1), k = Math.min(radii.length-2,Math.floor(index))
      const radius = (radii[k]+(radii[k+1]-radii[k])*(index-k))*Math.min(1,j,sections-j)
      const r = radius*(1+rough*(.41*sin(3*a+t*4.1+offset)+.21*cos(a*7+t)+this.rand()-.5))
      const dn = r*cos(a), db = r*ratio*sin(a)
      return [node.x+dn*normal.x+db*binormal.x,node.y+dn*normal.y+db*binormal.y,node.z+dn*normal.z+db*binormal.z]
    })
  }

  build() {
    const g = new T.BufferGeometry().setIndex(this.index)
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('kind',new T.Float32BufferAttribute(this.mat,1))
    g.computeVertexNormals()
    return g
  }
}
