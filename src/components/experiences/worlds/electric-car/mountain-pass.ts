import * as T from 'three'
import { HILL } from '~/lib/drive-compare'
import { Skin, tau } from './shellMesh'

/** Road stations are distances along the grade, measured at the centre of the
 * car. The vehicle faces -X. The pavement shader, signs and wheels move in the
 * same reference frame, so scrubbing needs no separate scenery clock. */
export const roadX = (travel:number, station:number) => travel - station

/** Paint the bay into the asphalt. This runs before tyre/contact shadows. */
export const passSurface = `
  uniform float descent;
  uniform vec3 stations;
  float stripe(float x,float width) {
    float aa=max(.003,.6*fwidth(x));
    return 1.-smoothstep(width-aa,width+aa,abs(x));
  }
  vec3 pavement(vec2 p,float station,float near,float glow) {
    float z=abs(p.y);
    vec2 uv=vec2(station,p.y);
    float edge=step(2.43,z);
    float aggregate=noise(uv*vec2(2.1,14.))*.037+noise(uv*43.)*.043;
    float asphaltNoise=noise(uv*vec2(.3,1.9))-.5;
    float rut=band(z-.812,.086,.33);
    vec3 asphalt=vec3(.093,.128,.159)+vec3(.056,.072,.083)*near;
    asphalt+=aggregate+.043*asphaltNoise-.023*rut;
    asphalt+=vec3(.27,.146,.063)*glow*(.44+.53*asphaltNoise);
    asphalt*=1.-.29*edge;
    // Reflective edge paint, changing to a double line inside the bay.
    float line=stripe(z-2.13,.047);
    float ticks=stripe(z-2.32,.029)*stripe(mod(station+3.,6.)-3.,.35);
    float dash=stripe(z-1.945,.022)*stripe(mod(station+5.,10.)-5.,1.4);
    float entry=station-stations.x;
    float exitBay=stations.y-station;
    float between=min(entry,exitBay);
    float bay=smoothstep(-.016,.016,between);
    float corner=stripe(between,.11)*step(z,2.15);
    float side=bay*stripe(z-1.68,.053);
    float hashMark=bay*stripe(z-1.91,.17)*stripe(mod(entry-.8*z,.6)-.3,.072);
    float outer=stripe(z-2.85,.097);
    float reflector=stripe(mod(station+3.,6.)-3.,.077)*outer;
    float lane=1.-smoothstep(1.58,1.7,z);
    vec3 white=vec3(.72,.773,.751);
    vec3 mint=vec3(.36,.933,.789);
    asphalt=mix(asphalt,white,.7*line+.75*ticks+.39*dash+.18*outer);
    asphalt=mix(asphalt,vec3(.926,.651,.319),reflector);
    asphalt=mix(asphalt,vec3(.056,.36,.342),bay*lane*.49);
    asphalt=mix(asphalt,mint,max(side,.78*hashMark));
    asphalt=mix(asphalt,vec3(.842,1.,.917),corner);
    float endLine=stripe(station-stations.z,.146)*step(z,2.13);
    asphalt=mix(asphalt,vec3(.85,.57,.29),endLine);
    return asphalt*(.934+1.12*aggregate);
  }
`

const hash=(x:number)=> {
  const u=Math.sin(x*134.0893+2.153)*18467.293
  return u-Math.floor(u)
}
function noise(x:number) {
  const i=Math.floor(x), t=x-i
  return T.MathUtils.lerp(hash(i),hash(i+1),t*t*(3-2*t))
}
const ridge=(x:number)=>.56*noise(x)+.25*noise(x*2.6+13)+.13*noise(6.4*x+4)+.06*noise(18*x-7)
const margin=126

/** Several folded ridgelines and valley walls, each with its own parallax.
 * The washed-out colours of the high rock faces stand in for aerial haze. */
