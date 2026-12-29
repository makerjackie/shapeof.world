import * as T from 'three'
import { inHall } from './camera'
import { ANCHOR, LAMPS, MOULD_BELL, RACK, SEATS, type Seat } from './layout'
import type { RackArt } from './load'
import { SIDE, strikeAt, type Strike } from './model'
import vertexShader from './rack.vert.glsl?raw'
import fragmentShader from './rack.frag.glsl?raw'

const one = new T.Vector3(1,1,1)
const bellPlace = (seat: Seat) => new T.Matrix4().compose(
  new T.Vector3(seat.x,seat.y,seat.z),
  new T.Quaternion().setFromEuler(new T.Euler(seat.lean,seat.cross?Math.PI/2:0,0,'YXZ')),
  one.clone().multiplyScalar(seat.h),
)

function bloom() {
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(LAMPS.flatMap(([x,y,z,h])=>[x,y+.724*h,z]),3))
  g.setAttribute('size',new T.Float32BufferAttribute(LAMPS.map(l=>l[3]),1))
  const opacity={value:1}, pixels={value:1000}
  const mat = new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{opacity,pixels},
    vertexShader: `
      attribute float size;
      uniform float pixels;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.166*size;
        gl_PointSize=clamp(size*pixels/-p.z,1.,340.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform float opacity;
      void main() {
        float r=length(gl_PointCoord-.5)*2.;
        float glow=.31*exp(-3.17*r)+.62*exp(-8.1*r)+.87*exp(-22.*r);
        gl_FragColor=vec4(1.,.446,.112,glow*opacity*(1.-smoothstep(.73,1.,r)));
      }`,
  })
  const mesh=new T.Points(g,mat)
  mesh.renderOrder=10
  return {mesh,opacity,pixels}
}

/** The same indexed meshes receive light in the overview and in the close-up.
 * Per-instance data changes on a strike. The directional occlusion pass is
 * static, including during a sweep. No 65-material update each frame. */
export class Ensemble {
  readonly root = new T.Scene()
  private readonly glow = bloom()
  private readonly material: T.ShaderMaterial
  private readonly depth = new T.WebGLRenderTarget(2048,2048,{
    depthTexture:new T.DepthTexture(2048,2048,T.UnsignedIntType),
  })
  private readonly lightSpace = new T.Matrix4()
  private readonly seats = SEATS.map(bellPlace)
  private readonly groups: T.InstancedMesh[] = []
  private readonly upper: T.InstancedMesh[] = []
  private readonly slots = SEATS.map(()=>[] as {mesh:T.InstancedMesh; i:number}[])
  private readonly low: T.InstancedMesh
  private readonly solo: T.InstancedMesh
  private readonly hall: T.InstancedMesh
  private readonly clock = {value:0}
  private readonly hero = {value:0}
  private readonly close = {value:0}
  private readonly travelling = {value:0}
  private readonly origin = new T.Vector3()
  private readonly eye = new T.Vector3()
  private readonly ink = new T.Color()
  private latest = -1e5
  private row = 0
  private lit = false

  constructor(private readonly art: RackArt, grain: T.Data3DTexture) {
    this.root.position.copy(inHall(0,0,0))
    this.root.scale.setScalar(1/ANCHOR.h)
    this.material = new T.ShaderMaterial({
      uniforms:{
        stone:{value:grain}, depthMap:{value:art.depth}, inlayMap:{value:art.wire},
        lacquerMap:{value:art.paint}, lightSpace:{value:this.lightSpace}, sunDepth:{value:this.depth.depthTexture},
        clock:this.clock, hero:this.hero, closeUp:this.close, walking:this.travelling,
        lower:{value:SEATS.slice(55).map(s=>new T.Vector3(s.x,s.y,s.h))},
        eye:{value:this.eye}, lamps:{value:LAMPS.map(([x,y,z,h])=>new T.Vector4(x,y+.745*h,z,h))},
      },
      vertexShader,fragmentShader,side:T.DoubleSide,
    })
    const build = (type: keyof RackArt['ensemble'],transforms:T.Matrix4[],seats:Seat[]=[]) => {
      const group = new T.InstancedMesh(art.ensemble[type],this.material,transforms.length)
      transforms.forEach((matrix,i)=>{
        const row=seats[i]?.row ?? 0
        group.setMatrixAt(i,matrix)
        group.setColorAt(i,this.ink.setRGB(row,-1e4,0))
        if (row) this.slots[row-1].push({mesh:group,i})
      })
      this.groups.push(group)
      this.root.add(group)
      return group
    }
    const bells = (type: Seat['style']|'solo',seats:Seat[])=>build(type,seats.map(s=>this.seats[s.row-1]),seats)
    for (const type of ['niu','short','plain','long','large','bo'] as const) {
      // Keep adjacent instruments in small bounds. A close view of two
      // mouths shouldn't send all three bays of that type to the GPU.
      const layer=SEATS.filter(s=>s.style===type && (type!=='long' || s.row<48))
      for (let i=0;i<layer.length;i+=3) {
        const group=bells(type,layer.slice(i,i+3))
        if (type==='niu') this.upper.push(group)
      }
    }
    const playable=SEATS.slice(47,52)
    this.low=bells('long',playable)
    this.solo=bells('solo',playable)
    const figures:T.Matrix4[]=[], feet:T.Matrix4[]=[]
    for (const [x,z,yaw] of [[RACK.left,0,.47],[RACK.left,RACK.end,Math.PI*.40],[RACK.right,0,0]]) {
      const matrix = (y:number,w:number,h:number)=>new T.Matrix4().makeRotationY(yaw)
        .scale(new T.Vector3(w,h,w)).setPosition(x,y,z)
      feet.push(matrix(.044,.92,1.07))
      figures.push(matrix(.259,1.17,RACK.bass-.379),matrix(RACK.bass+.115,1.066,RACK.middle-RACK.bass-.227))
    }
    for (let i=0;i<feet.length;i++) {
      build('bearer',figures.slice(2*i,2*i+2))
      build('foot',[feet[i]])
    }
    build('rails',[new T.Matrix4()])
    this.hall=build('timber',[new T.Matrix4()])
    this.root.add(this.glow.mesh)
    this.root.updateMatrixWorld()
  }

