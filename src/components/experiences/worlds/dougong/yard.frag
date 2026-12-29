varying vec4 ink;
varying vec3 local;
uniform float load;
uniform float pedestal;
uniform float roofLine;
uniform float wallSection;
#ifdef PAVING
uniform sampler2D court;
#endif

vec3 grain(vec3 p){
  vec2 q=p.yz-vec2(12.,-39.);
  float r=length(q)+3.*vNoise(q*.067)+6.*vNoise(vec2(p.x*.003,p.y*.014));
  vec3 span=fwidth(p);
  float cut=1.-smoothstep(.008,.12,span.x/max(.001,length(span)));
  float t=r*.691+vNoise(vec2(p.x*.01,r*.048));
  float ridges=pow(.5+.5*sin(t),4.)*(1.-smoothstep(1.12,4.05,fwidth(t)));
  float fibre=dot(q,vec2(.35,.91))+.55*r;
  vec4 slit=noiseAt(vec2(.037*p.x,.48*fibre));
  vec4 strip=noiseAt(vec2(.0081*p.x,.067*fibre));
  float gaps=smoothstep(.73,.99,slit.g)*strip.b;
  float g=.27*(strip.r-.5)+.29*(slit.b-.5)-.32*gaps-.19*ridges;
  float split=abs(dot(q,vec2(.854,.521))+.68*vNoise(q*.041));
  float slitWidth=clamp(fwidth(split),.66,4.);
  float shake=(1.-smoothstep(.0,slitWidth,split))*smoothstep(23.,59.,r)*step(q.y,0.);
  g+=cut*(.088-.27*ridges-.28*shake+.092*vNoise(q*.42));
  return vec3(1.)+g*vec3(.92,1.,1.16);
}
// Concentric rings expanding from the first contact with a paving slab.
float ripple(vec2 p,float t){
  vec2 id=floor(p);
  vec4 h=noiseAt(id);
  float a=fract(t+h.g);
  float radius=length(fract(p)-mix(vec2(.31),vec2(.69),h.rb));
  return sin((radius-a*.33)*155.)*exp(-sq(24.*(radius-a*.33)))*(1.-a)*h.a;
}
void main(){
  vec3 view=normalize(cameraPosition-P);
  vec3 n=normalize(N);
  if(dot(n,view)<0.)n=-n;
  float vis=shade(n);
  float fade=fadeAt(coverage);
  vec3 base=ink.rgb*ink.rgb;
  float material=ink.a;
  vec3 q=vec3((P.x-slide)*cos(turn)-P.z*sin(turn),P.y,P.z*cos(turn)+(P.x-slide)*sin(turn));
  if(pedestal>.5)q.y*=2690./postHeight;
  if(material>3.5&&material<4.5&&wallSection<.5)q.y+=postHeight-2690.;
  if(roofLine>.5 && q.z<mix(-1800.,-982.,rain))discard;
  vec2 plane=q.xz+q.y*vec2(.81,.66);
  vec4 fine=noiseAt(plane*.24);
  float patches=vNoise(plane*.0041)+.61*vNoise(plane*.013)+.2*vNoise(plane*.065);
  float pores=.46*(fine.g-.5)+.21*(fine.a-.5);
  float wear=.21*patches+.32*pores;
  float rough=.68;
  float ao=1.;
  float wet=0.,wave=0.,waterline=0.,shine=0.;
  if(material<1.5) {
    base*=grain(local)*(.942+.58*wear);
    rough=.54+.12*patches;
    float grain=atan(q.z,q.x)*190.;
    if(wallSection>.5 && q.x>1180. && q.y>0.) {
      // The side bays are beyond the depth map of the study joint.
      // Tuck them under the same soffit and darken the bearing edges.
      float underRoof=smoothstep(0.,420.,q.y)*(1.-smoothstep(287.,985.,q.z));
      float toSeat=min(min(abs(q.y-402.),abs(q.y-537.)),min(abs(q.y-795.),abs(q.y-905.)));
      toSeat=min(toSeat,min(abs(q.y-1162.),min(abs(q.y-1274.),abs(q.y-1394.))));
      float corner=1.-smoothstep(2.,58.,toSeat);
      float gallery=smoothstep(1180.,2240.,q.x)*smoothstep(0.,273.,q.y);
      vis*=mix(1.,.211*(1.-.62*underRoof),gallery);
      ao*=mix(1.,(.925-.37*underRoof)*(.39+.61*smoothstep(0.,1.,.54+.44*n.y+.24*n.z))*(1.-.53*corner),gallery);
    }
    if(pedestal>.5){
      float knots=vNoise(vec2(grain*.015,q.y*.002));
      float frame=smoothstep(237.,278.,abs(q.x));
      grain=mix(grain,q.y*.93+q.x*.017,frame);
      float ridge=sin(grain*.431+knots*4.);
      float longcut=vNoise(vec2(grain*.39,q.y*.009));
      float fadeRed=smoothstep(-.07,.43,patches+.53*longcut);
      vec3 old=mix(vec3(.411,.404,.426),vec3(.445,.351,.325),fadeRed*.7);
      base*=mix(vec3(1.),old,dusk);
      rough=mix(rough,.79,dusk);
      base*=.68+.25*vNoise(vec2(grain*.083,q.y*.004))+.107*ridge+.14*longcut;
      base*=1.-.21*(1.-smoothstep(-2624.,-2012.,q.y));
      ao*=.36+.64*smoothstep(0.,180.,-q.y);
      ao*=.63+.37*smoothstep(0.,89.,q.y+2690.);
    }
  } else if(material<2.5) {
    // Fired clay with a weathered, mottled skin.
    base*=.91+.35*patches+.52*pores;
    rough=.58+.24*patches;
    ao*=.65+.35*max(0.,n.y);
    wet=rain;
  } else if(material<3.5){
    base*=1.+wear;
    rough=.41;
  } else if(material<4.5){
    float seams=vNoise(plane*.09+vNoise(plane*.003)*1.63);
    float stratum=vNoise(vec2(q.x+q.z,q.y)*vec2(.024,.047));
    base*=.78+.51*patches+.57*pores+.23*seams+.29*stratum;
    n=normalize(n+vec3(.086*stratum,.093*pores,.079*seams));
    float pit=smoothstep(.41,.69,pores+.45*patches);
    base*=1.-.55*pit;
    base*=mix(.69,1.,smoothstep(-3040.,-2710.,q.y));
    ao*=.35+.65*smoothstep(0.,112.,abs(q.y+2690.)+max(0.,length(q.xz)-304.));
    rough=.81;
    ao*=.68+.32*smoothstep(0.,85.,q.y+3067.);
  } else if(material<5.5){
    base*=.96+.36*patches+.34*pores;
    ao*=.32+.68*smoothstep(0.,450.,q.y+2288.);
  } else {
    float under=max(abs(q.x),abs(q.z));
    float sidePost=abs(q.x-3655.*clamp(floor(q.x/3655.+.5),1.,6.));
    float jointDistance=min(under-550.,max(sidePost,abs(q.z))-472.);
    ao*=.12+.88*smoothstep(-22.,105.,jointDistance);
    ao*=.66+.34*smoothstep(330.,1273.,min(under,max(sidePost,abs(q.z))));
    ao*=.52+.48*smoothstep(-154.,865.,q.z+max(0.,abs(q.x)-336.));
    vec2 tile=q.xz/vec2(812.,1391.);
    tile.y+=floor(tile.x)*.5;
    tile+=.002*vec2(patches+pores,pores-.41*patches);
    vec2 joint=min(fract(tile),1.-fract(tile))*vec2(812.,1391.);
    float crack=min(joint.x,joint.y);
    float line=1.-smoothstep(9.,31.,fwidth(crack));
    float rim=(1.-smoothstep(1.,5.+min(10.,fwidth(crack)),crack+pores*6.))*line;
    float uneven=vNoise(floor(tile));
    base*=.936+.31*patches+.32*pores+.32*uneven-.5*rim;
    shine=1.-.86*rim;
    base*=1.+.19*exp(-sq((crack-12.)/7.));
    rough=.79;
    ao*=1.-.42*smoothstep(1790.,7450.,length(q.xz));
  }
  if(rain>.001){
    // Wind is constant. The limiting ray starts at the outermost tile,
    // and stain and splashes vary on two different spatial scales.
    float d=q.z-(rainEdge.x+WIND_X*(q.y-rainEdge.y));
    // Rain can splash back and wick up the rough lower courses.
    float onGround=rainEdge.x+WIND_X*(-3066.5-rainEdge.y);
    float splash=1.-smoothstep(54.,648.,onGround);
    if(material<5.5)d+=splash*(wallSection*332.*(1.-smoothstep(-185.,20.,q.z))+63.);
    float streak=vNoise(vec2((q.z+q.x)*.083,q.y*.002));
    float lip=d+patches*72.+(fine.r-.5)*31.+streak*65.;
    if(material>5.5)lip=d+patches*44.+(fine.r-.5)*23.+streak*15.;
    float damp=smoothstep(-98.,-11.,lip);
    float surface=smoothstep(-16.,25.,lip);
    float stain=.31*damp+.69*surface;
    if(material<5.5){
      // Capillary uptake at the foot. Variable height along the fibres
      // leaves a broad damp margin above the dark soaked core.
      float wick=splash*(1135.+304.*streak+102.*patches+76.*vNoise(plane*.030));
      float h=q.y+3066.5;
      float reach=1.-smoothstep(342.,985.,abs(q.z+47.));
      float water=1.-smoothstep(wick-132.,wick+24.,h);
      float seep=1.-smoothstep(wick-12.,wick+226.,h);
      stain=max(stain,reach*(.68*water+.32*seep)*splash);
      if(pedestal>.5&&q.y< -1170.)base*=1.-.062*stain;
    } else waterline=exp(-sq((lip+5.)/19.));
    wet=max(wet,rain*stain);
    base*=mix(vec3(1.),material>5.5?vec3(.105,.112,.122):vec3(.429,.372,.326),wet);
    rough=mix(rough,.234,wet);
    if(material>5.5){
      wave=ripple(q.xz*.004,clock*1.33)+ripple(q.zx*.0076+13.,clock*2.11);
      n=normalize(n+vec3(.015*patches+.005*pores+.105*wave,0.,.016*patches-.061*wave)*wet);
    } else {
      float seep=streak+vNoise(vec2((q.z+q.x)*.034,q.y*.005));
      float run=vNoise(vec2((q.x+q.z)*.151,q.y*.003));
      float rivulet=smoothstep(.17,.42,run+.083*patches)*smoothstep(.23,.75,surface);
      n=normalize(n+vec3(.05,-.084,.102)*rivulet);
      rough=mix(rough,.111,rivulet);
      base*=1.-.48*wet*seep;
      base+=vec3(.073,.071,.069)*wet*smoothstep(.37,.48,seep);
    }
  }
  // The window light map covers the working area. Outside it only
  // the overcast sky contributes to the far side of the court.
  if(material>5.5)vis=mix(vis,.52,smoothstep(2860.,4230.,-q.z));
  float sunny=vis*mix(daylight(P),1.,max(dusk,rain));
  if(pedestal>.5)sunny*=1.-dusk*smoothstep(-1630.,-590.,q.y);
  vec3 key=mix(vec3(1.39,1.352,1.32),vec3(2.,1.09,.5),dusk);
  key=mix(key,vec3(.884,.966,1.16),rain);
  vec3 h=normalize(view+sun);
  float ndl=max(0.,dot(n,sun));
  float sky=sat(.47+.36*n.y+.16*n.z);
  float gloss=pow(sat(dot(n,h)),mix(47.,7.,rough));
  vec3 fill=mix(vec3(.14,.125,.117),vec3(.30,.37,.47),sky);
  vec3 color=base*(ao*fill+key*sunny*ndl)+.129*gloss*key*(1.-rough)*sunny;
  if(pedestal>.5)color=mix(color,color*vec3(.807,.924,1.057)+vec3(.01,.01,.011),dusk);
  color*=1.-load*.39*exp(-abs(q.y)/180.);
  vec3 refl=reflect(-view,n);
  float reflected=pow(1.-sat(dot(n,view)),3.);
  float opening=smoothstep(-.5,1.,refl.x)+.4*smoothstep(.0,.8,refl.y);
  if(material<5.5)color+=vec3(.52,.65,.82)*wet*(.017+.032*reflected)*opening*ao;
  #ifdef PAVING
  if(material>5.5){
    vec2 sampleAt = gl_FragCoord.xy/viewport;
    sampleAt.y = 1.-sampleAt.y;
    // Mirror the actual post, return wall and sky. Break up long
    // reflections using stone undulations and the crowns of raindrops.
    vec2 warp = n.xz*vec2(.68,.97);
    vec3 image=texture2D(court,sampleAt+warp).rgb;
    vec3 back=image*image;
    float film=smoothstep(-.6,.44,.57*vNoise(q.xz*.0019)+.56*patches+.57*pores);
    float fleck=smoothstep(.16,.54,patches+.32*pores);
    float pool=shine*wet*(.036+.194*film+.208*reflected);
    vec3 dry=base*vec3(.933,.902,.891)*(.72+.28*sunny)*ao;
    color=mix(dry,color,wet*.67);
    color+=pool*back*(.51+.59*fleck+.44*reflected)*(.41+.59*ao);
    color+=vec3(.016,.026,.040)*wet*film;
    color=mix(color,vec3(.054,.078,.101),smoothstep(9000.,22000.,length(q.xz)));
    color*=1.-.34*waterline;
  }
  #endif
  color+=vec3(.32,.43,.59)*wave*wave*wet;
  color+=bearingLight(q,base,wear);
  color*=1.-wallSection*.037;
  // Diffuse return from the opening of the arcade.
  color+=rain*base*vec3(.173,.181,.196)*(1.-.57*wet)*ao*(1.-smoothstep(3.,6.,material));
  if(wallSection>.5){
    color*=1.-.374*smoothstep(4000.,11380.,-q.z);
    color+=vec3(.013,.016,.018)*smoothstep(4000.,11840.,-q.z);
  }
  if(material>3.5&&material<4.5)color*=.75;
  if(material>1.5&&material<2.5)color=mix(vec3(dot(color,vec3(.24,.68,.08))),color,.26);
  // The courtyard runs out into the unfocused garden on the far side of
  // the column. Keep the foreground stones and those against the wall.
  float exterior=max(smoothstep(-2250.,1860.,q.z),smoothstep(760.,3920.,q.x));
  float alpha=material>5.5?1.-smoothstep(18400.,43400.,length(q.xz))*exterior:1.;
  float air=rain*(1.-exp(-max(0.,q.x-1450.)*.000121));
  if(material>5.5)air*=.38+.62*smoothstep(.1,.87,ao);
  color=mix(color,vec3(.089,.117,.144),air*.87);
  float vignette=1.-.24*smoothstep(.24,.77,length(gl_FragCoord.xy/viewport-.5));
  gl_FragColor=vec4(printLight(color*vignette)+(hash(gl_FragCoord.xy)-.5)*.014,alpha*fade);
}
