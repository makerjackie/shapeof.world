precision highp sampler3D;
uniform sampler3D stone;
uniform sampler2D relief;
uniform vec3 eye;
uniform float heat;
varying vec4 patina;
varying vec2 stamp;
varying vec3 pos,world,norm;
varying float progress,detail;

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
  // Negative of the very same cheek in metal.vert. Differentiate the
  // height in the engraved surface's moving UV frame, preserving handedness.
  float h=texture2D(relief,stamp).r;
  vec2 w=clamp(.47*fwidth(stamp),vec2(1./1792.),vec2(.0038));
  float a=texture2D(relief,stamp+vec2(w.x,0.)).r;
  float b=texture2D(relief,stamp-vec2(w.x,0.)).r;
  float c=texture2D(relief,stamp+vec2(0.,w.y)).r;
  float d=texture2D(relief,stamp-vec2(0.,w.y)).r;
  vec2 gradient=vec2(a-b,c-d)*.5/w;
  vec3 gx=dFdx(world), gy=dFdy(world);
  vec3 vx=cross(gy,n), vy=cross(n,gx);
  float det=dot(gx,vx);
  vec3 dg=dot(gradient,dFdx(stamp))*vx+dot(gradient,dFdy(stamp))*vy;
  float reliefMask=smoothstep(.25,.96,patina.w);
  n=normalize(n+(.009+.015*detail)*reliefMask*sign(det)*dg/max(1.e-8,abs(det)));
  n=normalize(n+.24*(grit.xyz-.5)+.22*(sand.bgr-.5)+.08*(clay.gbr-.5));
  float cut=reliefMask*clamp(1.06*h+1.16*(h-.25*(a+b+c+d)),0.,1.);
  vec3 key=normalize(vec3(-.544,.751,.376));
  vec3 toWall=vec3(0.,clamp(.49+.22*world.y,.47,.791),.0)-world;
  vec3 fire=normalize(toWall);
  float lit=max(0.,dot(n,key));
  float shot=pow(max(0.,dot(n,normalize(key+view))),14.);
  float broad=.28+.53*(1.-smoothstep(-.66,.52,pos.x-.38*pos.y));
  float occlusion=mix(.15+.85*outer,1.,smoothstep(.0,.093,progress));
  float stain=clamp(ash*.87+.21*(1.-outer)-.13*fillet,0.,1.);
  float pore=smoothstep(.58,.8,.6*grit.a+.4*sand.b);
  vec3 yellow=mix(vec3(.21,.112,.041),vec3(.638,.345,.134),tint);
  vec3 base=mix(yellow,vec3(.032,.021,.015),stain);
  base=mix(base,vec3(.393,.239,.104)*(.47+tint),reliefMask*.62);
  base*=(.52+.33*grit.g+.51*sand.g+.17*clay.b);
  base*=1.-.68*pore-.29*cracks;
  base+=vec3(.171,.122,.068)*inclusion;
  base*=1.-.896*cut;
  float near=1./(1.+8.4*pow(max(0.,length(toWall)-.302),2.));
  float radiance=heat*heat*near*near*(.936+1.19*detail);
  float diffuse=max(0.,dot(n,fire));
  float specular=pow(max(0.,dot(n,normalize(fire+view))),19.);
  vec3 light=vec3(1.,.898,.734)*(.14+lit*1.37)*broad;
  light+=vec3(.233,.258,.29)*(.084+.22*max(0.,n.z));
  vec3 tone=base*light*occlusion;
  tone+=vec3(1.,.793,.517)*(fillet*.173*lit+.06*shot*(.56+grit.y))*occlusion;
  tone+=vec3(1.,.284,.064)*near*(diffuse*(.12+.29*tint)+.038*fillet);
  tone+=vec3(.612,.205,.082)*pow(max(.0,dot(n,vec3(.848,.14,-.502))),4.)*.4;
  // Warm reflected light dies away with distance. The far pieces remain
  // a cool grey-brown and stand back from the four foreground impressions.
  vec3 fill=vec3(.69,.82,1.)*(.095+lit*.463+shot*.118);
  vec3 cold=(base+.078*fillet)*fill*(.49+.82*detail);
  vec3 reflected=vec3(1.,.175,.029)*radiance*(base*(.018+8.81*diffuse)+
    (1.-cut)*(.119*fillet+.43*specular+.238*diffuse));
  float fade=smoothstep(.032,.52,progress);
  tone=mix(tone,cold+reflected,fade);
  tone*=1.-.91*progress*(1.-smoothstep(-1.53,-.74,world.x-.45*world.z));
  gl_FragColor=vec4(pow(max(vec3(.0),tone/(tone+1.)),vec3(.48)),1.);
}

