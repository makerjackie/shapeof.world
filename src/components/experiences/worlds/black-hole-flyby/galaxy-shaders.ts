/** The Milky Way behind a black hole without gas: one lookup per pixel, and every star drawn as its own bent image. */
import { CLOSEST } from './lens'

/** Choices of taste, not physics. */
export const LOOK = { exposure: 1, stars: 1, starSize: .019, grain: .55, wobble: .5, point: .66, bloom: .55 }
const LUT = `
uniform highp sampler2D uForward, uBack;
uniform float uShadow, uLmax;
vec2 lut(highp sampler2D t, float x){ // x in texels; manual lerp, float textures need no filtering support
  float n=float(textureSize(t,0).x-1); x=clamp(x,0.,n); int i=int(min(floor(x),n-1.));
  return mix(texelFetch(t,ivec2(i,0),0).xy,texelFetch(t,ivec2(i+1,0),0).xy,x-float(i)); }
vec2 bend(float a){ return lut(uForward,(log(max(a-uShadow,2e-6))-LMIN)/(uLmax-LMIN)*float(textureSize(uForward,0).x-1)); }
vec2 unbend(float th){ return lut(uBack,(th+3.14159265)/6.2831853*float(textureSize(uBack,0).x-1)); }
`
export const quadVS = `#version 300 es
out vec2 vP; void main(){ vP=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(vP,0,1); }`

export const skyFS = `#version 300 es
precision highp float; precision highp sampler2D;
#define LMIN ${CLOSEST}
in vec2 vP; out vec4 o;
uniform sampler2D uSky, uCore, uFine;
uniform mat3 uCam;        // columns: right, up, forward
uniform vec2 uTan;        // tan of half field of view
uniform vec3 uHole; uniform float uPx, uExposure, uWob, uGrain;
uniform vec3 uPc,uPr,uPu; uniform vec2 uPh;
${LUT}
vec3 sky(vec3 d, vec3 gr, vec3 gt){
  float c2=max(d.x*d.x+d.y*d.y,1e-7), cb=sqrt(c2);
  const float K=2.2, AK=1.5284440; // asinh(2.2)
  float b=atan(d.z,cb)*0.63661977*K;
  vec2 uv=vec2(.5-atan(d.y,d.x)*0.15915494,.5-.5*log(b+sqrt(b*b+1.))/AK);
  float dv=-.5/AK*0.63661977*K/sqrt(b*b+1.)/cb;
  vec2 gx=vec2(-(d.x*gr.y-d.y*gr.x)/c2*0.15915494,gr.z*dv), gy=vec2(-(d.x*gt.y-d.y*gt.x)/c2*0.15915494,gt.z*dv);
  float z=dot(d,uPc), w=0.; vec2 q=vec2(0);
  if(z>.8){ q=vec2(dot(d,uPr),dot(d,uPu))/z; vec2 e=(uPh-abs(q))*57.29578; w=smoothstep(.15,2.,min(e.x,e.y)); }
  vec3 col=vec3(0);
  if(w<1.){
    const vec2 FS=vec2(21.,10.5); // fine tile repeats every 17 degrees
    vec4 n=textureGrad(uFine,vec2(uv.x*FS.x,b/K*.5*FS.y),vec2(gx.x*FS.x,gr.z/cb*.31830989*FS.y),vec2(gy.x*FS.x,gt.z/cb*.31830989*FS.y));
    vec2 wob=(n.gb-.5)*vec2(1.,-dv*cb*6.2831853)*uWob;
    col=textureGrad(uSky,uv+wob,gx,gy).rgb;
    col*=mix(1.,n.r*4.,uGrain);
  }
  if(w>0.){
    vec2 s=vec2(.5,-.5)/uPh, hx=(vec2(dot(gr,uPr),dot(gr,uPu))-q*dot(gr,uPc))/z*s, hy=(vec2(dot(gt,uPr),dot(gt,uPu))-q*dot(gt,uPc))/z*s;
    col=mix(col,textureGrad(uCore,q*s+.5,hx,hy).rgb,w);
  }
  return col;
}
void main(){
  vec3 d=uCam*vec3(vP*uTan,1.); float len=length(d); d/=len;
  float ca=dot(d,uHole); vec3 pr=d-ca*uHole; float sa=length(pr); vec3 e=pr/max(sa,1e-7);
  float a=atan(sa,ca), px=uPx/(len*sqrt(len)); // angular size of a pixel here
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
  o=vec4(col*uExposure,1.);
}`

