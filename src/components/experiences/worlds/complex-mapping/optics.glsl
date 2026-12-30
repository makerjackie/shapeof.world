// The brass frame is an orthographic render of a hollow mount. Trace the
// parallel ray through the two spherical surfaces and on to the print.
uniform sampler2D fittings;
uniform vec4 lens; // centre, lift, visibility
uniform vec4 glass; // radius, half thickness, refractive index, height
uniform vec2 handle;
uniform float magnifierSize;
uniform float snipping;
uniform float incision;

vec2 along(vec2 p, vec2 x) { return vec2(dot(p,x), dot(p,vec2(-x.y,x.x))); }

vec2 throughGlass(vec2 p, float height, inout float px) {
  float r = glass.x;
  vec3 n = vec3(p,sqrt(max(0.,r*r-dot(p,p))))/r;
  vec3 inside = refract(vec3(0.,0.,-1.), n, 1./glass.z);
  vec3 entry = n*r - vec3(0.,0.,r-glass.y);
  vec3 d = entry-vec3(0.,0.,r-glass.y);
  float b = dot(d,inside);
  float t = sqrt(max(0.,b*b+r*r-dot(d,d)))-b;
  vec3 exitPoint = entry + inside*t;
  vec3 outside = refract(inside, -(d+inside*t)/r, glass.z);
  vec2 source = exitPoint.xy - (height+exitPoint.z)*outside.xy/outside.z;
  px *= clamp(length(source)/max(length(p),.00001),.30,1.);
  return source;
}

vec4 brass(vec2 local, vec2 origin, float lod) {
  vec2 t = (local+origin-vec2(.41,0.))*vec2(.625,-1./1.42)+.5;
  return textureLod(fittings,t,lod);
}

float handleDist(vec2 p) {
  return length(p-vec2(clamp(p.x,.30,1.11),0.))-.053;
}

vec3 readingGlass(vec3 base, vec2 p, float px) {
  vec3 original=base;
  float r=length(p);
  float lift=lens.z;
  vec2 lit=along(lightFrom, handle);
  vec2 shadow=p+lit*(.027+.089*lift);
  float soft=.012+.044*lift;
  float d=min(abs(length(shadow)-.30)-.028,handleDist(shadow));
  float contact=min(abs(r-.301)-.024,handleDist(p));
  base*=1.-(.57-.24*lift)*below(d,soft*3.);
  base*=1.-.51*below(contact,.044)*(1.-lift);
  if(r<.29) {
    // A glancing reflection of the studio window, and light focused near the rim.
    vec2 a=along(p,lit);
    vec2 w=rotate2(vec2(a.y,a.x),-.32)*(1.+2.7*r*r);
    w+=vec2(.064,-.215);
    float pane=max(boxSdf(w,vec2(.22,.124)),max(.008-abs(w.y),.007-abs(abs(w.x)-.074)));
    float gleam=below(pane,.017)*(.22-.134*lift);
    float arc=exp(-abs(r-.258)*108.)*smoothstep(.12,.258,a.x);
    float rim=smoothstep(.215,.28,r);
    base=mix(base,base*vec3(1.,1.012,1.015)+vec3(.036,.037,.042),.77);
    base*=1.-rim*.215;
    base+=vec3(1.,.904,.71)*(gleam+.31*arc+.18*rim*smoothstep(.11,.27,-a.x));
  }
  if(abs(p.y)<.34 && p.x>-.34 && p.x<1.19 && (r>.266 || p.x>.272)) {
    vec4 rim=brass(p,vec2(0.,.353),max(0.,log2(px*820.)-.24));
    base=mix(base,rim.rgb*(.92+.10*lift),rim.a*lens.w);
  }
  return mix(original,base,lens.w);
}

// Separate leaves turn about the same brass screw. The silver edge meets
// the paper on the beat of every snip, independent of drag speed.
vec3 shears(vec3 base, vec2 p, float progress, float px, float opacity) {
  if(abs(p.x)>.6 || abs(p.y)>.44 || opacity<=0.) return base;
  float openAngle=.21*(.5-.5*cos(10.*PI*progress+.94*(1.-progress)))+.022;
  vec2 a=rotate2(p,-openAngle), b=rotate2(p,openAngle);
  vec2 top=vec2(.16,-.166), bottom=vec2(.16,-.521);
  float level=max(0.,log2(px*820.)-.25);
  float castShadow=0.;
  vec2 shift=vec2(.013,.024);
  if (abs(a.y+shift.y)<.164)
    castShadow=brass(a+shift,top,level+2.5).a;
  if (abs(b.y+shift.y)<.164)
    castShadow=max(castShadow,brass(b+shift,bottom,level+2.5).a);
  base*=1.-.62*castShadow*opacity;
  if(abs(a.y)<.164) {
    vec4 halfA=brass(a,top,level);
    base=mix(base,halfA.rgb*(.97+openAngle*.36),halfA.a*opacity);
  }
  if(abs(b.y)<.164) {
    vec4 halfB=brass(b,bottom,level);
    base=mix(base,halfB.rgb*(1.05-openAngle*.56),halfB.a*opacity);
  }
  return base;
}

vec3 tailings(vec3 base, vec2 p, float px, float opacity) {
  if(p.x< -1.34 || p.x>.29 || abs(p.y)>.37) return base;
  for(int i=0;i<11;++i) {
    float f=float(i);
    float age=incision-(f+.17)/12.;
    if(age<0.) break;
    float t=min(age*4.9,1.);
    float v=hash(vec2(f,7.));
    float h=4.*t*(1.-t);
    vec2 delta=vec2(-1.04+(f+.17)/12.-v*t*.19,
                 (.024+(.044+.20*hash(vec2(4.,f)))*t)*(v>.5?1.:-1.));
    vec2 r=rotate2(p-delta,f*2.1+t*5.);
    vec2 size=vec2(.006+v*.019,.003+v*.005);
    float d=max(boxSdf(r,size),r.x*.3+r.y-size.y*.8);
    base*=1.-.38*below(boxSdf(r+vec2(.003,.006+h*.032),size),px+.014*h)*opacity;
    base=mix(base,mix(PAPER*.71,PAPER*1.06,v),below(d,px)*opacity);
  }
  return base;
}
