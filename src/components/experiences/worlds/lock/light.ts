import * as T from 'three'
import {
  BACK,
  BORE,
  FACE,
  FLOOR,
  LEDGE,
  LENGTH,
  OFFSET,
  PITCH,
  PLUG,
  ROOF,
  SHELL,
  SLOT,
  SPRING_SEAT,
  STATIONS,
  THREAD,
  THREAD_ROOT,
} from './model'

/** Original, repeatable noise. The first two channels are independent random
 * samples. The other two contain long scratches and the small lip of each scratch. */
export function grain() {
  const n = 512,
    data = new Uint8Array(n * n * 4)
  let seed = 1821
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i] = random() * 256
    data[i + 1] = random() * 256
  }
  for (let i = 0; i < 680; i++) {
    const x = random() * n,
      y = random() * n,
      t = random() * Math.PI,
      len = 4 + 132 * random() ** 4,
      light = random() ** 2
    const c = Math.cos(t),
      s = Math.sin(t)
    for (let j = 0; j < len; j += 0.7) {
      const u = x + c * j,
        v = y + s * j,
        k = 255 * light * Math.sin((j * Math.PI) / len) ** 0.45 * (0.7 + 0.3 * random())
      for (let d = 0; d <= 1; d++) {
        const id = (((Math.floor(u - d * s) + n) % n) + n * ((Math.floor(v + d * c) + n) % n)) * 4 + 2 + d
        data[id] = Math.max(k, data[id])
      }
    }
  }
  const map = new T.DataTexture(data, n, n)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

export const vertex = /* glsl */ `
attribute float finish,polish;
varying vec3 vP,vN,vLocal,vAxis;
varying float vKind, vEdge, vDistance;
void main(){
  vec3 p=position;
  vKind=finish;
  vEdge=polish;
  vec3 base=modelMatrix[3].xyz;
  if(finish==11.){
    float pitch=modelMatrix[1].y;
    p.y=polish+p.y/pitch;
    vEdge=.55;
  }
  vP=(modelMatrix*vec4(p,1.)).xyz;
  vLocal=vP-base;
  vAxis=normalize(modelMatrix[1].xyz);
  vN=normalize(mat3(modelMatrix)*vec3(normal.x,normal.y/length(modelMatrix[1].xyz),normal.z));
  vec4 view=viewMatrix*vec4(vP,1.);
  vDistance=-view.z;
  gl_Position=projectionMatrix*view;
}`

const common = /* glsl */ `
varying vec3 vP,vN,vLocal,vAxis;
varying float vKind,vEdge,vDistance;
uniform sampler2D uGrain,uShadows;
uniform mat4 uLamp;
uniform float uCut,uLayer,uFocus,uStage,uTurn,uShadow,uTravel;
uniform vec3 uLight;
uniform float uOn[5];
uniform float uPick,uBlock;
const float floorY=${FLOOR.toFixed(5)}, centre=${OFFSET.toFixed(4)};
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float noiseAt(vec2 p){return texture2D(uGrain,p/512.).r;}
float clouds(vec2 p){
  return .51*noiseAt(p)+.27*noiseAt(p*2.83+72.41)+.145*noiseAt(p*7.11)+.075*noiseAt(p*16.07);
}
float widthAt(vec2 p){return max(length(dFdx(p)),length(dFdy(p)));}
vec3 relief(vec3 n,float height) {
  vec3 x=dFdx(vP), y=dFdy(vP);
  vec3 r=cross(y,n), s=cross(n,x);
  float det=dot(x,r);
  return normalize(n-sign(det)*(dFdx(height)*r+dFdy(height)*s)/max(1e-7,abs(det)));
}
float shade(vec3 p,vec3 n,float softness){
  vec3 q=(uLamp*vec4(p+.055*n,1.)).xyz*.5+.5;
  if(min(q.x,q.y)<.005||max(q.x,q.y)>.995)return 1.;
  float result=0.;
  float z=q.z-.00032-.00046*(1.-abs(dot(n,uLight)));
  vec2 radius=vec2(softness/1536.,0.);
  mat2 spin=mat2(.766,.643,-.643,.766);
  for(int i=0;i<9;i++){
    float scale=.24+.09*float(i);
    result+=smoothstep(-.00042,.00042,texture2D(uShadows,q.xy+radius*scale).r-z);
    radius=spin*radius;
  }
  return result/9.;
}
vec3 tone(vec3 col){
  // Soft shoulder with a warm white point.
  vec3 c=max(vec3(0.),col);
  return pow(clamp((c*(2.2*c+.06))/(c*(2.16*c+.62)+.15),.0,1.),vec3(.48));
}
void writeFilm(vec3 color){
  float blur=sat(abs(vDistance-uFocus)*mix(.012,.046,smoothstep(.27,1.75,uStage)));
  gl_FragColor=vec4(tone(color),blur);
}
`

