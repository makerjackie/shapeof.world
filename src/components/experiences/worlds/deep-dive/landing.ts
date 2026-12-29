import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ease, SEDIMENT_TIME } from './model'
import { sequence } from './organic'
import { water, type Uniforms } from './water'

function sediment(u:Uniforms,elapsed:{ value:number }) {
  // The disturbed strip starts next to each runner. Finer particles travel
  // further with the displaced water and settle more slowly than coarse ones.
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  const rand = sequence(304), origins:number[]=[], phase:number[]=[]
  for(let i=0;i<1430;i++) {
    const side=i%2 ? -1:1
    const x = i%4 < 2 ? -2.852+rand()*2.18 : .736+rand()*2.14
    origins.push(x,rand()*.074,side*(.673+rand()*.23))
    phase.push(rand(),rand(),rand(),i<443 ? .17+.68*rand() : .011+rand()*.045)
  }
  g.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(origins),3))
  g.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array(phase),4))
  const vertexShader= /* glsl */ `
    uniform float elapsed, uAltitude;
    attribute vec3 origin;
    attribute vec4 phase;
    varying vec3 vP;
    varying vec2 point;
    varying float opacity, small, seed;
    void main(){
      small = 1.-step(.065,phase.w);
      float born = phase.z*.39 + .014*abs(origin.x+2.);
      float s = clamp((elapsed-born)/(1.53+.87*phase.y),0.,1.);
      float rush = 1.-exp(-4.7*s);
      float curl = phase.x*6.28+3.*s;
      float rise = max(.0,sin(s*3.14159));
      float height = (.284+phase.y*.831)*pow(rise,.87)*(.69+.34*cos(curl));
      vP = origin;
      vP.x += rush*(-1.24-1.44*phase.x+.83*cos(phase.y*21.4))+.13*rise*sin(curl*2.);
      vP.z += sign(origin.z)*rush*(.16+1.82*phase.z+.47*sin(phase.x*31.));
      vP.y += height-uAltitude;
      float width = phase.w*(.51+1.94*sqrt(s));
      vec4 eye = viewMatrix*vec4(vP,1.);
      eye.xy += position.xy*vec2(1.,.72)*.54*width;
      gl_Position=projectionMatrix*eye;
      point = position.xy;
      seed = phase.y;
      opacity = (.18+.31*phase.x+.54*small)*smoothstep(.0,.091,s)*(1.-smoothstep(.4,.991,s));
    }`
  const fragmentShader=water+ /* glsl */ `
    varying vec3 vP;
    varying vec2 point;
    varying float opacity, small, seed;
    uniform float elapsed;
    void main(){
      vec2 q = point;
      float r = dot(q,q);
      if (r>.998) discard;
      float swirl = .5;
      if (small<.5) {
        vec2 coord = q*vec2(3.16,2.4)+seed*64.;
        swirl = fBm(coord+vec2(.12,-.45)*elapsed+random4(coord*.69).rg*1.32);
      }
      float alpha = opacity*mix(pow(1.-r,1.93)*smoothstep(.13,.85,swirl),exp(-r*4.5),small);
      float zone = exp(-.134*sq(vP.x+4.66)-.173*sq(abs(vP.z)-1.18));
      float top = .6+.38*smoothstep(.02,.42,vP.y+uAltitude+q.y*.19);
      float light = (.113+.86*zone)*top*(.595+.59*swirl);
      vec3 colour = mix(vec3(.341,.258,.182),vec3(.81,.704,.544),swirl);
      vec3 c = colour * light*(1.+small)*toCamera(length(cameraPosition-vP));
      gl_FragColor = vec4(finish(c),alpha);
    }`
  const cloud = new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{ ...u, elapsed },vertexShader, fragmentShader, depthWrite:false, transparent:true, side:T.FrontSide,
  }))
  cloud.frustumCulled = false
  cloud.renderOrder = 1
  return cloud
}

const blockVertex= /* glsl */`
varying vec3 p, n, local;
void main(){
  p = (modelMatrix*vec4(position,1.)).xyz;
  local=position;
  n = mat3(modelMatrix)*normal;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const blockFragment=water+ /* glsl */`
varying vec3 p, n, local;
void main(){
  vec2 v=local.xy+vec2(.76,1.53)*local.z;
  float oxidation = fBm(v*18.);
  vec3 N=normalize(n+.36*(random4(v*129.).rgb-.5));
  vec3 L=normalize(vec3(-4.,2.9,sign(p.z)*.43)-p);
  vec3 V=normalize(cameraPosition-p);
  float edge=1.-smoothstep(.0,.04,.103-abs(local.y));
  vec3 iron = mix(vec3(.067,.052,.042),vec3(.349,.174,.068),oxidation)+.11*edge;
  float brightness = .26+.61*max(.0,dot(N,L))+.4*pow(max(.0,dot(N,normalize(L+V))),12.);
  vec3 direct = uDay*.54+uLamp*vec3(.346,.30,.258)*(.24+1.9*uFloor);
  float distanceToEye=length(cameraPosition-p);
  vec3 colour=iron*brightness*direct*toCamera(distanceToEye);
  if (uRocks+uFlurry>.0) colour+=shafts(-V,distanceToEye)*smoothstep(.0,.36,uRocks+uFlurry);
  gl_FragColor=vec4(finish(colour),1.);
}`

export class Landing {
  readonly body = new T.Group()
  private elapsed = { value:0 }
  private weights = new T.Group()
  private cloud:T.Mesh
  constructor(private u:Uniforms) {
    this.cloud = sediment(u,this.elapsed)
    this.body.add(this.cloud,this.weights)
    const material = new T.ShaderMaterial({uniforms:u,vertexShader:blockVertex,fragmentShader:blockFragment})
    const block = new RoundedBoxGeometry(.649,.206,.239,2,.019)
    for (const s of [-1,1]) for(const x of [-.284,.397]){
      const shoe = new T.Mesh(block,material)
      shoe.position.set(x,.213,s*1.011)
      this.weights.add(shoe)
    }
  }
  update(release:number,calm:boolean) {
    const impact = this.u.uImpact.value
    const alt = this.u.uAltitude.value
    const drop = release < 0 ? 0 : ease(.09,.34,release)
    this.weights.visible = !drop || alt<5
    for (const shoe of this.weights.children) {
      const side = Math.sign(shoe.position.z)
      shoe.position.y = .213-drop*(.105+alt)
      shoe.position.z = side*(1.011+.096*drop)
      shoe.rotation.z = (shoe.position.x-.25)*drop*.031
    }
    const elapsed = release < 0 ? impact : release-.24
    this.cloud.visible = !calm && elapsed>=0 && elapsed<SEDIMENT_TIME && alt<3
    this.elapsed.value = elapsed
  }
}
