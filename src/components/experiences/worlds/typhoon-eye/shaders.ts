/** All drawing happens in full-screen passes: noise -> weather map -> clouds -> history -> picture. Units are km. */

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

/** Shared by the weather map and the clouds: how the pattern turns. Two copies fade into each other so it never winds up. */
const swirl = /* glsl */ `
uniform float uPhase, uTwist;
vec2 turned(vec2 p, float phase){ float r = length(p); float spin = min(1., pow(26./max(r,1.), 1.45));
  float a = (phase-.5)*uTwist*spin; float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }`

/** Top view of the storm this instant. r: cover, g: cloud-top height / 18 km, b: rain bands under the canopy, a: low clouds. */
export const weatherFragment = head + swirl + /* glsl */ `
uniform sampler2D uStorm; uniform sampler3D uNoise; uniform float uWind, uRot; out vec4 outColor;
vec2 look(vec2 p){ vec2 uv = p/1600.+.5; uv = clamp(uv, .002, .998);
  return vec2(textureLod(uStorm, vec2(uv.x*.5, uv.y), 0.).r, textureLod(uStorm, vec2(uv.x*.5+.5, uv.y), 0.).r); }
void main(){
  vec2 p = (vUv-.5)*1600.; float r = length(p);
  float whole = smoothstep(14., 58., uWind);
  float inner = 1. - smoothstep(520., 780., r);
  vec2 q = p;
  float f1 = uPhase, f2 = fract(uPhase+.5), w = 1.-abs(2.*f1-1.);
  vec2 a = turned(q,f1), b = turned(q,f2);
  vec2 m = mix(look(b), look(a), w);
  // Spiral rain bands, tightening toward the wall.
  float angle = atan(-p.y, p.x), lr = log(max(r, 4.));
  float warp = (textureLod(uNoise, vec3(p/330., .12), 0.).a-.5)*3.4;
  float arms = .5+.5*cos(3.*(angle + 3.5*lr - uRot) + warp);
  float arms2 = .5+.5*cos(5.*(angle + 3.1*lr - uRot*1.15) - warp*1.6 + 1.3);
  // A weak storm loses its solid shield: lone thunderstorm clusters, then only wisps.
  vec2 na = mix(b, a, step(.5, w));
  float lump = mix(textureLod(uNoise, vec3(b/420., .31), 0.).r, textureLod(uNoise, vec3(a/420., .31), 0.).r, w);
  float fine = mix(textureLod(uNoise, vec3(b/150., .67), 0.).g, textureLod(uNoise, vec3(a/150., .67), 0.).g, w);
  float ragged = smoothstep(.42, .68, lump*.72 + fine*.34 + whole*.55 + (1.-whole)*(max(arms,arms2*.8)-.62)*.26*smoothstep(560.,380.,r) - .12*(1.-whole)*smoothstep(60.,300.,r));
  float loss = mix(1., mix(ragged, 1., whole), inner);
  float alive = mix(1., smoothstep(8., 26., uWind)*.65+.35, inner);
  float cover = m.x * loss * alive;
  float top = m.y * mix(1., mix(mix(.35,.8,ragged), 1., whole), inner) * mix(1., 1.04, smoothstep(76., 95., uWind)*inner);
  float bands = smoothstep(.55, 1., max(arms, arms2*.9) + (fine-.5)*.6);
  bands *= smoothstep(520., 300., r) * mix(.35, 1., whole);
  float low = smoothstep(.40, .62, textureLod(uNoise, vec3(p/44. + vec2(uRot*.4, 0.), .45), 0.).r);
  outColor = vec4(cover, top, bands, low);
}`

