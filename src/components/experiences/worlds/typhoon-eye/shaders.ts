import { vortexGLSL } from './vortex'

/** All drawing happens in full-screen passes: noise -> weather map -> clouds -> history -> air -> picture. Units are km. */

export const vertex = /* glsl */ `
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`

const head = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
in vec2 vUv;`

/** One slice of a tiling 3D noise. r: billows, g: finer billows, b: crumbs, a: soft waves. */
export const noiseFragment = head + /* glsl */ `
uniform float uSlice; out vec4 outColor;
vec3 hash(vec3 p, float n){ p = mod(p, n); uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint h = (q.x ^ q.y ^ q.z); uvec3 r = h * uvec3(1597334673u, 3812015801u, 2798796415u); r ^= r >> 15u; r *= 2654435761u; r ^= r >> 13u; return vec3(r) / 4294967295.; }
float worley(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; float d = 1.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z); vec3 o = g + hash(i+g, n) - f; d = min(d, dot(o,o)); }
  return 1. - sqrt(d); }
float grad(vec3 i, vec3 f, vec3 g, float n){ return dot(hash(i+g, n)*2.-1., f-g); }
float perlin(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; vec3 u = f*f*f*(f*(f*6.-15.)+10.); vec2 e = vec2(0,1);
  return mix(mix(mix(grad(i,f,e.xxx,n),grad(i,f,e.yxx,n),u.x),mix(grad(i,f,e.xyx,n),grad(i,f,e.yyx,n),u.x),u.y),
             mix(mix(grad(i,f,e.xxy,n),grad(i,f,e.yxy,n),u.x),mix(grad(i,f,e.xyy,n),grad(i,f,e.yyy,n),u.x),u.y),u.z); }
void main(){
  vec3 p = vec3(vUv, uSlice);
  float w1 = worley(p,4.), w2 = worley(p,8.), w3 = worley(p,16.), w4 = worley(p,28.);
  float soft = perlin(p,4.)+.5*perlin(p,8.)+.25*perlin(p,16.);
  float billow = w1*.6+w2*.27+w3*.13;
  float mixed = clamp((soft*.6+.5 - (1.-billow)*.45)/.6, 0., 1.);
  outColor = vec4(mixed, clamp(w2*.6+w3*.3+w4*.1,0.,1.), clamp(w3*.6+w4*.4,0.,1.), clamp(soft*.75+.5,0.,1.));
}`

/** The weather map keeps more detail near the eye: a kilometre at the centre takes about four times the room it gets at the edge. */
const mapping = vortexGLSL + /* glsl */ `
const float R = 6371.;
float altitude(vec3 p){ float q = dot(p,p)+2.*R*p.y; return q/(sqrt(R*R+q)+R); }
const float REACH = 800., KNEE = 250., WIDE = 1.8799;
vec2 mapFor(vec2 p){ return .5+.5*asinh(p/KNEE)/WIDE; }
vec2 placeFor(vec2 uv){ return KNEE*sinh((uv*2.-1.)*WIDE); }
vec2 turnBy(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x-s*p.y, s*p.x+c*p.y); }`

/** Storm atlas. r: cover, g: cloud-top height / 18 km, b: rain bands, a: low deck inside the eye, cirrus outside. */
export const weatherFragment = head + mapping + /* glsl */ `
uniform sampler2D uStorm, uRelief;
uniform vec2 uSources;
uniform sampler3D uNoise;
uniform float uWind, uShield;
out vec4 outColor;
vec3 look(vec2 p){ vec2 uv = clamp(p/1600.+.5, .002, .998); vec2 rv = p/889.+.5; vec2 e = abs(rv-.5);
  float rel = textureLod(uRelief, clamp(rv,.002,.998), 0.).r-.5; rel *= uSources.y*(1.-smoothstep(.42,.495,max(e.x,e.y)));
  return vec3(textureLod(uStorm, vec2(uv.x*.5, uv.y), 0.).r, textureLod(uStorm, vec2(uv.x*.5+.5, uv.y), 0.).r, rel); }
/** The picture has pixels a few kilometres wide. The shield hides them; once it breaks up, look at them out of focus. */
vec3 softly(vec2 p, float loose){
  vec3 m = look(p); if(loose<.02) return m;
  p += loose*9.*(vec2(textureLod(uNoise,vec3(p/61.,.23),0.).a,textureLod(uNoise,vec3(p/61.,.79),0.).a)-.5); vec2 sum = vec2(0.);
  for(int i=0;i<7;i++){ float a = float(i)*2.39996, k = sqrt((float(i)+.4)/7.); vec2 uv = clamp((p+loose*9.*k*vec2(cos(a),sin(a)))/1600.+.5, .002, .998);
    sum += vec2(textureLod(uStorm, vec2(uv.x*.5, uv.y), 0.).r, textureLod(uStorm, vec2(uv.x*.5+.5, uv.y), 0.).r); }
  float soft = min(1.,loose*3.); return vec3(mix(m.xy,sum/7.,soft), m.z*(1.-.6*soft)); }
void main(){
  vec2 p = placeFor(vUv); float r = length(p);
  float whole = smoothstep(14., 58., uWind);
  float inner = 1. - smoothstep(520., 780., r);
  vec3 m = softly(p, (1.-whole)*inner);
  float lump = textureLod(uNoise, vec3(p/420.,.31),0.).r;
  float fine = textureLod(uNoise, vec3(p/150.,.67),0.).g;
  // Spiral rain bands, tightening toward the wall.
  float angle = atan(-p.y, p.x), lr = log(max(r, 4.));
  float organised = smoothstep(13.,36.,uWind);
  float warp = (textureLod(uNoise, vec3(p/330., .12), 0.).a-.5)*3.4;
  float arms = .5+.5*cos(3.*(angle + 3.5*lr) + warp);
  float arms2 = .5+.5*cos(5.*(angle + 3.1*lr) - warp*1.6 + 1.3);
  // A complete provisional atlas while the satellite data are in transit.
  // The same 3D density, flow, shadows and thinning then apply to either.
  if(uSources.x<.5){
    float core = 1.-smoothstep(42.,210.,r);
    float lanes = smoothstep(.34,1.16,.7*arms+.3*arms2+.48*lump+.25*fine-.27);
    float edge = 1.-smoothstep(180.,570.,r);
    m = vec3(mix(.13+.82*lanes,.94,core)*edge,
             (.36+.36*core+.18*lanes+.12*(fine-.5))*edge,0.);
  }
  // A weak storm loses its solid shield: lone thunderstorm clusters, then only wisps.
  float arcs = (max(arms,arms2*.8)-.62)*(.02+.28*organised)*(1.-smoothstep(380.,560.,r));
  float ragged = smoothstep(.40,.74,lump*.72 + fine*.34 + whole*.55
    + (1.-whole)*(arcs-.12*smoothstep(60.,300.,r)));
  float loss = mix(1., mix(ragged, 1., whole), inner);
  float alive = mix(1., smoothstep(8., 26., uWind)*.65+.35, inner);
  // As the eyewall collapses, scattered cells replace the storm's
  // organised bands. Carry their centres in the same wind as the atlas.
  float scatter = textureLod(uNoise,vec3(p/110.,.41),0.).r;
  float clumps = smoothstep(.35,.66,.54*lump+.46*scatter);
  float loose = (1.-organised)*(1.-smoothstep(65.,175.,r));
  float shield = smoothstep(12.,28.,uWind)*(1.-smoothstep(34.,55.,uWind));
  float heart = (1.-smoothstep(10.,58.,r))*shield;
  float cover = mix(mix(m.x*loss,clumps,loose),.86+.14*scatter,heart)*alive;
  float top = m.y * mix(1., mix(mix(.35,.8,ragged), 1., whole), inner) * mix(1., 1.04, smoothstep(76., 95., uWind)*inner);
  top = mix(top,.20+.51*clumps,loose);
  top = mix(top,.51+.21*scatter,heart);
  // Bend the infrared roof into the wind. Nearby cells can overshoot the
  // anvil and throw a shadow, but we keep the satellite footprint and eye.
  float innerCore = smoothstep(10., 21., r) * (1.-smoothstep(175.,360.,r));
  float rolling = angle + 2.13*lr + .26*warp;
  vec2 curl = vec2(cos(rolling),sin(rolling));
  vec2 plume = curl * (12.+.19*r);
  vec2 streak = turnBy(p,-2.38*lr);
  streak += 7.*vec2(lump-.48,fine-.45);
  float lift = textureLod(uNoise,vec3(plume/89.,.38+lr*.42),0.).a;
  float crosswind = textureLod(uNoise, vec3(streak/123.,lr*.78+.22), 0.).r;
  float fringe = textureLod(uNoise,vec3(streak/26.,lr*.29+.61),0.).g;
  float ridge = smoothstep(.17,.89, .5+.5*cos(rolling*3.+1.8*lift));
  float rolls = (lift-.5)*1.78+(crosswind-.47)*1.95+(fringe-.46)*.95;
  // The outer cloud arms belong to this particular overpass. In the
  // approach keep the measured lobes and the warm gaps between them.
  float outer = uShield*smoothstep(53.,185.,r);
  float observed = smoothstep(.14,.92,m.x)*smoothstep(.31,.84,m.y);
  cover *= mix(1.,.32+.68*observed,outer);
  float upper = innerCore*whole*cover*(1.-.70*outer);
  top += (m.z*.093*cover*smoothstep(14.,25.,r) + upper*(rolls*.037+(ridge-.56)*.100+(.45-lump)*.054));
  top = min(.978,top);
  float cells = textureLod(uNoise,vec3(p/70.,.55),0.).r;
  float bands = mix(.42,max(arms,arms2*.88),organised)+(cells-.45)*.81;
  bands = smoothstep(.48,1.2,bands)*(1.-smoothstep(300.,520.,r))*mix(.35,1.,whole);
  // Torn stratocumulus below the inversion in the eye. Stretch the deck
  // around the rim and leave some windows onto the water.
  vec2 q = turnBy(p, -1.25*lr);
  float low = smoothstep(.29,.65,textureLod(uNoise,vec3(q/17.,.45),0.).r*.62+
    textureLod(uNoise,vec3(q/6.5,.2),0.).g*.38) * (.52+.48*smoothstep(.1,6.,r));
  // Beyond the low deck in the eye, store thin ice streaming off the
  // cloud tops. A logarithmic spiral turns the same cell noise into wisps.
  vec2 sweep = turnBy(p,-2.14*lr+.07*warp);
  float fibre = textureLod(uNoise,vec3(sweep/175.,lr*8.1+lift*.65),0.).a;
  float wisp = textureLod(uNoise,vec3(sweep/78.,lr*16.4+crosswind*.44),0.).g;
  float icy = smoothstep(.39,.85,.44*fibre+.31*crosswind+.25*wisp+.13*(ridge-.40));
  icy *= whole*(1.-smoothstep(225.+uShield*132.,495.+uShield*235.,r))*(.48+.52*smoothstep(.22,.75,m.x));
  bands *= mix(1.,.15+.70*observed,outer);
  icy *= mix(1., .18+1.02*observed, outer);
  // In a tight crop the outer plume extends beyond the lens. Use the
  // broad cold sectors farther along the outflow to vary the simulated
  // ice filaments feeding it. Never rescale the cloud or height maps.
  float root = uShield*smoothstep(60.,154.,r)*(1.-smoothstep(219.,335.,r))*uSources.x;
  if(root>0.){
    vec2 edge = (p*(1.+275./r)/1600.+.5)*vec2(.5,1.);
    float lod = log2(float(textureSize(uStorm,0).y)*.014);
    float cold = textureLod(uStorm,edge+vec2(.5,0.),lod).r;
    float bright = textureLod(uStorm,edge,lod).r;
    float stream = smoothstep(.34,.77,cold)*smoothstep(.42,.93,bright);
    icy = mix(icy,.55*icy + stream*(.105+1.24*icy+.18*fibre),root*observed);
    bands *= mix(1.,.24+.76*stream,root);
  }
  outColor = vec4(cover,top,bands,mix(low,icy,smoothstep(19.,24.,r)));
}`

/** Geometry of the curved Earth and the storm's outline. */
const sphere = mapping + /* glsl */ `
uniform sampler2D uWeather; uniform sampler3D uNoise;
uniform float uTall, uEye, uWall, uCut, uWind, uRise, uWallTurn; uniform vec3 uSun; uniform vec4 uFlow;
/** Distances along the ray to a shell at height h; x > y when it misses. */
vec2 shell(vec3 o, vec3 d, float h){ float b = dot(o,d)+R*d.y; float c = dot(o,o)+2.*R*(o.y-h)-h*h; float k = b*b-c; if(k<0.) return vec2(1e9,-1e9);
  k = sqrt(k); float far = b>0. ? -b-k : -b+k; float other = abs(far)>1e-6 ? c/far : 0.; return vec2(min(far,other), max(far,other)); }
