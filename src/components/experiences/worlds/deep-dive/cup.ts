import * as T from 'three'
import { clamp, cupScale } from './model'
import { water, type Uniforms } from './water'

export const RIM = new T.Vector3(-4.628,.354,.976)
export const CUP_AIM = RIM.clone().add(new T.Vector3(0,-.053,0))

const HEIGHT=.112, LEFT=-.039, RIGHT=.055

const vertex = /* glsl */`
varying vec3 local, pos, N;
void main(){
  local = position;
  pos = (modelMatrix*vec4(position,1.)).xyz;
  N = normalize(mat3(modelMatrix)*normal);
  gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
}`
const foam = water + /* glsl */`
uniform float paired;
varying vec3 local, pos, N;
void main() {
  float a = atan(local.x,local.z);
  vec2 p = vec2(a*.041,-local.y);
  vec3 n = normalize(N);
  vec3 eye = normalize(cameraPosition-pos);
  float rim = pow(1.-abs(dot(n,eye)),3.);
  // Expanded beads have curved faces and fine, depressed boundaries.
  vec2 cell = p*550.;
  vec2 tile = floor(cell);
  float d = 5., next = 5., value = .5;
  vec2 radius = vec2(0.);
  for (int i=-1; i<=1; i++) for (int j=-1; j<=1; j++) {
    vec2 h = tile+vec2(float(i),float(j));
    vec3 seed = random4(h+.5).rgb;
    vec2 q = cell-(h+.77*seed.xy+.12);
    float dist = dot(q,q);
    if (dist < d) { next=d; d=dist; value=seed.b; radius=q; }
    else next = min(next,dist);
  }
  float contrast = smoothstep(.05,1.,1./(1.+fwidth(cell.y)));
  float border = (1.-smoothstep(.0,.083,next-d))*contrast;
  float grit = texture2D(uNoise,p*19.).b-.5;
  vec3 colour = vec3(.95,.925,.843)*(.924+.129*value-.216*border+.14*grit);
  n = normalize(n+vec3(radius.x,-radius.y,0.)*.064*contrast);
  // A pair of uneven, inked waterlines shrink with the same piece of foam.
  float undulation = .0024*sin(a*7.)+.00043*sin(a*16.)+grit*.00032;
  float ink = min(abs(p.y-.061-undulation),abs(p.y-.066-undulation*1.11));
  float aa = max(fwidth(p.y),.00007);
  float inside = step(.0,-dot(n.xz,local.xz));
  float band = (1.-smoothstep(.00054-aa,.00054+aa,ink))*(1.-inside);
  colour = mix(colour, vec3(.019,.116,.218),band*(.92+.08*grit));
  float ao = mix(.97, .18+.65*exp(-max(p.y,0.)*55.),inside);
  float roll = smoothstep(-.004,.006,p.y)*(1.-smoothstep(.005,.013,p.y));
  float foot = smoothstep(.096,.112,p.y);
  ao *= 1.-.23*roll-.27*foot;
  vec3 L = normalize(vec3(lampHead.xy,taskZ)-pos);
  float grazing = max(.0,dot(n,L));
  vec3 fill = uDay*vec3(.71,.85,.96)*(.21+.65*max(.0,dot(n,uSun)));
  // The thin wall transmits some of the work light from behind.
  fill += spotlight(pos)*vec3(1.42,1.08,.914)*(.224+.41*grazing+.129*rim+.249*max(.0,-dot(n,L)));
  fill += uLamp*vec3(.122,.111,.089)*(.4+.67*max(.0,dot(n,normalize(vec3(-.8,.53,.4)))));
  vec3 c = colour*fill*ao*toCamera(length(cameraPosition-pos));
  vec3 diffuse = vec3(1.,.947,.855)*(.139+.856*max(0.,dot(n,normalize(vec3(-.79,.687,.38)))));
  diffuse+=vec3(.168,.212,.264)*(.622+.48*rim+.24*n.y);
  c=mix(c,colour*diffuse*ao,paired);
  #ifdef CONTROL_CUP
    gl_FragColor=vec4(finish(c),paired);
  #else
    gl_FragColor=vec4(finish(sensor(c)),1.);
  #endif
}`
const twine = water + /* glsl */`
uniform float paired;
varying vec3 local, pos, N;
void main() {
  vec3 n = normalize(N);
  vec3 L = normalize(vec3(lampHead.xy,taskZ)-pos);
  vec3 eye = normalize(cameraPosition-pos);
  float spec = pow(max(.0,dot(n,normalize(eye+L))),17.);
  float fibre = .8+.21*sin(local.y*9400.+local.z*1700.);
  vec3 c = (vec3(.24,.155,.073)*fibre*(.27+.63*max(.0,dot(n,L)))+vec3(.086*spec))
    * (spotlight(pos)+uDay)*toCamera(length(cameraPosition-pos));
  gl_FragColor=vec4(finish(sensor(c)),1.-smoothstep(.0,.37,paired));
}`

