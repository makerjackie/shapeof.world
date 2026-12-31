/**
 * The glowing disc and the bent light around the black hole. Written for this world.
 * Units: the black hole's radius (Schwarzschild radius) is 1 at full mass, light speed is 1.
 * The disc lies in the xy plane; its gas turns counter-clockwise about +z.
 */

export const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D; precision highp samplerCube;
const float PI = 3.14159265359, TAU = 6.28318530718;
`

/** Tileable 3D noise, rendered slice by slice once. */
export const NOISE3D = HEAD + `
uniform float uZ, uS; out vec4 o;
uvec3 h3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 rnd(ivec3 c, int per, int seed){ c = ((c%per)+per)%per; return vec3(h3(uvec3(c + seed*131)))/4294967295.; }
float gn(vec3 p, int per, int seed){
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); float s = 0.;
  for(int k=0;k<8;k++){ ivec3 c = ivec3(k&1,(k>>1)&1,(k>>2)&1); vec3 g = rnd(i+c,per,seed)*2.-1.; vec3 d = f-vec3(c);
    vec3 w = mix(1.-u,u,vec3(c)); s += dot(normalize(g+1e-4),d)*w.x*w.y*w.z; }
  return s;
}
float wor(vec3 p, int per, int seed){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float m = 9.;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec3 c=ivec3(x,y,z); vec3 d = vec3(c)+rnd(i+c,per,seed)-f; m=min(m,dot(d,d)); }
  return sqrt(m); }
