import * as T from 'three'
import { HILL } from '~/lib/drive-compare'
import { Skin, tau } from './shellMesh'

/** Road stations are distances along the grade, measured at the centre of the
 * car. The vehicle faces -X. The pavement shader, signs and wheels move in the
 * same reference frame, so scrubbing needs no separate scenery clock. */
export const roadX = (travel:number, station:number) => travel - station

export const grain=`
  float hash(vec2 p) {
    vec3 r=fract(p.xyx*vec3(.1031,.1030,.0973));
    r+=dot(r,r.yzx+33.33);
    return fract((r.x+r.y)*r.z);
  }
  float noise(vec2 p) {
    vec2 f=fract(p);
    vec2 i=floor(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
  }
  float band(float v,float edge,float wide) {
    return 1.-smoothstep(edge,edge+wide,abs(v));
  }
`

/** Paint the bay into the asphalt. This runs before tyre/contact shadows. */
export const passSurface = `
  uniform float descent;
  uniform vec3 stations;
  float stripe(float x,float width) {
    float aa=clamp(.6*fwidth(x),.003,.11);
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

/** A single continuous height field from the edge of the hard shoulder to
 * the high ridge. Each section is [run, elevation, relief, wavelength] in m.
 * The two verges share a cross-section but their folds are independent. */
const slopes=[
  [3.14,-.033,0,1],[3.46,-.031,.095,1.6],[4.8,-.31,.54,3],
  [7.6,-1.43,1.2,7],[12.3,-2.37,1.9,9],[17,-2.08,2.6,11],[23,-1.03,3.1,13],
  [31,.12,4.4,17],[38,1.26,5.2,17],[44,-1.7,3.2,21],
  [51,.45,5.8,22],[61,2.19,8.8,22],[69,3.33,11,23],[77,1.37,9,24],
  [91,-1.6,8,27],[105,1.92,12.2,30],[117,4.1,17,31],
  [125,5.41,19,32],[133,6.48,21,33],[148,2.43,15,34],[165,-4,8,36],
]
function elevation(x:number,side:number,i:number) {
  const [r,y,amplitude,period]=slopes[i]
  const fold=(x+r*.45)/period+side*7.83
  const height=ridge(fold)-.5
  const spine=.47-Math.abs(2*noise(fold*3.81+2.47)-1)
  return y+amplitude*(height+.24*spine)
}

const rockSurface=`
  varying vec3 site, sight, slope, skyTint;
  ${grain}
  void main() {
    float z=abs(site.z);
    float y=site.y;
    vec3 n=normalize(slope);
    vec3 d=normalize(sight);
    // Large fractures and finer bands run across the face, in object
    // coordinates. Reversing the car cannot make the rock pattern swim.
    vec2 q=vec2(site.x+.27*y,z-.5*y);
    float ledge=noise(q*.32);
    float strata=noise(q*vec2(1.3,2.6)+.58*ledge);
    float gravel=noise(q*vec2(4.6,9.1));
    float rock=.54*ledge+.3*strata+.16*gravel;
    float frost=smoothstep(4.3,6.4,y+(rock-.5)*5.7)*smoothstep(86.,119.,z);
    float light=dot(n,normalize(vec3(.85,.34,.32)));
    float high=smoothstep(4.,135.,z);
    float dawn=pow(max(0.,dot(d,normalize(vec3(.276,.076,1.)))),8.);
    float face=smoothstep(.17,.79,light+.54*(rock-.5));
    float exposed=smoothstep(.31,.7,1.-n.y+.68*rock+.28*high);
    vec3 spruce=mix(vec3(.044,.099,.118),vec3(.113,.196,.196),rock);
    vec3 granite=mix(vec3(.112,.162,.212),vec3(.261,.313,.35),rock);
    vec3 c=mix(spruce,granite,exposed);
    c+=vec3(.21,.212,.206)*frost;
    c+=vec3(.348,.212,.119)*face*(.18+.82*high)*(.36+.64*dawn);
    // Mist collects at the foot of each range, around the unlit slopes.
    float air=smoothstep(7.,146.,z);
    float mist=(1.-smoothstep(-1.5,4.8,y+rock*1.5))*smoothstep(7.,57.,z);
    vec3 haze=skyTint+vec3(.36,.138,.032)*dawn;
    c=mix(c,haze,.49*air+.29*mist);
    c+=vec3(.098,.044,.018)*dawn*high;
    float edge=1.-smoothstep(3.33,4.72,z);
    vec3 soil=vec3(.116,.132,.132)+vec3(.132,.115,.088)*gravel;
    c=mix(c,soil,edge);
    c*=.79+.21*smoothstep(3.14,3.7,z);
    gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
  }
