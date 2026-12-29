attribute vec4 dye;
attribute vec3 stock;
varying vec3 P;
varying vec3 N;
varying vec4 ink;
varying vec3 local;
void main(){
  ink=dye;
  local=stock;
  N=mat3(modelMatrix)*normal;
  P=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}