float fbm(vec3 p, int per, int oct, int seed){ float a=.5,s=0.; for(int k=0;k<oct;k++){ s+=a*gn(p*float(per),per,seed+k); per*=2; a*=.52; } return s; }
void main(){
  vec3 p = vec3(gl_FragCoord.xy/uS, uZ);
  float a = fbm(p,4,4,1)*1.25+.5;
  float b = fbm(p,8,4,11)*1.25+.5;
  float w = 1.-wor(p*6.,6,21)*.95; w = mix(w, 1.-wor(p*12.,12,22)*.95, .35);
  float r = 0.; { float am=.55; int per=5; for(int k=0;k<4;k++){ r += am*(1.-abs(gn(p*float(per),per,31+k))*2.6); per*=2; am*=.5; } }
  o = clamp(vec4(a,b,w,r*.95),0.,1.);
}`

const COMMON = `
const float LR0 = 0.7884573603642703;  // ln 2.2
const float LR1 = 2.772588722239781;   // ln 16
const float ROUT = 13.6;               // the disc has faded out here
uniform float uTime;                   // gas time in r_s/c; runs slower when the mass is turned down
float omega(float r){ return sqrt(.5/(r*r*r)); }   // Keplerian, exact in Schwarzschild coordinate time, at full mass
// Planck radiance at 610/550/465 nm, normalised to 1 at 6500 K
vec3 bb0(float T){ return vec3(36.7,54.9,115.8)/(exp(min(vec3(23587.,26160.,30942.)/max(T,300.),60.))-1.); }
// black-body colour at unit luminance; brightness is carried separately as (T g)^4
vec3 bb(float T){ vec3 c = bb0(T); return c/dot(c,vec3(.2126,.7152,.0722)); }
`

/** Disc atlas: (angle, ln r) -> height, density, turbulence. */
export const GEO = HEAD + COMMON + `
uniform sampler3D uN; uniform vec2 uSize; uniform float uCyc, uLod; uniform vec3 uFlow; out vec4 o;   // uFlow: how often banks and strands repeat round the disc (whole numbers), and how fine the strands are
vec4 N(vec3 p, float l){ return textureLod(uN,p,l+uLod); }
vec4 layer(float phi, float lr, float r, float seed){
  float f = phi/TAU; vec3 sd = vec3(seed*.37, seed*.61, seed*.23);
  vec3 q = vec3(phi, lr, seed*5.1);
  float wx = sin(2.*q.x+4.7*q.y+q.z)*.40 + sin(5.*q.x-7.9*q.y+q.z*1.7)*.32 + sin(11.*q.x+13.*q.y+q.z*2.3)*.17 + sin(23.*q.x-19.*q.y+q.z*3.1)*.09;
  float wy = sin(3.*q.x-5.3*q.y+q.z*1.3)*.45 + sin(7.*q.x+11.*q.y+q.z*.7)*.33 + sin(17.*q.x-21.*q.y+q.z*2.9)*.14;
  float l2 = lr + wx*mix(.045,.028,smoothstep(5.,10.,r)), f2 = f + wy*.012;
  vec4 A = N(vec3(f2*2., l2*1.5, .37)+sd, 0.);           // broad swells
  vec4 B = N(vec3(f2*uFlow.x, l2*4.9, .71)+sd, 1.);           // cloud banks
  vec4 C = N(vec3(f2*uFlow.y, l2*13.*uFlow.z, .53)+sd, 2.);          // streaks
  vec4 D = N(vec3(f2*2., l2*19., .19)+sd, 2.8);          // fine grooves of the inner disc
  float swell = A.x*.55 + A.w*.45, bank = B.x*.5 + B.w*.5, str = C.y*.5 + C.w*.5;
  return vec4(swell, bank, mix((D.y*.6+D.w*.4-.5)*1.2+.5, str, smoothstep(5.,10.,r)), B.z);
}
void main(){
  vec2 uv = gl_FragCoord.xy/uSize; float phi = uv.x*TAU, lr = mix(LR0,LR1,uv.y), r = exp(lr), om = omega(r);
  vec4 acc = vec4(0.); float w2=0.;
  for(int i=0;i<2;i++){
    float c = uTime/uCyc + float(i)*.5, k = floor(c), t = (c-k)*uCyc, w = 1.-abs(2.*(c-k)-1.); w = w*w*(3.-2.*w); k = mod(k,64.);
    vec4 l = layer(phi - om*(t+uCyc*.35), lr, r, k*1.7+float(i)*.5+3.);
    acc += (l-.5)*w; w2 += w*w;
  }
  acc = acc/sqrt(w2) + .5;                               // keep contrast constant across the cross-fade
  float outer = smoothstep(4.,12.,r);
  vec3 q = acc.xyz-.5;
  float h = .52 + q.x*1.9 + q.y*1.75 + q.z*.75;
  h = h<.35 ? .35*exp((h-.35)/.35) : h;                  // valleys flatten out, never reach zero
  h = mix(.42 + q.y*.5 + q.z*.4, h/(1.+max(h-.7,0.)*.9), outer);
  float dens = clamp(.55 + q.z*2.2 + q.y*1.3, .04, 1.7);
  o = vec4(max(h,.02), dens, clamp(acc.w,0.,1.), acc.z);
}`

const HEIGHT = `
uniform float uThk;                     // half thickness of the cloud layer, relative to r
float HS(float r){ return uThk*pow(r/14.,.12)*smoothstep(3.2,13.5,r); }
`

/** Light atlas: height above which the bright inner disc is visible. */
export const LIGHT = HEAD + COMMON + HEIGHT + `
uniform sampler2D uGeo; uniform vec2 uSize; out vec4 o;
float H(float phi01, float lr, float lod){ float r=exp(lr); return textureLod(uGeo, vec2(phi01,(lr-LR0)/(LR1-LR0)), lod).x*HS(r)*r; }
void main(){
  vec2 uv = gl_FragCoord.xy/uSize; float lr = mix(LR0,LR1,uv.y), r = exp(lr);
  float e0 = .15/r, e1 = 1.9/r;                          // elevation range of the bright inner disc and its bent arch
  float s0=-9., s1=-9., hz = 0.; float h = H(uv.x,lr,1.);
  for(int j=1;j<=18;j++){ float x=float(j)/18., d = x*x*.75; float l2 = lr-d; if(l2<LR0+.2) break; float r2=exp(l2), hh=H(uv.x,l2,max(log2(x*.083/.0043),1.));
    s0 = max(s0, hh - e0*(r-r2)); s1 = max(s1, hh - e1*(r-r2)); hz=max(hz, (hh-h)/(r-r2)); }
  float dh = (h - H(uv.x, lr-.02, 1.))/(r*.02);
  o = vec4(s0/r, s1/r, clamp(dh*1.5+.5,0.,1.), clamp(1.-hz/e1,0.,1.));
}`

/** Main pass: follows each ray of light backwards through curved space, and gathers the disc's glow. */
export const MARCH = HEAD + COMMON + HEIGHT + `
uniform sampler2D uGeo, uLight, uBlue; uniform sampler3D uN;
uniform vec2 uRes, uJit, uTan, uShift; uniform vec3 uCam, uF, uR, uU, uBeta; uniform float uGam, uFrame, uCyc, uPix, uDt;
uniform vec3 uPCam, uPF, uPR, uPU, uPBeta; uniform vec2 uPTan, uPShift; uniform float uPGam;
uniform float uMass;        // 1: the real black hole. 0: nothing there, light goes straight. Every value in between is solved exactly.
uniform float uTint;        // paints the two faces of the disc in different colours
uniform float uShiftOn;     // Doppler and gravitational colour shift on or off
uniform float uBeam;        // the eye sees only a narrow band of colours, and that band brightens faster than the whole: extra powers of the shift
uniform float uTPeak, uInner, uSheet, uGlow, uLightGain, uEmber, uKey;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oM;
const int STEPS = 170;
const float RESC = 15.5;
uniform float uCloud, uStreak, uSwell;   // how much of the outer disc is drawn as clouds: only close by, from afar it is a thin sheet
float vol(float r){ return uCloud*smoothstep(5.2,8.6,r); }   // 0: thin disc (exact plane crossing), 1: clouds (ray-marched)
float prof(float r){ return pow(max(1.-sqrt(2.6/max(r,2.61)),0.)/(r*r*r),.25)/.2052; }   // thin-disc temperature, 1 at the peak
// the outer rim frays into strands
float rimFade(float r, vec4 g){ return smoothstep(ROUT,ROUT-3.6,r+((g.w-.5)*5.+(g.x-.5)*1.4)*smoothstep(8.5,12.,r)); }
// frequency shift of gas on a circular orbit, seen by a hovering observer (exact)
float redshift(float r, float E, float Lz){ float ut = inversesqrt(max(1.-1.5*uMass/r,.02)); return mix(1., 1./(ut*(E+omega(r)*sqrt(uMass)*Lz)), uShiftOn); }
vec3 curl(vec3 a){ return vec3(.20,.085,.07)*(sin(TAU*(a.yzx*vec3(2.,1.,2.)+a.zxy*vec3(1.,2.,1.)))+.55*sin(TAU*(a.yzx*vec3(5.,3.,4.)-a.zxy*vec3(3.,4.,3.)))); }
// the upper face stays warm, the lower face turns blue
vec3 paint(vec3 c, float side){ if(uTint<=0.) return c; float l = dot(c,vec3(.2126,.7152,.0722)); return mix(c, l*(side>0. ? vec3(1.42,.94,.30) : vec3(.30,1.05,2.30)), uTint); }
// screen point -> direction for someone hovering here; D: how much bluer the moving ship sees that light
vec3 dirAt(vec2 ndc, out float D){
  vec3 d = normalize(uF + (ndc.x-uShift.x)*uTan.x*uR + (ndc.y-uShift.y)*uTan.y*uU);
  float k = dot(uBeta,d), q = uGam*(1.-k); D = mix(1., 1./q, uShiftOn); return (d + (uGam*uGam/(uGam+1.)*k-uGam)*uBeta)/q; }
