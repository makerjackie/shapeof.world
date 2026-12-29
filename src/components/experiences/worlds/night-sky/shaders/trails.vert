layout(location=0) in vec3 star;
layout(location=1) in vec2 magColour;
uniform float intervals;
out vec4 line;
out vec3 coefficients;
void main() {
  float t = float(gl_VertexID / 2) / intervals;
  float side = float((gl_VertexID & 1) * 2 - 1);
  vec3 p = spin(sky * star, mix(turn.x, turn.y, t));
  float h = degrees(asin(clamp(p.z,-1.,1.))), dh = lift(h);
  float a = h + dh/RAD, mass = air(a);
  p = refractRay(p, h, dh);
  float k = dot(pole, p), s = length(cross(pole, p));
  vec3 eye = p * view, n = pole * view;
  vec2 q = eye.xy / max(.09,1.+eye.z);
  float m = magColour.x + .11 * mass;
  float strength = min(.93, .219 * exp2(1.08 * (3.5 - m)) / sqrt(max(.086, s)));
  float sigma = (.405 + .41 * sat(1. - m*.22)) * dpr;
  vec2 normal = normalize(n.xy - (n.z + k) * q);
  // The strip is just conservative coverage. The fragment shader solves
  // the projected small circle inside it, even for very large radii.
  float chord = abs(turn.y-turn.x) / intervals;
  float padding = sigma*3.9 + lens.z * s * chord*chord / max(2.,4.*(1.+eye.z));
  gl_Position = project(q + side * padding / (2. * lens.z) * normal);
  gl_Position.z = eye.z < -.67 ? 2. : 0.;
  float trail = .57 + .43 * smoothstep(0.,.95,t);
  // At the end of a full exposure, blend through the seam of each circle.
  trail += .43 * smoothstep(5.85,6.28,abs(turn.y-turn.x)) * (1.-smoothstep(0.,.37,t));
  vec3 c = colour(magColour.y + .09 * mass);
  c = mix(c, vec3(.37,.6,1.), .54*(1.-smoothstep(-.05,.58,magColour.y)) * smoothstep(0.,10.,a));
  c = mix(c,vec3(dot(c,vec3(.23,.67,.1))),.19);
  // A short landscape view puts many more trails on each sensor pixel.
  float scale = clamp(lens.z / (655. * dpr),.56,1.);
  line = vec4(c * strength * trail * smoothstep(-1.,4.,a) * mix(scale,1.,1.-smoothstep(.02,.25,s)), sigma);
  coefficients = vec3(k, max(.0001,s), t);
}
