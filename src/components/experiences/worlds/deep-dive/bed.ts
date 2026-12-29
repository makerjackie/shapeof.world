import * as T from 'three'
import { fallLevel, slip } from './camera'
import { SOURCE_X, SOURCE_Y } from './model'
import { finish, sequence, Shapes } from './organic'
import { featherBed } from './osedax'
import { skeleton, WHALE_X } from './whale'
import { water, type Uniforms } from './water'

// Volumetric scattering is smooth over the dense shelf mesh. Evaluate the
// same light-cone integrals at its vertices and interpolate the result.
// The final bed keeps per-pixel scattering at the much nearer landing site.
const patch=/* glsl */`
#ifdef LEDGE
varying vec3 scatter;
#endif
float edgeBlend(vec3 q) {
  float weight=1.-smoothstep(11.,16.,length(q.xz+vec2(10.,.0)));
  #ifdef LEDGE
    weight*=smoothstep(.0,2.38,-q.x-4.915)*uShelf;
  #endif
  return weight;
}`

const vertex = '#define PARTICLE_VERTEX\n'+water+patch+/* glsl */`
attribute float kind;
varying vec3 p, n, positionLocal;
varying float layer;
void main(){
  p = (modelMatrix*vec4(position,1.)).xyz;
  positionLocal = position;
  n = normal;
  layer = kind;
  #ifdef LEDGE
    vec3 path=p-cameraPosition;
    float d=length(path);
    scatter=shafts(path/max(d,.001),mix(openWater(),d,edgeBlend(position)));
  #endif
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`

