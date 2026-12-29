attribute vec4 finish, bend, turn;
attribute vec3 circle;
attribute float magnify;
uniform float age,withdraw,narrow;
uniform sampler2D relief;
varying vec4 patina;
varying vec2 stamp;
varying vec3 pos,world,norm;
varying float progress,detail;
vec3 spin(vec3 p,vec3 ax,float a){
  return p*cos(a)+cross(ax,p)*sin(a)+ax*dot(ax,p)*(1.-cos(a));
}
void main(){
  float k=finish.x-16.;
  detail=step(1.1,magnify);
  float t=clamp((age-bend.w)/mix(.861,1.136,detail),0.,1.);
  bool core=k>123.5;
  float f=core ? t*t : t*t*(3.-2.*t);
  progress=f;
  float yaw=turn.w*smoothstep(.11,1.,f);
  vec3 p=position;
  if(finish.w>.5) p-=normal*.01*max(0.,textureLod(relief,uv,3.).r-.18);
  pos=position;
  patina=finish;
  norm=spin(normal,turn.xyz,yaw);
  vec3 path=bend.xyz*f;
  if(!core){
    // Pull out normal to the surface before turning it towards the viewer.
    float lift=sin(3.14159*f);
    path+=vec3(circle.x,0.,circle.z)*((.44+.84*detail)*lift);
    path.y+=.048*lift;
  }
  float scale=mix(1.,magnify*(1.-.239*narrow*detail),smoothstep(.29,1.,f));
  if(detail>.5){
    vec3 across=vec3(.898,.122,-.421);
    vec3 goal=circle+bend.xyz-vec3(0.,.845,0.);
    path+=vec3(.0,.063,.0)*narrow*f*step(.0,goal.y);
    path-=across*(dot(goal,across)*.151*narrow*f);
  }
  world=circle+spin(p-circle,turn.xyz,yaw)*scale*(1.-withdraw)+path*(1.+1.7*withdraw);
  stamp=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
}