function mountains(small:boolean) {
  const positions:number[]=[], colors:number[]=[], indices:number[]=[]
  const profiles=[
    {run:89, height:20, base:.2, period:36, shade:0x415871, sun:0xb5aa98, foot:0x536978},
    {run:49, height:9, base:-.5, period:24, shade:0x294253, sun:0x78888b, foot:0x354f5b},
    {run:21, height:4.7, base:-1.6, period:17, shade:0x172d38, sun:0x385052, foot:0x1d3541},
  ]
  const n=small?192:320
  const tint=new T.Color()
  for(const side of [-1,1]) {
    for(const [k,range] of profiles.entries()) {
      const shade=new T.Color(range.shade), sun=new T.Color(range.sun), base=new T.Color(range.foot)
      const first=positions.length/3
      for(let i=0;i<=n;i++) {
        const x=margin-(HILL.end+2*margin)*i/n
        const phase=x/range.period+side*17.27+8.51*k
        const y=range.base+range.height*ridge(phase)
        const z=range.run*(.84+.32*noise(phase*1.35))
        const runoff=range.height*(.8+.37*hash(i+side))
        // Each slope leans into the valley in four irregular folds.
        for(let j=0;j<5;j++) {
          const t=j/4
          const fold=noise(phase*6+t*.62+3.1*k)
          const drop=j===0?0:runoff*t
          positions.push(x+1.67*t*fold,j===4?-9:y-drop,side*(z-drop*(.58+.72*fold)))
          const tilt=(ridge(phase-.03)-ridge(phase+.03))*4.8
          const light=T.MathUtils.clamp(.18+.4*fold+tilt,0,1)
          tint.copy(shade).lerp(sun,light**2).lerp(base,t)
          colors.push(tint.r,tint.g,tint.b)
          if(i>0&&j>0) {
            const a=first+5*i+j
            indices.push(a-6,a-5,a,a-6,a,a-1)
          }
        }
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const surface=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const mesh=new T.Mesh(geometry,surface)
  mesh.name='Ridges'
  return mesh
}

/** A single instanced conifer silhouette. Gaps between the groups leave the
 * mountain faces visible from the parked car, even in a side-on view. */
function pines(small:boolean) {
  const needles=new Skin()
  for(let j=0;j<5;j++) {
    needles.patch(j%2?0x233a42:0x283f43,7,1,(u,v)=>{
      const a=tau*u+j*2.59
      const r=(1-v)*(.17-.021*j)
      return [r*Math.cos(a),j*.164+.344*v+(1-v)*.073*hash(7*u+j*9),r*Math.sin(a)]
    },true)
  }
  const count=small?164:282
  const trees=new T.InstancedMesh(needles.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,toneMapped:false,side:T.DoubleSide,
  }),count)
  trees.name='Fir stands'
  const matrix=new T.Matrix4(), color=new T.Color()
  for(let i=0;i<count;i++) {
    const x=(hash(i+183)*(HILL.end+140)-70)
    const z=(i%3===0?-1:1)*(12+hash(i-15)*11)
    const height=2.6+hash(i-2.7)*3.8+2.1*noise(.13*x)
    matrix.makeScale(height,height,height).setPosition(-x,-4.3,z)
    trees.setMatrixAt(i,matrix)
    trees.setColorAt(i,color.setScalar(.58+.54*hash(i+41)))
  }
  return trees
}

/** One six-metre length of folded steel rail, repeated along the far shoulder.
 * The verge on the camera side is low so the tyres stay in view. */
function barriers() {
  const beam=new Skin()
  const flange=[[.313,2.93],[.34,2.86],[.386,2.85],[.44,2.92],[.494,2.85],[.54,2.86],[.57,2.93]]
  for(let i=0;i<flange.length-1;i++) {
    beam.patch([0x243646,0x455969,0x647886,0x293c4d,0x526976,0x9cabb0][i],1,1,
      (u,v)=>[6*u,flange[i+v][0],flange[i+v][1]])
  }
  for(const x of [0,3]) {
    beam.patch(0x394954,4,1,(u,v)=>[x+.074*Math.cos(tau*u),v*.61,2.97+.074*Math.sin(tau*u)],true)
    for(const y of [.36,.508]) beam.patch(0x96afbd,5,1,(u,v)=>[x+.012*v*Math.sin(tau*u),y+.012*v*Math.cos(tau*u),2.848],true)
  }
  for(const [bottom,top,finish] of [[.57,.91,0xbecad0],[.756,.886,0x2b3944],[.78,.858,0xffb15f]]) {
    beam.patch(finish,4,1,(u,v)=> {
      const r=bottom===.57?.086:bottom===.756?.09:.094
      return [r*Math.cos(tau*u),bottom+(top-bottom)*v,2.976+r*Math.sin(tau*u)]
    },true)
  }
  const count=2*Math.ceil(margin/6)+Math.ceil(HILL.end/6)
  const mesh=new T.InstancedMesh(beam.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,
  }),count)
  const matrix=new T.Matrix4()
  for(let i=0;i<count;i++) mesh.setMatrixAt(i,matrix.makeTranslation(margin-6*(i+1),0,0))
  mesh.name='Verge reflectors'
  return mesh
}

function bay() {
  const paint=new Skin()
  const left=-HILL.to, size=HILL.to-HILL.from
  paint.patch(0x57dfc9,1,1,(u,v)=>[left+size*u,.407+.071*v,2.843])
  for(const x of [left,left+size]) {
    for(const [y,h,color] of [[0,.22,0x1a303c],[.22,1,0x1a736d],[.78,.16,0xd1ffed],[1.01,.16,0x78f6dd]]) {
      const r=y>.77?.106:.10
      paint.patch(color,6,1,(u,v)=>[x+r*Math.cos(tau*u),y+h*v,2.55+r*Math.sin(tau*u)],true)
    }
  }
  const center=left+size*.5
  paint.patch(0x738e9e,6,1,(u,v)=>[center+.042*Math.cos(tau*u),v*1.83,2.82+.042*Math.sin(tau*u)],true)
  // Rounded enamel parking sign, drawn as geometry in metres.
  const curve=(x:number)=>Math.sign(x)*Math.abs(x)**.23
  for(const [r,z,color] of [[.39,2.759,0x103e46],[.365,2.756,0xccf9ef],[.338,2.753,0x136260]]) {
    paint.patch(color,40,1,(u,v)=>[center+r*v*curve(Math.sin(tau*u)),2.08+r*v*curve(Math.cos(tau*u)),z],true)
  }
  paint.patch(0xf2fffd,1,1,(u,v)=>[center+.142-.085*u,1.85+.46*v,2.75])
  paint.patch(0xf2fffd,1,1,(u,v)=>[center+.094-.154*u,2.24+.07*v,2.75])
  paint.patch(0xf2fffd,1,1,(u,v)=>[center+.094-.154*u,2.03+.07*v,2.75])
  paint.patch(0xf2fffd,18,1,(u,v)=>{
    const a=u*Math.PI,r=.07+.07*v
    return [center-.059-r*Math.sin(a),2.17+r*Math.cos(a),2.75]
  })
  const mesh=new T.Mesh(paint.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,
  }))
  mesh.name='Arrival bay'
  return mesh
}

export function createPass(small:boolean) {
  const root=new T.Group(), route=new T.Group()
  root.name='Descent'
  route.add(mountains(small),pines(small),barriers(),bay())
  root.add(route)
  const stations=new T.Vector3(HILL.from,HILL.to,HILL.end)
  function place(travel:number,pitch:number) {
    root.rotation.z=pitch
    route.position.x=roadX(travel,0)
  }
  return {root,stations,place}
}
