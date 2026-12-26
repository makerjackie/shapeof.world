/** The Milky Way behind the black hole: one lookup per pixel, and every star drawn as its own bent image. */
import { CLOSEST } from './lens'

/** Choices of taste, not physics. */
export const LOOK = { exposure: 1, stars: .55, starSize: .019, grain: .4, wobble: .5, point: .54, steep: 1.3, band: [.62, .80, 1.08, 2.2] }

const LUT = `
uniform highp sampler2D uForward, uBack;
uniform float uShadow, uLmax;
vec2 lut(highp sampler2D t, float x){ // x in texels; manual lerp, float textures need no filtering support
  float n=float(textureSize(t,0).x-1); x=clamp(x,0.,n); int i=int(min(floor(x),n-1.));
  return mix(texelFetch(t,ivec2(i,0),0).xy,texelFetch(t,ivec2(i+1,0),0).xy,x-float(i)); }
vec2 bend(float a){ return lut(uForward,(log(max(a-uShadow,2e-6))-LMIN)/(uLmax-LMIN)*float(textureSize(uForward,0).x-1)); }
vec2 unbend(float th){ return lut(uBack,(th+3.14159265)/6.2831853*float(textureSize(uBack,0).x-1)); }
`
// A moving eye sees the same light from another direction, and shifted in colour. uBeta: its speed against someone hovering there.
const MOVE = `
uniform vec3 uBeta; uniform float uGam;
vec3 rest(vec3 d, out float q){ float k=dot(uBeta,d); q=uGam*(1.-k); return (d+(uGam*uGam/(uGam+1.)*k-uGam)*uBeta)/q; }
vec3 moving(vec3 n){ float k=dot(uBeta,n); return (n+(uGam*uGam/(uGam+1.)*k+uGam)*uBeta)/(uGam*(1.+k)); }
`
export const quadVS = `#version 300 es
out vec2 vP; void main(){ vP=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(vP,0,1); }`

/** Colour of the starless sky in direction d; gr and gt say how fast d changes from one pixel to the next. */
const SKY = `
uniform sampler2D uSky, uCore, uFine;
uniform float uWob, uGrain, uDetail;
uniform vec3 uPc,uPr,uPu; uniform vec2 uPh; uniform vec4 uBand;
vec3 sky(vec3 d, vec3 gr, vec3 gt){
  float c2=max(d.x*d.x+d.y*d.y,1e-7), cb=sqrt(c2);
  const float K=2.2, AK=1.5284440; // asinh(2.2)
  float b=atan(d.z,cb)*0.63661977*K;
  vec2 uv=vec2(.5-atan(d.y,d.x)*0.15915494,.5-.5*log(b+sqrt(b*b+1.))/AK);
  float dv=-.5/AK*0.63661977*K/sqrt(b*b+1.)/cb;
  vec2 gx=vec2(-(d.x*gr.y-d.y*gr.x)/c2*0.15915494,gr.z*dv), gy=vec2(-(d.x*gt.y-d.y*gt.x)/c2*0.15915494,gt.z*dv);
  float z=dot(d,uPc), w=0.; vec2 q=vec2(0);
  if(z>.8&&uDetail>0.){ q=vec2(dot(d,uPr),dot(d,uPu))/z; vec2 e=(uPh-abs(q))*57.29578; w=smoothstep(.15,2.,min(e.x,e.y)); }
  vec3 col=vec3(0);
  if(w<1.){
    const vec2 FS=vec2(21.,10.5); // fine tile repeats every 17 degrees
    vec4 n=textureGrad(uFine,vec2(uv.x*FS.x,b/K*.5*FS.y),vec2(gx.x*FS.x,gr.z/cb*.31830989*FS.y),vec2(gy.x*FS.x,gt.z/cb*.31830989*FS.y));
    vec2 wob=(n.gb-.5)*vec2(1.,-dv*cb*6.2831853)*uWob;
    col=textureGrad(uSky,uv+wob,gx,gy).rgb;
    float a=length(gr)/max(length(gt),1e-9); a=max(a,1./max(a,1e-9));   // where the sky is drawn out long, grain would turn into grooves
    col*=mix(1.,n.r*4.,uGrain*(1.-smoothstep(2.,9.,a)));
  }
  if(w>0.){
    vec2 s=vec2(.5,-.5)/uPh, hx=(vec2(dot(gr,uPr),dot(gr,uPu))-q*dot(gr,uPc))/z*s, hy=(vec2(dot(gt,uPr),dot(gt,uPu))-q*dot(gt,uPc))/z*s;
    col=mix(col,textureGrad(uCore,q*s+.5,hx,hy).rgb,w);
  }
  // light drawn out into long bands is a flat grey smear: keep its bright threads, let the rest go dark and cold
  float a=length(gr)/max(length(gt),1e-9); a=max(a,1./max(a,1e-9));
  return col*mix(vec3(1.),uBand.xyz*min(1.3,.3+uBand.w*dot(col,vec3(.2126,.7152,.0722))),smoothstep(2.,8.,a));
}`