// During the sweep the exposed axial face is a section through both
// solids at uCut. Clip it by the same cylindrical bores as the static mesh.
const cutter = /* glsl */ `
const float pitch=${PITCH.toFixed(6)}, bore=${BORE.toFixed(5)};
const float hole0=${STATIONS[0].toFixed(5)}, core=${PLUG.toFixed(5)};
const float body=${THREAD_ROOT.toFixed(5)}, shell=${SHELL.toFixed(5)};
const float face=${FACE.toFixed(5)}, lengthX=${LENGTH.toFixed(5)};
void main(){
  float x=uCut;
  float y=dot(vLocal,vAxis);
  float z=dot(vLocal,cross(vec3(1,0,0),vAxis));
  float radius=length(vec2(y,z));
  float station=clamp(floor((x-hole0)/pitch+.5),0.,4.);
  float drill=length(vec2(x-hole0-station*pitch,z))-bore;
  float edge;
  bool fixedPart=uLayer==3.;
  if(fixedPart) {
    if(x<.45||x>lengthX)discard;
    float outside=face-.46*(1.-smoothstep(.33,1.2,x))-.31*smoothstep(2.84,3.25,x);
    if(x>3.24){
      float theta=atan(z,y-centre)/6.2831853;
      float f=fract((x-3.4)/${THREAD.toFixed(6)}-theta);
      float crest=sat(min((f-.032)/.298,(.798-f)/.298));
      float runout=sat(min(x-3.43,lengthX-.33-x)*2.);
      outside=body+.41*crest*runout-max(0.,x-lengthX+.22);
      if(abs(y-centre)<2.46&&z>12.08+max(0.,abs(y-centre)-.49)*.963)discard;
    }
    float inside=x>=1.97?shell:7.68+.22*(1.-smoothstep(.45,.74,x));
    edge=min(outside-length(vec2(y-centre,z)),radius-inside);
    if(y>0.)edge=min(edge,max(drill,y-${SPRING_SEAT.toFixed(5)}));
  }else{
    if(x<0.||x>${BACK.toFixed(5)})discard;
    float outside=x<1.84?7.49-.36*(1.-smoothstep(0.,.29,x)):core;
    float bevel=.28*(1.-smoothstep(0.,.35,x));
    float ward=${SLOT.toFixed(5)}-.5*sat(min((-2.53-y)/.40,(y+4.1)/.41));
    float opening=max(y-${ROOF.toFixed(5)},z-ward)-bevel;
    if(y < -core-bevel)opening=-core-bevel-y;
    edge=min(outside-radius,min(opening,max(drill,${LEDGE.toFixed(5)}-y)));
  }
  if(edge<0.)discard;
  if(uShadow>.5){gl_FragColor=vec4(1.);return;}
  float bright=1.-smoothstep(.01,.26,edge);
  float hair=noiseAt(vec2(y*9.,z*.4));
  float bounce=.24+.56*smoothstep(-8.,16.,y)+hair*.23;
  vec3 color=mix(vec3(.67,.341,.091),vec3(1.,.64,.227),float(fixedPart))*bounce;
  writeFilm(color+vec3(3.5,2.15,.73)*bright);
}
`

