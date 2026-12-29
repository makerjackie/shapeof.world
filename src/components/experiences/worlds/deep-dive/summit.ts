import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { ease, EVEREST, MAX_DEPTH, SOURCE_X, SOURCE_Y, SOURCE_Z } from './model'
import { readAsset } from './unpack'
import { planeVertex, seaSurface, type Uniforms, water } from './water'
import relief from './art/everest.bin?url'

/** Decode elevations, not screen coordinates. The highest point is fixed
 * to the joint survey height instead of rounding it to the nearest metre. */
export async function unpackSummit(data:Uint8Array<ArrayBuffer>) {
  await MeshoptDecoder.ready
  const input = new DataView(data.buffer,data.byteOffset)
  const n = input.getUint16(0,true), metres=input.getUint16(2,true), count=n*n
  if (n!==257 || metres!==54) throw new Error('Unknown relief')
  const raw=new Uint8Array(count*4)
  MeshoptDecoder.decodeVertexBuffer(raw,count,4,data.subarray(4))
  const heights = new DataView(raw.buffer)
  const positions=new Float32Array(3*count), shade=new Float32Array(2*count)
  const faces:number[]=[]
  const centre = (n-1)/2
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const k=j*n+i
    const h = i===centre && j===centre ? EVEREST : heights.getUint16(k*4,true)
    positions[3*k] = (i-centre)*metres
    positions[3*k+1] = h
    positions[3*k+2] = (j-centre)*metres
    shade[2*k] = raw[4*k+2]/63
    shade[2*k+1] = raw[4*k+3]/31
    if (i && j && (h || positions[3*(k-n-1)+1] || positions[3*(k-1)+1] || positions[3*(k-n)+1])) {
      faces.push(k-n-1,k-1,k,k-n-1,k,k-n)
    }
  }
  const g = new T.BufferGeometry().setIndex(faces)
  g.setAttribute('position',new T.BufferAttribute(positions,3))
  g.setAttribute('irradiance',new T.BufferAttribute(shade,2))
  g.computeVertexNormals()
  return g
}

// All coordinates of the bracket use the same interval as the terrain.
// window.xy: centre and bed level, z: projected surface-to-bed distance.
const units = /* glsl */`
uniform vec4 bounds;
const float trenchDepth = ${MAX_DEPTH}.0;
const float summit = ${EVEREST};
`
const vertex=units+ /* glsl */`
attribute vec2 irradiance;
uniform float uAspect,uCompare;
varying vec3 pos, N;
varying vec2 visibility;
void main(){
  pos=position;
  N=normal;
  visibility=irradiance;
  float drop=smoothstep(.16,.908,uCompare);
  float w=(1.+.14*(1.-drop))*bounds.w;
  float above=position.y/trenchDepth;
  float x=bounds.x+position.x/trenchDepth*bounds.z*w/uAspect;
  float y=bounds.y+bounds.z*(1.-above+(1.-drop)*.825);
  gl_Position=vec4(x*2.-1.,y*2.-1.,-position.z*.00013,1.);
}`
const fragment = water + units + /* glsl */`
varying vec3 pos,N;
varying vec2 visibility;
void main() {
  vec2 uv=gl_FragCoord.xy/uFrame;
  float top=bounds.y+bounds.z;
  if (uv.y>=top) discard;
  vec2 p=vec2(pos.x,pos.y)+pos.z*vec2(.26,.453);
  vec3 n=normalize(N);
  vec2 faults=vec2(p.x+.24*p.y,p.y-.22*p.x);
  faults.x += 18.*smoothNoise(p*.0032);
  float ridge=fBm(faults*vec2(.033,.0036));
  float snowLine=fBm(faults*vec2(.0061,.003));
  vec3 frost=random4(faults*.043).rgb-.5;
  float layer=sin((faults.y+ridge*29.)*.27);
  vec3 light=normalize(vec3(-.998,.38,.063));
  n=normalize(n+.43*frost+.13*(random4(p*.14).rgb-.5));
  float nl=max(.0,dot(n,light));
  float exposure=visibility.x;
  float steep=clamp(n.y,0.,1.);
  float upper=smoothstep(2860.,6560.,pos.y);
  float cover=smoothstep(.626,.815,.68*steep+.55*snowLine+.32*ridge+.087*frost.g+.112*upper-.289);
  float direct=visibility.y*nl;
  float bands=1.+.104*layer+frost.x*.49+.73*(ridge-.5);
  vec3 stone=mix(vec3(.058,.044,.035),vec3(.256,.207,.162),ridge);
  vec3 albedo=mix(stone,vec3(1.,.996,.946),cover)*bands;
  vec3 cold=vec3(.156,.26,.401)*exposure*(.26+.51*steep);
  vec3 sun=vec3(1.18,1.026,.864)*direct;
  vec3 c=albedo*(cold+sun);
  c*=.41+.55*upper;
  float skin=1.-smoothstep(.0,.39,abs(n.z));
  c+=vec3(.048,.084,.116)*skin*(.28+.67*exposure)*(.133+cover);
  float haze=exp(-pos.y*.00086);
  c=mix(c,vec3(.13,.334,.437)*(.46+.43*exposure),.59*haze);
  c*=.75+.25*smoothstep(.0,2850.,pos.z);
  float alpha=smoothstep(0.,.12,uCompare)*smoothstep(.0,.013,top-uv.y);
  gl_FragColor=vec4(finish(c),alpha);
}`

