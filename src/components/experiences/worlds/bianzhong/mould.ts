import * as T from 'three'
import { soft } from './camera'
import fragmentShader from './clay.frag.glsl?raw'

const pieces = 126
const front = new T.Vector3(.443,0,.897)
const across = new T.Vector3(front.z,0,-front.x)
const noise = (i: number) => .5+.5*Math.sin(i*157.63+1.74)

/** A packed, indexed mesh. The vertex buffer reserved for the mode pair
 * on the metal carries each piece's hinge and path on the clay. */
function parting(g: T.BufferGeometry) {
  const p=g.getAttribute('position'), material=g.getAttribute('finish')
  const motion=g.getAttribute('bend'), pivot=g.getAttribute('circle')
  const bounds=Array.from({length:pieces},()=>new T.Box3())
  const v=new T.Vector3()
  for (let i=0;i<p.count;i++) {
    bounds[material.getX(i)-16].expandByPoint(v.fromBufferAttribute(p,i))
  }
  const paths = bounds.map((box,i)=>{
    const c=box.getCenter(new T.Vector3())
    const x=c.dot(across), z=c.dot(front)
    const sign=Math.sign(x), height=c.y-.56, scatter=noise(i)
    const mould=i<120, insert=mould && box.getSize(v).y<.127
    const dir = c.clone().setY(0).normalize()
    let delay = .23+.27*noise(i+12)+.17*height
    dir.multiplyScalar(.36+.35*scatter)
    dir.y = height*.56+(noise(i+17)-.5)*.41
    if (z>-.04) {
      // The nearer pieces must open a clear line of sight to the casting.
      const reach = sign<0 ? 2.34+1.13*scatter : .72+.78*scatter+.3*noise(i+4)
      dir.addScaledVector(across,sign*reach)
      dir.addScaledVector(front,.19+.38*scatter)
      dir.y += (noise(i+7)-.5)*.66
    } else dir.addScaledVector(across,sign*(.236+.176*scatter))
    if (insert) { delay = .147*scatter; dir.multiplyScalar(1.24) }
    if (!mould) {
      delay = .19+.29*scatter
      dir.copy(across).multiplyScalar((i%2 ? -2.77 : 1.51)*(.9+.31*scatter))
      dir.y = .286+.36*scatter
      dir.addScaledVector(front,scatter-.32)
    }
    if (i===124) { delay = .823; dir.set(0,1.49,0) }
    if (i===125) { delay = 1.26; dir.set(0,-2.61,0) }
    return { c,dir,delay }
  })
  for (let i=0;i<p.count;i++) {
    const {c,dir,delay} = paths[material.getX(i)-16]
    motion.setXYZW(i,dir.x,dir.y,dir.z,delay)
    pivot.setXYZ(i,c.x,c.y,c.z)
  }
}

export class Mould {
  readonly mesh: T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly age = {value:0}
  private readonly withdraw = {value:0}
  private opened: number | null = null
  private release = 0
  private closing = 0
  private readonly eye = {value:new T.Vector3()}
  constructor(mould: T.BufferGeometry,relief: T.Texture,grain: T.Data3DTexture) {
    parting(mould)
    this.mesh = new T.Mesh(mould,new T.ShaderMaterial({
      uniforms:{ age:this.age,withdraw:this.withdraw,eye:this.eye,stone:{value:grain},relief:{value:relief} },
      side:T.DoubleSide,
      vertexShader: `
        attribute vec4 finish, bend;
        attribute vec3 circle;
        uniform float age,withdraw;
        uniform sampler2D relief;
        varying vec4 patina;
        varying vec2 stamp;
        varying vec3 pos,world,norm;
        varying float progress;
        vec3 spin(vec3 p,vec3 ax,float a){
          return p*cos(a)+cross(ax,p)*sin(a)+ax*dot(ax,p)*(1.-cos(a));
        }
        void main(){
          float k=finish.x-16.;
          float t=clamp((age-bend.w)/.861,0.,1.);
          bool core=k>123.5;
          float f=core ? t*t : t*t*(3.-2.*t);
          progress=f;
          float yaw=sign(bend.x)*f*(.68+sin(3.692*k)*.66);
          vec3 ax=normalize(vec3(.37*sin(6.32*k),.81,.58*cos(18.6*k)));
          vec3 p=position;
          if(finish.w>.5) p-=normal*.01*max(0.,textureLod(relief,uv,3.).r-.18);
          pos=position;
          patina=finish;
          norm=spin(normal,ax,yaw);
          vec3 path=bend.xyz*f;
          if(!core){
            path+=vec3(circle.x,0.,circle.z)*(.36*sin(3.14159*f));
            path.y+=.048*sin(f*3.14159);
          }
          world=circle+spin(p-circle,ax,yaw)*(1.-withdraw)+path*(1.+1.7*withdraw);
          stamp=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
        }`,
      fragmentShader,
    }))
    this.mesh.frustumCulled=false
  }

  draw(now: number,opened: number|null,enter: number,eye: T.Vector3,reduced: boolean,active: boolean) {
    // A change of chapter is not a request to put the mould back.
    // Keep the separation on leaving and let the pieces clear the frame.
    if (active && this.opened!==opened) {
      this.closing = now
      this.release = this.age.value
      this.opened = opened
    }
    this.withdraw.value = active ? 0 : soft((1-enter)/.24)
    this.mesh.visible = enter>.48 && this.withdraw.value<1
    if (!this.mesh.visible) {
      if (!active) {
        this.age.value = this.release = 0
        this.opened = null
      }
      return false
    }
    this.eye.value.copy(eye)
    const elapsed = this.opened===null
      ? reduced ? 0 : Math.max(0,this.release-(now-this.closing)*.0017)
      : reduced ? 2.14 : Math.max(0,(now-this.opened)*.001)
    const joining = 2.14*(1-soft((enter-.48)/.51))
    this.age.value = Math.min(2.14,Math.max(elapsed,joining))
    return active && !reduced && (this.opened===null ? elapsed>0 : elapsed<2.14)
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