export const skyFS = `#version 300 es
precision highp float; precision highp sampler2D;
#define LMIN ${CLOSEST}
in vec2 vP; out vec4 o;
uniform mat3 uCam;        // columns: right, up, forward
uniform vec2 uTan, uShift; // tan of half field of view; where the line of sight meets the screen
uniform vec3 uHole; uniform float uPx, uExposure, uBlue;
${LUT}${MOVE}${SKY}
void main(){
  vec3 d=uCam*vec3((vP-uShift)*uTan,1.); float len=length(d); d/=len;
  float q; d=normalize(rest(d,q));
  float ca=dot(d,uHole); vec3 pr=d-ca*uHole; float sa=length(pr); vec3 e=pr/max(sa,1e-7);
  float a=atan(sa,ca), px=uPx/(len*sqrt(len))/q; // angular size of a pixel here
  vec3 col=vec3(0); float over=a-uShadow;
  if(over>-1.2*px){
    bool rim=over<5.*px; int n=over<3.*px?28:rim?12:over<16.*px?4:1; float fn=float(n), wd=rim?2.4:1.;
    for(int i=0;i<n;i++){
      float x=(float(i)+.5)/fn-.5, ai=a+x*wd*px; if(ai<=uShadow) continue;
      vec2 t=bend(ai); float s=sin(t.x), c=cos(t.x);
      vec3 dir=c*uHole+s*e, gr=(c*e-s*uHole)*(t.y*px*wd/fn), gt=cross(uHole,e)*(s/max(sa,1e-6)*px);
      col+=sky(dir,gr,gt)*((rim?2.-4.*abs(x):1.)/fn);
    }
  }
  float g=uBlue/q; g*=g;
  o=vec4(min(col*uExposure*min(g*g,24.),vec3(60.)),1.);
}`

