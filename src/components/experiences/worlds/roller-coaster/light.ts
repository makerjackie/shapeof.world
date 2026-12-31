import * as T from 'three'
import { horizon, SUN, type sky } from './sunset'
import { V, type Point } from './geometry'

const vertex = /* glsl */ `
attribute vec3 albedo,surface,pattern;
varying vec3 colour,wp,wn,local;
varying vec2 kind;
flat varying float finishId;
void main() {
  vec4 p=vec4(position,1.);
  vec3 n=normal;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    n=mat3(instanceMatrix)*n;
  #endif
  wp=(modelMatrix*p).xyz;
  wn=mat3(modelMatrix)*n;
  local=pattern;
  // A material ID is categorical. Interpolation between grass (4) and
  // rock (8) would pass through the light bulb finish (5).
  colour=albedo; kind=surface.xy; finishId=surface.z;
  #ifdef USE_INSTANCING_COLOR
    colour*=instanceColor;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}
`
const fragment =
  /* glsl */ `
varying vec3 colour,wp,wn,local;
varying vec2 kind;
flat varying float finishId;
uniform mat4 fromSun;
uniform sampler2D shadow;
uniform vec2 penumbra;
uniform float focus;
` +
  horizon +
  /* glsl */ `
float lightAt(vec3 n) {
  // Offset on the normal in world units so one bias works on both steep and low slopes.
  vec3 p=(fromSun*vec4(wp+n*penumbra.y,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(p-.5),vec3(.499)))) return 1.;
  vec2 d=vec2(.75,.33)*penumbra.x;
  float z=p.z-.000018;
  vec4 samples=vec4(texture2D(shadow,p.xy+d).r,texture2D(shadow,p.xy-d).r,
    texture2D(shadow,p.xy+vec2(-d.y,d.x)).r,texture2D(shadow,p.xy+vec2(d.y,-d.x)).r);
  return dot(smoothstep(vec4(z-.000025),vec4(z+.000025),samples),vec4(.25));
}
vec3 skyLight(vec3 r,float rough) {
  vec3 sky=skyAt(r,rough*5.+1.);
  float wall=smoothstep(-.032-rough*.46,.024+rough*.26,r.y);
  // From a polished surface the bright band of low sky and the dark sea are almost adjacent.
  vec3 water=mix(vec3(.11,.071,.059),vec3(.028,.041,.07),smoothstep(-.68,-.1,r.y));
  float horizonBand=1.-smoothstep(.02,.092+rough*.27,abs(r.y-.077));
  float timber=1.-smoothstep(.015,.083+rough*.27,abs(r.y+.415+.116*r.z));
  float glitter=pow(max(dot(r.xz,sun.xz),0.),18.);
  water+=vec3(.61,.368,.197)*glitter*exp(3.7*r.y);
  water+=vec3(.812,.674,.463)*timber*(1.-rough);
  vec3 vault=sky*sky*(1.07+.95*sky)+vec3(.064,.096,.153);
  float rim=1.-smoothstep(.008,.035+.24*rough,abs(r.y-.41-r.x*.21));
  vault+=vec3(.98,.93,.85)*rim*(1.-rough)*(.78+.23*r.x);
  float glints=pow(max(0.,cos(r.x*67.+r.z*7.)),32.)*exp(-abs(r.y+.155)*54.);
  water+=vec3(2.9,1.7,.83)*glints*(1.-rough);
  return mix(water,vault,wall)+vec3(1.01,.815,.596)*horizonBand*(1.-rough);
}
vec3 film(vec3 x) {
  // A quiet toe and a soft shoulder keep narrow brass highlights from clipping to white.
  x=max(x-.006,vec3(0.));
  vec3 c=x*(2.04*x+.21)/(x*(1.93*x+.73)+.17);
  return pow(c,vec3(.48));
}
void main(){
  vec3 eye=cameraPosition-wp;
  float depth=length(eye);
  vec3 v=eye/depth;
  vec3 n=normalize(wn);
  if(dot(v,n)<0.) n=-n;
  vec3 c=colour;
  float rough=kind.x, metal=kind.y;
  vec2 uv=local.xy;
  float grainA=dust(uv*265.)-.5, grainB=dust(uv*31.)-.5;
  int type=int(finishId+.1);
  if(type==1){
    float knot=dust(uv*vec2(3.3,7.));
    float rings=sin(236.*uv.y+9.*knot+grainB*2.3);
    float fibres=dust(uv*vec2(3.,127.));
    float ao=local.z>.01 ? .67+.33*smoothstep(.012,.18,min(uv.x,local.z-uv.x)) : 1.;
    float wear=smoothstep(.73,.86,.66*fibres+.34*knot);
    c=mix(c,vec3(.329,.175,.081),wear*.83);
    c*=ao*(.832+fibres*.24+rings*.044+grainA*.19+grainB*.21);
    rough+=.12*rings+.13*grainB;
  }else if(type==11){
    // Turned beech. Sample the growth rings in the plane perpendicular to the grain.
    float r=length(uv + vec2(.084,.05) + .005*sin(45.*local.z+uv.x*21.));
    float lines=sin(565.*r+3.4*dust(uv*18.)+.36*grainA);
    float pores=dust(vec2(r*330.,14.*local.z+6.*sin(uv.y*5.)));
    c*=.93+.08*lines+.24*(pores-.46)+.076*grainA-.127*pow(max(0.,lines),5.);
    rough+=.055*grainA+.041*lines;
  }else if(type==12){
    float weft=sin(uv.x*490.)*sin(uv.y*620.);
    c*=.983+.108*grainA+.051*weft;
    rough+=.04*grainB;
  }else if(type==7){
    float arc=length(uv-vec2(.074,.052));
    float rings=sin(arc*532.+4.*dust(uv*24.));
    c=mix(c,vec3(.33,.18,.11),.19+.089*rings+.24*grainA);
    c*=.81+.25*grainB;
  }else if(type==6){
    // Steel peeking through chipped paint, mostly small enough to vanish at a distance.
    float chip=smoothstep(.357,.43,.58*grainA+.42*grainB);
    c=mix(c,vec3(.146,.088,.06),chip);
    rough+=.097*grainA+.116*grainB+.24*chip;
    c*=.97+.08*grainA+.044*grainB;
  }else if(type==2){
    vec3 pores=texture2D(grain,uv*2.7).rgb-.5;
    n=normalize(n+.16*pores);
    c*=.93+grainA*.14+.07*sin(380.*uv.y+23.*grainB);
    rough+=.23*grainA;
  }else if(type==3){
    rough+=grainA*.14+grainB*.12;
    c*=.975+.06*grainB+.058*grainA;
  }else if(type==8){
    vec2 p=vec2(wp.x+.43*wp.z,wp.y);
    float erosion=dust(p*vec2(2.9,.76)), strata=dust(p*vec2(.15,3.));
    float ridge=sin(p.y*7.3+p.x*.76+2.34*dust(p*.34)+erosion*1.67);
    float streak=dust(p*vec2(1.23,.267));
    float ledge=dust(p*vec2(.067,1.18)+.071*streak);
    c*=.409+.19*erosion+.295*streak+.215*strata+.096*ridge+.227*grainB+.148*ledge;
    c=mix(c,vec3(.24,.198,.15),.13*streak);
    n=normalize(n+.367*(texture2D(grain,p*vec2(.018,.009)).xyz-.5));
  }else if(type==4){
    float big=dust(uv*.39),mid=dust(uv*1.8),tiny=dust(uv*9.);
    c*=.47+.38*big+mid*.35+tiny*.26+grainB*.32;
    n=normalize(n+.29*(texture2D(grain,uv*.036).xyz-.5));
  }else{
    c*=.987+.042*grainB+grainA*.026;
    rough+=.06*grainB+.08*grainA;
  }
  rough=clamp(rough,.1,1.);
  vec3 r=reflect(-v,n);
  float ndv=max(.002,dot(n,v)), ndl=clamp(dot(n,sun),0.,1.);
  float facing=pow(1.-ndv,5.);
  vec3 f0=mix(vec3(.045),c,metal);
  vec3 F=mix(f0,max(vec3(1.-rough),f0),facing);
  float visibility=lightAt(n);
  vec3 key=vec3(3.36,1.711,.755)*visibility*ndl;
  vec3 fill=mix(vec3(.081,.046,.046),vec3(.483,.581,.821),.5+.5*n.y);
  fill+=vec3(.195,.108,.049)*max(0.,n.x);
  float ao=.52+.48*smoothstep(-.03,1.2,wp.y);
  if(type==8){
    // The headland itself occludes the low sun on its seaward scarp. Small
    // fissures cannot see the sun even when their vertex normals point toward it.
    float rim=smoothstep(-2.4,.12,wp.y);
    key*=mix(.017,.56,rim);
    fill=(vec3(.61,.696,.894)+vec3(.16,.135,.127)*n.y)*(.72+.28*rim);
    ao=.86+.14*smoothstep(-19.,-4.,wp.y);
  }
  if(type==4){
    fill+=vec3(.065,.123,.082);
    ao=.78+.22*smoothstep(-.1,.6,wp.y);
    key=vec3(1.36,.84,.36)*visibility*(.34+1.35*ndl);
    fill*=.68+.32*visibility;
  }
  if(type==1||type==7) fill+=vec3(.209,.237,.246)*(.66+.34*n.y);
  if(type==11||type==12) fill+=vec3(.26,.218,.154);
  if(type==10) fill+=vec3(.682,.488,.128)*smoothstep(24.,83.,depth);
  // Warm spill from the rail lights catches the low edge of the enamel.
  if(type==10) {
    float edge=1.-smoothstep(.04,.29,abs(local.y-.76));
    fill+=vec3(.245,.126,.054)*(.76+edge*.27+max(0.,-n.y));
  }
  vec3 diff=c*(1.-metal*.92)*((fill*ao)*(.81+.19*visibility)+key);
  vec3 env=skyLight(r,rough)*F*(1.-rough*.52);
  vec3 h=normalize(v+sun);
  float ndh=max(0.,dot(n,h)), a=rough*rough;
  float den=1.+ndh*ndh*(a*a-1.);
  float D=a*a/max(.000003,PI*den*den);
  float b=(1.+rough)*(1.+rough)/8.;
  vec3 H=mix(f0,vec3(1.),pow(1.-max(dot(h,v),0.),5.));
  vec3 spec=key*H*D/(4.*mix(ndv,1.,b)*mix(ndl,1.,b));
  // A transparent lacquer skin on the painted steel and the car body.
  float coat=1.-smoothstep(.26,.48,rough);
  float flare=pow(max(0.,dot(r,sun)),64.);
  vec3 blaze=vec3(2.14,1.16,.43)*(1.-metal)*coat*flare*visibility;
  vec3 rgb=film(diff*(1.-F)+env*(.71+.29*visibility)+spec+blaze);
  if(type==10) rgb=mix(rgb,vec3(1.,.762,.166),.484*smoothstep(37.,122.,depth));
  float start=wp.x< -70. ? .63 : clamp(.019+wp.x*.00268,.0,.84);
  float power=festival<0. ? 1. : smoothstep(start,start+.159,festival);
  if(night>.0){
    vec3 moon=rgb*vec3(.284,.342,.497)+vec3(.018,.016,.027);
    float onPlatform=smoothstep(220.,241.,wp.x)*(1.-smoothstep(6.,13.,abs(wp.z)));
    float train=type==10||type==11||type==12 ? 1. : 0.;
    float lantern=pow(max(0.,.5+.5*cos(wp.x*1.318+.33)),3.);
    vec3 amber=rgb*vec3(.74,.55,.346)*(.32+.33*lantern+.56*max(train,onPlatform));
    rgb=mix(rgb,moon+amber*(.31+.69*power),night);
  }
  if(type==13){
    vec3 burn=vec3(1.,.072,.008), air=vec3(.055,.595,1.);
    rgb=mix(rgb,local.z>0.?burn:air,abs(local.z));
  }
  if(type==5)rgb=mix(vec3(.344,.182,.108),vec3(1.,.955,.736),power);
  // Aerial perspective is weak at the train and stronger beyond the far pier.
  if(type==8) rgb=film(diff+.023*env);
  float mist=1.-exp(-max(0.,depth-26.)*(.00071+.00218*focus));
  vec3 haze=mix(vec3(.515,.438,.562),vec3(.918,.601,.411),pow(max(0.,dot(sun,-v)),10.));
  rgb=mix(rgb,haze*(1.-night*.68),min(.84,mist));
  gl_FragColor=vec4(rgb+grainA*.005,1.);
}
`

