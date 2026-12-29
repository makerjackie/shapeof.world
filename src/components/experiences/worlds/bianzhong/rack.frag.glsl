precision highp sampler3D;
uniform sampler3D stone;
uniform sampler2D depthMap;
uniform sampler2D inlayMap;
uniform sampler2D lacquerMap;
uniform sampler2D sunDepth;
uniform vec4 lamps[10];
uniform vec3 lower[10];
uniform vec3 eye;
uniform float clock, closeUp, walking;
varying vec3 pos, world, norm, shadePos, chime;
varying vec4 brush;
varying vec2 atlas;

const vec3 key=vec3(-.696,.562,.441);
const vec3 ember=vec3(1.,.363,.097);
const vec3 sun=vec3(1.,.81,.557);
const vec3 sky=vec3(.86,.91,1.);
float sat(float v){ return clamp(v,0.,1.); }
float light(vec3 a,vec3 b,float n){ return exp2(n*(min(1.,dot(a,b))-1.)); }
vec3 finishColor(vec3 l){
  l=max(l-.001,0.);
  return pow(l*(1.+l*.083)/(.955+l),vec3(.475));
}
float compareShadow(vec2 d,float bias){
  return step(shadePos.z-bias,texture2D(sunDepth,shadePos.xy+d/2048.).r);
}
float castShadow(float cosine){
  if(min(shadePos.x,shadePos.y)<=.001 || max(shadePos.x,shadePos.y)>=.999)return .4;
  float b=.00034+.00039*(1.-cosine);
  return .2*(compareShadow(vec2(0),b)+compareShadow(vec2(.44,1.14),b)
    +compareShadow(vec2(1.14,-.44),b)+compareShadow(vec2(-.44,-1.14),b)
    +compareShadow(vec2(-1.14,.44),b));
}

float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 lampsNear(vec3 n,vec3 r){
  vec3 lit=vec3(0.);
  for(int i=0;i<10;i++){
    vec3 d=lamps[i].xyz-world;
    float s=lamps[i].w;
    float atten=s*s/(.045+dot(d,d));
    vec3 l=normalize(d);
    lit+=ember*(.12*sat(dot(n,l))+.78*light(r,l,44.))*atten;
  }
  return lit;
}

// Oblique bands of dusk light and long blurred glints of the oil dishes.
// Shadow map and board coordinates are in the same space as the rack.
vec3 floorboards(vec3 n,vec3 v,float shadow){
  float board=floor(world.z*3.357);
  float joint=abs(fract(world.z*3.357)-.5);
  float join=abs(fract(world.x*.197+hash(vec2(board,1.)))-.5);
  float slot=smoothstep(.456,.5,joint)+.68*smoothstep(.498,.501,join);
  vec3 q=vec3(world.x,board,world.z);
  vec4 rings=texture(stone,q*vec3(.0066,.072,.115));
  vec4 grain=texture(stone,q*vec3(.032,.02,1.43)+rings.xyz*.045,-.66);
  float knot=sin(41.*rings.y+12.*grain.r);
  float textureL=.24+.54*grain.y+.54*rings.r+.21*grain.g+.073*knot;
  float sheen=.64+.61*rings.a+.31*grain.y;
  float edge=1.-.49*slot;
  float pool=exp(-.072*dot(world.xz,world.xz));
  float cover=min(length(vec2(max(0.,abs(world.x)-3.58),world.z)),
    length(vec2(world.x+3.37,world.z-clamp(world.z,0.,3.016))));
  float shade=(.19+.81*smoothstep(.163,.617,cover))*(.56+.44*smoothstep(.1,1.62,cover));
  float sunbar=world.z+world.x*.411;
  float streak=.33+.67*smoothstep(.1,.67,abs(sin(sunbar*4.21)));
  vec3 wood=vec3(.053,.017,.006)*textureL;
  float wash=mix(.29,1.,shadow);
  vec3 color=wood*(.176+pool*wash*(1.1+2.67*streak*exp(-.42*abs(sunbar-1.))));
  vec3 r=reflect(-v,n);
  color+=vec3(.099,.043,.018)*(.26*pool+light(r,vec3(-.41,.32,-.856),14.))*wash*sheen;
  // Smudged reflection of both rails in worn boards.
  vec3 echo=world-world.z*r/min(-.001,r.z);
  float beam=1.-smoothstep(.018,.22,abs(echo.y-1.25+.07*knot));
  float side=1.-smoothstep(3.35,3.88,abs(echo.x));
  // Under the bass rail, break each reflected skirt at the grain.
  vec2 grainOffset=vec2(grain.y-.5,.38*knot+rings.z-.5)*vec2(.17,.091);
  float dim=0.;
  if(world.z>0. && echo.y>0. && echo.y<1.36){
    for(int i=0;i<10;i++){
      vec3 b=lower[i];
      vec2 local=(echo.xy+grainOffset-b.xy)/b.z;
      float width=.37-.13*local.y;
      float mask=(1.-smoothstep(width*.24,width+.17,abs(local.x)));
      dim=max(dim,mask*smoothstep(.0,.27,local.y)*(1.-smoothstep(.79,1.19,local.y)));
    }
  }
  color+=vec3(.034,.009,.002)*beam*side*(.6+grain.r)*sheen;
  color*=1.-(.23+.153*grain.r)*dim*side;
  float feet=min(length(world.xz-vec2(-3.37,2.94)),length(vec2(abs(world.x)-3.37,world.z)));
  float contact=.07+.93*smoothstep(.355,.594,feet);
  for(int i=0;i<10;i++){
    vec3 delta=lamps[i].xyz-world;
    float power=lamps[i].w;
    float damp=power*power/(.15+dot(delta,delta));
    float radius=length(delta.xz);
    contact*=.16+.84*smoothstep(.076,.263,radius/power);
    float streak=pow(max(.0,dot(normalize(r.xz),normalize(delta.xz))),174.);
    float glint=light(r,normalize(delta),28.);
    color+=ember*damp*textureL*(.043+streak*(.082+.875*glint)*sheen*(.12+1.47*grain.r));
  }
  color*=edge*shade*contact*(.28+.72*pool);
  return color;
}