  // Start linking both hall programs before the depth pass. Upload the
  // painted beams and build static shadows while the last view still
  // holds, so none of this first-use work interrupts the camera move.
  prepare(gl: T.WebGLRenderer,camera: T.Camera) {
    this.solo.visible=false
    gl.compile(this.root,camera)
    gl.initTexture(this.art.paint)
    this.shadows(gl)
    // The driver can defer link checks until the first uniform lookup.
    // Force those checks here, before the view starts moving.
    for (const program of gl.info.programs ?? []) program.getUniforms()
  }

  private shadows(gl: T.WebGLRenderer) {
    const d=6.48/ANCHOR.h
    const key = new T.OrthographicCamera(-d,d,d,-d,1,53)
    key.position.copy(inHall(-6.9,7.1,4.9))
    key.lookAt(inHall(.4,1.2,.27))
    key.updateMatrixWorld()
    this.lightSpace.multiplyMatrices(key.projectionMatrix,key.matrixWorldInverse)
    const plain=new T.MeshBasicMaterial({side:T.DoubleSide})
    this.root.overrideMaterial=plain
    const active=gl.getRenderTarget()
    // Upper bells are too far from the floor to contribute a distinct
    // shadow. Omit them from this pass, including on a direct performance URL.
    for(const group of this.upper) group.visible=false
    this.hall.visible=false
    this.glow.mesh.visible=false
    gl.setRenderTarget(this.depth)
    gl.render(this.root,key)
    gl.setRenderTarget(active)
    this.root.overrideMaterial=null
    this.glow.mesh.visible=true
    this.hall.visible=true
    for(const group of this.upper) group.visible=true
    plain.dispose()
    this.lit=true
  }

  reset() { this.lit=false }

  private light(row: number,when: number,force: number) {
    for (const {mesh,i} of this.slots[row-1]) {
      mesh.setColorAt(i,this.ink.setRGB(row,when,force))
      mesh.instanceColor!.needsUpdate=true
    }
  }

  strike(row: number,at: number,mode: Strike,force: number,reduce: boolean) {
    if (this.row>0 && reduce) this.light(this.row,this.latest*.001,0)
    this.latest=at
    this.row=row
    this.light(row,at*.001,(mode===SIDE ? -1 : 1)*force)
  }

  point(row: number,mode: Strike,camera:T.Camera) {
    return this.origin.set(...strikeAt(mode))
      .applyMatrix4(this.seats[row-1]).applyMatrix4(this.root.matrixWorld).project(camera)
  }

  draw(gl: T.WebGLRenderer,camera: T.PerspectiveCamera,now: number,weight: number,close: number,reduced: boolean,enter: number,casting: number,travelling: number) {
    // A restored WebGL context needs a fresh shadow map.
    if (weight>0 && !this.lit) {
      this.root.visible=true
      this.low.visible=true
      this.solo.visible=false
      this.shadows(gl)
    }
    this.root.visible=weight>.16
    if (!this.root.visible) return false
    this.hero.value=enter===1 ? -1 : casting>.5 ? MOULD_BELL.row : ANCHOR.row
    this.close.value=close
    this.travelling.value=travelling
    this.solo.visible=close>.53
    this.low.visible=!this.solo.visible
    this.eye.copy(camera.position).sub(this.root.position).multiplyScalar(ANCHOR.h)
    this.clock.value=reduced ? this.latest*.001+.068 : now*.001
    this.glow.opacity.value=enter
    this.glow.pixels.value=gl.domElement.height*ANCHOR.h*5.42
    return !reduced && now-this.latest<1160
  }

  dispose() {
    for (const mesh of this.groups) mesh.dispose()
    this.material.dispose()
    this.glow.mesh.material.dispose()
    this.glow.mesh.geometry.dispose()
    this.depth.dispose()
    this.art.dispose()
  }
}

