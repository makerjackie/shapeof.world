precision highp float;
precision highp sampler2D;

const float PI = 3.14159265358979;
const float RAD = PI / 180.0;

uniform mat3 view, sky;
uniform vec3 lens, pole, sun, moon;
uniform vec3 textArea;
uniform vec2 size, turn;
uniform sampler2D districts;
uniform float city, galaxyGain;
uniform float dpr, sunAlt, moonGlow, stack, fade, moment;

float sat(float x) { return clamp(x, 0., 1.); }
float sq(float x) { return x*x; }
// Suppress point sources instead of placing a dark patch over the sky.
// Clamp before attenuation so even a saturated core stays below the type.
vec3 behindText(vec3 light, vec2 uv) {
  if (textArea.x <= 0.) return light;
  vec2 delta = vec2(uv.x-textArea.x, max(textArea.y-uv.y,uv.y-textArea.z));
  float edge = length(max(vec2(0.),delta)/vec2(.092,.081));
  // Give streaks a longer, rounded falloff. A sharp, rectangular edge
  // becomes visible over a long exposure even at low contrast.
  float halfHeight = (textArea.z-textArea.y)/2.;
  vec2 o = vec2(uv.x,uv.y-textArea.y-halfHeight);
  float soft = length(o/vec2(textArea.x+.045,halfHeight+.081));
  float clear = smoothstep(0.,1.,edge);
  float weight = mix(clear, smoothstep(1.,1.69,soft),fade);
  vec3 core = min(light,vec3(1.));
  return mix(.12*core, mix(core,light,clear), weight);
}
float cityCenter(float ratio) {
  return .5 + (1.-smoothstep(.59,.96,ratio))*(.051-.174*ratio/1.93);
}
vec3 spin(vec3 p, float a) {
  float c = cos(a);
  return c * p + sin(a) * cross(pole, p) + (1. - c) * dot(pole, p) * pole;
}
// The half-angle coordinates give the same lens in both directions, including
// on the parts of a wide frame more than 90 degrees from its centre.
vec3 ray(vec2 pixel) {
  vec2 q = (pixel - lens.xy) / (2. * lens.z);
  float r = dot(q,q);
  return view * (vec3(2. * q, 1. - r) / (1. + r));
}
vec4 project(vec2 q) {
  vec2 pixel = lens.xy + q * (2. * lens.z);
  return vec4(2. * pixel / size - 1., 0., 1.);
}

// Sæmundsson as used by Astronomy Engine 'normal' above −1°.
// Use the lifted (apparent) elevation in Kasten & Young 1989.
float lift(float h) {
  float d = max(-1., h);
  return 1.02 * RAD / (60. * tan(RAD * (d + 10.3 / (d + 5.11))));
}
float air(float h) {
  float a = max(h, 0.);
  return 1. / (sin(a * RAD) + .50572 * pow(a + 6.07995, -1.6364));
}
vec3 refractRay(vec3 p, float h, float dh) {
  float radius = length(p.xy);
  if (radius < .00001) return p;
  float a = h * RAD + dh;
  return vec3(p.xy * (cos(a) / radius), sin(a));
}

vec3 colour(float bv) {
  // Johnson B−V, compressed for the screen. Blue-white at A0, orange past K.
  vec3 c = mix(vec3(.48,.67,1.), vec3(.79,.88,1.), sat((bv+.32)*3.125));
  c = mix(c, vec3(1.,.95,.83), sat(bv * 1.73));
  c = mix(c, vec3(1.,.70,.40), sat((bv-.58)*1.32));
  return mix(c, vec3(1.,.43,.19), sat((bv-1.34)*1.55));
}
