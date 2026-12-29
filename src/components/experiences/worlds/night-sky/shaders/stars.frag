in vec3 tint;
in vec3 exposure;
in vec2 point;
out vec4 light;
void main() {
  vec2 dx = (gl_PointCoord - .5) * point.x;
  float r2 = dot(dx,dx);
  float b = exposure.y;
  float core = exposure.x * exp(-.5 * r2 / sq(point.y));
  float halo = b * b * .60 / (1. + r2 / sq(dpr * (.85 + .94 * b)));
  halo += sq(b*b) * .135 * exp(-r2 / sq(dpr * (3. + b*8.)));
  halo *= 1. - smoothstep(.12, .25, r2 / sq(point.x));
  halo += pow(b,5.) * .038 * exp(-r2 / sq(dpr * 19.));
  vec3 rgb = tint * (core + halo);
  vec2 uv = gl_FragCoord.xy / size;
  light = vec4(behindText(rgb * exposure.z,vec2(uv.x,1.-uv.y)),0.);
}
