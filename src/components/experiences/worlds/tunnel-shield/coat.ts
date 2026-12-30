import * as T from 'three'
import { randomSequence, type MeshSource } from './load'
import { part } from './drive'
import { section, type Uniforms } from './finish'

/** Animation is keyed to the same clock as the last shot. Reverse scrubbing,
 * a shared frame and a live pass should have the same expression. */
export function wakeAt(t: number) {
  const lift = part(t, 14.643, 15.77)
  const yawn = part(t, 15.04, 15.674) * (1 - part(t, 15.792, 16.208))
  const glance = part(t, 16.03, 16.68)
  const blink = part(t, 16.817, 16.913) * (1 - part(t, 16.916, 17.066))
  const lids = part(t, 16.076, 16.55) * (0.883 - 0.803 * blink)
  return { lift, yawn, glance, lids }
}

// The direction field is evaluated in the animal's own frame. Short hairs
// sweep out of the muzzle, the chest falls down, and the tail turns back.
const groom = `
vec3 groom(vec3 p, vec3 n, float head, float tail) {
   vec3 f;
   if(head>.5){
     float ear=smoothstep(.050,.089,p.y);
     float brow=smoothstep(-.013,.014,p.y);
     f=vec3(p.x*20.,mix(-.91,1.39,brow),-1.06);
     f.x+=sign(p.x)*.55*(1.-brow);
     f=mix(f,vec3(sign(p.x)*.38,1.,-.24),ear);
   }else if(tail>.5){
     f=vec3(-p.z+.014,-.016,p.x-.091);
     f=mix(f,vec3(-1.,0.,-.075),1.-smoothstep(.112,.176,p.x));
   }else{
     float chest=(1.-smoothstep(-.167,-.038,p.x))*smoothstep(.014,.119,p.z);
     float back=smoothstep(.094,.224,p.y);
     f=vec3(1.1, mix(-1.58,-.19,back),.14-n.z*.47);
     f.x-=.588*smoothstep(.041,.182,p.x);
     f=mix(f,vec3((p.x+.132)*8.,-1.31,.023),chest);
   }
   f+=.124*sin(p.zxy*113.+p.yxz*57.)+.07*cos(p*322.);
   return normalize(f-n*dot(n,f)+.001*n);
}`

