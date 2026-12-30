import { Geometry, STRIDE, tau, type RGB, type V } from './geometry'
import type { Frame } from './projection'
import { common } from './rays'
import type { program } from './stage'

// A standing dressing mirror. The aperture lives in the z = 0 plane.
// Turn the woodwork with that exact plane, including its finite thickness.
export function standMesh() {
  const g = new Geometry()
  const rosewood: RGB = [.437,.216,.11], brass: RGB = [.83,.566,.242]
  const bead = (r: number, z: number, width: number, depth: number, metal=false) => {
    const pts = 176, sides = 12
    const first = g.vertices.length / STRIDE
    for(let j=0;j<pts;j++){
      const f=tau*j/pts, c=Math.cos(f), s=Math.sin(f)
      for(let i=0;i<sides;i++){
        const a=i*tau/sides, u=Math.cos(a), v=Math.sin(a)
        g.vertex([(r+width*u)*c,(r+width*u)*s,z+depth*v], [c*u,s*u,v],
          metal ? brass : rosewood, metal ? 2 : 1, i/sides, f)
        const k=first+j*sides, h=first+((j+1)%pts)*sides, l=(i+1)%sides
        g.quad(k+i,h+i,h+l,k+l)
      }
    }
  }
  bead(1.033,0,.047,.066)
  bead(1.076,0,.016,.059)
  for (const s of [-1,1]) {
    bead(1.006,s*.046,.011,.015,true)
    bead(1.064,s*.045,.007,.011,true)
    const x = 1.164*s
    // Turned uprights with spun collars, an axle and two lifting feet.
    const y=[-1.624,-1.58,-1.497,-1.462,-1.41,-1.376,-1.298,-.25,-.183,-.116,-.074,.041,.096,.152,.203,.224]
    const r=[.078,.079,.068,.048,.067,.056,.041,.036,.061,.044,.067,.063,.046,.037,.061,.005]
    g.tube(y.map(h=>[x,h,0] as V),r,rosewood,1,18)
    for(const h of [-1.454,-.194,.092])
      g.tube([[x,h-.015,0],[x,h+.015,0]],[.06,.06],brass,2,18)
    g.tube([[1.063*s,0,0],[1.25*s,0,0]],[.038,.042],brass,2,12)
    g.ellipsoid([s*1.251,0,0],[.027,.057,.057],brass,2,14)
    const shape=[-.406,-.354,-.291,-.203,-.092,0,.092,.203,.291,.354,.406]
    g.tube(shape.map(t=>[x,-1.563-.064*Math.abs(t)/.406,t] as V),
      [.013,.059,.068,.039,.056,.087,.056,.039,.068,.059,.013],rosewood,1,14)
    for(const t of [-.313,.313]){
      g.tube([[x,-1.691,t],[x,-1.625,t]],[.065,.062],rosewood,1,12)
      g.tube([[x,-1.695,t],[x,-1.676,t]],[.066,.067],brass,2,12)
    }
    g.tube([[x,-1.15,0],[s*.822,-1.382,0]],[.029,.021],rosewood,1,12)
  }
  g.tube([[-1.16,-1.385,0],[1.16,-1.385,0]],[.048,.048],rosewood,1,12)
  // Shadow under the legs and warm/cool spill immediately below the opening.
  const support=g.indices.length
  const pad=(x:number,w:number,d:number,kind:number,z=0)=>{
    const a=g.vertices.length/STRIDE
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])
      g.vertex([x+u*w,-1.697,z+d*v],[0,1,0],rosewood,kind,u,v)
    g.quad(a,a+1,a+2,a+3)
  }
  pad(0,1.65,.84,4)
  pad(-1.164,.279,.647,3)
  pad(1.164,.279,.647,3)
  for(const s of [-1,1])for(const z of [-.313,.313])pad(s*1.164,.179,.177,3,z)
  return {g,support}
}

