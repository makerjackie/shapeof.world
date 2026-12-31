import * as T from 'three'
import { HILL } from '~/lib/drive-compare'
import { Skin, tau } from './shellMesh'
import { firSpray } from './fir'

/** Road stations are distances along the grade, measured at the centre of the
 * car. The vehicle faces -X. The pavement shader, signs and wheels move in the
 * same reference frame, so scrubbing needs no separate scenery clock. */
export const roadX = (travel:number, station:number) => travel - station

// One world-space sun for the lamp, sky, clear coat, shadow map and asphalt.
export const SUN=new T.Vector3(.276,.086,1)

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
  uniform vec3 stations;
  float stripe(float x,float width) {
    float aa=clamp(.6*fwidth(x),.003,.11);
    return 1.-smoothstep(width-aa,width+aa,abs(x));
  }
  vec3 pavement(vec2 p,float station,float near,float light) {
    float z=abs(p.y);
    vec2 uv=vec2(station,p.y);
    float edge=step(2.43,z);
    // The aggregates and faded, hot-applied lines stay registered to the
    // ground even while seeking backwards through the braking trace.
    float grain=noise(uv*vec2(2.1,14.))-.5;
    float stones=noise(uv*47.)-.5;
    float dust=noise(uv*vec2(.3,1.9))-.5;
    float wear=band(z-.812,.086,.33);
    vec3 asphalt=vec3(.46,.445,.43)-vec3(.089,.083,.078)*near;
    asphalt+=.058*grain+.087*stones+.081*dust-.034*wear;
    asphalt+=vec3(.38,.235,.116)*light*(.74+.54*dust);
    asphalt*=1.-.21*edge;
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
    vec3 white=vec3(.936,.906,.82)*(.98+.21*stones+.064*dust);
    asphalt=mix(asphalt,white,.72*line+.66*ticks+.31*dash+.14*outer);
    asphalt=mix(asphalt,vec3(.938,.653,.309),reflector);
    asphalt=mix(asphalt,white,max(max(side,.76*hashMark),corner));
    float endLine=stripe(station-stations.z,.146)*step(z,2.13);
    return mix(asphalt,vec3(.81,.52,.24),endLine);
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
  [27,-.38,3.8,15],[31,.12,4.4,17],[35,1.1,4,17],[38,1.26,5.2,17],[44,-1.7,3.2,21],
  [51,.45,5.8,22],[56,1.22,6.9,22],[61,2.19,8.8,22],[65,2.83,10,23],
  [69,3.33,11,23],[73,2.92,10,23],[77,1.37,9,24],[91,-1.6,8,27],
  [105,2.15,13.2,30],[111,4.12,15,31],[117,5.1,19,31],
  [125,6.71,24,32],[133,7.48,24,33],[148,2.43,15,34],[165,-4,8,36],
]
function elevation(x:number,side:number,i:number) {
  const [r,y,amplitude,period]=slopes[i]
  const fold=(x+r*.45)/period+side*7.83
  const height=ridge(fold)-.5
  const spine=.47-Math.abs(2*noise(fold*3.81+2.47)-1)
  const rock=.52*noise(x*.88+r*.48)+.48*noise(x*.37-r*.17)-.5
  return y+amplitude*(height+.225*spine+.226*rock)
}