// A single work surface, with contact at the rolled foot of each cup.
// It only exists in the comparison. The reference cup never travels down.
const worktop=water+/* glsl */`
uniform float paired, retained;
varying vec3 local;
float occlusion(vec2 p,float size) {
  vec2 v=p/size;
  float foot=length(v);
  vec2 s=vec2(.91*v.x-.415*v.y,.415*v.x+.91*v.y);
  float blur=.025+.24*max(0.,s.x);
  float shadow=exp(-sq((s.x-.061)/.076)-sq(s.y/blur));
  return (1.-.69*shadow)*(.21+.79*smoothstep(.026,.041,foot));
}
void main() {
  vec2 p=local.xz;
  vec2 stroke=vec2(p.x,p.y+.063*p.x);
  float tooth=random4(stroke*vec2(288.,6300.)).z-.5;
  float patina=fBm(p*23.)+.19*smoothNoise(p*488.);
  float a=occlusion(p-vec2(${LEFT},0.),1.)*occlusion(p-vec2(${RIGHT},0.),retained);
  float bevel=smoothstep(-.145,-.141,p.y)*(1.-smoothstep(-.141,-.137,p.y));
  vec3 c=mix(vec3(.042,.057,.066),vec3(.097,.119,.128),patina);
  c+=.062*tooth+.037*bevel+.052*exp(-sq((p.x+.117)*10.));
  c*=a*exp(-max(.0,p.y)*5.)*(.91+.09*smoothstep(-.146,-.14,p.y));
  gl_FragColor=vec4(finish(c),paired);
}`

/** True-scale, hollow rolled rim and recessed foot. The line attaches at
 * the back of the rim and hangs from the outboard rail of the basket. */
export class Cup {
  readonly group = new T.Group()
  private pivot = new T.Group()
  private display = new T.Group()
  private paired = { value:0 }
  private retained = { value:1 }
  private line: T.Mesh
  constructor(u: Uniforms) {
    const points = [
      [0,-109],[24,-109],[26,-109],[26,-111],[27,-112],[29,-112],[30,-111],
      [30.4,-103],[31.9,-95],[32,-94],[41.5,-13],[41.9,-8.5],[43.8,-7.3],
      [45.1,-5.7],[45.7,-3.1],[45,-.9],[43.1,.2],[40,0],[39,-1],[38.2,-2.7],
      [37.9,-9.7],[27.1,-101],[26,-103],[24,-104],[0,-104],
    ].map(([r,y]) => new T.Vector2(r*.001,y*.001))
    const shell = new T.LatheGeometry(points,112)
    const uniforms={...u,paired:this.paired,retained:this.retained}
    const body = new T.Mesh(shell,new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:foam,side:T.DoubleSide}))
    body.position.z = .041
    this.pivot.position.copy(RIM)
    this.pivot.position.z -= .041
    this.pivot.add(body)
    this.group.add(this.pivot)
    const control=new T.Mesh(shell,new T.ShaderMaterial({
      uniforms,defines:{CONTROL_CUP:1},vertexShader:vertex,fragmentShader:foam,
      side:T.DoubleSide,transparent:true,
    }))
    control.position.x=LEFT
    control.renderOrder=2
    const plane=new T.PlaneGeometry(1,.53).rotateX(-Math.PI/2).translate(0,-HEIGHT,.119)
    const tray=new T.Mesh(plane,new T.ShaderMaterial({
      uniforms,vertexShader:vertex,fragmentShader:worktop,transparent:true,depthWrite:false,
    }))
    tray.renderOrder=1
    this.display.position.copy(RIM)
    this.display.add(control,tray)
    this.display.visible=false
    this.group.add(this.display)
    const rope = new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:twine,transparent:true})
    const knots = [
      [-.029,.043,-.152],[-.026,.074,-.148],[-.019,.077,-.125],[-.015,.045,-.124],
      [-.013,.048,-.153],[-.011,.078,-.139],[-.008,.052,-.119],[0,.006,-.034],
      [.001,-.004,-.029],[.001,-.012,-.041],[0,-.004,-.052],[-.001,.007,-.032],
      [-.007,.009,-.052],[.007,.015,-.047],[-.005,.015,-.053],[.006,.013,-.064],
    ]
    const cord = new T.CatmullRomCurve3(knots.map(p=>new T.Vector3(...p)))
    this.line = new T.Mesh(new T.TubeGeometry(cord,120,.00165,8),rope)
    this.line.position.copy(this.pivot.position)
    this.group.add(this.line)
  }
  update(deepest: number, t: number, depth: number, pair=0) {
    this.paired.value=pair
    this.display.visible=pair>0
    this.line.visible=pair<.37
    const scale = this.retained.value = cupScale(deepest)
    this.pivot.position.copy(RIM)
    this.pivot.position.x+=RIGHT*pair
    this.pivot.position.y-=HEIGHT*(1-scale)*pair
    this.pivot.position.z-=.041*(1-pair+pair*scale)
    this.pivot.scale.set(scale,scale,scale)
    this.pivot.rotation.z = (-.068+.058*Math.sin(t*1.12+depth*.0021))*(1-pair)
    this.pivot.rotation.x = (-.087 +.036*Math.cos(t*1.83)+.08*clamp(depth/3000))*(1-pair)
  }
}