/** Geometry of the curved Earth and the storm's density. */
const storm = /* glsl */ `
const float R = 6371.;
uniform sampler2D uWeather; uniform sampler3D uNoise;
uniform float uTall, uEye, uWall, uCut, uWind, uRot; uniform vec3 uSun;
float altitude(vec3 p){ float q = dot(p,p)+2.*R*p.y; return q/(sqrt(R*R+q)+R); }
/** Distances along the ray to a shell at height h; x > y when it misses. */
vec2 shell(vec3 o, vec3 d, float h){ float b = dot(o,d)+R*d.y; float c = dot(o,o)+2.*R*(o.y-h)-h*h; float k = b*b-c; if(k<0.) return vec2(1e9,-1e9);
  k = sqrt(k); float far = b>0. ? -b-k : -b+k; float other = abs(far)>1e-6 ? c/far : 0.; return vec2(min(far,other), max(far,other)); }
float ss(float a, float b, float x){ return smoothstep(a,b,x); }
vec4 weatherAt(vec2 p){ float edge = 1.-ss(720.,795., max(abs(p.x),abs(p.y))); vec4 w = textureLod(uWeather, p/1600.+.5, 0.); w.x *= edge; return w; }
/** The smooth outline of the cloud before noise eats into it. out: height, cloud top. */
float outline(vec3 p, float wob, out float h, out float top){
  h = altitude(p)/uTall; top = 0.;
  if(h<0.||h>18.4||p.z>uCut) return 0.;
  vec4 w = weatherAt(p.xz); float r = length(p.xz);
  float cover = w.x; top = w.y*18.;
  float core = 1.-ss(20., 32., r);
  float grown = ss(14.,50.,uWind);
  float rim = mix(11.6, 15.4, ss(uWall+2.5, uWall+13., r)) * mix(.7,1.,grown);
  top = mix(top, rim, core); cover = mix(cover, mix(cover,1.,grown), core);
  if(h>top+.6) return 0.;
  float shift = (wob-.5);
  float inside = uWall + .1*h + .018*h*h + shift*8.5 + .8*sin(3.*atan(p.z,p.x) + uRot*3. + h*.3);           // sloping inner face of the eyewall
  float eye = ss(inside-1.3, inside+2.3, r);
  float open = mix(1., eye, uEye);
  float roof = top + shift*mix(1.7,.9,ss(11.,14.5,top));
  float base = mix(5.2, max(top-2.6, 5.), ss(150.,430.,r));
  base = min(base, max(.7, top-1.6));
  float canopy = cover * ss(base-.2, base+1.4, h + shift*2.) * (1.-ss(roof-1.1, roof+.15, h));
  float under = ss(.3,1.2,h+shift*.8) * (1.-ss(base,base+1.8,h)) * min(1.,cover*1.4);
  float arm = ss(.18+.32*ss(1.,base,h)-.25*ss(base-1.4,base+.6,h), 1., w.z+shift*1.1);
  float wall = (1.-ss(inside+8., inside+17., r)) * ss(.15,.7,h) * grown * mix(1., .6, ss(inside+3.,inside+6.,r)*(1.-ss(5.,8.,h)));
  float d = max(canopy, max(under*arm*.95, wall*cover*(1.-ss(roof-1.1,roof+.15,h))));
  // Low broken cloud on the floor of the eye.
  float floorCloud = w.w * ss(.45,.8,h) * (1.-ss(1.2,1.9+shift,h)) * ss(-.2,1.,1.-eye) * .85;
  return max(d*open, floorCloud*uEye);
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

export const cloudFragment = head + swirl + storm + phase + air + cameraRays + /* glsl */ `
uniform int uSteps; uniform float uPixel, uFrame, uTint, uSunPower; uniform vec4 uFlash; uniform float uWarm;
layout(location=0) out vec4 outColor; layout(location=1) out vec4 outDepth;
vec4 noiseAt(vec3 p, float h, float scale, float lod){ if(scale<10.) h *= 1.7; float w = 1.-abs(2.*uPhase-1.);
  vec2 a = turned(p.xz,uPhase), b = turned(p.xz,fract(uPhase+.5));
  vec4 na = textureLod(uNoise, vec3(a.x,h*1.25,a.y)/scale, lod), nb = textureLod(uNoise, vec3(b.x,h*1.25,b.y)/scale+.37, lod);
  vec4 n = mix(nb,na,w); return clamp((n-.5)/sqrt(w*w+(1.-w)*(1.-w))*.92+.5, 0., 1.); }
