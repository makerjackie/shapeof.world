import * as T from 'three'
import { fallLevel, slip } from './camera'
import { SOURCE_X, SOURCE_Y } from './model'
import { sequence, Shapes } from './organic'
import { skeleton, WHALE_X } from './whale'
import { water, type Uniforms } from './water'

const vertex = /* glsl */`
attribute float kind;
varying vec3 p, n, positionLocal;
varying float layer;
void main(){
  p = (modelMatrix*vec4(position,1.)).xyz;
  positionLocal = position;
  n = normal;
  layer = kind;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`

const fragment = water + /* glsl */`
varying vec3 p, n, positionLocal;
varying float layer;
uniform mat4 shadowProjection;
uniform sampler2D shadowImage;
uniform float shelf;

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
void main() {
  vec3 q = positionLocal;
  vec3 eye = cameraPosition-p;
  float d = length(eye);
  float feather = (1.-smoothstep(11.,16.,length(q.xz+vec2(10.,.0))));
  if(shelf>.5) feather *= smoothstep(.0,2.38,-q.x-4.915)*uShelf;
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
    if (shelf > .5) {
      vec2 a = (q.xz-vec2(${WHALE_X},.46))*vec2(.58,.18);
      ao *= 1.-.56*exp(-dot(a,a));
      ao *= smoothstep(.69,2.64,-q.x-4.813);
    } else {
      // Broad occlusion under the fairing and two segmented runners.
      vec2 r = vec2(max(.0,abs(q.x)-2.04), q.z);
      float shoe = length(vec2(max(.0,abs(q.x-.065)-2.75),abs(q.z)-.776));
      float keel = exp(-dot(r,r)*.68);
      float basket = exp(-sq(q.x+4.4)*1.42-sq(q.z)*1.34);
      float shadow = (1.-.93*exp(-6.8*max(.0,shoe-.118)))*(1.-.78*keel)*(1.-.81*basket);
      ao *= mix(shadow,1.,smoothstep(.0,1.56,uAltitude));
    }
  } else if (layer < 1.5) {
    // Eroded ivory with a darker porous core and patches of bacterial film.
    vec2 stain = q.xz+vec2(q.y*.79,-q.y*1.162);
    float film = fBm(stain*5.15);
    float rind = smoothstep(.38,.65,film+.12*grain.x);
    float pore = smoothstep(.663,.784,fleck+grain.g*.20);
    colour = mix(vec3(.384,.226,.128),vec3(.905,.843,.688),rind);
    colour *= .91+grain.y*.32+clod.g*.26-pore*.47;
    colour *= mix(vec3(.53,.413,.32),vec3(1.),smoothstep(-.018,.37,q.y));
    N = normalize(N+grain*.23+clod*.34);
    ao = .451+.52*smoothstep(.0,.18,q.y)+.074*N.y;
    matte = .086;
  } else if (layer<2.5) {
    colour = mix(vec3(.31,.012,.008),vec3(.89,.095,.023),.56+grain.y);
    ao = .94;
  } else {
    colour = mix(vec3(.164,.117,.081),vec3(.431,.366,.258),lump+grain.r*.44);
    N = normalize(N+clod*.46);
    ao = .37+.63*smoothstep(-.021,.154,q.y);
    matte = .091;
  }

  float nl = max(.0,dot(N,L));
  vec3 incoming = searchLight(p);
  vec3 radiance;
  if(shelf>.5) {
    float visibility = shadowFactor(p,nl);
    float hot = pow(max(.0,dot(normalize(V+L),N)),19.);
    vec3 source = incoming * exp((extinction-extinction.b)*min(path,9.25)*.846)*.79;
    vec3 lit = (colour*(.068+.937*nl)+matte*hot)*(.19+.81*visibility);
    // Weak diffuse return from nearby sediment. Do not lose the far end of the skeleton.
    float spill = .17*exp(-.058*sq(q.x+11.8)-.024*sq(q.z-.84));
    radiance = (lit*source+.46*spill*colour*(.46+.54*max(.0,N.y)))*ao*uShelf;
  } else {
    float bounce = .112*exp(-.17*sq(p.x+4.94)-.21*sq(p.z)-.32*uAltitude);
    vec3 local = spotlight(p);
    radiance = (colour*(incoming*.92 + local*.36)*(.18+.82*nl)
      *exp((extinction-extinction.b)*min(path,4.96)*.63)+colour*bounce)*ao;
  }
  vec3 image = sensor(radiance*toCamera(d)*vec3(1.52,1.23,1.039));
  if(shelf>.5) image += vec3(.74,.324,0.)*max(0.,image.g-image.r)*.59;
  // Blend to the same water ray near the finite patch boundary.
  image = image*feather+shafts(-V,mix(48.,d,feather));
  gl_FragColor = vec4(finish(image),1.);
}`