function shadowMap(size: number) {
  return new T.WebGLRenderTarget(size, size, {
    depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
}

export class Light {
  readonly material: T.ShaderMaterial
  private sunCam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 430)
  private depth: T.WebGLRenderTarget
  private closeDepth: T.WebGLRenderTarget
  private blocker = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })
  private light = new T.Matrix4()
  private penumbra = new T.Vector2()
  constructor(skyData: ReturnType<typeof sky>, resolution: number) {
    this.sunCam.layers.enable(2)
    this.depth = shadowMap(resolution)
    // Follow a 3.75 m patch around the moving axle instead of drawing 6 m
    // of track. The texel spacing (and therefore the shadow bias) is unchanged.
    this.closeDepth = shadowMap((resolution * 3.75) / 6)
    this.material = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      side: T.DoubleSide,
      uniforms: {
        ...skyData.uniforms,
        shadow: { value: this.depth.depthTexture },
        fromSun: { value: this.light },
        penumbra: { value: this.penumbra },
      },
    })
    const sea = skyData.picture.material.uniforms
    sea.shadow = this.material.uniforms.shadow
    sea.fromSun = this.material.uniforms.fromSun
  }

  shadow(gl: T.WebGLRenderer, scene: T.Scene, center: Point, span: number) {
    const c = this.sunCam
    c.left = c.bottom = -span / 2
    c.right = c.top = span / 2
    c.position
      .copy(SUN)
      .multiplyScalar(200)
      .add(V(...center))
    c.lookAt(...center)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    this.light.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    const map = span <= 3.75 ? this.closeDepth : this.depth
    this.material.uniforms.shadow.value = map.depthTexture
    this.penumbra.set(1 / map.width, (span * 1.22) / map.width)
    scene.overrideMaterial = this.blocker
    gl.setRenderTarget(map)
    gl.render(scene, c)
    gl.setRenderTarget(null)
    scene.overrideMaterial = null
  }
  dispose() {
    this.depth.dispose()
    this.closeDepth.dispose()
    this.material.dispose()
    this.blocker.dispose()
  }
}

