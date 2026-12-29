import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { BELL, pointAt } from './model'

export function groove(t: number) {
  return pointAt(Math.PI,.062+.309*t,0,0,-BELL.thickness-.0025)
}

function hone(grain: T.Data3DTexture) {
  const block = new RoundedBoxGeometry(.08,.115,.044,6,.011)
  const p = block.getAttribute('position')
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const edge = Math.sin(y*158+x*82)*.0013+Math.sin(y*96-z*120)*.0014
    const taper = .94-Math.sin(52*y+19*x)*.052-y*.65
    const chip = Math.max(0,x-y*.72+z*.44-.054)
    p.setXYZ(i,x*taper+edge-chip*.45,y+.0017*Math.cos(95*x+74*z)+chip*.37,z-.28*chip+edge*.35)
  }
  block.computeVertexNormals()
  const material = new T.ShaderMaterial({
    uniforms: {grain:{value:grain}},
    vertexShader: `
      varying vec3 pos, norm;
      void main(){
        pos=position; norm=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D grain;
      varying vec3 pos, norm;
      void main(){
        vec4 flecks=texture(grain,pos*vec3(38.,40.,37.),-.54);
        vec4 grit=texture(grain,pos*9.7+flecks.rgb*.015,-.83);
        vec4 cut=texture(grain,pos*vec3(2.4,1.2,1.76),-.4);
        float seam=abs(sin(88.*pos.y+44.*pos.x+.185*cut.b+.067*grit.b));
        float sand=.22*cut.a+.31*grit.y+.47*flecks.w;
        vec3 n=normalize(norm+(grit.gbr-.5)*.34+(flecks.brg-.5)*.29);
        vec3 light=normalize(vec3(-.81,-.46,.53));
        float incidence=max(0.,dot(n,light));
        vec3 slate=mix(vec3(.255,.248,.25),vec3(.421,.447,.449),cut.r);
        slate*=.68+.47*sand+.14*grit.y-.174*smoothstep(.91,.99,1.-seam);
        float rust=smoothstep(.58,.73,.5*cut.g+.32*grit.g+.18*flecks.z);
        slate=mix(slate,vec3(.43,.275,.16),rust);
        slate+=vec3(.13,.107,.077)*(1.-smoothstep(-.015,.007,pos.z))*sand;
        float mica=step(.785,sand)*step(.49,cut.b);
        vec3 color=slate*(.32+vec3(1.37,1.22,1.07)*incidence)*(.56+.89*sand);
        color+=vec3(.65,.54,.39)*pow(max(0.,dot(n,normalize(vec3(-.36,-.69,.67)))),17.)*(.12+mica);
        color+=vec3(.27,.14,.05)*pow(max(0.,dot(n,normalize(vec3(.9,-.31,.2)))),4.);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  return new T.Mesh(block,material)
}

/** Emit only on an actual pass. Store the point where each shaving left
 * the surface so old particles do not follow the tool back up the wall. */
function filings() {
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(160*3),3))
  const seeds = new Float32Array(160*4)
  for (let i=0;i<160;i++) seeds.set([-1e4, Math.random()-.5, Math.random(), Math.random()],i*4)
  g.setAttribute('flight', new T.BufferAttribute(seeds,4))
  const mat = new T.ShaderMaterial({
    uniforms: {time:{value:0}, density:{value:1}},
    transparent: true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader: `
      uniform float time, density;
      attribute vec4 flight;
      varying float dust;
      void main(){
        float t=clamp(time-flight.x,0.,.69);
        vec3 p=position+vec3(.34*flight.y,.18*flight.z-.019,.087*flight.w)*t;
        p.y-=1.58*t*t;
        dust=(1.-smoothstep(.05,.63,t))*(.52+.42*sin(t*40.+flight.w*16.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=density*(.78+1.83*flight.z*flight.z);
      }`,
    fragmentShader: `
      varying float dust;
      void main(){
        float edge=1.-smoothstep(.16,.53,length(gl_PointCoord-.5));
        gl_FragColor=vec4(1.,.72,.31,edge*dust);
      }`,
  })
  const dust = new T.Points(g,mat)
  dust.frustumCulled = false
  return dust
}

export class Grinding {
  readonly group = new T.Group()
  readonly centre = new T.Vector3()
  private readonly rock: ReturnType<typeof hone>
  private readonly dust = filings()
  private last = -1e5
  private cursor = 0
  constructor(grain: T.Data3DTexture) {
    this.rock = hone(grain)
    this.group.add(this.rock,this.dust)
  }

  draw(t: number, filed: number, now: number, show: number, reduced: boolean, density: number) {
    this.group.visible = show>.01
    if (!this.group.visible) return
    const at = groove(t)
    this.centre.set(...at)
    this.centre.z += .025
    this.rock.rotation.set(.208+(1-show)*.45,.023,-.142+.057*t)
    this.rock.position.copy(this.centre)
    this.rock.position.y -= .6*(1-show)**2
    this.rock.position.z += .14*(1-show)
    this.dust.visible = !reduced && now-filed<680
    if (!this.dust.visible) return
    this.dust.material.uniforms.time.value = now*.001
    this.dust.material.uniforms.density.value = density
    if (filed===this.last) return
    this.last = filed
    const flight = this.dust.geometry.getAttribute('flight'), p = this.dust.geometry.getAttribute('position')
    for (let j=0;j<5;j++) {
      const i = this.cursor++%p.count
      p.setXYZ(i,at[0]+flight.getY(i)*.085,at[1]-.045,at[2]+.026)
      flight.setX(i,now*.001)
    }
    p.needsUpdate = flight.needsUpdate = true
  }

  dispose() {
    for (const part of [this.rock,this.dust]) {
      part.geometry.dispose()
      part.material.dispose()
    }
  }
}

