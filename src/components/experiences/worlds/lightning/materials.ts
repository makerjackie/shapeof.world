import { weather } from './sky'

export const vertex = `
  attribute vec4 pigment;
  varying vec3 pos, normalW;
  varying vec2 st;
  varying vec4 surface;
  uniform float time;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    st=uv;
    surface=pigment;
    if(pigment.w==7. && p.z>60.) {
      float f=clamp(2.65-p.y,0.,1.6);
      p.z+=.106*f*sin(2.18*time-3.66*p.x+.58*p.y);
      p.x+=.05*f*sin(time*2.4+p.y);
    }
    pos=p.xyz;
    normalW=normalize(normalMatrix*normal);
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`

const shade =
  weather +
  `
  uniform sampler2D foliage, depthMap;
  uniform mat4 lightMatrix;
  uniform vec3 lamp, foot;
  uniform float depthStep;
  varying vec2 st;
  varying vec3 pos, normalW;
  varying vec4 surface;
  float shadow(vec3 p) {
    vec4 clip=lightMatrix*vec4(p,1.);
    vec3 v=clip.xyz/clip.w*.5+.5;
    if(any(greaterThan(abs(v-.5),vec3(.499)))) return 1.;
    float z=v.z-.00012;
    vec2 a=vec2(.68,-.41)*depthStep, b=vec2(.41,.68)*depthStep;
    float s=step(z,texture2D(depthMap,v.xy+a).r)+step(z,texture2D(depthMap,v.xy-a).r);
    s+=step(z,texture2D(depthMap,v.xy+b).r)+step(z,texture2D(depthMap,v.xy-b).r);
    return .24+.19*s;
  }
  vec3 distanceTint(vec3 c) {
    float fade=1.-exp(-max(0.,cameraPosition.z-pos.z-50.)*.0034);
    vec3 mist=horizon(vec2((pos.x-cameraPosition.x)/max(cameraPosition.z-pos.z,1.),0.));
    return mix(c,mist,sat(fade*fade*1.37));
  }
`

export const shadowFragment = `
  uniform sampler2D foliage;
  varying vec2 st;
  varying vec4 surface;
  void main(){
    if(abs(surface.w-5.)<.5 && texture2D(foliage,st).a<.43) discard;
    gl_FragColor=vec4(1.);
  }
`

export const villageFragment =
  shade +
  `
  float patina(vec2 p) {
    return .76+.36*n(p*5.7)+.11*n(p*125.);
  }
  void main(){
    float kind=floor(surface.w+.5);
    vec3 pigment=surface.rgb;
    vec3 N=normalize(normalW);
    vec3 L=normalize(lamp-pos), V=normalize(cameraPosition-pos);
    float r=length(lamp-pos);
    float gloss=.12, falloff=pow(sat(73./r),1.65);
    float light=sat(dot(N,L));
    vec2 p=vec2(pos.x+pos.z*.7,pos.y);
    float rad=length(pos.xz-vec2(-10.5,4.));
    float spill=.42*exp(-rad*.18)+.09*exp(-.116*length(pos.xz-vec2(7.,-9.)));
    if (kind>7.5 && kind<8.5) {
      float gauze=.92+.08*sin(st.x*12.)+.065*n(p*14.);
      vec3 windowLight=pigment*vec3(1.14,.93,.81)*gauze*(.74+.31*st.y);
      gl_FragColor=vec4(mix(windowLight,distanceTint(windowLight),.63),1.);
      return;
    }
    if(kind>4.5 && kind<5.5){
      vec4 f=texture2D(foliage,st);
      if(f.a<.39) discard;
      pigment*=.34+f.r*.89;
      light=.17+.68*light+.28*sat(dot(-L,V));
      gloss=.17;
    } else if(kind>5.5 && kind<6.5){
      light=.26+.62*abs(dot(L,N));
      pigment*=.4+.57*st.y;
      gloss=.041;
    } else if(kind>6.5 && kind<7.5) {
      float threads=.955+.037*cos(p.x*291.)+.034*sin(p.y*315.);
      pigment*=threads;
      light=.33+.74*abs(dot(L,N));
      gloss=.035;
    } else if(kind>9.5) {
      // Thin forged metal with a dark edge and a narrow reflected highlight.
      float edge=pow(sat(.5+.5*N.x),3.);
      float stripe=pow(sat(dot(N,normalize(vec3(.56,.02,.83)))),22.);
      float k=power*exp(-.24*length(foot-pos));
      vec3 metal=vec3(.043,.036,.059)+vec3(.41,.38,.45)*edge+vec3(.33,.31,.36)*stripe;
      metal+=k*vec3(.6,.53,.94)*(.33+.7*edge);
      gl_FragColor=vec4(distanceTint(metal),1.);
      return;
    } else if(kind<.5) {
      pigment*=patina(p)*(.8+.28*n(p*vec2(13.,1.3)));
    } else if(kind<1.5) {
      pigment*=.91+.123*cos(pos.x*32.)+.077*sin(pos.z*18.);
      gloss=.21;
    } else if(kind<2.5) {
      pigment*=.74+.32*n(p*vec2(28.,2.1));
    } else if(kind<3.5) {
      pigment*=patina(p);
      gloss=.72;
    } else if(kind<4.5) {
      gloss=.9;
    } else {
      p*=vec2(3.,7.5);
      p.x+=mod(floor(p.y),2.)*.5;
      vec2 inset=abs(fract(p)-.5);
      pigment*=.82+.2*n(floor(p))+.12*n(p*.61)-.13*step(.46,max(inset.x,inset.y));
    }
    float key=(.083*cloud+power*1.02)*falloff;
    if(power>.001 && r<115.) key*=shadow(pos+.084*N);
    float occlusion=mix(.57,1.,smoothstep(.0,1.5,pos.y));
    vec3 dim=vec3(.215,.197,.252)*(.57+.43*sat(N.y+.2));
    vec3 bounce=vec3(.135,.118,.205)*power;
    vec3 moon=vec3(.738,.703,1.);
    vec3 lit=pigment*(dim+bounce+light*moon*key+vec3(.88,.452,.22)*spill)*occlusion;
    float shine=pow(sat(dot(N,normalize(V+L))),mix(16.,65.,gloss));
    lit+=moon*key*(shine+.28*pow(sat(1.-abs(dot(N,V))),4.))*gloss;
    if(kind==3.)lit+=vec3(.076,.066,.086)*(.42+N.y*.27+pow(abs(N.x),6.));
    if(kind==7.)lit+=vec3(.117,.111,.137)*(.46+.7*st.y+step(pos.z,2.)*1.72);
    if (power>.001) {
      vec3 nearStrike=foot-pos;
      float splash=exp(-length(nearStrike)*.38)*power;
      lit+=vec3(.64,.55,1.)*splash*(.49+.51*abs(dot(N,normalize(nearStrike))));
    }
    if(kind==9.) {
      vec2 local=vec2(abs(abs(pos.x+10.5)-2.52),pos.y-2.4);
      lit+=vec3(.32,.16,.044)*exp(-.8*dot(local,local)-.73*abs(pos.z-3.6));
    }
    if(kind==3. && pos.y>=6.)lit+=vec3(.32,.31,.38)*pow(sat(dot(N,normalize(vec3(.91,.11,.55)))),3.);
    gl_FragColor=vec4(distanceTint(lit),1.);
  }
`

