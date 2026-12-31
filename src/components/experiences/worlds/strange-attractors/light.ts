import { randomGLSL } from './gl'
import { lensGLSL } from './optics'
import { fieldsGLSL, transportGLSL } from './transport'

// A deliberately legible oblique projection onto the boards. The slit sets
// the direction. Compensate foreshortening in the shallow view of the floor
// without changing the positions or trajectories of the grains.
const footprint = `vec2 footprint(vec3 p) {
  vec3 q = p - vec3(0.,0.,origin.y);
  vec2 a = vec2(.813*q.x-.38*q.z, .288*q.y-.754*q.z);
  return vec2(-1.04,-.282) + vec2((a.x-.32*a.y)/1.12, (a.y+.32*a.x)/.792);
}`

// Column density and its height moment also shade grains below a fold.
export const shadowVertex = `
layout(location=0) in vec4 state;
layout(location=1) in vec4 momentum;
uniform float amount;
out vec2 weight;
${fieldsGLSL}
${lensGLSL}
${transportGLSL}
${footprint}
void main() {
  vec3 p = drifting(room(state.xyz),momentum.xyz,flight,hatch);
  gl_Position = vec4(floorUV(footprint(p))*2.-1.,0.,1.);
  gl_PointSize = 3.5;
  float opacity = 1.;
  if (family==0 && rule.y>12. && rule.y<50.) {
    opacity = .38+1.27*smoothstep(26.,224.,length(field(state.xyz)));
  }
  weight = vec2(1.,clamp(p.z/4.,.0,1.)) * amount * opacity * smoothstep(-.02,.2,p.z);
}`

export const shadowFragment = `
in vec2 weight;
out vec4 result;
void main() {
  vec2 d = gl_PointCoord*2.-1.;
  result = vec4(max(0.,1.-dot(d,d))*weight,0.,0.);
}`

// Loose grains have no dynamics in state space. They are just motes illuminated
// along the same shaft as the subject, with an out-of-focus foreground layer.
export const airVertex = `
uniform float time, dpr;
out vec3 energy;
out float softness, extinction;
${lensGLSL}
${randomGLSL}
void main() {
  softness = 0.;
  extinction = 0.;
  uint i = uint(gl_VertexID)*9u;
  vec3 r = random3(i);
  float t = time * (.22+.25*r.y) + 6.28*r.x;
  vec3 p = (random3(i+4u)-.5)*vec3(10.,8.,6.3) + vec3(.5,.23,3.2);
  p += vec3(.16*sin(t)+.08*cos(2.2*t),.19*sin(.9*t),.2*cos(t)+.063*sin(2.3*t));
  float sun = incident(slit(onFloor(p)));
  float haze = smoothstep(.02,.17,p.z) * (.045+sun*1.13);
  float gleam = pow(r.z,6.) * (.7+.3*sin(t*3.+p.x));
  float blur = .5*abs(p.y-.2) + 5.2*smoothstep(2.,4.,-p.y);
  float grain = mix(.5,3.6,r.y*r.y*r.y);
  float light = haze * (.15 + 1.75*gleam) * grain/(grain+blur);
  gl_Position = clip(screen(p));
  gl_PointSize = dpr*(grain+blur);
  energy = light * vec3(.43,.10+.25*gleam,.0);
}`

