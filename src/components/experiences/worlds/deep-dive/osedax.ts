import * as T from 'three'
import { sequence } from './organic'
import { water, type Uniforms } from './water'

export type Strip = { start:number, sides:number, from:number, to:number, count:number }

/** Place roots inside the actual triangles of the upper arc. Each colony
 * follows the tilt of its own bone, even where a rib is broken or buried. */
export function colonies(bones:T.BufferGeometry, strips:Strip[]) {
  const random=sequence(24356)
  const roots:number[]=[], stems:number[]=[], fans:number[]=[]
  const p=bones.attributes.position
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
  const pin=new T.Vector3(), stem=new T.Vector3()
  for (const {start,sides,from,to,count} of strips) {
    const patches=2+Math.floor(4*random())
    for(let k=0;k<patches;k++) {
      const band=from+(k+.16+.68*random())*(to-from)/patches
      const width=(to-from)/patches*(.36+.814*random())
      const tilt=(random()-.5)*.114
      for(let j=0;j<count/patches;j++) {
        const t=T.MathUtils.clamp(band+width*(random()+random()-1),from,to-.001)
        const row=start+Math.floor(t)*sides
        let top=0
        for(let s=1;s<sides;s++) if(p.getY(row+s)>p.getY(row+top)) top=s
        const u=top+sides+(tilt+(random()+random()-1)*.154)*sides
        const left=row+Math.floor(u)%sides, right=row+(Math.floor(u)+1)%sides
        const along=t%1, across=u%1
        // The diagonal runs from left to right+sides. Barycentric placement
        // avoids hovering at the outer curve of the small vertebral processes.
        a.fromBufferAttribute(p,left)
        b.fromBufferAttribute(p,right+sides)
        c.fromBufferAttribute(p,along>across ? left+sides : right)
        pin.copy(a).multiplyScalar(1-Math.max(along,across))
          .addScaledVector(b,Math.min(along,across)).addScaledVector(c,Math.abs(along-across))
        const length=.017+.026*random()
        const spin=Math.PI*2*random()
        stem.set((random()-.32)*.49,1,(random()-.53)*.63).normalize().multiplyScalar(length)
        for(let l=0;l<4;l++){
          const az=spin+l*Math.PI/2
          const spread=length*(.15+.238*random())
          roots.push(pin.x,pin.y,pin.z)
          stems.push(stem.x,stem.y*(.86+.23*random()),stem.z)
          fans.push(spread*Math.cos(az),spread*Math.sin(az),random())
        }
      }
    }
  }
  const g=new T.InstancedBufferGeometry()
  const ribbon:number[]=[]
  for(let i=0;i<=3;i++) ribbon.push(-1,i/3,0,1,i/3,0)
  g.setIndex([0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7])
  g.setAttribute('position',new T.Float32BufferAttribute(ribbon,3))
  g.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),3))
  g.setAttribute('stem',new T.InstancedBufferAttribute(new Float32Array(stems),3))
  g.setAttribute('fan',new T.InstancedBufferAttribute(new Float32Array(fans),3))
  g.instanceCount=roots.length/3
  bones.computeBoundingSphere()
  g.boundingSphere=bones.boundingSphere!.clone()
  g.boundingSphere.radius+=.09
  return g
}

const vertex=/* glsl */`
attribute vec3 root, stem, fan;
uniform float uTime;
uniform vec2 uFrame;
varying vec3 p, blade;
void main(){
  float t=position.y;
  float tilt=t*t*(1.42-.42*t);
  vec3 current=vec3(.167+.188*sin(uTime*1.38+root.z*6.3+root.x*2.78),
    -.048,.139*cos(uTime*1.61+root.x*3.19+root.z*7.11+fan.z*.47));
  vec3 spread=vec3(fan.x,0.,fan.y)+stem.y*current;
  p=(modelMatrix*vec4(root+stem*t+spread*tilt,1.)).xyz;
  vec3 side=normalize(cross(stem+2.*t*spread,normalize(cameraPosition-p)));
  float diameter=length(p-cameraPosition)*2./(projectionMatrix[1][1]*uFrame.y);
  float radius=max(.00131+.00045*fan.z,.84*diameter);
  p+=side*position.x*radius;
  blade=vec3(position.xy,fan.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

const fragment=water+/* glsl */`
varying vec3 p, blade;
void main(){
  float x=abs(blade.x),t=blade.y;
  float soft=smoothstep(.032,.39,t)*(1.-smoothstep(.69,1.,t));
  float distant=smoothstep(.23,1.,fwidth(blade.x));
  float shaft=1.-smoothstep(.019,.228+distant*.48,x);
  float vane=(1.-smoothstep(.15,.98,x))*soft;
  float barb=smoothstep(-.66,.81,sin(152.*t-5.3*x+21.*blade.z));
  float strands=mix(barb,.64,smoothstep(.008,.029,fwidth(t)));
  float alpha=(.75*shaft+(.27+.38*strands)*vane*(1.-shaft))*(1.-smoothstep(.815,1.,t));
  float d=length(cameraPosition-p);
  vec3 source=searchLight(p)*exp((extinction-extinction.b)*min(9.,length(lampHead-p))*.9);
  vec3 plumeColour=mix(vec3(.172,.006,.015),vec3(.921,.267,.301),.64*t+.18*blade.z+.073*x);
  vec3 c=plumeColour*(source*.611+vec3(.038,.029,.037))*toCamera(d);
  gl_FragColor=vec4(finish(sensor(c*vec3(1.71,1.06,.967))),alpha*uShelf);
}`

export function featherBed(geometry:T.InstancedBufferGeometry,u:Uniforms) {
  const material=new T.ShaderMaterial({ uniforms:u, vertexShader:vertex, fragmentShader:fragment,
    transparent:true, side:T.DoubleSide, depthWrite:false })
  material.forceSinglePass=true
  return new T.Mesh(geometry,material)
}