const vertex =
  `
attribute vec4 finish;
attribute float kind;
uniform float opening,displaced;
varying vec3 point,local,N;
varying float type,tip,gleam;
varying vec4 tone;
#ifdef FIBRES
attribute vec3 root;
attribute vec3 growth;
attribute vec4 seed;
#endif
` +
  groom +
  section +
  `
vec3 jaw(vec3 p){
  const vec3 pivot=vec3(0.,-.024,.023);
  float a=opening*.806;
  vec3 q=p-pivot;
  q.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.yz;
  return q+pivot;
}
void main(){
  vec3 p=position;
  vec3 n=normal;
  local=p;
  type=kind;
  tip=0.;
  gleam=0.;
  tone=finish;
  #ifdef FIBRES
    local=root;
    tip=p.y;
    n=normalize(growth);
    float face=step(1.5,p.z);
    float tail=1.-step(.5,abs(kind-19.));
    float ear=face*smoothstep(.051,.104,root.y);
    vec3 dir=groom(root,n,face,tail);
    vec3 sideways=cross(dir,n);
    float loose=pow(seed.x,6.);
    float lengthScale=mix(.0124,.006,face);
    if(face>.5){
      lengthScale*=.63+.84*smoothstep(.036,.087,abs(root.x))+.37*ear;
      lengthScale*=mix(.33,1.,smoothstep(.055,.083,root.z)+.65*smoothstep(.008,.023,abs(root.y)));
    }else{
      lengthScale+=.0042*(1.-smoothstep(-.15,.028,root.x));
      lengthScale=mix(lengthScale,.0093,tail);
    }
    float len=lengthScale*(.57+.7*seed.x+.19*loose);
    dir=normalize(dir+sideways*((seed.y-.5)*.5+.095*sin(root.z*159.)));
    vec3 view=normalize(cameraPosition-(modelMatrix*vec4(root,1.)).xyz);
    vec3 eye=normalize(view*mat3(modelMatrix));
    float lift=.352+.276*loose+.19*seed.w;
    vec3 width=normalize(cross(eye,dir+lift*n)+.003*sideways);
    float breadth=mix(.00061,.00042,face)*(.48+.85*seed.z);
    // Each fibre rises out of the skin, bends and ends at a fine point.
    p=root+n*(len*tip*(lift+.386*(1.-tip))-.00031)+dir*(len*tip);
    p+=width*(position.x*breadth)+sideways*((seed.w-.5)*.237*len*tip*tip);
    if(kind==21.)p=jaw(p);
    gleam=seed.z;
    tone.rgb*=(.865+.212*seed.w)*(.888+.211*tip);
  #else
    if(kind==21. || kind==23. || kind==25.) {
      if(kind==23.)p+=vec3(0.,.0031,.0022)*opening;
      p=jaw(p);
      float a=opening*.806;
      n.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*n.yz;
    }
    if(kind==22.){
      float radius=finish.r*1.5;
      vec2 arc=finish.gb*2.-1.;
      arc=sign(arc)*pow(abs(arc),vec2(.854));
      float x=arc.x*radius;
      float u=.5-.5*radius*arc.y;
      vec3 lip=vec3(.026*x,-.039+.001*x*x,.089-.016*x*x);
      vec3 chin=jaw(vec3(.021*x,-.046,.087-.012*x*x));
      p=mix(lip,chin,u);
      // A fold of cheek wraps around the opening. Recede into the throat
      // at the centre and back into the solid muzzle outside the lips.
      p.z-=.016*(1.-smoothstep(.0,1.,radius))*opening;
      p.z-=.027*smoothstep(1.05,1.51,radius);
      tone.r=radius;
      tone.gb=arc;
    }
  #endif
  // As the mouth opens the whisker pads lift off the upper canines.
  if(kind==15.||kind==28.){
    float pad=smoothstep(.058,.086,local.z)*(1.-smoothstep(-.033,-.021,local.y))*opening;
    p.x+=.0024*sign(p.x)*pad;
    p.y+=.0021*pad;
  }
  point=(modelMatrix*vec4(p,1.)).xyz;
  point.y-=displaced*settled(point.x);
  N=normalize(mat3(modelMatrix)*n);
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`