vec3 trace(vec3 n, float D, float bn, out bool esc, out vec3 v, out float Tr, out vec3 Xs, out vec2 WD, out float bend){
  vec3 x = uCam; float r = length(x); vec3 rh = x/r; float s = sqrt(1.-uMass/r), m = max(uMass,.02);
  v = n + rh*dot(n,rh)*(s-1.);          // hovering observer's frame -> Schwarzschild coordinates
  vec3 L = cross(x,v); float h2 = dot(L,L)/(s*s), E = s; v /= s;    // every ray gets the same speed far away, however deep the camera sits
  Tr = 1.; vec3 C = vec3(0.); float dist = 0.; Xs = vec3(0.); float Ws = 0., Ds = 0.; esc=false; bend = 0.;
  float cyc0 = uTime/uCyc; float ph0=fract(cyc0), ph1=fract(cyc0+.5), k0=mod(floor(cyc0),64.), k1=mod(floor(cyc0+.5),64.);
  float w0 = 1.-abs(2.*ph0-1.), w1 = 1.-w0; w0=w0*w0*(3.-2.*w0); w1=w1*w1*(3.-2.*w1); float wn = 1./sqrt(w0*w0+w1*w1);
  float hzp=-1., dsp=0.; int cross_=0; bool landed=false;
  float fine = (1.-smoothstep(1.6,2.6,r)); int most = STEPS+int(fine*160.);    // from close to the hole the thin rings around the sky need finer steps
  for(int i=0;i<most;i++){
    r = length(x); float rv = dot(x,v);
    if(r<1.5*uMass && rv<0.) break;                      // inside the photon sphere and moving in: captured, nothing shines from there
    if(r>RESC && rv>0.){                                 // clear of the disc: add the small bend that is left, and stop
      esc=true; float V=length(v); vec3 u=v/V; float ca=rv/(r*V); vec3 pe=x-u*dot(x,u); float bb=length(pe);
      v = bb>1e-4 ? u-pe/bb*(2.-3.*ca+ca*ca*ca)*.5*uMass/bb : u; break; }
    float rc = length(x.xy), az = abs(x.z);
    float ds = max(r*mix(mix(.05,.018,fine),.16,smoothstep(1.8*m,9.*m,r)), (.05*m+.003)*mix(1.,.36,fine));
    if(r>RESC) ds = min(r*.2, max(r-RESC,1.));
    float hs = HS(rc)*rc, top = 1.6*hs + .01*rc;         // slab bound including haze
    float cl = az-top;
    bool in_ = uCloud>0. && cl<0. && rc>5.2 && rc<ROUT;
    if(!in_){ hzp = -max(cl,.01*rc)-.5*hs;
      if(uCloud>0. && rc<ROUT+1.5 && rc>4.4){ float lim = max(cl,0.)/(abs(v.z)+.13) + .008*rc; ds = min(ds, max(lim,.03)); }
    } else {
      vec3 xs = x;
      float rs = length(xs.xy), lr = log(rs), za = abs(xs.z); hs = HS(rs)*rs;
      float phi = atan(xs.y,xs.x); vec2 uv = vec2(phi/TAU, (lr-LR0)/(LR1-LR0));
      float foot = dist*uPix; float lod = max(log2(foot/(.0032*rs)),0.) + min(bend*6.,1.7);
      vec4 g = textureLod(uGeo, uv, lod);
      float H = g.x*hs, wis=.5, det=0., det2=0., dl0=0., dl=0.; vec3 a0=vec3(0.), a1=a0;
      float dfade = (1.-smoothstep(8.,22.,dist))*smoothstep(4.6,6.6,rs);     // near-field detail, sheared with the flow
      if(dfade>0. && za<H+.42*hs){
        float om = omega(rs), p0=(phi-om*(ph0*uCyc+uCyc*.35))/TAU, p1=(phi-om*(ph1*uCyc+uCyc*.35))/TAU;
        dl = max(log2(foot/(rs*.0006*clamp(abs(v.z)*2.4,.4,1.))),0.);
        float zc = sign(xs.z)*(za<H?za:H+(za-H)*.45)/rs*15.;
        a0 = vec3(p0*8., lr*22., zc+k0*.37); a1 = vec3(p1*8., lr*22., zc+k1*.37+.5);
        vec4 d0=textureLod(uN,a0,dl), d1=textureLod(uN,a1,dl);
        wis = mix(.5, d0.x*w0/(w0+w1)+d1.x*w1/(w0+w1), dfade);
        det  = ((d0.w*.75+d0.y*.25-.5)*w0 + (d1.w*.75+d1.y*.25-.5)*w1)*wn*dfade;
        float f2 = (1.-smoothstep(9.,18.,dist))*dfade;                       // finest octave only where it can be resolved
        if(f2>0.){
          // Hot filaments stretch along the flow, not vertically through it.
          // Keep the angle periodic at the seam and use the same sheared coordinates as the cloud.
          const vec3 strand=vec3(1.5,3.2,.72);
          vec4 e0=textureLod(uN,a0*strand+curl(a0)*.55,dl+1.35), e1=textureLod(uN,a1*strand+curl(a1)*.55,dl+1.35);
          det2 = ((e0.w*.5+e0.y*.5-.5)*w0 + (e1.w*.5+e1.y*.5-.5)*w1)*wn*f2; }
      }
      float relief = det*1.15+det2*.40; relief = relief>0. ? relief*.8 : relief*1.25;
      float hz = H + relief*hs - za;                     // height below the local cloud top
      if(landed){ hz = max(hz,.001*hs); landed = false; }
      float soft = (.05+.50*smoothstep(.36,.62,wis) + .30*smoothstep(0.,.45,(za-H)/hs))*hs + min(.0035*dist,.12*hs);
      if(hz>.03*hs && hzp<0. && dsp>.03*hs){             // overshot the cloud top: go back to where the ray crosses it
        float back = dsp*(1.-clamp(-hzp/(hz-hzp),0.,1.)); x -= normalize(v)*back; dist -= back; landed=true; hzp=1.; dsp=0.; continue; }
      hzp = hz; float base = min(.006*dist+.038*hs, .2*hs)*(.9+.2*bn);
      ds = min(ds, hz<0. ? max(base, -hz*.55/(abs(v.z)/length(v)+.30)) : base*(1.+hz/hs*3.5));
      if(hz<0. && x.z*v.z<0.) ds = min(ds, max(.9*abs(x.z/v.z),.002));  // never jump across the mid-plane before the cloud top is found
      float cloud = smoothstep(0.,1.,hz/soft*.8+.04);
      float edge = vol(rs)*rimFade(rs,g);
      float dens = cloud*(.35+g.y)*max(1.+det*1.6,.15)*mix(11.,2.4,smoothstep(.36,.62,wis))/hs*smoothstep(.3,1.1,dist);
      float haze = exp(-za/(hs*.40))*.034/hs*(.3+1.4*g.x);
      float sig = (dens+haze)*edge;
      if(sig>1e-4){
        float gd = redshift(rs,E,L.z)*D;
        float deep = clamp(hz/(hs*.55),0.,1.);
        float inner = 1.-vol(rs);
        float Ti = uTPeak*prof(rs)*(1.+(g.w-.5)*.25);
        float hot = deep*(1.-smoothstep(.15,1.15,za/hs));
        float To = 2050.*sqrt(14./rs)*(.70+.36*hot+(det*.55+det2*.34));
        vec3 thin = bb(Ti*gd)*pow(Ti*gd/uTPeak,4.)*pow(gd,uBeam)*uInner*(.45+.55*g.y)*max(1.+det*1.5+det2*1.1,.25);
        vec3 em = mix(bb(To*gd)*vec3(1.,.62,.6)*uEmber*pow(To*gd/2000.,4.) + thin*uGlow*(.35+.65*deep), thin, inner);
        // light from the inner disc and its bent arch, with real shadows between the clouds
        if(dfade>0. && Tr>.10){ vec3 to = vec3(0.,-22.*.0045,0.);
          dl0 = ((textureLod(uN,a0+to,dl).w-.5)*w0 + (textureLod(uN,a1+to,dl).w-.5)*w1)*wn*dfade; }
        vec4 li = textureLod(uLight, uv, lod*.8);
        float vis = smoothstep(li.y, max(li.x,li.y+.012), za/rs + (det*.5+det2*.2)*hs/rs);
        float slope = (li.z-.5)/1.5*2.4 - (dl0-det)*1.15*hs/(rs*.0045)*.42;
        vis *= clamp(.24+slope*1.3+det2*2.4,.0,2.8);
        float mu = dot(xs,-v)/(rs*length(v)); const float G=.66; float hg = (1.-G*G)/pow(1.+G*G-2.*G*mu,1.5)*.42 + .30;
        float dz = max(hz-.55*soft,0.);
        float selfT = exp(-dz/(hs*.17));
        float g2 = gd*gd; vec3 lcol = bb(3900.*gd)*g2*g2*uLightGain/(rs*rs);
        vec3 ALB = pow(vec3(1.,.64,.32), vec3(.55+1.4*clamp(dz/(hs*.22)+.22-det2*1.3,0.,1.2)));   // every extra scattering makes the light redder
        vec3 sc = lcol*(ALB*vis*hg*selfT + ALB*ALB*(.03+.06*g.x)*exp(-dz/(hs*.4)));
        float streak=clamp(1.+det2*2.2,.5,1.65);
        vec3 S = paint((em*(dens/(dens+haze)) + sc)*streak, xs.z);
        float a = 1.-exp(-sig*ds);
        C += Tr*a*S; float w = Tr*a; Xs += w*xs; Ds += w*dist; Ws += w; Tr *= 1.-a;
        if(Tr<.015){ Tr=0.; break; }
      }
    }
    vec3 xo = x;
    vec3 vh = v - x*(1.5*uMass*h2/(r*r*r*r*r))*ds*.5; x += vh*ds; float rn = length(x); v = vh - x*1.5*uMass*h2/(rn*rn*rn*rn*rn)*ds*.5;
    dsp = ds*length(vh); dist += dsp; bend = clamp(1.-dot(normalize(v),n),0.,2.);
    if(xo.z*x.z<0. && ++cross_<4){                       // thin inner disc: exact plane crossing, so no sampling noise
      float k = xo.z/(xo.z-x.z); vec3 xc = mix(xo,x,k); float rs = length(xc.xy), e = 1.-vol(rs);
      if(rs>2.3 && rs<ROUT){
        float lr=log(rs), phi=atan(xc.y,xc.x), cz = abs(v.z)/length(v); vec2 uv = vec2(phi/TAU,(lr-LR0)/(LR1-LR0));
        float arch = smoothstep(.25,1.2,bend);    // the far side, lifted over the hole: many fine strands, so more contrast
        float lod = max(log2(dist*uPix/(.0032*rs)/sqrt(max(cz,.04)))-.5*arch,0.);
        vec4 g = textureLod(uGeo, uv, lod);
        float gd = redshift(rs,E,L.z)*D, st = (g.w-.5), rim = smoothstep(2.55,3.25,rs);
        float T0 = uTPeak*prof(rs)*(1.+(st+g.x-.42)*mix(.16,.9,arch));
        vec3 em = paint(bb(T0*gd)*pow(T0*gd/uTPeak,4.)*pow(gd,uBeam)*uInner*clamp(mix(.74,.54,arch)*exp(st*uStreak*mix(1.,4.,arch)+(g.y-.55)*.35+(g.x-.45)*uSwell),.05,2.6)*mix(1.,.45,smoothstep(8.,ROUT,rs)), xo.z);
        // The nearby, receding side spans far more pixels than the atlas.
        // Resolve its narrow streams at the plane crossing, once per ray.
        float spacing=dist*uPix/(rs*max(cz,.08));
        float strands=uCloud*smoothstep(3.5,6.,rs)*(1.-smoothstep(.006,.016,spacing));
        if(strands>.01 && Tr>.025){
          float lodF=max(log2(max(1.,spacing*2300.)),0.);
          float advect=omega(rs)*uCyc/TAU;
          vec2 p=phi/TAU-advect*(vec2(ph0,ph1)+.35);
          float l=(lr+(g.w-.5)*.009+(g.x-.5)*.006)*41.;
          vec4 s0=textureLod(uN,vec3(p.x*5.,l,.41+k0*.37),lodF);
          vec4 s1=textureLod(uN,vec3(p.y*5.,l,.91+k1*.37),lodF);
          vec2 f=((s0.yw-.5)*w0+(s1.yw-.5)*w1)*wn;
          em*=clamp(1.+dot(f,vec2(1.35,1.6))*strands,.48,1.8);
        }
        e = max(e*rimFade(rs,g), uSheet*rimFade(rs,g)*(.35+.65*g.y)); em *= mix(1.,uGlow,vol(rs));     // under the clouds the thin sheet goes on
        float tau = (.6+2.4*g.y)*rim*1.6/max(cz,.12); float a = (1.-exp(-tau))*e;
        C += Tr*a*em; float w = Tr*a; Xs += w*xc; Ds += w*dist; Ws += w; Tr *= 1.-a; if(Tr<.015){ Tr=0.; break; }
      }
    }
  }
  WD = vec2(Ws,Ds); return C;
}
void main(){
  vec2 ndc = (gl_FragCoord.xy+uJit)/uRes*2.-1.; float D; vec3 n = dirAt(ndc,D);
  float bn = fract(texelFetch(uBlue, ivec2(gl_FragCoord.xy)&63, 0).r + uFrame*.61803398875);
  bool esc; vec3 v, Xs; float Tr, bend; vec2 WD; vec3 C = trace(n,D,bn,esc,v,Tr,Xs,WD,bend); float Ws=WD.x, Ds=WD.y;
  { vec3 L=cross(uCam,n); float m2 = uMass*uMass, b2 = dot(L,L)/(1.-uMass/length(uCam));   // impact parameter squared; the photon ring sits at 27/4
    if(m2>.002 && b2>6.65*m2 && b2<8.6*m2 && dot(n,uCam)<0.) { bool e2; vec3 v2,X2; float T2,q1,D2; vec2 W2;
      for(int k=0;k<3;k++){ vec2 o = k==0?vec2(.5,.17):(k==1?vec2(-.17,.5):vec2(-.4,-.35)); vec3 n2 = dirAt(ndc+o*2./uRes,D2); C += trace(n2,D2,bn,e2,v2,T2,X2,W2,q1); Tr+=T2; } C*=.25; Tr*=.25; } }
  // Motion of the first visible gas, where its light comes straight. Light that went round the hole shows the gas moving
  // along its own strands, so frames laid over each other there only draw the strands out; a guessed motion frays the ring.
  float Dh = length(uCam); vec3 ap, dX = vec3(0.);
  if(Ws>.05){ float Dm = Ds/Ws; vec3 X = Xs/Ws; float direct = (1.-smoothstep(.02,.08, length(X-(uCam+n*Dm))/max(Dm,.1)));
    float rr = max(length(X.xy),3.); dX = -omega(rr)*vec3(-X.y,X.x,0.)*uDt*direct*smoothstep(.05,.4,Ws); ap = uCam+n*mix(Dh,Dm,direct)+dX; }
  else ap = uCam+n*mix(400.,Dh,smoothstep(.03,.12,bend));
  vec3 rel = normalize(ap-uPCam); float kb = dot(uPBeta,rel); rel += (uPGam*uPGam/(uPGam+1.)*kb+uPGam)*uPBeta;
  float zf = max(dot(rel,uPF),1e-3); vec2 pn = vec2(dot(rel,uPR)/uPTan.x, dot(rel,uPU)/uPTan.y)/zf + uPShift;
  oM = vec4((ndc-pn)*.5, Ws, 0.);
  C *= uKey;                                           // more than 1 for the ship: the disc is what lights it
  oC = vec4(min(C,vec3(200.)),Tr);                     // alpha: how much of the sky behind comes through the gas
}`

/** Blends each frame with the ones before it: smooth edges, and full size from fewer rays. */
export const TAA = HEAD + `
uniform sampler2D uC, uM, uH; uniform vec2 uLo, uHi, uJit; uniform float uReset, uRush, uCalm, uRested; out vec4 o;
vec4 ty(vec4 v){ vec3 c = v.rgb/(1.+max(v.r,max(v.g,v.b))); return vec4(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25)), v.a); }
vec3 fy(vec4 y){ float t=y.x-y.z; vec3 c = max(vec3(t+y.y, y.x+y.z, t-y.y),0.); return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
vec4 hist(vec2 uv){ vec2 p=uv*uHi-.5, f=fract(p), i=floor(p)+.5; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f);
  vec2 w12=w1+w2, t0=(i-1.)/uHi, t3=(i+2.)/uHi, t12=(i+w2/w12)/uHi;
  float W = 0.; vec4 s = vec4(0.);
#define TAP(u,w) { float k = w; s += textureLod(uH,u,0.)*k; W += k; }
  TAP(t12,w12.x*w12.y) TAP(vec2(t0.x,t12.y),w0.x*w12.y) TAP(vec2(t3.x,t12.y),w3.x*w12.y) TAP(vec2(t12.x,t0.y),w12.x*w0.y) TAP(vec2(t12.x,t3.y),w12.x*w3.y)
  return max(s/W,0.); }