function floorGeometry(plain: boolean) {
  const side = 156
  const g = new T.PlaneGeometry(plain ? 24 : 42,36,side,side)
  g.rotateX(-Math.PI/2)
  g.translate(plain ? -16.86 : -6,0,0)
  const p = g.getAttribute('position')
  const rand = sequence(1351)
  for(let i=0;i<p.count;i++) {
    const x = p.getX(i), z=p.getZ(i)
    const roll = .078*Math.sin(x*1.39+Math.cos(z*.936))+.06*Math.cos(z*1.3-x*.76)
      +.027*Math.sin(5.3*z+.84*Math.cos(x*4.66))+.049*(rand()-.5)
    const leave = plain ? Math.max(0,x+7.38+Math.cos(z*.78)*.62) : 0
    const local = plain ? Math.max(0,Math.abs(x-WHALE_X)-1.8) : Math.hypot(Math.max(0,Math.abs(x)-2.96), Math.max(0,Math.abs(z)-1))
    const height = roll*Math.min(1,(plain ? .35 : .023)+.31*local)-(.395+.084*Math.sin(z*1.43)+.115*rand())*leave**2
    p.setXYZ(i,x+.061*(rand()-.5),height,z+.061*(rand()-.5))
  }
  g.setAttribute('kind',new T.BufferAttribute(new Float32Array(p.count),1))
  g.computeVertexNormals()
  return g
}

function rubble(plain:boolean) {
  const s = new Shapes(), rand = sequence(2102)
  for(let i=0;i<669;i++){
    const x = rand()*(plain ? 12 : 19) - (plain ? 19 : 16), z=rand()*18-9
    if (plain ? Math.abs(x-WHALE_X) < 1.9 : Math.abs(x)<5 && Math.abs(z)<1.32) continue
    const r=.011+.218*rand()**6
    s.pebble([x,.012-r*.11,z],[r*.82,r*.68,r*1.52],3,.42,r>.12 ? 8:5,rand()*6.2)
  }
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

  private build(plain:boolean) {
    const target = plain ? this.plane : this.bottom
    if (plain) {
      this.shadow = new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024)})
    }
    const mat = new T.ShaderMaterial({
      uniforms: {...this.u, shadowProjection:{value:this.matrix}, shadowImage:{value:this.shadow?.depthTexture ?? null},
        shelf:{value:plain ? 1 : 0}},
      vertexShader:vertex, fragmentShader:fragment, side:T.DoubleSide,
    })
    target.add(new T.Mesh(floorGeometry(plain),mat),new T.Mesh(rubble(plain),mat))
    if (plain) {
      const model = skeleton()
      target.add(new T.Mesh(model,mat))
      this.caster = new T.Mesh(model,new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false}))
      this.shadows.add(this.caster)
    }
  }

  update(gl:T.WebGLRenderer,z:number) {
    this.plane.visible = this.u.uShelf.value>0
    this.bottom.visible = this.u.uAltitude.value < 60
    if (this.bottom.visible) {
      if(!this.bottom.children.length) this.build(false)
      this.bottom.position.y = -this.u.uAltitude.value
    }
    if(!this.plane.visible) return
    if (!this.plane.children.length) this.build(true)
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
