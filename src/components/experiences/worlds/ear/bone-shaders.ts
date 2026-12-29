export const boneVertex = /* glsl */ `
attribute vec4 illumination;
varying vec4 lighting;
varying vec3 p,n,q;
void main(){
 p=(modelMatrix*vec4(position,1.)).xyz;
 q=position;
 n=mat3(modelMatrix)*normal;
 lighting=illumination;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

export const ossicleSkin = /* glsl */ `
varying vec4 lighting;
varying vec3 p,n,q;
uniform float index, drive, fitted, transfer;
void main(){
 vec3 N=normalize(n),v=normalize(cameraPosition-p);
 float b=smoothstep(.11,.84,abs(N.z));
 vec2 xy=q.xy+q.z*vec2(.58,-.14),yz=q.zy+q.x*vec2(.35,.16);
 vec4 marrow=mix(field(yz*2.88),field(xy*2.88),b);
 vec4 pits=mix(field(yz*15.+marrow.ag),field(xy*16.+marrow.ag),b);
 vec4 texture0=mix(field(yz*45.),field(xy*42.),b);
 float pore=smoothstep(.862,.993,pits.g+.068*texture0.b);
 float depth=lighting.x;
 vec3 wet=bump(p,N,.0057*marrow.r+.0017*texture0.g+.0027*pits.r-.006*pore);
 vec3 source=normalize(vec3(.46,.56,.73)),sky=normalize(vec3(-.76,.59,-.16));
 float key=lighting.y,fill=lighting.z;
 float side=clamp(.5+.52*dot(wet,normalize(vec3(-.53,-.63,.42))),0.,1.);
 float light=.069+.77*key+.47*fill+.18*side+.09*dot(wet-N,source);
 vec3 ivory=mix(vec3(.82,.684,.516),vec3(1.,.972,.892),.54*marrow.g+.36*pits.r);
 float articular=smoothstep(.21,.8,1.-depth)*.85;
 ivory=mix(ivory,vec3(.80,.758,.707),articular);
 float veil=.925+.089*pits.g+.055*texture0.r-.256*pore;
 vec3 c=ivory*veil*sqrt(max(light,.01))*pow(vec3(max(.01,depth)),vec3(.82,.96,1.07));
 c+=vec3(.209,.131,.068)*lighting.w*(1.-key);
 c+=vec3(.078,.049,.021)*depth;
 float oil=.64+.59*texture0.a;
 float spec=max(0.,dot(wet,normalize(source+v)));
 float glint=max(0.,dot(wet,normalize(sky+v)));
 float reflection=.19*pow(spec,37.)+.36*pow(spec,178.)+.23*pow(glint,64.);
 c+=vec3(.97,.94,.89)*(reflection*oil+.11*pow(1.-clamp(dot(N,v),0.,1.),3.))*depth;
 float tip=1.-smoothstep(-3.7,-1.9,q.y);
 float base=1.-smoothstep(-3.49,-2.68,q.z);
 float action=index<.5 ? tip : (index>1.5?base:0.);
 c+=vec3(.151,.067,.013)*action*(1.-.42*abs(drive));
 gl_FragColor=vec4(c,fitted);
}`
export const tissueVertex = /* glsl */ `
varying vec3 p,n;
varying vec2 st;
void main(){
 p=(modelMatrix*vec4(position,1.)).xyz;
 n=mat3(modelMatrix)*normal;
 st=uv;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
export const tissue = /* glsl */ `
varying vec3 p,n;
varying vec2 st;
uniform float transfer;
uniform vec3 foot;
void main(){
 vec3 N=normalize(n),v=normalize(cameraPosition-p);
 if(dot(N,v)<0.)N=-N;
 vec2 q=p.xy+vec2(-.09,.17)*p.z;
 vec4 rind=field(.68*q),wet=field(3.31*q+rind.gr*.95);
 vec4 cells=field(13.*q+wet.ar*.66),dots0=field(29.*q);
 float pit=smoothstep(.74,.95,cells.r);
 vec3 gloss=bump(p,N,.112*rind.a+.024*wet.a-.007*pit+.003*dots0.g);
 float key=clamp(.088+dot(gloss,normalize(vec3(.16,.769,.86))),0.,1.);
 float vein=bell(53.*(rind.g-.286+.054*wet.r))*smoothstep(.3,.88,rind.a);
 float line=bell((rind.g-.286+.054*wet.r)*12.)*smoothstep(.45,.94,rind.b);
 float bowl=length((p.xy-vec2(.03,-1.26))*vec2(.74,1.09));
 float edge=exp(-abs(bowl-1.15)*2.1);
 float bounce=bell(length((p.xy-vec2(2.39,1.37))/4.83));
 vec3 hue=mix(vec3(.392,.164,.131),vec3(.896,.689,.48),.29+.65*rind.r);
 vec3 c=hue*(.139+.61*key)*(.794+.192*wet.g+.159*rind.a-.182*pit);
 c*=1.-vec3(.16,.317,.256)*(.68*vein+.28*line);
 float glare=pow(max(0.,dot(gloss,normalize(v+vec3(.38,.74,.54)))),74.);
 float reflection=pow(max(0.,dot(gloss,normalize(v+vec3(-.81,.53,-.14)))),59.);
 c+=vec3(1.,.864,.715)*(.29*glare+.21*reflection)*(.4+.63*dots0.r);
 c+=vec3(.09,.038,.022)*bounce;
 c*=.441+.29*bounce+.21*edge;
 c*=1.-.59*bell((bowl-1.4)/.493);
 c+=vec3(.119,.073,.037)*edge;
 c*=1.-.26*bell((p.y-2.6)/2.55)*bell((p.x-1.73)/2.6);
 c=mix(c,c*vec3(.419,.746,.816),transfer*(1.-smoothstep(-9.,-3.,p.z)));
 gl_FragColor=vec4(c,(1.-smoothstep(.28,.88,st.x))*(1.-smoothstep(.0,.49,transfer)));
}`
export const ligamentVertex = /* glsl */ `
varying vec3 p,n;
varying vec2 st;
uniform vec3 shift;
void main(){
 p=position+shift*(1.-uv.x);
 n=normal;
 st=uv;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
export const ligament = /* glsl */ `
varying vec3 p,n;
varying vec2 st;
uniform float fitted,transfer;
void main(){
 vec3 N=normalize(n),v=normalize(cameraPosition-p);
 if(dot(N,v)<0.)N=-N;
 vec4 f=field(st*vec2(5.,37.));
 vec3 tissue=mix(vec3(.451,.26,.145),vec3(.923,.868,.73),.27+.29*f.r+.319*dot(N,normalize(vec3(.48,.61,.66))));
 tissue*=.753+.299*f.a;
 float gloss=max(0.,dot(N,normalize(v+vec3(.38,.71,.51))));
 tissue+=vec3(.79,.692,.549)*pow(gloss,34.)*.39;
 tissue*=1.-.791*smoothstep(.34,1.,st.x);
 gl_FragColor=vec4(tissue, (.544+.341*f.r)*(1.-smoothstep(.49,1.,st.x))*fitted*(1.-smoothstep(.0,.5,transfer)));
}`
export const annulus = /* glsl */ `
varying vec3 p,n;
varying vec2 st;
uniform float drive,transfer,fitted;
void main(){
 vec4 skin=field(p.xy*9.);
 vec3 N=normalize(n),v=normalize(cameraPosition-p);
 if(dot(N,v)<0.)N=-N;
 vec3 wet=bump(p,N,skin.a*.007);
 vec3 ring=mix(vec3(.21,.103,.058),vec3(.913,.743,.523),.27+.66*dot(N,normalize(vec3(.12,.67,.83))));
 float edge=pow(max(0.,dot(wet,normalize(v+vec3(.3,.69,.604)))),43.);
 ring+=vec3(.93,.89,.796)*edge*.39;
 ring*=.78+.19*skin.g-.2*st.x;
 ring+=vec3(.2,.111,.032)*abs(drive)*(.85+.15*skin.g);
 #ifdef CARTILAGE
 gl_FragColor=vec4(ring*.51+vec3(.555,.469,.362),fitted);
 #else
 gl_FragColor=vec4(ring,1.);
 #endif
}`

// Larger, defocused folds behind the modelled recess. The closer anticlinal
// arch catches the window, then falls away into the air space around the bones.
export const chamber = /* glsl */ `
 varying vec2 st;
 uniform float transfer;
 void main(){
   vec2 q=(st-.5)*94.;
   vec4 a=field(q*.19);
   vec4 b=field(q*.69+1.12*a.rg);
   vec4 f=field(q*2.13+.94*b.br);
   vec4 cells=field(q*4.82+f.rr);
   vec2 uv=q+2.33*(a.rb-.5)+.37*(b.rg-.5);
   float r=length(uv*vec2(.855,1.08));
   float hue=.62+.39*a.a;
   float wrinkle=bell((b.r-.19+.091*f.r)*22.)*smoothstep(.58,.92,a.b);
   float hollow=bell(r/6.17);
   float ridge=bell((r-8.3)/2.);
   float furrow=bell((r-11.43-.46*b.g)/1.53);
   float folds=bell((uv.y-.4*uv.x+6.7)/1.34);
   float key=bell(length((q-vec2(5.44,5.48))*vec2(.127,.14)));
   float fill=bell(length((q+vec2(5.47,4.18))*vec2(.17,.19)));
   float tissue=.49+.5*a.a+.31*b.r+.18*f.g+.073*cells.a;
   float light=(.18+.76*key+.38*fill)*(.51+.51*ridge+.24*folds-.23*furrow-.16*hollow);
   vec3 c=vec3(.089,.047,.034)+vec3(.704,.442,.305)*tissue*light;
   float wet=pow(clamp(.64*b.g+.29*f.b+.082*cells.g,0.,1.),7.);
   c+=vec3(.863,.757,.589)*wet*(.59*ridge+.331)*(.39+.61*key);
   c*=vec3(hue,1.,1.)*(1.-vec3(.075,.17,.12)*wrinkle);
   c+=vec3(.186,.122,.079)*bell((q.x-4.8+.43*q.y+a.r+.19*b.a)/1.04)*bell((q.y+3.3)/2.4)*tissue;
   vec2 slope=vec2(uv.x+.188*uv.y,uv.y*.56);
   float duct=1.-smoothstep(-5.65,-2.2,slope.x+.51*slope.y);
   float edge=bell((slope.x+3.4+.45*slope.y)/1.65);
   float d=bell(uv.y*.26);
   vec3 water=vec3(.087,.133,.134)+vec3(.349,.488,.467)*(.31+.32*d)*tissue;
   c=mix(c,water,duct*transfer*(.91-.28*ridge));
   c+=transfer*vec3(.15,.097,.046)*edge*(.32+.56*b.g);
   float occlusion=bell(length((q-vec2(2.12,2.76))*vec2(.273,.281)))+.63*bell(length((q+vec2(1.46,1.81))*vec2(.275,.419)));
   c*=1.-.57*occlusion;
   gl_FragColor=vec4(c,1.);
 }`
