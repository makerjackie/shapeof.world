varying vec4 ink;
varying vec3 local;
uniform float load;
uniform float pedestal;
uniform float roofLine;
uniform float wallSection;

vec3 grain(vec3 p){
  vec2 q=p.yz-vec2(12.,-39.);
  float r=length(q)+3.*vNoise(q*.067)+6.*vNoise(vec2(p.x*.003,p.y*.014));
  float t=r*.793+vNoise(vec2(p.x*.01,r*.048));
  float ridges=pow(.5+.5*sin(t),4.)*(1.-smoothstep(.63,3.1,fwidth(t)));
  float fibre=dot(q,vec2(.35,.91))+.55*r;
  vec4 slit=noiseAt(vec2(.037*p.x,.48*fibre));
  vec4 strip=noiseAt(vec2(.0081*p.x,.067*fibre));
  float gaps=smoothstep(.73,.99,slit.g)*strip.b;
  float g=.27*(strip.r-.5)+.29*(slit.b-.5)-.32*gaps-.19*ridges;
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
  float wet=0.,wave=0.;
  if(material<1.5) {
    base*=grain(local)*(.942+.58*wear);
    rough=.54+.12*patches;
    float grain=atan(q.z,q.x)*190.;
    if(pedestal>.5){
      float knots=vNoise(vec2(grain*.015,q.y*.002));
      float frame=smoothstep(237.,278.,abs(q.x));
      grain=mix(grain,q.y*.93+q.x*.017,frame);
      float ridge=sin(grain*.431+knots*4.);
      float longcut=vNoise(vec2(grain*.39,q.y*.009));
      base*=mix(vec3(1.),vec3(1.07,.445,.307),dusk);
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
    ao*=.34+.66*smoothstep(490.,693.,under);
    ao*=.52+.48*smoothstep(-154.,865.,q.z+max(0.,abs(q.x)-336.));
    vec2 tile=q.xz/vec2(812.,1391.);
    tile.y+=floor(tile.x)*.5;
    vec2 joint=min(fract(tile),1.-fract(tile))*vec2(812.,1391.);
    float crack=min(joint.x,joint.y);
    float rim=1.-smoothstep(1.,5.+min(10.,fwidth(crack)),crack+pores*6.);
    float uneven=vNoise(floor(tile));
    base*=.817+.29*patches+.32*pores+.27*uneven-.33*rim;
    base*=1.+.19*exp(-sq((crack-12.)/7.));
    rough=.79;
    ao*=1.-.42*smoothstep(1790.,7450.,length(q.xz));
  }
  if(rain>.001){
    // Wind is constant. The limiting ray starts at the outermost tile,
    // and stain and splashes vary on two different spatial scales.
    float d=q.z-(rainEdge.x+WIND_X*(q.y-rainEdge.y));
    // Rain can splash back and wick up the rough lower courses.
    float splash=(1.-smoothstep(186.,595.,rainEdge.x+WIND_X*(-3066.-rainEdge.y)));
    if(material<5.5)d+=splash*(wallSection*427.+141.);
    float streak=vNoise(vec2((q.z+q.x)*.083,q.y*.002));
    float lip=d+patches*199.+(fine.r-.5)*51.+streak*131.;
    float damp=smoothstep(-284.,-69.,lip);
    float surface=smoothstep(-36.,72.,lip);
    wet=max(wet,rain*(.35*damp+.65*surface));
    base*=mix(vec3(1.),vec3(.201,.193,.174),wet);
    rough=mix(rough,.215,wet);
    if(material>5.5){
      wave=ripple(q.xz*.004,clock*1.33)+ripple(q.zx*.0076+13.,clock*2.11);
      n=normalize(n+vec3(.026*patches+.015*pores+.12*wave,0.,.04*patches-.10*wave)*wet);
    } else {
      float seep=streak+vNoise(vec2((q.z+q.x)*.034,q.y*.005));
      float run=vNoise(vec2((q.x+q.z)*.151,q.y*.003));
      float rivulet=smoothstep(.17,.42,run+.083*patches)*smoothstep(.23,.75,surface);
      n=normalize(n+vec3(.05,-.084,.102)*rivulet);
      rough=mix(rough,.111,rivulet);
      base*=1.-.72*wet*seep;
      base+=vec3(.073,.071,.069)*wet*smoothstep(.37,.48,seep);
    }
  }
  // The window light map covers the working area. Outside it only
  // the overcast sky contributes to the far side of the court.
  if(material>5.5)vis=mix(vis,.52,smoothstep(2860.,4230.,-q.z));
  float sunny=vis*mix(daylight(P),1.,max(dusk,rain));
  if(pedestal>.5)sunny*=1.-dusk*smoothstep(-1260.,-410.,q.y);
  vec3 key=mix(vec3(1.39,1.352,1.32),vec3(2.,1.09,.5),dusk);
  key=mix(key,vec3(.884,.966,1.16),rain);
  vec3 h=normalize(view+sun);
  float ndl=max(0.,dot(n,sun));
  float sky=sat(.47+.36*n.y+.16*n.z);
  float gloss=pow(sat(dot(n,h)),mix(47.,7.,rough));
  vec3 fill=mix(vec3(.14,.125,.117),vec3(.30,.37,.47),sky);
  vec3 color=base*(ao*fill+key*sunny*ndl)+.129*gloss*key*(1.-rough)*sunny;
  color*=1.-load*.39*exp(-abs(q.y)/180.);
  vec3 refl=reflect(-view,n);
  float reflected=pow(1.-sat(dot(n,view)),3.);
  float opening=smoothstep(-.5,1.,refl.x)+.4*smoothstep(.0,.8,refl.y);
  color+=vec3(.52,.65,.82)*wet*(.017+(material>5.5?.44:.032)*reflected)*opening*ao;
  if(material>5.5){
    float pool=smoothstep(-.62,.52,vNoise(q.xz*.0014)+.18*patches);
    float shaft=smoothstep(60.,2796.,q.z+patches*200.)*exp(-sq((q.z-2063.)/2464.));
    color+=vec3(.107,.128,.151)*pool*shaft*wet;
    float reflection=clamp(1.-abs(q.x+201.+patches*482.+pores*300.)/340.,0.,1.)*wet;
    float spread=smoothstep(-280.,220.,q.z)*exp(-sq((q.z-98.)/1770.));
    color*=1.-.59*reflection*spread;
    color+=vec3(.025,.035,.047)*smoothstep(-.04,.56,patches)*wet;
    color=mix(color,vec3(.034,.056,.067),smoothstep(5700.,15210.,length(q.xz))*smoothstep(-1600.,980.,q.z));
  }
  color+=vec3(.32,.43,.59)*wave*wave*wet;
  color*=1.-wallSection*.23;
  if(wallSection>.5){
    color*=1.-.374*smoothstep(4000.,11380.,-q.z);
    color+=vec3(.013,.016,.018)*smoothstep(4000.,11840.,-q.z);
  }
  if(material>3.5&&material<4.5)color*=.75;
  // The courtyard runs out into the unfocused garden on the far side of
  // the column. Keep the foreground stones and those against the wall.
  float exterior=max(smoothstep(-2250.,1860.,q.z),smoothstep(760.,3920.,q.x));
  float alpha=material>5.5?1.-smoothstep(4840.,20830.,length(q.xz))*exterior:1.;
  float vignette=1.-.24*smoothstep(.24,.77,length(gl_FragCoord.xy/viewport-.5));
  gl_FragColor=vec4(printLight(color*vignette)+(hash(gl_FragCoord.xy)-.5)*.014,alpha*fade);
}
