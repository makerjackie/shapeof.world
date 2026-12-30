#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D tableTop;
uniform float plate;
uniform float locked;
uniform float globe;
uniform float finishInk;
uniform vec3 view;       // centre and radius, in backing pixels
uniform vec2 boardSize;
uniform vec2 boardCentre;
uniform vec2 lightFrom;
uniform vec2 phase;
uniform vec2 stamp;      // position on the page, disabled outside the unit circle
uniform float axis;
uniform float slope;
uniform float period;
uniform float stripLength;
uniform float bend;
uniform float scale;
uniform float mid;
uniform float square;
uniform float angle;
uniform float touch;
out vec4 fragColor;

const float PI = 3.141592653589793;
const vec3 BLUE = vec3(.065,.118,.159);
const vec3 PAPER = vec3(1.,.948,.815);
const vec3 CINNABAR = vec3(.75,.174,.083);

vec2 rotate2(vec2 p,float a) {
  float c=cos(a), s=sin(a);
  return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}

float hash(vec2 p) {
  vec3 p3 = fract(p.xyx * vec3(.1431,.11369,.13787));
  p3 += dot(p3,p3.yzx+27.51);
  return fract((p3.x+p3.y)*p3.z);
}

float noise(vec2 p) {
  vec2 i=floor(p), d=fract(p);
  d=d*d*(3.-2.*d);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),d.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),d.x),d.y)-.5;
}

float boxSdf(vec2 p, vec2 h) {
  vec2 r=abs(p)-h;
  return min(max(r.x,r.y),0.)+length(max(r,0.));
}

float below(float d, float px) { return 1.-smoothstep(-.55*px,.55*px,d); }


vec3 woodAt(vec2 board) {
  vec2 t=.5+(board-boardCentre)*vec2(1.,-1.)/boardSize;
  vec2 excess=max(abs(t-.5)-.5,0.)*boardSize;
  t=1.-abs(mod(t,2.)-1.);
  return textureLod(tableTop,t,0.).rgb*exp(-dot(excess,excess)*3.);
}
