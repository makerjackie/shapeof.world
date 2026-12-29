in vec3 emission;
in vec2 aperture;
in float widthPx;
out vec4 light;
void main() {
  vec2 delta = abs(gl_PointCoord-.5)*widthPx;
  vec2 edge = max(vec2(0.), delta - .41*aperture);
  float spread = max(.365,dpr*.285);
  float area = sat(sqrt(aperture.x * aperture.y)/(.84*dpr));
  float core = exp(-.5 * dot(edge,edge) / sq(spread));
  float halo = exp(-dot(delta,delta) / sq(1.86*dpr));
  light = vec4(emission * (1.36*core+.067*halo) * (.36+.64*area), 0.);
}
