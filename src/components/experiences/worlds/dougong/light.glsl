uniform mat4 lamp;
uniform highp sampler2DShadow sunShadow;
uniform sampler2D sunDistance;
uniform sampler2D noiseMap;
uniform sampler2D visibility;
uniform vec3 sun;
uniform float widthMm;
uniform float sweep;
uniform float turn;
uniform float slide;
uniform float postHeight;
uniform float opened;
uniform vec2 viewport;
uniform float dusk;
uniform float rain;
uniform float clock;
uniform vec2 rainEdge;
uniform float coverage;
varying vec3 P;
varying vec3 N;
float sat(float v) { return clamp(v,0.,1.); }
float hash(vec2 p) { return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715)))); }
vec4 noiseAt(vec2 p) { return texture2D(noiseMap,(p+.5)/256.); }
float vNoise(vec2 p) {
  vec2 i=floor(p),f=p-i;
  return noiseAt(i+f*f*(3.-2.*f)).x-.5;
}
// Keep subpixel coverage through the depth test. Transparent surfaces
// (the bench and distant paving) already have their own alpha blend.
float fadeAt(float value) {
  #if defined(TABLE) || defined(PAVING)
    return value;
  #elif defined(ALPHA_TO_COVERAGE)
    if (value>=1.) return 1.;
    return sat(value+(hash(gl_FragCoord.xy)-.5)*.24);
  #else
    if(value<1. && hash(gl_FragCoord.xy)>value)discard;
    return 1.;
  #endif
}
float sq(float x) { return x*x; }
float shade(vec3 n) {
  // Blocker distance controls penumbra. Offset in the plane of the
  // receiver so the wide filter doesn't stripe the lit faces.
  vec3 coord=(lamp*vec4(P+n*1.4,1.)).xyz*.5+.5;
  vec3 dx=dFdx(coord),dy=dFdy(coord);
  float det=dx.x*dy.y-dx.y*dy.x;
  vec2 slope=vec2(dx.z*dy.y-dy.z*dx.y,dx.x*dy.z-dy.x*dx.z)*sign(det)/max(abs(det),1.e-12);
  slope=clamp(slope,vec2(-1.5),vec2(1.5));
  if (min(coord.x,coord.y)<0. || max(coord.x,coord.y)>1. || dot(n,sun)<=0.) return 1.;
  float r = hash(gl_FragCoord.xy)*6.2832;
  vec2 dir=vec2(cos(r),sin(r));
  mat2 rot = mat2(-.73737,.67549,-.67549,-.73737);
  float block=0.,hits=.001;
  for(int i=0;i<5;i++){
    vec2 d=dir*.0035;
    float other=dot(texture2D(sunDistance,coord.xy+d).rg,vec2(1.,1./255.));
    float gap=coord.z+dot(slope,d)-other;
    if(gap>.0023){block+=gap;hits+=1.;}
    dir=rot*dir;
  }
  float rad=min(.024,(3.3 + (block/hits)*995.)/widthMm);
  // The worktop has a uniform normal and a grain much coarser than a
  // shadow texel. Reserve the denser kernel for the carved shoulders.
  #ifdef TABLE
    const int taps=8;
  #else
    const int taps=12;
  #endif
  float value=0.;
  for(int i=0;i<taps;i++) {
    vec2 offset=dir*sqrt((float(i)+.5)/float(taps))*rad;
    value+=texture(sunShadow,vec3(coord.xy+offset,coord.z+dot(slope,offset)-.00016));
    dir=rot*dir;
  }
  return value/float(taps);
}
// A high side window. The mullion and the edge of the jamb are soft at
// the work surface, while the joinery itself casts much sharper shadows.
float daylight(vec3 p) {
  vec2 at=vec2(p.z-p.x*sun.z/sun.x,p.y-p.x*sun.y/sun.x);
  at.x+=.18*at.y;
  at.y+=.25*at.x;
  float sill=smoothstep(-2360.,-1090.,at.y);
  float band=1.-.25*(1.-smoothstep(14.,242.,abs(at.y+1100.)));
  float jamb=1.-.42*(1.-smoothstep(47.,280.,abs(at.x+989.)));
  float pool=(1.-smoothstep(1260.,2440.,at.x))*smoothstep(-2010.,-1220.,at.x);
  float veil=smoothstep(-970.,340.,at.x+mix(-1080.,1890.,sweep));
  float bar=1.-.23*(1.-smoothstep(63.,287.,abs(at.y-1190.+.12*at.x)));
  float transom=1.-.32*smoothstep(2270.,3120.,at.y);
  return (.16+.84*pool*sill*band*jamb*bar*transom)*mix(.7,1.,veil);
}
vec3 printLight(vec3 x) {
  x=max(x,vec3(0.));
  x = clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
  return mix(12.92*x,1.055*pow(max(x,vec3(.0001)),vec3(.41667))-.055,step(.00313,x));
}

