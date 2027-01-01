import { transmission } from './optics'
import { common } from './material'

export const itemVertex = /* glsl */ `
attribute float wear,finish;
centroid varying vec3 vP,vRaw,vN,vFace,vOffset,vTangent,vUpright;
varying float vKind,vWear,vUnit;
uniform float uAngle,uSwing,uState;
void main(){
  vKind=finish;
  vWear=wear;
  vRaw=position;
  vFace=normal;
  vec3 q=position,n=normal;
  if(finish==25.){
    float a=uAngle*(1.-wear);
    mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
    float breathe=uAngle/72.67663*sin(3.14159*wear)*.42;
    q.xy=rot*(position.xy+normalize(position.xy)*breathe);
    n.xy=rot*n.xy;
  }
  if(finish>=40.&&finish<=48.) {
    // The canopy and the lines lead the falling sonde. Cloth gives
    // a little at the hem while the tube swings beneath the shroud.
    float above=clamp((position.y+45.)/247.,0.,1.);
    float skirt=above*(1.-smoothstep(202.,339.,position.y));
    q.xz*=1.+.163*uState*skirt;
    q.x+=uSwing*above*41.;
    q.y+=uState*skirt*16.;
  }
  if(finish==721.) {
    float s=clamp((uState-.371*wear)/.627,0.,1.);
    q+=vec3(6.+13.41*wear,5.*sin(wear*234.)-4.*s,3.914*wear)*s;
  }
  if(finish==110.) {
    // Deflection grows towards the free ends. The stem stays still.
    float along=clamp((position.y+14.)/66.,0.,1.);
    q.x+=sign(q.x)*uSwing*along*along*.79;
    n.y-=n.x*sign(q.x)*uSwing*along*.024;
  } else if(finish==125.) {
    float fixedEnds=max(0.,1.-position.x*position.x/4.796);
    q.y+=fixedEnds*uSwing*.574;
    q.z+=fixedEnds*uSwing*.33;
  }
  vec4 p=modelMatrix*vec4(q,1.);
  vP=p.xyz;
  vUnit=length(modelMatrix[0].xyz);
  vOffset=mat3(modelMatrix)*q/vUnit;
  vTangent=mat3(modelMatrix)[0]/vUnit;
  vUpright=mat3(modelMatrix)[1]/vUnit;
  vN=normalize(mat3(modelMatrix)*n);
  gl_Position=projectionMatrix*viewMatrix*p;
}
`