float density(vec3 p, float t, out float h, out float top){
  h = altitude(p)/uTall; if(h>18.4||h<0.||p.z>uCut) return 0.;
  float lod = log2(max(t*uPixel,.02)/.24);
  float distant = ss(.6,3.,lod);                                 // from orbit the satellite map is the detail
  vec4 n = noiseAt(p, h, 31., max(lod,0.));
  float body = outline(p, mix(n.r*.55+n.a*.25+n.g*.2,.5,distant), h, top); if(body<.015) return 0.;
  float high = ss(9.,14.,h);
  float eat = mix(mix(.86,.42,high)*(1.-n.r*.62-n.g*.38), .03, distant);
  float d = clamp((body-eat)/(1.-eat),0.,1.);
  if(d>0. && lod<1.6){ vec4 f = noiseAt(p, h, 6.3, max(lod+2.3,0.)); float amount = (1.-ss(.2,1.6,lod))*mix(.8,.42,high);
    float carve = (1.-(f.g*.62+f.b*.38))*amount*(1.-d*.45); d = clamp((d-carve)/(1.-carve*.75),0.,1.); }
  d = mix(ss(0.,.34,d)*mix(.55,1.,d), d, ss(-1.,2.2,lod));
  return d*mix(1.35,.8,high)*mix(1.,d,distant*.6); }
float shade(vec3 p, float t, float grain){ float h, top; float tall = mix(1.,uTall,.72);
  float s = .13, at = s, sum = 0.; float distant = ss(150.,900.,t);
  if(t<90.) sum = density(p+uSun*s*.6*tall,t,h,top)*s*1.3;
  s = .3;
  for(int i=0;i<5;i++){ vec3 q = p+uSun*(at+s*(.36+.28*grain))*tall; h = altitude(q)/uTall; if(h>17.5) break;
    float n = i<3&&distant<.95 ? mix(noiseAt(q,h,31.,1.).r,.5,distant) : .5;
    float o = outline(q,n,h,top); float eat = mix(.75,.4,ss(9.,14.,h))*(1.-n)*(1.-distant); sum += clamp((o-eat)/(1.-eat),0.,1.)*s; at += s; s *= 2.2; }
  return sum; }
