import { jewel } from './jewels'

export const insect =
  jewel +
  /* glsl */ `
vec2 cell(vec2 uv) {
  vec2 grid=vec2(1.,1.73205);
  vec2 a=mod(uv,grid)-grid*.5,b=mod(uv+grid*.5,grid)-grid*.5;
  return dot(a,a)<dot(b,b)?a:b;
}
void main(){
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-vP);
  vec3 p=vRaw;
  float kind=floor(vKind+.5),light=illumination(N);
  vec2 uv=p.xy+p.z*vec2(.431,.756);
  float grit=grain(uv*34.),fibre=grain(uv*vec2(37.,7.94)),age=clouds(uv*5.6);
  vec3 dark=vec3(.041,.017,.006),amber=vec3(.593,.21,.023),tint=dark;
  float polish=.273,rough=.31,height=.0026*(grit-.5),alpha=1.;
  if(kind<706.) {
    float i=kind-700.;
    float t=-(p.y+.492);
    float offset=i<1.?0.:i<2.?1.088:i<3.?2.242:i<4.?3.384:i<5.?4.47:5.487;
    float y=(t-offset)/mix(1.247,1.024,i*.191);
    float curvy=abs(p.x)*.073+.078*sin(p.x*3.17)+.024*fibre;
    float stripe=1.-smoothstep(.391,.694,y+curvy+.034*i);
    float band=smoothstep(.931,.987,y);
    tint=mix(dark,amber,stripe*sat(1.26-i*.201));
    tint=mix(tint,vec3(.467,.232,.083),band*.689);
    tint*=.752+.479*fibre;
    rough=.26+.17*stripe;
  } else if(kind==707.) {
    tint=mix(vec3(.039,.016,.005),vec3(.42,.172,.051),sat(age-.15+fibre*.263));
    tint*=1.-.741*smoothstep(.981,1.716,p.z);
    rough=.64;polish=.096;
  }else if(kind==709.){
    vec2 q=cell((p.xy+p.z*.46)*22.);
    tint=vec3(.014,.008,.006)*(.59+1.1*grit);
    height=.049*(.24-dot(q,q));
    rough=.208;polish=.346;
  }else if(kind==711.||kind==712.){
    tint=kind==711.?vec3(.692,.389,.137):vec3(.041,.023,.009);
    tint*=.35+.94*vWear+.17*fibre;
    rough=.646;polish=.115;
  }else if(kind==710.)tint=vec3(.134,.048,.007);
  else if(kind==714.){tint=vec3(.093,.039,.011);polish=.088;}
  else if(kind==715.){
    height=.027*(grit-.5);
    tint=mix(vec3(.515,.192,.016),vec3(.973,.546,.058),grit);
    rough=.631;polish=.083;
  }
  N=normalBump(vP,N,vUnit*height);
  vec3 c=surface(N,V,tint,rough,polish,light,1.216);
  if(kind==709.)c=.25*c+vec3(.048,.074,.114)*reflected(reflect(-V,normalize(vN)),.214,p*.51)+.013*grit;
  if(kind==709.){
    vec3 r=reflect(-V,normalize(vN));
    float gleam=exp(-sq((r.x+.584)/.137)-sq((r.y-.449)/.217));
    c+=vec3(.427,.51,.617)*gleam*smoothstep(.19,.59,r.z);
  }
  if(kind==707.)c*=.59;
  if(kind==708.)c+=.021*fibre;
  if(kind==711.||kind==712.)c=tint*(.413+.816*sat(dot(N,keyDir())))*(.37+.64*light)+min(c,vec3(.16))*.22;
  if(kind==713.) {
    float angle=abs(dot(N,V));
    vec3 R=reflect(-V,N);
    float fade=smoothstep(.64,.945,angle);
    float sheen=.4+.6*pow(sat(dot(R,keyDir())),4.);
    vec3 fringe=.6+.41*cos(23.1*angle+.71*age+vec3(.87,.0,2.17));
    c=.19*vec3(.442,.347,.255)+fringe*sheen*.51;
    float window=exp(-sq((R.y+.084*vOffset.y-.023*vOffset.x-.167)/.175));
    c+=reflected(R,.152,vOffset/7.)*.49+.082*fibre+window*vec3(.29,.332,.376);
    alpha=.257+.092*age+.116*(1.-fade)+.104*sheen+.106*window;
  }
  // Oblique light picks out the fine hairs over the darker cuticle.
  if(kind==711.||kind==712.)c+=.45*tint*vWear*(.32+abs(dot(N,keyDir())));
  gl_FragColor=vec4(grade(c),alpha);
}
`
