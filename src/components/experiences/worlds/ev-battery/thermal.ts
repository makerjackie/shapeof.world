/** The heating circuit, shown larger than its fittings for the cutaway. Geometry is in vehicle coordinates. */
import * as T from 'three'
import { Pile, softBox, solidMaterial, tube } from './light'
import { heating, type Help } from './model'

type Point = [number, number, number]
export const HEAT_MARKS: Point[] = [
  [1.985,.59,-.37], [1.424,.704,-.504], [.8,.89,-.245], [.41,.243,-.605], [.134,.593,-.416],
]
const route = (points: Point[]) => new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
const glow = new T.Color('#ff7848'), water = new T.Color('#48d7fa'), current = new T.Color('#ffd688')

export class Thermal {
  readonly group = new T.Group()
  private fan = new T.Group()
  private drive = { value: 0 }
  private intake = { value: 0 }
  private compressor = { value: 0 }
  private outlet = { value: 0 }
  private seat = { value: 0 }
  private clock = { value: 0 }
  private pump = new T.Group()

  constructor(light:boolean) {
    const hardware = new Pile(), hp = new Pile(), alloy = { rough:.28,metal:.82 }, graphite = { rough:.53,metal:.67 }
    const fin = '#95a6b4', frame = '#343d46'
    const coil = (p:Pile, x:number, y:number, w:number, h:number) => {
      p.add(new T.BoxGeometry(.072,h,w),frame,graphite,[x,y,0])
      for (let n = 0; n < 23; n++) {
        const z = (n / 22 - .5) * w * .92
        p.add(new T.BoxGeometry(.086,h,.008),fin,alloy,[x,y,z])
      }
      for (const d of [-1,1]) {
        p.add(new T.BoxGeometry(.112,.019,w+.041),fin,alloy,[x,y+d*h*.51,0])
        p.add(new T.CylinderGeometry(.026,.026,h,9),fin,alloy,[x,y,d*w*.5])
      }
    }
    coil(hp,1.94,.51,.819,.302)
    coil(hardware,.8,.821,.712,.195)
    // Electric scroll compressor, low-pressure hose and liquid line after the expansion valve.
    hp.add(new T.CylinderGeometry(.112,.112,.254,24),'#9aaab6',alloy,[1.41,.646,-.421],[0,0,Math.PI/2])
    for (const x of [1.284,1.337,1.355,1.47,1.49,1.532]) hp.add(new T.CylinderGeometry(.124,.124,.01,22),frame,graphite,[x,.646,-.421],[0,0,Math.PI/2])
    hp.add(softBox(.127,.083,.118,.37,8),fin,alloy,[1.261,.65,.466])
    const impeller = new Pile()
    impeller.add(new T.CylinderGeometry(.037,.037,.05,12),frame,graphite)
    for(let k=0;k<7;k++){
      const m = new T.Matrix4().makeRotationY(k * Math.PI * 2 / 7)
      m.multiply(new T.Matrix4().makeTranslation(.087,0,0)).multiply(new T.Matrix4().makeRotationX(.51))
      impeller.add(softBox(.119,.009,.053,.6,6),'#53616b',graphite,m)
    }
    const imp = new T.Mesh(impeller.geometry(),solidMaterial())
    imp.rotation.z = Math.PI / 2
    this.fan.add(imp)
    this.fan.position.set(2.043,.51,0)
    this.pump.add(this.fan)
    // Pipe positions are schematic. Orange carries heat to the cabin, blue is the cold side.
    const pipe = (points:Point[], hot:boolean) => {
      hp.add(tube(points,.018,32,7),hot ? '#7d5942' : '#4f677d',alloy)
      this.flow(points, .022, hot ? glow : water, this.compressor, 1.1, false)
    }
    pipe([[1.94,.57,-.424],[1.78,.63,-.492],[1.54,.643,-.415]],false)
    pipe([[1.292,.64,-.415],[1.128,.705,-.511],[.976,.796,-.443],[.805,.815,-.367]],true)
    pipe([[.805,.818,.367],[1.06,.781,.416],[1.261,.65,.466]],true)
    pipe([[1.261,.65,.466],[1.486,.619,.531],[1.817,.61,.512],[1.94,.545,.427]],false)
    const layers = light ? 5 : 7
    for(let i=0;i<layers;i++){
      const z = (i/(layers-1)-.5)*.65
      this.flow([[2.75,.466,z*1.42],[2.48,.557,z*1.26],[2.139,.516,z],[1.974,.51,z]],.011,water,this.intake,.9,true)
      this.flow([[.792,.847,z],[.604,.935,z*1.42],[.318,1.038,z*1.72],[-.108,1.18,z*1.67],[-.695,1.122,z*1.52]],.016,glow,this.outlet,.85,true)
      this.flow([[.712,.759,z],[.51,.553,z*1.23],[.419,.406,z*1.51],[.19,.347,z*1.54]],.009,glow,this.outlet,.73,true)
    }
    for (const z of [-.374,.374]) {
      const line: Point[] = []
      // A heating element stitched through the seat cushion and backrest.
      for(let i=0;i<8;i++){
        const x=.389-i*.056,d=i%2===0?1:-1
        line.push([x,.623+(x-.25)*.07,z-d*.16],[x-.016,.623+(x-.25)*.07,z+d*.16])
      }
      for(let i=0;i<7;i++){
        const y=.669+i*.062,d=i%2===0?1:-1
        line.push([-.036-(y-.72)*.238,y,z-d*.158],[-.036-(y-.72)*.238,y+.019,z+d*.158])
      }
      this.flow(line,.0085,glow,this.seat,1.5,false)
    }
    this.flow([[.48,.258,-.584],[.661,.403,-.579],[.671,.733,-.422],[.8,.818,-.361]],.013,current,this.drive,1.27,false)
    this.flow([[.803,.82,-.38],[.796,.82,.38]],.03,glow,this.outlet,.76,false)
    this.pump.add(new T.Mesh(hp.geometry(),solidMaterial()))
    this.group.add(this.pump,new T.Mesh(hardware.geometry(),solidMaterial()))
    this.group.visible = false
  }
  private flow(points:Point[], radius:number, tint:T.Color, strength:{value:number}, speed:number, air:boolean) {
    const curve = route(points), length = curve.getLength()
    const path = new T.TubeGeometry(curve,Math.max(24,points.length*4),radius,6,false)
    const material = new T.ShaderMaterial({
      uniforms: {
        tint:{value:tint}, strength, seconds:this.clock, speed:{value:speed}, span:{value:length}, stream:{value:air},
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        uniform float seconds, speed, span, strength;
        uniform bool stream;
        uniform vec3 tint;
        void main() {
          float run = vUv.x * span;
          float phase = fract(run*3.1-seconds*speed);
          float pulse = smoothstep(.48,.95,phase)*(1.-smoothstep(.945,1.,phase));
          float soft = smoothstep(.0,.15,vUv.x)*(1.-smoothstep(.65,.999,vUv.x));
          float power = strength*(stream ? soft * (.15 + 1.95*pulse) : (.67 + 1.88*pulse));
          gl_FragColor = vec4(tint * power,0.);
        }
      `,
      transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    })
    const mesh = new T.Mesh(path,material)
    mesh.renderOrder = 7.5
    this.group.add(mesh)
  }
  update(out:number, help:Help, dt:number, calm:boolean) {
    const hvac = heating(out, help)
    const power = Math.min(1,hvac.heat / 2)
    const energy = Math.min(1,hvac.input / 3.72)
    this.pump.visible = help.pump
    this.clock.value += calm ? 0 : dt
    this.fan.rotation.x += calm ? 0 : dt * energy * 24
    this.drive.value = Math.sqrt(energy)
    this.intake.value = Math.sqrt(hvac.air / 1.1)
    this.compressor.value = help.pump ? power : 0
    this.outlet.value = power
    this.seat.value = hvac.seats > 0 ? 1 : 0
  }
  dispose() {
    this.group.traverse(o => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        ;(o.material as T.Material).dispose()
      }
    })
  }
}