const fragment = `
uniform sampler2D grain;
uniform vec3 sun;
uniform float opening,aperture,focus,roadHeight;
varying vec3 point,local,N;
varying float type,tip,gleam;
varying vec4 tone;
float sat(float k){return clamp(k,0.,1.);}
float dot2(vec2 v){return dot(v,v);}
vec3 eyes(){
  float s=sign(local.x);
  float x=(abs(local.x)-.036)/.020;
  float y=(local.y-.004-.0006*x)/.0164;
  float corner=sqrt(max(.0,1.-x*x));
  float closed=-(.206+.182*opening)*corner*corner;
  float tilt=.066*x+.027*s;
  float upper=closed+(1.041+tilt)*aperture*corner;
  float lower=closed-(.517-.054*x)*aperture*corner;
  float edge=min(upper-y,y-lower);
  if(edge<-.069*corner-.01)discard;
  vec3 lash=vec3(.221,.112,.065)*(.86+.146*corner);
  if(edge<.01)return lash;
  // The eyes find the viewer before the head completes its turn.
  vec2 iris=vec2(s*(x+.055)-.182*(1.-focus),y*.82+.006+.133*(1.-focus));
  float pupil=length(iris*vec2(2.998,1.929));
  float radius=length(iris);
  float a=atan(iris.y,iris.x);
  float streak=.5+.5*sin(69.*a+radius*2.+sin(131.*a));
  vec3 c=mix(vec3(.364,.362,.134),vec3(.798,.713,.397),.29+.37*radius+.24*streak);
  c*=.27+.76*(1.-smoothstep(.598,.861,radius));
  c*=.487+.694*smoothstep(-.46,.321,-iris.y);
  c=mix(vec3(.057,.041,.031),c,smoothstep(.936,1.037,pupil));
  c*=.396+.639*smoothstep(.041,.27,edge);
  float glint=exp(-dot2((iris-vec2(.206,.176))*vec2(8.9,11.86)));
  float dotLight=exp(-dot2((iris-vec2(.056,.245))*vec2(24.,19.)));
  float reflected=exp(-dot2((iris-vec2(-.225,.171))*vec2(4.,5.52)));
  vec2 reflection=iris-vec2(-.138,.138);
  float windowLight=(1.-smoothstep(.112,.226,abs(reflection.x)))*(1.-smoothstep(.017,.081,abs(reflection.y+.119*reflection.x)));
  c+=vec3(.582,.687,.853)*(reflected*.198+.147*windowLight)+vec3(1.,.935,.721)*(glint*1.21+dotLight*.68);
  return mix(lash,c,smoothstep(.0,.075,edge));
}
void main(){
  vec3 n=normalize(N), v=normalize(cameraPosition-point);
  vec3 a=tone.rgb;
  float ao=tone.a;
  int code=int(type+.5);
  float lamp=max(0.,dot(sun,n));
  float crest=1.-sat(dot(v,n));
  if(code==20){gl_FragColor=vec4(eyes(),1.);return;}
  if(code==22){
    if(opening<.037)discard;
    float radius=tone.r;
    vec3 inside=mix(vec3(.074,.016,.031),vec3(.462,.162,.158),smoothstep(.4,.91,radius));
    inside=mix(inside,vec3(.202,.079,.063),smoothstep(.908,.977,radius));
    vec3 cheek=mix(vec3(.595,.411,.292),vec3(.953,.819,.656),.53+.45*tone.g);
    gl_FragColor=vec4(mix(inside,cheek,smoothstep(.994,1.066,radius)),1.);return;
  }
  if((code==23||code==24||code==25)&&opening<.19)discard;
  if(code==21&&local.y>-.041)discard;
  if(code==24 || code==25)a*=.404+.586*opening;
  if(code==23){
     float front=smoothstep(.066,.093,local.z);
     a*=.27+.74*front-.090*exp(-abs(local.x)*612.);
  }
  if(code==15||code==19||code==21){
    vec2 uv=local.xy+vec2(.453,.692)*local.z;
    float fibres=texture2D(grain,vec2(uv.y*.61+uv.x*1.97,uv.y*.85)).r;
    float clump=texture2D(grain,uv*2.4).g;
    a*=.936+.082*fibres+.068*clump;
    if(code==15&&local.z>.047&&local.y>-.027&&local.y<.031){
       vec2 orbit=vec2(abs(local.x)-.036,local.y-.004);
       float r=length(orbit*vec2(46.,67.));
       float edge=smoothstep(.62,.94,r)*(1.-smoothstep(.94,1.273,r));
       float low=1.-smoothstep(-.009,.014,orbit.y);
       a=mix(a,vec3(.992,.904,.727),edge*(.21+.486*aperture)*low);
       a*=1.-(.083+.38*aperture)*(1.-smoothstep(.797,1.093,r))*(1.-.58*low);
    }
    ao=.43+.57*ao;
  }
  float floor=smoothstep(2.197,2.352,point.y-roadHeight+(point.z+.994)*.234);
  float wrap=sat(.27+.74*dot(sun,n));
  float rim=pow(crest,2.1)*(.052+.948*smoothstep(.06,.755,dot(n,sun)));
  vec3 lit=vec3(.377,.384,.394)*(.77+.286*n.y)+vec3(1.162,.797,.541)*wrap;
  lit+=vec3(.152,.083,.039)*(1.-n.y);
  vec3 c=a*sqrt(lit)*ao*mix(.38,1.,floor);
  if(code==15 && local.y>.038 && local.z>.106){
    // The underside of the ruff sits in the head's cast shadow.
    float ruff=dot2((local.xy-vec2(-.136,.151))*vec2(11.,18.));
    c*=1.-.37*exp(-ruff);
  }
  if(code==28)c=mix(c,vec3(.988,.863,.694),.127+.125*lamp);
  if(code==15||code==19||code==21||code==28){
      c+=vec3(1.,.692,.365)*rim*(.395+.558*tip+.278*gleam)*floor;
      c+=vec3(1.,.859,.596)*tip*(.029+.117*lamp*gleam);
  }
  if(code==27||code==23)c+=vec3(1.,.742,.594)*pow(max(0.,dot(n,normalize(v+sun))),29.)*.38;
  gl_FragColor=vec4(c,1.);
}`

