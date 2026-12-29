import * as T from 'three'
import { CLEFT_ANGLE, CLEFT_X } from './model'
import { finish, sequence, Shapes } from './organic'
import { water, type Uniforms } from './water'

// Opposing fault scarps, built in the local coordinates of the cleft.
// The relief of a ledge and the finer laminations share the same bedding.
function* scarp(side:number) {
  const w=175,h=354, rand=sequence(side>0 ? 255 : 1705)
  const {sin,cos,abs,floor,max}=Math
  const p:number[]=[], relief:number[]=[], ix:number[]=[]
  const chips=new Shapes()
  for(let j=0;j<=h;j++) {
    if (j && j%32===0) yield
    for(let i=0;i<=w;i++) {
      const x=-23.8+39.1*i/w+.094*(rand()-.5)
      const y=-57+114*j/h+.124*(rand()-.5)
      const bed=y+side*(.227*x+.64*cos(.417*x))+.18*sin(.764*x+.355*y)
      const joint=x+.31*y+.59*sin(y*.54+x*.7)+side*.5
      const crack=.39*floor(joint*.545+.067*sin(y))-.211*joint
      const ledge=bed*.637+.53*sin(bed*.58+.47*cos(joint*.52))+.37*crack+.119*joint
      const lip=(.41+.278*cos(1.47*joint+.31*bed))*(ledge-floor(ledge)-.5)
      const slab=1.09*sin(.351*x-.158*y+side)+.816*cos(.586*y+.431*joint)
        +.44*abs(sin(1.296*joint+side*4.))+.162*sin(2.637*x+.385*y)
      // A near outcrop slips past the camera, well outside the vehicle.
      const spur=(side>0 ? 1.29 : .58)*Math.exp(-(((x+14.4)/3.5)**2
        +((y+side*1.92)/4.75)**2))
      const overhang=.67*sin(.51*y+sin(.234*x))+.45*sin(.32*y+.302*x)
      const width=6.22+.93*slab+.78*lip+crack+.326*(rand()-.5)+.129*sin(x*3.73+.865*y)-spur
        +max(0,-x-9)*.226+overhang
      const z=side*max(x < -8 ? 4.12 : 4.87,width)
      p.push(x,y,z)
      relief.push(z*side)
      const k=j*(w+1)+i
      if(i && j) {
        if((i+j)&1) ix.push(k-w-2,k-1,k,k-w-2,k,k-w-1)
        else ix.push(k-w-2,k-1,k-w-1,k-1,k,k-w-1)
      }
      if(rand()>.008 || x>6 || x<-19) continue
      // Short broken shelves with a shallow top and a steep fracture face.
      const span=.19+.88*rand()**2
      const thick=span*(.162+.343*rand())
      const pitch=side*(-.227+.254*sin(.417*x))
      const shift=.13*(rand()-.5)
      const cuts=6
      const corners=Array.from({length:cuts},()=>.68+.45*rand())
      chips.loft(5,cuts,.67, (band,a,t)=>{
        const r=[0,.72,.97,1,.912,0][band]*corners[Math.round(a*cuts/(2*Math.PI))]
        const dx=span*r*cos(a)+t*shift
        return [x+dx,y+thick*[-1,-.87,-.46,.64,.93,1][band]+pitch*dx+.034*rand(),
          z+span*(.774*r*sin(a)-.106*side*t)]
      })
    }
  }
  yield
  const ground=new T.BufferGeometry().setIndex(ix)
  ground.setAttribute('position',new T.Float32BufferAttribute(p,3))
  const visibility=relief.map((v,i) => {
    if(i<2*(w+1) || i+2*(w+1)>=relief.length) return .73
    const near=(relief[i-w-1]+relief[i+1]+relief[i-1]+relief[i+w+1])*.25
    const far=(relief[i-2*w-2]+relief[i+2]+relief[i-2]+relief[i+2*w+2])*.25
    return Math.min(1,Math.max(.12,.715+.63*(near-v)+.44*(far-v)))
  })
  ground.setAttribute('kind',new T.Float32BufferAttribute(visibility,1))
  yield
  ground.computeVertexNormals()
  yield
  // Include the frustum bounds in the staged preparation. Otherwise the
  // first visible frame has to scan both walls while uploading the meshes.
  const shelves=chips.build()
  ground.computeBoundingSphere()
  shelves.computeBoundingSphere()
  return [ground,shelves]
}

const vertex = /* glsl */`
attribute float kind;
varying vec3 local, p, n;
varying float ao;
void main(){
  local = position;
  p = (modelMatrix*vec4(position,1.)).xyz;
  n = mat3(modelMatrix)*normal;
  ao = kind;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`
