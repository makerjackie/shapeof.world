import * as T from 'three'
import { sequence, Shapes } from './organic'
import { water, type Uniforms } from './water'

// Opposite, asymmetric fault scarps. Local dimensions and horizontal
// separation are compressed to fit a view through the vehicle's light.
function scarp(side:number) {
  const w=112,h=294, rand=sequence(side > 0 ? 255 : 1705)
  const {sin,cos,abs} = Math
  const p: number[]=[], ao:number[]=[], ix:number[]=[]
  const lumps=new Shapes()
  const height = (x:number,y:number) => {
    const z = x + .22*y
    const seam = y+.38*x+.19*cos(.68*x)+.32*sin(.57*z+.13*y)
    const bed = .43*Math.floor(seam*1.35+.22*sin(z*1.78))-.58*seam
    return .52*cos(y*.36+side)+.64*sin(x*.83-.31*y+.6*sin(y*.48))
      + .54*abs(sin(.72*z+1.72*side))+.29*abs(cos(2.31*x-.71*y))
      + bed+.11*sin(z*3.48+.8*cos(y*1.43))+.071*sin(7.61*seam)
  }
  for(let j=0;j<=h;j++){
    for(let i=0;i<=w;i++){
      const x = -25+34*i/w+.184*(rand()-.5)
      const y = -58+116*j/h+.174*(rand()-.5)
      const z = side*(5.73+height(x,y+side*14.5)+.36*(rand()-.5))
      p.push(x,y,z)
      ao.push(z*side)
      const k=j*(w+1)+i
      if(i && j) ix.push(k-w-2,k-1,k,k-w-2,k,k-w-1)
      if (rand()<.017 && Math.abs(x+8)<10) {
        const f=.18+.48*rand()**1.2
        lumps.pebble([x,y,z],[f*(1+rand()),f*(.34+rand()*.55),f*.91],.77,.46,7,rand()*.67)
      }
    }
  }
  const ground=new T.BufferGeometry().setIndex(ix)
  ground.setAttribute('position',new T.Float32BufferAttribute(p,3))
  const visibility=ao.map((v,i) => {
    if (i<w+1 || i+h>=ao.length) return .78
    const mean=(ao[i-w-1]+ao[i+1]+ao[i-1]+ao[i+w+1])*.25
    return Math.min(1,Math.max(.12,.7+.82*(mean-v)))
  })
  ground.setAttribute('kind',new T.Float32BufferAttribute(visibility,1))
  ground.computeVertexNormals()
  return [ground,lumps.build()]
}

const vertex = /* glsl */`
attribute float kind;
varying vec3 local, p, n;
varying float ao;
void main(){
  local = position;
  p = (modelMatrix*vec4(position,1.)).xyz;
  n = normal;
  ao = kind;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`
const fragment = water + /* glsl */`
varying vec3 local, p, n;
varying float ao;
void main() {
  // The eye is on the inward-looking side. Fade before the view reaches
  // the outboard side on entering or leaving this compressed cross section.
  float side = sign(p.z);
  float h = abs(p.y+2.);
  float band = (1.-smoothstep(7.,15.,h))*uRocks;
  band *= (1.-smoothstep(-4.5,2.,p.x)) * smoothstep(-24.,-17.,p.x);
  band *= 1.-smoothstep(3.4,6.8,cameraPosition.z*side);
  if (band<.003) discard;
  vec3 eye = cameraPosition-p;
  float d = length(eye);
  vec3 V = normalize(eye);
  vec3 N = normalize(n);
  if (dot(N,V)<0.) N = -N;
  vec3 L = normalize(vec3(lampHead.xy,side*lampHead.z)-p);
  vec2 surface = local.xy + vec2(.65,.42)*local.z;
  surface.y += .316*local.x+.19*cos(.68*local.x);
  float flow = fBm(surface*.73);
  vec2 fault = vec2(surface.x,surface.y+.72*flow);
  vec3 detail = random4(fault*vec2(22.,52.)).rgb-.5;
  vec3 grit = random4(surface*163.).xyz-.5;
  float veins = smoothstep(.87,.971,.5+.5*sin(fault.y*18.3+smoothNoise(fault*6.2)*1.4));
  float scar = fBm(fault*vec2(2.43,6.48));
  N = normalize(N+detail*.49+grit*.295);
  float down = max(.0,N.y);
  vec3 bed = mix(vec3(.154,.106,.079),vec3(.427,.358,.312),flow);
  bed = mix(bed,vec3(.58,.509,.415),smoothstep(.3,.954,down));
  bed *= (.53+scar*.92+detail.x*.46+grit.g*.26)*(.57+.61*ao);
  bed += vec3(.22,.194,.132)*veins*smoothstep(.51,.794,scar);
  float edge = max(.0,dot(L,N));
  vec3 incoming = searchLight(p);
  incoming *= exp((extinction-extinction.b)*min(8.,length(lampHead-p))*.69);
  // Grazing light picks out the rims of the fractured ledges.
  vec3 returning = vec3(.706,.882,.91)*.139*exp(-.011*sq(p.x+7.)-.023*sq(p.y+.5));
  float mote = pow(max(.0,dot(normalize(V+L),N)),24.);
  vec3 c = (bed*(.135+.91*edge)+.09*mote)*incoming + bed*returning;
  c *= ao*(side>0. ? 1.05 : .87);
  vec3 image = sensor(c*toCamera(d)*vec3(4.06,2.82,2.29))*band;
  image += shafts(-V,mix(48.,d,band));
  gl_FragColor = vec4(finish(image),1.);
}`

export class Trench {
  readonly body = new T.Group()
  constructor(private u:Uniforms) {}
  update(z:number) {
    const amount = this.u.uRocks.value
    this.body.visible = amount>0
    if(!this.body.visible) return
    if(!this.body.children.length) {
      const mat = new T.ShaderMaterial({uniforms:this.u,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide})
      for(const side of [-1,1]) {
        const group = new T.Group()
        for(const rock of scarp(side)) group.add(new T.Mesh(rock,mat))
        this.body.add(group)
      }
    }
    this.body.position.y = (z-8100)*.0144
    const gap = (1-amount)*6.6 - 1.14*amount*(.5+.5*Math.sin(z*.0035))
    this.body.children[0].position.z = -gap
    this.body.children[1].position.z = gap
  }
}
