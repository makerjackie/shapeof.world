out vec2 frameUV;
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.);
  frameUV = .5 + .5 * gl_Position.xy;
}