float dither(vec2 p, float f){ p += 5.588238*mod(f,64.); return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec3 d = rayFor(vUv), o = uCam;
  vec2 top = shell(o,d,18.4*uTall), sea = shell(o,d,0.);
  float near = max(top.x,0.), far = top.y; if(sea.x<sea.y && sea.y>0. && sea.x>0.) far = min(far,sea.x);
  outColor = vec4(0.,0.,0.,1.); outDepth = vec4(1e5); if(far<=near) return;
  // Nothing outside the square the satellite saw.
  vec2 inv = 1./(d.xz+vec2(1e-7)); vec2 ta = (-797.-o.xz)*inv, tb = (797.-o.xz)*inv;
  near = max(near, max(min(ta.x,tb.x),min(ta.y,tb.y))); far = min(far, min(max(ta.x,tb.x),max(ta.y,tb.y))); 
  if(uCut<700.){ float tc = (uCut-o.z)/d.z; if(d.z<0.) near = max(near,tc); else far = min(far,tc); }
  far = min(far, near+1500.); if(far<=near) return;
  float mu = dot(d,uSun); float span = far-near;
  float grain = dither(gl_FragCoord.xy,uFrame);
  float t = near; vec3 light = vec3(0.); float through = 1.; float depthSum = 0., weight = 0.;
  float least = near>1. ? clamp(span/float(uSteps)*1.05, .16*uTall, 2.6*uTall) : .11;
  float grow = near>1. ? .0 : 6.2/float(uSteps)*.62; 
  t += least*grain; int hollow = 0; bool fine = false; bool roomy = near<=1.; float before = 0.;
  vec3 sunLit = sunColor(9.,uSun.y)*uSunPower;
  for(int i=0;i<uSteps;i++){
    if(t>far||through<.012) break;
    vec3 p = o+d*t; float h,roof; float den = density(p,t,h,roof);
    den *= roomy ? ss(.3,6.,t) : 1.; float dt = roomy ? max(least,(t-near)*grow) : least*(1.+float(i)*.012);
    if(uTint>0.){ float er = length(p.xz); light += through*vec3(1.,.36,.09)*uTint*uWarm*(1.-ss(uWall-1.,uWall+3.,er))*exp(-pow((h-7.)/4.5,2.))*dt*(den>.004?0.:1.); }
    if(den<=.004){ hollow++; if(fine&&hollow<5) dt *= .4; else { fine = false; dt *= hollow>2?1.8:1.; } before = dt; t += dt; continue; }
    // First touch: step back and walk the edge slowly, so near clouds keep crisp outlines.
    if(!fine){ fine = true; hollow = 0; t = max(near,t-before*.8); t += before*.2*grain; continue; }
    dt = roomy ? max(.07, dt*mix(.3,.9,1.-through)) : dt*mix(.4,1.1,1.-through);
    hollow = 0; before = dt;
    float ext = den*mix(2.1,1.5,ss(400.,1500.,t))/mix(1.,uTall,.8);
    float tau = shade(p,t,grain)*1.5;
    // Light that bounced many times fades more slowly and loses its direction (Wrenninge).
    float s1 = exp(-tau)*mix(hg(mu,.72),hg(mu,-.18),.42), s2 = .55*exp(-tau*.30)*mix(hg(mu,.4),hg(mu,-.1),.5), s3 = .36*exp(-tau*.08)*.0796;
    float under = max(roof-h,0.); float edge = 1.-.5*exp(-den*7.);
    vec3 sky = mix(vec3(.26,.36,.52), vec3(.46,.60,.82), ss(4.,15.,h))*(.045+.10*(1.-den)*(1.-den)+.85*exp(-under*.34*(.35+den)));
    if(roomy) sky *= .3+1.5*ss(.25,.8,noiseAt(p+vec3(9.,0.,4.),h,24.,1.).r);
    sky += vec3(.10,.15,.19)*exp(-h*.45)*.25;
    vec3 lit = sunLit*(s1+s2+s3)*4.7*edge + sky*.30*uSunPower/3.;
    if(uFlash.w>0.){ float fd = length((p-uFlash.xyz)); lit += vec3(.72,.82,1.)*uFlash.w*exp(-fd*.42)*7.; }
    if(uTint>0.){ // On the cut face, colour shows how warm the air is.
      vec3 heat = h<5.5 ? mix(vec3(1.,.38,.10),vec3(1.,.80,.60),ss(.3,5.5,h)) : mix(vec3(1.,.80,.60),vec3(.20,.42,.86),ss(5.5,14.5,h));
      float body = .30+.55*dot(lit,vec3(.33)); lit = mix(lit, heat*body, uTint*exp(-(uCut-p.z)*.14)*.92); }
    float pass = exp(-ext*dt); vec3 add = lit*(1.-pass); light += through*add; float gone = through*(1.-pass); depthSum += t*gone; weight += gone; through *= pass; t += dt; }
  if(weight<=0.001){ outColor = vec4(light,1.); return; }
  float depth = depthSum/weight; vec3 clear; vec3 haze = clearAir(o,d,0.,depth,6,clear);
  float cover = 1.-through; through = through<.02 ? 0. : (through-.02)/.98;
  outColor = vec4(light*clear + haze*cover, through); outDepth = vec4(depth);
}`

export const historyFragment = head + cameraRays + /* glsl */ `
uniform sampler2D uNow, uDepth, uBefore; uniform mat4 uLastView; uniform vec3 uLastCam; uniform float uKeep; uniform vec2 uTexel; out vec4 outColor;
void main(){ vec4 now = texture(uNow,vUv); vec4 lo = now, hi = now, mean = now, sq = now*now; float depth = texture(uDepth,vUv).r;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ if(x==0&&y==0) continue; vec2 q = vUv+vec2(x,y)*uTexel; vec4 c = texture(uNow,q); lo = min(lo,c); hi = max(hi,c); mean += c; sq += c*c; depth = min(depth,texture(uDepth,q).r); }
  mean /= 9.; vec4 dev = sqrt(max(sq/9.-mean*mean,0.)); lo = max(lo,mean-dev*1.35); hi = min(hi,mean+dev*1.35);
  vec3 world = uCam+rayFor(vUv)*min(depth,6e3); vec4 q = uLastView*vec4(world-uLastCam,1.); vec2 uv = q.xy/q.w*.5+.5;
  bool gone = q.w<=0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)));
  vec4 old = clamp(texture(uBefore,uv),lo,hi); outColor = mix(now, old, gone?0.:uKeep); }`

export const pictureFragment = head + storm + phase + air + cameraRays + /* glsl */ `
uniform sampler2D uClouds, uLand, uNear, uWide; uniform float uTint, uTime, uLight, uRain, uSea, uSeaShow, uGlow, uSunPower, uHide; uniform vec2 uSize; out vec4 outColor;
const vec2 HOME = vec2(18.694,126.833);
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float value(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float waves(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*value(p); p = mat2(1.6,1.2,-1.2,1.6)*p+vec2(uTime*.35,uTime*.21); a *= .5; } return s; }
vec2 latlon(vec3 p){ vec3 n = normalize(p+vec3(0.,R,0.)); float a = radians(HOME.x); float y = n.y*sin(a)-n.z*cos(a), c = n.y*cos(a)+n.z*sin(a); return vec2(degrees(asin(clamp(y,-1.,1.))), HOME.y+degrees(atan(n.x,c))); }
float shadowOn(vec3 p){ float sum = 0.; for(int i=0;i<4;i++){ float h,t; float s = (1.2+float(i)*3.9)*uTall; vec3 q = p+uSun*s/max(uSun.y,.2); float o = outline(q,.5,h,t); sum += o; } return exp(-sum*1.1); }
vec3 seaHeat(float c){ float t = clamp((c-20.)/10.,0.,1.); vec3 cold = vec3(.030,.050,.095), mild = vec3(.008,.085,.23), warm = vec3(.006,.25,.36), hot = vec3(.03,.42,.38);
  return t<.45 ? mix(cold,mild,t/.45) : t<.75 ? mix(mild,warm,(t-.45)/.3) : mix(warm,hot,(t-.75)/.25); }
