import { homeLight } from './interiors'

/** Solid wood cut in three dimensions. The same latewood band curves around
 * a branch, crosses a bevel and closes into a ring on the end of a bar.
 * The sign of the stock number selects the long axis of each plank. */
export const timber = /* glsl */ `
varying vec3 vRaw,vGrainN;
${homeLight}
void main(){
  if(uShadow>.5){gl_FragColor=vec4(1.);return;}
  float id=abs(vEdge);
  float species=floor(vKind+.5);
  bool small=species<34.;
  bool crosswise=vEdge<0.;
  float mm=small?5.62:1.135;
  vec3 p=(crosswise?vRaw.yxz:vRaw.xyz)*mm;
  vec3 n=normalize(vN);
  vec3 localN=abs(normalize(vGrainN));
  float end=crosswise?localN.y:localN.x;
  float roundness=1.-max(max(localN.z,localN.x),localN.y);
  vec2 seed=vec2(id*7.234,id*3.781);
  vec2 st=vec2(p.x,p.y+.47*p.z);
  vec2 branch=st-vec2(147.*(fract(id*.6179)-.5),58.*(fract(id*.2723)-.5));
  float d=length(branch*vec2(.74,1.26));
  float defect=exp(-sq(d*.066))*smoothstep(.14,.57,fract(id*.738));
  vec2 q=p.yz-vec2(25.+72.*sin(id*3.8),57.+51.*fract(id*.254));
  q+=vec2(.032*p.x+4.7*noiseAt(vec2(.014*p.x,id)),.014*p.x+1.69*sin(.048*p.x+id));
  q+=vec2(1.16*defect*branch.y,7.6*defect);
  float radius=length(q*vec2(.96,1.1));
  float wave=clouds(vec2(p.x*.022,radius*.12)+seed);
  float phase=radius/(1.97+.47*cos(id))+.76*wave+.37*noiseAt(seed+vec2(radius*.39,p.x*.004));
  float band=fract(phase);
  float footprint=fwidth(phase);
  float late=smoothstep(.51,.84,band)*(1.-smoothstep(.82,1.,band));
  late=mix(late,.23,smoothstep(.08,.54,footprint));
  float ring=late*(.57+.53*noiseAt(vec2(id,radius*.75)));
  ring+=.14*cos(3.4*phase+wave)*(1.-smoothstep(.18,.8,footprint));
  float ray=.66*q.x-.43*q.y+.55*radius+wave*.97;
  vec2 streak=vec2(p.x,ray)+seed;
  // Long grain and tiny pores follow the cut plank across each bevel.
  float fibreCoord=p.y+.39*p.z+.012*p.x+.753*wave+.86*defect*branch.y;
  vec2 fibreUV=vec2(p.x,fibreCoord)+seed;
  float fibre=noiseAt(fibreUV*vec2(.112,2.47))-.5;
  float hair=noiseAt(fibreUV*vec2(.548,8.62))-.5;
  float split=smoothstep(.696,.83,noiseAt(fibreUV*vec2(.027,.827)))*smoothstep(-.12,.39,fibre);
  vec4 fine=texture2D(uGrain,streak*vec2(.31,6.73)/512.);
  vec2 longFibre=texture2D(uGrain,streak*vec2(.036,1.31)/512.).xy;
  float vein=clouds(streak*vec2(.06,.49));
  float rift=pow(smoothstep(.69,.92,longFibre.x),1.5)*smoothstep(.31,.67,fine.g);
  float tear=smoothstep(.65,.93,fine.r)*(.4+.6*longFibre.y);
  float dust=noiseAt((p.xy+vec2(.27,-.62)*p.z)*4.8+seed)-.5;
  float pore=.53*(fine.g-.5)+.43*(longFibre.y-.5)-.86*tear;
  pore=mix(pore+fibre*.69+.53*hair-.72*split,dust*1.3,end);
  float cracks=abs(sin(atan(q.x,q.y)*11.+id+wave*.056))*radius;
  float check=(1.-smoothstep(.08,.48+fwidth(q.x),cracks))*smoothstep(.14,.81,vein);
  float rough=clouds((p.xy+p.z*vec2(.75,.38))*.055+seed);
  float eye=defect*(.54+.39*sin(1.9*d+wave));
  vec4 nicks=texture2D(uGrain,(st/86.)+seed);
  float scar=(nicks.a-nicks.b)*(.54+.33*rough);
  float worn=smoothstep(.033,.324,roundness)*(.37+.63*rough);
  float ridge=.16*pore+.63*ring+.18*rough-.42*rift-.69*end*check+.3*scar;
  vec3 N=relief(n,.052/mm*ridge);
  vec3 V=normalize(cameraPosition-vP-vec3(uShift,0.,0.));
  vec3 H=normalize(V+uLight);
  float direct=max(0.,dot(N,uLight));
  float gloss=pow(sat(dot(H,N)),mix(15.,38.,worn))*smoothstep(.12,.93,vein+.34*worn);
  float sheen=pow(1.-abs(dot(N,V)),3.)*.09;
  vec3 warm=vec3(.287,.145,.056);
  if(species==30.)warm=vec3(.117,.053,.026);
  if(species==31.)warm=vec3(.271,.112,.043);
  if(species==32.)warm=vec3(.084,.047,.026);
  if(species==33.)warm=vec3(.044,.027,.017);
  if(species==35.)warm=vec3(.243,.092,.029);
  if(species==36.)warm=vec3(.64,.365,.128);
  if(species==37.)warm=vec3(.097,.038,.016);
  if(species==38.)warm=vec3(.892,.561,.242);
  float value=.61+.36*vein+.51*rough+.57*pore+.139*dust+.48*scar;
  value*=1.-.235*ring-.21*rift-.27*eye-.66*check*end;
  value*=1.-.18*end;
  vec3 base=warm*max(.073,value)*(.83+.23*fract(id*.46));
  base=mix(base,vec3(.59,.365,.184)*value,.33*worn+.05*rough);
  base.gb*=1.+.12*(vein-.5)-.136*ring;
  float lit=shade(vP,n,2.45);
  float occl=smoothstep(.0,2.,vP.y-floorY)*.68+.32;
  float sink=small?1.:mix(.29,1.,smoothstep(-19.,-1.6,vRaw.z));
  if(species==36.||species==38.)sink=1.05;
  if(species==34.)sink*=1.056;
  if(species==35.&&id>7.26&&id<7.34)sink*=.84+.16*smoothstep(.0,.91,min(abs(vRaw.y-42.),abs(vRaw.y-23.)));
  if(species==38.)sink*=1.19-.34*smoothstep(3.,4.56,abs(vRaw.x));
  vec3 bounce=vec3(.217,.168,.13)*(.5+.5*n.y);
  vec3 radiance=(base*(.147+bounce+.93*direct*lit)+vec3(.118,.082,.047)*gloss*lit+base*sheen)*occl*sink;
  if(!small)radiance*=vec3(1.215,1.388,1.539);
  if(abs(uStage-6.)<.01)radiance=insideLight(radiance,n,species);
  writeFilm(radiance);
}`