float ss(float a, float b, float x){ return a < b ? smoothstep(a,b,x) : 1.-smoothstep(b,a,x); }
// Backtrace the atlas and detail at the sample's altitude. Nothing here
// depends on the camera. The ocean, sun and cut plane stay put.
struct Flow { vec2 a; vec2 b; float blend; };
Flow traceAt(vec2 p, float k, float offset, float phase, float blend, float period) {
  vec2 a = turnBy(p,offset+phase*k);
  if(k<=0. || blend<=0.) return Flow(a,a,0.);
  vec2 b = turnBy(a,-period*k);
  if(blend>=1.) return Flow(b,b,0.);
  return Flow(a,b,blend);
}
Flow materialAt(vec2 p, float h) {
  float r = length(p);
  if (r>OUTER) return traceAt(p,driftAt(r,h),0.,uFlow.x,uFlow.w,6.283185307);
  return traceAt(p,shearAt(r,h),uFlow.x,uFlow.y,uFlow.z,RENEW);
}
`
const storm = sphere + /* glsl */ `
vec4 atlas(Flow f) {
  vec4 a = textureLod(uWeather,mapFor(f.a),0.);
  if(f.blend>0.) a = mix(a,textureLod(uWeather,mapFor(f.b),0.),f.blend);
  a.x *= 1.-ss(696.,795.,length(f.a));
  return a;
}
vec4 weatherAt(vec2 p, float h){ return atlas(materialAt(p,h)); }
/** Where cloud can be, 0..1, before noise carves it. lump is slow noise, -1..1. */
float outline(vec3 p, Flow flow, float lump, out float h, out float top, out float wet){
  h = altitude(p)/uTall; top = 0.; wet = 0.;
  if(h<0.||h>18.4||p.z>uCut) return 0.;
  vec4 w = atlas(flow); float r = length(p.xz);
  float cover = w.x; top = w.y*18.;
  float grown = ss(14.,50.,uWind);
  float inside = 0., eye = 1.;
  // Outside the flared rim the eye mask and the wall contribution are
  // constant. Avoid evaluating their angular harmonics on distant rays.
  if(r<max(35.,uWall+31.)){
    // A closed eye has a canopy over the centre, with no radial crease at r=0.
    float core = (1.-ss(17.,35.,r))*grown*mix(ss(0.,14.,r),1.,uEye);
    // Buttresses flare with height. Shallow lobes and smaller turrets
    // travel with the vortex instead of forming a circular extrusion.
    float turn = atan(p.z,p.x);
    float sector = turn + uWallTurn;
    float flank = sin(sector*4.+.4)+.43*sin(sector*9.-.5);
    float rim = (13.4+2.5*ss(uWall+1.,uWall+11.,r)+.70*flank+1.1*lump)*mix(.62,1.,grown);
    top = mix(top,rim,core); cover = mix(cover, 1., grown*core);
    inside = uWall + .1*h + .018*h*h;
    inside += lump*1.7 + .75*sin(3.*sector + h*.17) + .07*sin(11.*sector - h*.52 + lump*2.);
    eye = ss(inside-.95, inside+1.45, r);
  }
  float open = mix(1., eye, uEye);
  float roof = min(18.1,top + lump*mix(1.24,.40,ss(11.,14.5,top)));
  float base = mix(5.4, max(top-2.6, 5.), ss(150.,430.,r)); base = min(base, max(.7, top-1.6));
  float arm = w.z*min(1.,cover*1.4); float reach = 1.3+arm*4.4+lump*2.2+(uTall-1.)*1.6;
  base -= arm*arm*mix(1.2, 3.4, ss(1.,3.,uTall));           // the shield hangs lower over a rain band
  float cutaway = ss(1.,3.,uTall);
  // The section takes only the inner 140 km. Attenuate the edges
  // continuously and show translucent rain below the main deck.
  top *= 1.-cutaway*.4*ss(59.,159.,r);
  base += cutaway*(.75*arm*arm+1.5*ss(35.,130.,r));
  roof = mix(roof,top + .55*lump,cutaway);
  float canopy = cover * ss(base-.9+lump*.9, base+1.5+lump*.9, h) * (1.-ss(roof-1.7, roof+.35, h));
  float floorKm = .31+.16*lump+.20*(1.-arm);
  float towers = clamp(arm*1.10 - .55*pow(clamp(h/max(reach,.5),0.,1.),2.), 0., .80) * ss(floorKm,floorKm+.82,h) * (1.-ss(reach-1.4,reach+2.8,h));
  float wall = grown * (1.-ss(inside+9., inside+19., r)) * ss(.23+.24*lump,.94+.34*lump,h) * (1.-ss(roof-1.7, roof+.35, h));
  float deck = .96*w.w * ss(.40,.86,h) * (1.-ss(1.,2.16+lump*.54,h)) * (1.-eye) * uEye;
  wet = max(arm*arm*.8, wall>0.||h<.7 ? grown*(1.-ss(inside+9., inside+19., r)) : 0.) * eye * (1.-ss(.5,3.2,h));
  towers *= mix(1.,.47*ss(.6,5.7,h),cutaway);
  float cirrus = w.w*ss(26.,45.,r)*ss(12.,14.1,h)*(1.-ss(14.,15.7+.5*lump,h));
  float body = max(max(canopy, max(towers, wall))*open, max(deck,.32*cirrus));
  return body*(1.-cutaway*ss(72.,119.,r+lump*18.));
}`

const phase = /* glsl */ `
float hg(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(12.566*k*sqrt(k)); }`

/** Clear air: blue scattering plus sea haze. Returns light added; through is what survives. */
const air = /* glsl */ `
uniform float uAir, uHaze;
#define BR (vec3(5.8,13.5,33.1)*1e-3*uAir)
#define BM (3.2e-3*uAir)
vec2 sunDepth(float h, float mu){ float z = degrees(acos(clamp(mu,-1.,1.))); float k = 1./(max(mu,0.)+.15*pow(max(93.885-min(z,92.5),.4),-1.253));
  return vec2(exp(-max(h,0.)/8.)*8., exp(-max(h,0.)/1.3)*1.3)*k; }