`

function mountains(small:boolean) {
  const positions:number[]=[], colors:number[]=[], indices:number[]=[]
  const rows=slopes.length, n=small?306:472
  for(const side of [1,-1]) {
    for(let i=0;i<=n;i++) {
      const x=196-(HILL.end+392)*i/n
      for(let j=0;j<rows;j++) {
        const z=slopes[j][0]
        const y=elevation(x,side,j)
        positions.push(x,y,side*z)
        // Desaturate the high ridge in the cooler light above the valley.
        const shade=T.MathUtils.smoothstep(z,3,135)
        colors.push(.214+.181*shade,.346+.168*shade,.433+.2*shade)
        if(i>0&&j>0) {
          const a=positions.length/3-1
          if(side===1) indices.push(a-rows-1,a-1,a,a-rows-1,a,a-rows)
          else indices.push(a-rows-1,a,a-1,a-rows-1,a-rows,a)
        }
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const surface=new T.ShaderMaterial({
    side:T.DoubleSide,toneMapped:false,vertexColors:true,fragmentShader:rockSurface,
    vertexShader:`
      varying vec3 site, sight, slope, skyTint;
      void main(){
        site=position;
        skyTint=color;
        slope=normal;
        vec4 pos=modelMatrix*vec4(site,1.);
        sight=pos.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*pos;
      }`
  })
  const mesh=new T.Mesh(geometry,surface)
  mesh.name='Ridges'
  mesh.renderOrder=5
  const step=(HILL.end+392)/n
  // Sample the exact triangle on which a trunk or stone stands. Re-evaluating
  // the continuous noise field would let roots float above sparse phone meshes.
  function height(x:number,z:number) {
    const u=(196-x)/step, i=Math.floor(u), dx=u-i
    const run=Math.abs(z)
    let j=0
    while(j<rows-2&&slopes[j+1][0]<run)j++
    const dz=(run-slopes[j][0])/(slopes[j+1][0]-slopes[j][0])
    const a=rows*(i+(z<0?n+1:0))+j
    const y=(k:number)=>positions[3*(a+k)+1]
    return dx>=dz?y(0)*(1-dx)+y(rows)*(dx-dz)+y(rows+1)*dz:
      y(0)*(1-dz)+y(1)*(dz-dx)+y(rows+1)*dx
  }
  return {mesh,height}
}
type Height=ReturnType<typeof mountains>['height']

/** The whorls are separate tapered fans, sprouting in a spiral from a slim
 * trunk. Irregular terminal shoots break up the silhouette against the sky. */
function pines(small:boolean,height:Height) {
  const needles=new Skin()
  needles.patch(0x373732,5,1,(u,v)=>{
    const r=.013-.009*v
    return [r*Math.cos(tau*u),v*.943-.017,r*Math.sin(tau*u)]
  },true)
  const levels=small?27:39
  for(let i=0;i<levels;i++) {
    const s=i/levels,a=i*2.394+.24*hash(i+9)
    const length=(.036+.15*(1-s))*(.77+.41*hash(i*3.47))
    const y=.25+.74*s
    const light=.5+.5*Math.cos(a-1.1)
    const color=light<.29?0x11242c:light<.65?0x172f35:light<.87?0x213a3a:0x374a41
    needles.patch(color,3,1,(u,v)=>{
      const outer=Math.abs(u-.5)*2
      const radius=length*(v?1-.42*outer+.23*hash(i+21*u):.066)
      const drop=length*(.845+.31*outer+.39*hash(i+23*u))*v
      const width=(u-.5)*length*(v?1.19:.18)
      return [radius*Math.cos(a)-width*Math.sin(a),y-drop-.071*outer*(1-v),radius*Math.sin(a)+width*Math.cos(a)]
    })
  }
  const count=small?187:286
  const trees=new T.InstancedMesh(needles.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,toneMapped:false,side:T.DoubleSide,
  }),count)
  trees.name='Fir stands'
  const matrix=new T.Matrix4(), color=new T.Color(), size=new T.Vector3()
  for(let i=0;i<count;i++) {
    const x=39-hash(i+183)*(HILL.end+78)
    const z=(i%4===0?-1:1)*(10.4+hash(i-15)*17)
    const h=1.82+hash(i-2.7)*1.63+1.07*(noise(.19*x)-.5)
    const r=h*(.88+.63*hash(i-7))
    matrix.makeRotationY(tau*hash(i+1.5)).scale(size.set(r,h,r))
    matrix.setPosition(x,height(x,z)-.045,z)
    trees.setMatrixAt(i,matrix)
    trees.setColorAt(i,color.setScalar(.57+.48*hash(i+41)+.014*(Math.abs(z)-10)))
  }
  return trees
}

/** Low tufts of dry grass and angular granite chips on both sides of the
 * tarmac. Keep foliage below the sight line to the contact patches. */
function verge(small:boolean,height:Height) {
  const clump=new Skin()
  for(let i=0;i<3;i++) {
    const radius=.06+.109*hash(i)
    const x=.44*hash(i+17)-.22
    const z=.37*hash(i-31)-.18
    clump.patch([0x464745,0x373b3c,0x54524a][i],5,2,(u,v)=>{
      const r=radius*(1-.75*v*v)
      return [x+r*Math.cos(tau*u),radius*(v-.4+.2*hash(5*u+i)),z+.72*r*Math.sin(tau*u)]
    })
  }
  for(let i=0;i<(small?14:24);i++) {
    const azimuth=i*2.382,r=.11+.175*hash(i-22),h=.09+.213*hash(i+23)
    const width=.011+.016*hash(i+8)
    clump.patch([0x435049,0x344137,0x585441,0x827055][i%4],1,1,(u,v)=>{
      const f=r*(.44+.56*v)
      return [f*Math.cos(azimuth)+width*u*(1-v),h*v-.04,f*Math.sin(azimuth)+width*u*(1-v)]
    })
  }
  const count=small?231:384
  const bank=new T.InstancedMesh(clump.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,toneMapped:false,side:T.DoubleSide,
  }),count)
  bank.name='Grass and scree'
  const matrix=new T.Matrix4(), color=new T.Color(), scale=new T.Vector3()
  for(let i=0;i<count;i++) {
    const x=26-hash(i-29)*(HILL.end+52)
    const z=(i%3===0?-1:1)*(3.62+hash(i+52)*2.11)
    const h=.46+1.02*hash(i-38)
    matrix.makeRotationY(tau*hash(i-17)).scale(scale.set(h,h,h))
    matrix.setPosition(x,height(x,z),z)
    bank.setMatrixAt(i,matrix)
    bank.setColorAt(i,color.setScalar(.55+.72*hash(i-13)))
  }
  return bank
}

/** One six-metre length of folded steel rail, repeated along the far shoulder.
 * The verge on the camera side is low so the tyres stay in view. */
function barriers() {
  const beam=new Skin()
  const flange=[[.284,2.948],[.313,2.93],[.34,2.86],[.386,2.85],[.44,2.92],[.494,2.85],[.54,2.86],[.57,2.93],[.582,2.957]]
  for(let i=0;i<flange.length-1;i++) {
    beam.patch([0x1e2e39,0x243646,0x455969,0x6e8390,0x293c4d,0x526976,0x9cabb0,0xbcbdb4][i],1,1,
      (u,v)=>[6*u,flange[i+v][0],flange[i+v][1]])
  }
  // Reflective lip, expansion seam, base plates and anchor bolts.
  for(const side of [-1,1]) {
    beam.patch(0x3b4142,1,1,(u,v)=>[6*u,-.001-.078*v,side*3.266])
    beam.patch(0x8f9691,1,1,(u,v)=>[6*u,-.001,side*(3.256+.033*v)])
    beam.patch(0x6e6d62,1,1,(u,v)=>[.018*u,-.0005,side*(2.981+.31*v)])
  }
  for(const x of [0,3]) {
    beam.patch(0x566977,4,1,(u,v)=>[x+.159*Math.cos(tau*u+.785)*v,.018,2.97+.159*Math.sin(tau*u+.785)*v],true)
    for(const x0 of [-.072,.072])beam.patch(0x83969e,5,1,(u,v)=>[x+x0+.017*v*Math.cos(tau*u),.022,2.896+.017*v*Math.sin(tau*u)],true)
    beam.patch(0x394954,4,1,(u,v)=>[x+.074*Math.cos(tau*u),v*.61,2.97+.074*Math.sin(tau*u)],true)
    for(const y of [.36,.508]) beam.patch(0x96afbd,5,1,(u,v)=>[x+.012*v*Math.sin(tau*u),y+.012*v*Math.cos(tau*u),2.848],true)
  }
  // Black retroreflector panels with an amber prismatic insert and a cap.
  for(const [bottom,top,finish] of [[.57,.943,0xbfcbd1],[.756,.896,0x172837],[.776,.86,0xe59646]]) {
    beam.patch(finish,4,1,(u,v)=>{
      const r=bottom===.57?.088:bottom===.756?.09:.092
      return [r*Math.cos(tau*u+.785),bottom+(top-bottom)*v,2.976+r*Math.sin(tau*u+.785)]
    },true)
  }
  beam.patch(0xefe1c1,4,1,(u,v)=>[.088*v*Math.cos(tau*u+.785),.944,2.976+.088*v*Math.sin(tau*u+.785)],true)
  beam.patch(0xffe7ab,1,1,(u,v)=>[.103*(u-.5),.802+.038*v,2.908])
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
  // Two recessed enamel signs, one in each half of the stopping area.
  // The taller marker posts above still sit exactly at the measured edges.
  const curve=(x:number)=>Math.sign(x)*Math.abs(x)**.23
  for(const center of [left+.25*size,left+.75*size]) {
    const y=1.762
    paint.patch(0x82919a,8,1,(u,v)=>[center+.037*Math.cos(tau*u),v*y,2.59+.037*Math.sin(tau*u)],true)
    paint.patch(0x324452,8,1,(u,v)=>[center+.069*Math.cos(tau*u),v*.16,2.59+.069*Math.sin(tau*u)],true)
    for(const [r,z,color] of [[.308,2.55,0x39525e],[.305,2.517,0x103e46],[.286,2.513,0xc4efe3],[.264,2.509,0x13554e]]) {
      paint.patch(color,32,1,(u,v)=>[center+r*v*curve(Math.sin(tau*u)),y+r*v*curve(Math.cos(tau*u)),z],true)
    }
    paint.patch(0x88a3a4,32,1,(u,v)=>[center+.307*curve(Math.sin(tau*u)),y+.307*curve(Math.cos(tau*u)),2.55-.033*v],true)
    paint.patch(0xeffdfb,1,1,(u,v)=>[center+.112-.068*u,y-.18+.36*v,2.506])
    paint.patch(0xeffdfb,1,1,(u,v)=>[center+.071-.118*u,y+.124+.056*v,2.506])
    paint.patch(0xeffdfb,1,1,(u,v)=>[center+.071-.118*u,y-.04+.056*v,2.506])
    paint.patch(0xeffdfb,16,1,(u,v)=>{
      const a=u*Math.PI,r=.054+.056*v
      return [center-.046-r*Math.sin(a),y+.07+r*Math.cos(a),2.506]
    })
  }
  const mesh=new T.Mesh(paint.geometry(),new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,
  }))
  mesh.name='Arrival bay'
  return mesh
}

/** Compact the immutable instance tables into the visible prefix. A single
 * bounding sphere for all 210 m would submit every blade of grass on every
 * frame. Only changed slots are copied, including after a reverse seek. */
function visibleInstances(mesh:T.InstancedMesh) {
  const matrices=mesh.instanceMatrix.clone()
  const colors=mesh.instanceColor?.clone()
  const matrix=new T.Matrix4()
  const indices=new Int32Array(mesh.count)
  const spheres=Array.from({length:mesh.count},(_,i)=>{
    indices[i]=i
    mesh.getMatrixAt(i,matrix)
    return mesh.geometry.boundingSphere!.clone().applyMatrix4(matrix)
  })
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor?.setUsage(T.DynamicDrawUsage)
  return (view?:T.Frustum)=>{
    let n=0,dirty=false
    for(let i=0;i<spheres.length;i++) {
      if(view&&!view.intersectsSphere(spheres[i]))continue
      if(indices[n]!==i) {
        indices[n]=i
        mesh.instanceMatrix.copyAt(n,matrices,i)
        if(colors)mesh.instanceColor?.copyAt(n,colors,i)
        dirty=true
      }
      n++
    }
    mesh.count=n
    if(dirty) {
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
}

export function createPass(small:boolean) {
  const root=new T.Group(), route=new T.Group()
  root.name='Descent'
  const {mesh,height}=mountains(small)
  const repeated=[pines(small,height),verge(small,height),barriers()]
  const cull=repeated.map(visibleInstances)
  const frustum=new T.Frustum(),clip=new T.Matrix4()
  route.add(mesh,...repeated,bay())
  root.add(route)
  const stations=new T.Vector3(HILL.from,HILL.to,HILL.end)
  function place(travel:number,pitch:number,camera?:T.PerspectiveCamera) {
    root.rotation.z=pitch
    route.position.x=roadX(travel,0)
    if(camera) {
      root.updateMatrix()
      route.updateMatrix()
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(root.matrix).multiply(route.matrix)
      frustum.setFromProjectionMatrix(clip)
    }
    for(const apply of cull) apply(camera?frustum:undefined)
  }
  return {root,stations,place}
}