vec3 ground(vec3 p, vec3 d, float t){
  vec2 ll = latlon(p); vec2 uv = vec2((ll.y-82.)/90., (63.-ll.x)/90.); vec2 uvn = vec2((ll.y-118.)/18., (28.-ll.x)/18.);
  vec3 land = texture(uLand,clamp(uv,.001,.999)).rgb; vec2 e = abs(uvn-.5); float nearBy = 1.-ss(.45,.495,max(e.x,e.y)); land = mix(land,texture(uNear,clamp(uvn,.001,.999)).rgb,nearBy);
  land = land*land; float isLand = ss(.004,.022,max(land.r,land.g)); if(uTint>.5) isLand = 0.; 
  vec2 eu = abs(uv-.5); isLand *= 1.-ss(.47,.5,max(eu.x,eu.y));
  vec3 n = normalize(p+vec3(0.,R,0.)); float r = length(p.xz); float mu = max(dot(n,uSun),0.);
  float close = 1.-ss(12.,95.,t); float peak = uWall+4.; float wind = uWind*(r<peak?pow(r/peak,2.):pow(peak/r,.55));
  vec2 flow = normalize(vec2(p.z,-p.x)+1e-4); vec2 q = p.xz; 
  vec3 bump = n; float foam = 0.;
  if(close>0.){ float big = waves(q*2.2), small = waves(q*9.+3.); float ex = waves((q+vec2(.05,0.))*2.2)-big, ey = waves((q+vec2(0.,.05))*2.2)-big;
    bump = normalize(n+vec3(-ex,0.,-ey)*(2.2*close)*(.25+wind/60.)); vec2 along = vec2(dot(q,flow),dot(q,vec2(-flow.y,flow.x)));
    float bend = waves(q*.9)*2.6; float streak = waves(vec2(r*4.5+bend*3., along.x*.3+bend+atan(p.z,p.x)*r*.35)); foam = close*ss(18.,75.,wind)*ss(.47,.74,streak*.42+small*.38+big*.24); }
  vec3 h = normalize(uSun-d); float shine = pow(max(dot(bump,h),0.),mix(90.,260.,close))*mix(.55,1.6,close); float fres = .02+.98*pow(1.-max(dot(bump,-d),0.),5.);
  float shadow = r<800. ? shadowOn(p) : 1.;
  vec4 w = weatherAt(p.xz); float open = 1.-w.x*.8; if(r<26.) open = mix(open,1.,uEye*(1.-ss(uWall,uWall+6.,r)));
  vec3 sunny = sunColor(0.,max(dot(n,uSun),.02))*uSunPower*shadow;
  vec3 water = vec3(.006,.028,.060)*(sunny*mu*.9+vec3(.35,.45,.6)*open) + min(fres,.75)*vec3(.20,.27,.36)*open*.7*mix(.45,1.,uHaze) + sunny*shine*vec3(1.,.93,.8)*.22*ss(.2,.7,uHaze);
  water += foam*(sunny*mu*.35+vec3(.20,.24,.27)*(open+.35));
  vec3 soil = land*2.4*(sunny*mu*.55+vec3(.09,.12,.16)*open);
  if(uSeaShow>0.){ vec3 heat = mix(seaHeat(uSea), mix(vec3(.02,.10,.20),vec3(1.,.36,.08),ss(14.,62.,wind)), uTint)*(.5+.8*mu*mix(1.,shadow,.55)); float near1 = uCut<700. ? 1.-ss(120.,330.,r) : 1.-ss(900.,2100.,r); water = mix(water, heat*(.8+.4*waves(q*.12)), uSeaShow*near1*.82); }
  vec3 c = mix(water,soil,isLand);
  float veil = ss(700.,790.,max(abs(p.x),abs(p.z))); if(veil>0.){ float cl = texture(uWide,clamp(uv,.001,.999)).r*(1.-ss(.44,.5,max(eu.x,eu.y))); 
    float cs = texture(uWide,clamp(uv+vec2(-.0016,-.0010),.001,.999)).r; c = mix(c*(1.-.35*cs*veil), sunColor(8.,mu)*uSunPower*(.10+.40*mu)*(1.-.18*(cs-cl)), cl*veil*.95); }
  return c; }