const pointVS = /* glsl */ `
attribute float radius;
varying float fac;
uniform float scale,festival,night;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*p;
  float size=scale*radius/(-p.z);
  gl_PointSize=clamp(size,5.,138.);
  float x=(modelMatrix*vec4(position,1.)).x;
  float start=x< -70. ? .63 : clamp(.019+x*.00268,.0,.84);
  float power=festival<0. ? 1. : smoothstep(start,start+.159,festival);
  fac=clamp(size/13.,.067,1.)*power*(1.+night*1.21);
  gl_PointSize*=1.+.45*night;
  gl_Position.z-=.000002*gl_Position.w;
}
`
const pointFS = /* glsl */ `
varying float fac;
void main(){
  vec2 p=gl_PointCoord-.5;
  float d=length(p);
  float a=(.94*exp(-d*d*540.)+.34*exp(-d*11.)+.064*exp(-d*d*14.))*fac;
  gl_FragColor=vec4(1.,.631,.238,a);
}
`
/** One additive pass for the haloes of an entire string of incandescent bulbs. */
export function haloMaterial() {
  return new T.ShaderMaterial({
    vertexShader: pointVS,
    fragmentShader: pointFS,
    uniforms: { scale: { value: 1000 }, night: { value: 0 }, festival: { value: -1 } },
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
}
export class Lamps {
  private xyz: number[] = []
  private radius: number[] = []
  add(p: Point, diameter: number) {
    this.xyz.push(...p)
    this.radius.push(diameter)
  }
  build(material: T.ShaderMaterial) {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geom.setAttribute('radius', new T.Float32BufferAttribute(this.radius, 1))
    const lights = new T.Points(geom, material)
    lights.layers.set(1)
    return lights
  }
}
