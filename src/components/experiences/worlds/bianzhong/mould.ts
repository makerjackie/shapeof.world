import * as T from 'three'
import { soft } from './camera'
import { COOL, RELEASE, heat, impression } from './foundry'
import fragmentShader from './clay.frag.glsl?raw'
import vertexShader from './clay.vert.glsl?raw'

const pieces = 126
const front = new T.Vector3(.443,0,.897)
const across = new T.Vector3(front.z,0,-front.x)
const noise = (i: number) => .5+.5*Math.sin(i*157.63+1.74)

/** A packed, indexed mesh. The vertex buffer reserved for the mode pair
 * on the metal carries each piece's hinge and path on the clay. */
function parting(g: T.BufferGeometry) {
  const p=g.getAttribute('position'), material=g.getAttribute('finish')
  const normals=g.getAttribute('normal'), motion=g.getAttribute('bend'), pivot=g.getAttribute('circle')
  const bounds=Array.from({length:pieces},()=>new T.Box3())
  const inside=bounds.map(()=>new T.Vector3())
  const v=new T.Vector3()
  for (let i=0;i<p.count;i++) {
    const id=material.getX(i)-16
    bounds[id].expandByPoint(v.fromBufferAttribute(p,i))
    if (material.getW(i)>.9) inside[id].add(v.fromBufferAttribute(normals,i))
  }
  const paths = bounds.map((box,i)=>{
    const c=box.getCenter(new T.Vector3())
    const detail=impression(i,c,inside[i].normalize())
    if (detail) return { c,...detail }
    const x=c.dot(across), z=c.dot(front)
    const sign=Math.sign(x), height=c.y-.56, scatter=noise(i)
    const insert=i<120 && box.getSize(v).y<.127
    const dir = c.clone().setY(0).normalize()
    let delay = .23+.27*noise(i+12)+.17*height
    dir.multiplyScalar(.45+.45*scatter)
    dir.y = height*.73+(noise(i+17)-.5)*.63
    if (z>-.04) {
      // The nearer pieces must open a clear line of sight to the casting.
      const reach = sign<0 ? 2.34+1.13*scatter : 1.07+.72*scatter+.52*noise(i+4)
      dir.addScaledVector(across,sign*reach)
      dir.addScaledVector(front,.19+.55*scatter)
      dir.y += (noise(i+7)-.5)*.87
    } else {
      dir.addScaledVector(across,sign*(.442+.525*noise(i+3)))
      dir.addScaledVector(front,-.31-.52*noise(i+8))
    }
    if (insert) { delay = .147*scatter; dir.multiplyScalar(1.24) }
    if (i>=120) {
      delay = .19+.29*scatter
      dir.copy(across).multiplyScalar((i%2 ? -2.77 : 1.51)*(.9+.31*scatter))
      dir.y = .286+.36*scatter
      dir.addScaledVector(front,scatter-.32)
    }
    if (i===124) { delay = .823; dir.set(0,2.29,0) }
    if (i===125) { delay = 1.26; dir.set(0,-2.61,0) }
    const a=new T.Vector3(.5*Math.sin(6.32*i),.76,.78*Math.cos(18.6*i)).normalize()
    const yaw=(i<124 ? sign : 0)*(1.12+Math.sin(3.692*i)*.87)
    return { c,dir,delay,rotation:new T.Vector4(a.x,a.y,a.z,yaw),scale:1 }
  })
  const turns=new T.BufferAttribute(new Float32Array(p.count*4),4)
  const sizes=new T.BufferAttribute(new Float32Array(p.count),1)
  for (let i=0;i<p.count;i++) {
    const {c,dir,delay,rotation,scale} = paths[material.getX(i)-16]
    motion.setXYZW(i,dir.x,dir.y,dir.z,delay)
    pivot.setXYZ(i,c.x,c.y,c.z)
    turns.setXYZW(i,rotation.x,rotation.y,rotation.z,rotation.w)
    sizes.setX(i,scale)
  }
  g.setAttribute('turn',turns)
  g.setAttribute('magnify',sizes)
}

export class Mould {
  readonly mesh: T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  readonly heat = {value:1}
  readonly exposure = {value:0}
  readonly air = {value:0}
  private readonly age = {value:0}
  private readonly withdraw = {value:0}
  private readonly narrow = {value:0}
  private opened: number | null = null
  private release = 0
  private reheating = 1
  private changed = 0
  private readonly eye = {value:new T.Vector3()}
  constructor(mould: T.BufferGeometry,relief: T.Texture,grain: T.Data3DTexture,readonly room: T.Texture) {
    parting(mould)
    this.mesh = new T.Mesh(mould,new T.ShaderMaterial({
      uniforms:{ age:this.age,withdraw:this.withdraw,eye:this.eye,stone:{value:grain},relief:{value:relief},
        heat:this.heat, narrow:this.narrow },
      side:T.DoubleSide, vertexShader, fragmentShader,
    }))
    this.mesh.frustumCulled=false
  }

  get settled() { return this.age.value===RELEASE }
  get pin() { return 1-soft(this.age.value/.24) }
  get aligning() {
    return this.opened===null && this.age.value<this.release ? this.age.value : 0
  }

  draw(now: number,opened: number|null,enter: number,eye: T.Vector3,reduced: boolean,active: boolean,width: number,changed: number) {
    // A change of chapter is not a request to put the mould back.
    // Keep the separation on leaving and let the pieces clear the frame.
    if (active && this.opened!==opened) {
      this.release = this.age.value
      this.reheating = this.heat.value
      this.changed = opened===null ? changed : opened<0 ? now-RELEASE*1000 : opened-this.release*1000
      this.opened = opened
    }
    this.withdraw.value = active ? 0 : soft((1-enter)/.156)
    this.mesh.visible = enter>.48 && this.withdraw.value<1
    if (!this.mesh.visible) {
      if (!active) {
        this.age.value = this.release = this.exposure.value = 0
        this.opened = null
      }
      return false
    }
    this.narrow.value = 1-soft((width-1.68)/.66)
    this.eye.value.copy(eye)
    const since=Math.max(0,(now-this.changed)*.001)
    const closing = this.opened===null
    const elapsed = closing
      ? reduced ? 0 : Math.max(0,this.release-since*1.46)
      : reduced ? RELEASE : since
    const joining = RELEASE*(1-soft((enter-.48)/.337))
    this.age.value = Math.min(RELEASE,Math.max(elapsed,joining))
    this.heat.value = closing ? 1-(1-this.reheating)*soft((elapsed-.011)/.318) : heat(elapsed)
    this.exposure.value = soft((this.age.value-.28)/.66)
    this.air.value = reduced ? 0 : Math.min(since,COOL)
    return active && !reduced && (closing ? elapsed>0 : elapsed<COOL)
  }

  dispose() {
    this.room.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

