import { jewel } from './jewels'
import { transmission } from './optics'

export const burnish = /* glsl */ `
float stroke(vec2 p,vec2 a,vec2 b) {
  vec2 t=b-a;
  return length(p-a-t*sat(dot(p-a,t)/dot(t,t)));
}
vec2 turned(vec3 p){
  vec2 uv=vec2(atan(p.x,p.z)*length(p.xz),p.y);
  if(abs(vFace.y)>.85)uv=p.xz;
  return uv;
}
// Roughness, grind direction and the raised side of fine scratches.
vec3 metalwork(vec3 normal,vec3 V,vec3 tint,vec2 uv,float rough,float scratch,float fill){
  float fleck=grain(uv*11.4);
  vec2 rubs=texture2D(uNoise,spin(uv,.24)*.053).ba;
  float file=grain(uv*vec2(14.,.21));
  float blemish=clouds(uv*.41);
  float lip=rubs.r-rubs.g;
  float b=.00271*scratch*(lip+.624*(file-.5)+.365*(fleck-.53))+.004*blemish;
  float wear=smoothstep(.081,.392,dot(abs(vFace),vec3(1.))-1.);
  vec3 N=normalBump(vP,normal,b*vUnit);
  float grain=.564*fleck+.436*file;
  float r=clamp(rough+.082*(1.-grain)+.133*(blemish-.5)-.093*wear+.21*rubs.g,.078,.613);
  float lit=illumination(normal);
  vec3 R=reflect(-V,N);
  float mark=.72+.19*grain+.174*blemish+.21*lip+.14*wear;
  vec3 col=surface(N,V,mark*tint,r,.813,lit,.228);
  vec3 window=reflected(R,r,vOffset/uSpan);
  float glint=pow(sat(dot(R,keyDir())),21.);
  col+=tint*((.074+.078*grain)*window+glint*.54*lightColor()+vec3(.17,.182,.204)*fill);
  return col;
}
`
export const toolMetal =
  jewel +
  burnish +
  /* glsl */ `
float number16(vec2 p){
  float one=min(stroke(p,vec2(-2.22,.83),vec2(-1.3,1.61)),stroke(p,vec2(-1.3,1.61),vec2(-1.3,-1.667)));
  float six=min(abs(length((p-vec2(1.16,-.71))*vec2(1.05,1.))-.968),
    stroke(p,vec2(.319,-.33),vec2(1.631,1.731)));
  return 1.-smoothstep(.139,.223+fwidth(p.x)*.58,min(one,six));
}
void main(){
  float k=floor(vKind+.5);
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.);
  vec3 V=normalize(cameraPosition-vP);
  vec3 p=vRaw;
  bool fork=k==110.||k==111.;
  bool plug=k>=113.&&k<=119.;
  vec2 q=abs(vFace.z)>.52?p.xy:p.zy;
  if(k>=111.)q=turned(p);
  vec3 steel=vec3(.539,.602,.666),brass=vec3(.73,.382,.092);
  float grit=grain(q*10.31),blot=clouds(q*.71),patina=clouds(q*1.92);
  float rough=.191,scuff=.71,fill=.089;
  vec3 tint=steel;
  if(k==100.||k==101.||k==102.) {
    float old=smoothstep(.438,.843,.61*blot+.26*patina+.13*grit);
    tint=mix(vec3(.88,.504,.172),vec3(.213,.086,.011),old);
    if(k==101.)tint=vec3(.96,.636,.281);
    if(k==102.)tint*=.412;
    rough=.159+.15*old;
    scuff=.932;
  }
  if(k==103.) {
    tint*=.618+.32*patina;
    rough=.258;
  }
  if(k==104.||k==106.){
    float hone=grain(q*vec2(48.,1.43));
    tint=vec3(.816,.875,.891)*(.87+.23*hone);
    scuff=.354;
    rough=.107;
    fill=.439;
  }
  if(k==105.){tint=vec3(.028,.018,.013);rough=.385;}
  if(fork){
    float longGrain=grain(q*vec2(21.,.53));
    float oil=smoothstep(.482,.714,blot);
    tint*=.891+.17*longGrain-.19*oil;
    rough=.171+.093*oil;
    fill=.431+.71*(1.-uHand);
  }
  if(plug) {
    float end=1.-smoothstep(-31.,-18.,p.y);
    float wear=smoothstep(.512,.731,.531*blot+.304*patina+.165*grit+.14*end);
    float heat=smoothstep(.238,.691,blot*.49+.29*patina+.22*grit+.124*end);
    tint=k==115.?brass:steel;
    tint=mix(tint*.776,vec3(.194,.109,.052),heat*.795);
    tint=mix(tint,vec3(.132,.039,.007),wear*.787);
    rough=.233+.25*wear;
    scuff=1.43+1.48*wear;
    if(k==116.||k==119.){
      tint*=.13+.87*smoothstep(-34.,-21.,p.y);
      float radius=length(p.xz);
      float crest=smoothstep(7.87,8.68,radius);
      tint+=vec3(.24,.19,.13)*crest*(.26+.74*grit);
      rough-=.135*crest;
    }
  }
  if(k==122.)tint=vec3(.023,.016,.013);
  if(k==123.) {
    float stain=smoothstep(.268,.727,blot);
    tint=mix(vec3(.932,.642,.242),brass*.39,stain);
    tint*=.61+.39*smoothstep(4.41,4.81,length(p.xz));
  }
  if(k==124.)tint=vec3(.222,.218,.192);
  if(k==125.){tint=vec3(.061,.044,.033);rough=.395;}
  vec3 c=metalwork(N,V,tint,q,rough,scuff,fill);
  if(k==117.||k==118.) {
    float soot=k==118.?.57+.34*blot:exp(-abs(p.y-8.)*.31)*(.31+.76*blot);
    tint=mix(vec3(.822,.764,.624)*(.97+.051*grit),vec3(.094,.037,.006),soot);
    float print=number16(q-vec2(0.,13.61));
    float rule=1.-smoothstep(.099,.172+fwidth(p.y)*.35,abs(abs(p.y-13.61)-3.495));
    vec3 oxide=vec3(.208,.028,.006);
    tint=mix(tint,oxide,(.96-.196*grit)*max(print,rule));
    vec3 n=normalBump(vP,N,.0032*(patina+.16*grit)*vUnit);
    c=surface(n,V,tint,.159,.069,illumination(N),1.14);
    c+=.145*tint;
    float w=dot(reflect(-V,n),normalize(vec3(-.762,.12,.73)));
    c+=vec3(.711,.64,.617)*pow(sat(w),117.);
  }
  if(plug){
    float gap=length((p-vec3(0.,-37.22,.84))*vec3(.93,1.,.93));
    c+=vec3(.308,.56,1.46)*uState*(1.45*exp(-gap*.43)+1.63*exp(-gap*2.));
  }
  if(k==121.)c=vec3(4.73,6.73,11.);
  if(fork){
    vec3 R=reflect(-V,N);
    // Flat, draw-filed prongs. The window bar should pass across the
    // steel as the fork turns. Only a thin arris catches the bright pane.
    float bevel=smoothstep(.038,.31,dot(abs(vFace),vec3(1.))-1.);
    float side=1.-smoothstep(.18,.82,abs(vFace.z));
    float prong=k==110.?1.:0.;
    float wire=grain(q*vec2(5.13,.064));
    float reflection=vOffset.y*.017+.77*R.y+.37*R.x-.04;
    float pane=exp(-sq((reflection-.04)/.252))+.72*exp(-sq((reflection+.37)/.073));
    float dark=1.-.83*exp(-sq((reflection-.48)/.196));
    float grain=.69+.26*wire+.12*grit+.073*patina;
    float sky=exp(-sq((R.x-.65)/.22));
    float roll=.34+.23*smoothstep(-.09,.89,R.y);
    c*=mix(.707,(.26+.74*dark)*roll,prong)*mix(1.,.325,prong*side)*grain;
    c+=vec3(.42,.487,.584)*(.32+.14*grit)*sky;
    c+=mix(vec3(.826,.713,.537),vec3(.678,.785,.907),.61+.21*R.y)*pane*grain*(.56-.44*side)*(.31+.69*prong);
    c+=prong*bevel*vec3(.677,.713,.776)*(.53+.4*wire)*(.79+.54*R.y);
    c+=vec3(.131,.16,.212)*abs(uSwing)*smoothstep(14.,51.,p.y);
    c+=vec3(.064,.078,.091)*(1.-uHand)*uNight;
  }
  gl_FragColor=vec4(rolled(c),1.);
}
`

