import { jewel } from './jewels'
import { transmission } from './optics'

export const sampleGlass =
  jewel +
  transmission +
  /* glsl */ `
uniform vec4 uWater,uMud;
uniform float uCloud,uSlip;
uniform sampler2D uLabel;
vec3 earth(vec3 p,vec3 n,float rim) {
  vec2 q=vec2(p.x+.63*p.y+p.z*.61,p.y+.52*p.z);
  float grit=grain(q*14.);
  float dust=clouds(q*.97);
  float shell=smoothstep(.79,.933,grain(q*9.1)*.87+.26*dust);
  float sand=grain(q*vec2(.47,6.64));
  float band=clouds(vec2(q.x*.21,1.23*p.y+dust));
  vec3 base=mix(vec3(.047,.033,.024),vec3(.236,.151,.081),.42*dust+.42*band+.18*sand);
  base+=shell*vec3(.225,.218,.152);
  float spread=sat(dot(n,keyDir()));
  return base*(.649+.54*grit+.12*dust)*(.675+spread)*(.53+.47*smoothstep(-26.,-17.,p.y))
    +vec3(.062,.034,.017)*exp(-abs(rim)*.61);
}
vec3 contents(vec3 V,vec3 worldN,vec3 N,mat3 basis) {
  vec3 p=vRaw;
  vec3 ray=-V*basis;
  vec3 inside=refract(ray,N,1./1.52);
  float a=dot(inside.xz,inside.xz),b=dot(p.xz,inside.xz);
  float disc=b*b-a*(dot(p.xz,p.xz)-155.077209);
  float near=(-b-sqrt(max(0.,disc)))/max(.0001,a);
  vec3 start=p+inside*max(.0,near);
  if(p.y< -25.34&&inside.y>.01){
    start=p+inside*((-25.34-p.y)/inside.y);
    disc=155.077209-dot(start.xz,start.xz);
  }
  bool wall=disc<0.||start.y>14.3||start.y< -25.355;
  vec2 raw=vec2(atan(p.x,p.z)*12.,p.y);
  float stripe=grain(raw*21.);
  vec3 ll=normalize(vec3(start.x,0.,start.z));
  if(start.y< -25.313)ll=vec3(0.,-1.,0.);
  float m=dot(start,uMud.xyz)-uMud.w;
  float w=dot(start,uWater.xyz)-uWater.w;
  float soil=m-.197*(noise(raw*1.67)-.5)-.352*(clouds(raw*.286)-.5);
  vec3 dir=refract(inside,ll,1.517/(w<0.?1.333:1.));
  vec3 through=basis*dir;
  float s=dot(dir.xz,dir.xz);
  float proj=dot(start.xz,dir.xz);
  float reach=max(.0,-2.*proj/max(.0001,s));
  if(start.y< -25.313)reach=24.;
  vec3 shifted=behind((through.xy+V.xy)*.511);
  vec3 air=shifted*.787+vec3(.026,.042,.046);
  vec3 water=shifted*vec3(.38,.49,.426)+vec3(.047,.066,.048)*(.516+.549*stripe);
  float hit=w<0.?1.:0.;
  if(w>0.&&dot(dir,uWater.xyz)<-.0001)hit=smoothstep(.0,3.,reach+w/dot(dir,uWater.xyz));
  vec3 c=mix(air,water,hit);
  if(m>0.&&dot(dir,uMud.xyz)<-.0001) {
    float dist=-m/dot(dir,uMud.xyz);
    vec3 at=start+dist*dir;
    float ground=smoothstep(.0,.31,reach-dist);
    c=mix(c,earth(at,basis*uMud.xyz,dist)*(.76+.12*stripe),ground*.85*exp(-dist*.012));
  }
  float fog=exp(-abs(m)*.539);
  float mote=grain((p.xy+p.z*.762+uSlip*1.98*uWater.xy)*6.16);
  c=mix(c,vec3(.152,.104,.058),hit*(.123+.37*uCloud+.281*fog));
  c+=vec3(.289,.209,.121)*smoothstep(.818,.931,mote)*hit*(fog+.731*uCloud);
  c=mix(c,earth(start,worldN,m),1.-smoothstep(-.07,.075,soil));
  float airLine=exp(-abs(w+.174)*8.)+.31*exp(-abs(w-.322)*5.);
  c+=vec3(.156,.208,.192)*airLine*smoothstep(-.15,.21,m);
  float lip=smoothstep(12.02,14.32,start.y)+1.-smoothstep(-25.5,-24.34,start.y);
  float wet=wall?1.:sat(lip);
  c=mix(c,.612*air+vec3(.063,.105,.092)*stripe,wet);
  return c;
}
void main(){
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN);
  vec3 p=vRaw;
  float k=floor(vKind+.5);
  vec2 uv=vec2(atan(p.x,p.z),p.y);
  float grit=grain(vec2(14.*uv.x,uv.y)*22.);
  float stain=clouds(vec2(7.*uv.x,uv.y)*.681);
  vec3 c;
  if(k==731.){
    float d=length(p.xz);
    vec3 black=vec3(.023,.015,.011)*(.584+.714*grit+.511*stain);
    N=normalBump(vP,N,(grit-.5)*vUnit*.0061);
    c=surface(N,V,black,.284+.09*grit,.186,illumination(N),1.);
    c+=.036*reflected(reflect(-V,N),.296,vOffset/47.);
    if(p.y>28.276)c*=.947+.079*cos(d*32.);
  }else if(k==732.){
    vec2 ink=vec2((uv.x-.473)/2.15+.5,(p.y-7.516)/6.81+.5);
    vec3 tint=mix(vec3(.65,.485,.297),vec3(.803,.732,.513),stain);
    float line=1.-smoothstep(.037,.106,abs(p.y-4.416));
    tint=mix(tint,vec3(.556,.219,.084),.863*line);
    float pencil=texture2D(uLabel,ink).a;
    tint=mix(tint,vec3(.033,.026,.023),pencil*.893);
    N=normalBump(vP,N,(grit-.5)*vUnit*.019);
    c=surface(N,V,tint*(.873+.219*grit),.726,.033,illumination(N),1.097);
  }else{
    mat3 basis=mat3(vTangent,vUpright,cross(vTangent,vUpright));
    c=contents(V,N,normalize(vFace),basis);
    float d=sat(dot(N,V));
    vec3 R=reflect(-V,N);
    vec3 env=reflected(R,.071,vOffset/42.);
    float fresnel=.043+.957*pow(1.-d,4.);
    float sash=exp(-sq((R.x+.659)/.041))*smoothstep(.211,.68,R.z);
    float strip=exp(-sq((R.x-.747)/.134))*smoothstep(.016,.54,R.z);
    float heel=(1.-smoothstep(-27.,-24.95,p.y));
    c=mix(c,env,fresnel+.089*heel);
    c+=vec3(.331,.419,.426)*(sash*.968+strip*.476);
    c+=vec3(.961,.947,.827)*.636*pow(sat(dot(R,keyDir())),106.);
    c*=.42+.58*smoothstep(.0,.79,17.68-p.y);
    c+=vec3(.047,.076,.068)*heel*(.774+.26*grit);
  }
  gl_FragColor=vec4(grade(c),1.);
}
`