export const jewel =
  common +
  /* glsl */ `
centroid varying vec3 vFace,vOffset,vTangent,vUpright;
varying float vUnit;
uniform sampler2D uDetail;
uniform mat4 uBeam;
uniform float uClose,uSpan,uState,uSwing;
uniform vec3 uFront;
vec3 keyDir(){return normalize(mix(dir(),uFront,uHand));}
float illumination(vec3 n){
  if(uClose>0.){
    vec3 p=(uBeam*vec4(vP+uClose*.00068*n,1.)).xyz*.5+.5;
    float c=0.;
    vec2 r=vec2(.000325,0.);
    mat2 a=mat2(-.73737,.67549,-.67549,-.73737);
    for(int i=0;i<14;i++){
      vec2 q=p.xy+r*sqrt(float(i)+.212);
      c+=smoothstep(-.00035,.00035,texture2D(uDetail,q).r-p.z+.000351);
      r=a*r;
    }
    float self=.161+.839*c/14.;
    if(uHand>=.52)return self;
    float shelf=radiance()*(.288+.712*shadow(n));
    return self*mix(shelf,1.,smoothstep(.0,.52,uHand));
  }
  if(uHand>0.)return mix(radiance(),1.,smoothstep(.0,.52,uHand));
  return radiance()*(.288+.712*shadow(n));
}
vec3 lightColor(){return mix(hue(),vec3(1.07,1.,.88),uHand*.57);}
// A near window in the left wall of the room. Use the reflected ray's
// intersection with its plane, so a gleam can travel along a flat blade.
vec3 reflected(vec3 R,float rough,vec3 p){
  vec2 xy=R.xy/max(.092,abs(R.z));
  vec2 q=xy+p.xy*1.23;
  vec2 w=spin(q, -.364);
  float band=w.x+.37*w.y+.46;
  float soft=.05+rough*1.15;
  float pass=smoothstep(.12,.67,R.z);
  float pane=1.-smoothstep(.024,.056+soft,abs(band));
  float strip=1.-smoothstep(.008,.018+.63*soft,abs(band-.31));
  float silk=.96-smoothstep(.12,.44+soft,abs(band+.176));
  float bar=1.-.811*exp(-sq((w.y-.045)/(.029+soft*.37)));
  float card=exp(-sq((q.x-.464+q.y*.47)/(.07+rough*.345)));
  vec3 dark=vec3(.041,.032,.025)+vec3(.226,.146,.082)*(1.-smoothstep(-.83,.34,R.y));
  dark+=vec3(.172,.158,.121)*smoothstep(.365,.85,R.y);
  dark+=room(R,rough)*.132;
  vec3 sky=lightColor()*(pane*2.45*bar+.41*silk+strip*1.73)*pass;
  sky+=vec3(.923,.881,.792)*card*pass;
  float lamp=exp(-sq((q.x+.317)/(.16+rough)) -sq((q.y-.19)/(.47+rough)));
  return dark+mix(sky,.314*sky+lightColor()*lamp*2.36,uNight);
}
vec3 surface(vec3 N,vec3 V,vec3 metal,float rough,float polish,float light,float diffuse){
  vec3 R=reflect(-V,N),L=keyDir();
  float ndv=sat(dot(N,V));
  float f=pow(1.-ndv,5.);
  float highlight=pow(sat(dot(R,L)),min(480.,2./pow(rough,4.)));
  vec3 lit=lightColor()*(light*max(.0,dot(N,L)));
  vec3 shade=mix(vec3(.179,.151,.124),vec3(.138,.157,.19),uHand);
  float size=vKind>=100.?uSpan:vKind<19.?196.:vKind<21.?60.:vKind<29.?9.8:vKind<39.?35.:vKind<50.?485.:76.;
  vec3 env=reflected(R,rough,vOffset/size);
  env*=mix(.435,1.,sat(light+.156));
  vec3 spec=env+highlight*(1.56+1.18*polish)*lightColor()*light;
  vec3 c=metal*(diffuse*(lit+shade)+.044*(lit+shade)*polish);
  c+=mix(.017+metal*polish,vec3(1.),f)*spec;
  return c;
}
vec3 rolled(vec3 c){
  vec3 x=max(c,vec3(0.));
  return pow(clamp((x*(1.96*x+.042))/(x*(1.93*x+.864)+.089),0.,1.),vec3(.468));
}
`

