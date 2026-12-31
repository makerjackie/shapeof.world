/** The ship: how its hull, cloth, foil and glass take the light of the disc, the stars and its own engines. */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler2DArray;
// brightness is squeezed while the edges are smoothed, or a glint one pixel wide would show as steps
vec3 squeeze(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); }
`
/** Spherical harmonics in the order of tools/bake-ship.mjs. */
const BASIS = `
float basis(int k, vec3 d){ float x=d.x, y=d.y, z=d.z;
  if(k==0) return .282095; if(k==1) return .488603*y; if(k==2) return .488603*z; if(k==3) return .488603*x;
  if(k==4) return 1.092548*x*y; if(k==5) return 1.092548*y*z; if(k==6) return .315392*(3.*z*z-1.); if(k==7) return 1.092548*x*z; if(k==8) return .546274*(x*x-y*y);
  if(k==9) return .590044*y*(3.*x*x-y*y); if(k==10) return 2.890611*x*y*z; if(k==11) return .457046*y*(5.*z*z-1.); if(k==12) return .373176*z*(5.*z*z-3.);
  if(k==13) return .457046*x*(5.*z*z-1.); if(k==14) return 1.445306*z*(x*x-y*y); return .590044*x*(x*x-3.*y*y); }
const vec3 Y=vec3(.2126,.7152,.0722);
// light falling on an open surface that faces n, over pi; x: from the disc, y: from the sky
vec2 open_(sampler2D light, vec3 n){ vec2 e=vec2(0.); for(int k=0;k<9;k++) e+=vec2(dot(texelFetch(light,ivec2(k,0),0).rgb,Y),dot(texelFetch(light,ivec2(k,1),0).rgb,Y))*basis(k,n)*(k<1?1.:k<4?.6667:.25); return max(e,0.); }
`

/**
 * Sums up the surroundings. First row: the disc, one number per harmonic and colour. Second row: the sky, likewise.
 * Third row: the disc cut into seven upright pieces, how much light comes from each; fourth row: which way each lies. These give the edges their sharp light.
 */
export const GATHER = HEAD + BASIS + `
uniform samplerCube uAround, uSky; uniform float uLod; uniform vec3 uVault; uniform mat3 uAim, uAxes; uniform vec2 uReach; out vec4 o;
void main(){ int k=int(gl_FragCoord.x);
  if(gl_FragCoord.y>2.){ const int A=5, B=12; float w=2.*uReach.x/7., x0=(float(k)-3.)*w; vec3 c=vec3(0.), m=vec3(0.);
    for(int j=0;j<B;j++)for(int i=0;i<A;i++){ float x=x0+((float(i)+.5)/float(A)-.5)*w, y=((float(j)+.5)/float(B)*2.-1.)*uReach.y;
      vec3 d=uAim*vec3(vec2(sin(x),1.)*vec2(cos(y),sin(y)),cos(x)*cos(y)); vec4 q=textureLod(uAround,d,uLod-1.); q.rgb*=cos(y)*w*2.*uReach.y/float(A*B); c+=q.rgb; m+=d*dot(q.rgb,Y); }
    o=gl_FragCoord.y<3.?vec4(mix(vec3(dot(c,Y)),c,.8),1.):vec4(normalize(m+uAim*vec3(sin(x0),0.,cos(x0))*1e-6),1.); return; } vec3 s=vec3(0.); const int N=16; float w=0.;
  for(int f=0;f<6;f++)for(int y=0;y<N;y++)for(int x=0;x<N;x++){ vec2 p=(vec2(x,y)+.5)/float(N)*2.-1.;
    vec3 d=f==0?vec3(1.,-p.y,-p.x):f==1?vec3(-1.,-p.y,p.x):f==2?vec3(p.x,1.,p.y):f==3?vec3(p.x,-1.,-p.y):f==4?vec3(p.x,-p.y,1.):vec3(-p.x,-p.y,-1.);
    float l=dot(d,d), a=1./(l*sqrt(l)); d/=sqrt(l); w+=a; s+=(gl_FragCoord.y<1.?textureLod(uAround,d,uLod+1.).rgb:textureLod(uSky,uAxes*d,4.).rgb*uVault)*basis(k,d)*a; }
  s*=12.566371/w; o=vec4(mix(vec3(dot(s,Y)),s,.8),1.); }`

/** Patterns for each material, drawn once: rg the slope, b how light, a how rough. */
export const SKIN = HEAD + `
uniform int uLayer; uniform float uSize; out vec4 o;
uvec2 h2(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v; }
vec2 rnd(ivec2 c, int per, int seed){ c=((c%per)+per)%per; return vec2(h2(uvec2(c+seed*173)))/4294967295.; }
float noise(vec2 p, int per, int seed){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.); float s=0.;
  for(int k=0;k<4;k++){ ivec2 c=ivec2(k&1,k>>1); vec2 g=rnd(i+c,per,seed)*2.-1.; vec2 d=f-vec2(c), w=mix(1.-u,u,vec2(c)); s+=dot(g,d)*w.x*w.y; } return s*1.6; }