const metal = /* glsl */ `
// Reflections of an enamel lamp, two strips of the white wall beside it,
// the dark bench and a narrow return from a window on the opposite side.
// Angular widths grow with roughness. Radiance is linear and may exceed 1.
vec3 room(vec3 r,vec3 p,float rough) {
  float w=.018+rough*rough*1.05;
  float up=smoothstep(-.18-w,.27+w,r.y);
  vec3 env=mix(vec3(.038,.025,.017)*(.48+.52*abs(r.y)),vec3(.12,.12,.143),up);
  vec3 a=normalize(vec3(-61.,92.,19.)-p);
  float lamp=length(r-a);
  env+=vec3(5.6,4.3,2.94)*(1.-smoothstep(.20-w,.34+w,lamp))/(1.+rough*3.);
  float window=smoothstep(.04,.62,r.z)*smoothstep(-.24,.18,r.y);
  float y=r.y-.24*r.x;
  float strip=smoothstep(.06-w,.13+w,y)*(1.-smoothstep(.4-w,.49+w,y));
  env+=vec3(.68,.67,.67)*window*(.19+strip*2.3);
  float wall=1.-smoothstep(.15-w,.32+w,abs(r.y-.41+.23*r.z));
  env+=vec3(1.1,.89,.66)*wall*smoothstep(.22,.81,-r.x);
  env*=.35+.65*smoothstep(-w,.22+w,abs(r.z+.19*r.y-.25));
  env+=vec3(.77,.81,.88)*(1.-smoothstep(.05,.145+w,abs(r.z+.59)))*smoothstep(.03,.55,r.y);
  env+=vec3(.60,.43,.30)*(1.-smoothstep(.04,.30+w,abs(r.y+.27+.17*r.x)))*smoothstep(.1,.69,r.z);
  // Parallax of the nearby white cards, particularly visible on the flat face.
  vec3 hit = p + r * 68.;
  float down=hit.y+.42*hit.x-.36*hit.z;
  float front=smoothstep(.28,.56,-r.z-r.x*.34);
  float b=3.+rough*16.;
  float card=smoothstep(-34.-b,-33.+b,down)*(1.-smoothstep(-19.-b,-16.+b,down));
  float edge=1.-smoothstep(.14,1.4+rough*7.,abs(down+14.));
  env+=vec3(.72,.65,.56)*front*(card+.81*edge);
  float key=smoothstep(.21,.55,r.z);
  float rim=hit.y+.31*hit.x+.075*hit.z;
  float dark=smoothstep(-40.-b,-36.+b,rim)*(1.-smoothstep(-20.-b,-17.+b,rim));
  env*=1.-.86*key*dark;
  env+=vec3(.43,.50,.56)*key*(1.-smoothstep(1.,4.+rough*18.,abs(rim+21.)));
  env+=vec3(.54,.55,.57)*key*(1.-smoothstep(-54.-b,-53.+b,rim));
  // Low reflections under the polished noses and the cut edges of the key.
  env+=vec3(.71,.56,.42)*smoothstep(.56,.96,-r.y)*
    (1.-smoothstep(.0,.25+w,abs(r.x-.24+.38*r.z)));
  return env;
}
float stamp(vec2 p){
  // A small sun breaking the horizon, struck into the bow and the lock face.
  float d=length(p);
  float ring=min(abs(d-1.)-.022,abs(d-.914)-.011);
  float horizon=max(abs(p.y+.10)-.026,abs(p.x)-.73);
  float sun=max(abs(length(p+vec2(0.,.1))-.335)-.035,-.1-p.y);
  float a=atan(p.x,p.y+.1);
  float ray=length(p+vec2(0.,.1));
  float lines=max(max(abs(sin(10.*a))*.3-.054,abs(a)-1.44),max(.46-ray,ray-(.665+.082*cos(10.*a))));
  float water=max(abs(p.y+.32)-.025,abs(p.x)-.54);
  float lower=max(abs(p.y+.52)-.02,abs(p.x)-.275);
  return min(min(ring,horizon),min(min(sun,lines),min(water,lower)));
}
void main(){
  if((uLayer==1.&&vP.x<uCut)||(uLayer==2.&&vP.x>uCut))discard;
  if(uShadow>.5){gl_FragColor=vec4(1.);return;}
  vec3 N=normalize(vN), V=normalize(cameraPosition-vP);
  float m=floor(vKind+.5);
  bool brass=m==0.||m==1.||m==2.||m==6.||m==7.||m==8.||m==12.;
  bool pin=m==9.||m==10., key=m==3.;
  bool section=uLayer==2., steel=m==4.||m==10., lathe=m==1.||m==2.;
  vec3 base=brass?vec3(.94,.552,.189):vec3(.725,.716,.645);
  float rough=brass?.31:.265;
  if(steel){base=vec3(.275,.286,.311);rough=.245;}
  if(m==17.){base=vec3(.11,.095,.08);rough=.435;}
  if(m==15.){base=vec3(.032,.037,.039);rough=.21;}
  if(m==16.){base=vec3(.46,.25,.065);rough=.32;}
  if(m==5.){base=vec3(.145,.083,.046);rough=.48;}
  if(m==8.){base=vec3(.59,.344,.134);rough=.42;}
  if(m==11.){base=vec3(.61,.628,.672);rough=.185;}
  if(section){base=m==2.?vec3(.53,.263,.083):vec3(.86,.488,.15);rough=.332;}
  vec3 local=vec3(vLocal.x,dot(vAxis,vLocal),dot(cross(vec3(1,0,0),vAxis),vLocal));
  vec2 q=m==1.?local.yz-vec2(centre,0.):local.yz;
  float radial=length(q);
  vec2 uv=key||section?local.xy:pin?vec2(local.x+vP.x,.43*local.z+local.y+vP.x*.34):lathe?q:vec2(local.x,local.y+.33*local.z);
  float patina=clouds(uv*.46)+.18*(noiseAt(uv*5.3)-.5);
  float mote=noiseAt(uv*24.);
  float grain=mote-.5;
  vec4 scratch=texture2D(uGrain,uv/(key?18.4:23.6)+vec2(.42,.25));
  scratch.ba*=pin?.15:section?.19:.58;
  float hair = key?uv.y:section?uv.y-.15*uv.x:pin?local.y:lathe?radial:local.x;
  float line=texture2D(uGrain,vec2(uv.x*.004+hair*.0015,hair*.064)).g-.5;
  float pitch=hair*(lathe?85.:130.);
  float rings=sin(pitch)*(1.-smoothstep(.75,3.1,fwidth(pitch)));
  float cut=key?smoothstep(.32,.92,abs(dot(N,vAxis)))*step(-.3,local.x):0.;
  float abrasion=mix(.36,1.,patina)+.27*line+.11*grain;
  float wear=vEdge;
  float ox=brass?smoothstep(.42,.94,patina+.19*grain)*(section?.16:.67):.035;
  if(m==1.||m==2.)ox+=.24*(1.-smoothstep(.1,2.6,abs(length(local.yz)-7.8)));
  float emblem=1.;
  if(m==1.&&N.x<-.9)emblem=stamp(vec2(local.z,local.y-13.86)/3.63);
  if(key&&local.x< -7.&&abs(dot(N,cross(vec3(1,0,0),vAxis)))>.92)
    emblem=stamp(vec2(local.x+12.14,local.y+.72)/3.69);
  float aa=clamp(fwidth(emblem)*.55,.004,.12);
  float ink=1.-smoothstep(-aa,aa,emblem);
  float burr=clamp((dFdy(emblem)-dFdx(emblem))*.5/aa,-1.,1.)*(1.-smoothstep(.005,.015+aa*1.5,abs(emblem)));
  float reliefHeight=.00125*grain+.00215*line+.0007*rings+.009*(scratch.a-scratch.b);
  reliefHeight+=.008*patina+.007*cut*noiseAt(vec2(local.z*15.,local.x*3.));
  vec3 machined=N;
  N=relief(N,reliefHeight*(pin||m==11.?.39:lathe||key?.7:1.));
  rough=clamp(rough+.078*grain+.16*(patina-.5)+.081*line-.125*wear-.09*cut+.19*ox,.09,.59);
  float smoothEdge=1.-.77*ink;
  base*=mix(vec3(1.),vec3(.36,.26,.24),ox)*(.85+.22*abrasion+.08*wear-.4*scratch.b+.22*scratch.a)*smoothEdge;
  vec3 sheen=normalize(mix(N,machined,lathe||key?.61:.18));
  vec3 L=normalize(uLight), R=reflect(-V,sheen), H=normalize(L+V);
  float lambert=max(0.,dot(N,L)), nh=sat(dot(N,H)), v=sat(dot(N,V));
  float lobe=sq(rough+.11);
  float spec=sq(lobe/max(.018,1.+nh*nh*(lobe*lobe-1.)));
  float sh=shade(vP,N,1.9);
  float ao=smoothstep(.0,3.4,vP.y-floorY)*.74+.26;
  if(pin||m==11.){
    ao*=.4+.6*smoothstep(-1.45,.32,vP.z);
    ao*=.66+.34*smoothstep(0.,.61,abs(vP.y-6.37));
    ao*=1.-.44*smoothstep(9.,23.,vP.x);
  }
  if(m==8.)ao*=.28+.6*smoothstep(-1.45,.05,vP.z);
  if(key)ao*=mix(1.,mix(.18,.74,smoothstep(-.35,1.1,uCut-vP.x)),smoothstep(-2.5,.2,vP.x));
  if(m==0.&&length(q)>12.)ao*=.42+.58*smoothstep(3.,6.,vP.x);
  if(m==1.)ao*=.38+.62*smoothstep(7.49,8.5,length(local.yz));
  if(m==2.&&!section)ao*=.42+.58*(1.-smoothstep(7.18,7.54,radial));
  if(key)ao*=1.-.48*smoothstep(-5.,0.,local.x)*(1.-smoothstep(0.,4.,local.x))*smoothstep(19.,28.,uTravel);
  if(m==15.||m==16.)ao*=mix(.24,.038,clamp(uStage,0.,1.));
  vec3 env=room(R,vP,rough);
  if(lathe && N.x<-.87){
    // Tool marks follow concentric paths from the lathe, and average to
    // a broad lobe when they become smaller than one display pixel.
    float ring=texture2D(uGrain,vec2(q.x*.0026,radial*.01)).g-.5;
    float spoke=abs(dot(normalize(q),normalize(vec2(H.z,-H.y))));
    float arc=pow(spoke,8.);
    float scuff=1.-smoothstep(.6,6.6,length(local.yz-vec2(-1.4,.18)));
    env*=.81+.13*arc+.24*ring+.28*patina;
    env+=vec3(.32,.24,.14)*arc*(.58+.37*ring);
    env+=vec3(.2,.15,.11)*scuff*(.53+.49*noiseAt(uv*3.1));
    ao*=1.+.18*ring+.08*rings+.11*line;
    ao*=1.-.47*scuff*scratch.b;
  }
  if(section) {
    float pool=exp(-.004*sq(vP.x-6.)-.002*sq(vP.y-17.));
    float side=smoothstep(0.,.35,abs(vP.y-6.39));
    ao*=(.29+.86*pool)*(.49+.51*side);
    env*=.68+.15*patina+.26*line+.18*noiseAt(vec2(uv.x*11.,uv.y*.12));
  }
  if(pin) {
    float rim=.79+.21*noiseAt(vec2(vP.x*.79,2.));
    float x=R.x+R.z*.225+R.y*.23;
    env*=rim*(1.-.47*smoothstep(.44,.85,R.x+vP.x*.02));
    env+=vec3(.44,.47,.52)*(1.-smoothstep(.015,.15,abs(x+.81)));
  }
  if(m==0.&&vP.x>3.3&&vP.x<25.2&&length(vP.yz-vec2(centre,0.))>14.16)ao*=.56+.65*vEdge;
  vec3 refl=mix(base,vec3(1.),pow(1.-v,4.)*.85);
  vec3 col=(env*refl*(.36+.64*sh)+base*(.043*lambert+.024+.06*ox)+
    (spec*.106*refl+base*.143*lambert)*vec3(1.,.88,.65)*sh)*ao;
  if(m==9.)col=col*1.19+base*.095*max(0.,-N.y)*(.27+.73*smoothstep(-.92,.15,N.z));
  if(m==11.)col*=1.48;
  if(m==12.)col*=1.56;
  if(key) {
    col*=mix(vec3(.69,.76,.82),vec3(.93,.91,.85),cut);
    col*=1.-.36*cut*(.5+.5*sin(local.x*44.+local.z*7.))*(1.-smoothstep(.09,.185,widthAt(local.xz)));
  }
  col+=base*.73*max(0.,burr)*ao;
  if(m==1.)col*=.94;
  if(m==4.)col*=.73;
  if(m==8.)col*=.68;
  if(section)col*=.86;
  if(m==0.)col*=.84;
  if(m==5.)col*=.39;
  if(m==17.)col*=.82;
  if(vP.x>25.) {
    float side=smoothstep(1.,1.86,uStage);
    col*=1.-smoothstep(25.,mix(31.,29.45,side),vP.x)*mix(.1,.94,side);
  }
  if(pin && uBlock>0.){
    int i=int(clamp(floor((vP.x-${STATIONS[0].toFixed(5)})/${PITCH.toFixed(5)}+.5),0.,4.));
    float stop=1.-smoothstep(.04,.61,abs(vP.y-6.35));
    float join=m==10.?1.-smoothstep(.05,.21,local.y):0.;
    col+=vec3(.9,.365,.065)*uBlock*(1.-uOn[i])*(stop*.15+join*1.68);
  }
  if((pin||m==11.)&&uPick>=0.)col+=vec3(.3,.152,.034)*(1.-smoothstep(1.45,1.55,abs(vP.x-uPick)))*(.2+pow(1.-v,2.));
  if(uLayer>0.&&uCut>-.1&&uCut<27.)col+=vec3(1.,.77,.36)*exp(-4.6*abs(vP.x-uCut))*2.75;
  writeFilm(col);
}
`