const rockSurface=`
  varying vec3 site, sight, slope, skyTint;
  uniform vec3 evSun;
  uniform sampler2D undergrowth;
  uniform vec2 forest;
  ${grain}
  void main() {
    float z=abs(site.z);
    float y=site.y;
    vec3 n=normalize(slope);
    vec3 d=normalize(sight);
    // Large fractures and finer bands run across the face, in object
    // coordinates. Reversing the car cannot make the rock pattern swim.
    vec2 q=vec2(site.x+.34*y,z-.85*y);
    float ledge=noise(q*.32);
    float strata=noise(q*vec2(1.3,2.6)+.58*ledge);
    float gravel=noise(q*vec2(4.6,9.1));
    float lichen=noise(q*vec2(28.,39.));
    float rock=.47*ledge+.28*strata+.18*gravel+.07*lichen;
    float frost=smoothstep(4.3,6.4,y+(rock-.5)*5.7)*smoothstep(86.,119.,z);
    vec3 detail=site+vec3(0.,(rock-.5)*.68,0.);
    vec3 facet=normalize(cross(dFdx(detail),dFdy(detail)));
    if(facet.y<0.)facet=-facet;
    n=normalize(n+facet*.81);
    float light=dot(n,normalize(vec3(.61,.12,.81)));
    float high=smoothstep(4.,135.,z);
    float sun=pow(max(0.,dot(d,normalize(evSun))),8.);
    float face=smoothstep(.17,.79,light+.54*(rock-.5));
    float exposed=smoothstep(.31,.7,1.-n.y+.68*rock+.28*high);
    vec3 spruce=mix(vec3(.13,.177,.152),vec3(.29,.351,.205),rock);
    vec3 granite=mix(vec3(.201,.198,.261),vec3(.55,.469,.403),rock);
    vec3 c=mix(spruce,granite,exposed);
    c*=.82+.28*lichen+.16*gravel;
    c+=vec3(.28,.303,.32)*frost;
    c+=vec3(.515,.261,.106)*face*(.29+.71*high)*(.68+.32*sun);
    // The sun catches high crags first. Let the blue of open shade survive
    // between the amber planes of stone, especially in the foreground.
    float air=smoothstep(7.,107.,z);
    float mist=(1.-smoothstep(-1.5,4.8,y+rock*1.5))*smoothstep(8.,57.,z);
    vec3 haze=skyTint+vec3(.172,.065,.033)*sun;
    c=mix(c,haze,.46*air+.31*mist);
    // A low layer of warm air separates the foothills from the far ridge.
    c+=vec3(.21,.144,.073)*smoothstep(41.,69.,z)*(1.-smoothstep(78.,107.,z))*sun;
    c+=vec3(.108,.048,.018)*sun*high;
    float edge=1.-smoothstep(3.33,5.7,z);
    vec3 soil=vec3(.268,.219,.161)+vec3(.315,.262,.175)*gravel;
    c=mix(c,soil,edge);
    vec2 uv=vec2((forest.x-site.x)/forest.y,.5+site.z/80.);
    float cover=texture2D(undergrowth,uv).r;
    c*=1.-.54*cover;
    c*=.74+.26*smoothstep(3.14,3.7,z);
    gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
  }
`