float fbm(vec2 p, int per, int oct, int seed){ float a=.5,s=0.; for(int k=0;k<oct;k++){ s+=a*noise(p*float(per),per,seed+k); per*=2; a*=.5; } return s; }
float ridge(vec2 p, int per, int oct, int seed){ float a=.5,s=0.; for(int k=0;k<oct;k++){ s+=a*(1.-abs(noise(p*float(per),per,seed+k))*2.4); per*=2; a*=.55; } return s; }
float cells(vec2 p, int per, int seed, out vec2 id){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 c=ivec2(x,y); vec2 r=rnd(i+c,per,seed), d=vec2(c)+r-f; float l=dot(d,d); if(l<a){ b=a; a=l; id=r; } else if(l<b) b=l; } return sqrt(b)-sqrt(a); }
// distance to the nearest seam of a sheet cut into unequal rectangles; q: a number for each piece
float sheets(vec2 p, int n, int seed, out vec2 q, out vec2 edge){ vec2 g=p*float(n); ivec2 c=ivec2(floor(g)); vec2 f=fract(g), r=rnd(c,n,seed); vec2 lo=vec2(0.), hi=vec2(1.); q=r;
  for(int k=0;k<3;k++){ vec2 s=rnd(c*7+ivec2(k*3,int(q.x*97.)),1000000,seed+k+5); if(s.x<.25) break; float cut=mix(.3,.7,s.y); if(s.x<.62){ cut=mix(lo.x,hi.x,cut); if(f.x<cut) hi.x=cut; else { lo.x=cut; } q=fract(q*17.3+(f.x<cut?.31:.77)); } else { cut=mix(lo.y,hi.y,cut); if(f.y<cut) hi.y=cut; else { lo.y=cut; } q=fract(q*13.7+(f.y<cut?.13:.59)); } }
  vec2 a=(f-lo)/float(n), b=(hi-f)/float(n); edge=min(a,b); return min(edge.x,edge.y); }