const fragment = water + /* glsl */`
varying vec3 local, p, n;
varying float ao;
void main() {
  float side=sign(local.z);
  float eyeSide=dot(cameraPosition.xz-cleftOrigin,acrossCleft)*side;
  float band=uRocks*(1.-smoothstep(3.68,6.71,eyeSide));
  band*=smoothstep(-23.65,-18.9,local.x)*(1.-smoothstep(5.6,14.9,local.x));
  band*=1.-smoothstep(15.,22.,abs(p.y));
  if(band<.003) discard;
  vec3 eye=cameraPosition-p;
  float d=length(eye);
  vec3 V=eye/d, N=normalize(n);
  if(dot(N,V)<0.) N=-N;
  vec3 L=normalize(vec3(lampHead.xy,side*lampHead.z)-p);
  vec3 weights=vec3(dot(N.xz,vec2(acrossCleft.y,-acrossCleft.x)),N.y,dot(N.xz,acrossCleft));
  weights*=weights;
  vec2 rock=local.xy+vec2(-.674,.238)*abs(local.z);
  float bedding=local.y+side*(.227*local.x+.64*cos(.417*local.x))+.18*sin(.764*local.x+.355*local.y);
  float fold=fBm(rock*.62);
  vec2 q=vec2(rock.x,bedding+.27*fold+.035*local.z);
  float layer=fBm(q*vec2(1.31,4.74));
  float scar=fBm(q*vec2(7.12,19.3));
  float fracture=abs(smoothNoise(rock*vec2(2.1,.64)+1.08*fold)-.468);
  float split=1.-smoothstep(.003,.036,fracture);
  vec3 detail=weights.z*random4(vec2(local.x,q.y)*vec2(29.,52.)).rgb
    +weights.x*random4(vec2(local.z,q.y)*vec2(32.,49.)).rgb
    +weights.y*random4(local.xz*31.).rgb-.5;
  vec3 grit=weights.x*random4(local.zy*114.).rgb+weights.z*random4(local.xy*131.).rgb
    +weights.y*random4(local.xz*123.).rgb-.5;
  float ridge=.318+.516*fold+.209*detail.r;
  N=normalize(N+.427*detail+.239*grit);
  vec3 rockTone=mix(vec3(.087,.062,.048),vec3(.407,.337,.269),smoothstep(.18,.81,layer));
  float upward=smoothstep(.23,.926,N.y);
  vec3 bed=mix(rockTone,vec3(.579,.493,.394),upward*(.422+.493*fold));
  bed*=ridge*(.472+1.07*scar+detail.x*.39+grit.g*.32);
  bed+=vec3(.138,.117,.092)*smoothstep(.682,.874,scar+.092*grit.r);
  bed*=1.-split*.53;
  float edge=max(.0,dot(L,N));
  vec3 incoming=searchLight(p);
  incoming*=exp((extinction-extinction.b)*min(10.,length(lampHead-p))*.83);
  float proximity=exp(-.008*sq(local.x+4.9)-.012*sq(p.y-.53));
  vec3 returning=vec3(.512,.681,.787)*(.008+.067*proximity);
  float mote=pow(max(.0,dot(normalize(V+L),N)),22.);
  vec3 c=(bed*(.165+edge)+.049*mote)*incoming + bed*returning;
  float adaptation=exp(.037*max(.0,uBalance-26.));
  c*=ao*adaptation;
  c*=.26+.74*smoothstep(-17.3,-8.24,local.x);
  vec3 image=sensor(c*toCamera(d)*vec3(2.26,1.98,1.81))*band;
  image+=shafts(-V,mix(openWater(),d,band));
  gl_FragColor = vec4(finish(image),1.);
}`

export class Trench {
  readonly body = new T.Group()
  constructor(private u:Uniforms) {
    this.body.position.x=CLEFT_X
    this.body.rotation.y=T.MathUtils.degToRad(CLEFT_ANGLE)
  }
  readonly wallsModel=this.build()
  private *build() {
    const mat = new T.ShaderMaterial({uniforms:this.u,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide})
    for(const side of [-1,1]) {
      const group = new T.Group()
      const rocks=yield* scarp(side)
      for(const rock of rocks) group.add(new T.Mesh(rock,mat))
      this.body.add(group)
      if (side<0) yield
    }
  }
  update(z:number) {
    const amount = this.u.uRocks.value
    this.body.visible = amount>0
    if(!this.body.visible) return
    if(this.body.children.length<2) finish(this.wallsModel)
    this.body.position.y = (z-8200)*.0124
    const gap = (1-amount)*7.7 - .373*amount*(.5+.5*Math.sin(z*.0035))
    this.body.children[0].position.z = -gap
    this.body.children[1].position.z = gap
  }
}