// Fill in surface area order, interpolating the coat colours and occlusion
// across each triangle. A fixed seed makes the coat stable during a seek.
function* grow(skin: T.Mesh, face: boolean, material: T.ShaderMaterial, chin = false) {
  const { position, normal, finish, kind } = skin.geometry.attributes
  const ids = skin.geometry.index!
  const rnd = randomSequence(face ? 7653 : 760)
  const areas = new Float32Array(ids.count / 3)
  const p = new T.Vector3(),
    q = new T.Vector3(),
    r = new T.Vector3()
  let total = 0
  for (let i = 0; i < ids.count; i += 3) {
    const a = ids.getX(i)
    if (kind.getX(a) === 15 || kind.getX(a) === 19 || kind.getX(a) === 21) {
      p.fromBufferAttribute(position, a)
      q.fromBufferAttribute(position, ids.getX(i + 1)).sub(p)
      r.fromBufferAttribute(position, ids.getX(i + 2)).sub(p)
      total += q.cross(r).length()
    }
    areas[i / 3] = total
    if (i % 15000 === 14997) yield
  }
  const count = chin ? 1780 : face ? 27200 : 56800
  const roots = new Float32Array(count * 3),
    dir = new Int8Array(count * 3),
    seed = new Uint8Array(count * 4)
  const tint = new Uint8Array(count * 4),
    code = new Uint8Array(count)
  let at = 0,
    written = 0
  for (let id = 0; id < count; id++) {
    const threshold = (total * (id + rnd())) / count
    while (at < areas.length - 1 && areas[at] < threshold) at++
    const a = ids.getX(at * 3),
      b = ids.getX(at * 3 + 1),
      c = ids.getX(at * 3 + 2)
    const t = Math.sqrt(rnd()),
      u = t * rnd(),
      v = t - u
    p.fromBufferAttribute(position, a)
      .multiplyScalar(1 - t)
      .addScaledVector(q.fromBufferAttribute(position, b), u)
      .addScaledVector(q.fromBufferAttribute(position, c), v)
    if ((p.y < 0 && !face) || (chin && p.y > -0.043)) continue
    if (face && p.z > 0.044 && Math.abs((Math.abs(p.x) - 0.036) / 0.021) < 1 && Math.abs(p.y - 0.004) < 0.014) continue
    const i = written++
    p.toArray(roots, 3 * i)
    q.fromBufferAttribute(normal, a)
      .multiplyScalar(1 - t)
      .addScaledVector(r.fromBufferAttribute(normal, b), u)
      .addScaledVector(r.fromBufferAttribute(normal, c), v)
      .normalize()
      .multiplyScalar(127)
      .round()
      .toArray(dir, 3 * i)
    code[i] = kind.getX(a)
    for (let j = 0; j < 4; j++) {
      tint[4 * i + j] = Math.round(
        255 * ((1 - t) * finish.getComponent(a, j) + u * finish.getComponent(b, j) + v * finish.getComponent(c, j)),
      )
      seed[4 * i + j] = rnd() * 256
    }
    if (i % 3072 === 3071) yield
  }
  const g = new T.InstancedBufferGeometry()
  const level = face ? 2 : 1
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, level, 1, 0, level, -0.52, 0.57, level, 0.52, 0.57, level, 0, 1, level], 3),
  )
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4])
  g.setAttribute('root', new T.InstancedBufferAttribute(roots, 3))
  g.setAttribute('growth', new T.InstancedBufferAttribute(dir, 3, true))
  g.setAttribute('kind', new T.InstancedBufferAttribute(code, 1))
  g.setAttribute('finish', new T.InstancedBufferAttribute(tint, 4, true))
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4, true))
  g.instanceCount = written
  const strands = new T.Mesh(g, material)
  strands.frustumCulled = false
  skin.add(strands)
  return strands
}

