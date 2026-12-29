import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { ease, EVEREST, MAX_DEPTH, SOURCE_X, SOURCE_Y, SOURCE_Z } from './model'
import { INCIDENT, offset, POST_METRES, POSTS, RIGHT, TOWARDS } from './relief'
import { readAsset } from './unpack'
import { planeVertex, seaSurface, type Uniforms, water } from './water'
import relief from './art/everest.bin?url'

/** Decode elevations, not screen coordinates. The highest point is fixed
 * to the joint survey height instead of rounding it to the nearest metre. */
export async function unpackSummit(data:Uint8Array<ArrayBuffer>) {
  await MeshoptDecoder.ready
  const input = new DataView(data.buffer,data.byteOffset)
  const n = input.getUint16(0,true), metres=input.getUint16(2,true), count=n*n
  if (n!==POSTS || metres!==POST_METRES) throw new Error('Unknown relief')
  const raw=new Uint8Array(count*4)
  MeshoptDecoder.decodeVertexBuffer(raw,count,4,data.subarray(4))
  const heights = new DataView(raw.buffer)
  const positions=new Float32Array(3*count), shade=new Float32Array(3*count)
  const faces:number[]=[]
  const centre = (n-1)/2
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const k=j*n+i
    const h = i===centre && j===centre ? EVEREST : heights.getUint16(k*4,true)
    positions[3*k] = offset(i)
    positions[3*k+1] = h
    positions[3*k+2] = offset(j)
    const surface=raw[4*k+3]
    shade[3*k] = raw[4*k+2]/63
    shade[3*k+1] = (surface>>5)/7
    shade[3*k+2] = (surface&31)/30 - .5
    if (i && j && (h || positions[3*(k-n-1)+1] || positions[3*(k-1)+1] || positions[3*(k-n)+1])) {
      faces.push(k-n-1,k-1,k,k-n-1,k,k-n)
    }
  }
  const g = new T.BufferGeometry().setIndex(faces)
  g.setAttribute('position',new T.BufferAttribute(positions,3))
  g.setAttribute('irradiance',new T.BufferAttribute(shade,3))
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
attribute vec3 irradiance;
uniform float uAspect,uCompare;
varying vec3 pos, N;
varying vec3 visibility;
void main(){
  const vec2 right=vec2(${RIGHT.join(',')});
  const vec2 eye=vec2(${TOWARDS.join(',')});
  pos=vec3(dot(right,position.xz),position.y,dot(eye,position.xz));
  N=vec3(dot(right,normal.xz),normal.y,dot(eye,normal.xz));
  visibility=irradiance;
  float drop=smoothstep(.16,.908,uCompare);
  float w=(1.+.14*(1.-drop))*bounds.w;
  // A shallow upward view gives the headwall depth. The summit and
  // entire reference plane stay fixed on the same vertical scale.
  float tilt=smoothstep(0.,3740.,position.y)*(1.-smoothstep(8420.,summit,position.y));
  float above=(position.y-.19*pos.z*tilt)/trenchDepth;
  float x=bounds.x+pos.x/trenchDepth*bounds.z*w/uAspect;
  float y=bounds.y+bounds.z*(1.-above+(1.-drop)*.825);
  gl_Position=vec4(x*2.-1.,y*2.-1.,-pos.z*.000068,1.);
}`
const fragment = water + units + /* glsl */`
varying vec3 pos,N;
varying vec3 visibility;
void main() {
  vec2 uv=gl_FragCoord.xy/uFrame;
  float top=bounds.y+bounds.z;
  if (uv.y>=top) discard;
  vec3 n=normalize(N);
  // The snow is on the upright terrain before inversion. Account for
  // the north-facing lee, more sheltered couloirs and exposed rock ribs.
  vec2 p=pos.xy+pos.z*vec2(.253,.071);
  float breakUp=fBm(p*.00274);
  vec2 q=vec2(p.x-.253*p.y,p.y-.224*p.x)+vec2(116.,134.)*(breakUp-.5);
  float strata=fBm(q*vec2(.0037,.0175));
  float spurs=fBm(vec2(p.x+.32*p.y+221.*breakUp,p.y)*vec2(.011,.0054));
  vec3 grain=random4(q*.039).rgb-.5;
  float shelf=smoothNoise(q*vec2(.0051,.025)+vec2(41.,spurs));
  float exposure=visibility.x;
  float rib=visibility.z;
  float north=dot(n.xz,vec2(${RIGHT[1]},${TOWARDS[1]}));
  float level=clamp(n.y,0.,1.);
  float drift=(breakUp-.5)*.41+(spurs-.5)*.31+(strata-.5)*.47+(shelf-.5)*.245;
  float climate=smoothstep(2200.,6140.,pos.y+515.*north+1450.*drift);
  float settled=level+drift*.745+.073*north+.1*(.72-exposure)-.313*rib+.079*grain.x;
  float cover=climate*smoothstep(.478,.746,settled+.021*climate);
  float seam=1.-smoothstep(.0,.094,abs(strata-.473));
  float rubble=spurs*.57+strata*.41+grain.x*.219;
  vec3 stone=mix(vec3(.026,.025,.028),vec3(.173,.162,.144),rubble);
  stone*=.48+.38*breakUp-.293*seam+.22*shelf+.72*rib;
  vec3 snow=vec3(.91,.964,1.)*(.84+.241*strata+.118*grain.g);
  vec3 albedo=mix(stone,snow,cover);

  vec3 light=normalize(vec3(${INCIDENT.join(',')}));
  float edge=pow(1.-abs(n.z),3.);
  vec3 cracks=vec3(spurs-.5,strata-.5,breakUp-.5);
  n=normalize(n+(grain*.45+cracks*1.049+vec3(.0,shelf-.5,.0)*.53)*(1.-.59*cover));
  float diffuse=max(0.,dot(n,light)+.053);
  float direct=diffuse*(.283+.717*visibility.y);
  vec3 sun=vec3(1.91,1.65,1.24)*direct;
  vec3 fill=vec3(.09,.205,.371)*(.132+.868*exposure)*(.55+.45*level);
  vec3 c=albedo*(sun+fill);
  c+=vec3(.132,.389,.622)*edge*(.174+.826*exposure)*(.59+.41*cover);
  // Light near the surface scatters into the water between the spurs.
  float haze=exp(-pos.y*.000578);
  float distanceInWater=exp(-max(0.,pos.z)*.00024);
  c*=.67+.33*smoothstep(.0,4100.,pos.y);
  c=mix(c,vec3(.045,.16,.235)*(.65+.35*exposure),.57*haze+.127*distanceInWater);
  c+=vec3(.08,.26,.327)*haze*(.32+.54*breakUp);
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
    this.bounds.value.set(x,y,top-y,tall ? .755 : .91)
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
