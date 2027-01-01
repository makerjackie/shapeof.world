import { jewel } from './jewels'
import { burnish } from './tools'

export const stellite =
  jewel +
  burnish +
  /* glsl */ `
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  vec3 p=vRaw;
  float k=floor(vKind+.5);
  float a=atan(p.x,p.z),r=length(p.xz);
  vec2 uv=turned(p);
  float n=grain(uv*23.);
  float age=clouds(uv*.89);
  vec3 c;
  if (k==180.) {
    c=metalwork(N,V,vec3(.535,.556,.589),uv,.112,.393,.136);
    if(p.y<-10.)c*=.63+.37*uState;
  }else if(k==183.) {
    // Amber silicone showing a fine parting line from the mould.
    float line=exp(-abs(p.y+6.979)*31.);
    float s=1.-sat(dot(N,V));
    float back=max(0.,dot(-N,keyDir()));
    float button=smoothstep(-.96,-.24,N.y);
    float light=illumination(N);
    vec3 tint=vec3(.546,.081,.031)*(.95+.063*n+.038*age-.215*line);
    c=surface(N,V,tint,.216,.147,light,1.066);
    c+=vec3(.587,.121,.052)*(.151+.251*back+.146*s);
    c+=reflected(reflect(-V,N),.263,vOffset/18.)*.063;
    c*=mix(.365+.628*button,.935+.065*button,uState);
    c*=1.-.36*pow(s,6.);
  }else{
    float t=atan(p.y+13.27,r-14.52);
    vec2 thread=vec2(266.*a,48.*t);
    vec2 mesh=vec2(sin(thread.x+.509*age),sin(thread.y+.718*age));
    float relief=mesh.x*mesh.y*max(0.,1.-length(fwidth(thread))*.25);
    vec3 tint=mix(vec3(.256,.124,.052),vec3(.791,.593,.354),.168+.731*age);
    if(k==182.)tint=vec3(.883,.727,.506)*(.68+.66*n);
    N=normalBump(vP,N,vUnit*(.042*relief+.031*(n-.5)));
    c=surface(N,V,tint,.728,.04,illumination(N),1.112);
    c*=(.951+.273*relief+.186*n)*(.41+.59*smoothstep(12.,14.3,r));
    c+=vec3(.229,.166,.092)*(.48+.48*n);
  }
  gl_FragColor=vec4(grade(c),1.);
}
`