export class Tabby {
  group = new T.Group()
  private head = new T.Group()
  private face!: T.Mesh
  private chin!: T.Mesh
  private body!: T.Mesh
  private sleeping: T.Mesh
  private skin: T.ShaderMaterial
  private tufts: T.Mesh[] = []
  private fibres: T.ShaderMaterial
  private prep?: Generator<void>
  private expression = { opening: { value: 0 }, aperture: { value: 0 }, focus: { value: 0 } }
  constructor(mesh: MeshSource, shared: Uniforms) {
    const uniforms = { ...shared, ...this.expression }
    this.skin = new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide })
    this.fibres = new T.ShaderMaterial({
      defines: { FIBRES: 1 },
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      side: T.DoubleSide,
    })
    this.sleeping = mesh('sleeping', this.skin)
    this.sleeping.frustumCulled = false
    this.group.add(this.sleeping, this.head)
    this.group.scale.setScalar(1.39)
    this.group.rotation.set(0.23, -0.16, 0)
    this.group.position.set(-0.124, 2.217, -0.984)
  }
  install(mesh: MeshSource) {
    this.body = mesh('cat', this.skin)
    this.face = mesh('head', this.skin)
    this.chin = mesh('eyes', this.skin)
    this.head.add(this.face, this.chin)
    this.group.add(this.body)
    this.group.traverse((n) => (n.frustumCulled = false))
    this.pose(0, 0)
  }
  private *grow() {
    for (const skin of [this.face, this.body, this.chin]) {
      const tuft = yield* grow(skin, skin !== this.body, this.fibres, skin === this.chin)
      tuft.visible = false
      this.tufts.push(tuft)
    }
  }
  prepare() {
    this.prep ??= this.grow()
    return this.prep.next().done
  }
  pose(t: number, roof: number) {
    const { lift, yawn, glance, lids } = wakeAt(t)
    if (!this.body) return 0
    this.sleeping.visible = roof <= 0.065
    this.head.visible = this.body.visible = !this.sleeping.visible
    if (roof > 0.32) while (!this.prepare()) {}
    for (const tuft of this.tufts) tuft.visible = roof > 0.32
    this.expression.opening.value = yawn
    this.expression.aperture.value = lids
    this.expression.focus.value = part(t, 16.23, 16.596)
    this.head.position.set(
      -0.132 - 0.011 * lift,
      0.122 + 0.077 * lift + 0.009 * yawn - 0.012 * glance,
      0.115 - 0.013 * lift,
    )
    this.head.rotation.set(
      0.174 - 0.481 * lift - 0.187 * yawn - 0.014 * glance,
      -0.284 - 0.013 * lift + 0.129 * yawn + 0.194 * glance,
      -0.162 + 0.185 * lift + 0.072 * glance,
    )
    return lift
  }
  dispose() {
    if (!this.tufts.length) this.fibres.dispose()
  }
}
