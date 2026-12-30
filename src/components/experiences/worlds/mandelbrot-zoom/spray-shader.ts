// The water is a second exposure of the same sky, without the rock.
// Light accumulates where each bead started, never where it flew away.
export const exposure = `
uniform sampler2D seeds, signalMap;
uniform float rainfall, pouring, liftCoast, pad;

float developed(ivec2 cell) {
  vec2 s=texelFetch(seeds,clamp(cell,ivec2(0),textureSize(seeds,0)-1),0).xy;
  float stop=mix(1.19,.22+.19*min(s.y,5.)+.11*log2(max(1.,s.y-4.)),step(.5,s.y));
  return smoothstep(-.04,1.04,rainfall-s.x-stop);
}

// Diffusion between four nearby origins feathers the end of a stroke.
// It affects the reveal time only. No smoothing of the coastline.
float wetFilm(vec2 p) {
  ivec2 cell=ivec2(floor(p));
  vec2 f=smoothstep(0.,1.,fract(p));
  return mix(mix(developed(cell),developed(cell+ivec2(1,0)),f.x),
    mix(developed(cell+ivec2(0,1)),developed(cell+ivec2(1,1)),f.x),f.y);
}

vec3 reveal(vec3 scene,vec2 p) {
  vec2 seaUV=vec2(p.x,1.-p.y);
  vec3 water=texture(other,seaUV).rgb;
  if (pouring<0.) return mix(scene,water,-pouring);
  vec2 cells=vec2(textureSize(seeds,0));
  ivec2 cell=ivec2(min(cells-1.,p*cells));
  vec4 source=texelFetch(seeds,cell,0);
  float age=rainfall-source.x;
  // Only feather the advancing front. The starting points and the
  // per-pixel escape measurement stay at their original coordinates.
  vec2 drift=texture(grain,(p*cells*1.29+.5)/256.).rg-.5;
  float density=wetFilm(p*cells-.5+.69*drift);
  if(age<0. && density<.0001) return water;
  float flight=source.y;
  float escaped=step(.5,flight);
  float settle=mix(1.19,.22+.19*min(flight,5.)+.11*log2(max(1.,flight-4.)),escaped);
  float t=age-settle;
  float wet=smoothstep(-.09,.15,t);
  vec2 q=(p*cells-vec2(cell)-source.zw);
  float d=length(q);
  float shine=escaped*log2(1.+flight)/10.2;
  float glint=exp(-4.5*abs(t));
  float spark=1.-smoothstep(.065,.30,d);
  float wake=1.-smoothstep(.006,.047,abs(d-.07-.82*fract(age*1.3)));
  vec3 warm=vec3(1.,.657,.269);
  vec3 point=mix(warm,vec3(1.,.975,.84),sat(shine*1.6));
  vec3 drops=water*(1.-.53*density);
  float spot=1.-smoothstep(.09,.54,d);
  drops=mix(drops,vec3(.009,.012,.015),spot*wet*(1.-escaped));
  drops+=point*(.23+1.84*shine+glint*.85)*escaped*(spark+.25*exp(-8.*d*d))*wet;
  if(age>0.) drops+=warm*exp(-10.*age)*(.18*wake+spark*.62);
  // Supersampled origins replace the coarse ones at the exact same
  // camera, followed by relief. The dark shoreline never has to move.
  float value=texture(signalMap,seaUV/pad).r;
  float sea=smoothstep(.0,.08,value);
  vec3 stone=vec3(.006,.008,.015)+scene*.098;
  vec3 gold=vec3(1.,.75,.37);
  vec3 aqua=vec3(.052,.326,.325);
  vec3 light=stone+(water*.69+aqua*.39)*sea;
  light+=gold*value*(.07+1.16*value)+vec3(.85,.94,.91)*smoothstep(.29,.66,value)*.68;
  float mass=smoothstep(.07,1.,density);
  float develop=mix(.75,1.,smoothstep(1.9,3.62,pouring));
  vec3 plate=mix(drops,light,mass*develop);
  plate+=gold*(1.-mass)*wet*value*value*.88*spark;
  plate+=point*(.17+.74*value)*escaped*sea*mass*spark*(1.-smoothstep(4.1,5.24,pouring));
  return mix(plate,scene,liftCoast);
}
`

// Thousands of simultaneous critical orbits. The lens shows the deposited
// light, these point sprites show the beads themselves. They stop being
// followed after the first few jumps, even if their calculation continues.
export const beadsVertex = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D seeds;
uniform float rainfall, pixel, radius;
uniform vec2 size, home, anchor, span, turn;
out float alive, pulse, warm;

vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
void main(){
  ivec2 cells=textureSize(seeds,0);
  ivec2 cell=ivec2(gl_VertexID%cells.x,gl_VertexID/cells.x);
  vec4 seed=texelFetch(seeds,cell,0);
  float age=rainfall-seed.x;
  gl_Position=vec4(3.,3.,0.,1.);
  gl_PointSize=1.;
  if(age<0. || age>1.59)return;
  vec2 start=(vec2(cell)+seed.zw)/vec2(cells);
  start.y=1.-start.y;
  vec2 c=home+mul((start-anchor)*span,turn);
  float j=max(0.,age-.21)/.19;
  int k=int(floor(j));
  if(seed.y>.5 && float(k)>=seed.y) return;
  vec2 z=c;
  for(int i=0;i<k;++i)z=mul(z,z)+c;
  float t=fract(j);
  float lift=4.*t*(1.-t);
  vec2 next=mul(z,z)+c;
  vec2 pos=mix(z,next,smoothstep(.02,1.,t));
  vec2 at=anchor+mul(pos-home,turn*vec2(1.,-1.))/span;
  at.y+=(lift*radius*2.8+pow(max(0.,1.-age/.18),2.)*(8.+19.*seed.z))/size.y;
  gl_Position=vec4(2.*at-1.,0.,1.);
  alive=(1.-smoothstep(.65,1.58,age))*smoothstep(.0,.08,age);
  alive*=mix(.98,.65,smoothstep(.21,.63,age));
  pulse=lift;
  warm=seed.w;
  gl_PointSize=radius*pixel*(2.85+.61*lift)*(.9+.26*seed.w);
}`

export const beadsFragment = `#version 300 es
precision highp float;
in float alive, pulse, warm;
out vec4 colour;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float d=length(q);
  if(d>1.) discard;
  vec2 v=q*1.43;
  vec3 n=vec3(v,sqrt(max(.0,1.-dot(v,v))));
  float glint=pow(max(.0,dot(n,normalize(vec3(.37,-.5,.76)))),14.);
  float caustic=pow(max(.0,dot(n,normalize(vec3(-.54,.64,.55)))),4.);
  float rim=exp(-172.*(d-.598)*(d-.598));
  vec3 gold=mix(vec3(.85,.92,1.),vec3(1.,.69,.27),warm);
  vec3 bead=vec3(.078,.093,.11)+gold*(.34-.39*v.y+.15*pulse);
  bead+=vec3(1.,.99,.88)*glint*2.7+gold*(.94*caustic+.99*rim);
  colour=vec4(bead,alive*(1.-smoothstep(.54,.77,d)));
}`