void main(){
  vec2 uv = gl_FragCoord.xy/uHi, q = uv*uLo-.5-uJit; ivec2 b = ivec2(round(q)), mx = ivec2(uLo)-1;
  // Where the picture stands still, a ray counts only for the pixels right beside it, and they wait for the next one:
  // within a few frames every pixel has had its own. Where it moves, each ray has to do for all the pixels around it.
  vec2 mv = textureLod(uM, uv, 0.).xy; float px = length(mv*uHi), still = uReset>.5 ? 0. : uCalm*(1.-smoothstep(.6,3.,px)), dense = uHi.y/uLo.y;
  float narrow = mix(2.3, max(2.3,1.15*dense*dense), still);
  vec4 c=vec4(0.), m1=vec4(0.), m2=vec4(0.); float ws=0., near=0., wq=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 k=clamp(b+ivec2(x,y),ivec2(0),mx); vec4 s=ty(texelFetch(uC,k,0)); vec2 d=vec2(b+ivec2(x,y))-q;
    float w=exp(-narrow*dot(d,d))+1e-9; float wb=exp(-.5*dot(d,d)); c+=s*w; ws+=w; near=max(near,w); m1+=s*wb; m2+=s*s*wb; wq+=wb; }
  c/=ws; m1/=wq; m2/=wq;
  vec4 sg=sqrt(max(m2-m1*m1,0.));
  vec2 pu = uv-mv;
  float a = mix(mix(.05,.15,near), near/(near+clamp(1.2+uRested*.4,1.2,9.)), still*smoothstep(1.02,1.3,dense)); a = mix(a,.35,uRush);
  vec4 h;
  if(uReset>.5 || any(lessThan(pu,vec2(0.))) || any(greaterThan(pu,vec2(1.)))){ h=c; a=1.; }
  else { h = ty(hist(pu)); float st=(1.-smoothstep(.4,2.5,px)), gk=mix(2.1,mix(3.,4.5,smoothstep(1.02,1.3,dense)),st);
    // The ring of light is thinner than the rays are apart. In a frame where all of them miss it, it is still there.
    // Not in the first moments of a new size, though: what was carried over is only believed once it fits what is there.
    h=mix(clamp(h,m1-gk*sg,m1+gk*sg), h, still*smoothstep(1.02,1.3,dense)*smoothstep(2.,8.,uRested)); a = mix(a, min(a*1.8,1.), smoothstep(2.,24.,px)); }
  h = mix(h,c,a); o = vec4(fy(h),clamp(h.a,0.,1.));
}`

export const DOWN = HEAD + `
uniform sampler2D uT, uK; uniform vec2 uPx, uStep; uniform float uFirst, uShip, uExp; out vec4 o;   // uStep: pixels of the source for one of these, 2 or a little more
vec3 S(vec2 u){ vec3 c=textureLod(uT,u,0.).rgb; if(uShip>0.){ vec4 k=textureLod(uK,u,0.); c=c*(1.-k.a*uShip)+k.rgb/max(1.-max(k.r,max(k.g,k.b)),.02)*uShip/uExp; } return c; }
float K(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))*uFirst); }
void main(){ vec2 u = gl_FragCoord.xy*uStep*uPx, p = uPx*uStep*.5;
  vec3 a=S(u+p*vec2(-2,-2)),b=S(u+p*vec2(0,-2)),c=S(u+p*vec2(2,-2)),d=S(u+p*vec2(-2,0)),e=S(u),f=S(u+p*vec2(2,0)),g=S(u+p*vec2(-2,2)),h=S(u+p*vec2(0,2)),i=S(u+p*vec2(2,2)),
  j=S(u+p*vec2(-1,-1)),k=S(u+p*vec2(1,-1)),l=S(u+p*vec2(-1,1)),m=S(u+p*vec2(1,1));
  vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25;
  float w0=.5*K(q0),w1=.125*K(q1),w2=.125*K(q2),w3=.125*K(q3),w4=.125*K(q4);
  o=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.); }`

export const UP = HEAD + `
uniform sampler2D uT, uB; uniform vec2 uPx, uSize; uniform float uMix; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy/uSize; vec3 s=vec3(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) s+=textureLod(uT,u+uPx*vec2(x,y),0.).rgb*float((2-abs(x))*(2-abs(y)))/16.;
  o=vec4(mix(textureLod(uB,u,0.).rgb,s,uMix),1.); }`

/** One direction of a Gaussian: the smear of a telescope that cannot resolve more. */
export const GAUSS = HEAD + `
uniform sampler2D uT; uniform vec2 uDir; uniform float uSig; out vec4 o;
void main(){ vec2 tx=1./vec2(textureSize(uT,0)), uv=gl_FragCoord.xy*tx; float k=-.5/(uSig*uSig), W=1.; vec3 c=texelFetch(uT,ivec2(gl_FragCoord.xy),0).rgb;
  for(int i=0;i<9;i++){ float a=float(i*2+1), b=a+1., wa=exp(k*a*a), wb=exp(k*b*b), w=wa+wb; if(w<1e-4) break; float p=a+wb/w;
    c+=w*(textureLod(uT,uv+uDir*tx*p,0.).rgb+textureLod(uT,uv-uDir*tx*p,0.).rgb); W+=2.*w; }
  o=vec4(c/W,1.); }`

export const FINAL = HEAD + `
uniform sampler2D uC, uB, uS, uK, uBlue, uSkyT, uSkyB; uniform vec2 uHi; uniform float uExp, uBloom, uFade, uAsp, uSoft, uPhoto, uPhotoExp, uShip, uGas, uStars, uSkyGlow; uniform vec4 uSkyTone; out vec4 o;
vec3 bspline(sampler2D s, vec2 uv){ vec2 sz=vec2(textureSize(s,0)); vec2 p=uv*sz-.5, i=floor(p), f=p-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f*f+3.*f*f*f)/6., w3=f*f*f/6., w2=1.-w0-w1-w3, g0=w0+w1, g1=w2+w3, h0=(i-.5+w1/g0)/sz, h1=(i+1.5+w3/g1)/sz;
  return g0.y*(g0.x*textureLod(s,h0,0.).rgb+g1.x*textureLod(s,vec2(h1.x,h0.y),0.).rgb)+g1.y*(g0.x*textureLod(s,vec2(h0.x,h1.y),0.).rgb+g1.x*textureLod(s,h1,0.).rgb); }