// Project diffuse footprints and long, broken shadows onto the banks once.
// Both are stored in road coordinates, so they follow the actual stands
// even when seeking backwards or manually turning towards the other verge.
function forestShade() {
  const w=1024,h=256,margin=39
  const length=HILL.end+2*margin
  const cells=new Uint8Array(w*h)
  const map=new T.DataTexture(cells,w,h,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  function stamp(x:number,z:number,reach:number,width:number) {
    const px=(margin-x)*w/length-.5,pz=(.5+z/80)*h-.5
    const dx=width*1.33*w/length, dz=reach*h/80
    for(let j=Math.max(0,Math.floor(pz-dz));j<=Math.min(h-1,pz+dx);j++) {
      const v=pz-j
      const a=px+v*(SUN.x/SUN.z)*w*80/(length*h)
      for(let i=Math.max(0,Math.floor(a-dx));i<=Math.min(w-1,a+dx);i++) {
        const u=(a-i)/dx
        const canopy=Math.max(0,1-u*u-v*v/(dx*dx))
        const cast=Math.max(0,1-2.6*u*u-v*v/(dz*dz))
        const shade=Math.max(canopy,v>0?.63*cast:0)
        cells[j*w+i]=Math.max(cells[j*w+i],shade*254)
      }
    }
  }
  return {map,stamp,span:new T.Vector2(margin,length)}
}

/** Stream only the visible parts of the two valley walls. The original
 * normals are shared across tile edges. No new draw calls, and no upload
 * while the lens stays within the same set of tiles. */
function ridgeTiles(geometry:T.BufferGeometry,columns:number,rows:number) {
  const index=geometry.index!
  const position=geometry.getAttribute('position')
  const tiles:{bounds:T.Box3;indices:Uint16Array;visible:boolean}[]=[]
  const point=new T.Vector3()
  for(const bank of [0,1]) {
    for(let i=0;i<columns;i+=10) {
      for(let j=0;j<rows-1;j+=6) {
        const bounds=new T.Box3()
        const indices:number[]=[]
        for(let x=i;x<Math.min(columns,i+10);x++) {
          const cell=(bank*columns+x)*(rows-1)+j
          const end=cell+Math.min(rows-1-j,6)
          for(let k=cell*6;k<end*6;k++) {
            const vertex=index.getX(k)
            indices.push(vertex)
            bounds.expandByPoint(point.fromBufferAttribute(position,vertex))
          }
        }
        tiles.push({bounds,indices:new Uint16Array(indices),visible:false})
      }
    }
  }
  index.setUsage(T.DynamicDrawUsage)
  return (view?:T.Frustum)=>{
    let changed=geometry.drawRange.count===Infinity
    for(const tile of tiles) {
      const visible=!view||view.intersectsBox(tile.bounds)
      if(visible!==tile.visible)changed=true
      tile.visible=visible
    }
    if(!changed)return
    let n=0
    for(const tile of tiles) {
      if(!tile.visible)continue
      index.array.set(tile.indices,n)
      n+=tile.indices.length
    }
    geometry.setDrawRange(0,n)
    if(n) {
      index.clearUpdateRanges()
      index.addUpdateRange(0,n)
      index.needsUpdate=true
    }
  }
}

function* mountains(small:boolean,shade:ReturnType<typeof forestShade>) {
  const positions:number[]=[], colors:number[]=[], indices:number[]=[]
  const rows=slopes.length, n=small?306:472
  for(const side of [1,-1]) {
    for(let i=0;i<=n;i++) {
      if(i%96===0)yield
      const x=196-(HILL.end+392)*i/n
      for(let j=0;j<rows;j++) {
        const z=slopes[j][0]
        const y=elevation(x,side,j)
        positions.push(x,y,side*z)
        // Desaturate the high ridge in the cooler light above the valley.
        const distance=T.MathUtils.smoothstep(z,3,135)
        colors.push(.466+.228*distance,.48+.115*distance,.55+.036*distance)
        if(i>0&&j>0) {
          const a=positions.length/3-1
          if(side===1) indices.push(a-rows-1,a-1,a,a-rows-1,a,a-rows)
          else indices.push(a-rows-1,a,a-1,a-rows-1,a-rows,a)
        }
      }
    }
  }
  yield
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  yield
  const surface=new T.ShaderMaterial({
    side:T.DoubleSide,toneMapped:false,vertexColors:true,fragmentShader:rockSurface,
    uniforms:{undergrowth:{value:shade.map},forest:{value:shade.span},evSun:{value:SUN}},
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
  return {mesh,height,clipHills:ridgeTiles(geometry,n,rows)}
}
type Height=(x:number,z:number)=>number

/** The whorls are separate tapered fans, sprouting in a spiral from a slim
 * trunk. Irregular terminal shoots break up the silhouette against the sky. */
function pines(small:boolean,height:Height,shade:ReturnType<typeof forestShade>) {
  const needles=new Skin()
  needles.patch(0x49392a,5,1,(u,v)=>{
    const r=.013-.009*v
    return [r*Math.cos(tau*u),v*.943-.017,r*Math.sin(tau*u)]
  },true)
  const levels=small?62:99
  for(let i=0;i<levels;i++) {
    const s=i/levels,a=i*2.394+.51*hash(i+9)
    const length=(.024+.166*(1-s))*(.54+.67*hash(i*3.47))
    const y=.268+.726*s+.021*(hash(67+i)-.5)
    const light=.18+.41*hash(i-17)+.33*s
    const color=light<.29?0x213328:light<.65?0x354a2c:light<.8?0x4c5c32:0x7f7035
    needles.patch(color,2,1,(u,v)=>{
      const outer=Math.abs(u-.5)*2
      const radius=length*(v?1-.23*outer+.14*(hash(i+21*u)-.45):.066)
      const drop=length*(.36+.49*outer+.53*hash(i+23*u))*v
      const width=(u-.5)*length*(v?1.17:.58)
      return [radius*Math.cos(a)-width*Math.sin(a),y-drop-.031*outer*(1-v),radius*Math.sin(a)+width*Math.cos(a)]
    })
  }
  const count=small?569:901
  const geometry=needles.geometry()
  const uv=geometry.getAttribute('uv')
  for(let i=0;i<12;i++)uv.setXY(i,.5,.14) // keep the trunk solid
  const material=new T.MeshBasicMaterial({
    vertexColors:true,toneMapped:false,side:T.DoubleSide,
    map:firSpray(),alphaTest:.33,alphaToCoverage:true,
  })
  material.onBeforeCompile=shader=>{
    const varying='varying float sunlight,air;\n'
    shader.uniforms.evSun={value:SUN}
    shader.vertexShader=varying+'uniform vec3 evSun;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 branch=mat3(instanceMatrix)*position;
      sunlight=smoothstep(-.31,.58,dot(branch.xz,evSun.xz));
      air=smoothstep(9.,33.,abs(instanceMatrix[3].z));
    `)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>', `
      float twig=1.-smoothstep(.06,.95,vMapUv.y);
      outgoingLight*=.78+.66*sunlight-.38*twig;
      outgoingLight+=vec3(.135,.068,.023)*sunlight*sunlight*(1.-.91*twig);
      outgoingLight=mix(outgoingLight,vec3(.412,.316,.252),.018+.161*air);
      #include <opaque_fragment>
    `)
  }
  const trees=new T.InstancedMesh(geometry,material,count)
  trees.name='Fir stands'
  const matrix=new T.Matrix4(), color=new T.Color(), size=new T.Vector3()
  for(let i=0;i<count;i++) {
    const x=39-hash(i+183)*(HILL.end+78)
    const z=(i%4===0?-1:1)*(9.9+hash(i-15)*23)
    const h=1.81+hash(i-2.7)*2.66+1.18*(noise(.19*x)-.5)
    const r=h*(.8+.76*hash(i-7))
    shade.stamp(x,z,1.56*h,.28*r)
    matrix.makeRotationY(tau*hash(i+1.5)).scale(size.set(r,h,r))
    matrix.setPosition(x,height(x,z)-.045,z)
    trees.setMatrixAt(i,matrix)
    trees.setColorAt(i,color.setScalar(.71+.66*hash(i+41)+.011*(Math.abs(z)-10)))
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
    clump.patch([0x827364,0x5e5a53,0x968779][i],5,2,(u,v)=>{
      const r=radius*(1-.75*v*v)
      return [x+r*Math.cos(tau*u),radius*(v-.4+.2*hash(5*u+i)),z+.72*r*Math.sin(tau*u)]
    })
  }
  for(let i=0;i<(small?14:24);i++) {
    const azimuth=i*2.382,r=.11+.175*hash(i-22),h=.09+.213*hash(i+23)
    const width=.011+.016*hash(i+8)
    clump.patch([0x7b7541,0x68512b,0x907139,0xcc9959][i%4],1,1,(u,v)=>{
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
    beam.patch([0x545559,0x3c3c3c,0x808083,0xdbd3c7,0x505156,0x898787,0xb8b5ad,0xf2dac2][i],1,1,
      (u,v)=>[6*u,flange[i+v][0],flange[i+v][1]])
  }
  // Reflective lip, expansion seam, base plates and anchor bolts.
  for(const side of [-1,1]) {
    beam.patch(0x3b4142,1,1,(u,v)=>[6*u,-.001-.078*v,side*3.266])
    beam.patch(0x8f9691,1,1,(u,v)=>[6*u,-.001,side*(3.256+.033*v)])
    beam.patch(0x6e6d62,1,1,(u,v)=>[.018*u,-.0005,side*(2.981+.31*v)])
  }
  for(const x of [0,3]) {
    beam.patch(0x67645f,4,1,(u,v)=>[x+.159*Math.cos(tau*u+.785)*v,.018,2.97+.159*Math.sin(tau*u+.785)*v],true)
    for(const x0 of [-.072,.072])beam.patch(0xbcb6af,5,1,(u,v)=>[x+x0+.017*v*Math.cos(tau*u),.022,2.896+.017*v*Math.sin(tau*u)],true)
    beam.patch(0x777269,4,1,(u,v)=>[x+.074*Math.cos(tau*u),v*.61,2.97+.074*Math.sin(tau*u)],true)
    for(const y of [.36,.508]) beam.patch(0xe4d7c7,5,1,(u,v)=>[x+.012*v*Math.sin(tau*u),y+.012*v*Math.cos(tau*u),2.848],true)
  }
  // Black retroreflector panels with an amber prismatic insert and a cap.
  for(const [bottom,top,finish] of [[.57,.943,0xe4dfd2],[.756,.896,0x2e2a27],[.776,.86,0xe59646]]) {
    beam.patch(finish,4,1,(u,v)=>{
      const r=bottom===.57?.088:bottom===.756?.09:.092
      return [r*Math.cos(tau*u+.785),bottom+(top-bottom)*v,2.976+r*Math.sin(tau*u+.785)]
    },true)
  }
  beam.patch(0xefe1c1,4,1,(u,v)=>[.088*v*Math.cos(tau*u+.785),.944,2.976+.088*v*Math.sin(tau*u+.785)],true)
  beam.patch(0xffe7ab,1,1,(u,v)=>[.103*(u-.5),.802+.038*v,2.908])
  const count=2*Math.ceil(margin/6)+Math.ceil(HILL.end/6)
  const mesh=new T.InstancedMesh(beam.geometry(),new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,metalness:.61,roughness:.24,envMapIntensity:1.36,
  }),count)
  const matrix=new T.Matrix4()
  for(let i=0;i<count;i++) mesh.setMatrixAt(i,matrix.makeTranslation(margin-6*(i+1),0,0))
  mesh.name='Verge reflectors'
  return mesh
}

function bay() {
  const paint=new Skin()
  const left=-HILL.to, size=HILL.to-HILL.from
  // A short zinc splice on the barrier, then flexible edge delineators.
  // The white transverse paint on the pavement carries the actual limits.
  paint.patch(0xada698,1,1,(u,v)=>[left+size*u,.421+.028*v,2.859])
  for(const x of [left,left+size]) {
    for(const [y,h,color] of [[0,.08,0x393734],[.08,.86,0xddd6c7],[.67,.19,0x353331],[.706,.107,0xd9954c]]) {
      const r=y===0?.134:y>.68?.088:y>.65?.085:.082
      paint.patch(color,8,1,(u,v)=>[x+r*Math.cos(tau*u),y+h*v,2.593+r*Math.sin(tau*u)],true)
    }
    paint.patch(0xf8e2c3,8,1,(u,v)=>[x+.082*v*Math.cos(tau*u),.94,2.593+.082*v*Math.sin(tau*u)],true)
  }
  // One folded aluminium sign on a footplate. The letters face traffic
  // on the outside of the bend, along the -Z side of the lane.
  const center=left+.096*size,y=1.817
  const curve=(x:number)=>Math.sign(x)*Math.abs(x)**.192
  for(const [r,h,color] of [[.041,y,0x777777],[.083,.125,0x53514c],[.102,.032,0x48403b]]) {
    paint.patch(color,10,1,(u,v)=>[center+r*Math.cos(tau*u),v*h,2.59+r*Math.sin(tau*u)],true)
  }
  paint.patch(0xc5ae93,1,1,(u,v)=>[center-.026+.009*u,.118+1.45*v,2.557])
  for(const [r,z,color] of [[.336,2.55,0x66615d],[.331,2.517,0x203749],[.326,2.513,0xf6ecdb],[.306,2.509,0x18558b]]) {
    paint.patch(color,40,1,(u,v)=>[center+r*v*curve(Math.sin(tau*u)),y+r*v*curve(Math.cos(tau*u)),z],true)
  }
  paint.patch(0xb6aea3,40,1,(u,v)=>[center+.332*curve(Math.sin(tau*u)),y+.332*curve(Math.cos(tau*u)),2.55-.033*v],true)
  const enamel=0xfff5e7
  paint.patch(enamel,1,1,(u,v)=>[center+.122-.078*u,y-.2+.412*v,2.506])
  for(const base of [.14,-.042])paint.patch(enamel,1,1,(u,v)=>[center+.048-.09*u,y+base+.072*v,2.505])
  paint.patch(enamel,20,1,(u,v)=>{
    const a=u*Math.PI,r=.055+.072*v
    return [center-.042-r*Math.sin(a),y+.085+r*Math.cos(a),2.506]
  })
  for(const sign of [-1,1])paint.patch(0xb7b6b0,8,1,(u,v)=>[
    center+.012*v*Math.cos(tau*u),y+sign*.266+.012*v*Math.sin(tau*u),2.502,
  ],true)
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
  mesh.geometry.computeBoundingBox()
  const boxes=Array.from({length:mesh.count},(_,i)=>{
    indices[i]=i
    mesh.getMatrixAt(i,matrix)
    return mesh.geometry.boundingBox!.clone().applyMatrix4(matrix)
  })
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor?.setUsage(T.DynamicDrawUsage)
  return (view?:T.Frustum)=>{
    let n=0,dirty=false
    for(let i=0;i<boxes.length;i++) {
      if(view&&!view.intersectsBox(boxes[i]))continue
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

/** Build the same meshes for a direct link and a drive from the studio.
 * Bounded chunks let a busy driver yield between bands of terrain. */
export function* preparePass(small:boolean) {
  const root=new T.Group(), route=new T.Group()
  root.name='Descent'
  const shade=forestShade()
  const {mesh,height,clipHills}=yield* mountains(small,shade)
  yield
  const trees=pines(small,height,shade)
  yield
  const repeated=[trees,verge(small,height),barriers()]
  const cull=[clipHills,...repeated.map(visibleInstances)]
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
  return {root,stations,place,dispose:()=>shade.map.dispose()}
}

export function createPass(small:boolean, work=preparePass(small)) {
  let part=work.next()
  while(!part.done)part=work.next()
  return part.value
}
