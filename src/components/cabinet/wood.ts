import * as T from 'three'
import { common } from './material'

/** Shadow caster, painted in the plane of the window. */
export function bamboo() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = 'white'
  g.fillRect(0, 0, 1024, 1024)
  g.strokeStyle = g.fillStyle = '#120f0b'
  let seed = 11
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 19; i++) {
    g.save()
    g.translate(-72 + rand() * 140, 40 + rand() * 950)
    g.rotate(-0.91 + rand() * 1.34)
    const length = 96 + rand() * 302
    g.lineWidth = 2.1
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(length * 0.43, -10, length, 25)
    g.stroke()
    for (let j = 0; j < 9; j++) {
      g.save()
      const k = 0.22 + rand() * 0.78
      g.translate(k * length, 45 * k * k - 20 * k)
      g.rotate(j % 2 ? 0.54 + 0.84 * rand() : -0.82 + 0.91 * rand())
      const w = 30 + rand() * 82,
        r = 6 + rand() * 9
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(w * 0.41, -r, w, r * 2)
      g.quadraticCurveTo(w * 0.5, r * 0.95, 0, 0)
      g.fill()
      g.restore()
    }
    g.restore()
  }
  const t = new T.CanvasTexture(c)
  t.minFilter = T.LinearMipmapLinearFilter
  return t
}