vec3 screenLight(){
  vec2 b=abs(fract(atlas*vec2(24.,9.)+.5)-.5);
  float trim=smoothstep(.033,.121,b.x)*smoothstep(.024,.057,b.y);
  float ebb=.068+.76*pow(max(0.,1.-atlas.y),3.8);
  float focus=exp(-.167*abs(world.x+1.91));
  vec2 west=vec2(world.x-1.44,world.y-1.56);
  float sunset=exp(-.3*dot(west,west));
  float grid=.08+.92*trim;
  return vec3(.312,.089,.027)*ebb*grid*focus*(world.x< -6.?1.73:.61+1.09*sunset)*mix(1.,.226,closeUp);
}

// Each bay is painted separately, respecting the space between two pendants.
vec3 lacquer(){
  float band=step(world.y,1.65)*2.+step(.16,world.z);
  vec2 panel=vec2(atlas.x,(3.-band+atlas.y)*.25);
  vec3 pigment=texture2D(lacquerMap,panel,-.63).rgb;
  return pow(pigment,vec3(1.94))*vec3(.79,.81,.93);
}

void main(){
  float type=floor(brush.x+.5);
  // A high, distant view can look past the eaves. Only the back of the
  // hall is on the sightline to the bells in that case.
  float high=smoothstep(4.4,8.4,eye.y);
  if(type>21.5 && world.y>3.5 && world.z>-.9-2.37*high && world.x> -4.-1.168*high) discard;
  vec3 n=normalize(norm)*(gl_FrontFacing?1.:-1.);
  vec3 v=normalize(eye-world);
  float exposure=mix(1.4142,1.,closeUp);
  if(type>23.5 && type<24.5){
    gl_FragColor=vec4(finishColor(screenLight()*exposure),1.);
    return;
  }
  if(type>26.5){
    gl_FragColor=vec4(1.,.976-.41*atlas.y,.82-.61*atlas.y,1.);
    return;
  }
  float shadow=castShadow(sat(dot(n,key)));
  if(type>20.5 && type<21.5){
    gl_FragColor=vec4(finishColor(floorboards(n,v,shadow)*exposure),1.);
    return;
  }
  bool bell=type<7.5;
  bool cap=type>10.5 && type<11.5;
  bool board=type>9.5 && type<10.5;
  bool timber=type>21.5 && type<23.5;
  vec3 p=pos+vec3(chime.x*.32,0.,chime.x*.079);
  vec4 spot=texture(stone,p*.222,-.82);
  vec4 sand=texture(stone,p*1.34+spot.gba*.071,-.84);
  vec4 grit=texture(stone,p*7.11+sand.rgb*.031,-.93);
  float grain=.28*spot.x+.33*sand.r+.39*grit.y;
  float stain=smoothstep(.552,.702,.284*spot.w+.293*sand.g+.238*grit.y+.185*grit.b);
  float wear=brush.y;
  float h=.19, gold=0., crest=0.;
  float row=floor(chime.x+.5);
  if(type<.5 || cap || (type>2.5 && type<3.5) || type==13. || type==19.){
    vec2 uv=atlas;
    if(type>.5 && !cap) uv=vec2(fract(uv.y*3.),.011+.052*fract(uv.x*6.));
    if(cap) uv=vec2(fract(uv.x*1.9),.532+.13*uv.y);
    h=texture2D(depthMap,uv,-.36).r;
    vec2 radius=clamp(fwidth(uv)*.45,.00058,.005);
    float a=texture2D(depthMap,uv+vec2(radius.x,0.),-.36).r;
    float b=texture2D(depthMap,uv-vec2(radius.x,0.),-.36).r;
    float c=texture2D(depthMap,uv+vec2(0.,radius.y),-.36).r;
    float d=texture2D(depthMap,uv-vec2(0.,radius.y),-.36).r;
    vec2 delta=vec2(a-b,c-d);
    vec3 tangent=normalize(vec3(n.z,.00001,-n.x));
    n=normalize(n-1.82*(delta.x*tangent+delta.y*cross(tangent,n)));
    crest=clamp(h-(a+b+c+d)*.25,-.24,.24);
    wear=max(wear,.55*smoothstep(.335,.724,h+.65*crest));
    if(type<.5 && pos.z>0. && row>19. && row<53.){
      vec2 qr=(atlas-vec2(.45,.04))/vec2(.36,.768);
      vec3 wire=texture2D(inlayMap,qr,-.49).rgb;
      if(row==50. || atlas.y<.57) gold=wire.r;
    }
  }
  n=normalize(n+(.071+.189*stain)*(grit.rgb-.5)+.129*(sand.gba-.5));
  float occ=brush.z*clamp(.97+crest*2.42,.29,1.);
  float direct=max(dot(n,key),0.)*shadow*(.35+.65*brush.w);
  vec3 r=reflect(-v,n);
  float rough=clamp(.39+.19*stain+.21*(grit.y-.5)-.25*wear,.12,.78);
  float broad=1.-.67*smoothstep(3.46,6.31,length(world.xz));
  float top=1.-smoothstep(2.47,5.3,world.y);
  float pool=.48+.52*top*broad;
  vec3 lightroom=sky*(.058+.081*max(0.,n.y))+sun*(1.954*direct+.015);
  vec3 ambient=lampsNear(n,r);
  vec3 base=mix(vec3(.032,.023,.017),vec3(.15,.104,.049),sat(.16+wear+grain-.5));
  base=mix(base,vec3(.026,.092,.075),stain*.91);
  if(board)base=lacquer();
  if(type==16. || type==23.)base=vec3(.251,.021,.004);
  if(type==22. || type==14.)base=vec3(.055,.014,.004);
  if(type==12. || type==18.)base*=vec3(1.76,1.37,1.14);
  if(timber || board) {
    vec3 axis=type==23.?vec3(.92,.028,.92):vec3(.046,.87,.92);
    float rings=texture(stone,pos*axis+.056*spot.gbr).r;
    base*=.45+.94*rings;
  }
  base*=max(.21,.36+1.26*grain+.112*grit.g-.082*spot.x);
  vec3 color=base*lightroom*occ;
  float bright=light(r,key,5./(rough*rough));
  float strip=light(normalize(vec3(r.x,.47*r.y,r.z)),normalize(vec3(-.771,.249,.587)),18./rough);
  vec3 windowLight=sun*(bright*1.19+strip*2.91)*(.08+.92*shadow);
  windowLight+=sky*(light(r,vec3(-.31,.792,.524),8.1/rough)*.39+.025);
  windowLight+=ember*light(r,vec3(.76,.18,-.622),11./rough)*.58;
  float metal=timber?.038 : board || type==16. || type==14. ? .108:.64;
  float reflectivity=metal*occ*(.37+.91*wear+.49*grain)*(1.-.71*stain);
  color+=windowLight*reflectivity*vec3(.89,.73,.53);
  color+=ambient*(.31*occ+reflectivity)*(.35+direct);
  color+=sun*.075*pow(wear,2.)*(.58+grain);
  color*=pool;
  if(timber){
    color*=.12+.27*top+.24*broad;
    color*=.64+.36*smoothstep(.06,.57,world.y);
  }
  if(type==26.) {
    // Flame light picks out the oil dish and the worn rings on its stem.
    color*=.26;
    color+=vec3(.148,.069,.022)*pow(wear,2.);
    color+=vec3(.36,.151,.052)*sat(dot(n,vec3(.12,.982,-.046)))*wear;
    color+=vec3(.76,.364,.1)*pow(sat(atlas.y),8.)*wear;
    color+=vec3(.117,.053,.015)*pow(1.-sat(dot(n,v)),3.);
  }
  if(type==18. || (type==17. && pos.y>.235 && pos.y<=1. && abs(pos.x)<.3)) {
    // Warm bounce at the six supports, strongest on the planes of the
    // cheeks and fingers directly beneath the beam. The eye sockets and
    // the mouth are separate recessed surfaces.
    float lightSide=sat(dot(n,normalize(vec3(.45,.08,.92))));
    float facing=sat(dot(n,v));
    float upturned=type==18. ? 1. : .56*smoothstep(.24,.732,pos.y);
    vec3 bounce=vec3(1.,.678,.348)*(.032+.219*lightSide*lightSide+.053*facing);
    float copper=(.35+.9*grain)*(.38+wear);
    color+=bounce*upturned*(.118+.882*occ)*copper*(1.-.82*stain);
    color+=vec3(.135,.108,.068)*wear*pow(facing,3.)*occ;
    color+=sun*.53*light(r,normalize(vec3(.63,.36,.756)),8.5)*copper*occ*upturned;
  }
  if(type==20.)color*=.21;
  if(bell) {
    float depth=world.z*.38+abs(world.x)*.016;
    float amount=1.-.31*sat(depth);
    color*=amount*(type==1. ? .216 : 1.);
    color=mix(color,vec3(1.14,.693,.216)*(.79+.77*direct),sat(gold*1.46));
    float t=max(0.,clock-chime.y);
    float heat=abs(chime.z)*exp(-t*(8.1-2.36*closeUp-2.34*walking));
    float accent=light(n,normalize(vec3(.14,.31,.93)),3.8);
    // The reflected light is strongest at the actual antinode that was struck.
    vec3 origin=chime.z<.0 ? vec3(.244,.201,.187) : vec3(0.,.245,.287);
    float dist=length(pos-origin);
    vec3 grazing=normalize(vec3(-.48+.55*sign(-chime.z),.22,.747));
    float sheen=light(n,grazing,7.3)+.55*light(r,grazing,6.);
    float local=(.34+.66*occ)*(.25+1.13*wear+.49*grain);
    float wide=(.146+1.5*accent+.76*direct+wear)*(.31+.86*local);
    float near=(.21*accent+.74*sheen+.42*direct+.16*wear)*local;
    if(max(walking,high)>.0) {
      // A moving graze across the actual relief. On the short return,
      // the normal of the decorated face points along X instead of Z.
      bool shortArm=row<6.5 || (row>19.5 && row<30.5) || (row>52.5 && row<55.5);
      vec3 lamp=shortArm ? vec3(.763,.419,.492) : vec3(-.492,.419,.763);
      float sweep=light(n,lamp,4.3)+light(r,lamp,6.)*.87;
      float cut=(.21+.84*occ)*(1.-.52*stain)*(.56+wear+grain*.5);
      float pool=(.132+1.45*sweep+.338*wear+.412*sat(dot(n,v)))*cut;
      wide=mix(wide,pool,walking);
      color+=vec3(1.,.557,.177)*heat*walking*2.*exp(-8.*dist);
      color+=vec3(.995,.713,.414)*max(walking,high*.71)*cut*(.032+.176*sweep)*(shortArm?1.:.55);
    }
    color+=vec3(1.,.476,.121)*heat*mix(wide,near,closeUp);
    color+=vec3(1.,.624,.189)*heat*closeUp*(4.21*exp(-14.*dist)+1.38*exp(-71.*abs(dist-t*.55)))*(.53+.47*local);
    color+=vec3(.38,.154,.036)*heat*pow(1.-sat(dot(n,v)),2.);
  }
  if(!bell || row<48. || row>52.) color*=mix(1.,.137,closeUp);
  if(board || type==16.) color*=vec3(1.12,.89,.72);
  // The rafters recede into shadow. The light across the bronze falls
  // off towards the short arm, away from the opening in the woodwork.
  if(timber)color*=.23+.39*top+.125*spot.x;
  if(bell)color*=.84+.15*smoothstep(-2.,.3,world.x);
  gl_FragColor=vec4(finishColor(color*exposure),1.);
}

