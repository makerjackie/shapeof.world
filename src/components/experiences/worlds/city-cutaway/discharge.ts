import * as T from 'three'
import { seeded, TAU } from './workshop'
import { ripples } from './ripples'

/** The free surface and jets use the same world-space impact coordinates.
 * Two pumps discharge vertically. Flow out of the flap is a horizontal jet.
 * Distances, time and apparent volume are compressed for the section. */
export const SPOUT_Y=7.5, OUTLET_Y=3.42
export const PUMPS:[x:number,z:number][]=[[54.6,7.7],[57.7,8.9]]
export function waterSheet(width:number,depth:number,river=true) {
  const mat=new T.ShaderMaterial({
    uniforms:{time:{value:0}, size:{value:new T.Vector2(width,depth)}, power:{value:new T.Vector2()}},
    side:T.DoubleSide,
    defines:river?{TIDAL:1}:{},
    vertexShader:`
      uniform float time;
      varying vec2 tex;
      varying vec3 world;
      void main(){
        tex=uv;
        vec3 p=position;
        p.z+=.012*sin(p.y*2.3+time*.95)+.016*sin(2.4*p.x+3.4*p.y-time*2.);
        world=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:`
      varying vec2 tex;
      varying vec3 world;
      uniform float time;
      uniform vec2 size,power;
      ${ripples}
      // Long ring waves leave the impact area, white aeration remains at it.
      vec2 breaker(vec2 delta,float width,float jitter){
        float d=max(.0,length(delta)/width+jitter*.29);
        float ring=(1.-smoothstep(.0,2.85,d))*(.5+.5*cos(17.1*d-7.2*time));
        float foam=1.-smoothstep(.12,.9,d);
        return vec2(ring,foam);
      }
      void main(){
        vec2 p=world.xz;
        vec2 edge=(.5-abs(tex-.5))*size;
        float t=time*.79;
        float depth=smoothstep(.0,1.71,min(edge.x,edge.y));
        float longWave=capillary(p*vec2(.53,.719),t);
        float crest=capillary(p*vec2(2.3,4.46)+longWave*1.46,-t);
        float detail=wetNoise(p*vec2(11.6,17.4)+crest*3.96+vec2(.9*t,-1.91*t));
        float pattern=.34*longWave+.51*crest+.15*detail;
        float face=pow(1.-clamp(abs(normalize(cameraPosition-world).y),0.,1.),2.);
        float glint=smoothstep(.56,.84,pattern)*(.49+face);
        vec3 color=mix(vec3(.085,.27,.31),vec3(.17,.42,.45),smoothstep(.17,.75,longWave));
        color=mix(color,vec3(.52,.72,.80),clamp(face*.62+smoothstep(.23,.81,pattern)*.2,0.,1.));
        color+=vec3(.34,.38,.36)*glint;
        vec2 impact=vec2(0.);
        float jitter=1.33*(crest-.51)+.29*(detail-.41);
        #ifdef TIDAL
          for(int i=0;i<2;i++){
            float z=i==0?7.7:8.9;
            impact+=power.x*breaker(p-vec2(62.1,z),.95,jitter);
          }
          impact+=power.y*breaker((p-vec2(62.6,8.4))*vec2(1.,.79),1.05,jitter);
        #else
          impact+=power.x*breaker(p-vec2(54.6,7.7),.93,jitter);
          impact+=power.y*breaker(p-vec2(57.7,8.9),1.36,jitter);
        #endif
        color*=.8+.2*depth;
        color+=vec3(.12,.16,.16)*impact.x*(.57+.64*detail);
        color=mix(color,vec3(.748,.932,.94),clamp(impact.y*(.36+.87*detail),0.,1.));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(width,depth,28,river?80:24),mat)
  mesh.rotation.x=-Math.PI/2
  return mesh
}

const jets=`
  uniform float time, level, pumping, gravity;
  varying float energy;
  vec3 origin(float i){
    return i<1.5?vec3(62.1,${SPOUT_Y.toFixed(2)},i<.5?7.7:8.9):vec3(61.05,${(OUTLET_Y-.3).toFixed(2)},8.4);
  }
`

/** Fraying water columns, with ballistic spray where they meet the river. */
export function discharge(parent:T.Group) {
  const uniforms={time:{value:0},level:{value:1.5},pumping:{value:0},gravity:{value:1}}
  const grid=new T.BufferGeometry(), coords:number[]=[], faces:number[]=[]
  for(let k=0;k<3;k++)for(let j=0;j<=24;j++)for(let i=0;i<=26;i++){
    const n=coords.length/3
    coords.push(i/26,j/24,k)
    if(i&&j)faces.push(n-28,n-27,n,n-28,n,n-1)
  }
  grid.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  grid.setIndex(faces)
  const water=new T.Mesh(grid,new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
    vertexShader:jets+`
      varying vec3 world;
      varying vec2 tex;
      void main(){
        float i=position.z;
        vec3 spout=origin(i);
        float down=position.y, spread=position.x*6.283185;
        energy=i>1.5?gravity:pumping;
        tex=position.xy;
        float run=down-time*1.34+i;
        float wobble=sin(19.*run+3.*spread)+.56*cos(31.*run-5.*spread);
        float a=spread+.07*wobble;
        vec3 p=spout;
        float r=.359*(1.+down*(.061*wobble-.17))*(.27+.73*energy);
        if(i<1.5){
          p.y=mix(spout.y,level-.069,down);
          p.xz+=r*vec2(cos(a),sin(a));
        }else{
          p.x+=down*1.529;
          p.y=mix(spout.y,level-.107,down*down)-.009*down+.79*r*sin(a);
          p.z+=r*1.961*cos(a);
        }
        world=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:jets+`
      varying vec3 world;
      varying vec2 tex;
      ${ripples}
      void main(){
        if(energy<.008)discard;
        vec2 uv=vec2(tex.x*36.,tex.y*4.2-time*6.);
        float ribbon=wetNoise(uv+wetNoise(uv*.36)*1.6);
        float bubbles=wetNoise(uv*vec2(2.6,4.4));
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        float gleam=pow(1.-abs(dot(n,normalize(world-cameraPosition))),2.);
        float white=smoothstep(.18,.90,ribbon*.68+gleam*.47+bubbles*.36+tex.y*.23);
        vec3 c=mix(vec3(.18,.52,.63),vec3(.93,.985,1.),white);
        gl_FragColor=vec4(c,(.6+.3*white+.1*bubbles)*smoothstep(.0,.27,energy));
        #include <colorspace_fragment>
      }
    `,
  }))
  water.name='Falling jets'
  const rand=seeded(3185)
  const n=1452, data=new Float32Array(n*3)
  for(let i=0;i<n;i++)data.set([rand(),rand()*TAU,i%3],3*i)
  const seeds=new T.BufferGeometry()
  seeds.setAttribute('position',new T.BufferAttribute(data,3))
  const spray=new T.Points(seeds,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:jets+`
      void main(){
        float i=position.z, s=position.x, a=position.y;
        float g=i>1.5?gravity:pumping;
        float q=fract(time*1.73+s);
        vec3 p=origin(i);
        if(i>1.5)p.x+=1.48;
        float v=fract(s*109.13);
        float breadth=.236+(.22+.94*v)*q;
        p.y=level+.041+q*(1.-q)*(.63+1.21*v)*g;
        p.xz+=breadth*vec2(cos(a),sin(a)*(i>1.5?1.11:.89));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        energy=(.62+.38*v)*(1.-q*q)*g;
        gl_PointSize=clamp((27.+73.*v)/max(1.,-mv.z),.91,6.23);
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      varying float energy;
      void main(){
        if(energy<.003)discard;
        float a=1.-smoothstep(.19,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.807,.968,1.,a*energy);
        #include <colorspace_fragment>
      }
    `,
  }))
  spray.name='Aerated water'
  water.frustumCulled=spray.frustumCulled=false
  parent.add(water,spray)
  return (t:number,level:number,pumping:number,gravity:number)=>{
    uniforms.time.value=t
    uniforms.level.value=level
    uniforms.pumping.value=pumping
    uniforms.gravity.value=gravity
    water.visible=spray.visible=Math.max(pumping,gravity)>.002
  }
}
