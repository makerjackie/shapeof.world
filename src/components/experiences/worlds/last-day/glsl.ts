/** Shader pieces shared by the scenes. Lengths in the planet shader are Earth radii; heights are kilometres where named so. */
export const COMMON = /* glsl */`
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise;
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}
vec4 vol(vec3 p){return texture(uNoise,p);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float fbmv(vec3 p){return vol(p).r*.55+vol(p*2.03+.37).g*.28+vol(p*4.1+.71).r*.17;}
vec3 heatColor(float t){ // 0 dark, 1 white hot
  return vec3(smoothstep(.0,.42,t),smoothstep(.2,.86,t)*.86,smoothstep(.52,1.15,t)*.82)*(.05+t*t*2.4);
}
`
/** Single scattering through the air, with the sun's path from Chapman's function. */
export const AIR = /* glsl */`
const vec3 BR=vec3(37.,86.,211.); const float BM=27.; const float HR=.001256, HM=.00022, TOP=1.0157;
float chap(float X,float c){
  float s=sqrt(1.5708*X);
  if(c>=0.) return s/((s-1.)*c+1.);
  float x0=sqrt(max(0.,1.-c*c))*X, c0=sqrt(1.5708*max(x0,1e-3));
  return 2.*c0*exp(min(30.,X-x0))-s/(1.-(s-1.)*c);
}
vec3 sunDepth(vec3 p,vec3 sun){
  float r=length(p),c=dot(p,sun)/r,h=max(0.,r-1.);
  float shade=c<0.?smoothstep(.9955,1.0015,r*sqrt(max(0.,1.-c*c))):1.;
  if(shade<=0.) return vec3(60.);
  vec3 od=BR*HR*exp(-h/HR)*chap(r/HR,c)+vec3(BM*1.1*HM*exp(-h/HM)*chap(r/HM,c));
  return min(od,vec3(60.))+(1.-shade)*8.;
}
/** Light added by the air (rgb) between two points of a ray; what is left of the light behind goes to left. */
vec3 air(vec3 ro,vec3 rd,float t0,float t1,vec3 sun,float jitter,out vec3 left){
  float mu=dot(rd,sun),pr=.0597*(1.+mu*mu),g=.78,pm=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  vec3 sumR=vec3(0.),sumM=vec3(0.);float oR=0.,oM=0.;const int N=AIR_STEPS;
  float dt=(t1-t0)/float(N);
  for(int i=0;i<N;i++){
    vec3 p=ro+rd*(t0+dt*(float(i)+.3+.4*jitter));float h=max(0.,length(p)-1.);
    float dR=exp(-h/HR)*dt,dM=exp(-h/HM)*dt;oR+=dR*.5;oM+=dM*.5;
    vec3 a=exp(-min(vec3(60.),sunDepth(p,sun)+BR*oR+BM*1.1*oM));
    sumR+=a*dR;sumM+=a*dM;oR+=dR*.5;oM+=dM*.5;
  }
  left=exp(-(BR*oR+vec3(BM*1.1*oM)));
  return 11.*(sumR*BR*pr+sumM*BM*pm*.6);
}
`
export const PLANET_VERTEX = /* glsl */`
varying vec2 vNdc;
void main(){vNdc=position.xy;gl_Position=vec4(position.xy,1.,1.);}
`
export const PLANET = COMMON + AIR + /* glsl */`
varying vec2 vNdc;
uniform mat4 uUnproject; uniform mat3 uTurn; uniform vec3 uEye,uSun,uSite; uniform float uAlt,uTime,uClose;
uniform sampler2D uColor,uHeight,uSeaWave,uArrive;uniform float uFill;
uniform float uFire,uShock,uHole,uBlanket,uHot;             // around the crater, km
uniform float uP,uS,uL,uWaves,uGrains,uStones,uSea,uSeaOn,uDust,uCloud;
#define KM 6371.
vec2 uvOf(vec3 u){return vec2(atan(-u.z,u.x)/(2.*PI)+.5,asin(clamp(u.y,-1.,1.))/PI+.5);}
vec4 grab(sampler2D m,vec3 u){ // no seam where longitude wraps
  vec2 a=uvOf(u),b=vec2(fract(a.x+.5)-.5,a.y);vec2 dx=dFdx(a),dy=dFdy(a),ex=dFdx(b),ey=dFdy(b);
  if(dot(ex,ex)+dot(ey,ey)<dot(dx,dx)+dot(dy,dy)){dx=ex;dy=ey;}
  return textureGrad(m,a,dx,dy);
}
float tallness(vec3 u){return grab(uHeight,u).r;}
float cover(vec3 u){
  vec3 q=u*vec3(1.,1.18,1.)+vec3(uTime*.0009,0.,-uTime*.0006);
  vec3 w=vol(q*.62+.13).rgb-.5; w=w.yxz;
  float lat=abs(asin(clamp(u.y,-1.,1.)));
  float a=vol(q*.86+w*.62).r, b=vol(q*2.3+w*1.25+.3).g, c=vol(q*6.1+w*1.9).b;
  float band=.13*exp(-pow((lat-.1)/.14,2.))-.13*exp(-pow((lat-.45)/.17,2.))+.13*smoothstep(.62,.95,lat);
  float d=a*.95+b*.5+c*.24+band-.16;
  return d+uClose*.20*smoothstep(2600./KM,300./KM,length(u-uSite));
}
float shell(vec3 u,float km){ // cloud seen from far away, as one sheet
  float d=cover(u);d+=(vol(u*21.+.2).b-.55)*.34+(vol(u*57.).r-.5)*.13;
  if(uClose>.5)d+=(vol(u*150.).b-.55)*.22+(vol(u*430.).b-.55)*.13;
  float wide=smoothstep(.70,mix(.98,1.04,uClose),d);
  return wide*mix(1.,smoothstep(uShock*.93,uShock*1.03,km),step(.001,uShock))*uCloud;
}
vec3 fireLight(vec3 p){vec3 d=(uSite*(1.+min(uShock,60.)/KM*.5)-p)*KM;float r=dot(d,d);return vec3(1.,.55,.24)*uFire*2600./(r+900.);}
void main(){
  vec4 v=uUnproject*vec4(vNdc,1.,1.);vec3 rd=normalize(uTurn*(v.xyz/v.w)),ro=uEye;
  float jitter=hash12(gl_FragCoord.xy);
  float b=dot(ro,rd),c=uAlt*(length(ro)+1.),h=b*b-c;                // the ground
  float R2=dot(ro,ro),ca=R2-TOP*TOP,ha=b*b-ca;                      // the top of the air
  vec3 col=vec3(0.);
  { vec3 g=rd*190.;vec3 id=floor(g);float s=hash13(id);vec3 f=fract(g)-.5;   // stars
    col+=step(.9945,s)*smoothstep(.24,.0,length(f))*vec3(.8,.9,1.)*(.12+pow(hash13(id+9.),6.)*2.2);
    col+=vec3(.55,.62,.8)*pow(sat(fbmv(rd*.8+.2)*1.1-abs(dot(rd,normalize(vec3(.3,.8,.5))))*1.35),2.2)*.05; }
  if(ha<=0.){gl_FragColor=vec4(col,1.);return;}
  float sa=sqrt(ha),t0=max(0.,-b-sa),t1=-b+sa;bool hit=h>0.&&-b-sqrt(max(0.,h))>0.;
  if(t1<0.){gl_FragColor=vec4(col,1.);return;}
  float tg=hit?-b-sqrt(h):1e9;
  if(hit) t1=tg;
  vec3 pg=ro+rd*(hit?tg:0.),n=normalize(pg);
  // Texture lookups keep valid derivatives by running for every pixel of the globe.
  if(hit){
    float km=length(n-uSite)*KM;
    float hgt=tallness(n);float land=smoothstep(.492,.512,hgt+(vol(n*KM*.0045).r-.5)*.016*uClose);
    vec3 base=grab(uColor,n).rgb;base*=1.+uClose*(vol(n*KM*.011).r-.5)*.7;
    base=mix(base*vec3(.92,1.,1.12),base*vec3(1.08,1.02,.92),land)*mix(1.,1.25,land);
    vec3 e=normalize(cross(vec3(0.,1.,0.),n)),nn=cross(n,e);float st=.0022;
    float hx=tallness(normalize(n+e*st))-tallness(normalize(n-e*st)),hy=tallness(normalize(n+nn*st))-tallness(normalize(n-nn*st));
    vec3 nl=normalize(n-(e*hx+nn*hy)*2.6*land);
    vec3 wavy=normalize(n+(vol(n*KM*.09+uTime*.004).rgb-.5)*mix(.03,.10,uClose*smoothstep(700.,200.,uAlt*KM))*(1.-land));
    vec3 through=exp(-sunDepth(n*1.0002,uSun));
    float ndl=max(0.,dot(nl,uSun));
    float shade=1.-.72*shell(normalize(n+uSun*.0011),km)*(1.-uClose*.35);
    vec3 lit=base*(ndl*3.7*through*shade+uFill*vec3(.62,.80,1.05)*max(0.,dot(n,-rd))+vec3(.02,.034,.06)*smoothstep(-.12,.3,dot(n,uSun)));
    vec3 hv=normalize(uSun-rd);float sp=pow(max(0.,dot(wavy,hv)),mix(420.,150.,uClose)),fr=.02+.98*pow(1.-max(0.,dot(-rd,n)),5.);
    lit+=(1.-land)*through*shade*(sp*mix(.34,3.4,uClose)+fr*.05)*step(0.,dot(n,uSun));
    lit+=base*fireLight(n)*2.5+(1.-land)*fireLight(n)*.10;
    // the hole and the ground thrown over its edge
    if(uBlanket>0.){
      float ang=atan(dot(n-uSite,e),dot(n-uSite,nn));
      float ray=vol(vec3(cos(ang),sin(ang),.2)*1.6+km*.0006).r;
      float bl=smoothstep(uBlanket*(1.04+.5*(ray-.5)),uBlanket*.55,km);
      vec3 dirt=vec3(.15,.112,.085)*(.55+.5*vol(n*KM*.008).r+.4*vol(n*KM*.03).b);
      float in_=smoothstep(uHole*1.05,uHole*.9,km);
      float crack=smoothstep(.36,.74,vol(n*KM*.016+uTime*.002).r*.5+vol(n*KM*.045).b*.32+vol(n*KM*.12).b*.22);
      vec3 hot=heatColor(uHot*(.35+.75*crack));
      lit=mix(lit,dirt*(ndl*3.*through+fireLight(n)*3.)+hot*bl*bl*.025*crack,bl);
      lit=mix(lit,hot*2.2,in_);
    }
    // waves in the rock
    if(uWaves>0.){
      float a=acos(clamp(dot(n,uSite),-1.,1.))/PI*180.;
      float px=max(.18,min(1.2,fwidth(a)*1.4)),face=smoothstep(.03,.14,dot(-rd,n));
      #define RING(x,w) (exp(-pow((a-(x))/max(px,w),2.)))
      float tail=0.;for(int i=1;i<8;i++){float f=float(i);tail+=RING(uL-f*1.9,.32)*exp(-f*.42)*step(0.,uL-f*1.9);}
      vec3 ink=vec3(.50,.80,1.)*RING(uP,.34)*1.1*step(.01,uP)*step(uP,179.)+vec3(1.,.78,.32)*RING(uS,.42)*1.5*step(.01,uS)*step(uS,179.)+vec3(1.,.36,.13)*(RING(uL,.62)*2.6+tail*1.25)*step(.01,uL)*step(uL,179.5);
      lit+=ink*face*uWaves*(.75+.5*vol(n*9.).r);
    }
    // the sea wave
    if(uSeaOn>0.){
      float at=texture2D(uSeaWave,uvOf(n)).r,u=uSea-at,wet=1.-land;
      float w=mix(20.,46.,sat(uSea/1400.)),front=exp(-pow((u-w*.4)/(w*.42),2.)),train=0.;
      for(int i=1;i<6;i++){float f=float(i);train+=exp(-pow((u-w*(.4+f*1.6))/(w*.40),2.))*exp(-f*.55);}
      float fade=mix(1.,.62,sat(uSea/2400.));
      lit+=wet*uSeaOn*fade*(vec3(.55,.95,1.)*front*1.5+vec3(.16,.5,.62)*train*.95)*(.8+.4*vol(n*14.).r);
      lit*=1.-.25*wet*uSeaOn*smoothstep(0.,w,u);
      float gulf=smoothstep(.17,.05,length(n-uSite));lit+=wet*uSeaOn*vec3(.5,.8,.9)*gulf*exp(-max(0.,uSea)/90.)*.5;
    }
    col=lit;
  }
  // clouds
  vec3 cloudCol=vec3(0.);float see=1.;
  {
    if(hit){
      float km=length(n-uSite)*KM,d=shell(n,km);
      float lift=d-shell(normalize(n+(uSun-n*dot(n,uSun))*.0042),km);
      vec3 L=exp(-sunDepth(n*1.0012,uSun))*(.95+1.5*lift)*max(0.,dot(n,uSun)+.06)*1.7+vec3(.018,.028,.05)*smoothstep(-.15,.3,dot(n,uSun));
      float a=d*.93*(1.-.55*max(uWaves,uSeaOn));cloudCol=L*a*mix(1.,.95,uClose);see=1.-a;
    }
  }
  col=col*see+cloudCol;
  vec3 left;vec3 sky=air(ro,rd,t0,min(t1,t0+3.),uSun,jitter,left);
  if(hit) col=col*left+sky; else col=col*left*see+sky*mix(1.,.55,1.-see);
  // stones falling back into the air, glowing, all over the world
  if(uStones>0.){
    float hs=b*b-(R2-1.0125*1.0125);
    if(hs>0.){
      float tt=-b-sqrt(hs);vec3 q=normalize(ro+rd*max(tt,0.));
      float a=acos(clamp(dot(q,uSite),-1.,1.))/PI;vec4 k=texture2D(uArrive,vec2(a,.5));
      float u=uGrains-k.r,on=(1.-exp(-max(0.,u)/5.))*exp(-max(0.,u-8.)/42.)*step(0.,u);
      float edge=exp(-pow(u/3.2,2.))*step(-1.,u);
      float cell=vol(q*3.1+.2).r*.7+vol(q*9.).b*.45+vol(q*31.+uTime*.01).b*.3;
      float spark=pow(vol(q*61.+vec3(0.,uTime*.05,0.)).b,4.)*1.1+pow(vol(q*143.+vec3(uTime*.09,0.,0.)).b,6.)*3.;
      float limb=1.+1.6*pow(1.-sat(dot(-rd,q)),2.2);
      col=mix(col,col*.62,uStones*sat(on*1.2));
      col+=uStones*limb*(heatColor(sat(.20+.42*cell*on+edge*.4))*(on*cell*cell*.62+edge*1.1)+vec3(1.,.55,.24)*spark*on*(.25+cell)*.8);
    }
  }
  // soot and dust
  if(uDust>0.){
    float hs=b*b-(R2-1.004*1.004);
    if(hs>0.){vec3 q=normalize(ro+rd*max(0.,-b-sqrt(hs)));float day=max(0.,dot(q,uSun));
      float d=uDust*(.86+.3*(cover(q)-.6));vec3 br=vec3(.115,.078,.05)*(day*1.1+.01)*(.75+.6*vol(q*3.+uTime*.002).r);
      col=mix(col,br,sat(d));}
  }
  gl_FragColor=vec4(max(col,0.),1.);
}
`