vec3 sunColor(float h, float mu){ vec2 d = sunDepth(h,mu); return exp(-(vec3(5.8,13.5,33.1)*1e-3*d.x+vec3(3.5e-3)*d.y)); }
vec3 clearAir(vec3 o, vec3 d, float near, float far, int steps, out vec3 through){
  vec2 s = shell(o,d,70.); near = max(near,s.x); far = min(far,s.y); through = vec3(1.); if(far<=near) return vec3(0.);
  float c = dot(d,uSun); float pr = .0597*(1.+c*c), pm = hg(c,.76); vec2 depth = vec2(0.); vec3 sum = vec3(0.);
  float last = 0.; bool low = near<=0.;
  for(int i=0;i<steps;i++){ float u = (float(i)+1.)/float(steps); float e = low ? u*u : u; float t = mix(near,far,(last+e)*.5), dt = (far-near)*(e-last); last = e;
    vec3 p = o+d*t; float h = altitude(p); vec2 rho = exp(-max(h,0.)/vec2(8.,1.3))*dt; depth += rho;
    float mu = dot(normalize(p+vec3(0.,R,0.)),uSun);
    vec3 att = exp(-(BR*depth.x+vec3(BM*1.1)*depth.y)) * sunColor(h,mu);
    sum += att*(BR*rho.x*pr + BM*rho.y*pm); }
  through = exp(-(BR*depth.x+vec3(BM*1.1)*depth.y)); return sum*17.*uHaze; }`

const cameraRays = /* glsl */ `
uniform vec3 uCam; uniform mat4 uUnproject; uniform vec2 uNudge;
vec3 rayFor(vec2 uv){ vec4 q = uUnproject*vec4((uv+uNudge)*2.-1., .5, 1.); return normalize(q.xyz/q.w); }`

// Both maps are continuous through the eye. The derivative of the first
// at the focus equals the rendering scale, so one history pixel there
// covers one display pixel. Neither map moves a point on the image edge.
const sampling = /* glsl */ `
uniform vec3 uFocus;
vec2 toScreen(vec2 uv){
  if(uFocus.z==0.) return uv;
  vec2 q = uv-uFocus.xy;
  vec2 side = mix(uFocus.xy,1.-uFocus.xy,step(vec2(0.),q));
  return uv-uFocus.z*q*(1.-abs(q)/side);
}
vec2 toSamples(vec2 uv, vec3 focus){
  if(focus.z==0.) return uv;
  vec2 q = uv-focus.xy;
  vec2 side = mix(focus.xy,1.-focus.xy,step(vec2(0.),q));
  float d = 1.-focus.z;
  return focus.xy+2.*q/(d+sqrt(d*d+4.*focus.z*abs(q)/side));
}`

export const cloudFragment = head + storm + phase + air + cameraRays + sampling + /* glsl */ `
uniform int uSteps; uniform float uPixel, uTime, uFrame, uTint, uSunPower, uWarm, uCirrus, uSweep, uOverhead, uShield; uniform vec4 uFlash;
layout(location=0) out vec4 outColor; layout(location=1) out vec4 outDepth;
/** Share both material coordinates through every scale of detail.
 * Buoyant billows slowly rise, while the cloud base stays at its altitude. */
vec4 cellAt(Flow f, float h, float scale, float lod) {
  float y = h/scale - uRise;
  vec4 a = textureLod(uNoise,vec3(f.a.x/scale,y,f.a.y/scale),lod);
  if (f.blend<=0.) return a;
  vec4 b = textureLod(uNoise,vec3(f.b.x/scale,y,f.b.y/scale),lod);
  // Preserve contrast as old cells dissipate and new cells take shape.
  float bWeight = f.blend;
  float separate = smoothstep(0.,scale*.20,distance(f.a,f.b));
  float energy = inversesqrt(1.-2.*bWeight*(1.-bWeight)*separate);
  return clamp(.5+energy*(mix(a,b,bWeight)-.5),0.,1.);
}
float stretch(float v, float lo, float hi){ return clamp((v-lo)/(hi-lo),0.,1.); }
/** Cloud water, 0..1. detail: 0 outline only, 1 with billows, 2 with crumbs. */
float hollowness = 0.;
/** The eyewall leans its texture along the wind: slanted streaks, not a pile of balls. */
vec2 swept(vec2 p, float angle){
  vec2 q = turnBy(p,angle);
  return q + 9.*sin(q.yx*vec2(.043,.051)+vec2(1.3,4.1));
}
float density(vec3 p, float t, int detail, out float body, out float h, out float top, out float wet){
  float lod = log2(max(t*uPixel,.004)/.2); float distant = ss(.4,2.6,lod);
  h = altitude(p)/uTall; body = 0.; top = 0.; wet = 0.; hollowness = 0.; if(h>18.4||h<0.||p.z>uCut) return 0.;
  Flow flow = materialAt(p.xz,h);
  Flow q = flow;
  float billow = .5, lump = 0., up = h*mix(1.,uTall,.6);
  if(detail>0 && distant<1.){
    float lean = .075*h*min(1.,14./max(length(p.xz),1.));
    q.a = swept(flow.a,lean);
    if(flow.blend>0.) q.b = swept(flow.b,lean);
    vec4 n = cellAt(q,up*1.15,25.,max(lod,0.));
    lump = (n.a-.5)*2.6*(1.-distant); billow = n.r;
  }
  body = outline(p,flow,lump,h,top,wet); if(body<=0.) return 0.;
  float high = ss(8.5,14.,h); float k = mix(mix(.80,.27,high), .02, distant); float cut = (1.-billow)*k;
  float d = clamp((body-cut)/(1.-cut),0.,1.);
  hollowness = (1.-billow)*.55*(1.-distant);
  if(detail>1 && d>0. && lod<1.2){ float near = 1.-ss(-.8,1.2,lod);
    // Knobs of a few hundred metres, then crumbs on the ones close by.
    float cell = cellAt(q, up*1.2, 5.6, max(lod+2.1,0.)).g;
    float knob = stretch(cell,.26,.70); float e = (1.-knob)*mix(.62,.34,high)*near*(1.-d*.62); d = clamp((d-e)/(1.-e),0.,1.); hollowness += (1.-knob)*.75*near;
    if(t<26.&&d>0.){ float crumb = stretch(cellAt(q, up, 1.7, max(lod+3.8,0.)).g,.26,.70); e = (1.-crumb)*.42*(1.-ss(9.,26.,t))*(1.-d*.8); d = clamp((d-e)/(1.-e),0.,1.); }
    if(t<6.&&d>0.){ float shred = stretch(cellAt(q, up, .43, max(lod+5.8,0.)).g,.26,.70); float e2 = (1.-shred)*.40*(1.-ss(2.,6.,t))*(1.-d*.7); d = clamp((d-e2)/(1.-e2),0.,1.); } }
  if(h<2.6 && uEye>0. && length(p.xz)<uWall+3.){
    float loose = ss(.15,.73,body+(billow-.52)*.39);
    d = max(d,.60*loose);
  }
  // Scattered low cloud also catches light in the eye. Its thin wisps survive
  // at a distance, where the little clumps are narrower than the pixel.
  float veil = ss(.6,2.0,lod)*(1.-ss(1.9,3.6,h))*uEye*(1.-ss(uWall-2.,uWall+3.,length(p.xz)));
  return max(veil*body*.68,mix(min(1.,d*2.4), d*d, distant)); }
