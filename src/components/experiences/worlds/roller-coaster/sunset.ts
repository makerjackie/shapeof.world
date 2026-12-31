import * as T from 'three'
import { seed, V } from './geometry'

// The same sun lights the park, the glitter path, the brass and the cloud undersides.
export const SUN = V(-0.608, 0.092, -1).normalize()
export const SEA = -19
const quad = /* glsl */ `
varying vec2 q;
void main(){ q = uv; gl_Position=vec4(position.xy, 1., 1.); }
`
const clouds = /* glsl */ `
varying vec2 q;
uniform sampler2D grain;
uniform vec3 sun;
const float PI = 3.14159265;
float noise(vec2 p) { return texture2D(grain,p/256.,-10.).r; }
float fbm(vec2 p) {
  float a=.51, v=0.;
  for(int i=0;i<7;i++) {
    v+=a*noise(p);
    p=mat2(1.68,1.22,-1.22,1.68)*p+31.6;
    a*=.495;
  }
  return v;
}
float density(vec2 p) {
  float n=fbm(p*vec2(.68,1.25));
  n+=.29*fbm(p*vec2(.23,2.6)+16.);
  return smoothstep(.49,.81,n);
}
// A panoramic cloud field is computed just once, not at every frame of the ride.
void main(){
  float az=(q.x-.5)*2.*PI, h=q.y*q.y*1.52;
  vec3 d=vec3(sin(az)*cos(h),sin(h),-cos(az)*cos(h));
  float radius=length(d-sun), s=pow(max(dot(sun,d),0.),3.);
  vec3 haze=mix(vec3(.91,.47,.37),vec3(1.,.704,.423),s);
  vec3 high=mix(vec3(.113,.189,.288),vec3(.238,.309,.474),s);
  vec3 mid=mix(vec3(.391,.396,.562),vec3(.685,.475,.493),s);
  vec3 sky=mix(haze,mid,smoothstep(.01,.275,h));
  sky=mix(sky,high,1.-exp(-2.7*max(0.,h-.22)));
  vec2 uv=d.xz/(d.y+.14);
  float hazeVeil=fbm(vec2(uv.x*1.7,uv.y*8.)+5.);
  vec2 base=uv*vec2(2.77,3.18)+vec2(30.,27.)+hazeVeil*.287;
  float filament=fbm(uv*vec2(3.77,25.67)+vec2(0.,.84*hazeVeil));
  float densityA=density(base), edge=density(base+sun.xz*.16);
  float edgeB=density(base+sun.xz*.55);
  float cloud=densityA*smoothstep(.013,.095,h);
  float shade=clamp(.53*edge+.25*edgeB+.45*densityA-.16,0.,1.);
  vec3 light=mix(vec3(1.,.50,.30),vec3(1.,.773,.47),s*.87);
  vec3 dark=mix(vec3(.447,.258,.327),vec3(.159,.161,.296),smoothstep(.034,.53,h));
  vec3 body=mix(light,dark,shade);
  body+=.09*pow(hazeVeil,3.);
  float streak=smoothstep(.4,.73,filament)*smoothstep(.01,.14,h);
  sky=mix(sky,mix(light,body,.57),streak*.41);
  sky=mix(sky,body,cloud*.76);
  sky+=vec3(1.,.60,.26)*(.26*exp(-radius*6.)+.41*exp(-radius*22.))*(1.-cloud*.52);
  gl_FragColor=vec4(sky,1.);
}
`

export const horizon = /* glsl */ `
uniform sampler2D skyMap,grain;
uniform float night,festival;
uniform vec3 sun;
const float PI=3.14159265;
vec3 skyAt(vec3 d, float blur) {
  float az=atan(d.x,-d.z)/(2.*PI)+.5;
  float h=sqrt(asin(clamp(d.y,0.,1.))/1.52);
  vec3 day=texture2DLodEXT(skyMap,vec2(az,h),blur).rgb;
  vec3 dusk=vec3(.039,.058,.124)+day*vec3(.167,.196,.28)+vec3(.168,.044,.031)*exp(-h*8.);
  return mix(day,dusk,night);
}
float dust(vec2 p) { return texture2D(grain,p/256.).g; }
`.replace('texture2DLodEXT', 'textureLod')

