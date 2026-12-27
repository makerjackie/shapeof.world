import * as T from 'three'
import { build, seeded, TAU } from './workshop'
import { ripples } from './ripples'

/** The cut reveals the heat exchanger in the tank. Ice stays attached
 * to the coil. Its thickness, not the water level, changes on discharge.
 * This is a qualitative time lapse, not a storage capacity calculation. */
export function thermalStore(parent:T.Object3D) {
  const edge=-43.116, gap=.449, count=7, depth=7.949
  const r=seeded(3499)
  build(parent,'Submerged heat exchange coils',c=>{
    for(let i=0;i<count;i++){
      const x=edge+i*gap
      c.rod([x,1.466,depth],[x,3.847,depth],.063,0xb47e59,'steel',12)
      for(let j=0;j<8;j++){
        const y=1.723+.271*j
        c.rod([x,y,depth],[x,y+.035,depth],.072,0xebb276,'steel',10)
      }
      for(const s of [-1,1]){
        const y=s<0?1.514:3.831
        c.rod([x,y-.031,depth],[x,y+.031,depth],.101,0x99adbc,'steel',10)
      }
    }
    for(const y of [1.483,3.831]){
      c.rod([-43.397,y,depth],[-40.154,y,depth],.066,0x809099,'steel')
      c.bend([[-40.161,y,depth],[-40.087,y,depth],[-40.087,y,7.753],[-39.728,y,7.753]],.056,0x699aa1,'steel',.094)
    }
    for(const x of [-43.488,-40.073]){
      c.box(x,2.644,8.004,.131,2.535,.129,0x6f818b,'steel')
      for(let j=0;j<11;j++){
        const y=1.539+.222*j
        c.box(x,y,8.077,j%5===0?.089:.061,.016,.011,0xc6dcd7,'light')
      }
    }
    for(const y of [1.356,3.947]){
      for(let j=0;j<8;j++){
        const x=-43.369+j*.44
        c.rod([x,y,7.961],[x,y,8.019],.036,0xabbcc1,'steel',6)
      }
    }
  })

  const axis:number[]=[], verts:number[]=[], index:number[]=[]
  const segments=16
  for(let k=0;k<count;k++){
    for(let j=0;j<=18;j++){
      const h=j/18
      for(let i=0;i<=segments;i++){
        const a=TAU*i/segments
        const amount=(h===0 || h===1)?.38:1
        const radius=(.189+.006*Math.cos(a*4+j*.77)+.004*Math.cos(j*8.3+k*7))*amount
        const v=verts.length/3
        axis.push(edge+gap*k,depth,k)
        verts.push(radius*Math.cos(a),h,radius*Math.sin(a))
        if(i && j)index.push(v-18,v-1,v,v-18,v,v-17)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('axis',new T.Float32BufferAttribute(axis,3))
  g.setIndex(index)
  const tubes=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{melt:{value:0}},
    vertexShader:`
      uniform float melt;
      attribute vec3 axis;
      varying vec3 local;
      varying float loss;
      void main(){
        float h=position.y;
        float k=axis.z;
        loss=clamp(melt*(1.026+.22*sin(k*7.5)),0.,1.);
        float d=mix(1.,.335,loss);
        vec3 p=vec3(axis.x+d*position.x,2.669+2.21*(h-.5)*(1.-.76*loss),axis.y+d*position.z);
        local=vec3(position.x+k*.39,h*2.21,position.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec3 local;
      varying float loss;
      ${ripples}
      void main(){
        vec2 q=vec2(local.x+.42*local.z,local.y);
        float crystal=wetNoise(q*vec2(21.,7.))*.42+wetNoise(q*vec2(6.,11.))*.58;
        float frost=wetNoise(q*97.);
        float edge=1.-smoothstep(.03,.213,abs(local.z));
        vec3 c=mix(vec3(.072,.331,.492),vec3(.749,.94,.98),crystal+.21*edge+.105*frost);
        c+=vec3(.42,.58,.54)*smoothstep(.82,.986,frost);
        gl_FragColor=vec4(c,(.54+.24*crystal+.21*edge)*(1.-.15*loss));
        #include <colorspace_fragment>
      }
    `,
  }))
  g.boundingSphere=new T.Sphere(new T.Vector3(-41.78,2.648,7.95),2.33)
  tubes.name='Ice on tubes'
  parent.add(tubes)

  const bubbles=new T.BufferGeometry()
  const locations=[]
  for(let i=0;i<132;i++)locations.push(r(),r(),r())
  bubbles.setAttribute('position',new T.Float32BufferAttribute(locations,3))
  const air=new T.Points(bubbles,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tick:{value:0}},
    vertexShader:`
      uniform float tick;
      varying float opacity;
      void main(){
        float h=fract(position.y+tick*(.14+.16*position.z));
        vec3 p=vec3(-43.374+3.204*position.x+.016*sin(15.*h),1.55+2.28*h,8.09);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((26.+39.*position.z)/max(1.,-mv.z),.7,4.);
        opacity=.54*sin(3.1416*h);
      }
    `,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.72,.932,.987,opacity*(1.-smoothstep(.18,.5,length(gl_PointCoord-.5))));
        #include <colorspace_fragment>
      }
    `,
  }))
  bubbles.boundingSphere=g.boundingSphere
  air.name='Air released by melting'
  parent.add(air)
  return (time:number,action:number,elapsed:number)=>{
    tubes.material.uniforms.melt.value=action
    air.material.uniforms.tick.value=time
    air.visible=action>.12 && elapsed<4.5
  }
}