// height, lightness, roughness
vec3 skin(vec2 p){
  if(uLayer==0){ // painted plates: seams, rivets, stains, the faint dents of thin sheet
    vec2 q,e; float d=sheets(p,3,3,q,e), seam=(1.-smoothstep(.0004,.0016,d)), along=e.x<e.y?p.y:p.x, far=e.x<e.y?e.x:e.y;
    float rivet=(1.-smoothstep(.0012,.0021,length(vec2(far-.0068,(fract(along*48.)-.5)/48.))));
    float stain=fbm(p,3,6,40), run=fbm(p*vec2(1.,.25)*vec2(1.,4.)*vec2(1.,1.),12,4,50), dent=fbm(p,5,3,60), grime=(1.-smoothstep(.0,.02,d));
    float scuff=smoothstep(.62,.9,ridge(p,14,4,70)+fbm(p,4,3,75)*.5);
    return vec3(-seam*.9+rivet*.45+dent*1.1+fbm(p,64,3,80)*.05, .80+(q.x-.5)*.20+stain*.20+run*.10-seam*.55-grime*.10-scuff*.16-rivet*.07, .46+stain*.35+(q.y-.5)*.22+scuff*.2+seam*.3); }
  if(uLayer==1){ // quilted cloth: pillows between stitches, wrinkles that run into the seams
    vec2 g=p*8., f=fract(g)-.5; vec2 c=floor(g); float pil=1.-pow(max(abs(f.x),abs(f.y))*2.,3.); float edge=min(.5-abs(f.x),.5-abs(f.y));
    float w=ridge(p+vec2(fbm(p,6,3,9),fbm(p,6,3,12))*.05,9,4,20), fine=ridge(p,28,3,25); vec2 big=abs(fract(p*2.)-.5); float strap=(1.-smoothstep(.006,.012,min(big.x,big.y)));
    float stitch=(1.-smoothstep(.0,.035,edge))*(.6+.4*step(.5,fract((abs(f.x)>abs(f.y)?g.y:g.x)*9.)));
    vec2 r=rnd(ivec2(c),8,31);
    return vec3(pil*1.0+w*2.9*(.45+.55*pil)+fine*.6-stitch*.22+strap*.7, .84+(r.x-.5)*.07+fbm(p,4,5,33)*.26-stitch*.09-(1.-smoothstep(.0,.07,edge))*.05+strap*.04, .74+fbm(p,6,3,36)*.2); }
  if(uLayer==2){ // crinkled foil: flat facets at all angles
    vec2 id; float h=0., a=1.; vec2 q=p+vec2(fbm(p,8,3,1),fbm(p,8,3,4))*.03; int per=7; for(int k=0;k<3;k++){ float c=cells(q*float(per),per,90+k,id); vec2 f=fract(q*float(per))-.5; h+=a*(dot(id-.5,f)*3.2+min(c,.25)*1.1); per*=2; a*=.46; }
    vec2 big=abs(fract(p*2.+.25)-.5); float tape=(1.-smoothstep(.014,.02,min(big.x,big.y))); return vec3(h*2.3*(1.-tape*.7), .86+fbm(p,5,4,97)*.16-tape*.10, .24+tape*.2+fbm(p,9,3,99)*.12); }
  if(uLayer==3){ // machined metal: drawn one way, dulled by handling
    float s=fbm(p*vec2(1.,1.),4,6,110), draw=noise(p*vec2(256.,8.),256,115)*.5+noise(p*vec2(128.,4.),128,117)*.5; return vec3(s*.35+draw*.05, .82+s*.32+draw*.10, .38+s*.45+draw*.08); }
  if(uLayer==4){ // radiator: coolant lines under thin white sheet
    float x=fract(p.x*8.)-.5, tube=exp(-x*x*260.), y=min(fract(p.y*2.),1.-fract(p.y*2.))/2., seam=(1.-smoothstep(.0008,.0022,y)); vec2 r=rnd(ivec2(int(p.x*2.),int(p.y*2.)),2,130);
    return vec3(tube*.8-seam*.6+fbm(p,5,3,133)*.5, .90+(r.x-.5)*.05+fbm(p,3,5,135)*.12+tube*.03-seam*.4-fbm(p*vec2(1.,1.),24,3,138)*.05, .34+fbm(p,4,4,139)*.25+(1.-tube)*.06); }
  if(uLayer==5){ // black blanket
    float w=ridge(p,7,4,150); vec2 q,e; float d=sheets(p,3,157,q,e), seam=(1.-smoothstep(.001,.003,d)); return vec3(w*1.4-seam*.8, .75+fbm(p,5,5,155)*.5+seam*.3+(q.x-.5)*.3, .62+fbm(p,6,3,159)*.3); }
  // engine bell: hundreds of cooling tubes side by side
  float t=fract(p.x*32.)-.5; return vec3(sqrt(max(.25-t*t,0.))*.9+fbm(p,6,3,170)*.3, .78+fbm(p*vec2(1.,1.),5,5,173)*.35-smoothstep(.38,.5,abs(t))*.35, .36+fbm(p,7,4,175)*.3); }
