import * as T from 'three'
import { PI, TAU, type Workshop, type XYZ } from './workshop'

export const ink = 0x1b2e3d, iron = 0x405666, zinc = 0xa9bec8, silver = 0xd1dcdf
export const enamel = 0x4b8196, ivory = 0xe1e4dd, yellow = 0xf6a02d, orange = 0xc96725
export const blue = 0x366177, amber = 0xffc456, copper = 0xe47733
export type Mat = Parameters<Workshop['put']>[2]

const origin = new T.Vector3(), unit = new T.Vector3(1,1,1), identity = new T.Quaternion()

/** A small indexed surface builder. Profiled parts end up in the same
 * material batches as the straight pieces of steel in the workshop. */
export class Sheet {
  private positions:number[] = []
  private indices:number[] = []
  patch(columns:number, rows:number, at:(u:number,v:number)=>XYZ, flip=false) {
    const base=this.positions.length/3
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++) {
      this.positions.push(...at(i/columns,j/rows))
      if(!j || !i) continue
      const k=base+j*(columns+1)+i, a=k-columns-2, b=k-columns-1
      if(flip) this.indices.push(a,k,b,a,k-1,k)
      else this.indices.push(a,b,k,a,k,k-1)
    }
  }
  quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,flip=false) {
    this.patch(1,1,(u,v)=> v ? (u?c:d) : (u?b:a), flip)
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
  add(c:Workshop, color:number, material:Mat='paint') {
    if(this.indices.length) c.put(this.geometry(),color,material,origin,identity,unit)
  }
}

export function radial(x:number,r:number,a:number):XYZ {
  return [x,Math.sin(a)*r,Math.cos(a)*r]
}

/** Hollow, profiled jacket along the turbine axis. The section faces are
 * closed so both halves remain solid when the upper shell is lifted away. */
export function jacket(c:Workshop,a:number,b:number,ri:number,ro:number,start:number,end:number,
  color:number, mat:Mat='steel',segments=20,taper=0) {
  const sheet = new Sheet()
  const pairs:[[number,number],[number,number],[number,number],[number,number]] =
    [[a,ro],[b,ro+taper],[b,ri+taper],[a,ri]]
  for(let j=0;j<4;j++){
    const [x0,r0] = pairs[j], [x1,r1] = pairs[(j+1)%4]
    sheet.patch(1,segments,(u,v)=>radial(x0+(x1-x0)*u,r0+(r1-r0)*u,start+(end-start)*v))
  }
  if(end-start<TAU-.001) for(const angle of [start,end]) {
    sheet.quad(radial(a,ro,angle),radial(b,ro+taper,angle),radial(b,ri+taper,angle),radial(a,ri,angle),angle===start)
  }
  sheet.add(c,color,mat)
}

/** Reducer, stack or hopper on a vertical centreline. */
export function cone(c:Workshop,x:number,z:number,y0:number,y1:number,r0:number,r1:number,
  color:number, mat:Mat='paint', steps=24) {
  const part = new Sheet()
  part.patch(steps,1,(u,v)=>{
    const r = r0*(1-v)+r1*v, a = u*TAU
    return [x+Math.sin(a)*r,y0*(1-v)+y1*v,z+Math.cos(a)*r]
  })
  part.add(c,color,mat)
}

export function chute(c:Workshop,x:number,z:number,y0:number,y1:number,w0:number,d0:number,
  w1:number,d1:number,color:number,xShift=0) {
  const part = new Sheet()
  const a = [[-1,1],[1,1],[1,-1],[-1,-1]]
  const point = (i:number,u:number):XYZ=>{
    const [sx,sz] = a[i%4]
    return [x+u*xShift+sx*(w0+(w1-w0)*u)/2,y0+(y1-y0)*u,z+sz*(d0+(d1-d0)*u)/2]
  }
  for(let i=0;i<4;i++) {
    part.quad(point(i,0),point(i+1,0),point(i+1,1),point(i,1))
    part.quad(point(i,1),point(i+1,1),point(i+1,0),point(i,0))
    c.rod(point(i,0),point(i,1),.055,zinc,'steel',6)
    c.rod(point(i,1),point(i+1,1),.067,silver,'steel',7)
  }
  part.add(c,color)
}

export function ladder(c:Workshop,x:number,y0:number,y1:number,z:number) {
  for (const s of [-1,1]) c.rod([x+s*.315,y0,z],[x+s*.315,y1+.37,z],.035,yellow,'paint',6)
  for (let y=y0+.27;y<y1;y+=.331) c.box(x,y,z,.645,.047,.047,zinc,'steel')
}

export function chevrons(c:Workshop,x:number,y:number,z:number,width:number) {
  c.box(x,y,z,width,.265,.066,0xf2af29)
  for(let i=-width/2+.15;i<width/2-.06;i+=.396) c.box(x+i,y,z+.041,.18,.296,.026,0x303941,'paint',-PI*.17)
}