export const dustVertex = `
layout(location=0) in vec4 state;
layout(location=1) in vec4 momentum;
uniform sampler2D shadow;
uniform float time, dpr, gain, grainSize;
uniform float slicing;
${fieldsGLSL}
out vec3 energy;
out float softness, extinction;
${lensGLSL}
${transportGLSL}
${footprint}
void main() {
  softness = 0.;
  extinction = 0.;
  uint id = uint(gl_VertexID)*7u;
  vec3 rnd = random3(id);
  vec3 p = drifting(room(state.xyz),momentum.xyz,flight,hatch);
  vec2 floorPoint = onFloor(p);
  vec2 shade = texture(shadow, floorUV(footprint(p))).rg;
  float above = shade.g - .25*p.z*shade.r;
  float occlusion = smoothstep(-.012,.156,above+.042*shade.r);
  vec2 slot = slit(floorPoint);
  float light = incident(slot);
  float rim = smoothstep(-1.8,1.9,slot.y);
  float spill = 1.-smoothstep(.05,1.44,max(abs(slot.x)-2.51,abs(slot.y)-1.51));
  float key = mix(.052+.43*spill,1.02,light) * (1.-.57*occlusion) * (.77+.32*rim+.16*smoothstep(.7,3.6,p.z));
  key *= smoothstep(.0,.29,p.z)*(1.-smoothstep(4.1,5.,p.z));
  // Grains with a similar last crest catch a similar glint. No two trajectories
  // are joined. Suppress excess exposure at a slow pass near an equilibrium.
  vec3 s = state.xyz;
  vec3 slope = field(s);
  float speed = length(slope);
  float scale = rule.y>50.? .14 : 1.;
  float phase = momentum.w*scale;
  float ribbon = pow(.5+.5*cos(phase*4.55+sin(phase*3.)),12.);
  float fine = pow(.5+.5*sin(phase*19.67),8.);
  float bright = (.25+3.65*ribbon+.68*fine);
  if(momentum.w<1.)bright=1.;
  float wind = flight >= 1. && slicing == 0. ? smoothstep(0.,1.3,length(momentum.xyz)) : 0.;
  float edge = smoothstep(20.,197.,speed*scale);
  float shine = (.004+1.24*edge)*bright;
  if(rule.y>50.)shine = (.36+.63*edge)*(.62+.6*ribbon+.23*fine);
  if (family == 0) {
    key *= rule.y < 13. ? 1. : mix(shine,.74,wind);
  } else {
    float pace = family == 1 ? speed*.102 : family == 2 ? speed*.211 :
                 family == 3 ? speed*1.06 : speed*2.38;
    float lightFold = family == 1 ? smoothstep(.8,4.,s.z) : smoothstep(.1,.8,pace);
    key = mix(.42,1.,key) * (.037 + .99*min(pace,1.8)) * (.57+.56*lightFold);
    if(family == 1) key *= .48 + 1.27*lightFold;
    if(family == 2) key *= .37;
    if(family == 3) key *= .434;
    if(family == 4) {
      float fold = pow(.5+.5*cos(21.*phase+.17),22.);
      key *= .086+6.52*fold;
    }
  }
  if(flight < 1.) {
    float jet = hatch.x >= 0. ? 1. : .2;
    key = mix(key,.21+.12*jet,jet*(1.-smoothstep(.4,1.,flight)));
  }
  if(slicing>0.) key *= mix(.324,.063,smoothstep(0.,3.,slicing-s.z));
  float blur = 1.43*pow(min(abs(p.y+.11),1.8),2.);
  float nearScale = 6.2/max(4.,6.2+p.y);
  float coarse = pow(rnd.y,10.);
  float grain = (.84+1.04*rnd.x+1.73*coarse)*nearScale*grainSize;
  float sparkle = pow(max(0.,sin(rnd.z*50.+time*(1.7+3.*rnd.x))),9.);
  float glint = sparkle*coarse + .053*wind;
  gl_Position = clip(screen(p));
  gl_PointSize = max(1.,dpr*(grain + blur + glint*1.5));
  float sizeRatio = dpr*grain/gl_PointSize;
  extinction = .32*gain*sizeRatio*sizeRatio*smoothstep(.02,.5,key);
  float flux = 2.23*key*gain * (.48+1.13*rnd.z)*sizeRatio*sizeRatio;
  energy = vec3(.186*flux, flux*(.028+.075*coarse+.87*glint),.0);
  // A pile of grains smaller than a pixel still scatters a little light in
  // the lens. Only sample a few of them for the wide part of this blur.
  if (family == 0 && rule.y < 13. && gl_VertexID%512==0) {
    float still = 1.-smoothstep(.4,5.,speed);
    bool halo = gl_VertexID%4096==0;
    float near = clamp(size.x / 960.,.6,1.);
    gl_PointSize += dpr*still*near*(.7+.6*rnd.y)*(halo ? 172. : 42.);
    energy = mix(energy, (halo ? vec3(.028,.004,0.) : vec3(.018,.008,.004))*gain,still);
    softness = 6.*still;
  }
  // Follow one of the actual samples as it laps a periodic orbit.
  if (family == 0 && rule.y > 50. && gl_VertexID == 0) {
    softness = 12.;
    gl_PointSize = dpr * clamp(size.x*.055,38.,71.);
    energy = vec3(.63,.36,.24)*gain;
  }
  // The falloff never exceeds one. Below half an RGBA8 level even the
  // centre contributes nothing. Skip the sprite, keep integrating the grain.
  if (max(max(energy.x,energy.y),max(energy.z,extinction)) < .49/255.) gl_Position.xy=vec2(5.);
}`