export const wood =
  common +
  /* glsl */ `
uniform sampler2D uBamboo;
uniform float uHalf,uTop,uPresent[5];
uniform vec4 uStands[5];
float windowLight(){
  vec3 l=dir();
  vec2 p=vP.xy-l.xy*(vP.z/l.z);
  p.y=(p.y-uTop*.5)*min(1.,776./uTop);
  p.x*=min(1.48,500./uHalf);
  float beam=p.y+p.x*.68;
  float bar=min(abs(p.x-247.+.167*p.y),abs(p.x+467.+.167*p.y));
  float f=smoothstep(9.,44.,bar)*smoothstep(22.,58.,abs(beam+116.));
  f*=smoothstep(-432.,-204.,beam)*(1.-smoothstep(335.,625.,beam));
  vec2 uv=(p+vec2(1041.,465.))/1086.;
  float leaf=textureLod(uBamboo,uv,2.59).r;
  leaf=mix(1.,leaf,smoothstep(.0,.044,min(uv.x,min(uv.y,1.-uv.y))));
  return mix(.067+.933*f*(.087+.913*leaf),1.,uNight);
}
// Each opening is a rectangle in the cabinet maker's elevation.
// The distance to the four sides controls indirect light at seams and corners.
vec4 bay(){
  vec4 chosen=vec4(0.,0.,80.,50.);
  float nearest=1e6;
  for(int i=0;i<12;i++){
    vec4 box=uBox[i];
    vec2 a=abs(vP.xy-box.xy)-box.zw;
    float d=max(a.x,a.y);
    if(d<nearest){nearest=d;chosen=box;}
  }
  return vec4(chosen.zw-abs(vP.xy-chosen.xy),chosen.zw);
}
float cavity(vec3 n){
  if(vP.z>=-.6||abs(vP.x)>uHalf+.5||vP.y<55.5||vP.y>uTop+.5)return 1.;
  vec4 q=bay();
  float inside=smoothstep(1.,17.,-vP.z);
  float depth=sat(-vP.z/153.);
  float space=clamp(min(q.z,q.w)*.01,.5,1.38);
  vec2 gap=max(q.xy,0.)+abs(n.xy)*43.;
  float side=min(gap.x,gap.y);
  float occlusion=(1.-.79*exp(-side*.076))*(1.-.3*exp(-side*.018));
  occlusion*=1.-.68*exp(-max(0.,153.+vP.z+abs(n.z)*53.)*.091);
  float sky=mix(1.,.128+.104*space,pow(depth,.866));
  return mix(1.,occlusion*sky,inside);
}
float printAt(vec2 p,int j) {
  if(j==0)return min(length(p+vec2(.48,0.))-.56,rectangle(p-vec2(.52,0.),vec2(.58,.235),.045));
  if(j==1)return rectangle(p,vec2(1.12,.54),.14);
  if(j==2)return length(p)-.91;
  if(j==3)return length(p)-.72;
  if(j==4)return length(p)-.52;
  if(j==5)return abs(length(p*vec2(.84,1.05))-.858)-.178;
  if(j==6)return min(rectangle(p,vec2(1.05,.66),.25),length(p-vec2(.88,.12))-.33);
  if(j==7)return min(length(p+vec2(.52,-.18))-.53,length(p-vec2(.46,-.12))-.7);
  if(j==8)return min(rectangle(p,vec2(.79,.71),.15),length(p-vec2(.44,-.71))-.24);
  if(j==9)return length(p)-.895-.092*cos(6.*atan(p.y,p.x));
  if(j==10)return rectangle(p,vec2(1.08,.51),.51);
  return length(p*vec2(1.,.812))-.72;
}
float dust(){
  for(int i=0;i<12;i++){
    vec4 box=uBox[i];
    if(i<5&&uPresent[i]>.5)continue;
    if(abs(vP.y-box.y+box.w)>1.8 || abs(vP.x-box.x)>box.z)continue;
    vec2 p=spin(vec2(vP.x-box.x,vP.z+65.),.101+.31*sin(float(i)*7.92));
    float size=min(.601*box.z,49.);
    float d=printAt(p/size,i)*size+(grain(p*.28)-.5)*1.15;
    float speck=hash(floor(gl_FragCoord.xy));
    float trail=.54+.46*sin(.068*p.x+float(i)*32.+1.84*clouds(p*.091));
    float outer=smoothstep(-.77,1.9,d);
    float wisps=clouds(p*.126);
    float fine=grain(p*1.7);
    float mist=.035+.125*exp(-abs(d)*.213)*(.57+trail);
    mist*=.26+wisps*.63+.37*fine+.44*speck;
    float pin=smoothstep(.96,1.,speck)*(.118+.15*fine);
    return (mist+pin)*outer*smoothstep(4.,36.,-vP.z)*(.37+wisps*.93);
  }
  return 0.;
}
vec3 boards(vec3 p,float kind,out float rough,out float bump){
  // Radial latewood, axial streaks and vessels use the same coordinates all the way through each board.
  bool face=kind==5.;
  float id=vWear;
  if(kind==2.||kind==4.)p=p.yxz;
  if(kind==3.)p=p.zyx;
  if(kind==11.){id=fract(floor((vP.z+355.)/224.)*.635);p=p.xzy;}
  p+=vec3(317.,103.,67.)*id;
  vec2 offset=p.yz-vec2(118.+86.*id,25.+112.*id);
  float warp=clouds(p.xy*vec2(.007,.017)+p.z*.002)-.5;
  float curl=clouds(p.xz*vec2(.012,.023)-p.y*.007)-.5;
  if(face) {
    warp+=.592*(clouds(p.xy*.018+24.)-.5);
    curl+=.48*(clouds(p.xy*.022)-.5);
  }
  // A board has one pith, even where it runs the length of the cabinet.
  offset+=vec2(warp,curl)*(face?38.:9.7);
  float r=length(offset);
  float phase=r*.259+warp*.622+curl*.34;
  float roughness=grain(vec2(p.x*.088,phase*4.67));
  float ray=grain(vec2(p.x*.012,phase*.765));
  float band=.5+.5*sin(phase*6.28318+roughness*1.86);
  float late=pow(band,4.)*max(0.,1.-fwidth(r)*.51);
  float pore=grain(vec2(p.x*.173,phase*16.9));
  float spot=pow(smoothstep(.49,.986,pore),1.6);
  float fleck=grain(vec2(p.x*1.2,phase*8.9));
  float figure=sat(.45+.41*(ray-.5)+.57*(roughness-.5)+.34*warp+.31*curl-.24*late-.215*spot+.12*(fleck-.5)+.113*(id-.5));
  vec3 col=mix(vec3(.044,.0098,.0061),vec3(.289,.077,.027),pow(figure,1.53));
  if(face) col*=vec3(1.24,1.19,1.09);
  if(kind==4.) col*=vec3(.632,.623,.68);
  if(kind==6.) col*=vec3(.36,.325,.375);
  if(kind==11.) {
    float line=mod(vP.z+355.,224.);
    col*=vec3(1.15,1.47,1.42)*(.3+.7*smoothstep(0.,1.1,min(line,224.-line)));
  }
  float worn=sat((dot(abs(normalize(vN)),vec3(1.))-1.)*1.82);
  if(kind>=10.) worn=0.;
  col=mix(col,vec3(.385,.137,.051),worn*(.145+.41*roughness));
  rough=.353+.106*roughness-.135*worn+.044*spot;
  bump=.045*(roughness-spot-.24*late)+.012*(fleck-.5);
  return col;
}
void main(){
  float k=floor(vKind+.5);
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP),L=dir();
  bool table=k==11.,wall=k==12.,metal=k==7.||k==8.;
  float rough,bump;
  vec3 tint=boards(vP,k,rough,bump);
  float film=0.;
  if(metal){
    vec2 uv=vP.xy+.27*vP.z;
    float speck=grain(uv*1.84);
    float oxide=smoothstep(.22,.81,.8*clouds(uv*.15)+.2*speck);
    tint=mix(vec3(.103,.046,.012),vec3(.638,.397,.126),oxide)*(k==8.?.66:1.);
    rough=.27+.19*(1.-oxide);
    bump=.027*speck;
  }
  if(wall){
    float chalk=clouds(vP.xy*.013);
    tint=mix(vec3(.338,.27,.196),vec3(.434,.382,.296),chalk);
    rough=.83;
    bump=.105*(grain(vP.xy*.61)-.5);
  }
  if(k==9.)tint=vec3(.016,.008,.004);
  if(k==1.&&N.y>.75&&vP.z< -4.&&vP.y<uTop-.1)film=dust();
  N=normalBump(vP,N,bump);
  vec3 R=reflect(-V,N);
  float ao=wall||table ? 1. : cavity(N);
  if(table) {
    vec2 a=abs(vP.xz+vec2(0.,82.))-vec2(uHalf+10.,82.);
    float d=length(max(a,0.));
    ao=(.24+.76*smoothstep(-22.,104.,max(a.x,a.y)))*(.64+.36*smoothstep(0.,247.,d));
    float f=length(max(vec2(abs(abs(vP.x)-uHalf+50.)-15.,abs(vP.z+19.)-16.),0.));
    ao*=1.-.89*exp(-f*.18);
  }
  float contact=1.;
  if(k==1.&&N.y>.79)for(int i=0;i<4;i++){
    vec4 stand=uStands[i];
    if(uPresent[i]<.5||abs(vP.y-stand.y)>1.2)continue;
    float gap=length((vP.xz-stand.xz)*vec2(1.,2.326))-stand.w+3.;
    contact*=1.-.89*exp(-max(0.,gap)*.12);
  }
  float lit=shadow(N);
  float wallBounce=mix(1.,.35,uNight);
  if(wall) {
    float fall=smoothstep(-568.,-268.,vP.x)*(1.-smoothstep(uTop,uTop+216.,vP.y));
    ao*=mix(1.1,.41,fall)*wallBounce;
  }
  float inside=wall||table?1.:mix(1.,.524,smoothstep(.0,155.,-vP.z));
  float light=lit*windowLight()*radiance()*inside;
  float diffuse=max(dot(N,L),0.);
  vec3 key=hue()*mix(3.61,3.08,uNight)*light*diffuse;
  vec3 bounce=mix(vec3(.211,.252,.286),vec3(.116,.134,.181),uNight);
  bounce*=ao*(1.+.27*N.y-.14*N.x);
  vec3 env=room(R,rough);
  float ndv=sat(dot(N,V));
  float gloss=pow(sat(dot(R,L)),min(440.,2./pow(rough,4.)));
  vec3 c=(tint*(key+bounce));
  float f=.026+.77*pow(1.-ndv,5.);
  c+=env*f*ao*mix(.24,1.,sat(1.+vP.z/110.))*(wall?.055:.66);
  c+=gloss*light*hue()*.43;
  // Gloss on a plane cannot be constant: intersect the reflected ray with
  // the lit panes. Slight rub marks broaden the reflection on the rails.
  if(!table&&!wall&&!metal&&R.z>.05){
    vec2 hit=vP.xy+(R.xy/R.z)*(1090.-vP.z);
    hit.x+=uHalf*1.41;
    hit.y-=uTop*.47;
    float w=max(8.,rough*rough*813.);
    float sky=1.-smoothstep(-w,w,rectangle(hit,vec2(213.,uTop*.67),12.));
    float divider=smoothstep(10.,w*.91,abs(hit.x-25.));
    float hot=exp(-sq((hit.x+94.)/(29.+w)));
    float window=sky*(.174+.391*divider+.41*hot);
    float mark=smoothstep(-32.,.0,vP.z);
    float sheen=(.037+.049*sq(1.-rough))*ao*mark;
    c+=vec3(1.,.893,.745)*window*sheen*(1.-.89*uNight);
  }
  if(table) {
    float soft=grain(vec2(vP.x*.012,vP.z*.76));
    float lamp=exp(-sq((vP.x+.7*uHalf+soft*61.)/170.));
    float ray=exp(-sq((vP.x+uHalf*.71+soft*46.+vP.z*.25)/189.));
    float stroke=grain(vec2(vP.x*.007,vP.z*.36));
    c+=hue()*ray*ao*(.08+.14*stroke)*(.113+light)*(.91-.6*uNight);
    c+=vec3(.453,.242,.128)*lamp*ao*(.035+.47*uNight);
  }
  if(metal)c=tint*(env*(.45+.72*ao)+key*.22+bounce*.46+gloss*light*hue()*2.2);
  c=mix(c,vec3(.55,.46,.357)*(key*.76+bounce*1.68+.14*sqrt(ao)),min(.94,film));
  gl_FragColor=vec4(grade(c*contact)+(hash(gl_FragCoord.xy)-.5)/290.,1.);
}
`
