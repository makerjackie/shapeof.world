attribute vec4 dye;
attribute vec3 stock;
attribute float openness;
varying vec3 P;
varying vec3 facade;
varying vec3 rawNormal;
varying vec3 Q;
varying vec3 N;
varying vec4 pigment;
varying vec3 coord;
varying float ao;
void main(){
  // Q and N stay in pagoda space. The observer can orbit, while shadows
  // and surface features stay fixed on the eight sides.
  Q=(instanceMatrix*vec4(position,1.)).xyz;
  N=mat3(instanceMatrix)*normal;
  P=(modelMatrix*vec4(Q,1.)).xyz;
  pigment=dye;
  coord=stock;
  facade=position;
  rawNormal=normal;
  ao=openness;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}
