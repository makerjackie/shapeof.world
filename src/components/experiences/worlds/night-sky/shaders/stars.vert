layout(location=0) in vec3 star;
layout(location=1) in vec2 magColour;
uniform float planets;
out vec3 tint;
out vec3 exposure;
out vec2 point;
void main() {
  vec3 p = spin(sky * star, turn.y);
  gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = 1.;
  if (p.z < -.014 || dot(p, view[2]) < -.68) return;
  float h = degrees(asin(clamp(p.z,-1.,1.))), dh = lift(h);
  p = refractRay(p,h,dh);
  float mass = air(h + dh/RAD);
  float m = magColour.x + .11 * mass;
  float separation = length(p - moon);
  float glare = (1. - stack) * (8.5 * smoothstep(-17.,-2.,sunAlt) + 5. * smoothstep(-4.,4.,sunAlt)
    + moonGlow * (2.4 + 4. * exp(-separation * 4.)));
  m += glare;
  if (m > 8.4 || p.z < 0.) return;

  // Aperture, sub-pixel core and wings. Flux ratios are compressed in the
  // core much more than in the faint, wide skirt of a bright source.
  float bright = sat((4.9 - m) / 5.);
  float sizeK = dpr * (.545 + .48 * bright + .17 * sat(-m*.58));
  float peak = min(2.38, .54 * exp2((5.7 - m) * .56)) * (1. - smoothstep(7.46,8.4,m));
  float low = 1. - smoothstep(.02,.33,p.z);
  peak *= 1. + low * .048 * sin(137.*star.x + moment * (4. + star.z*2.));
  float light = (1. - planets * stack) * (1. - .54 * fade);
  if (separation < .006) light *= stack;
  vec3 c = colour(magColour.y + .09 * mass);
  tint = mix(c,vec3(dot(c,vec3(.24,.67,.09))),.52 * smoothstep(2.,6.7,m));
  exposure = vec3(peak, bright, light);
  vec3 eye = p * view;
  gl_Position = project(eye.xy / (1. + eye.z));
  gl_PointSize = ceil((4. + 65. * bright * bright) * dpr);
  point = vec2(gl_PointSize, sizeK);
}