// Directional relief above the anvil. A broad shadow and a short slope
// have different footprints, so the fine scales survive a distant orbit.
vec2 anvil(vec2 p, float t, float roof, float h){
  vec2 sun = normalize(uSun.xz);
  float stepKm = clamp(.75*t*uPixel,.86,2.4);
  float face = weatherAt(p+sun*stepKm,h).g*18.;
  float back = weatherAt(p-sun*stepKm,h).g*18.;
  float ahead = weatherAt(p+sun*(4.*stepKm),h).g*18.;
  float slope = (back-face)*.5/stepKm;
  float shade = smoothstep(.0,1.8,ahead-roof-uSun.y*3.4*stepKm);
  float lit = clamp(.93+slope*.80,.48,1.3);
  return vec2(lit*(1.-.48*shade),shade);
}
float dither(vec2 p, float f){ p += 5.588238*mod(f,64.); return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec3 d = rayFor(toScreen(vUv+uNudge)-uNudge), o = uCam;
  vec2 top = shell(o,d,18.4*uTall), sea = shell(o,d,0.);
  float near = max(top.x,0.), far = top.y; if(sea.x<sea.y && sea.y>0. && sea.x>0.) far = min(far,sea.x);
  outColor = vec4(0.,0.,0.,1.); outDepth = vec4(1e5); if(far<=near) return;
  // Nothing outside the square the satellite saw.
  vec2 inv = 1./(d.xz+vec2(1e-7)); vec2 ta = (-797.-o.xz)*inv, tb = (797.-o.xz)*inv;
  near = max(near, max(min(ta.x,tb.x),min(ta.y,tb.y))); far = min(far, min(max(ta.x,tb.x),max(ta.y,tb.y)));
  if(uCut<700.){ float tc = (uCut-o.z)/d.z; if(d.z<0.) near = max(near,tc); else far = min(far,tc); }
  far = min(far, near+1500.); if(far<=near) return;
  float low = 1.-ss(.5,1.7,altitude(o)); bool roomy = near<=1.; float mu = dot(d,uSun), span = far-near; float grain = dither(gl_FragCoord.xy,uFrame);
  float tallness = mix(1.,uTall,.75);
  // From orbit a single pixel can span a kilometre. Take wider steps
  // through clear air, then back up and refine the first cloud boundary.
  float stride = mix(1.,2.16,ss(150.,355.,near));
  // During the dive the outer bands sweep across the screen. Cross
  // them in longer strides, leaving the eye and its rim at full detail.
  float edge = ss(26.,115.,length(o.xz+d.xz*near));
  float farStep = .64*ss(130.,305.,near)+.94*ss(320.,810.,near);
  stride *= 1.+edge*max(uOverhead*farStep,uSweep*ss(260.,720.,near));
  // From directly above the inner wall each ray crosses only a
  // thin slice. Resolve the first scattering surface closely, then
  // grow the integration interval with opacity inside the cloud.
  float shortRay = uOverhead*ss(72.,133.,near)*(1.-ss(184.,220.,near));
  stride *= 1.+shortRay*(.31+.52*edge);
  float coarse = roomy ? .16 : min(3.5*uTall,max(span/float(uSteps)*1.7,.3*uTall)*stride);
  // The sea is visible through the eye. Do not step straight over its shallow deck.
  if (!roomy && uEye>.3 && sea.y>sea.x && length(o.xz+d.xz*sea.x)<uWall+4.) coarse = min(coarse,.26);
  float t = near+coarse*grain; vec3 light = vec3(0.); float through = 1., depthSum = 0., weight = 0.;
  vec3 sunLit = sunColor(8.,uSun.y)*uSunPower; bool fine = false; int hollow = 0; float before = coarse;
  vec2 shadeTop = vec2(1.,0.);
  // Reserve enough samples to reach the far side of the eye, even on
  // phones where low clouds can consume most of the ray-march budget.
  float reach = 0.;
  if(roomy && uEye>.3 && length(o.xz)<uWall+4.){
    float flatRay = max(length(d.xz),1e-3);
    float b = dot(o.xz,d.xz)/flatRay;
    float c = b*b-dot(o.xz,o.xz)+(uWall-1.5)*(uWall-1.5);
    if(c>0.) reach = min(far,(sqrt(c)-b)/flatRay);
  }
  float p0 = mix(hg(mu,.78),hg(mu,-.22),.35), p1 = mix(hg(mu,.5),hg(mu,-.15),.4), p2 = mix(hg(mu,.25),.0796,.5);
  for(int i=0;i<uSteps;i++){
    if(t>far||through<(uOverhead>0. ? .0195 : .015)) break;
    vec3 p = o+d*t; float body,h,roof,wet; float den = density(p,t,2,body,h,roof,wet); float hole = min(hollowness,1.);
    if(roomy) den *= ss(.25,mix(2.9,1.55,low),t);
    float dt = roomy ? max(.16,t*.034) : coarse;
    if(low>0.&&h<.8&&roof>0.) wet = max(wet, .34*low*ss(2.,8.,roof)*(1.-uEye*(1.-ss(uWall-.5,uWall+2.,length(p.xz)))));
    if(wet>0. && roomy){
      // Slanted sheets of rain. Each has a dark foot and a bright fringe
      // when light from the eye reaches through a gap at the cloud base.
      float r = length(p.xz);
      Flow rain = materialAt(turnBy(p.xz,.043*h),h);
      float sheet = cellAt(rain,h*.46+uTime*.036,13.,1.).r;
      float curtain = .15+1.6*ss(.27,.83,sheet);
      float ext = wet*curtain*mix(.14*ss(.5,3.,t), .17*ss(.25,2.2,t), low);
      float gone = 1.-exp(-ext*dt);
      float beam = uEye*(1.-ss(uWall+1.,uWall+12.,r));
      vec3 rainLight = mix(vec3(.029,.050,.074),vec3(.115,.166,.183),ss(.29,.78,sheet)) * mix(.52,.32,low);
      rainLight += vec3(.092,.146,.20)*beam*beam*ss(.14,.76,sheet);
      if(uFlash.w>0.) rainLight += vec3(.22,.30,.43)*uFlash.w*exp(-length(p-uFlash.xyz)*1.1);
      light += through*gone*rainLight*uSunPower;
      float share = through*gone*ss(1.5,5.,t);
      depthSum += t*share; weight += share; through *= 1.-gone;
    }
    // Rain falling out of the cut bands, lit by the warmth of the air it falls through.
    if(wet>0. && uTint>0.){
      float r = length(p.xz);
      float bias = ss(48.,132.,r);
      float gauze = .4+cellAt(materialAt(p.xz,h),h*.36+uTime*.03,29.,.65).r;
      float gone = 1.-exp(-wet*.048*uTint*dt*gauze*(1.-bias));
      light += through*gone*vec3(.74,.28,.06)*.43;
      through *= 1.-gone;
    }
    if(uTint>0.){ float er = length(p.xz); light += through*vec3(1.,.36,.09)*uTint*uWarm*(1.-ss(uWall-1.,uWall+3.,er))*exp(-(h-7.)*(h-7.)/20.25)*dt*(den>.004?0.:1.); }
    if(den<=.003){
      hollow++;
      if(fine && hollow<4) dt *= .35;
      else { fine = false; if(body<=0.) dt *= hollow>3?1.9:1.25; else dt *= .6; }
      // Increase the stride only in clear air, stopping at the wall.
      if(reach>t){
        float stepsLeft = max(float(uSteps-i)-34.,3.);
        float cost = max(4.7-t,0.)*6.25 + log(max(reach/max(t,4.7),1.))*30.;
        dt = max(dt,min(reach-t,dt*clamp(cost/stepsLeft,1.,6.)));
      }
      before = dt; t += dt; continue;
    }
    // First touch: step back and walk the edge slowly, so outlines stay crisp.
    if(!fine){ fine = true; hollow = 0; t = max(near,t-before*.85); t += before*.16*grain; before *= .16; continue; }
    hollow = 0; float solid = 1.-through;
    dt = roomy ? max(.035,t*.0075)*(1.+2.5*solid) : coarse*mix(.16,.5,solid);
    dt *= 1.+shortRay*(.25+2.65*solid)+(uOverhead-shortRay)*(.10+.46*edge)*solid;
    before = dt;
    float lodExt = roomy ? mix(6.5,3.,ss(20.,160.,t)) : 2.2;
    float ext = den*lodExt/tallness;
    /* Sunlight reaching this point. */
    float b2,h2,r2,w2, tau = 0.;
    // The first 60 metres towards the sun are smaller than one pixel
    // when looking down into the eye. Start with the local density.
    if(roomy||t<220.){
      float contact = shortRay>.5 ? den : density(p+uSun*.06*tallness,t,2,b2,h2,r2,w2);
      tau += contact*.12 + density(p+uSun*(.2+.1*grain)*tallness,t,2,b2,h2,r2,w2)*.26;
      tau += density(p+uSun*.6*tallness,t,1,b2,h2,r2,w2)*.55; tau += density(p+uSun*(1.4+.4*grain)*tallness,t,1,b2,h2,r2,w2)*1.2; tau += density(p+uSun*3.6*tallness,t,0,b2,h2,r2,w2)*2.6; tau += density(p+uSun*8.*tallness,t,0,b2,h2,r2,w2)*5.; }
    else {
      // Four growing intervals cover about the same path as five in
      // the outer banks. Keep the fine contact shadow at the eye.
      bool farBank = uOverhead>0. && length(p.xz)>50.;
      float s = farBank ? .97 : .82, at = .1;
      for(int j=0;j<5;j++){
        if(farBank && j==4) break;
        tau += density(p+uSun*(at+s*(.35+.3*grain))*tallness,t,0,b2,h2,r2,w2)*s;
        at += s; s *= farBank ? 2.79 : 2.14;
      }
    }
    tau *= 2.3;
    // The high shield overhead dims the sun for everything below it.
    float veil = 0.; if(roomy&&h<9.){ vec2 up = p.xz+uSun.xz*(10.-h)*uTall/max(uSun.y,.1); vec4 above = weatherAt(up,10.); float far = length(up); veil = above.x*mix(7.,1.9,ss(40.,120.,far))*mix(1.,ss(uWall+1.5,uWall+6.,far),uEye)*ss(9.,5.,h); }
    /* Skylight: how closed the cloud is just above. */
    float over = 0.;
    if(roomy||t<220.){
      over = density(p+vec3(0.,.28*tallness,0.),t,1,b2,h2,r2,w2)*.5 + density(p+vec3(.2,tallness,.1),t,1,b2,h2,r2,w2)*1.1;
    } else over = max(roof-h,0.)*.5;
    float direct = exp(-veil*.55)*(exp(-tau)*p0 + .52*exp(-tau*.42)*p1 + .30*exp(-tau*.15)*p2 + .13*exp(-tau*.045)*.0796);
    float powder = 1.-.42*exp(-den*5.)*(1.-max(mu,0.));
    float depthIn = max(roof-h,0.);
    vec3 sky = mix(vec3(.25,.36,.50), vec3(.42,.56,.82), ss(3.,14.,h))*(.10+.90*exp(-over*2.1))*(.13+.87*exp(-depthIn*.16));
    sky += vec3(.055,.085,.11)*exp(-h*.35)*(.3+.7*exp(-over));
    sky += vec3(.90,1.02,1.12)*exp(-veil*.16)*(1.-exp(-veil))*(.22+.78*exp(-over*1.6))*mix(.75,1.15,ss(.5,5.,h));
    float overhead = ss(35.,155.,altitude(o))*(1.-uTint);
    if(overhead>0. && solid<.01 && h>6. && length(p.xz)>14.){
      shadeTop = mix(vec2(1.,0.),anvil(p.xz,t,roof,h),
        overhead*ss(14.,33.,length(p.xz))*ss(6.,11.,h));
    }
    float heightLight = ss(2.,13.,h);
    vec3 beam = sunLit*direct*4.9*powder*(1.-.32*hole);
    vec3 ambient = sky*.154*uSunPower*(1.-.53*hole);
    vec3 lit = beam + ambient;
    if(roomy){
      // Cool skylight deep in the eyewall, warm direct light at its lip.
      float inner = uEye*(1.-ss(uWall-.7,uWall+6.7,length(o.xz)));
      float opening = ss(uWall+14.,uWall-2.,length(p.xz));
      float rim = ss(4.,15.,h);
      vec3 edgeLight = beam*vec3(1.20,1.05,.90)*(1.+.44*rim);
      vec3 blue = ambient*vec3(.59,.82,1.12)*(.65+.54*rim);
      lit = mix(lit*vec3(.69,.87,1.04),edgeLight+blue,inner);
      lit += opening*(1.-rim)*vec3(.054,.098,.155)*(.24+.85*exp(-over*2.2));
    }
    if(overhead>0.){
      vec3 lowSun = mix(vec3(1.08,1.02,.98),vec3(1.60,1.02,.54),1.-ss(.09,.245,uSun.y));
      vec3 skylight = vec3(.52,.83,1.22);
      float shade = shadeTop.y;
      vec3 cap = beam*lowSun*shadeTop.x*mix(.64,1.21,ss(-.45,.58,dot(uSun,normalize(p+vec3(0.,R,0.)))+dot(uSun.xz,p.xz)*.0024)) + ambient*skylight*(1.-.26*shade);
      cap += (.039+.052*heightLight)*skylight*(1.-.8*shade);
      lit = mix(lit,cap,overhead);
    }
    if(h<3.5 && uEye>0.){
      float chamber = uEye*(1.-ss(uWall-1.,uWall+2.,length(p.xz)))*(1.-ss(1.9,3.5,h));
      lit += chamber*vec3(.125,.188,.27)*exp(-over*1.35);
    }
    if(uFlash.w>0.){ float fd = length((p-uFlash.xyz)); lit += vec3(.72,.82,1.)*uFlash.w*exp(-fd*.94)*1.28; }
    if(uTint>0.){ // On the cut face, colour shows how warm the air is.
      // Around the eye the same warmth reaches higher: the storm's warm core.
      float warmth = h - 2.6*exp(-max(length(p.xz)-uWall,0.)/28.)*ss(.5,6.,h); vec3 heat = warmth<5.5 ? mix(vec3(1.,.27,.045),vec3(1.,.45,.16),ss(.3,5.5,warmth)) : mix(vec3(1.,.45,.16),vec3(.028,.41,1.42),ss(5.5,12.5,warmth));
      float grainy = .45+1.05*cellAt(materialAt(p.xz,h),h*2.2,16.,1.).r; float face = .61+.39*exp(-(uCut-p.z)*.06);
      lit = mix(lit, heat*(.15+.85*grainy)*(1.-.34*hole)*(.31+.51*dot(lit,vec3(.33))), uTint*face*.98); }
    float pass = exp(-ext*dt); light += through*lit*(1.-pass); float gone = through*(1.-pass); depthSum += t*gone; weight += gone; through *= pass; t += dt; }
  // A gossamer layer of ice above the opaque cloud. Integrate the extra
  // optical depth along the line of sight; its streaks travel with both
  // generations of the very same wind rather than sitting over the view.
  float sheet = uCirrus*ss(21.,56.,altitude(o))*ss(31.,65.,uWind);
  if(sheet>0.){
    float where = shell(o,d,16.4).x;
    vec3 p = o+d*where;
    float r = length(p.xz);
    if(where>0. && r>19. && r<515.+uShield*243.){
      vec4 weather = weatherAt(p.xz,16.4);
      float ice = weather.w;
      float gap = (.075+1.03*ss(.05,.86,ice))*(.21+.79*ss(.08,.58,weather.x));
      float cover = ss(18.,63.,r)*(1.-ss(190.,515.,r));
      float cold = ss(.36,.78,weather.y)*ss(.08,.82,weather.x);
      float outflow = uShield*ss(82.,255.,r);
      cover = mix(cover, (1.-ss(595.,758.,r))*cold, outflow);
      vec3 up = normalize(p+vec3(0.,R,0.));
      float view = max(.24,-dot(d,up));
      float depth = (gap+.35*outflow*ss(128.,363.,r))*sheet*cover/view;
      float alpha = 1.-exp(-depth);
      float daylight = ss(-.16,.70,dot(uSun,up)*2.+dot(uSun.xz,p.xz)*.0015);
      float forward = pow(max(dot(uSun,d),0.),3.);
      vec3 diffuse = vec3(.036,.068,.109);
      vec3 beam = sunColor(16.4,max(dot(up,uSun),.07))*(.29+.11*forward)*(.51+.52*daylight);
      vec3 iceLight = uSunPower*(beam+diffuse)*(.81+.31*ice);
      iceLight *= mix(vec3(1.),vec3(.99,1.03,1.09),outflow);
      light = mix(light,iceLight,alpha);
      through *= 1.-alpha;
      depthSum = mix(depthSum,where,alpha);
      weight = mix(weight,1.,alpha);
    }
  }
  if(weight<=0.001){ outColor = vec4(light,through); return; }
  float depth = depthSum/weight; vec3 clear; vec3 haze = clearAir(o,d,0.,depth,6,clear);
  float cover = 1.-through; through = through<.02 ? 0. : (through-.02)/.98;
  outColor = vec4(light*clear + haze*cover, through); outDepth = vec4(depth);
}`

/**
 * Inside the eyewall. The big march above sees only grey there: everything it could show lies within a few hundred
 * metres. This one spends all its steps on those. Dense bands of cloud and rain alternate with thinner lanes, drawn
 * out along the wind and tilted by the rising air. The only daylight comes in from the eye, so near shreds stand dark
 * against it, and it grows as the wall thins. All of it stays where it is in the storm: the camera flies through.
 */
export const insideFragment = head + cameraRays + /* glsl */ `
uniform sampler3D uNoise; uniform sampler2D uBefore; uniform float uTime, uWall, uKeep, uFrame; uniform int uSteps; uniform vec4 uFlash; out vec4 outColor;
float ss(float a, float b, float x){ return a < b ? smoothstep(a,b,x) : 1.-smoothstep(b,a,x); }
/** Kilometres along the wind, out from the centre, and up. The pattern runs with the wind. */
vec3 along(vec3 p){ return vec3(atan(p.z,p.x)*14.+uTime*.95, length(p.xz), p.y); }
float cloudAt(vec3 q, float t, out float lane){
  vec3 s = vec3(q.xy,q.z-.24*q.x);
  float big = textureLod(uNoise,vec3(s.x*.075,s.y*.20,s.z*.23),0.).r, mid = textureLod(uNoise,vec3(s.x*.26+.37,s.y*.74,s.z*.80+.21),0.).g;
  float n = big*.60+mid*.40;
  if(t<1.7) n += (textureLod(uNoise,vec3(s.x*.95,s.y*2.7,s.z*2.9),0.).g-.45)*.30*(1.-ss(.6,1.7,t));
  lane = .5+.5*sin(q.y*2.05+big*5.);
  return ss(.40,.74,n+lane*.17-.07); }