// Matching the sun punched into the bow of the key in the lock workshop.
export const metals =
  jewel +
  /* glsl */ `
float punch(vec2 p){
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
vec3 bow(vec3 N,vec3 V,float light){
  vec2 p=vRaw.xy+vec2(.015,.26)*vRaw.z;
  float broad=smoothstep(.85,.98,abs(vFace.z));
  float blade=smoothstep(2.2,4.2,p.x);
  float thumb=exp(-sq((p.x+15.05)*.126)-sq((p.y+.52)*.165));
  float contact=exp(-sq((p.x+23.47)*.25)-sq((p.y-4.38)*.35));
  float worn=sat(vWear+.55*thumb+.44*contact+.32*blade);
  float soft=clouds(p*.68),scab=clouds(p*3.2+6.);
  vec4 nick=texture2D(uNoise,p/20.56);
  float speck=grain(p*14.7);
  float scratch=(nick.a-nick.b)*(.32+.55*(1.-thumb));
  float scar=texture2D(uNoise,vec2(p.x*.164,p.y)/9.37).b;
  float strokes=grain(p*vec2(.27,26.6));
  float tooth=blade*(1.-broad);
  float lip=1.-smoothstep(.0,.19,abs(vRaw.y+6.32));
  float dirty=smoothstep(.318,.708,soft*.53+scab*.31+speck*.14+.184*(1.-worn)-.145*worn);
  float d=punch(vec2(vRaw.x+14.39,vRaw.y+.72)/3.69);
  float fw=max(.007,fwidth(d)*.58);
  float struck=(1.-smoothstep(-fw,fw,d))*broad;
  float h=(.006*scratch+.005*(scab-.5)+.0017*(speck-.5)+.003*(strokes-.5)*blade-.0021*scar);
  h+=.017*(soft-.5)*(1.-worn);
  h-=.044*struck;
  h+=.021*exp(-sq((d-.017)/max(.017,fw)))*broad;
  N=normalBump(vP,N,h*vUnit);
  float rough=clamp(.306+.23*dirty-.129*worn-.078*tooth+.075*(speck-.5)-.08*lip,.105,.58);
  vec3 base=mix(vec3(.686,.342,.103),vec3(.123,.054,.016),dirty*.86);
  float edge=smoothstep(6.7,9.3,max(abs((vRaw.x+17.94)*.85),abs(vRaw.y+.77)));
  base*=1.-.5*edge*(1.-blade)*broad;
  base*=1.-.57*(1.-blade)*smoothstep(-8.,-6.,p.x)*smoothstep(.0,1.,soft);
  base=mix(base,vec3(.965,.681,.303),sat(.64*worn+.53*tooth+.25*lip));
  float cutline=grain(vec2(p.x*.046,p.y*31.3));
  base*=1.+.116*(speck-.5)+.34*(cutline-.5)*blade;
  base*=1.-.265*scar;
  float recess=sat((1.02-abs(vRaw.z))*3.23);
  base*=1.-.677*recess*broad*blade;
  base*=1.-.76*struck;
  base*=1.-.29*exp(-sq((vRaw.y+3.23)/.31))*blade;
  vec3 c=surface(N,V,base,rough,.73+.27*worn,light,.061+.087*dirty);
  float centre=mix(4.5,3.3,step(0.,vRaw.z));
  float glint=exp(-sq((vRaw.y+centre-.97)*12.65));
  float valley=exp(-sq((vRaw.y+centre+.66)*7.17));
  c*=1.-.41*valley*blade;
  c+=glint*blade*base*.345;
  c+=.29*base*worn*(.066+tooth*.261);
  return c*(1.+.36*scratch);
}
vec3 bronze(vec3 N,vec3 V,float light){
  vec3 p=vRaw;
  vec2 uv=p.xy+p.z*vec2(.36,.23);
  float cloud=clouds(uv*.37),frost=clouds(uv*2.1);
  vec4 noiseA=texture2D(uNoise,uv/21.32);
  float grit=noiseA.r;
  float islands=.47*cloud+.3*frost+.23*grit;
  float high=smoothstep(.176,.83,vWear);
  float wear=clouds(uv*.28+.533);
  float polish=sat(high*(.873+.57*(cloud-.42))+.09*(1.-abs(vFace.z)));
  polish*=.193+.807*smoothstep(.127,.576,wear);
  float deposits=smoothstep(.454,.613,islands-.139*polish);
  float black=smoothstep(.39,.57,clouds(uv*.95+14.)-.08*high);
  float pits=smoothstep(.73,.91,grit);
  float nick=noiseA.a-noiseA.b;
  float b=(.126*(frost-.5)+.034*(grit-.5)+.119*deposits-.061*pits)*(1.-.73*polish)+.015*nick;
  b+=.041*clouds(uv*6.1+17.1);
  N=normalBump(vP,N,b*vUnit);
  vec3 soil=mix(vec3(.118,.074,.039),vec3(.024,.024,.017),black);
  vec3 green=mix(vec3(.021,.065,.051),vec3(.164,.352,.252),smoothstep(.24,.8,frost+.16*(grit-.5)));
  vec3 patina=mix(soil,green,deposits);
  vec3 base=mix(patina,vec3(.501,.292,.139),polish*(.863-.44*deposits));
  base*=.77+.42*grit+.31*(cloud-.5);
  float rough=mix(.62,.249,polish)+.075*(grit-.5);
  float dark=vKind>30.5?mix(.33,1.,smoothstep(.0,.55,vWear)):.84+.16*high;
  float lip=abs(length(p.xy)-15.87);
  dark*=1.-.42*exp(-lip*4.3);
  float shine=mix(.038,.71,polish)*(1.-.58*deposits);
  vec3 c=surface(N,V,base,rough,shine,light,.89-.46*shine);
  c*=mix(.63,1.08,smoothstep(.18,.583,wear));
  c*=.64+.36*sat(light);
  return c*dark*(1.-.3*pits);
}
vec3 wheel(vec3 N,vec3 V,float light,float k){
  vec2 p=vRaw.xy;
  float rad=length(p);
  float face=smoothstep(.73,.993,abs(vFace.z));
  float grain1=grain(vec2(94.*rad,6.*atan(p.x,p.y)));
  float grain2=grain(vRaw.xz*vec2(2.1,115.));
  float lines=mix(grain2,grain1,face);
  float speck=grain(p*87.);
  vec4 rub=texture2D(uNoise,p/4.6);
  float rough=.181+.163*face+.084*(lines-.5);
  float polish=.84,diffuse=.038;
  vec3 base=vec3(.895,.463,.125);
  if(k==23.)base=vec3(.483,.536,.608);
  if(k==25.){base=mix(vec3(.041,.103,.25),vec3(.269,.561,1.),face);rough=.18;diffuse=.33;}
  if(k==26.){base=vec3(.049,.019,.012);polish=.21;}
  if(k==27.){base=vec3(.912,.446,.131);rough=.203;}
  if(k==24.){base=vec3(.56,.009,.047);rough=.105;diffuse=.68;}
  if(k==21.||k==22.)base*=1.-.24*exp(-sq((rad-3.98)*21.));
  float h=.0006*(speck-.5)+.0021*(lines-.5)+.0012*(rub.a-rub.b);
  N=normalBump(vP,N,h*vUnit);
  vec3 c=surface(N,V,base,rough,polish,light,diffuse);
  if(k==22.||k==21.) {
    vec2 axis=normalize(vOffset.xy+vec2(.0001,0.));
    vec3 R=reflect(-V,N);
    float radial=dot(axis,normalize(vec2(-.51,.77)+R.xy*.46));
    float ray=pow(abs(radial),12.);
    float narrow=pow(abs(radial),66.);
    vec3 satin=base*(.092+.843*ray+1.73*narrow)*(.56+.66*light);
    c=mix(c,c*.27+satin,face);
    float bevel=1.-smoothstep(.027,.073,min(abs(rad-3.986),abs(rad-4.538)));
    c+=vec3(.48,.345,.145)*bevel*sat(.17+ray)*step(3.91,rad);
  }
  c*=1.+.347*(lines-.5)+.126*(rub.a-rub.b);
  if(k==24.)c+=vec3(.407,.005,.034)*pow(abs(dot(V,N)),3.);
  if(k==25.)c+=vec3(.057,.088,.16)*face;
  if(k==21.&&uHand<.5&&vRaw.z<.2&&vRaw.z>-.2){
    float phase=rad*4.73-atan(p.y,p.x)/6.283;
    float coil=1.-smoothstep(.081,.244,abs(fract(phase)-.47));
    c*=1.-.38*coil*(1.-smoothstep(2.73,3.,rad))*smoothstep(.32,.61,rad);
  }
  return c;
}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  float k=floor(vKind+.5),L=illumination(N);
  vec3 c;
  if(k<20.5)c=bow(N,V,L);
  else if(k>29.)c=bronze(N,V,L);
  else c=wheel(N,V,L,k);
  gl_FragColor=vec4(rolled(c)+(hash(gl_FragCoord.xy)-.5)/360.,1.);
}
`

