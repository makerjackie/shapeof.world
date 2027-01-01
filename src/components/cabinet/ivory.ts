import { jewel } from './jewels'

export const ivory =
  jewel +
  /* glsl */ `
float roundJoin(float a,float b,float k) {
  float f=sat(.5+.5*(b-a)/k);
  return mix(b,a,f)-k*f*(1.-f);
}
float pulp(vec2 p) {
  float s=p.x<0.?-1.:1.;
  float t=sat((1.432-p.y)/(s<0.?8.707:8.295));
  float x=1.45+2.25*t+.52*sin(t*PI)+.141*s*t;
  float d=abs(p.x-s*x)-.43*(1.-.91*t);
  d=max(d,p.y-2.91);
  vec2 q=p-vec2(.076,3.396);
  float top=1.084+.67*exp(-sq((abs(q.x)-1.251)/.47))-.109*p.x;
  float chamber=pow(pow(abs(q.x/1.92),3.)+pow(abs(q.y/top),3.),1./3.)-1.;
  return roundJoin(d,chamber,.69);
}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  float light=illumination(N);
  vec3 p=vRaw;
  vec2 uv=p.xy+.437*p.z;
  float grit=grain(uv*27.),spot=clouds(uv*2.32);
  float neck=2.405+.19*cos(.71*p.x+.68*p.z)-.28*abs(p.z)/3.4;
  float crown=smoothstep(-.129,.221,p.y-neck);
  float ridge=grain(vec2(151.*p.x,6.57*p.y));
  float lines=grain(uv*vec2(63.,3.61));
  vec3 root=mix(vec3(.27,.116,.033),vec3(.776,.468,.209),.164+.754*spot+.16*lines);
  float groove=exp(-sq((p.z+.062*sin(p.x*2.77))/.193))*exp(-sq((p.y-6.06)/.194));
  float cusp=exp(-sq((p.x-.271*p.z)/.219))*exp(-sq((p.y-6.21)/.202));
  float edge=smoothstep(4.84,7.371,p.y);
  vec3 shell=mix(vec3(.732,.536,.269),vec3(.84,.802,.704),smoothstep(2.73,5.07,p.y));
  shell=mix(shell,vec3(.593,.661,.731),edge*.56);
  shell*=(.898+.144*spot+.068*grit+.034*ridge)*(1.-.39*groove-.273*cusp);
  vec3 tint=mix(root,shell,crown);
  float gloss=.03+.072*crown;
  float rough=.56-.311*crown+.093*spot;
  float height=(.004*(lines-.5)+.006*(spot-.5)+.0015*(grit-.5))*(1.-.8*crown);
  bool section=vKind>170.5;
  float core=0.;
  if(section){
    vec2 q=p.xy;
    float distance=pulp(q)+.037*(spot-.5);
    core=1.-smoothstep(-.063,.063,distance);
    float crease=1.-smoothstep(.023,.097,abs(distance));
    float band=length(vec2(p.x*.91,(p.y-3.861)*1.08))+.19*(spot-.5);
    float border=smoothstep(2.589,2.915,band)*smoothstep(1.937,3.627,p.y);
    float rings=sin(183.*distance+spot*6.)*max(0.,1.-fwidth(distance)*48.);
    tint=mix(vec3(.763,.484,.222),vec3(.891,.795,.609),border);
    tint*=.93+.036*rings+.132*grit;
    tint=mix(tint,mix(vec3(.158,.023,.009),vec3(.796,.244,.129),.83*spot+.143*grit),core);
    tint*=1.-.41*crease;
    rough=.527;gloss=.033;
    height=.004*grit-.024*crease-.067*core;
  }
  N=normalBump(vP,N,vUnit*height);
  vec3 c=surface(N,V,tint,rough,gloss,light,1.061);
  float transmitted=smoothstep(.08,.89,1.-sat(dot(N,V)));
  vec3 scatter=mix(vec3(.563,.328,.157),vec3(.854,.757,.599),crown);
  float soft=.123+.077*max(0.,dot(-N,keyDir()));
  c+=scatter*(soft+.133*transmitted)*(.41+.59*light)*(1.-core);
  if(!section) {
    c+=crown*.135*reflected(reflect(-V,N),.183,vOffset/uSpan);
    float space=smoothstep(.08,1.163,abs(p.x));
    c*=mix(.415,1.,max(space,smoothstep(1.18,1.886,p.y)));
  }
  gl_FragColor=vec4(grade(c),1.);
}
`