const backdrop=seaSurface+units+ /* glsl */`
void main() {
  vec2 uv = vUv;
  float x=(uv.x-bounds.x)*uAspect;
  float y=uv.y-bounds.y;
  float line=bounds.y+bounds.z;
  float depth=(line-uv.y)/bounds.z;
  float waterline=line+.219*swell(x)+.0027*(smoothNoise(vec2(53.*x,7.))-.5);
  vec3 c;
  if(uv.y>waterline) {
    float skyEdge=line+.025;
    c = uv.y>skyEdge ? atmosphere(uv,uv.y-skyEdge)*.96 : waves(uv,skyEdge);
  } else {
    float u=max(.0,depth);
    float flicker=fBm(vec2(44.*x/(.63+u),u+uTime*.044));
    float glint=.27+.92*flicker;
    c = mix(vec3(.021,.097,.134),vec3(.0,.001,.002),smoothstep(.0,.9,u));
    c += vec3(.085,.288,.403)*exp(-u*4.5)*glint;
    c += vec3(.29,.416,.39)*exp(-u*48.)*glint;
    float drift=fBm(vec2(4.21*x,3.*u)+.936);
    float local=exp(-sq((x-.14*u)*3.6));
    c += vec3(.058,.095,.12)*local*(.34+.58*drift)*glint*exp(-2.9*u);
    // The distant ocean floor. Displaced layers recede toward the tiny
    // stationary pool of light at the original landing point.
    float rock=fBm(vec2(x*14.,2.57));
    float ledge=fBm(vec2(38.*x,.32));
    float abyss=.14*pow(max(.0,abs(x)-.028),.773);
    float lip=abyss*(.61+.81*rock+.34*ledge)-.007;
    float d = y-lip;
    float contour = smoothstep(-.002,.0,d);
    float rim=exp(-abs(d)*57.);
    vec3 bottom = vec3(.009,.019,.025)*(1.+c.r)*(.11+rock*.56+rim*ledge);
    bottom *= .065+.93*exp(-max(.0,-d)*18.);
    c = mix(bottom,c,contour);
    c += vec3(.091,.099,.093)*rim*exp(-abs(x)*9.7)*(.41+.56*rock);
    // The light remains enlarged just enough to find the submersible.
    float beam=exp(-sq(y/(.0023+.092*abs(x))))*exp(-22.*abs(x))*(1.-smoothstep(-.019,.014,x));
    c+=vec3(.36,.357,.248)*beam;
    vec2 delta=vec2(x,y);
    c+=vec3(1.,.663,.284)*(.73*exp(-174.*length(delta))+.18*exp(-51.*length(delta)));
    c+=vec3(1.,.88,.68)*exp(-sq(429.*length(delta)))*3.7;
    // A fine capped line lies next to the length of water still visible.
    float gap = bounds.z*(1.-summit/trenchDepth);
    float pitch = 1./uFrame.y;
    float end = min(abs(y),abs(y-gap));
    float rail = (1.-smoothstep(.42*pitch,1.47*pitch,abs(x-.032)))*step(.0,y)*step(y,gap);
    float caps = (1.-smoothstep(.59*pitch,1.46*pitch,end))*step(abs(x-.032),.0075);
    c = mix(c,vec3(1.,.523,.294),max(caps,rail)*smoothstep(.859,.984,uCompare));
  }
  float glow = .37+.63*exp(-1.82*abs(x));
  c*=glow;
  c*=1.-.72*smoothstep(.0,.27,uv.y-line);
  gl_FragColor=vec4(finish(c),smoothstep(.08,.53,uCompare));
}`

export class HeightComparison {
  private layer = new T.Scene()
  private bounds = { value:new T.Vector4() }
  private anchor = new T.Vector3()
  private requested = false
  private ready = false
  private uniforms
  constructor(private u:Uniforms) {
    this.uniforms = { ...u, bounds:this.bounds }
    const screen = new T.Mesh(
      new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)),
      new T.ShaderMaterial({uniforms:this.uniforms,depthTest:false,depthWrite:false,transparent:true,
        vertexShader:planeVertex,fragmentShader:backdrop}),
    )
    screen.frustumCulled=false
    screen.renderOrder=-2
    this.layer.add(screen)
  }

  async load(signal:AbortSignal) {
    if(this.requested) return false
    this.requested = true
    const geometry=await unpackSummit(await readAsset(relief,signal))
    if(signal.aborted){ geometry.dispose(); return false }
    const mountain = new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:this.uniforms,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,transparent:true,
    }))
    mountain.frustumCulled=false
    mountain.material.forceSinglePass=true
    this.layer.add(mountain)
    this.ready=true
    return true
  }
  get prepared() { return this.ready }
  render(gl:T.WebGLRenderer,camera:T.PerspectiveCamera,tall:boolean,low:boolean) {
    if (!this.ready || this.u.uCompare.value<=0) return
    // While pulling back, the point at the foot of the depth section
    // is the projected lamp itself. It only settles once the hull recedes.
    const p=this.anchor.set(SOURCE_X,SOURCE_Y,SOURCE_Z).project(camera)
    const fixed=ease(.37,.68,this.u.uCompare.value)
    const y=T.MathUtils.lerp(.5+.5*p.y,tall ? .218 : low ? .228 : .178,fixed)
    const x=T.MathUtils.lerp(.5+.5*p.x,tall ? .5 : .62,fixed)
    const top=tall ? .675 : .866
    this.bounds.value.set(x,y,top-y,tall ? 1.13 : 1.27)
    const auto=gl.autoClear
    gl.autoClear=false
    gl.clearDepth()
    gl.render(this.layer,camera)
    gl.autoClear=auto
  }
  dispose() {
    this.layer.traverse(o=>{ if(o instanceof T.Mesh){o.material.dispose();o.geometry.dispose()} })
  }
}