// Two glass surfaces of a hollow incandescent envelope surround air.
// The filament is drawn in its actual three-dimensional location.
export const envelope =
  jewel +
  transmission +
  /* glsl */ `
void main(){
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-vP);
  vec3 R=reflect(-V,N);
  vec3 dir1=refract(-V,N,1./1.52);
  vec3 r=refract(dir1,normalize(N+.049*V),1.52);
  float d=sat(abs(dot(V,N)));
  float f=.043+.957*pow(1.-d,3.);
  vec2 pane=R.xy/max(.02,abs(R.z))+vOffset.xy*.038;
  pane=spin(pane,-.24);
  float w=rectangle(pane-vec2(-.84,.36),vec2(.293,.673),.025);
  float bars=smoothstep(.029,.074,min(abs(pane.x+.91),abs(pane.y-.46)));
  float sun=(1.-smoothstep(-.054,.052,w))*(.25+.75*bars);
  vec3 spec=lightColor()*sun*(gl_FrontFacing?2.87:.57);
  spec+=room(R,.12)*.14;
  vec3 field=behind((r.xy+V.xy)*.225);
  float stripe=exp(-sq((R.x+.632)/.061))*smoothstep(.063,.46,R.z);
  float hot=exp(-sq((R.x-.734)/.169))*smoothstep(.012,.59,R.z);
  float glint=pow(sat(dot(R,keyDir())),175.);
  float grit=grain(vRaw.xy*16.);
  float stem=step(126.5,vKind);
  float alpha=sat((.036+.36*spec.g+.214*stripe+.423*hot+glint+.27*stem+.701*f)*(gl_FrontFacing?1.:.62)*(.973+.044*grit));
  vec3 c=vec3(.054,.091,.087)*(.76+.24*grit)+.639*field+spec*(.511+.613*f);
  c+=vec3(.813,.921,1.056)*(hot*.39+stripe*.681+f*.536);
  c+=glint*lightColor()*4.6;
  gl_FragColor=vec4(grade(c),alpha);
}
`