// A single strand is rebuilt from the circular buffer of *past* RK4 samples.
// Eight sharp sub-samples carry the thread and the rest scatter like a short exposure.
export const traceVertex = `
uniform highp sampler2D history;
uniform int head, total;
uniform float dpr, gain, pinched;
out vec3 energy;
out float softness, extinction;
${lensGLSL}
${randomGLSL}
vec4 at(int i) {
  int index = (head + total - 1 - i) % total;
  return texelFetch(history,ivec2(index%100,index/100),0);
}
void main(){
  softness = 0.;
  extinction = 0.;
  int id = gl_VertexID;
  uint k = uint(id)*11u;
  vec3 r = random3(k);
  int j = id/24;
  float t = float(j)/float(total);
  vec4 tip = at(0);
  vec3 p = room(tip.xyz);
  vec2 offset = vec2(0.);
  if(id < 3) {
    gl_PointSize = (1.+.3*pinched)*dpr*(id==0?12.:id==1?47.:117.);
    energy = id==0 ? vec3(.8,1.,1.) : id==1 ? vec3(.59,.28,.24) : vec3(.082,.024,.03);
    energy *= gain;
  } else {
    float along = (float(id % 24)+r.z)/24.;
    vec4 a = at(j), b = at(j+1);
    p = room(mix(a.xyz,b.xyz,along));
    float side = t*.65+.32;
    bool fine = id % 3 == 0;
    float radius = fine ? .23 : pow(r.y,4.)*(1.4+11.*side);
    offset = vec2(cos(r.x*6.283),sin(r.x*6.283))*radius;
    float intensity = (.035+.965*pow(1.-t,2.1))*(fine?.58:.61*r.z);
    float fade = .52+.72*incident(slit(onFloor(p)));
    float width = fine ? 1.85 : .95+1.87*r.x*r.x;
    gl_PointSize = dpr*(width+.7*abs(p.y));
    float energyPerPoint = gain*intensity*fade*width/(width+.7*abs(p.y));
    energy = energyPerPoint*vec3(.49,.149,.16*exp(-18.*t));
    if(a.w != tip.w) energy *= .39;
    if(a.w != b.w) energy = vec3(0.);
  }
  gl_Position = clip(screen(p)+offset);
}`

export const dustFragment = `
in vec3 energy;
in float softness, extinction;
out vec4 result;
void main(){
  vec2 d=gl_PointCoord*2.-1.;
  float r2=dot(d,d);
  float falloff=max(0.,1.-r2);
  result=vec4(energy,extinction)*falloff*falloff*exp2(-r2*softness);
}`