/** Tight occlusion at each sole plate, with wider penumbrae below the
 * machinery. One instanced draw per assembly includes its raised supports. */
type Contact=[x:number,z:number,width:number,depth:number,y?:number,opacity?:number]
export function shadows(parent:T.Group, areas:Contact[], y:number) {
  const geometry = new T.PlaneGeometry()
  geometry.setAttribute('shadeStrength',new T.InstancedBufferAttribute(
    Float32Array.from(areas,a=>a[5]??.56),1))
  const material = new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 uv0;
      attribute float shadeStrength;
      varying float opacity0;
      void main(){
        uv0 = position.xy*2.;
        opacity0=shadeStrength;
        gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 uv0;
      varying float opacity0;
      void main(){
        vec2 d=uv0*uv0;
        float r2=sqrt(dot(d,d));
        float core=.56*(1.-smoothstep(.049,.941,r2))+.44*(1.-smoothstep(.46,.986,r2));
        gl_FragColor=vec4(.005,.011,.019,opacity0*core);
        #include <colorspace_fragment>
      }`,
  })
  const shade = new T.InstancedMesh(geometry,material,areas.length)
  const m=new T.Matrix4(), s=new T.Vector3()
  areas.forEach(([x,z,w,d,h=y],i)=>{
    m.makeRotationX(-PI/2).scale(s.set(w,d,1)).setPosition(x,h+.008,z)
    shade.setMatrixAt(i,m)
  })
  shade.name='Equipment contact shadows'
  parent.add(shade)
}


/** A few angular bundles, softer tied sacks and crumpled packages. A given
 * seed stays fixed across the ram stroke. No pieces are culled by compression. */
export function loads(c:Workshop,random:()=>number,at:XYZ,columns:number,rows:number,
  layers:number,sx:number,sy:number,sz:number,rough=false) {
  const tints=[0x414e58,0x293942,0x726353,0xb9b6a7,0x456c70,0x646d59,0xaf7e4d]
  const sheets=tints.map(()=>new Sheet())
  const folds=new Sheet(), rotation=new T.Euler(), atPoint=new T.Vector3()
  const shape=[0,.813,.99,.958,.603,.097,.258,.032]
  const height=[-1,-.75,-.236,.178,.554,.743,.913,1.085]
  for(let i=0;i<columns;i++) for(let j=0;j<rows;j++) for(let k=0;k<layers;k++){
    const x = at[0]+(i-(columns-1)/2+(random()-.5)*.22)*sx
    const z = at[2]+(j-(rows-1)/2+(random()-.5)*.28)*sz
    const y = at[1]+sy*(k+.47 + (rough ? .38 : .15)*(random()-.5))
    const rx=sx*(.44+.21*random()),ry=sy*(.41+random()*.247),rz=sz*(.51+.162*random())
    const shade = Math.floor(random()**1.52*tints.length)
    const phase = random()*TAU
    const exposed = k===layers-1 || (!rough && j===rows-1)
    if(random()>.762){
      const az=random()-.5, ax=random()-.5, ay=random()-.5
      const w=rx*1.676,h=ry*1.599,d=rz*1.526
      c.box(x,y,z,w,h,d,shade%3===0?0x9c7755:tints[shade],'wall',az,ax,ay)
      if(exposed){
        rotation.set(ax,ay,az)
        const at=(u:number,v:number,t:number):XYZ=>{
          atPoint.set(w*u,h*v,d*t).applyEuler(rotation)
          return [x+atPoint.x,y+atPoint.y,z+atPoint.z]
        }
        folds.quad(at(-.049,.512,.507),at(.049,.512,.507),at(.049,.512,-.507),at(-.049,.512,-.507))
        folds.quad(at(-.049,.202,.512),at(.049,.202,.512),at(.049,.512,.512),at(-.049,.512,.512))
      }
    } else {
      const sheet=sheets[shade]
      const profile = exposed?shape:[0,1,.876,.057]
      sheet.patch(exposed?9:6,profile.length-1,(u,v)=>{
        const a=u*TAU, n=Math.round(v*(profile.length-1))
        const r = profile[n]*(1+.146*Math.sin(phase+3*a)+.097*Math.sin(a*4-v*4.74+phase))
        const up = exposed ? height[n] : 2*v-1
        return [x+rx*r*Math.sin(a)+.167*sx*v*Math.cos(phase),
          y+ry*(up+.11*r*Math.cos(phase+a*3)),z+rz*r*Math.cos(a)+.103*sz*v*Math.sin(phase)]
      })
    }
  }
  sheets.forEach((sheet,i)=>sheet.add(c,tints[i],'wall'))
  folds.add(c,0xc5ad7c,'wall')
}