float cv(float x){ x=pow(max(x,0.),1.32); return x/(x+.473); }
vec3 curve(vec3 x){ // half per-channel, half hue-preserving, so hot gas keeps its colour until it is really bright
  float m = max(x.r,max(x.g,x.b))+1e-6, t = cv(m); vec3 h = x/m; h = mix(h,vec3(1.),pow(t,7.)); return mix(vec3(cv(x.r),cv(x.g),cv(x.b)), h*t, .62); }
void main(){ vec2 uv=gl_FragCoord.xy/uHi; vec3 c=vec3(0.);
  float through=1.;
  if(uGas>0.){ vec4 g=textureLod(uC,uv,0.); c=g.rgb; through=mix(1.,g.a,uGas); }
  if(uSoft>0.) c=mix(c,bspline(uS,uv),uSoft);
  vec3 ph=vec3(0.);
  if(uPhoto>0.){ float I=dot(c,vec3(.2126,.7152,.0722))*uPhotoExp; I/=1.+max(I-.75,0.)*.8; ph=pow(clamp(2.*I-vec3(0.,.5,1.),0.,1.),vec3(2.2)); }   // one measured brightness, coloured orange like the published picture
  if(uShip>0.){ vec4 k=textureLod(uK,uv,0.); c = c*(1.-k.a*uShip)+k.rgb/max(1.-max(k.r,max(k.g,k.b)),.02)*uShip/uExp; through*=1.-k.a*uShip; }
  if(uGas>0.) c = mix(c,textureLod(uB,uv,0.).rgb,uBloom)*uExp*uGas;
  { float l0=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l0),c,1.16),0.)*vec3(1.,1.,1.03); } vec2 q=(uv-.5)*vec2(min(uAsp,1.4),1.); c*=mix(1.,.62,smoothstep(.25,.95,length(q)*1.15));
  c = curve(c); c = pow(c, mix(vec3(1.),vec3(.96,1.13,1.10),(1.-smoothstep(.35,1.,max(c.r,max(c.g,c.b))))*.55+.45)); float l=dot(c,vec3(.2126,.7152,.0722)); c = max(mix(vec3(l),c,1.12),0.);
  if(uStars>0.){ // the sky keeps its own exposure, as if by a second, longer picture; the gas glows on top of it
    vec3 k=(texelFetch(uSkyT,ivec2(gl_FragCoord.xy),0).rgb+textureLod(uSkyB,uv,0.).rgb*uSkyGlow)*through*mix(1.,.80,smoothstep(.3,1.05,length(q)*1.15));
    k=mix(vec3(dot(k,vec3(.2126,.7152,.0722))),k,uSkyTone.w)*uSkyTone.rgb*uStars;
    k=k/pow(1.+pow(k,vec3(3.)),vec3(1./3.)); c=1.-(1.-min(c,1.))*(1.-k); }
  c = mix(c,ph,uPhoto);
  c = mix(c*12.92, 1.055*pow(max(c,1e-5),vec3(1./2.4))-.055, step(.0031308,c))*uFade;
  float n0=texelFetch(uBlue,ivec2(gl_FragCoord.xy)&63,0).r, n1=texelFetch(uBlue,(ivec2(gl_FragCoord.xy)+31)&63,0).r;
  o=vec4(c+(n0+n1-1.)/255.,1.); }`
