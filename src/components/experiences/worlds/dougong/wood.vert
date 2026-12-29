attribute float wear;
uniform vec3 centre;
uniform vec3 axis;
varying vec3 P;
varying vec3 N;
varying vec3 timber;
varying vec3 rest;
varying vec2 lightUv;
varying float edge;
varying float endGrain;

void main() {
  P = (modelMatrix * vec4(position,1.)).xyz;
  N = mat3(modelMatrix)*normal;
  rest = position;
  vec3 q = position - centre;
  timber = axis.x*q + axis.z*vec3(q.z,q.y,-q.x) + axis.y*vec3(q.y,q.x,-q.z);
  endGrain = abs(dot(normal,axis));
  lightUv = uv;
  edge = wear;
  gl_Position = projectionMatrix * viewMatrix * vec4(P,1.);
}