void main(){
  vec3 d = rayFor(vUv), o = uCam, sum = vec3(0.); float through = 1., t = .09, ratio = pow(72.,1./float(uSteps));
  vec2 g = gl_FragCoord.xy+5.588238*mod(uFrame,32.); float grain = fract(52.9829189*fract(dot(g,vec2(.06711056,.00583715))));
  // Light from the eye comes from straight ahead, so clouds glow that way and turn their dark side elsewhere.
  float ahead = .20+1.15*pow(.5+.5*dot(d,normalize(vec3(-o.x,length(o.xz)*.16,-o.z))),5.);
  for(int i=0;i<uSteps;i++){
    float next = t*ratio, at = mix(t,next,grain), dt = next-t; t = next;
    vec3 p = o+d*at, q = along(p); float lane, den = cloudAt(q,at,lane);
    float sheet = textureLod(uNoise,vec3((q.x+q.z*.8)*.40,q.y*.62,q.z*.05),1.).r;
    float gone = 1.-exp(-(den*3.3+.07+.55*ss(.46,.78,sheet))*ss(.09,.34,at)*dt);
    if(gone<.002) continue;
    float eye = ahead*mix(.30,1.55,lane)*exp(-max(q.y-uWall-.8,0.)*.86), other;
    float shade = den>.01 ? exp(-2.2*cloudAt(q+vec3(.04,-.21,.17),9.,other)) : .8;
    vec3 lit = vec3(.058,.086,.116)*(.22+.98*shade)*(.62+.60*ss(.3,3.4,q.z))*mix(.42,1.45,lane);
    lit += vec3(.84,.93,.97)*eye*(.12+1.05*shade);
    if(uFlash.w>0.) lit += vec3(.50,.68,1.)*uFlash.w*exp(-length(p-uFlash.xyz)*2.1)*(.16+1.15*shade)*2.3;
    sum += through*gone*lit; through *= 1.-gone; if(through<.012) break;
  }
  vec3 p = o+d*t; float eye = ahead*exp(-max(length(p.xz)-uWall-.8,0.)*.86);
  sum += through*(vec3(.026,.041,.058)*(1.+1.4*ss(-.1,.6,d.y))+vec3(.80,.91,.97)*eye);
  vec4 now = vec4(sum,through); outColor = uKeep>0. ? mix(now,texture(uBefore,vUv),uKeep) : now; }`

/**
 * Each frame traces one pixel of every 2 x 2 or 3 x 2 block. This pass puts it in its place in a full-size
 * picture and carries the other three over from earlier frames, following the camera and the turning storm.
 */
export const historyFragment = head + mapping + cameraRays + sampling + /* glsl */ `
uniform vec3 uLastFocus;
uniform sampler2D uNow, uDepth, uBefore; uniform mat4 uLastView; uniform vec3 uLastCam; uniform float uKeep, uFlowStep, uTall; uniform ivec2 uSlot, uBlock; uniform vec2 uTexel, uFull; out vec4 outColor;
/** Sharp resampling, so a moving camera does not smear the picture. */
vec4 sharp(sampler2D tex, vec2 uv){ vec2 size = vec2(textureSize(tex,0)), s = uv*size, c = floor(s-.5)+.5, f = s-c; vec2 w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f);
  vec2 w12 = w1+w2, a = (c-1.)/size, b = (c+w2/w12)/size, e = (c+2.)/size;
  vec4 r = texture(tex,vec2(b.x,a.y))*w12.x*w0.y + texture(tex,vec2(a.x,b.y))*w0.x*w12.y + texture(tex,b)*w12.x*w12.y + texture(tex,vec2(e.x,b.y))*w3.x*w12.y + texture(tex,vec2(b.x,e.y))*w12.x*w3.y;
  return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.); }