const coast =
  /* glsl */ `
varying vec2 q;
uniform mat4 unproject,viewWorld,fromSun;
uniform sampler2D shadow;
uniform float seconds,seaLevel,focus;
` +
  horizon +
  /* glsl */ `
vec2 ripples(vec2 p, float t) {
  vec2 r=vec2(0.);
  float a=.64;
  mat2 rotate=mat2(1.67,1.13,-1.13,1.67);
  for(int i=0;i<5;i++){
    r+=a*(texture2D(grain, (p+vec2(t,.35*t))/256.).rb-.5);
    p=rotate*p; t*=-1.24; a*=.62;
  }
  return r;
}
float hills(float x){
  return dust(vec2(x*4.,6.3))*.032+dust(vec2(33.,x*12.))*.019+dust(vec2(x*32.,2.))*.011
    +dust(vec2(x*98.,18.))*.006+dust(vec2(10.,x*379.))*.002;
}
vec3 headland(float az, float h, vec3 sky, float blur) {
  float elev = hills(az+6.35)*smoothstep(.045,1.27,abs(az-.56))+.004;
  float nearHill = max(0.,hills(az-.08)-.007) * smoothstep(.18,1.03,abs(az-.26));
  vec3 far=mix(vec3(.479,.295,.414),skyAt(normalize(vec3(sin(az),0.,-cos(az))),4.),.34);
  vec3 close=vec3(.203,.188,.28)+.06*max(0.,1.-h*29.);
  sky=mix(far,sky,smoothstep(elev-blur,elev+blur,h));
  return mix(close,sky,smoothstep(nearHill-blur,nearHill+blur,h));
}
void main(){
  vec3 d=normalize(mat3(viewWorld)*(unproject*vec4(q*2.-1.,1.,1.)).xyz);
  float az=atan(d.x,-d.z), h=d.y, soft=.00065+.0015*focus;
  vec3 sky=skyAt(d,focus*.94);
  float dist=length(d-sun);
  sky+=(vec3(.62,.92,1.)*(1.-smoothstep(.009,.0099+soft,dist))+vec3(.6,.47,.31)*exp(-dist*80.))*(1.-smoothstep(.02,.72,night));
  if(night>.2&&h>0.){
    vec2 at=d.xz*337.;
    vec2 cell=floor(at), pixel=fract(at)-.5;
    float star=smoothstep(.982,1.,textureLod(grain,(cell+.5)/256.,0.).r);
    sky+=vec3(.8,.86,1.)*exp(-dot(pixel,pixel)*51.)*star*smoothstep(.02,.26,h)*night;
  }
  vec3 mountains=headland(az,h,sky,soft);
  sky=mix(mountains,mountains*vec3(.37,.45,.57),night*(1.-smoothstep(.026,.084,h)));
  if(h>=soft){
    gl_FragColor=vec4(sky+.0045*(dust(gl_FragCoord.xy*1.7)-.5),1.);
    return;
  }
  float depth=(seaLevel-cameraPosition.y)/min(-.0004,h);
  vec2 p=cameraPosition.xz+d.xz*depth;
  vec2 waves=ripples(p*vec2(.49,1.35),seconds*.95);
  vec2 chop=ripples(p*vec2(.094,.28)-seconds*.054,seconds*.21);
  float w=.63*waves.x+.37*chop.x;
  vec3 n=normalize(vec3(.13*waves.y+.1*chop.y,1.,.15*w));
  vec3 r=reflect(d,n);
  vec3 reflected=headland(az+waves.y*.05,abs(r.y),skyAt(r,2.8+focus),.012);
  float sunStrip=abs(az-atan(sun.x,-sun.z)+.09*waves.y+.047*chop.x);
  vec3 water=mix(vec3(.056,.116,.201),vec3(.223,.316,.371),.5+.52*w+.3*chop.x);
  float fresnel=pow(1.-clamp(dot(-d,n),0.,1.),5.);
  water=mix(water,reflected*vec3(.96,.87,.92),(.21+.625*fresnel));
  water+=vec3(1.,.479,.148)*.242*exp(-sunStrip*7.-abs(h)*4.);
  float glint=exp(-pow(20.*sunStrip,2.)-pow(abs(r.y-sun.y)*15.,2.));
  water+=vec3(1.,.74,.425)*glint*1.02;
  water+=vec3(1.,.591,.234)*exp(-sunStrip*17.)*smoothstep(.03,.338,w)*exp(h*4.17);
  water+=vec3(.133,.129,.139)*smoothstep(.23,.475,w)*smoothstep(.08,.24,-h);
  if(p.x>-110. && p.x<269. && abs(p.y)<45. && h<-.05){
    float nearCliff=12.+3.35*sin(.097*p.x+.38)+1.26*sin(.337*p.x+.125)+6.*smoothstep(129.,140.,p.x);
    float farCliff=14.+3.34*sin(.072*p.x+.57)+2.05*cos(.227*p.x);
    float rim=abs(p.y)-(p.y>0.?nearCliff:farCliff);
    float surf=rim-9.4+chop.y*3.6;
    float foam=exp(-.113*surf*surf)*smoothstep(-.19,.31,w+.32*chop.y);
    water=mix(water,vec3(.724,.677,.688),foam*.79);
    water+=vec3(.064,.049,.03)*exp(-.13*abs(rim-10.));
  }
  // Land and track use the same light-space depth test on the water. With the sun
  // this low, the receiver can be beyond the far plane of the caster camera.
  vec3 receiver=(fromSun*vec4(p.x,seaLevel,p.y,1.)).xyz*.5+.5;
  if(all(lessThan(abs(receiver.xy-.5),vec2(.499))) && receiver.z>0.){
    float caster=texture2D(shadow,receiver.xy).r;
    float shade=1.-smoothstep(min(.9998,receiver.z-.0001),min(.99999,receiver.z),caster);
    water*=1.-.204*shade;
  }
  water=mix(water,vec3(.014,.026,.068)+water*vec3(.171,.224,.351),night);
  // The tiny amber windows reflected off the wind-ruffled water under the boardwalk.
  vec2 dock=p-vec2(-197.,-140.);
  float glimmer=pow(abs(sin((dock.x-.49*dock.y+chop.x*4.)*.7)),17.);
  float shaft=exp(-abs(dock.y+.89*dock.x)*.093)*(1.-smoothstep(22.,31.,abs(dock.x)));
  water+=vec3(1.,.546,.153)*shaft*glimmer*smoothstep(-.19,.25,w)*.68;
  vec3 c=mix(water,sky,smoothstep(-soft,soft,h));
  c+=.0045*(dust(gl_FragCoord.xy*1.7)-.5);
  gl_FragColor=vec4(c,1.);
}
`

