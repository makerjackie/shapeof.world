import * as T from 'three'
import type { Uniforms } from './water'
import { ease } from './model'

/** A handful of separate pinpricks respond to the water disturbed near the
 * port. A cell lights at its own position, never exactly under the pointer. */
export class Flashes {
  private touches = Array.from({ length: 10 }, () => new T.Vector3(-2,-2,-5))
  private index = 0
  private amount = { value: 0 }
  private time = { value: 0 }
  readonly body: T.Points
  constructor(u: Uniforms) {
    const g = new T.BufferGeometry(), p: number[] = []
    let seed = 45
    const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296)
    for (let i=0;i<1160;i++) p.push(rand(),rand(),rand())
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    this.body = new T.Points(g,new T.ShaderMaterial({
      uniforms: { uFrame:u.uFrame, light:u.uLamp, touches:{ value:this.touches }, t:this.time, amount:this.amount },
      transparent:true, depthWrite:false, depthTest:false, blending:T.AdditiveBlending,
      vertexShader: /* glsl */ `
      uniform vec2 uFrame;
      uniform float t, amount, light;
      uniform vec3 touches[10];
      varying float flash;
      void main() {
        vec2 p = position.xy+.003*vec2(sin(t*.37+position.z*73.),cos(t*.32+position.y*37.));
        float power = .0;
        for(int i=0;i<10;i++) {
          float age = t-touches[i].z-position.z*.13;
          vec2 dist = (p-touches[i].xy)*uFrame/min(uFrame.x,uFrame.y);
          power = max(power, smoothstep(-.041,.07,age)*exp(-max(.0,age)*2.9-dot(dist,dist)*168.));
        }
        power += .14*pow(max(.0,cos(t*1.2+position.z*167.)),35.)*pow(position.z,4.);
        flash = power*amount*(1.-light)*(.28+position.z);
        gl_PointSize = min(34.,(.003+.016*position.z)*min(uFrame.x,uFrame.y));
        gl_Position = vec4(p*2.-1.,.1,1.);
      }`,
      fragmentShader: /* glsl */ `
      varying float flash;
      void main(){
        vec2 p = gl_PointCoord*2.-1.;
        float r = dot(p,p);
        gl_FragColor = vec4(.26,.775,1.,flash*(exp(-r*33.)+.28*exp(-r*4.9)));
      }`,
    }))
    this.body.frustumCulled = false
    this.body.renderOrder = 6
  }
  touch(x:number,y:number,calm:boolean) {
    this.touches[this.index++ % this.touches.length].set(x,1-y,this.time.value-(calm ? .21 : 0))
  }
  update(z:number,t:number) {
    this.time.value = t
    this.amount.value = ease(712,940,z)*(1-ease(1150,1560,z))
    this.body.visible = this.amount.value>0
  }
}