// Old walnut in the lamp's pool. Distort concentric growth rings before
// cutting them with the plane of each board. Open grain follows the rings.
const bench = /* glsl */ `
void main(){
  if(uShadow>.5){gl_FragColor=vec4(1.);return;}
  vec2 p=vP.xz*mat2(.793,.609,-.609,.793);
  float board=floor((p.y+7.)/49.);
  float y=mod(p.y+7.,49.)-24.5;
  float join=24.5-abs(y);
  p.y+=12.*board;
  float slow=clouds(p*vec2(.012,.15));
  float knot=length((p-vec2(7.,28.))*vec2(.31,1.));
  float g=p.y+slow*4.7+2.6*exp(-.09*knot)+.23*noiseAt(p*vec2(.038,.64));
  float ring=length(vec2(g+12.,10.+3.5*sin(.023*p.x+board*2.)+2.*slow));
  vec2 u=vec2(p.x*.33,g*12.5);
  float dash=clouds(u), grain=noiseAt(u*vec2(2.,2.1)), grain2=noiseAt(u*vec2(.11,.22));
  float late=pow(.5+.5*cos(ring*4.1+dash*.71),4.)*.23+.77*grain2;
  float pore=smoothstep(.62,.86,grain*.48+dash*.52);
  vec4 scrape=texture2D(uGrain,p/46.7);
  float dust=pow(max(0.,noiseAt(p*16.)-.73)*3.7,4.)*smoothstep(.53,.82,noiseAt(p*7.));
  float surface=.51+.49*slow+.46*dash+.22*grain-.41*late-.74*pore;
  surface*=.26+.74*smoothstep(.035,.17,join+grain*.042);
  float lamp=exp(-dot((vP.xz-vec2(2.,2.))*vec2(.019,.027),(vP.xz-vec2(2.,2.))*vec2(.019,.027)));
  vec3 N=relief(normalize(vN), .027*surface+.01*(scrape.a-scrape.b));
  vec3 V=normalize(cameraPosition-vP);
  float shine=pow(max(0.,dot(normalize(uLight+V),N)),15.);
  float shadow=shade(vP,N,10.);
  float edge=length(vec2(max(max(-vP.x,vP.x-25.),0.),vP.z));
  float contact=exp(-edge*edge*.022);
  contact=max(contact,exp(-.17*sq(vP.x-1.9)-sq(vP.z*.17)));
  vec3 wood=vec3(.226,.099,.045)*pow(max(.01,surface),1.79)*(.73+slow*.34);
  wood+=vec3(.11,.057,.021)*scrape.a-vec3(.032,.021,.008)*scrape.b;
  vec3 color=wood*(.09+.91*lamp)+vec3(.26,.175,.14)*shine*lamp*(.4+grain);
  color+=vec3(.19,.16,.13)*dust*lamp;
  color*=.15+.85*shadow;
  color*=1.-.93*contact;
  color*=.19+.81*smoothstep(8.,18.,vP.x)*smoothstep(15.,23.,abs(vP.z))+.81*smoothstep(0.,4.,16.-vP.x);
  writeFilm(color*.48);
}
`