export function sky(gl: T.WebGLRenderer) {
  const rand = seed(9473),
    values = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < values.length; i++) values[i] = rand() * 256
  const noise = new T.DataTexture(values, 256, 256)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.generateMipmaps = noise.needsUpdate = true
  const map = new T.WebGLRenderTarget(3072, 512, {
    wrapS: T.RepeatWrapping,
    generateMipmaps: true,
    depthBuffer: false,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const plane = new T.PlaneGeometry(2, 2),
    sun = { value: SUN },
    grain = { value: noise }
  const make = new T.ShaderMaterial({
    uniforms: { grain, sun },
    fragmentShader: clouds,
    vertexShader: quad,
    depthTest: false,
    depthWrite: false,
  })
  const picture = new T.Mesh(plane, make)
  picture.frustumCulled = false
  gl.setRenderTarget(map)
  gl.render(picture, new T.Camera())
  gl.setRenderTarget(null)
  make.dispose()
  const uniforms = {
    skyMap: { value: map.texture },
    grain,
    sun,
    seconds: { value: 0 },
    focus: { value: 0 },
    night: { value: 0 },
    festival: { value: -1 },
  }
  const background = new T.ShaderMaterial({
    uniforms: { ...uniforms, unproject: { value: new T.Matrix4() }, viewWorld: { value: new T.Matrix4() }, seaLevel: { value: SEA } },
    vertexShader: quad,
    fragmentShader: coast,
    depthWrite: false,
    depthTest: true,
  })
  picture.material = background
  picture.layers.set(1)
  picture.renderOrder = 10
  return {
    picture,
    uniforms,
    update(cam: T.Camera) {
      background.uniforms.unproject.value.copy(cam.projectionMatrixInverse)
      background.uniforms.viewWorld.value.copy(cam.matrixWorld)
    },
    dispose() {
      background.dispose()
      map.dispose()
      noise.dispose()
    },
  }
}