export const parachute =
  jewel +
  /* glsl */ `
void main(){
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-vP);
  float k=floor(vKind+.5),L=illumination(N);
  vec3 q=vRaw;
  float a=atan(q.x,q.z);
  vec2 paper=vec2(a*22.5,q.y);
  bool nylon=k==43.||k==44.;
  vec2 p=nylon?vec2(q.x+q.z*.67,q.y+q.z*.43):paper;
  float f=grain(p*2.48);
  float fibre=grain(p*vec2(.48,3.56));
  float m=clouds(p*.1);
  float seam=abs(fract((q.y-11.24*a)/70.624)-.5)*70.624;
  float line=exp(-sq(seam/.34));
  float weave=sin(p.x*14.35)*sin(p.y*13.16)*max(0.,1.-fwidth(p.x)*3.);
  float b=.046*(f-.5)+.086*(fibre-.5);
  float rough=.776,shine=.029,scatter=1.18;
  vec3 tint=vec3(.71,.371,.166)*(.84+.23*m+.18*(f-.5)+.24*(fibre-.5));
  if(k==40.){
    b+=line*.19;
    tint*=1.-.23*line;
    tint*=1.-.46*exp(-abs(q.y+44.)*.58);
    float port=rectangle(paper-vec2(0.,-254.5),vec2(10.3,28.5),.32);
    tint*=1.-.63*exp(-abs(port)*1.25);
    float fibres=grain(vec2(p.x*3.87+.7*p.y,p.y*.54));
    tint*=.927+.146*fibres;
    tint+=.026*exp(-sq((p.y+218.)/2.38));
  }
  if(k==41.){
    tint=vec3(.81,.076,.014);
    b*=.21;rough=.35;shine=.102;
    tint*=.7+.3*smoothstep(-45.,-44.,q.y);
  }
  if(k==42.)tint=vec3(.87,.821,.694);
  if(nylon){
    tint=vec3(.818,.82,.79)*(.91+.19*f+.074*weave);
    b=.048*weave+.068*(f-.5);
    if(k==44.){tint*=.61;b+=.14*sin(p.y*1.73);}
    rough=.37;shine=.141;
    if(!gl_FrontFacing)tint*=.51;
  }
  if(k==45.)tint=vec3(.103,.041,.014);
  if(k==46.)tint=vec3(.008,.034,.027);
  if(k==47.){tint=vec3(.355,.379,.398);rough=.254;shine=.66;scatter=.5;b*=.25;}
  if(k==48.)tint=vec3(.058,.037,.017);
  N=normalBump(vP,N,b*vUnit);
  vec3 c=surface(N,V,tint,rough,shine,L,scatter);
  if(nylon){
    float back=abs(dot(N,keyDir()));
    c+=tint*(.097+.395*back)*(.62+.38*L);
    c*=.89+.1*grain(vec2(vRaw.y*1.15,vRaw.x*.36));
  }
  if(k==45.||k==46.||k==48.)c*=.36;
  if(k==47.)c+=vec3(.133,.159,.183);
  if(k==46.)c+=vec3(.024,.042,.031);
  gl_FragColor=vec4(grade(c),1.);
}
`