// Intersect a view ray with the sloping rectangular sunbeam. Its length through
// the dust is different at every pixel. Stop at the boards rather than letting
// light spill below the floor. This pass is cached until the lens changes.
export const roomFragment = `
in vec2 uv;
out vec4 result;
uniform sampler2D hall;
uniform vec4 picture;
${lensGLSL}
void main() {
  vec2 st = vec2(uv.x,1.-uv.y);
  vec2 imageUV = picture.xy + st*picture.zw;
  vec3 base = texture(hall,imageUV).rgb;
  vec3 start = vec3(0.,-6.2,camera.w);
  vec3 r = vec3((st.x*size.x-camera.x)/camera.z,1.,(camera.y-st.y*size.y)/camera.z);
  vec2 a = slit(onFloor(start));
  vec2 b = slit(onFloor(start+r))-a;
  vec2 lo = (-vec2(2.51,1.51)-a)/b;
  vec2 hi = (vec2(2.51,1.51)-a)/b;
  float t0 = max(max(min(lo.x,hi.x),min(lo.y,hi.y)),.01);
  float t1 = min(min(max(lo.x,hi.x),max(lo.y,hi.y)),r.z<0. ? -start.z/r.z : 13.);
  float path = max(0.,t1-t0);
  vec3 p = start + .5*(t0+t1)*r;
  float scatter = 0.;
  for(int i=0;i<16;i++){
    vec2 slot = a+b*(t0+path*(float(i)+.5)/16.);
    float ray = .72+.22*cos(13.4*slot.x+slot.y)+.06*sin(29.*slot.x);
    float light = incident(slot);
    scatter += light*ray;
  }
  scatter *= .0625 * path * (.29+1.24*smoothstep(.1,5.2,p.z));
  float horizon = max(0.,min(1.,p.z/4.));
  vec3 dust = mix(vec3(.089,.054,.019),vec3(.233,.174,.102),horizon);
  vec2 q = (st-.5)*vec2(1.24,1.06);
  float vignette = 1.-.6*smoothstep(.36,.85,length(q));
  vec3 lit = base * (.68+.24*st.x) + dust*scatter*.44;
  result = vec4(lit*vignette,1.);
}`

export const glowFragment = `
in vec2 uv;
out vec4 result;
uniform sampler2D grains;
uniform vec2 texel;
void main() {
  vec4 mass=vec4(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    mass+=texture(grains,uv+vec2(i,j)*texel*1.85);
  }
  result=mass/9.;
}`

// Both diffusion kernels are evaluated in their small source images. The
// full-screen composite then needs only one shadow and one bloom lookup.
export const blurFragment = `
in vec2 uv;
out vec4 result;
uniform sampler2D source;
uniform vec2 radius;
uniform float wide;
void main() {
  vec4 mass=texture(source,uv)*2.;
  for(int i=0;i<8;i++){
    float phi=float(i)*.785398;
    vec2 d=vec2(cos(phi),sin(phi))*radius;
    mass+=texture(source,uv+d);
    if(wide>0.) mass+=wide*texture(source,uv+d*2.6);
  }
  result=mass/(10.+8.*wide);
}`

export const finishFragment = `
in vec2 uv;
out vec4 result;
uniform sampler2D backdrop, grains, shadow, glow;
uniform float hasShadow, shutter;
${lensGLSL}
void main(){
  vec3 unlit=texture(backdrop,uv).rgb;
  vec3 base=unlit;
  vec2 css=vec2(uv.x,1.-uv.y)*size;
  float down=css.y-camera.y;
  if(down>0. && hasShadow>0.){
    float d=camera.w*camera.z/down;
    vec2 p=vec2((css.x-camera.x)*d/camera.z, d-6.2);
    float v=texture(shadow,floorUV(p)).r*10.;
    float weight=(1.-exp(-v*.55))*incident(slit(p))*(1.-smoothstep(3.89,4.25,length(p)));
    base*=1.-.742*weight*hasShadow;
  }
  vec4 core=texture(grains,uv), blur=texture(glow,uv);
  base *= exp(-(.38*core.a+1.31*blur.a));
  vec3 sparkle = core.rgb+.563*blur.rgb;
  vec3 light = sparkle.x*vec3(2.8,1.18,.34)+sparkle.y*vec3(4.5,3.32,1.6)+sparkle.z*vec3(6.,4.5,3.);
  // A shutter travels across the slit. The last strip of sunlight crosses
  // the floor after the wings. The room keeps a little skylight.
  if (shutter > 0.) {
    float sweep = uv.x + .42*uv.y;
    float edge = mix(-.36,1.97,shutter);
    float hit = smoothstep(edge-.31,edge+.26,sweep);
    float roof = smoothstep(edge-.24,edge+.37,sweep+.09);
    vec3 night = unlit * vec3(.333,.369,.424);
    night *= 1.-.785*smoothstep(.084,.384,unlit.r);
    base = mix(night,base,roof);
    light *= hit;
  }
  vec3 color = 1.-(1.-base)*exp(-light);
  float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  result = vec4(color + grain*.007,1.);
}`