const fragment = water + patch + /* glsl */`
varying vec3 p, n, positionLocal;
varying float layer;
uniform mat4 shadowProjection;
uniform sampler2D shadowImage;

#ifdef LEDGE
float shadowFactor(vec3 world, float nl) {
  vec4 q = shadowProjection*vec4(world,1.);
  vec3 proj = q.xyz/q.w*.5+.5;
  if(q.w<.0 || proj.z>1. || proj.z<.0 || any(greaterThan(abs(proj.xy-.5),vec2(.499)))) return 1.;
  float cover = .0;
  float bias = .00054 + .0013*(1.-nl);
  vec2 r = vec2(.00189,0.);
  for(int k=0;k<8;k++) {
    cover += step(proj.z-bias,texture2D(shadowImage,proj.xy+r).r);
    r = mat2(.7071,.7071,-.7071,.7071)*r;
  }
  return mix(.13,1.,cover*.125);
}
#endif
// Blend three projections by the surface normal. A pore remains round on
// a sloping jaw instead of stretching into a streak on the side of a rib.
vec3 boneGrain(vec3 q,vec3 n) {
  vec3 w=n*n; w*=w; w/=dot(w,vec3(1.));
  return random4(q.yz*111.).rgb*w.x + random4(q.zx*111.).gbr*w.y
    + random4(q.xy*111.).brg*w.z;
}
void main() {
  vec3 q = positionLocal;
  vec3 eye = cameraPosition-p;
  float d = length(eye);
  float feather = edgeBlend(q);
  if(feather < .005) discard;
  vec3 V = eye/max(.025,d);
  vec3 N = normalize(n);
  if (dot(V,N)<.0) N=-N;
  vec3 L = lampHead-p;
  float path = length(L);
  L /= max(path,.01);
  vec2 sand = q.xz+q.yy*vec2(.316,.82);
  vec3 grain = random4(sand*207.).rgb-.5;
  vec3 clod = random4(sand*23.).gbr-.5;
  float lump = fBm(sand*2.+.83*clod.xz);
  float fleck = smoothNoise(sand*94.);
  float matte = .052;
  vec3 colour;
  float ao = .97;
  if (layer < .5) {
    // Very fine sediment, shallow troughs and rare sunken stones.
    float erosion = .75*fBm(sand*vec2(.49,2.98))+.25*smoothNoise(sand*18.);
    float pit = 1.-smoothstep(.0,.106,abs(smoothNoise(sand*7.3)-.54));
    float mottled = .23*grain.x+.51*clod.y+.15*pit+.31*fleck;
    N = normalize(N+vec3(clod.x,0.,clod.b)*.32+grain*.24);
    colour = mix(vec3(.086,.057,.043),vec3(.413,.337,.255),.55*lump+.45*erosion);
    colour *= (.748+mottled)*(.71+.41*erosion);
    colour += .123*smoothstep(.54,.89,grain.y+clod.z);
    ao = .9;
    #ifdef LEDGE
      vec2 a = (q.xz-vec2(${WHALE_X},.46))*vec2(.58,.18);
      ao *= 1.-.56*exp(-dot(a,a));
      ao *= smoothstep(.69,2.64,-q.x-4.813);
    #else
      // Broad occlusion under the fairing and two segmented runners.
      vec2 r = vec2(max(.0,abs(q.x)-2.04), q.z);
      float shoe = length(vec2(max(.0,abs(q.x-.065)-2.75),abs(q.z)-.776));
      float keel = exp(-dot(r,r)*.68);
      float basket = exp(-sq(q.x+4.4)*1.42-sq(q.z)*1.34);
      float shadow = (1.-.93*exp(-6.8*max(.0,shoe-.118)))*(1.-.78*keel)*(1.-.81*basket);
      ao *= mix(shadow,1.,smoothstep(.0,1.56,uAltitude));
    #endif
  } else if (layer<2.5) {
    float shelter=layer-1.;
    float underside=1.-smoothstep(-.45,.77,N.y);
    float bedded=1.-smoothstep(.0,.19,q.y);
    vec3 aged=boneGrain(q*.039,N)-.5;
    vec3 cells=boneGrain(q*.563,N);
    vec3 tiny=boneGrain(1.87*q+.655,N);
    // Warm marrow tones show through the worn cortex. The leading edges
    // get polished, the protected lower faces retain a layer of brown silt.
    float silt=clamp(.89*shelter+.47*underside+.48*bedded,0.,1.);
    silt=smoothstep(.0,.957,silt+(.118+.22*silt)*aged.r);
    float pores=smoothstep(.703,.889,cells.r+.123*(tiny.b-.5));
    float high=smoothstep(.39,1.,N.y)*(1.-shelter);
    vec3 enamel=mix(vec3(.365,.303,.215),vec3(.557,.497,.398),high);
    colour=mix(enamel,vec3(.109,.059,.028),silt);
    colour*=.794+.221*cells.g+.163*tiny.g-.334*pores+.156*aged.g;
    N=normalize(N+.18*(cells-.5)+.181*(tiny-.5)+.13*aged);
    ao=.975-.27*shelter-.31*bedded;
    matte=.016;
  } else {
    colour = mix(vec3(.164,.117,.081),vec3(.431,.366,.258),lump+grain.r*.44);
    N = normalize(N+clod*.46);
    ao = .37+.63*smoothstep(-.021,.154,q.y);
    matte = .091;
  }

  float nl = max(.0,dot(N,L));
  vec3 incoming = searchLight(p);
  vec3 radiance;
  #ifdef LEDGE
    float visibility = shadowFactor(p,nl);
    float hot = pow(max(.0,dot(normalize(V+L),N)),19.);
    vec3 source = incoming * exp((extinction-extinction.b)*min(path,9.25)*.846)*.79;
    vec3 lit = (colour*(.068+.937*nl)+matte*hot)*(.19+.81*visibility);
    // Weak diffuse return from nearby sediment. Do not lose the far end of the skeleton.
    float spill = .17*exp(-.058*sq(q.x+11.8)-.024*sq(q.z-.84));
    radiance = (lit*source+.46*spill*colour*(.46+.54*max(.0,N.y)))*ao*uShelf*exp(.029*max(.0,uBalance-22.4));
  #else
    float bounce = .112*exp(-.17*sq(p.x+4.94)-.21*sq(p.z)-.32*uAltitude);
    vec3 local = spotlight(p);
    radiance = (colour*(incoming*.92 + local*.36)*(.18+.82*nl)
      *exp((extinction-extinction.b)*min(path,4.96)*.63)+colour*bounce)*ao;
  #endif
  vec3 image = sensor(radiance*toCamera(d)*vec3(1.52,1.23,1.039));
  // Blend to the same water ray near the finite patch boundary.
  #ifdef LEDGE
    image += vec3(1.16,.218,0.)*max(0.,image.g-image.r)*mix(.59,1.16,float(layer>.5 && layer<2.5));
  #else
    vec3 scatter=shafts(-V,mix(openWater(),d,feather));
  #endif
  image = image*feather+scatter;
  gl_FragColor = vec4(finish(image),1.);
}`

