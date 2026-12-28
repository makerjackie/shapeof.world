/** Predawn light over the central Pacific. The cloud layers and waves
 * live in metres in the same frame as the capsule (east, up, south).
 * Write ocean depth before the hardware so a floating hull is submerged. */
import * as T from 'three'
import { cloud3 } from './fire'
import { lookGlsl, lookUniforms, setLook } from './planets'
import { Fill, over } from './stage'

export const swell = (t: number) => .23 * Math.sin(1.43 * t) + .107 * Math.sin(.94 * t + 2.9) + .067 * Math.sin(2.32 * t - .9)

const water = (slices: number) => /* glsl */`
precision highp float;
varying vec2 vUv;
${lookGlsl}
${cloud3}
uniform vec3 uEye, uSun;
uniform float uTime, uImpact, uAltitude, uHeight, uOpacity;
uniform vec2 uDepth;
const vec3 haze = vec3(.23,.297,.397);
const vec3 coral = vec3(.96,.357,.112);

vec3 sky(vec3 d) {
  float dawn = smoothstep(-.17,.005,uSun.y);
  float height = max(0.,d.y);
  float high = smoothstep(200.,13500.,uHeight);
  vec3 zenith = mix(vec3(.014,.042,.103),vec3(.002,.012,.04),high);
  float east = max(0.,dot(uSun,d));
  vec3 light = mix(haze,zenith,pow(height,.49)) * (.42+.54*dawn);
  float rim = exp(-height * mix(7.1,24.,high));
  light += rim * (coral*.31 + vec3(.22,.14,.12)) * pow(east,5.)*(.35+dawn);
  light += (vec3(.45,.27,.157)*1.2) * pow(east,88.) * dawn;
  return light;
}

// A layer has a soft top and a darker underside. The low and high decks
// advect independently. Pixel footprints are coarser along the horizon.
vec3 bank(vec3 col, vec3 eye, vec3 d, float base, float thick, vec2 wind, float seed) {
  float dy = abs(d.y)<.003 ? (d.y<0.?-.003:.003) : d.y;
  vec2 times = (vec2(base,base+thick)-eye.y)/dy;
  float start = max(0.,min(times.x,times.y)), stop = min(59000.,max(times.x,times.y));
  if(stop<start)return col;
  const int N = ${slices};
  float step_ = (stop-start)/float(N);
  if(step_<.35)return col;
  float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float gain = smoothstep(-.17,.006,uSun.y);
  float toward = max(dot(d,uSun),0.);
  float glow = pow(toward,6.) * (.23+.72*gain);
  float opacity = 0.;
  vec3 cloud = vec3(0.);
  for (int i=0; i<N; i++) {
    float t = start+(float(i)+.29+jitter*.42)*step_;
    vec3 at = eye+d*t;
    float z = (at.y-base)/thick;
    vec3 p = vec3((at.xz + wind*uTime)/thick, z) + seed;
    float lobe = puff(p*.82);
    float n = puff(p*2.1 + lobe*.5);
    float fine = .72*puff(p*5.2+n)+.28*puff(p*13.1);
    float m = .5*lobe+.29*n+.21*fine;
    float edge = abs(z-.49);
    float body = smoothstep(.382,.69,m+(.25-edge)*.45);
    float lit = clamp(.28 + .65*z + .33*(n-m)-.35*body,0.,1.);
    float alpha = 1.-exp(-body * step_ / thick * 2.74);
    vec3 local = mix(vec3(.034,.056,.103),vec3(.34,.392,.493),lit)*(.68+gain*.59);
    local += mix(vec3(.061,.043,.035),vec3(.58,.294,.18),lit)*glow;
    local = mix(local,haze*(.46+gain*.32),smoothstep(2200.,64000.,t));
    alpha *= 1.-smoothstep(14000.,59000.,t);
    alpha *= .25+.75*smoothstep(.014,.21,abs(d.y));
    cloud += local * (1.-opacity)*alpha;
    opacity += (1.-opacity)*alpha;
    if(opacity>.98)break;
  }
  return cloud+col*(1.-opacity);
}

vec3 swell(vec2 p) {
  vec3 phase = vec3(dot(p,vec2(.41,.17)),dot(p,vec2(-.32,.57))+2.9,dot(p,vec2(.64,-.86))-.9);
  phase += vec3(1.43,.94,2.32)*uTime;
  vec3 a = vec3(.23,.107,.067);
  vec3 slope = a*cos(phase);
  return vec3(dot(a,sin(phase)),dot(slope,vec3(.41,-.32,.64)),dot(slope,vec3(.17,.57,-.86)));
}
vec3 sea(vec3 eye, vec3 d, float t, vec3 sw) {
  vec2 p = eye.xz + d.xz*t;
  float impact = max(0.,uImpact);
  vec3 normals = vec3(-sw.y,1.,-sw.z);
  vec2 flow = vec2(.41,-.72)*uTime;
  const mat2 spin = mat2(.8,.6,-.6,.8);
  vec2 q = p*.089;
  float pixel = max(.00012,.0011*t);
  vec3 chop = vec3(0.);
  float strength = .23;
  for(int i=0;i<6;i++) {
    float amount = strength/(1.+pixel*pixel);
    vec3 a = textureLod(uGrain,(q+flow)*.00390625,0.).xyz-.5;
    vec3 b = textureLod(uGrain,(q*.89-flow)*.00390625,0.).zyx-.5;
    chop += (a+b)*amount;
    q = spin*q*2.72+14.;
    pixel *= 2.72;
    strength *= .846;
    flow = spin*flow*1.26;
  }
  vec2 streak = p*vec2(1.12,.76)+flow*.681;
  vec3 ripples = textureLod(uGrain,streak*.031,0.).rgb-.5;
  vec3 curl = textureLod(uGrain,spin*streak*.098+flow*.018,0.).rgb-.5;
  chop += (.36*ripples + .19*curl)*(1.-smoothstep(37.,174.,t));
  float r = length(p) + .34 * chop.z;
  float ripple = sin(4.2*r-11.*impact + chop.z*3.)*exp(-.38*abs(r-1.2-impact*3.4));
  vec2 radial = p/max(r,.1);
  float onset = smoothstep(0.,.17,uImpact);
  normals.xz += chop.xy + .12*radial*ripple*onset;
  normals.xz *= 1.-.62*smoothstep(41.,1400.,t);
  normals = normalize(normals);
  vec3 ref = reflect(d,normals);
  float fr = .026 + .91*pow(1.-clamp(dot(normals,-d),0.,1.),4.);
  float gleam = pow(max(.0,dot(ref,uSun)),89.);
  vec3 reflected = sky(ref)*(.57 + .28*chop.z);
  float daylight = smoothstep(-.17,.006,uSun.y);
  vec3 water = vec3(.006,.052,.083)*(.68+.76*daylight)*clamp(.83+.52*chop.z+.54*sw.x,.49,1.36);
  vec3 c = mix(water,reflected,fr);
  c += gleam*vec3(.51,.29,.14)*(.38+.59*daylight);
  float rough = smoothstep(.245,.52,chop.z+sw.x*.23);
  c = mix(c,vec3(.48,.61,.71),rough*.55);
  if(uHeight<90.){
    float under = exp(-r*r/8.) * exp(-max(0.,uHeight)*.087);
    c *= 1.-.67*under;
    vec3 rel = vec3(-p.x,uAltitude+1.,-p.y);
    float along = max(dot(rel,ref),0.);
    float off = length(rel-ref*along);
    c *= 1.-.64*fr*(1.-smoothstep(.88,2.18,off));
    vec3 wrinkles = textureLod(uGrain, p*.0036-flow*.002, 0.).rgb;
    float bubble = textureLod(uGrain,p*.038+wrinkles.xy*.029,0.).x;
    float ring = 1.91 + pow(impact,.61)*2.74 + dot(wrinkles-.5,vec3(.43,1.04,.76));
    float mist = exp(-abs(r-ring)*1.75)*(.87+.66*chop.z);
    float foam = smoothstep(.19,.91,.38*wrinkles.x+.32*wrinkles.y+.31*bubble+.18*chop.z);
    float wet = onset*exp(-impact*.27);
    float pool = 1.-smoothstep(ring-2.2,ring+1.32,r);
    float wash = clamp((mist + foam*pool + .06*ripple + .14*under)*wet,0.,1.);
    c = mix(c,vec3(.63,.76,.81),wash*(.68+.29*chop.x));
  }
  float line = smoothstep(1000.,52000.,t);
  c = mix(c,sky(d)*.63,clamp(line + .33*(1.-smoothstep(.0,.09,-d.y)),0.,1.));
  return c;
}

void main(){
  vec3 d = rayAt(vUv), eye = uEye;
  eye.y += uAltitude;
  float top = sqrt(max(0.,2.*eye.y/6371000.));
  vec3 col = sky(vec3(d.x,d.y+top,d.z));
  gl_FragDepth = 1.;
  if(d.y<-.001 && eye.y>.05) {
    float t = -eye.y/d.y;
    vec3 sw = vec3(0.);
    if(t<3500.){
      float k = smoothstep(.036,.32,-d.y);
      for(int i=0;i<4;i++){
        sw = swell(eye.xz+d.xz*t);
        t = (sw.x*k-eye.y)/d.y;
      }
    }
    vec3 ocean = sea(eye,d,t,sw);
    col = mix(ocean,col,smoothstep(-top-.028,-top+.012,d.y));
    if(t<2300.) gl_FragDepth = clamp(.5+.5*(uDepth.x + uDepth.y/max(.12,t*dot(d,uAhead))),0.,1.);
  }
  if(eye.y>3100.) {
    col = bank(col,eye,d,860.,1150.,vec2(-11.,3.),9.);
    col = bank(col,eye,d,4040.,1580.,vec2(-19.,4.),31.);
  } else {
    col = bank(col,eye,d,4040.,1580.,vec2(-19.,4.),31.);
    col = bank(col,eye,d,860.,1150.,vec2(-11.,3.),9.);
  }
  float blue = smoothstep(6400.,26600.,uHeight);
  vec3 glow = vec3(.42,.119,.025) * exp(-abs(d.y+top)*21.) * pow(max(0.,dot(uSun,d)),6.);
  col = mix(col,col*vec3(.145,.162,.24) + glow, blue);
  gl_FragColor = vec4(col*uOpacity,uOpacity);
}`

