attribute vec4 finish;
attribute vec4 bend;
attribute vec3 circle;
uniform float roundness;
uniform vec2 deflection;
uniform mat4 woodToBell;
uniform sampler2D depthMap;
varying vec3 origin;
varying vec3 moved;
varying vec3 smoothN;
varying vec3 materialPos;
varying vec4 finishData;
varying vec2 atlas;

void main() {
  materialPos = position;
  vec3 p = position;
  // The low frequencies of the relief really stand proud of the skin.
  // The finer edges are resolved per fragment. Taper to a precise joint.
  if (finish.x < .5) {
    float high = textureLod(depthMap, uv, 3.).r;
    float margin = min(uv.x, 1.-uv.x);
    float mask = smoothstep(0.,.014,margin)*smoothstep(.003,.018,uv.y);
    p += normal * max(0.,high-.18)*.010*mask;
  }
  bool isWood = finish.x > 7.5;
  smoothN = isWood ? mat3(woodToBell)*normal : normal;
  origin = isWood ? (woodToBell*vec4(p,1.)).xyz : p;
  p += circle * roundness;
  p.xz += deflection.x*bend.xy + deflection.y*bend.zw;
  moved = isWood ? origin : p;
  finishData = finish;
  atlas = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}