// The raised walnut back of the bench at the low viewing angle of the cut.
const backboard = /* glsl */ `
void main(){
  vec2 p=vP.xy;
  float cove=1.-smoothstep(.4,2.4,abs(p.y-floorY-6.));
  float dust=clouds(p*vec2(.023,.26));
  float pool=exp(-sq((p.x-27.)*.011)-sq((p.y-14.)*.021));
  float end=1.-smoothstep(0.,1.6,abs(p.x-71.+p.y*.05));
  vec3 wood=vec3(.114,.062,.032)*(.59+.59*dust+.29*cove-.38*end);
  writeFilm(wood*(.084+.28*pool));
}
`

const fabric = /* glsl */ `
void main(){
  if(uShadow>.5){gl_FragColor=vec4(1.);return;}
  vec3 V=normalize(cameraPosition-vP), N=normalize(vN);
  vec2 uv=vec2(vP.x+.63*vP.y,vP.z-.51*vP.y);
  float fuzz=noiseAt(uv*24.);
  float thread=sin(uv.x*38.)*sin(uv.y*42.)*(1.-smoothstep(.036,.13,widthAt(uv)));
  float gloss=pow(1.-abs(dot(N,V)),3.);
  float weave=.66+.26*thread+.38*fuzz+.15*clouds(uv*.4);
  float sh=shade(vP,N,6.);
  float along=exp(-.0015*dot(vP.xz-vec2(16.,3.),vP.xz-vec2(16.,3.)));
  float occlusion=.06+.94*smoothstep(.3,10.,length(vec2(max(0.,vP.x-25.),vP.z)));
  vec3 color=vec3(.061,.068,.056)*weave*(.39+.91*max(0.,dot(N,uLight))+.57*gloss);
  color*=occlusion*(.32+.68*sh)*(.29+.71*along)*smoothstep(-.1,1.34,vP.y-floorY);
  writeFilm(color);
}
`