void main(){
  ivec2 pixel = ivec2(gl_FragCoord.xy), block = pixel/uBlock; bool mine = pixel-block*uBlock==uSlot; ivec2 last = textureSize(uNow,0)-1;
  vec4 mean = vec4(0.), sq = vec4(0.); float depth = 1e6;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ ivec2 q = clamp(block+ivec2(x,y),ivec2(0),last); vec4 c = texelFetch(uNow,q,0); mean += c; sq += c*c; depth = min(depth,texelFetch(uDepth,q,0).r); }
  mean /= 9.; vec4 dev = sqrt(max(sq/9.-mean*mean,0.));
  vec3 world = uCam+rayFor(toScreen(vUv))*min(depth,6e3); world.xz = turnBy(world.xz,uFlowStep*rotationAt(length(world.xz),altitude(world)/uTall));
  vec4 q = uLastView*vec4(world-uLastCam,1.); vec2 uv = toSamples(q.xy/q.w*.5+.5,uLastFocus);
  bool gone = uKeep<=0.||q.w<=0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)));
  vec4 now = mine ? texelFetch(uNow,block,0) : texture(uNow,vUv-(vec2(uSlot)-.5*vec2(uBlock-1))/uFull);
  if(gone){ outColor = now; return; }
  vec4 old = clamp(sharp(uBefore,uv), mean-dev*1.6-.002, mean+dev*1.6+.002);
  outColor = mix(old, now, (1.-uKeep)*(mine ? 1. : (uKeep<.7 ? .35 : .08))); }`

const geography = /* glsl */ `
const vec2 HOME = vec2(18.694,126.833);
vec2 latlon(vec3 p){ vec3 n = normalize(p+vec3(0.,R,0.)); float a = radians(HOME.x); float y = n.y*sin(a)-n.z*cos(a), c = n.y*cos(a)+n.z*sin(a); return vec2(degrees(asin(clamp(y,-1.,1.))), HOME.y+degrees(atan(n.x,c))); }`

export const globeGeometry = head + sphere + cameraRays + geography
const surfaceShadow = /* glsl */ `
float shadowOn(vec3 p){ float sum = 0.; for(int i=0;i<4;i++){ float h,t; float s = (1.2+float(i)*3.9)*uTall; vec3 q = p+uSun*s/max(uSun.y,.2); float wet; float o = outline(q,materialAt(q.xz,altitude(q)/uTall),0.,h,t,wet); sum += o; } return exp(-sum*1.1); }`

// From hundreds of kilometres up, light scattered along a ray and
// shadows cast onto the ocean vary slowly compared with the shoreline.
// Only these fields go to half size. Store the horizon test alongside
// them so the full-size pass can retrace the few pixels that straddle it.
export const airFragment = head + storm + phase + air + cameraRays + surfaceShadow + /* glsl */ `
layout(location=0) out vec4 transmission;
layout(location=1) out vec4 light;
void main(){
  vec3 d = rayFor(vUv);
  vec2 sea = shell(uCam,d,0.);
  bool hit = sea.x<sea.y && sea.x>0.;
  vec3 clear;
  vec3 haze = clearAir(uCam,d,0.,hit?sea.x:1e5,hit?8:14,clear);
  vec3 p = uCam+d*sea.x;
  float shadow = hit && length(p.xz)<800. ? shadowOn(p) : 1.;
  transmission = vec4(clear,hit ? 1. : 0.);
  light = vec4(haze,shadow);
}`

export const pictureFragment = head + storm + phase + air + cameraRays + geography + sampling + surfaceShadow + /* glsl */ `
uniform sampler2D uTransmission, uSkyLight;
uniform bool uFarAir;
uniform sampler2D uClouds, uLand, uCoast, uWide; uniform float uTint, uTime, uLight, uSea, uSeaShow, uGlow, uSunPower, uMap; uniform vec2 uSize; out vec4 outColor;
uniform sampler2D uSurface, uInside; uniform float uNear, uGlass, uMist, uSpray, uGrain, uDeep; uniform vec3 uGoing; uniform vec4 uFlash;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float value(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// A discharge occupies a vertical plane through the strike. Its jagged
// path is seeded by the strike position and holds still as it fades.
float channel(float y, float id){
  float x = 0., scale = .19;
  for(int i=0;i<5;i++){
    x += scale*(value(vec2(y,id))-.5);
    y = y*2.39+3.4; scale *= .56;
  }
  return x;
}
vec3 lightning(vec3 o, vec3 d, float sea, float trans){
  vec2 delta = uFlash.xz-o.xz;
  float range = length(delta);
  vec2 axis = delta/max(.001,range);
  float facing = dot(axis,d.xz);
  if(facing<.24) return vec3(0.);
  float t = range/facing;
  if(sea>0. && sea<t) return vec3(0.);
  vec3 bolt = o+d*t;
  float x = dot(bolt.xz-uFlash.xz,vec2(-axis.y,axis.x));
  float h = altitude(bolt);
  float y = h/uFlash.y;
  if(abs(x)>.98 || y>1.6 || y<0.) return vec3(0.);
  float seed = dot(uFlash.xz,vec2(1.18,4.31));
  float offset = channel(h*3.8,seed)+.14*y;
  float gap = abs(x-offset);
  float branch = 0.;
  for(int i=0;i<2;i++){
    float signX = i==0?1.:-1., fork = .57+.27*float(i), dy = fork-y;
    if(dy>0. && dy<.38){
      float origin = channel(fork*uFlash.y*3.8,seed)+.14*fork;
      float twig = origin+signX*dy*.68+.64*channel(dy*7.,seed+signX)*ss(0.,.10,dy);
      branch += exp(-abs(x-twig)/max(.002,t*uGrain))*(1.-ss(.04,.38,dy));
    }
  }
  float width = max(.0022,t*uGrain);
  float core = 3.6*exp(-gap/width)+.62*exp(-gap/.017)+.65*branch;
  float glow = .22*exp(-gap/.115)+.09*exp(-abs(x)/.33);
  float veil = mix(.18,1.,sqrt(max(trans,0.)));
  return uFlash.w*vec3(.59,.76,1.)*(core*ss(1.09,.57,y)*veil+.68*glow*ss(1.56,.8,y));
}
float waves(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*value(p); p = mat2(1.6,1.2,-1.2,1.6)*p+vec2(uTime*.35,uTime*.21); a *= .5; } return s; }
vec3 seaHeat(float c){ float t = clamp((c-20.)/10.,0.,1.); vec3 cold = vec3(.030,.050,.095), mild = vec3(.008,.085,.23), warm = vec3(.006,.25,.36), hot = vec3(.03,.42,.38);
  return t<.45 ? mix(cold,mild,t/.45) : t<.75 ? mix(mild,warm,(t-.45)/.3) : mix(warm,hot,(t-.75)/.25); }