const vertex = /* glsl */ `#version 300 es
${common}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 hue;
layout(location=3) in vec3 param;
uniform bool reflection;
out vec3 p, vN, tint;
out vec2 uv;
flat out int material;
out float shadowDepth;
void main(){
  vec3 a=position;
  float stretch=clamp((flatDoor.y-.282*film.y)*flatDoor.w/flatDoor.z,1.55,3.03);
  if(abs(a.x)>1.0921 || a.y< -1.098) a.y-=clamp(-a.y-.29,0.,1.)*(stretch-1.697);
  float ca=cos(bearing.z), sa=sin(bearing.z);
  mat3 rot=mat3(ca,0.,sa,0.,1.,0.,-sa,0.,ca);
  if(reflection)a.y=-stretch*2.-a.y;
  vec3 v=rot*a;
  shadowDepth=abs(a.y+stretch);
  p=a; vN=rot*normal; tint=hue; uv=param.yz;
  material=int(param.x);
  // The comparison has its own off-axis projection beside the mouth.
  float dist=1.-.28*v.z;
  vec2 xy=v.xy;
  vec2 clip=2.*(flatDoor.xy*dist+xy*flatDoor.z)/film.xy-dist;
  gl_Position=vec4(clip,(-.14*v.z+.001)*dist,dist);
}
`
const fragment=/* glsl */ `#version 300 es
${common}
in vec3 p, vN, tint;
in vec2 uv;
in float shadowDepth;
flat in int material;
uniform bool reflection;
out vec4 color;
void main(){
  vec3 rgb; float alpha=1.;
  if(material>=3){
    float r=dot(uv,uv);
    alpha=exp(-3.9*r)*(1.-smoothstep(.75,1.,r));
    rgb=material==3?vec3(.035,.025,.02):vec3(.605,.701,.845);
    alpha*=material==3?.85:.26;
  }else{
    vec3 n=normalize(vN);
    vec3 key=normalize(vec3(.93,.6,.29));
    vec3 glint=normalize(vec3(-.18,.47,.86));
    vec3 warm=vec3(1.,.639,.338),ice=vec3(.706,.819,1.);
    float metal=material==2?1.:0.;
    float age=noiseAt(p.xy*vec2(61.,47.)+p.z*16.).g;
    float grainy=noiseAt(uv*vec2(88.,8.)+age*.58).b;
    float rim=1.-abs(n.z);
    vec3 wood=tint*(.72+.235*age+.394*grainy);
    float glow=sat(.893-dot(p,vec3(0.,-.31,0.)));
    rgb=wood*(.304+.735*ice*sat(dot(key,n))+.548*warm*sat(-n.x)+.187*n.y);
    rgb+=ice*(.084+.29*metal)*pow(rim,2.)*glow;
    rgb+=warm*pow(sat(dot(n,glint)),mix(17.,32.,metal))*(.19+.57*metal);
    rgb+=ice*pow(sat(dot(n,normalize(vec3(.63,.28,.8)))),17.)*(.124+.457*metal);
    rgb*=.56+.44*smoothstep(.02,.24,shadowDepth);
    if(reflection){
      float pool=noiseAt(gl_FragCoord.xy*vec2(.027,.16)).g;
      alpha=.42*pool*(1.-smoothstep(.01,.88,shadowDepth));
      rgb=mix(rgb,vec3(.08,.058,.032),.62);
    }
  }
  color=vec4(rgb,alpha*smoothstep(.05,.45,flatDoor.w));
}
`

export class Stand {
  private readonly shader: ReturnType<typeof program>
  private readonly vao: WebGLVertexArrayObject
  private readonly vbo: WebGLBuffer
  private readonly ebo: WebGLBuffer
  private readonly count: number
  private readonly support: number

  constructor(private gl:WebGL2RenderingContext,make:typeof program){
    this.shader=make(gl,vertex,fragment)
    const {g,support}=standMesh()
    this.count=g.indices.length
    this.support=support
    this.vao=gl.createVertexArray()!
    this.vbo=gl.createBuffer()!
    this.ebo=gl.createBuffer()!
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.vertices),gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ebo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(g.indices),gl.STATIC_DRAW)
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,4*STRIDE,12*i)
    }
    gl.bindVertexArray(null)
  }

  draw(view:Frame,time:number){
    if(view.flat[3]<.003)return
    const {gl,shader}=this
    shader.prepare(view,time)
    const mirror=shader.uniform('reflection')
    gl.bindVertexArray(this.vao)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    gl.uniform1i(mirror,0)
    gl.drawElements(gl.TRIANGLES,this.count-this.support,gl.UNSIGNED_INT,this.support*4)
    gl.enable(gl.DEPTH_TEST)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform1i(mirror,1)
    gl.drawElements(gl.TRIANGLES,this.support,gl.UNSIGNED_INT,0)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform1i(mirror,0)
    gl.drawElements(gl.TRIANGLES,this.support,gl.UNSIGNED_INT,0)
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
  }
  dispose(){
    const gl=this.gl
    gl.deleteBuffer(this.vbo)
    gl.deleteBuffer(this.ebo)
    gl.deleteVertexArray(this.vao)
    this.shader.dispose()
  }
}
