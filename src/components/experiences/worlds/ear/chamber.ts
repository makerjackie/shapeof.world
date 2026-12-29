// Out-of-focus surroundings of the dissection. The projection of the partition
// and its penumbra share a local frame. The transmitted light uses the very
// same pressure-line samples as the overlying ribbon.
export const floorVertex = /* glsl */ `
varying vec2 local;
varying vec2 projected;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  float scale=cameraPosition.z/(cameraPosition.z-p.z);
  projected=p.xy*scale;
  local=position.xy*scale;
  gl_Position=projectionMatrix*viewMatrix*p;
}`

export const bed = /* glsl */ `
varying vec2 local, projected;
uniform sampler2D rail;
uniform float open;
uniform vec2 seedCentre;

// Defocused glints from small inclusions in the fluid.
float glints(vec2 q){
  vec2 cell=floor(q);
  vec4 f=texture2D(grain,(cell+.5)/256.);
  float radius=.05+.19*f.b;
  float r=length(fract(q)-.25-.5*f.xy)/radius;
  return (1.-smoothstep(.44,1.37,r))*smoothstep(.76,.996,f.a)*(.56+.44*f.b);
}

vec3 recess(vec2 q,vec4 stone,vec4 facets){
  vec2 d=q-vec2(.24,-.83);
  float r=length(d*vec2(.978,1.05));
  float contact=1.-smoothstep(3.1,5.22,r+.27*stone.g);
  contact*=1.-smoothstep(.0,.26,open);
  float bowl=r+.63*stone.r+.2*facets.b;
  float ridge=bell((bowl-5.41)/.96);
  float light=smoothstep(.0,6.6,q.y*.58-.6*q.x+.61*stone.g);
  float veins=abs(facets.a-.5);
  float density=.6+.41*stone.g+.15*facets.r-.28*veins;
  float key=(.14+.66*light)*density;
  vec3 c=mix(vec3(.064,.031,.023),vec3(.61,.375,.226),key);
  c+=vec3(.211,.107,.049)*ridge*(.26+.52*stone.b+.22*facets.a);
  c+=vec3(.141,.085,.045)*glints(q*.96+stone.rb*.11)*ridge;
  vec2 pea=q-seedCentre;
  float shade=bell(length((pea-vec2(1.12,-1.09))*vec2(.34,.36)))+.47*bell(length(pea)*.39);
  c*=1.-min(.87,shade)*(1.-smoothstep(.0,.21,open));
  c*=.833+.13*smoothstep(-.6,2.49,q.y);
  return c*(1.-contact*(.62+.16*stone.r));
}

vec3 fluid(vec2 q,vec4 stone,vec4 facets){
  float s=q.x/35.+.5;
  float y=q.y;
  vec2 far=projected*.08;
  float daylight=bell(length((far-vec2(.37,.84))*vec2(1.35,1.4)));
  // A soft second reflection from the far wall at the bottom of the scala.
  float back=bell((y-5.8+stone.g*1.85)/3.95);
  float front=bell((y+8.6-1.9*stone.g)/2.53);
  float layers=.64+.42*stone.b+.14*facets.g;
  vec3 deep=mix(vec3(.049,.036,.032),vec3(.087,.079,.073),stone.g);
  vec3 c=deep+vec3(.207,.218,.214)*(daylight+.29*back)*layers;
  c+=vec3(.29,.151,.07)*(.36*back+front*.53)*layers;
  float path=far.x-.36*far.y;
  vec4 ray=field(vec2(path*18.,far.y*.58));
  c+=vec3(.28,.222,.147)*pow(ray.r,2.)*(daylight*.35+.13*back);
  float shade=1.-smoothstep(13.5,19.5,abs(q.x-.85));
  c*=1.-.315*bell((y+1.41)/2.52)*shade;
  float bubbles=glints(projected*.28+3.)+.78*glints(projected*.52+1.22)
    +.64*glints(projected*.88-3.);
  c+=vec3(.39,.334,.241)*bubbles*(daylight+.29*front+.28*back+.065);
  float k=texture2D(rail,vec2(clamp(s,.0,1.),.875)).y;
  float m=texture2D(rail,vec2(clamp(s+.048,.0,1.),.875)).y;
  float n=texture2D(rail,vec2(clamp(s-.048,.0,1.),.875)).y;
  c+=vec3(.34,.144,.021)*bell(y/3.96)*sq(.52*k+.24*(m+n))*shade;
  return c;
}
void main(){
  vec2 p=projected/(1.+open*1.46);
  vec4 tissue=field(.28*p+2.34);
  vec4 cells=field(.92*p+1.46*tissue.rb);
  vec4 detail=field(2.76*p+cells.rb);
  vec4 body=mix(tissue,cells,.31);
  vec4 facets=mix(cells,detail,.34);
  vec3 c=mix(recess(projected,body,facets),fluid(local,body,facets),smoothstep(.03,.94,open));
  gl_FragColor=vec4(c,1.);
}`
