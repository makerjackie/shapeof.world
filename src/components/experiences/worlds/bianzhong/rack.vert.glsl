attribute vec4 finish;
uniform mat4 lightSpace;
uniform sampler2D depthMap;
varying vec3 pos, world, norm;
varying vec4 brush;
varying vec3 shadePos;
varying vec3 chime;
varying vec2 atlas;

void main(){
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
  norm=mat3(instanceMatrix)*normal;
  shadePos=(lightSpace*modelMatrix*q).xyz*.5+.5;
  gl_Position=projectionMatrix*modelViewMatrix*q;
}