export class Pacific {
  private u = {
    ...lookUniforms(),
    uEye: { value: new T.Vector3() }, uSun: { value: new T.Vector3() },
    uOpacity: { value: 1 }, uTime: { value: 0 }, uImpact: { value: 0 }, uAltitude: { value: 0 }, uHeight: { value: 0 },
    uGrain: { value: null as T.Texture | null }, uDepth: { value: new T.Vector2() },
  }
  private fill: Fill
  constructor(map: T.Texture, mobile: boolean) {
    this.u.uGrain.value = map
    this.fill = new Fill(water(mobile ? 5 : 9), this.u, { ...over, depthWrite: true, depthTest: true })
  }
  compile(gl: T.WebGLRenderer) { this.fill.compile(gl) }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, shift: T.Vector2, sun: T.Vector3, height: number, time: number, alpha: number) {
    const u = this.u, p = camera.projectionMatrix.elements
    setLook(u, camera, shift)
    u.uDepth.value.set(-p[10], p[14])
    u.uEye.value.copy(camera.position)
    u.uSun.value.copy(sun)
    u.uTime.value = time
    u.uHeight.value = height
    u.uImpact.value = time
    u.uOpacity.value = alpha
    u.uAltitude.value = height
    this.fill.draw(gl)
  }
  dispose() { this.fill.dispose() }
}