void main(){ vec2 p=gl_FragCoord.xy/uSize; float e=1./uSize; vec3 c=skin(p); float k=uSize/1024.;
  vec2 slope=vec2(skin(fract(p+vec2(e,0.))).x-skin(fract(p-vec2(e,0.)+1.)).x, skin(fract(p+vec2(0.,e))).x-skin(fract(p-vec2(0.,e)+1.)).x)*k*4.;
  o=vec4(clamp(-slope*.5+.5,0.,1.),clamp(c.yz,0.,1.)); }`

export const BODY_VS = HEAD + BASIS + `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aM;
layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; layout(location=6) in vec4 aC; layout(location=7) in vec4 aD;
uniform mat4 uM; uniform vec3 uEye; uniform vec4 uScale; uniform sampler2D uLight; uniform float uFlame, uLeak; uniform vec3 uHole;   // uScale: metres, tiles, harmonics, lamps
out vec3 vP, vM; centroid out vec3 vN; centroid out vec4 vE; out vec2 vU; centroid out vec2 vL; flat out int vS; centroid out float vShade, vF, vKey;
void main(){
  vec3 p=aP*uScale.x, n=vec3(aN*(32767./2047.),0.); n.z=1.-abs(n.x)-abs(n.y); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.); n=normalize(n);
  float T[16]; for(int i=0;i<4;i++){ T[i]=aA[i]; T[4+i]=aB[i]; T[8+i]=aC[i]; T[12+i]=aD[i]; }
  vec3 e=vec3(0.), r=reflect(normalize(p-uEye),n); float disc=0., see=0., all=0., see2=0., all2=0.;
  for(int k=0;k<16;k++){ float t=T[k]*uScale.z; disc+=dot(texelFetch(uLight,ivec2(k,0),0).rgb,Y)*t*(k<9?1.:.8); e+=texelFetch(uLight,ivec2(k,1),0).rgb*t; float b=basis(k,r)*(k<1?1.:k<4?.86:k<9?.55:.22); see+=t*b; float open1=k<9?basis(k,n)*(k<1?1.:k<4?.6667:.25):0.; all+=open1*b; b=basis(k,uHole)*(k<1?1.:k<4?.95:k<9?.8:.5); see2+=t*b; all2+=open1*b; }
  vF=0.; if(uFlame>0.&&p.z<-13.) for(int i=0;i<4;i++){ vec3 to=vec3(0.,0.,-35.5-float(i*i)*3.2)-p; float d2=dot(to,to), sum=0.; to/=sqrt(d2); for(int k=0;k<16;k++) sum+=T[k]*uScale.z*basis(k,to)*(k<1?1.:k<4?.95:k<9?.8:.55); vF+=max(sum,0.)*exp(-float(i)*.6)/(d2+3.); }
  // sixteen harmonics smear a strong light round to the far side; weak values are leakage, and are pushed down
  { float m=dot(texelFetch(uLight,ivec2(0),0).rgb,Y)*max(T[0],0.)*uScale.z*uLeak; vE=vec4(max(e,texelFetch(uLight,ivec2(0,1),0).rgb*max(T[0],0.)*uScale.z*.15),.5*(disc-m+sqrt((disc-m)*(disc-m)+m*m*.02))); }
  vShade=clamp(see/max(all,.02),0.,1.); vKey=clamp((see2+.03)/(max(all2,0.)+.03),0.,1.); vP=p; vN=vM=n; vU=aU*uScale.y; vL=vec2(aM.z*aM.z*uScale.w,aM.y*2.5); vS=int(aM.x*255.+.5);
  gl_Position=uM*vec4(p,1.); }`

export const BODY_FS = HEAD + BASIS + `
in vec3 vP, vM; centroid in vec3 vN; centroid in vec4 vE; in vec2 vU; centroid in vec2 vL; flat in int vS; centroid in float vShade, vF, vKey; out vec4 o;
uniform vec3 uEye; uniform sampler2DArray uSkin; uniform samplerCube uAround, uSky; uniform mat3 uAxes; uniform vec3 uVault; uniform sampler2D uLight; uniform float uShine, uKey, uGlass, uGain, uSoft, uFlame, uLevels, uNight, uTime;
const vec3 WARM=vec3(1.,.80,.56), BLUE=vec3(.30,.56,1.);
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec3 g=normalize(vN), v=normalize(uEye-vP), dp1=dFdx(vP), dp2=dFdy(vP); vec2 du1=dFdx(vU), du2=dFdy(vU);
  int layer=vS<7?vS:3; vec4 k=texture(uSkin,vec3(vU,float(layer)));
  // the frame of the pattern, from how it runs across the picture
  vec3 a=cross(dp2,g), b=cross(g,dp1), t=a*du1.x+b*du2.x, u=a*du1.y+b*du2.y; float big=max(dot(t,t),dot(u,u)); vec2 s=(k.rg-.5)*2.; s*=vS==2?1.:vS==1?.8:.62;
  // pipes finer than the picture can show would turn into false stripes
  if(vS==4) s*=(1.-smoothstep(.012,.034,max(length(du1),length(du2))));
  vec3 n=big>1e-20?normalize(g-(t*s.x+u*s.y)*inversesqrt(big)*-1.):g; if(dot(n,v)<.0) n=normalize(n-v*dot(n,v)*1.02);
  float tone=vL.y, metal=0., rough=k.a, glow=0.; vec3 c;
  if(vS==0) c=vec3(.71,.725,.74); else if(vS==1) c=vec3(.80,.79,.765); else if(vS==2){ c=vec3(.90,.66,.36); metal=1.; } else if(vS==3){ c=vec3(.58,.585,.60); metal=.85; }
  else if(vS==4){ c=vec3(.84,.85,.86); } else if(vS==5) c=vec3(.040,.041,.045); else if(vS==6){ float h=clamp((-vP.z-29.)/5.4,0.,1.); c=mix(vec3(.46,.42,.40),mix(vec3(.42,.30,.24),vec3(.26,.27,.36),smoothstep(.35,.9,h)),smoothstep(.05,.5,h)); metal=.9; }
  else if(vS==9){ c=vec3(.72,.46,.07); rough=.45; } else c=vec3(.02);
  // years of dust and handling, in patches of a few metres
  vec4 age=texture(uSkin,vec3(vP.xz*.043+vP.y*.031,3.)), wear=texture(uSkin,vec3(vP.zy*.11+vP.x*.07,3.)); float old=(age.b-.8)*1.6+(wear.b-.8)*.8; if(vS<7){ c*=1.+old; rough+=(age.a-.4)*.5; c=mix(c,c*vec3(1.03,.97,.88),clamp(-old*2.,0.,1.)); }
  c*=k.b*tone/.82; c=min(c,vec3(.92)); rough=clamp(rough,.12,1.);
  // what is rounder than a pixel can show has no sharp glint
  vec3 nx=dFdx(vM), ny=dFdy(vM); float round_=min(dot(nx,nx)+dot(ny,ny),1.); rough=sqrt(sqrt(rough*rough*rough*rough+min(round_*.6,.35)));
  float nv=mix(clamp(dot(n,v),.12,1.),.6,smoothstep(.02,.3,round_));
  if(vS==7){ rough=.05; c=vec3(.012); }
  vec3 f0=mix(vec3(.04),c,metal), albedo=c*(1.-metal);
  // light that reaches this corner of the hull, corrected for the small slopes the corner knows nothing of
  vec3 sun=texelFetch(uLight,ivec2(0),0).rgb, vault=texelFetch(uLight,ivec2(0,1),0).rgb; vec2 low=max(vec2(dot(sun,Y),dot(vault,Y))*.06,vec2(1e-6)), turn=clamp((open_(uLight,n)+low)/(open_(uLight,g)+low),.2,2.6);
  // Raise the cool bounce from the sky only on the unlit side. In full
  // disc light this falls away, so the illuminated seams stay warm.
  float lift=1.+1.05*(1.-smoothstep(.12,1.2,vE.w*uGain));
  vec3 soft=sun/max(dot(sun,Y),1e-5)*vE.w*turn.x*uSoft+vE.xyz*turn.y*lift;
  float wide=rough*rough; vec3 r=reflect(-v,n); float blur=sqrt(rough)*(uLevels-2.2); vec4 seen=textureLod(uAround,r,blur); vec3 mirror=seen.rgb*uShine+seen.a*uVault*textureLod(uSky,uAxes*r,blur+9.-uLevels).rgb; mirror=mix(vec3(dot(mirror,vec3(.2126,.7152,.0722))),mirror,.8);
  float shade=mix(vShade,smoothstep(.15,.75,vShade),1.-rough);
  vec4 q=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float w=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*w+q.zw;   // Karis 2014
  vec3 spec=(f0*ab.x+ab.y)*mix(1.,.2,smoothstep(.01,.3,round_));
  // the light straight from the disc, piece by piece, so that it breaks off sharply where the hull turns away
  float thin=smoothstep(.03,.4,round_); vec3 key=vec3(0.); for(int i=0;i<7;i++){ vec3 l=texelFetch(uLight,ivec2(i,3),0).xyz; key+=texelFetch(uLight,ivec2(i,2),0).rgb*mix(max(dot(n,l),0.)*smoothstep(-.05,.12,dot(g,l)),.016,thin*.85); }
  vec3 light=(albedo*(soft+key*vKey*.3183*uKey)+mirror*spec*shade)*uGain;
  // Preserve some skylight on the unlit metal while the camera stops down
  // for the blueshifted disc right above the horizon.
  light+=max(.62-uGain,0.)*albedo*vE.xyz*turn.y*lift;
  // Roll off the very bright specular patches before bloom washes out the
  // solar cells and metal panels. Indicators and engine cores keep their peaks.
  float peak=max(light.r,max(light.g,light.b));
  light/=1.+.28*max(peak-.36,0.);
  // the ship's own work lights
  light+=(albedo+f0*.35)*vL.x*WARM*uNight;
  // blue light of the engines, on what stands behind the shield
  if(uFlame>0.){ vec3 to=normalize(vec3(0.,0.,-38.)-vP), h=normalize(to+v); float slope=clamp((dot(n,to)+.25)/max(dot(g,to)+.25,.2),.2,2.2);
    light+=uFlame*BLUE*vF*(slope*70.*(albedo+f0*.4)+f0*pow(max(dot(n,h),0.),mix(120.,8.,rough))*120.);
    if(vS==6&&dot(g.xy,vP.xy)<99.){ vec2 c0=vP.xy; float in_=1e9; for(int i=0;i<3;i++){ float an=2.0943951*float(i)+1.5707963; vec2 m=vec2(cos(an),sin(an))*2.25; if(length(c0-m)<in_){ in_=length(c0-m); glow=dot(g.xy,m-c0); } } if(glow>0.){ float in2=clamp((vP.z+34.6)/4.8,0.,1.); light=(albedo+f0)*k.b*(.012+.05*in2)+uFlame*(vec3(.05,.17,.55)*(.05+1.1*in2*in2)*(.3+k.b)*(.75+.25*cos(vP.z*9.))+vec3(.75,.90,1.)*16.*pow(in2,8.)); } } }
  if(vS==7){ // rooms behind the glass: a lit ceiling, dark desks, somebody's lamp
    vec2 p=vU; vec3 x=normalize(t+1e-9), y=normalize(u+1e-9); vec3 d=vec3(dot(-v,x),dot(-v,y),max(dot(v,g),.12)); vec2 deep=p+d.xy/d.z*.9; float room=(1.-smoothstep(.2,1.7,abs(deep.x*.7)))*smoothstep(-1.5,.9,deep.y);
    float strip=(1.-smoothstep(.05,.16,abs(deep.y-.75)))*(1.-smoothstep(1.,1.3,abs(deep.x))); vec2 cell=floor(deep*9.); float led=step(.93,hash(cell))*(1.-smoothstep(-.5,-.1,deep.y));
    light+=uNight*uGlass*(WARM*(room*.42+strip*1.7)+mix(vec3(1.,.35,.15),vec3(.3,.8,1.),hash(cell+3.))*led*.8)*(1.-ab.y)*(length(vP.xy)<3.2&&vP.z>40.?1.:.9); }
  if(vS==8) light+=uNight*(tone<.6?vec3(1.,.06,.03)*9.:tone<.9?vec3(.05,1.,.35)*7.:tone<1.1?WARM*9.:vec3(.9,.95,1.)*14.*smoothstep(.93,.97,sin(uTime*2.4)));
  o=vec4(squeeze(mix(vec3(dot(light,vec3(.2126,.7152,.0722))),light,.86)),1.); }`

const FLAMES = `const int N=3; vec2 mouth(int i){ float a=2.0943951*float(i)+1.5707963; return vec2(cos(a),sin(a))*2.25; }\n`
export const FLAME_VS = HEAD + `
uniform mat4 uM; out vec3 vP;
void main(){ int i=gl_VertexID; float z,r; float a; if(i<66){ a=float(i/2)/32.*6.2831853; vP=(i&1)==1?vec3(cos(a)*5.,sin(a)*5.,-34.):vec3(cos(a)*52.,sin(a)*52.,-130.); } else { int k=i-66; a=float((k+1)/2)/32.*3.1415927*((k&1)==1?-1.:1.); vP=vec3(cos(a)*5.,sin(a)*5.,-34.); } gl_Position=uM*vec4(vP,1.); }`
/** With no air to hold them together the three jets fan out at once: bright in the mouth, hardly there a ship's length on. */
export const FLAME_FS = HEAD + FLAMES + `
in vec3 vP; out vec4 o; uniform vec3 uEye; uniform float uFlame, uTime;
void main(){ vec3 d=normalize(vP-uEye); vec3 sum=vec3(0.);
  for(int i=0;i<N;i++){ vec2 m=mouth(i), e=uEye.xy-m; float a=dot(d.xy,d.xy), b=dot(e,d.xy), c=dot(e,e), near=a>1e-6?-b/a:0.;
    // walk along the stretch of the ray that passes the jet
    float half_=a>1e-6?min(60./sqrt(a),150.):150., t0=max(near-half_,0.), t1=near+half_; float za=(-34.4-uEye.z)/d.z, zb=(-130.-uEye.z)/d.z; t0=max(t0,min(za,zb)); t1=min(t1,max(za,zb)); if(t1<=t0) continue;
    // short steps where the ray comes closest to the axis
    const int S=30; float mid=clamp(near,t0,t1), lo=mid-t0, hi=t1-mid;
    for(int j=0;j<S;j++){ float u0=float(j)/float(S)*2.-1., u1=float(j+1)/float(S)*2.-1., x=(u0+u1)*.5; float q0=mid+(u0<0.?lo:hi)*u0*abs(u0)*abs(u0), q1=mid+(u1<0.?lo:hi)*u1*abs(u1)*abs(u1), h=q1-q0;
      vec3 p=uEye+d*(.5*(q0+q1)); float s=-34.4-p.z; if(s<0.) continue; float w=1.25+s*.42, r2=dot(p.xy-m,p.xy-m)/(w*w); if(r2>7.||s>92.) continue;
      float thin=1.6/(w*w), gone=1.-smoothstep(30.,92.,s);
      sum+=(vec3(.62,.80,1.)*exp(-r2*4.5)*thin*thin*3.2+vec3(.20,.42,1.)*exp(-r2*1.6)*thin*inversesqrt(w)*.55)*gone*h; } }
  float pulse=1.+.035*sin(8.4*uTime)+.016*sin(14.7*uTime+.6);
  sum*=pulse;
  o=vec4(squeeze(sum*uFlame*.42),0.); }`
