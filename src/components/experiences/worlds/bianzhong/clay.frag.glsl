precision highp sampler3D;
uniform sampler3D stone;
uniform sampler2D relief;
uniform vec3 eye;
varying vec4 patina;
varying vec2 stamp;
varying vec3 pos,world,norm;
varying float progress;

// The inside faces carry impressions of the very same relief that
// stands proud on the casting. Differentiate after the pieces have turned.
void main(){
  vec3 n=normalize(norm)*(gl_FrontFacing ? 1. : -1.);
  vec3 view=normalize(eye-world);
  vec3 p=pos+vec3(patina.x*.73,.132,-.651);
  vec4 clay=texture(stone,p*.346,-.45);
  vec4 sand=texture(stone,p*2.9+clay.brg*.048,-.79);
  vec4 grit=texture(stone,p*13.+sand.yzx*.023,-.83);
  float tint=.35*clay.y+.37*sand.z+.28*grit.b;
  float cracks=1.-smoothstep(.012,.031,abs(sand.g+clay.b*.53+.031*grit.x-.91));
  float inclusion=smoothstep(.61,.79,.63*grit.b+.37*sand.r);
  float ash=smoothstep(.45,.708,.48*clay.g+.28*clay.r+.18*sand.a+.06*grit.y);
  float fillet=patina.y;
  float outer=1.-smoothstep(.05,.54,patina.z*15.);
  float h=texture2D(relief,stamp).r;
  vec3 gx=dFdx(world), gy=dFdy(world);
  vec3 vx=cross(gy,n), vy=cross(n,gx);
  float det=dot(gx,vx);
  vec3 dg=dFdx(h)*vx + dFdy(h)*vy;
  n=normalize(n+.006*patina.w*sign(det)*dg/max(1.e-8,abs(det)));
  n=normalize(n+.26*(grit.xyz-.5)+.28*(sand.bgr-.5)+.08*(clay.gbr-.5));
  vec3 key=normalize(vec3(-.544,.751,.376));
  vec3 fire=normalize(vec3(-world.x,.74-world.y,-world.z));
  float lit=max(0.,dot(n,key));
  float shot=pow(max(0.,dot(n,normalize(key+view))),14.);
  float broad=.28+.53*(1.-smoothstep(-.66,.52,pos.x-.38*pos.y));
  float occlusion=mix(.15+.85*outer,1.,smoothstep(.0,.093,progress));
  float body=1.-smoothstep(.5,1.6,length(world-vec3(0.,.72,0.)));
  float stain=clamp(ash*.87+.21*(1.-outer)-.13*fillet,0.,1.);
  float pore=smoothstep(.58,.8,.6*grit.a+.4*sand.b);
  vec3 yellow=mix(vec3(.21,.112,.041),vec3(.638,.345,.134),tint);
  vec3 base=mix(yellow,vec3(.032,.021,.015),stain);
  base*=(.52+.33*grit.g+.51*sand.g+.17*clay.b);
  base*=1.-.68*pore-.29*cracks;
  base+=vec3(.171,.122,.068)*inclusion;
  base*=1.-.69*h*patina.w;
  vec3 light=vec3(1.,.898,.734)*(.14+lit*1.37)*broad;
  light+=vec3(.233,.258,.29)*(.084+.22*max(0.,n.z));
  vec3 tone=base*light*occlusion;
  tone+=vec3(1.,.793,.517)*(fillet*.173*lit+.06*shot*(.56+grit.y))*occlusion;
  tone+=vec3(1.,.284,.064)*(max(0.,dot(n,fire))*body*(.12+.29*tint)+.038*fillet);
  tone+=vec3(.612,.205,.082)*pow(max(.0,dot(n,vec3(.848,.14,-.502))),4.)*.4;
  tone*=.27+.73*smoothstep(-1.7,-.48,world.x);
  tone*=1.-.87*progress*(1.-smoothstep(-1.4,-.46,world.x-.45*world.z));
  tone*=1.-.37*progress;
  tone+=vec3(.62,.163,.035)*progress*pow(max(0.,dot(n,fire)),2.)*body*(.62+grit.b)*(1.-.93*patina.w*h);
  gl_FragColor=vec4(pow(max(vec3(.0),tone/(tone+1.)),vec3(.48)),1.);
}