export const mount =
  jewel +
  /* glsl */ `
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  float k=floor(vKind+.5);
  float f=grain(vRaw.xy*vec2(.76,2.6));
  N=normalBump(vP,N,.043*(f-.5));
  vec3 c=surface(N,V,k==13.?vec3(.038,.012,.007):vec3(.36,.164,.046),
    k==13.?.45:.318,k==13.?.057:.605,illumination(N),.74);
  gl_FragColor=vec4(grade(c*(.76+.48*f)),1.);
}
`

export const specimenGlass =
  jewel +
  transmission +
  /* glsl */ `
uniform sampler2D uInk, uSnow;
// The emulsion stores separate cell coverage and ice mass. A thin shell
// goes through the gap between the slides; it is sampled along the eye ray.
float iceHeight(vec2 p,float lod){
  vec2 sharp=textureLod(uSnow,p,lod).rg;
  vec2 soft=textureLod(uSnow,p,lod+1.125).rg;
  float body=textureLod(uSnow,p,max(lod,3.58)).r;
  float spine=textureLod(uSnow,p,max(lod,4.45)).r;
  float ridge=.39*sharp.g+.09*soft.g+.093*smoothstep(.423,.544,sharp.g);
  return .00175*(.613*sqrt(sharp.r)+.31*soft.r+ridge)+.00352*body+.00217*spine;
}
// Two faces of the same patch of ice, sampled at different points.
// The far normal is not the negative of the first. In particular light
// can end up trapped along the thin ledge of an arm.
vec2 facets(vec2 at,float lod) {
  float e=max(.00112,exp2(lod-.27)/1024.);
  vec2 s=vec2(e,0.);
  vec2 g=vec2(iceHeight(at-s,lod)-iceHeight(at+s,lod),
    iceHeight(at-s.yx,lod)-iceHeight(at+s.yx,lod))/(2.*e);
  vec2 p=at-.5;
  float spoke=floor(atan(p.y,p.x)*3./PI+.5)*PI/3.;
  vec2 uv=spin(p,-spoke);
  float ridge=.42*exp(-sq(uv.y/.0021))-.134*exp(-sq((abs(uv.y)-.004)/.0023));
  g+=spin(vec2(0.,sign(uv.y)*ridge),spoke);
  return spin(g,-.165);
}
vec3 winter(vec3 d) {
  vec3 tint=mix(vec3(.021,.023,.04),vec3(.108,.195,.348),smoothstep(-.52,.91,d.y));
  float cold=exp((dot(d,normalize(vec3(-.41,.27,-.91)))-1.)*42.);
  float warm=exp((dot(d,normalize(vec3(.31,-.14,-1.)))-1.)*52.);
  tint+=vec3(.78,2.27,6.93)*cold+vec3(6.36,1.29,.814)*warm;
  vec2 p=d.xy/max(abs(d.z),.096);
  float frame=min(abs(p.x+.23),abs(p.y-.114));
  tint*=.14+.86*smoothstep(.009,.076,frame);
  tint+=vec3(1.8,1.98,2.25)*exp(-sq((p.x-.46)/.049))*smoothstep(-.41,.19,d.y);
  return mix(tint,room(d,.088)*.87+.02,smoothstep(.09,.57,d.z));
}
vec3 crystal(vec3 N,vec3 V,out float opacity){
  vec2 p=spin(vRaw.xy,.165)/25.;
  float pixel=max(length(dFdx(p)),length(dFdy(p)));
  float lod=clamp(log2(pixel*1024.)-.27,0.,5.8);
  vec3 A=vTangent,B=cross(normalize(vN),A);
  vec2 slope=spin(vec2(dot(V,A),dot(V,B)),.165)/max(.14,dot(N,V));
  vec2 base=p+.5;
  vec2 at=base;
  float h=0.;
  if(lod<3.8){
    for(int i=0;i<9;i++){
      float z=.0058-float(i)*.00124;
      vec2 uv=base+slope*z;
      if(iceHeight(uv,lod)>abs(z)){at=uv;h=z;break;}
    }
  }
  vec2 plate=textureLod(uSnow,at,lod).rg;
  vec2 soft=textureLod(uSnow,at,lod+1.5).rg;
  opacity=smoothstep(.13,.688,max(plate.r,textureLod(uSnow,base,lod).r));
  if (opacity<.006) return vec3(0.);
  vec2 g=facets(at,lod);
  vec3 face=normalize(N+(g.x*A+g.y*B)*1.326);
  float cosine=sat(dot(face,V));
  vec3 inside=refract(-V,face,1./1.311);
  vec2 drift=spin(vec2(dot(inside,A),dot(inside,B)),.165)/max(.21,-dot(inside,N));
  vec2 q=at+drift*(h+iceHeight(at,lod));
  vec2 far=facets(q,lod+.24);
  vec3 exitN=normalize(N-1.19*(far.x*A+far.y*B));
  vec3 light=vec3(0.);
  float fresnel=.018+.982*pow(1.-cosine,5.);
  for(int j=0;j<3;j++) {
    float n=1.295+.016*float(j);
    vec3 d=refract(inside,exitN,n);
    float through=1.;
    if (dot(d,d)<.01) {
      vec3 r=reflect(inside,exitN);
      d=refract(r,-face,n);
      if (dot(d,d)<.01) d=r;
      through=.66;
    }
    vec2 shift=d.xy/max(-d.z,.23)+V.xy/max(.12,V.z);
    vec3 incoming=mix(behind(shift*.33),winter(d),smoothstep(.018,.291,length(shift)));
    light[j]=incoming[j]*through;
  }
  vec3 reflectance=winter(reflect(-V,face));
  light=mix(light,reflectance,fresnel);
  // A thin internal air gap colours two reflected paths. Let that
  // difference, and the sky itself, change when the slide is turned.
  float gap=.14+soft.g*.93+.16*plate.g+.07*length(g);
  vec3 phase=gap*cosine*2./vec3(.61,.54,.46);
  vec3 hue=1.-cos(phase*6.283)*exp(-.04*phase*phase);
  float ridge=smoothstep(.038,.52,length(g));
  light+=hue*(.008+reflectance*.142)*(.34+.66*ridge);
  float rim=(1.-exp(-sq(length(g)/.25)))*(.3+.7*ridge);
  light*=1.-.588*rim;
  light+=rim*(hue*hue*.098+vec3(.51,.35,.683)*vec3(.5+.5*cos(vec3(1.4,.3,-1.7)+31.*soft.g+4.1*dot(g,vec2(.72,-.65)))));
  light+=vec3(.625,.762,1.)*pow(sat(dot(reflect(-V,face),keyDir())),47.)*1.79;
  float outline=smoothstep(.13,.44,plate.r)*(1.-smoothstep(.52,.974,plate.r));
  light+=vec3(.62,.804,1.)*(.21*outline+.014*ridge);
  light*=.89+.19*cos(39.*length(p)+8.1*soft.g);
  float small=smoothstep(2.65,4.43,lod);
  return mix(light,light*.76+vec3(.373,.462,.588)*(.49+1.11*soft.g),small);
}
void main(){
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-vP);
  float k=floor(vKind+.5);
  float grain1=grain(vRaw.xy*18.1);
  float alpha=1.;
  vec3 c;
  if(k==50.){
    float d=abs(dot(N,V));
    vec3 R=reflect(-V,N);
    float edge=1.-smoothstep(.55,.981,abs(vFace.z));
    float a=pow(1.-d,4.);
    vec3 env=room(R,.064);
    vec2 p=vRaw.xy;
    float w=abs(.88*p.x-.53*p.y+11.84+9.3*R.x+4.95*R.y);
    float band=.47*(1.-smoothstep(1.3,3.03,w))+.49*(1.-smoothstep(.136,.47,abs(w-3.41)));
    band+=.29*exp(-sq((p.x*.24+p.y+.56+R.y*39.)/.476));
    float dust=pow(max(0.,grain1-.78)*4.7,4.);
    float faint=sat(1.3*env.g-.41);
    c=mix(vec3(.16,.37,.403)+env*.64,vec3(.153,.514,.46)+env*1.02,edge);
    c+=vec3(.412,.661,.681)*(band+dust);
    float line=abs(rectangle(p,vec2(37.69,12.68),.15));
    float bevel=1.-smoothstep(.1,.16+fwidth(line)*.53,line);
    float light=pow(sat(dot(normalize(vec3(-.216,.24,1.)),R)),48.);
    c+=vec3(.61,.942,1.)*light;
    alpha=sat(.026+edge*.61+.66*a+.026*faint+.059*band+.25*bevel+.105*dust+.064*light);
    c+=bevel*.57;
  } else if(k<52.5) {
    vec2 p=vec2(vRaw.y/22.32+.5,(31.62-vRaw.x)/5.38+.5);
    float ink=texture2D(uInk,p).a;
    if(k==52.||vFace.z<.8||p.y<0.||p.y>1.)ink=0.;
    float pencil=clouds(vRaw.xy*2.36);
    vec3 paper=mix(vec3(.741,.596,.396),vec3(.831,.724,.524),pencil);
    vec3 tint=mix(paper,vec3(.016,.012,.009),ink*(.99-.058*grain1));
    tint*=.83+.31*grain1;
    N=normalBump(vP,N,(grain1-.5)*.017*vUnit);
    c=surface(N,V,tint,.76,.021,illumination(N),1.27);
  } else {
    c=crystal(N,V,alpha);
    if(alpha<.008)discard;
  }
  gl_FragColor=vec4(grade(c),alpha);
}
`