// Spread the first plane allocation, displacement and normal calculation
// over existing frames. The same iterator can be exhausted on a depth jump.
function* floorGeometry(plain: boolean) {
  const side = 156
  const g = new T.PlaneGeometry(plain ? 24 : 42,36,side,side)
  yield
  g.rotateX(-Math.PI/2)
  g.translate(plain ? -16.86 : -6,0,0)
  const p = g.getAttribute('position')
  const rand = sequence(1351)
  for(let i=0;i<p.count;i++) {
    if(i%6144===0) yield
    const x = p.getX(i), z=p.getZ(i)
    const roll = .078*Math.sin(x*1.39+Math.cos(z*.936))+.06*Math.cos(z*1.3-x*.76)
      +.027*Math.sin(5.3*z+.84*Math.cos(x*4.66))+.049*(rand()-.5)
    const leave = plain ? Math.max(0,x+7.38+Math.cos(z*.78)*.62) : 0
    const local = plain ? Math.max(0,Math.abs(x-WHALE_X)-1.8) : Math.hypot(Math.max(0,Math.abs(x)-2.96), Math.max(0,Math.abs(z)-1))
    const height = roll*Math.min(1,(plain ? .35 : .023)+.31*local)-(.395+.084*Math.sin(z*1.43)+.115*rand())*leave**2
    p.setXYZ(i,x+.061*(rand()-.5),height,z+.061*(rand()-.5))
  }
  g.setAttribute('kind',new T.BufferAttribute(new Float32Array(p.count),1))
  yield
  g.computeVertexNormals()
  return g
}

function* rubble(plain:boolean) {
  const s = new Shapes(), rand = sequence(2102)
  for(let i=0;i<669;i++){
    if(i>0 && i%180===0) yield
    const x = rand()*(plain ? 12 : 19) - (plain ? 19 : 16), z=rand()*18-9
    if (plain ? Math.abs(x-WHALE_X) < 1.9 : Math.abs(x)<5 && Math.abs(z)<1.32) continue
    const r=.011+.218*rand()**6
    s.pebble([x,.012-r*.11,z],[r*.82,r*.68,r*1.52],3,.42,r>.12 ? 8:5,rand()*6.2)
  }
  yield
  return s.build()
}

/** The shelf ends to one side of the vehicle. The final bed is below the
 * runners instead. Only the bones cast a dynamic lamp shadow on the shelf. */
export class Bed {
  readonly group = new T.Group()
  private shadow?: T.WebGLRenderTarget
  private camera = new T.PerspectiveCamera(95,1,.8,32)
  private shadows = new T.Scene()
  private caster?: T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  private plane = new T.Group()
  private bottom = new T.Group()
  private matrix = new T.Matrix4()
  private height = NaN
  constructor(private u:Uniforms) {
    this.group.add(this.plane,this.bottom)
    this.plane.visible = this.bottom.visible = false
  }

  readonly shelfModel = this.build(true)
  readonly floorModel = this.build(false)
  private *build(plain:boolean) {
    const target = plain ? this.plane : this.bottom
    if (plain) {
      this.shadow = new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024)})
    }
    const mat = new T.ShaderMaterial({
      defines: plain ? { LEDGE:1 } : {},
      uniforms: {...this.u, shadowProjection:{value:this.matrix}, shadowImage:{value:this.shadow?.depthTexture ?? null}},
      vertexShader:vertex, fragmentShader:fragment, side:T.DoubleSide,
    })
    target.add(new T.Mesh(yield* floorGeometry(plain),mat))
    yield
    target.add(new T.Mesh(yield* rubble(plain),mat))
    if (plain) {
      yield
      const { geometry, plumes }=yield* skeleton()
      target.add(new T.Mesh(geometry,mat),featherBed(plumes,this.u))
      this.caster = new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false}))
      this.shadows.add(this.caster)
    }
  }

  update(gl:T.WebGLRenderer,z:number) {
    this.plane.visible = this.u.uShelf.value>0
    this.bottom.visible = this.u.uAltitude.value < 60
    if (this.bottom.visible) {
      if (this.bottom.children.length<2) finish(this.floorModel)
      this.bottom.position.y = -this.u.uAltitude.value
    }
    if(!this.plane.visible) return
    if (!this.caster) finish(this.shelfModel)
    const level = this.plane.position.y = fallLevel(z)
    if (this.height === level) return
    this.height = level
    this.caster!.position.y = level
    this.caster!.position.x = this.plane.position.x = -slip(z)
    this.camera.position.set(SOURCE_X,SOURCE_Y,.06)
    this.camera.lookAt(WHALE_X-slip(z),level+.42,.76)
    this.camera.updateMatrixWorld()
    this.matrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse)
    gl.setRenderTarget(this.shadow!)
    gl.render(this.shadows,this.camera)
    gl.setRenderTarget(null)
  }
  dispose() {
    this.shadow?.dispose()
    this.caster?.material.dispose()
  }
}