export const starVS = (arc: 0 | 1) => `#version 300 es
#define ARC ${arc}
precision highp float; precision highp sampler2D;
#define LMIN ${CLOSEST}
layout(location=0) in vec2 aO; layout(location=1) in vec4 aC;
uniform mat3 uCam; uniform vec2 uTan, uRes; uniform vec3 uHole;
uniform float uFocal, uImg, uGain, uSize, uPsf, uBoost;
flat out vec4 vA; flat out vec3 vB; flat out vec3 vC; out vec3 vD;
${LUT}
void main(){
  gl_Position=vec4(2,2,2,1); gl_PointSize=1.; vA=vec4(0); vB=vec3(0); vC=vec3(0); vD=vec3(0);
  vec3 s=vec3(aO,1.-abs(aO.x)-abs(aO.y)); if(s.z<0.) s.xy=(1.-abs(s.yx))*vec2(s.x>=0.?1.:-1.,s.y>=0.?1.:-1.); s=normalize(s);
  float ct=dot(s,uHole); vec3 pe=s-ct*uHole; float st=length(pe); vec3 e=pe/max(st,1e-7); float th=atan(st,ct);
  vec2 A=unbend(uImg>0.?th:-th); float a=A.x, mr=A.y; if(uImg<0.) e=-e;
  float sa=sin(a), ca=cos(a); vec3 p=ca*uHole+sa*e; vec3 q=p*uCam; if(q.z<.02) return; // q = camera space (transpose multiply)
  float f=exp2(aC.a*14.-6.)*uGain; float mt=sa/max(st,1e-5);
  float k=uFocal/2005.; f*=k*k;            // flux in px^2; catalogue is calibrated at 35 px per degree
  vec2 sc=q.xy/q.z; vec2 lim=uTan*1.12+.02; float ss=uSize*uFocal;
  // image of a small round source, as a covariance in pixels
  vec3 R=(ca*e-sa*uHole)*uCam, T=cross(uHole,e)*uCam;
  vec2 jr=uFocal*(R.xy-sc*R.z)/q.z, jt=uFocal*(T.xy-sc*T.z)/q.z;
  float psf=uPsf*(1.+.16*log2(1.+f*uBoost*.25));
  float sr=length(vec2(uSize*mr,psf/uFocal)), sp=length(vec2(uSize/max(st,1e-6),psf/uFocal/max(sa,1e-3)));
  float sp1=min(sp,2.5066);                 // a full circle once the star is right behind
  float half_=min(3.1*sp,3.14159265);
  bool arc=half_>.05&&a<1.2;
#if ARC
  if(!arc) return;
  vec2 u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  {
    float pk=f*uBoost*mr*mt/(6.2831853*sr*sp1*max(sa,1e-4)*uFocal*uFocal); if(pk<.003) return;
    float ta=sa/ca, m=3.2*sr/(ca*ca), hw=ta*sin(min(half_,1.5707963))+m;
    vec3 T3=cross(uHole,e); float x=u.x<0.?ta*cos(half_)-m:ta+m;
    vec3 dir=uHole+e*x+T3*(u.y*hw); vec3 qq=dir*uCam;
    vA=vec4(a,1./sr,1./sp,1.); vB=e; vD=dir; vC=aC.rgb*pk;
    gl_Position=vec4(qq.xy/uTan,0.,qq.z);
  }
#else
  if(arc) return;
  if(any(greaterThan(abs(sc),lim))) return;
  float s2=ss*ss; vec2 r1=jr*mr, t1=jt*mt;
  // source size is angular: ss is already px at unit magnification, so normalise by focal
  r1*=uSize; t1*=uSize;
  float c00=r1.x*r1.x+t1.x*t1.x+psf*psf, c11=r1.y*r1.y+t1.y*t1.y+psf*psf, c01=r1.x*r1.y+t1.x*t1.y;
  float det=max(c00*c11-c01*c01,1e-4), tr=.5*(c00+c11), l1=tr+sqrt(max(tr*tr-det,0.));
  float pk=f*uBoost*mr*mt/(6.2831853*sqrt(det)); if(pk<.004) return;
  float h=min(3.2,sqrt(2.*log(pk/.0015)))*sqrt(l1)+.5;
  gl_PointSize=2.*h; vA=vec4(vec3(c11,-c01,c00)/det,h); vC=aC.rgb*pk;
  gl_Position=vec4(sc/uTan,0.,1.);
#endif
}`

export const starFS = (arc: 0 | 1) => `#version 300 es
#define ARC ${arc}
precision highp float;
flat in vec4 vA; flat in vec3 vB; flat in vec3 vC; in vec3 vD; out vec4 o;
uniform vec3 uHole;
void main(){
#if ARC
  // bent into an arc: measure distance along and across the circle round the hole
  vec3 d=normalize(vD); float c=dot(d,uHole); vec3 p=d-c*uHole; float s=length(p); p/=max(s,1e-6);
  float x=(atan(s,c)-vA.x)*vA.y, y=length(p-vB)*vA.z, g=exp(-.5*(x*x+y*y));
#else
  vec2 p=(gl_PointCoord*2.-1.)*vec2(vA.w,-vA.w); float g=exp(-.5*(vA.x*p.x*p.x+2.*vA.y*p.x*p.y+vA.z*p.y*p.y));
#endif
  o=vec4(vC*g,1.);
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
export const postFS = `#version 300 es
precision highp float; in vec2 vP; out vec4 o; uniform sampler2D uT,uB; uniform float uBloom;
float dust(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c=texelFetch(uT,ivec2(gl_FragCoord.xy),0).rgb+texture(uB,vP*.5+.5).rgb*uBloom;
  c=c/pow(1.+pow(c,vec3(3.)),vec3(1./3.));
  c=mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(dust(gl_FragCoord.xy)+dust(gl_FragCoord.xy+71.7)-1.)/255.;
  o=vec4(c,1.); }`
