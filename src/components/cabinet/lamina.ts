import { jewel } from './jewels'

export const lamina =
  jewel +
  /* glsl */ `
// The leaf grows a binary fan of veins. Each pair follows the parent
// line until its branching radius, which varies from sector to sector.
float veinAt(vec2 uv,float width,float radius) {
  float branches=4.;
  float vein=0.;
  for(int i=0;i<6;i++) {
    float n=floor(uv.x*branches);
    float reach=uv.y-.04*hash(vec2(n,branches));
    float pivot=exp2(float(i)*.767)*.039-.018;
    float ease=smoothstep(.0,.83,(reach-pivot)/(.031+pivot*.76));
    float d=abs(abs(fract(uv.x*branches)-.5)-.25*ease);
    float v=1.-smoothstep(.0,max(.013,min(.39,.038*branches/radius+width*branches*.59)),d);
    float selected=smoothstep(pivot*.93,pivot+.016,reach)*(1.-smoothstep(pivot*1.697+.007,pivot*1.79+.023,reach));
    if(i==5)selected=smoothstep(pivot*.91,pivot+.036,reach);
    vein=max(vein,selected*v*(.82+.18*hash(vec2(n,17.))));
    branches*=2.;
  }
  return vein;
}
void main(){
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.);
  vec3 V=normalize(cameraPosition-vP);
  bool stalk=vKind<195.;
  vec2 p=vRaw.xy;
  float angle=vWear/16.;
  float radius=sat((vKind-200.)/448.);
  float vein=veinAt(vec2(angle,radius),fwidth(angle),max(4.,68.*radius));
  float grit=grain(p*12.);
  float foxing=clouds(p*1.26);
  float pigment=clouds(vec2(angle*19.,radius*4.2));
  float stains=clouds(p*.29);
  float field=grain(vec2(angle*324.,radius*13.42));
  float shade=sat(.164+.528*pigment+.227*field+.136*stains);
  float lip=1.-smoothstep(.015,.091,(1.-radius)+.086*(foxing-.5));
  float speck=smoothstep(.639,.76,(.768*foxing+.171*grit+.136*stains));
  float edge=sat(.338*lip+.75*speck*lip+smoothstep(.61,.935,foxing)*.736+.119*speck);
  float green=1.-smoothstep(.05,.64,radius*.823+.41*shade);
  vec3 tint=mix(vec3(.442,.183,.012),vec3(1.045,.764,.081),shade);
  tint=mix(tint,vec3(.203,.181,.019),green);
  tint=mix(tint,vec3(.212,.061,.006),edge);
  tint*=mix(1.,.653,.38*vein+.65*(1.-field))*(.82+.246*grit);
  float h=.029*vein+.017*field+.017*(grit-.5);
  float sun=.442+.684*uState;
  if(stalk) {
    tint=mix(vec3(.193,.086,.017),vec3(.812,.542,.117),grit*.36+stains*.81);
    h=.016*(grit-.5);
  }
  vec3 n=normalBump(vP,N,h*vUnit);
  vec3 c=surface(n,V,tint,.539,.047,illumination(N),1.087);
  if(!stalk) {
    float filterLight=(.36+.64*radius)*(.89+.18*foxing)*(1.-edge*.96);
    vec3 amber=vec3(1.537,.724,.031)*mix(.422,1.38,shade);
    float veins=mix(.816,.246,uState);
    c+=sun*filterLight*amber*mix(1.,veins,vein);
    c+=vec3(.186,.133,.031)*vein*(1.-uState);
    c*=.936+.154*stains;
  }
  gl_FragColor=vec4(grade(c),1.);
}
`