/** One side of the straight, unbent sky: what the ship mirrors. */
export const cubeFS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vP; out vec4 o; uniform mat3 uCam; uniform float uPx;
${SKY}
void main(){ vec3 d=uCam*vec3(vP,1.); float l=length(d); d/=l; o=vec4(sky(d,uCam[0]*uPx/l,uCam[1]*uPx/l),1.); }`

const STAR = `#version 300 es
precision highp float; precision highp sampler2D;
#define LMIN ${CLOSEST}
layout(location=0) in vec2 aO; layout(location=1) in vec4 aC;
uniform mat3 uCam; uniform vec2 uTan, uRes, uShift; uniform vec3 uHole;
uniform float uFocal, uImg, uGain, uSteep, uSize, uPsf, uBoost, uBlue;
${LUT}${MOVE}
vec3 star(){ vec3 s=vec3(aO,1.-abs(aO.x)-abs(aO.y)); if(s.z<0.) s.xy=(1.-abs(s.yx))*vec2(s.x>=0.?1.:-1.,s.y>=0.?1.:-1.); return normalize(s); }
`
export const dotVS = STAR + `
flat out vec4 vA; flat out vec3 vC;
void main(){
  gl_Position=vec4(2,2,2,1); gl_PointSize=1.; vA=vec4(0); vC=vec3(0);
  vec3 s=star(); float ct=dot(s,uHole); vec3 pe=s-ct*uHole; float st=length(pe); vec3 e=pe/max(st,1e-7); float th=atan(st,ct);
  vec2 A=unbend(uImg>0.?th:-th); float a=A.x, mr=A.y; if(uImg<0.) e=-e;
  float sa=sin(a), ca=cos(a); vec3 p=ca*uHole+sa*e, m=moving(p), q=m*uCam; if(q.z<.02) return;   // q: camera space (transpose multiply)
  float g=uBlue*uGam*(1.+dot(uBeta,p));                       // colour shift of light from here; a point of light grows with its square
  float f=exp2((aC.a*14.-6.)*uSteep)*uGain*min(g*g,40.); float mt=sa/max(st,1e-5);
  float k=uFocal/2005.; f*=k*k;                               // the catalogue is calibrated at 35 px per degree
  vec2 sc=q.xy/q.z; if(any(greaterThan(abs(sc/uTan+uShift),vec2(1.12)))) return;
  // image of a small round source, as a covariance in pixels
  float h=1e-3; vec3 qr=moving(normalize(p+(ca*e-sa*uHole)*h))*uCam, qt=moving(normalize(p+cross(uHole,e)*h))*uCam;
  vec2 jr=uFocal/h*(qr.xy/qr.z-sc), jt=uFocal/h*(qt.xy/qt.z-sc);
  float psf=uPsf*(1.+.16*log2(1.+f*uBoost*.25));
  float sp=length(vec2(uSize/max(st,1e-6),psf/uFocal/max(sa,1e-3)));
  if(min(3.1*sp,3.14159265)>.05&&a<1.2) return;               // drawn as an arc instead
  vec2 r1=jr*mr*uSize, t1=jt*mt*uSize;
  float c00=r1.x*r1.x+t1.x*t1.x+psf*psf, c11=r1.y*r1.y+t1.y*t1.y+psf*psf, c01=r1.x*r1.y+t1.x*t1.y;
  float det=max(c00*c11-c01*c01,1e-4), tr=.5*(c00+c11), l1=tr+sqrt(max(tr*tr-det,0.));
  float pk=f*uBoost*mr*mt/(6.2831853*sqrt(det)); if(pk<.004) return;
  float w=min(3.2,sqrt(2.*log(pk/.0015)))*sqrt(l1)+.5;
  gl_PointSize=2.*w; vA=vec4(vec3(c11,-c01,c00)/det,w); vC=aC.rgb*pk;
  gl_Position=vec4(sc/uTan+uShift,0.,1.);
}`
export const dotFS = `#version 300 es
precision highp float; flat in vec4 vA; flat in vec3 vC; out vec4 o;
void main(){ vec2 p=(gl_PointCoord*2.-1.)*vec2(vA.w,-vA.w); o=vec4(vC*exp(-.5*(vA.x*p.x*p.x+2.*vA.y*p.x*p.y+vA.z*p.y*p.y)),1.); }`

/** A star nearly behind the hole is drawn out into an arc, or all the way round into a ring. */
export const arcVS = STAR + `
flat out vec4 vA; flat out vec3 vB; flat out vec3 vC;
void main(){
  gl_Position=vec4(2,2,2,1); vA=vec4(0); vB=vec3(0); vC=vec3(0);
  vec3 s=star(); float ct=dot(s,uHole); vec3 pe=s-ct*uHole; float st=length(pe); vec3 e=pe/max(st,1e-7); float th=atan(st,ct);
  vec2 A=unbend(uImg>0.?th:-th); float a=A.x, mr=A.y; if(uImg<0.) e=-e;
  float sa=sin(a), ca=cos(a), g=uBlue*uGam*(1.+dot(uBeta,ca*uHole+sa*e));
  float f=exp2((aC.a*14.-6.)*uSteep)*uGain*min(g*g,40.), mt=sa/max(st,1e-5), k=uFocal/2005.; f*=k*k;
  float psf=uPsf*(1.+.16*log2(1.+f*uBoost*.25));
  float sr=length(vec2(uSize*mr,psf/uFocal)), sp=length(vec2(uSize/max(st,1e-6),psf/uFocal/max(sa,1e-3)));
  float sp1=min(sp,2.5066), half_=min(3.1*sp,3.14159265);     // a full circle once the star is right behind
  if(!(half_>.05&&a<1.2)) return;
  float pk=f*uBoost*mr*mt/(6.2831853*sr*sp1*max(sa,1e-4)*uFocal*uFocal); if(pk<.003) return;
  vec2 u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float ta=sa/ca, m=4.*sr/(ca*ca)+.012*length(uBeta), hw=ta*sin(min(half_,1.5707963))+m; vec3 T3=cross(uHole,e);
  float x=u.x<0.?ta*cos(half_)-m:ta+m; vec3 q=moving(normalize(uHole+e*x+T3*(u.y*hw)))*uCam;
  vA=vec4(a,1./sr,1./sp,1.); vB=e; vC=aC.rgb*pk;
  gl_Position=vec4(q.xy/uTan+uShift*q.z,0.,q.z);
}`
export const arcFS = `#version 300 es
precision highp float;
flat in vec4 vA; flat in vec3 vB; flat in vec3 vC; out vec4 o;
uniform vec3 uHole; uniform mat3 uCam; uniform vec2 uTan, uRes, uShift;
${MOVE}
void main(){ // measured along and across the circle round the hole
  float w; vec3 d=normalize(rest(normalize(uCam*vec3((gl_FragCoord.xy/uRes*2.-1.-uShift)*uTan,1.)),w)); float c=dot(d,uHole); vec3 p=d-c*uHole; float s=length(p); p/=max(s,1e-6);
  float x=(atan(s,c)-vA.x)*vA.y, y=length(p-vB)*vA.z; o=vec4(vC*exp(-.5*(x*x+y*y)),1.);
}`

export const downFS = `#version 300 es
precision highp float; in vec2 vP; out vec4 o; uniform sampler2D uT; uniform vec2 uS; uniform float uFirst;
vec3 t(vec2 u){ vec3 c=min(texture(uT,u).rgb,vec3(24.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=max(l-.5,0.)/max(l,1e-4);} return c; }
void main(){ vec2 u=vP*.5+.5;
  vec3 c=t(u)*.125+(t(u+uS*vec2(-2,2))+t(u+uS*vec2(2,2))+t(u+uS*vec2(-2,-2))+t(u+uS*vec2(2,-2)))*.03125
   +(t(u+uS*vec2(0,2))+t(u+uS*vec2(2,0))+t(u+uS*vec2(-2,0))+t(u+uS*vec2(0,-2)))*.0625
   +(t(u+uS*vec2(-1,1))+t(u+uS*vec2(1,1))+t(u+uS*vec2(-1,-1))+t(u+uS*vec2(1,-1)))*.125;
  o=vec4(c,1.); }`
export const upFS = `#version 300 es
precision highp float; in vec2 vP; out vec4 o; uniform sampler2D uT; uniform vec2 uS; uniform float uW;
void main(){ vec2 u=vP*.5+.5; vec3 c=texture(uT,u).rgb*.25;
  c+=(texture(uT,u+uS*vec2(1,0)).rgb+texture(uT,u-uS*vec2(1,0)).rgb+texture(uT,u+uS*vec2(0,1)).rgb+texture(uT,u-uS*vec2(0,1)).rgb)*.125;
  c+=(texture(uT,u+uS).rgb+texture(uT,u-uS).rgb+texture(uT,u+uS*vec2(1,-1)).rgb+texture(uT,u+uS*vec2(-1,1)).rgb)*.0625;
  o=vec4(c*uW,1.); }`
