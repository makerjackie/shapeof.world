attribute vec4 finish;
uniform mat4 lightSpace;
uniform float hero;
uniform sampler2D depthMap;
varying vec3 pos, world, norm;
varying vec4 brush;
varying vec3 shadePos;
varying vec3 chime;
varying vec2 atlas;

void main(){
  if(abs(instanceColor.x-hero)<.5) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec3 p=position;
  if(finish.x<.5) {
    float h=textureLod(depthMap,uv,3.).r;
    p+=normal*max(0.,h-.18)*.008*smoothstep(.0,.028,min(uv.x,1.-uv.x));
  }
  vec4 q=instanceMatrix*vec4(p,1.);
  pos=position;
  world=q.xyz;
  brush=finish;
  atlas=uv;
  chime=instanceColor;
  mat3 basis=mat3(instanceMatrix);
  norm=basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
  shadePos=(lightSpace*modelMatrix*q).xyz*.5+.5;
  gl_Position=projectionMatrix*modelViewMatrix*q;
}

