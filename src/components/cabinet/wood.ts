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

// A second pattern on the window paper. The branch and the bird cast
// one shadow. It comes into the pool of light only on a full shelf.
export function perch() {
  const paper = document.createElement('canvas')
  paper.width = paper.height = 384
  const g = paper.getContext('2d')!
  g.scale(1.5, 1.5)
  g.fillStyle = 'white'
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = g.strokeStyle = 'black'
  g.lineCap = 'round'
  const draw = (d: string, line = 0) => {
    if (line) {
      g.lineWidth = line
      g.stroke(new Path2D(d))
    } else g.fill(new Path2D(d))
  }
  // The twig flexes where the weight rests.
  draw('M-4 228 Q49 178 118 166 Q172 155 227 171 Q170 150 115 161 Q55 170 -4 211Z')
  draw('M34 191 Q63 161 60 91 M36 190 Q88 176 129 204', 2.3)
  draw('M156 162 Q188 150 197 130 M68 179Q100 196 151 195', 1.65)
  const leaf = new Path2D('M0 0Q5 -16 54 -4Q20 -3 8 1Q2 3 0 0Z')
  for (const [x, y, angle, scale] of [
    [59, 135, -2.58, 1],
    [58, 143, -1.02, 0.96],
    [61, 98, -1.05, 0.86],
    [62, 114, -2.15, 1.23],
    [28, 199, 0.32, 1.17],
    [84, 189, 0.77, 1.03],
    [129, 204, 0.51, 0.94],
    [149, 195, -0.2, 0.75],
    [194, 136, 0.14, 0.86],
    [193, 138, -1.32, 0.73],
    [4, 80, -0.54, 1.08],
    [26, 61, -0.18, 1.16],
    [202, 229, -0.91, 1.2],
    [243, 187, -1.56, 0.96],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.scale(scale, scale)
    g.fill(leaf)
    g.restore()
  }
  // Tucked wings, cheek, short bill, tail feathers, then the toes.
  draw(
    'M99 141Q101 123 114 118C134 107 140 98 141 93C146 77 171 74 177 95L193 100L177 104Q179 112 169 122C168 146 148 156 127 155L115 154L79 180L74 178L95 159L75 171L72 169Z',
  )
  draw('M122 149L118 155L123 161L114 165M125 161L131 162M144 150L139 156L143 160L135 163M143 160L150 161', 2.7)
  const t = new T.CanvasTexture(paper)
  t.minFilter = T.LinearMipmapLinearFilter
  return t
}

export const wood =
  common +
  /* glsl */ `
centroid varying vec3 vBoardN;
uniform sampler2D uBamboo,uTraces,uPerch;
uniform vec2 uMoon,uCup;
uniform vec3 uPen;
uniform float uHalf,uTop,uPresent[12],uMaple,uFull;
uniform vec4 uTrace[12],uStands[12];
float windowLight(){
  vec3 l=dir();
  vec2 p=vP.xy-l.xy*(vP.z/l.z);
  p.y=(p.y-uTop*.5)*min(1.,776./uTop);
  p.x*=min(1.48,500./uHalf);
  float late=smoothstep(.12,.83,uWarm)*(1.-uNight);
  p+=late*vec2(137.,-78.);
  float beam=p.y+p.x*mix(.68,.435,late);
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
    if(uPresent[i]>.5||uTrace[i].w>0.)continue;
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
    float pin=smoothstep(.955,1.,speck)*(.141+.18*fine);
    return (mist+pin)*outer*smoothstep(4.,36.,-vP.z)*(.37+wisps*.93);
  }
  return 0.;
}
// Scale is taken only from the physical dimensions. Drift is a small
// displacement of the penumbra towards the visible centre of the recess.
float covered(bool tray){
  for(int i=0;i<12;i++){
    vec4 box=uBox[i],size=uTrace[i];
    vec2 q;
    if(tray) {
      if(size.w==0.||abs(size.w-vRaw.y)>1.2||abs(vRaw.x-size.x)>box.z)continue;
      q=vRaw.xz-size.xy;
    }else{
      if(any(greaterThan(abs(vP.xy-box.xy),box.zw)))continue;
      vec2 drift=(cameraPosition.xy-box.xy)*(vP.z/cameraPosition.z);
      q=vP.xy-size.xy-.58*drift;
    }
    if(uPresent[i]>.5)return -1.;
    vec2 uv=q/size.z+.012*(vec2(noise(q*.13),noise(q*.18+15.))-.5);
    if(max(abs(uv.x),abs(uv.y))>.983)return 0.;
    vec2 at=(uv*vec2(.5,tray?.5:-.5)+.5+vec2(i%4,i/4))/vec2(4.,3.);
    float broad=textureLod(uTraces,at,3.03).r;
    float edge=textureLod(uTraces,at,1.43).r;
    return mix(edge,broad,.302);
  }
  return tray?-1.:0.;
}

vec3 boards(vec3 p,float kind,out float rough,out float bump){
  // The board frame stays in the stock, even as a door swings open.
  // One unit is 0.25 mm. x follows the fibres, yz cut across the log.
  float id=vWear<0.?fract((p.y-vWear)*.045108):vWear;
  vec3 n=normalize(vBoardN);
  if(kind==2.||kind==4.||kind==18.){p=p.yxz;n=n.yxz;}
  if(kind==3.){p=p.zyx;n=n.zyx;}
  if(kind==10.){
    vec2 q=p.xy-uMoon;
    vec2 axis=normalize(q);
    n.xy=vec2(dot(n.xy,vec2(-axis.y,axis.x)),dot(n.xy,axis));
    p.xy=vec2(atan(q.y,q.x)*174.,length(q));
  }
  if(kind==11.){id=fract(floor((p.z+355.)/224.)*.635);p=p.xzy;n=n.xzy;}
  bool panel=kind==5.||kind==18.;
  float end=smoothstep(.72,.98,abs(n.x));
  vec2 uv=p.yz;
  vec2 off=vec2(134.+73.*id,116.-71.*id);
  if(kind==3.)off=vec2(120.,-52.);
  if(kind==4.)off.x=p.y-169.;
  p.x+=id*159.;
  float ripple=clouds(vec2(p.x*.003,p.y*.011)+id*13.)-.5;
  float roll=clouds(vec2(p.x*.006,p.z*.021)+id*21.)-.5;
  uv+=vec2(roll,ripple)*(panel?8.1:4.7);
  vec2 radial=uv-off;
  float r=length(radial);
  float phase=r*.143+ripple*.54+roll*.23;
  float tissue=grain(vec2(p.x*.024,phase*4.25));
  float late=pow(.5+.5*sin(phase*6.28318+tissue*.52),3.)*max(0.,1.-fwidth(r)*.27);
  // Vessels must cross the end grain, and must never cross the face.
  float transverse=dot(uv,vec2(.961,.278));
  float longRay=grain(vec2(.008*p.x,transverse*.123));
  float ray=grain(vec2(.029*p.x,transverse*.686));
  float pore=grain(vec2(.156*p.x,transverse*2.38));
  float neck=grain(vec2(.168*p.x,transverse*1.12)+id*36.);
  float spot=smoothstep(.57,.94,pore)*smoothstep(.3,.88,neck);
  float fleck=grain(uv*1.66);
  float tone=.431+.209*(longRay-.5)+.18*(ray-.5)+.164*(tissue-.5)+.139*ripple+.102*roll-.118*late-.3*spot+.069*(id-.5);
  tone=mix(tone,.527+.13*(fleck-.5)-.262*late+.136*roll,end);
  vec3 col=mix(vec3(.015,.0065,.0038),vec3(.165,.07,.0325),sat(tone));
  bool pale=abs(vP.x)>uHalf+124.?uMaple<.5:uMaple>.5;
  if(pale&&kind!=11.)col=mix(vec3(.071,.028,.009),vec3(.359,.203,.084),sat(tone+.053));
  col*=1.-end*.22;
  if(panel)col*=vec3(1.14,1.11,1.09);
  if(kind==4.)col*=.81;
  if(kind==6.)col*=.54;
  if(kind==11.) {
    // At a grazing angle a pixel spans several seam widths. Filter the
    // join across that footprint without changing the integrated shade.
    float gap=mod(vP.z+467.,224.)-112.;
    float width=sqrt(.322+sq(fwidth(vP.z)*.436));
    col*=vec3(1.48,1.76,1.73)*(1.-(.344/width)*exp(-sq(gap/width)));
  }
  float worn=smoothstep(.092,.452,dot(abs(n),vec3(1.))-1.);
  col=mix(col,vec3(.36,.184,.081),worn*(.096+.382*ray));
  rough=.416+.106*ray-.211*worn+.076*spot;
  bump=.029*(ray-spot-.35*late)+.017*(pore-.5);
  return col;
}

void main(){
  float k=floor(vKind+.5);
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP),L=dir();
  bool table=k==11.,wall=k==12.,metal=k==7.||k==8.||k==65.;
  bool china=k>=66.,pencil=k>=61.&&k<66.;
  bool lining=k==16.||k==17.;
  float rough=.5,bump=0.;
  vec3 tint=vec3(0.);
  float film=0.;
  float trace=0.;
  if(metal){
    vec2 uv=vRaw.xy+.27*vRaw.z;
    float speck=grain(uv*1.84);
    float oxide=smoothstep(.165,.865,.725*clouds(uv*.077)+.19*speck+.085*grain(uv*.348));
    vec3 an=abs(normalize(vBoardN));
    float polished=smoothstep(.1,.451,an.x+an.y+an.z-1.);
    tint=mix(vec3(.108,.05,.018),vec3(.535,.326,.101),oxide)*(k==8.?.68:1.);
    tint=mix(tint,vec3(.671,.427,.176),polished*.382);
    rough=.275+.175*(1.-oxide)-.096*polished;
    bump=.021*(speck-.5);
  }else if(wall){
    float chalk=clouds(vP.xy*.013);
    tint=mix(vec3(.338,.27,.196),vec3(.434,.382,.296),chalk);
    rough=.83;
    bump=.105*(grain(vP.xy*.61)-.5);
  }else if(lining){
    vec2 q=vRaw.xy+vRaw.z*vec2(.34,.91);
    float pile=clouds(q*.041+3.);
    float weft=grain(q*vec2(.83,1.24));
    tint=mix(vec3(.008,.024,.022),vec3(.076,.162,.127),pile*.68+.23*weft);
    if(k==17.)tint=vec3(.355,.246,.098)*(.58+.52*weft);
    rough=.83;
    bump=.18*(weft-.5)+.48*(pile-.5);
  }else if(pencil){
    float flake=grain(vP.xz*vec2(.23,1.8));
    tint=vec3(.7,.299,.022);
    if(k==62.)tint=vec3(.78,.504,.267)*(.76+.46*flake);
    if(k==63.)tint=vec3(.036,.034,.033);
    if(k==64.)tint=vec3(.381,.128,.069);
    if(uMaple>.5){
      vec2 brush=spin(vP.xz-uPen.xy,uPen.z);
      float hair=grain(vec2(brush.x*.028,brush.y*1.67));
      if(k==61.)tint=vec3(.382,.146,.042)*(.746+.54*hair);
      if(k==62.)tint=mix(vec3(.741,.606,.422),vec3(.021,.013,.008),smoothstep(257.,291.,brush.x+(hair-.5)*26.));
      if(k==63.)tint=vec3(.014,.008,.007);
    }
    rough=k==61.?.307:.57;
    bump=.031*flake;
  }else if(china){
    float glaze=clouds((vP.xy+.23*vP.z)*.085);
    tint=k==66.?mix(vec3(.23,.381,.317),vec3(.45,.611,.503),glaze):k==67.?vec3(.22,.074,.009):vec3(.044,.099,.076);
    rough=k==67.?.085:.146+glaze*.091;
    bump=k==67.?0.:glaze*.086;
  }else{
    tint=boards(vRaw,k,rough,bump);
    if(k==4.)trace=covered(false);
    if(k==9.)tint=vec3(.016,.008,.004);
    if(k==1.&&N.y>.75&&vP.z< -4.&&vP.y<uTop-.1)film=dust()*.39;
  }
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
  if(k==1.&&N.y>.79)for(int i=0;i<12;i++){
    vec4 stand=uStands[i];
    if(uPresent[i]<.5||stand.w<=0.||abs(vP.y-stand.y)>1.2)continue;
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
  if(!table&&!wall&&!metal&&!pencil&&!china&&!lining&&R.z>.05){
    vec2 hit=vP.xy+(R.xy/R.z)*(1090.-vP.z);
    hit.x+=uHalf*1.41;
    hit.y-=uTop*.47;
    float w=max(8.,rough*rough*813.);
    float sky=1.-smoothstep(-w,w,rectangle(hit,vec2(213.,uTop*.67),12.));
    float divider=smoothstep(10.,w*.91,abs(hit.x-25.));
    float hot=exp(-sq((hit.x+94.)/(29.+w)));
    float window=sky*(.174+.391*divider+.41*hot);
    float mark=smoothstep(-32.,.0,vP.z);
    float sheen=(.026+.078*sq(1.-rough))*ao*mark;
    c+=vec3(1.,.893,.745)*window*sheen*(1.-.89*uNight);
  }
  if(k==1.&&vWear<0.&&vP.z> -8.){
    float edge=vP.y>uTop+21.?4.5:vP.y>uTop?8.:vP.y<56.?10.:6.;
    float d=vWear+16.;
    float width=max(.7,min(2.6,fwidth(d))*.61);
    float polish=exp(-sq((d-edge+1.69)/width))*.91/width;
    float line=exp(-sq((d+edge-1.34)/width))*.63/width;
    float glow=(.036+.084*light)*(.831+.255*grain(vP.xy*vec2(.03,.164)));
    c+=hue()*glow*max(0.,polish+line);
  }
  if(table) {
    float soft=grain(vec2(vP.x*.012,vP.z*.76));
    float lamp=exp(-sq((vP.x+.7*uHalf+soft*61.)/170.));
    float ray=exp(-sq((vP.x+uHalf*.71+soft*46.+vP.z*.25)/189.));
    float stroke=grain(vec2(vP.x*.007,vP.z*.36));
    c+=hue()*ray*ao*(.08+.14*stroke)*(.113+light)*(.91-.6*uNight);
    c+=vec3(.453,.242,.128)*lamp*ao*(.035+.47*uNight);
  }
  if(table){
    vec2 q=spin(vP.xz-uPen.xy,uPen.z);
    float d=distance(q,vec2(clamp(q.x,mix(-242.,-299.,uMaple),mix(181.,261.,uMaple)),0.));
    float cup=max(0.,length(vP.xz-uCup)-72.);
    contact*=(1.-.86*exp(-d*.102))*(1.-.315*exp(-d*.024))*(1.-.77*exp(-cup*.039))*(1.-.39*exp(-cup*.009));
    float reflection=exp(-abs(q.y-34.)*.047)*smoothstep(0.,27.,201.-abs(q.x));
    c+=vec3(.027,.01,.003)*reflection*(.31+light);
    c+=vec3(.12,.167,.128)*.136*exp(-length((vP.xz-uCup-vec2(12.,175.))*vec2(.57,.47))*.014);
  }
  if(pencil||china)c*=.29+.71*smoothstep(-3.,china?48.:14.,vP.y);
  if(metal)c=tint*(env*(.45+.72*ao)+key*.22+bounce*.46+gloss*light*hue()*2.2);
  if(k==4.) {
    vec3 sunBleach=mix(vec3(.065,.043,.029),vec3(.105,.076,.043),uMaple);
    // Exposed wood lightens over the years. Let the colour difference
    // survive the falloff inside an unlit cell, but keep the seams dark.
    float bed=.395+.605*smoothstep(.005,.133,ao);
    if(trace>=0.){
      vec3 woodColour=mix(tint+sunBleach,tint*.606,trace);
      vec3 fill=mix(vec3(.25,.222,.185),vec3(.226,.208,.202),uNight);
      c=woodColour*(key*.826+bounce+fill*bed);
    }else c=tint*(key+bounce+.034*bed);
  }
  if(lining){
    vec2 cloth=vRaw.xy+vRaw.z*vec2(.27,.94);
    float brush=clouds(cloth*vec2(.033,.019));
    float hair=grain(cloth*vec2(1.76,.61));
    float nap=.34+.66*pow(1.-abs(dot(V,N)),2.);
    float fuzz=smoothstep(.34,.73,brush-.16+.32*hair);
    c=tint*(key*.78+bounce+vec3(.146,.166,.163))*mix(.74,1.43,nap);
    c*=.49+.51*smoothstep(.009,.28,ao);
    c+=vec3(.018,.045,.043)*ao*nap*(.46+fuzz);
    if(k==16.&&vBoardN.y>.8){
      float stain=covered(true);
      if(stain>=0.) c=(c+vec3(.006,.018,.015))*mix(1.16,.29,stain);
    }
  }
  if(china) {
    float glaze=.078+.74*pow(1.-ndv,4.);
    float side=exp(-sq((R.x+.605)/.095))*smoothstep(.14,.84,R.z);
    c=(tint*(.72*key+bounce+.057)+env*glaze+gloss*light*hue()*.5+vec3(.22,.21,.18)*side)*(.15+.85*smoothstep(-8.,67.,vP.y));
    // The meniscus turns the reflected window into an arc. Its long
    // side is foreshortened by the very low angle of view into the cup.
    vec2 tea=(vP.xz-uCup)/146.;
    float rim=length(tea);
    if(k==67.) {
      vec2 pane=spin(tea-vec2(.442,-.308),.31);
      float frame=min(abs(pane.x),abs(pane.y));
      float sash=1.-smoothstep(-.05,.074,rectangle(pane,vec2(.253,.454),.042));
      float shine=sash*(.238+.762*smoothstep(.012,.044,frame));
      vec3 brew=mix(vec3(.17,.057,.01),vec3(.55,.196,.023),.7+.3*tea.x);
      c=brew*(.244+.34*light)*(.21+.79*smoothstep(.0,.68,1.-rim));
      c+=vec3(.23,.194,.17)*.167+vec3(.82,.865,.813)*shine*mix(.78,.063,uNight);
      c+=vec3(.674,.353,.127)*uNight*exp(-sq((tea.x+.04+tea.y*.46)/.17)-sq((tea.y+.38)/.55));
      c+=hue()*.195*smoothstep(.938,.996,rim);
    }else{
      float flash=exp(-sq((R.x+.518)/.287))*smoothstep(.14,.78,R.z);
      float stripe=exp(-sq((R.x+.477)/.042));
      c+=vec3(.41,.457,.51)*(.58-.42*uNight)*flash*(1.-stripe*.86)*smoothstep(51.,118.,vP.y);
      c+=vec3(.36,.248,.107)*exp(-sq((R.x+.27)/.26))*uNight*smoothstep(.14,.84,R.z);
      c*=.84+.16*smoothstep(124.,168.,vP.y);
    }
  }
  if(wall){
    // Cool dusk entering from the window, and a warm pool of light
    // near the lamp. The table and the case still occlude that light.
    vec2 q=(vP.xy-vec2(-uHalf*1.2,uTop*.67))/vec2(891.,718.);
    vec3 lamp=vec3(.289,.118,.043)*exp(-dot(q,q))*(.326+.674*(1.-smoothstep(-uHalf*1.52,-uHalf*.97,vP.x)));
    float blue=smoothstep(-uHalf-.7*uTop,uHalf+.42*uTop,vP.x);
    vec3 dark=mix(vec3(.014,.021,.037),vec3(.033,.061,.102),blue);
    dark*=.42+.68*smoothstep(18.,uTop*1.27,vP.y);
    c=mix(c*.885,lamp+dark*(.42+tint*1.61),uNight);
    if(uFull>.5){
      // The low sun (or moon) comes through a circular pane in the
      // screen. The wall is far enough away for a soft penumbra.
      bool upright=uTop>1200.;
      vec2 centre=upright?vec2(76.,1747.):mix(vec2(-886.,611.),vec2(869.,578.),uMaple);
      vec2 p=(vP.xy-centre)/(upright?116.:154.);
      p.x*=1.-2.*uMaple;
      float rr=length(p*vec2(.947,1.));
      vec2 coord=p*.415+.5;
      float bird=textureLod(uPerch,coord,1.27).r;
      float haze=exp(-sq(rr*.787));
      float light=(1.-smoothstep(.84,1.14,rr))*(.318+.682*bird);
      float dark=haze*(1.-bird);
      vec3 wash=mix(vec3(.986,.772,.492),vec3(.59,.809,1.14),uNight);
      c=mix(c,c*.39+vec3(.044,.034,.024),dark);
      c+=wash*(haze*.184+light*.947)*(.84-.41*uNight);
      c*=1.-.66*dark;
    }
  }
  if(abs(vP.x)>uHalf+124.&&!table&&!wall&&!china&&!pencil)c*=.72;
  c=mix(c,vec3(.55,.46,.357)*(key*.76+bounce*1.68+.14*sqrt(ao)),min(.94,film));
  // Store optical defocus in the unused alpha of the opaque photograph.
  float blur=wall?.61:china?.61:pencil?.087+.523*smoothstep(133.,379.,vP.z):table?.65*smoothstep(38.,365.,vP.z):0.;
  if(abs(vP.x)>uHalf+124.&&!table&&!wall&&!china&&!pencil)blur=.65;
  gl_FragColor=vec4(grade(c*contact)+(hash(gl_FragCoord.xy)-.5)/290.,1.-blur);
}
`