const seam = /* glsl */ `
varying vec2 vUv;
void main(){
  float x=(vP.x-${STATIONS[0].toFixed(5)})/${PITCH.toFixed(5)};
  int i=int(clamp(floor(x+.5),0.,4.));
  float along=abs(x-float(i));
  float here=uOn[i];
  float glow=smoothstep(0.,.11,here)*(1.-smoothstep(.4,.51,along));
  float complete=uOn[0]*uOn[1]*uOn[2]*uOn[3]*uOn[4];
  float side=abs(vUv.y-.5)*2.;
  float hot=max(glow*min(here,1.),complete);
  float core=1.-smoothstep(.029,.062+fwidth(side),side);
  float soft=exp(-side*3.75);
  float gap=1.-smoothstep(.37,.4,along);
  float guide=smoothstep(1.2,1.8,uStage)*mix(.77,.062,gap);
  float block=(uBlock>0.?1.-here:0.)*gap*uBlock;
  vec3 gold=mix(vec3(1.,.53,.125),vec3(1.,.91,.61),.78*core);
  float alpha=(core*guide+(soft*.51+core)*hot+block*(core*.023+soft*.095))*(1.-smoothstep(.15,.58,uTurn));
  gl_FragColor=vec4(gold,alpha);
}
`
export const fragments = {
  cutter: common + cutter,
  metal: common + metal,
  bench: common + bench,
  backboard: common + backboard,
  fabric: common + fabric,
  seam: common + seam,
}

/** Circle of confusion in alpha. The lens leaves the mechanism itself sharp. */
export const lens = /* glsl */ `
uniform sampler2D uImage;
uniform vec2 uPixel,uCrop;
uniform float uStage, uTall;
varying vec2 vUv;
void main(){
  vec2 uv=vUv*uCrop;
  vec4 sample0=texture2D(uImage,uv);
  float blur=smoothstep(.29,.71,sample0.w);
  vec3 col=sample0.rgb;
  if(blur>.014){
    float weight=1.;
    mat2 spin=mat2(-.737,.676,-.676,-.737);
    vec2 v=vec2(blur*11.,0.);
    for(int i=0;i<14;i++){
      vec4 t=texture2D(uImage,min(uv+v*uPixel*sqrt((float(i)+.5)/14.)*uCrop,uCrop-.5*uPixel));
      float k=smoothstep(.11,.4,t.a);
      col+=t.rgb*k;
      weight+=k;
      v=spin*v;
    }
    col/=weight;
  }
  vec2 v=(vUv-vec2(mix(.66,.5,uTall),.51))*vec2(1.25,1.45);
  float f=1.-.69*smoothstep(.34,1.05,length(v));
  float g=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(col*f+(g-.5)/188.,1.);
}
`
