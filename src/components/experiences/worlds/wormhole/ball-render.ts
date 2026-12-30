import { imageOf, type Body, type Cast } from './balls'
import { GROUND } from './geometry'
import type { Frame } from './projection'
import { common } from './rays'
import type { program } from './stage'

// Analytic spheres, with one quad per image. Even a small, moving ball
// has a subpixel silhouette and a rotating material in its own coordinates.
const vertex = /* glsl */ `#version 300 es
${common}
uniform vec4 disc;
uniform vec4 surface;
uniform vec3 squeeze;
out vec2 local;
void main() {
  vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  local=corner*(1.17+1.5/disc.z);
  vec2 offset=local*disc.z*vec2(1.+.52*disc.w,1.-disc.w);
  vec2 pos=disc.xy+offset-squeeze.xy*dot(offset,squeeze.xy)*squeeze.z;
  gl_Position=vec4(2.*pos/film.xy-1.,0.,1.);
}
`

const fragment = /* glsl */ `#version 300 es
${common}
in vec2 local;
uniform vec4 disc;    // centre, apparent radius, squash
uniform vec4 surface; // radians, snow, reflection, intensity
uniform float light;
uniform bool through;
out vec4 color;

vec3 rubber(vec3 n, vec3 p) {
  vec3 key=normalize(mix(vec3(.72,.77,.517),vec3(-.94,.74,.49),light));
  vec3 fill=normalize(vec3(-.83,.28,-.78));
  vec3 warm=vec3(1.,.665,.323);
  vec3 sky=vec3(.734,.867,1.);
  float dye=noiseAt(p.xy*13.+p.z*7.).r;
  vec3 grain=noiseAt(p.xz*132.+p.y*34.).rgb;
  float stipple=dot(grain-.5,vec3(.114,.061,.085));
  float tooth=pow(max(0.,grain.b),4.);
  vec3 bump=normalize(n+.07*(grain-.5));
  // A recessed mould line and two faded stripes printed around the seam.
  float y=abs(p.y);
  float width=max(.003,1./disc.z);
  float channel=1.-smoothstep(.004,.008+width,y);
  float line=1.-smoothstep(.018,.021+width,abs(y-.081));
  float hair=1.-smoothstep(.002,.006+width,abs(y-.146));
  float print=sat(line+.82*hair)*(1.-smoothstep(.05,.184,width));
  vec3 red=vec3(.907,.117,.058)*(.964+.09*dye+stipple);
  vec3 dyeColor=mix(red,vec3(.947,.798,.564)*(.94+.073*dye+stipple),print);
  float keyN=dot(key,bump);
  float glow=sat(.45+.55*bump.y);
  float diffuse=sat(keyN*.83+.32);
  float fresnel=pow(1.-n.z,3.);
  vec3 base=dyeColor*(vec3(.459,.335,.295)+diffuse*sky*.716+glow*.287*vec3(1.,.823,.612));
  base+=warm*vec3(.177,.057,.015)*sat(dot(fill,n))*(1.-light);
  base+=fresnel*mix(warm*.197,sky*.311,diffuse);
  base+=vec3(.21,.114,.067)*tooth*diffuse;
  vec3 h=normalize(key+vec3(0.,0.,1.));
  base+=sky*(.177*pow(sat(dot(n,h)),11.)+.427*pow(sat(dot(bump,h)),86.))*(.75+.43*grain.b);
  base+=warm*.15*pow(sat(dot(n,normalize(vec3(-.81,.25,.48)))),53.)*(1.-light);
  base*=1.-channel*.41*(1.-smoothstep(.08,.17,width));
  return base;
}

vec3 packedSnow(vec3 n,vec3 p) {
  vec4 clod=noiseAt(p.xy*7.+p.z*5.);
  vec3 crystals=noiseAt(p.xy*48.+p.z*13.).rgb;
  vec3 micro=normalize(n+.433*(clod.xyz-.5)+.287*(crystals-.5));
  vec3 sun=normalize(mix(vec3(-.55,.779,.16),vec3(-.91,.63,.41),light));
  float dotL=sat(.28+dot(sun,micro)*.791);
  vec3 blue=mix(vec3(.342,.415,.514),vec3(.568,.64,.823),light);
  vec3 white=vec3(.967,.985,1.);
  vec3 body=mix(blue,white,dotL);
  body*=.838+.206*clod.y+.111*crystals.r;
  body+=smoothstep(.72,.96,crystals.g)*.153+.18*pow(1.-abs(n.z),4.);
  return body;
}

void main() {
  if(through && !REVERSE && camera.z < -HALF){
    vec2 d=gl_FragCoord.xy-film.zw;
    if(camera.y*length(d)>OPEN*length(vec3(d,camera.x)))discard;
  }
  vec2 st=local;
  bool mirror=surface.z>.5;
  bool snow=surface.y>.5;
  float ripple=.0;
  if(mirror) {
    ripple=noiseAt(gl_FragCoord.xy*vec2(.03,.37)+vec2(0.,camera.w*.53)).r;
    st.y=-st.y;
    st.x+=.13*(ripple-.5);
  }
  float r=length(st);
  float boundary=1.;
  if(snow)boundary+=.113*(noiseAt(st*6.).r-.5)+.054*(noiseAt(st*31.).g-.5);
  float aa=max(1./disc.z,length(vec2(dFdx(r),dFdy(r))));
  float a=1.-smoothstep(-.66,.66,(r-boundary)/aa);
  if(a<=.001) discard;
  vec3 n=normalize(vec3(st,sqrt(max(.0,1.-dot(st,st)))));
  float s=sin(surface.x), c=cos(surface.x);
  vec3 p=vec3(n.x,n.y*c+n.z*s,n.z*c-n.y*s);
  p.xy=mat2(.848,.53,-.53,.848)*p.xy;
  vec3 rgb=snow?packedSnow(n,p):rubber(n,p);
  if(mirror){
    a*=.46*(.23+.77*ripple)*(1.-smoothstep(-.35,1.,-st.y));
    rgb=mix(rgb,vec3(.096,.105,.118),.34);
  }
  rgb*=mix(vec3(.366,.247,.194),vec3(1.),OPEN);
  color=vec4(rgb,a*surface.w);
}
`

export class BallRender {
  private readonly shader: ReturnType<typeof program>
  constructor(private gl: WebGL2RenderingContext, make: typeof program) {
    this.shader = make(gl, vertex, fragment)
  }

  draw(view: Frame, time: number, { bodies }: Cast) {
    if (!bodies.length) return
    const { gl, shader } = this
    shader.prepare(view, time)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    function draw(ball: Body, mirror: boolean) {
      const disc = imageOf(ball,view,mirror)
      if (!disc) return
      const { x,y,radius } = disc
      const opacity = ball.opacity * (mirror ? .74 : 1)
      gl.uniform4f(shader.uniform('disc'), x,y,radius,ball.compression)
      gl.uniform3f(shader.uniform('squeeze'), disc.axis[0],disc.axis[1],disc.anisotropy)
      gl.uniform4f(shader.uniform('surface'),ball.spin,+ball.frost,+mirror,opacity)
      gl.uniform1i(shader.uniform('through'),+(ball.l>.15))
      gl.uniform1f(shader.uniform('light'),Math.min(1,Math.max(0,ball.l*1.6+.5)))
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    }
    for (const ball of bodies) {
      if (ball.l < 0 && ball.p[1] < GROUND + .42) draw(ball,true)
      draw(ball,false)
    }
    gl.disable(gl.BLEND)
  }

  dispose() { this.shader.dispose() }
}