export const earthVertex = `
  varying vec3 pos;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    pos=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`

export const earthFragment =
  shade +
  `
  uniform sampler2D mirror;
  uniform float phase, frameRatio;
  float rings(vec2 s){
    vec2 cell=floor(s);
    float birth=hash(cell);
    vec2 q=fract(s)-.5+vec2(hash(cell+4.),hash(cell-6.))*.5-.25;
    float age=fract(time*.7+birth*11.);
    float radius=length(q);
    return sin(133.*radius-age*34.)*smoothstep(.0,.07,age)*exp(-sq((radius-age*.38)*21.))
      *(1.-age)*step(.59,birth);
  }
  void main(){
    vec2 s=pos.xz;
    float x=pos.x-2.5-2.6*sin(.095*pos.z-1.2)-2.2*sin(.044*pos.z);
    float tr=abs(abs(x)-1.05);
    float track=1.-smoothstep(.18,.58,tr+.24*(n(s*2.2)-.5));
    float gravel=mist(s*15.), stone=n(s*73.);
    float mud=mist(s*vec2(1.36,.78));
    float ridge=n(s*vec2(12.,.89))*.4+.6*n(s*vec2(2.,3.));
    float road=1.-smoothstep(2.04,3.29,abs(x)+mud*.79+gravel*.4-.3);
    float channel=mist(s*vec2(.91,.34));
    float damp=track*.184+.106*ridge+.54*mud+.13*gravel+.208*channel;
    float puddle=smoothstep(.639,.715,damp)*road;
    float grass=mist(s*vec2(6.5,2.7));
    vec3 tint=mix(vec3(.162,.157,.094)*(.38+grass+gravel*.41),vec3(.387,.298,.246)*(.33+mud*.26+gravel*.64+.25*stone),road);
    tint*=1.-.38*track*road;
    vec3 L=normalize(lamp-pos);
    float illumination=power>.001 ? shadow(pos+vec3(0.,.09,0.)) : 1.;
    float key=illumination*power*1.16*L.y;
    float wet=road*(.117+.35*damp+.615*puddle);
    vec3 shade=vec3(.187,.173,.217)+power*vec3(.083,.074,.13);
    vec3 bounce=vec3(.99,.491,.225)*(.44*exp(-length(s-vec2(-10.3,4.8))*.28));
    vec3 earth=tint*(shade+key*vec3(.72,.67,.91)+bounce);
    earth*=1.+.24*(gravel-.5)+.33*(stone-.5);
    earth+=vec3(.07,.052,.033)*road*smoothstep(.65,.82,gravel)*(.48+.74*power);
    earth+=vec3(.31,.124,.037)*road*exp(-abs(pos.x+.36)*1.4-.144*abs(pos.z-1.))*(.28+ridge);
    // A mirror camera underneath the ground sees the same clouds and windows.
    vec2 uv=gl_FragCoord.xy/(size*frameRatio);
    uv.y=2.*(1.-centre.y/size.y)-uv.y;
    float ripple=rings(s*2.6);
    float rough=mix(.076,.018,puddle);
    uv.x+=(gravel+ridge-1.)*.064 + ripple*.028;
    uv.y+=((stone+gravel-1.)*rough+ripple*.05)*road;
    vec3 reflection=texture2D(mirror,clamp(uv,.002,.998)).rgb;
    float f=.25+.6*pow(1.-normalize(cameraPosition-pos).y,2.);
    float tyre=step(.86,fract((pos.z+.43*abs(tr-.14))*6.))*track;
    earth*=1.-.18*tyre;
    earth=mix(earth,reflection,sat(wet*wet*(f+.164)));
    float flare=exp(-sq((s.x-lamp.x*(cameraPosition.z-s.y)/cameraPosition.z)*.22));
    earth+=vec3(.29,.26,.46)*power*wet*wet*flare*illumination*(.66+.61*ridge);
    earth+=vec3(.173,.17,.211)*puddle*ripple*(.44+.47*power);
    gl_FragColor=vec4(distanceTint(earth),1.);
  }
`