// Sample far cloud and its shadow in the same frame as the volume.
// Rotate around the storm on the curved Earth before looking up lat/lon.
vec2 highCloud(vec2 xz, float y) {
  vec2 ll = latlon(vec3(xz.x,y,xz.y));
  vec2 uv = vec2((ll.y-82.)/90.,(63.-ll.x)/90.);
  vec2 edge = abs(uv-.5);
  float cloud = texture(uWide,clamp(uv,.001,.999)).r;
  float shade = texture(uWide,clamp(uv+vec2(-.0016,-.0010),.001,.999)).r;
  return vec2(cloud,shade)*(1.-ss(.44,.5,max(edge.x,edge.y)));
}
vec3 ground(vec3 p, vec3 d, float t, float cloudShadow){
  vec2 ll = latlon(p); vec2 uv = vec2((ll.y-82.)/90., (63.-ll.x)/90.); vec2 uvn = vec2((ll.y-118.)/18., (28.-ll.x)/18.);
  vec3 land = texture(uLand,clamp(uv,.001,.999)).rgb; vec2 e = abs(uvn-.5); float nearBy = 1.-ss(.45,.495,max(e.x,e.y)); land = mix(land,texture(uCoast,clamp(uvn,.001,.999)).rgb,nearBy);
  land = land*land; float isLand = ss(.004,.022,max(land.r,land.g)); if(uTint>.5) isLand = 0.;
  vec2 eu = abs(uv-.5); isLand *= 1.-ss(.47,.5,max(eu.x,eu.y));
  vec3 n = normalize(p+vec3(0.,R,0.)); float r = length(p.xz); float mu = max(dot(n,uSun),0.);
  float close = 1.-ss(12.,95.,t); float peak = uWall+4.5; float wind = uWind*(r<peak?pow(r/peak,2.):pow(peak/r,.55));
  vec2 flow = normalize(vec2(p.z,-p.x)+1e-4); vec2 q = p.xz;
  vec3 bump = n; float foam = 0.;
  if(close>0.){ float big = waves(q*2.2), small = waves(q*9.+3.); float ex = waves((q+vec2(.05,0.))*2.2)-big, ey = waves((q+vec2(0.,.05))*2.2)-big;
    bump = normalize(n+vec3(-ex,0.,-ey)*(2.2*close)*(.25+wind/60.)); vec2 along = vec2(dot(q,flow),dot(q,vec2(-flow.y,flow.x)));
    float bend = waves(q*.9)*2.6; float streak = waves(vec2(r*4.5+bend*3., along.x*.3+bend+atan(p.z,p.x)*r*.35)); foam = close*ss(18.,75.,wind)*ss(.47,.74,streak*.42+small*.38+big*.24); }
  vec3 h = normalize(uSun-d); float shine = pow(max(dot(bump,h),0.),mix(90.,260.,close))*mix(.55,1.6,close); float fres = .02+.98*pow(1.-max(dot(bump,-d),0.),5.);
  float shadow = cloudShadow>=0. ? cloudShadow : (r<800. ? shadowOn(p) : 1.);
  vec4 w = weatherAt(p.xz,10.); float open = 1.-w.x*.8; if(r<26.) open = mix(open,1.,uEye*(1.-ss(uWall,uWall+6.,r)));
  vec3 sunny = sunColor(0.,max(dot(n,uSun),.02))*uSunPower*shadow;
  vec3 water = vec3(.006,.028,.060)*(sunny*mu*.9+vec3(.35,.45,.6)*open) + min(fres,.75)*vec3(.20,.27,.36)*open*.7*mix(.45,1.,uHaze) + sunny*shine*vec3(1.,.93,.8)*.22*ss(.2,.7,uHaze);
  water += foam*(sunny*mu*.35+vec3(.20,.24,.27)*(open+.35));
  // From high in the eye the sea still has whitecaps in the shadow of the wall.
  if(r<16. && t>75. && uEye>0.){
    vec2 q = turnBy(p.xz,uWallTurn-1.12*log(max(1.,r)));
    float swell = textureLod(uNoise,vec3(q*.28,.26),1.1).r;
    float fleck = textureLod(uNoise,vec3(q*.84,.13),1.4).g;
    float crest = ss(.49,.82,.54*swell+.46*fleck);
    float foam = (.1+.8*ss(.0,12.,r))*crest;
    water += vec3(.024,.057,.076)*(.26+foam)*ss(75.,140.,t)*uEye*(1.-ss(11.,16.,r));
  }
  vec3 soil = land*2.4*(sunny*mu*.55+vec3(.09,.12,.16)*open);
  if(uSeaShow>0.){ vec3 heat = mix(seaHeat(uSea), mix(vec3(.02,.10,.20),vec3(1.,.36,.08),ss(14.,62.,wind)), uTint)*(.5+.8*mu*mix(1.,shadow,.55)); float near1 = uCut<700. ? 1.-ss(120.,330.,r) : 1.-ss(900.,2100.,r); water = mix(water, heat*(.8+.4*waves(q*.12)), uSeaShow*near1*.82); }
  vec3 c = mix(water,soil,isLand);
  float veil = ss(682.,790.,r);
  if(veil>0.){
    Flow farFlow = materialAt(p.xz,12.);
    vec2 cover = highCloud(farFlow.a,p.y);
    if(farFlow.blend>0.) cover = mix(cover,highCloud(farFlow.b,p.y),farFlow.blend);
    vec3 lit = sunColor(8.,mu)*uSunPower*(.10+.40*mu)*(1.-.18*(cover.y-cover.x));
    c = mix(c*(1.-.35*cover.y*veil),lit,cover.x*veil*.95);
  }
  return c; }
/** Light under the storm: dim grey below the shield, open sky inside the eye. */
float insideEye(float r){ return uEye*(1.-ss(uWall-.5, uWall+4., r)); }
vec3 dayBelow(vec3 p, float inside){ float cover = inside>.99 ? 0. : weatherAt(p.xz,10.).x; vec3 flash = vec3(.72,.82,1.)*uFlash.w*exp(-length(p-uFlash.xyz)*1.21)*.50;
  return mix(mix(vec3(.30,.38,.50), vec3(.084,.128,.165), cover), vec3(.36,.47,.62), inside) + flash; }
/** What a wave facing this way mirrors: the grey shield, or the bright wall of cloud with blue above it. */
vec3 mirrored(vec3 p, vec3 m, float inside, vec3 day){
  vec3 grey = day*(.72+.75*m.y); if(inside<=0.) return grey;
  vec2 side = normalize(m.xz+1e-5); float b = dot(p.xz,side), w = uWall+1.5; float reach = -b+sqrt(max(b*b-dot(p.xz,p.xz)+w*w,.01));
  float edge = atan(14.5/reach), up = asin(clamp(m.y,0.,1.)); float lit = ss(-.7,.9,dot(side,-normalize(uSun.xz)));
  vec3 cloud = mix(vec3(.15,.23,.36), vec3(.74,.75,.75), lit*ss(.05,.8,up/edge)); return mix(grey, mix(cloud, vec3(.10,.24,.56), ss(edge-.06,edge+.06,up)), inside); }
float grainAt(vec3 q, float period, float t, float down){ return clamp(log2(t*uGrain*128./(period*sqrt(max(down,.03)))),0.,7.); }
/** The simulated waves. s: slope x, slope z, foam, height + 100 m. */
vec3 closeSea(vec4 s, vec3 p, vec3 d, float t){
  float r = length(p.xz), inside = insideEye(r), down = max(-d.y,.01); float peak = uWall+4.5; float wind = uWind*(r<peak?pow(r/peak,2.):pow(peak/r,.55));
  float patchy = textureLod(uNoise,vec3(p.x/7.3,.33,p.z/7.3),1.).r*.6+textureLod(uNoise,vec3(p.z/2.1,.81,p.x/2.1),1.).r*.4; s.xy *= .8+1.07*patchy; // Gusts roughen the water in patches.
  vec3 n = normalize(vec3(-s.x,1.,-s.y)); float facing = max(dot(n,-d),.03); vec3 day = dayBelow(p,inside); float mu = max(uSun.y,0.);
  float gap = inside>.99 ? 1. : mix(ss(.7,.1,weatherAt(p.xz,10.).x),1.,inside); vec3 sunny = gap>.01 ? sunColor(0.,mu)*uSunPower*shadowOn(p)*gap : vec3(0.);
  float far = ss(.5,4.,t); float fres = (.02+.98*pow(1.-facing,5.))*mix(1.,.55,far); vec3 m = reflect(d,n); m.y = abs(m.y)*.94+.06; m = normalize(m);
  float crest = ss(-3.,8.,s.w-100.); float through = pow(max(dot(normalize(d.xz+1e-5),normalize(uSun.xz)),0.),2.);
  vec3 body = vec3(.004,.020,.036)*(day*2.6+sunny*.9) + vec3(.020,.21,.185)*crest*(day*1.15+sunny*(.16+.5*through))*(1.-facing*.55);
  vec3 h = normalize(uSun-d); float glint = pow(max(dot(n,h),0.),mix(420.,70.,far))*mix(5.,1.1,far);
  vec3 c = mix(body, mirrored(p,m,inside,day), fres) + sunny*glint*vec3(1.,.95,.86)*.5;
  // Foam: fresh where crests fold, then drawn out by the wind into long streaks.
  float bent = textureLod(uNoise,vec3(p.x/.31,.9,p.z/.31),1.).r-.5; float along = atan(p.z,p.x)*28.5+bent*.064+uTime*.030;
  r += bent*.038+textureLod(uNoise,vec3(p.x/.77,.2,p.z/.77),.5).g*.029; vec3 q1 = vec3(along/.40, r/.034, .37), q2 = vec3(along/.15, r/.0135, .71), q3 = vec3(along/.060, r/.021, .6), q4 = vec3(along/.0155, r/.0062, .2), q5 = vec3(along/.0042, r/.0021, .45);
  float s1 = textureLod(uNoise,q1,grainAt(q1,.034,t,down)).r, s2 = textureLod(uNoise,q2,grainAt(q2,.0135,t,down)).r, bubbles = textureLod(uNoise,q5,grainAt(q5,.0021,t,down)).g, lace = textureLod(uNoise,q3,grainAt(q3,.021,t,down)).g*.42+textureLod(uNoise,q4,grainAt(q4,.0062,t,down)).g*.34+bubbles*.24;
  float blown = ss(20.,54.,wind); lace = clamp((lace-.22)*1.9,0.,1.); float streak = (1.-ss(.38,2.6,t))*blown*ss(.49,.76,s1*.42+s2*.34+lace*.26+(crest-.52)*.24+patchy*.05);
  float worn = mix(.82,.13,sqrt(clamp(s.z,0.,1.))); float fresh = ss(worn-.10,worn+.42,lace)*ss(.02,.16,s.z); float foam = clamp(max(fresh*mix(.18,1.,blown), streak*.77),0.,1.)*(1.-.62*far);
  return mix(c, (day*vec3(1.30,1.15,1.)*(1.4+1.1*crest)+sunny*mu*.42)*(.72+.5*bubbles), foam*.92); }
/** Rain running over the window. The airflow drives it outward from the point ahead. Returns how far each drop bends the view. */
vec2 drops(vec2 q, float amount){
  vec2 bend = vec2(0.); vec2 c = q-vec2(0.,-.12); float len = length(c)+1e-4; vec2 out1 = c/len;
  for(int i=0;i<3;i++){ float k = float(i); vec2 cell = vec2(atan(c.y,c.x)*(9.+5.*k)/3.14159, log(len)*(3.2+1.6*k)-uTime*(.16+.13*k));
    vec2 id = floor(cell), at = fract(cell)-.5; float dice = hash(id+k*17.3); if(dice>amount*(.34-.05*k)) continue;
    at -= (vec2(hash(id+3.1),hash(id+7.7))-.5)*.36; at.y *= at.y<0. ? .42 : 1.; float size = .055+.075*hash(id+9.2); float far = length(at)/size;
    if(far<1.){ vec2 lean = at/size*(1.-far*far*far); vec2 side = vec2(-out1.y,out1.x); bend -= (side*lean.x+out1*lean.y)*len*(.16-.03*k); } }
  // Fine still beads.
  vec2 g = q*26.; vec2 id = floor(g); vec2 at = fract(g)-.5-(vec2(hash(id+1.7),hash(id+5.3))-.5)*.6; float age = fract(uTime*.09+hash(id)); float size = .26*hash(id+2.9)*ss(0.,.12,age)*ss(1.,.7,age)*step(hash(id+8.8),amount*.75);
  if(size>.03){ float far = length(at)/size; if(far<1.) bend -= at/size*(1.-far*far)*.022; }
  return bend; }
