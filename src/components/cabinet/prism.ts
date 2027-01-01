import { jewel } from './jewels'
import { transmission } from './optics'

export const facets =
  jewel +
  transmission +
  /* glsl */ `
void axis(vec3 pos,vec3 d,vec3 n,float stop,inout vec3 wall,inout float end) {
  float m=dot(n,d);
  if(m<.000001)return;
  float t=(stop-dot(n,pos))/m;
  if(t>.00003&&t<end){end=t;wall=n;}
}
vec3 boundary(bool corner,vec3 p,vec3 d,out float distanceToFace){
  float t=1e5;
  vec3 n=vec3(0.);
  if(corner){
    // The axial component and radial component give dot(a,b)=0
    // for each pair of planes. A ray can also leave at the barrel.
    axis(p,d,vec3(0.,.81649658,-.57735027),8.313844,n,t);
    axis(p,d,vec3(.70710678,-.40824829,-.57735027),8.313844,n,t);
    axis(p,d,vec3(-.70710678,-.40824829,-.57735027),8.313844,n,t);
    axis(p,d,vec3(0.,0.,1.),14.4,n,t);
    float m=dot(d.xy,d.xy);
    float b=dot(d.xy,p.xy);
    float disc=b*b-m*(dot(p.xy,p.xy)-361.);
    if(m>.000001&&disc>=0.){
      float u=(sqrt(disc)-b)/m;
      if(u>.00003&&u<t){t=u;n=vec3(normalize(p.xy+u*d.xy),0.);}
    }
  }else{
    axis(p,d,vec3(0.,-1.,0.),10.8253175,n,t);
    axis(p,d,vec3(.8660254,.5,0.),5.4126588,n,t);
    axis(p,d,vec3(-.8660254,.5,0.),5.4126588,n,t);
    axis(p,d,vec3(0.,0.,1.),12.5,n,t);
    axis(p,d,vec3(0.,0.,-1.),12.5,n,t);
  }
  distanceToFace=t;
  return n;
}
float schlick(float c,float eta){
  float r=sq((1.-eta)/(1.+eta));
  return r+(1.-r)*pow(sat(1.-c),5.);
}
vec3 outside(vec3 d,vec3 V,vec3 offset){
  vec2 bend=d.xy/max(.22,abs(d.z)) + V.xy;
  vec3 roomSide=behind(bend*.389+offset.xy*.18);
  vec2 uv=(d.xy/max(.18,abs(d.z))+offset.xy*.63);
  vec2 w=spin(uv,.211)+vec2(.637,.051);
  float edge=rectangle(w,vec2(.534,.894),.037);
  float line=min(abs(w.y-.12),abs(w.x+.05));
  float pane=(1.-smoothstep(.018,.071,edge))*(.087+.913*smoothstep(.008,.049,line));
  vec3 env=mix(roomSide,vec3(.063,.145,.212),smoothstep(.172,1.36,d.y));
  env+=pane*mix(vec3(.711,1.24,1.76),vec3(1.836,.86,.37),smoothstep(.04,.89,-w.y));
  env+=vec3(.45,.28,.13)*exp(-sq((w.x-.72)/.05));
  env*=.62+.38*smoothstep(-.59,.31,d.y);
  return mix(env,reflected(d,.046,offset),smoothstep(-.3,.3,d.z));
}
void main(){
  bool corner=vKind>160.5;
  mat3 basis=mat3(vTangent,vUpright,cross(vTangent,vUpright));
  vec3 V=normalize(cameraPosition-vP);
  vec3 ray=-V*basis;
  vec3 N=normalize(vFace),outN=normalize(vN);
  vec3 c=vec3(0.);
  float retro=0.;
  float seam=0.;
  for(int j=0;j<3;j++) {
    float index=corner?vec3(1.45637,1.458406,1.463132)[j]:vec3(1.61503,1.62408,1.63208)[j];
    vec3 d=refract(ray,N,1./index);
    vec3 p=vRaw*.99993;
    float energy=1.-schlick(-dot(N,ray),index);
    vec3 light=(1.-energy)*outside(basis*reflect(ray,N),V,vOffset/uSpan);
    int hits=0;
    for(int k=0;k<7;k++) {
      float len;
      vec3 face=boundary(corner,p,d,len);
      if(len>94.)break;
      p+=len*d;
      energy*=exp(-len*.0027);
      vec3 exitRay=refract(d,-face,index);
      if (dot(exitRay,exitRay)>.01){
        float f=schlick(dot(face,exitRay),index);
        vec3 outsideLight=outside(basis*exitRay,V,basis*p/uSpan);
        if(corner&&face.z>.999&&hits==3&&dot(ray,exitRay)<-.99996){
          // A small bright source behind the eye comes back parallel
          // to the incident ray, including when the prism is rolled.
          float nearAxis=length(vOffset.xy/uSpan-vec2(-.035,.041));
          float spot=exp(-sq(nearAxis/.021));
          outsideLight+=vec3(.184,.223,.268)+vec3(4.,5.,6.)*spot;
          retro=max(retro,spot);
        }
        light+=energy*(1.-f)*outsideLight;
        energy*=f;
        if(energy<.049)break;
      }
      if(len<.741)seam=max(seam,.62*(1.-smoothstep(.0,.741,len)));
      if(face.z<-.57)hits++;
      d=reflect(d,face);
    }
    c[j]=light[j];
  }
  vec2 grainUV=abs(N.z)>.78?vRaw.xy:vec2(dot(vRaw.xy,normalize(N.xy+vec2(.001)).yx*vec2(1.,-1.)),vRaw.z);
  float grit=grain(grainUV*7.54);
  vec2 marks=texture2D(uNoise,grainUV*.018).ba;
  float inside=abs(dot(outN,V));
  float rim=1.-smoothstep(.04,.29,inside);
  float bright=pow(sat(dot(reflect(-V,outN),keyDir())),131.);
  if(corner){
    float x=atan(vRaw.x,vRaw.y);
    float edge=abs(sin(3.*x))*length(vRaw.xy);
    if(vKind<161.5){
      float joint=1.-smoothstep(.061,.25+fwidth(edge)*.48,edge);
      c=mix(c,vec3(.44,.56,.71),joint*.616);
      c+=vec3(.59,.793,.975)*exp(-abs(length(vRaw.xy)-18.45)*7.);
      c+=vec3(1.,.718,.406)*retro*.68;
    }
    if(abs(vKind-162.)<.1)c=mix(c,vec3(.474,.472,.411)*(.56+.68*grit),.856);
  }else{
    float border=vKind==160.&&abs(N.z)>.99?min((vRaw.y+10.8253),5.4127-dot(abs(vRaw)*vec3(1.,0.,0.)+vec3(0.,vRaw.y,0.),vec3(.866025,.5,0.))):12.5-abs(vRaw.z);
    float floorLight=1.-smoothstep(.11,.71,border);
    c+=vec3(.562,.851,1.)*(.68*floorLight+.24*seam);
    if(abs(N.z)>.95)c+=vec3(.07,.093,.112)*(.315+.68*grit);
  }
  c+=vec3(.19,.243,.297)*(.087+.166*marks.r+.44*rim)+bright*lightColor()*1.79;
  c*=mix(1.,.852,marks.g);
  gl_FragColor=vec4(grade(c),1.);
}
`
