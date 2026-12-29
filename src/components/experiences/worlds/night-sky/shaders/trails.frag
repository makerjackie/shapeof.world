in vec4 line;
in vec3 coefficients;
out vec4 light;
void main() {
  vec2 q = (gl_FragCoord.xy - lens.xy) / (2. * lens.z);
  vec3 n = pole * view;
  float k = coefficients.x;
  float delta = (2. * dot(q, n.xy) + n.z - k - (n.z+k) * dot(q,q)) * lens.z / coefficients.y;
  float d = delta / line.a;
  float value = exp(-.5 * d*d) + .074 * exp(-.115 * d*d);
  light = vec4(line.rgb * fade * value, 0.);
}