vec3 tone(vec3 x){ x *= uLight; const mat3 a = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  x = a*x; x = (x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(b*x,0.,1.); }
void main(){
  vec2 q = (vUv-.5)*vec2(uSize.x/uSize.y,1.); vec2 uv = vUv; if(uGlass>.01) uv = clamp(vUv+drops(q,uGlass)*vec2(uSize.y/uSize.x,1.),.002,.998);
  vec3 d = rayFor(uv), o = uCam; vec2 sea = shell(o,d,0.); float hit = sea.x<sea.y&&sea.x>0. ? sea.x : -1.;
  // Restore local contrast lost to the history buffer's bilinear upscale.
  vec2 tap = toSamples(uv,uFocus);
  vec4 c = texture(uClouds,tap);
  if(o.y>100.){
    vec2 tick = 1./vec2(textureSize(uClouds,0));
    vec2 dx=vec2(tick.x,0.),dy=vec2(0.,tick.y);
    vec4 across = .5*(texture(uClouds,tap+dx)+texture(uClouds,tap-dx));
    vec4 along = .5*(texture(uClouds,tap+dy)+texture(uClouds,tap-dy));
    // Recover edge contrast across a bank, not along its wispy outline.
    float ex = length(across-c), ey = length(along-c);
    float bias = uFocus.z*(ex-ey)/(.012+ex+ey);
    vec4 adjacent = mix(across,along,.5-bias);
    float detail = ss(100.,225.,o.y)*mix(.33,.76+1.05*uFocus.z,ss(1.,1.41,tick.y*uSize.y));
    c.rgb = max(vec3(0.), c.rgb+detail*clamp(c.rgb-adjacent.rgb,-.48*c.rgb,.48*c.rgb));
    c.a = clamp(c.a+detail*(c.a-adjacent.a),0.,1.);
  }
  vec4 s = uNear>0. ? texture(uSurface,uv) : vec4(0.); if(s.w>50.&&hit<0.) hit = 15.; float tall = altitude(o);
  vec3 back = vec3(0.);
  if(c.a>.004 && uDeep<1.){ // Nothing to work out behind solid cloud.
  vec3 clear, haze;
  float shadow = -1.;
  if(uFarAir){
    vec4 attenuation = texture(uTransmission,uv);
    if(abs(attenuation.a-(hit>0. ? 1. : 0.))<.001){
      vec4 light = texture(uSkyLight,uv);
      clear = attenuation.rgb;
      haze = light.rgb;
      shadow = light.a;
    }
  }
  if(shadow<0.) haze = clearAir(o,d,0.,hit>0.?hit:1e5,hit>0.?(hit<20.?4:8):14,clear);
  if(hit>0.){ vec3 p = o+d*hit; float k = s.w>50. ? uNear*(1.-ss(11.,14.5,hit)) : 0.; if(k<1.) back = ground(p,d,hit,shadow); if(k>0.) back = mix(back,closeSea(s,p,d,hit),k);
    if(uNear>0.){ float murk = uNear*ss(.45,5.5,hit)*(1.-ss(.35,1.5,tall)*mix(.35,.85,insideEye(length(o.xz)))); vec3 veil = mix(vec3(.019,.033,.048)*uSunPower, vec3(.25,.35,.47), insideEye(length(o.xz))); back = mix(back,veil,murk*.94); } }
  else { float mu = dot(d,uSun); back = vec3(1.,.95,.86)*(ss(.99994,.99998,mu)*60.+pow(max(mu,0.),900.)*1.1)*uSunPower*.3;
    back += uTint*vec3(.010,.022,.045)*exp(-max(d.y,0.)*3.5); if(o.y>180.){
      vec2 cell = vec2(atan(d.z,d.x),asin(d.y))*630.;
      float star = hash(floor(cell));
      back += .33*smoothstep(.9985,1.,star)*exp(-dot(fract(cell)-.5,fract(cell)-.5)*17.);
    } }
  if(uSpray>0.){ // Spray torn off the crests hangs in the lowest tens of metres.
    float end = hit>0. ? exp(-0.) : 0.; float column = .024*abs((exp(-tall/.024)-end)/(abs(d.y)<.002?.002:d.y)); vec3 p = o+d*(hit>0.?hit*.8:4.);
    float rush = textureLod(uNoise,vec3(atan(p.z,p.x)*28.5/.7-uTime*.09, length(p.xz)/.16, .2+uTime*.03),1.).r;
    float fog = 1.-exp(-min(column,3.)*uSpray*4.4*(.2+1.8*ss(.17,.72,rush))); vec3 day = dayBelow(p,insideEye(length(p.xz))); back = mix(back, day*1.08, fog); }
  back = back*clear+haze; }
  vec3 col = back*c.a+c.rgb;
  if(uDeep>0.){ // The grain of the smaller picture evens out over any 3 x 3 of its pixels.
    vec2 g = 1./vec2(textureSize(uInside,0)); vec4 wall = vec4(0.);
    for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) wall += texture(uInside,uv+g*vec2(x,y))/9.;
    col = mix(col,wall.rgb,uDeep); c.a = mix(c.a,wall.a,uDeep); }
  if(uGlass>.01){ // Sheets of rain swept along by the gusts, at three distances.
    vec2 with = normalize(vec2(o.z,-o.x)+1e-4); float blown = uTime*.058, sheet = 0.;
    for(int i=0;i<3;i++){ float far = .035*exp2(float(i)*1.25); if(hit>0.&&hit<far) break; vec3 at = o+d*far; float a = dot(at.xz,with)-blown, b = dot(at.xz,vec2(-with.y,with.x));
      float big = textureLod(uNoise,vec3(a/.34+tall*2.,at.y/.30,b/.30),0.).r, fine = textureLod(uNoise,vec3((a+at.y*2.2)/.10,(at.y-a*.10)/.012,b/.05),0.).r; sheet += ss(.46,.80,big)*(.35+1.3*ss(.35,.75,fine)); }
    vec3 day = dayBelow(o,insideEye(length(o.xz))); col = mix(col, day*1.5, min(sheet*.12,.45)*uGlass); }
  float glow = pow(max(dot(d,uSun),0.),6.)*c.a; col += vec3(1.,.87,.67)*glow*uGlow;
  if(uGlow>0.){
    float theta = acos(clamp(dot(d,uSun),-1.,1.));
    vec3 aureole = vec3(1.,.77,.48)*exp(-theta*13.)+vec3(.40,.58,.91)*exp(-theta*3.)*.27;
    col += uGlow*3.3*c.a*aureole;
  }
  if(uMist>0.){ // Shreds of cloud rushing at the window.
    vec3 side = normalize(cross(uGoing,vec3(0.,1.,0.))), up = cross(side,uGoing); float ahead = dot(d,uGoing);
    if(ahead>.12){ vec2 v = vec2(dot(d,side),dot(d,up))/ahead; float sum = 0., all = 0.; for(int i=0;i<4;i++){ float f = fract(uTime*.85+float(i)*.25); float size = exp2(-f*3.2)*1.9; float w = f*f*ss(1.,.72,f);
        sum += w*ss(.30,.78,textureLod(uNoise,vec3(v*size*.42+float(i)*.37+floor(uTime*.85+float(i)*.25)*.618,.13*float(i)),0.).r); all += w; }
      vec3 day = dayBelow(o,0.); col = mix(col, day*(.23+1.65*sum/all), uMist*(1.-uDeep)*.34*ss(.12,.5,ahead)); }
    col += vec3(.72,.82,1.)*uFlash.w*uMist*.034; }
  if(uFlash.w>.01) col += lightning(o,d,hit,c.a);
  float rimHaze = ss(110.,450.,tall);
  col += rimHaze*exp(-abs(dot(normalize(o+vec3(0.,R,0.)),d)+sqrt(max(0.,1.-R*R/((R+tall)*(R+tall)))))*95.)*vec3(.095,.31,.69);
  if(rimHaze>0.){
    float along = dot(normalize(d.xz),normalize(uSun.xz));
    float muH=dot(normalize(o+vec3(0.,R,0.)),d)+sqrt(max(0.,1.-R*R/((R+tall)*(R+tall))));
    float flare=exp(-max(0.,1.-along)*7.-abs(muH)*9.);
    col+=rimHaze*(vec3(1.,.51,.22)*(.37*flare+1.35*pow(flare,4.)));
    col=mix(col,col*vec3(.80,.99,1.12)+vec3(.004,.012,.017),.55*(1.-ss(.16,.64,col.g))*rimHaze);
  }
  col = tone(col); col = pow(col,vec3(1./2.2)); col = mix(col, col*col*(3.-2.*col), .42);
  if(uTint>0.){
    float r = length(o.xz+d.xz*max(hit,0.));
    float falloff = 1.-ss(92.,180.,r);
    vec3 dark = vec3(.012,.059,.104)*exp(-abs(d.y+.105)*5.);
    if(hit>0.) dark+=vec3(.13,.23,.36)*exp(-r*.023);
    col = mix(col, dark, uTint*(.96-.73*falloff)*c.a);
  }
  // Under the gauge the photograph keeps its own colours, a little darker away from the eye, so that the wind stands out.
  if(uMap>0.){ float r = length(o.xz+d.xz*max(hit,0.)); col = mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.18)*vec3(.93,1.,1.09)*mix(.72,.42,ss(24.,150.,r)); }
  col += (hash(gl_FragCoord.xy+fract(uTime))-.5)/255.; outColor = vec4(col,1.);
}`