vec3 tone(vec3 x){ x *= uLight; const mat3 a = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  x = a*x; x = (x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(b*x,0.,1.); }
void main(){
  vec3 d = rayFor(vUv), o = uCam; vec2 sea = shell(o,d,0.); float hit = sea.x<sea.y&&sea.x>0. ? sea.x : -1.;
  vec3 clear; vec3 haze = clearAir(o,d,0.,hit>0.?hit:1e5,hit>0.?8:14,clear); vec3 back = vec3(0.);
  if(hit>0.) back = ground(o+d*hit,d,hit);
  else { float mu = dot(d,uSun); back = vec3(1.,.95,.86)*(ss(.99994,.99998,mu)*60.+pow(max(mu,0.),900.)*1.1)*uSunPower*.3;
    back += uTint*vec3(.010,.022,.045)*exp(-max(d.y,0.)*3.5); float star = o.y>200. ? step(.9975,hash(floor(d.xy*420.)+floor(d.z*420.)))*.10 : 0.; back += star; }
  back = back*clear+haze;
  vec4 c = texture(uClouds,vUv); vec2 px = .75/vec2(textureSize(uClouds,0)); c = c*.4 + .15*(texture(uClouds,vUv+px)+texture(uClouds,vUv-px)+texture(uClouds,vUv+vec2(px.x,-px.y))+texture(uClouds,vUv+vec2(-px.x,px.y))); vec3 col = back*c.a+c.rgb;
  float glow = pow(max(dot(d,uSun),0.),6.)*c.a; col += vec3(1.,.9,.72)*glow*uGlow;
  col = tone(col); col = pow(col,vec3(1./2.2)); col = mix(col, col*col*(3.-2.*col), .42);
  if(uRain>0.){ vec2 q = (vUv-.5)*vec2(uSize.x/uSize.y,1.); float s = 0.; for(int i=0;i<3;i++){ float k = 1.+float(i)*.7; vec2 u = mat2(.93,.37,-.37,.93)*q*vec2(46.,3.1)*k; u.x += float(i)*7.3; float col0 = floor(u.x); u.y += uTime*(9.+hash(vec2(col0,i))*7.)+hash(vec2(col0,3.))*30.;
      float on = step(.80,hash(vec2(col0,floor(u.y)+float(i)*17.))); float x = abs(fract(u.x)-.5); s += on*ss(.12,.0,x)*ss(0.,.35,fract(u.y))*ss(1.,.5,fract(u.y))/k; } col = mix(col, vec3(.80,.87,.93), min(s*uRain*.34,.5)); }
  col += (hash(gl_FragCoord.xy+fract(uTime))-.5)/255.; outColor = vec4(col,1.);
}`
