import {
  AdditiveBlending,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Vector3,
} from 'three'
import { grid, material, type Uniforms } from './surface'
import { HALF, type Cell } from './bundles'
import { LEAN } from './deflection'

// Shared material frame. A hair bundle pivots as a unit around the tapered
// insertions in the cuticular plate. Each stack has one small resting fan angle.
// The shafts, tip links, surface coat and ions all follow the same transform.
const common = /* glsl */ `
 uniform float tilt[${HALF * 2 + 1}];
 uniform float loss;
 attribute vec3 foot;
 attribute vec4 shape,cell;
 attribute float bundle;
 varying vec3 p;
 varying vec4 vSkin;
 varying vec2 vPosition;
 float bell(float d){return exp(-d*d);}
 float girth(float shaft){
   return (.238+.762*smoothstep(.0,.26,shaft))*(1.-.052*shaft+.031*sin(shaft*3.14159));
 }
 void main(){
   float r=shape.x,h=shape.y,seed=shape.z,rank=shape.w;
   float cx=cell.x,location=cell.y,group=cell.z,row=cell.w;
   float stimulus=tilt[int(bundle)];
   float exposure=loss*pow(location,.78)*(row<.5?.74:1.);
   float threshold=.408*group+.16*seed;
   float broken=smoothstep(threshold+.128,threshold+.311,exposure);
   float cut=broken*smoothstep(.46,.68,fract(seed*19.1));
   float collapse=smoothstep(.05+threshold,.32+threshold,exposure);
   float live=stimulus*(1.-collapse);
   float angle=mix(.031+${LEAN}*live+.035*(group-.5),1.41+.23*(group-.5)+.137*(seed-.5),collapse);
   float turn=collapse*(.94*sin(23.5*group)+.41*(seed-.5));
   float fan=.02*(foot.x-cx)*(1.-collapse);
   vec3 along=normalize(vec3(fan+sin(angle)*sin(turn),sin(angle)*cos(turn),cos(angle)));
   vec3 axisX=normalize(cross(vec3(0.,1.,0.),along));
   vec3 axisY=cross(along,axisX);
   vSkin=vec4(clamp(live,0.,1.),collapse,rank,seed);
   vPosition=vec2(uv.x,row);
`

const shaft = /* glsl */ `
   float phase=6.2831853*uv.y;
   vec3 section=cos(phase)*axisX+sin(phase)*axisY;
   float cap=1.5707963*max(0.,(uv.x-.625)/.375);
   float z=min(uv.x/.625,1.);
   float size=r*girth(z);
   float dome=sin(cap);
   float reach=h*z+size*(dome-z);
   reach*=1.-cut*(.39+.36*seed);
   reach+=cut*z*r*(.57*sin(phase*3.+seed*7.)+.32*sin(phase));
   float bend=collapse*.113*z*z;
   float slope=(girth(min(1.,z+.01))-girth(max(0.,z-.01)))*50.*r/h;
   vec3 axis=foot+along*reach+axisX*(bend*(seed-.5));
   p=axis+section*size*cos(cap);
   vNormal=normalize(section*cos(cap)+along*(dome-slope*(1.-dome)));
   vLocal=vec3(cos(phase)*cos(cap),sin(phase)*cos(cap),z);
   vSkin.y+=cut*.068;
   vPosition.x=dome;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`

const link = /* glsl */ `
   // Lower attachment on the rounded apex of a short rod. Upper attachment
   // is on the side of the next one. Shear increases the separation while
   // motion is positive. A small resting curve straightens as tension rises.
   vec3 a=foot+along*(h-.088*r)-r*(.255*axisX+.316*axisY);
   float insertion=clamp(h+.096+foot.z-other.z,.1,other.w-.058);
   vec3 tangent=normalize(along+axisX*.02*(other.x-foot.x));
   vec3 target=other.xyz+tangent*insertion;
   vec3 towards=a-target;
   vec3 inward=normalize(towards-dot(towards,tangent)*tangent);
   vec3 b=target+inward*(upperRadius*girth(insertion/other.w));
   vec3 axis=normalize(b-a);
   vec3 span=normalize(cross(cameraPosition-a,axis));
   float u=uv.x;
   float amount=uv.y-.5;
   vec3 centre=mix(a,b,u)-axisY*(u*(1.-u)*.034*(1.-vSkin.x));
   p=centre+span*amount*.019*(1.-broken);
   vPosition=vec2(u,amount);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`

export const lighting = /* glsl */ `
uniform float detail;
varying vec3 p;
vec3 lightDir=normalize(vec3(-.49,.43,.787));
vec3 windowLight=normalize(vec3(.68,-.44,.568));
float sheen(vec3 normal,vec3 eye){
  float spec=max(0.,dot(normal,normalize(lightDir+eye)));
  float shine=max(0.,dot(normal,normalize(windowLight+eye)));
  return .129*pow(spec,10.)+.266*pow(spec,58.)+.11*pow(shine,42.);
}
float spotlight(vec3 p){
 return .63+.41*bell(length((p.xy-vec2(1.23,-.35))*vec2(.174,.206)));
}
vec3 scatter(vec3 c,vec3 p){
 float z=length(p.xy*vec2(.091,.187));
 float haze=.61*smoothstep(.51,1.21,z);
 float fade=(1.-.86*smoothstep(.45,1.,abs(p.x)*.11));
 vec3 far=mix(vec3(.079,.056,.068),mix(c,vec3(.264,.218,.246),haze),fade);
 float close=1.-smoothstep(.61,1.28,length((p.xy-vec2(.0,-.07))*vec2(.84,1.43)));
 return mix(far,mix(vec3(.026,.016,.026),far,.164+.836*close),detail);
}`

const surface = /* glsl */ `
 varying vec4 vSkin;
 varying vec3 vNormal,vLocal;
 varying vec2 vPosition;
 void main(){
   float active0=vSkin.x,injury=clamp(vSkin.y,0.,1.),tier=vSkin.z;
   float progress=vLocal.z,inner=1.-step(.5,vPosition.y);
   vec3 N=normalize(vNormal),v=normalize(cameraPosition-p);
   vec2 q=vLocal.xy+vSkin.w*37.;
   vec4 coat=field(q*vec2(15.,16.)+vPosition.x*14.+progress*49.);
   vec4 core=field(q*3.33+progress*.89);
   vec3 wet=bump(p,N,.00032*coat.a+.00049*core.b);
   float softKey=clamp(.412+.552*dot(wet,lightDir)+.105*dot(N,windowLight),0.,1.);
   float root=.332+.655*smoothstep(.01,.71,progress);
   float rim=pow(max(0.,1.-abs(dot(N,v))),2.);
   float fray=.72+.59*coat.r;
   float cover=1.-.27*(1.-smoothstep(.21,.97,progress))*(.31+.35*tier);
   vec3 mauve=mix(vec3(.337,.255,.313),vec3(.724,.628,.634),softKey);
   vec3 milk=mix(vec3(.702,.609,.529),vec3(1.,.944,.822),softKey);
   vec3 c=mix(mauve,milk,.126+.617*softKey+.051*inner+.082*vSkin.w);
   // Thin translucent edges, broad diffuse shadow between adjacent tiers.
   float penumbra=smoothstep(.56+.12*tier,1.,progress);
   float pocket=1.-.435*min(1.,tier)*(1.-.62*penumbra);
   float relief=field(vec2(vLocal.x*7.+vSkin.w*32.,progress*2.1)).r;
   c*=mix(1.,(.806+.087*relief+.13*softKey)*pocket,detail);
   float silk=.931+.046*coat.b+.052*core.a+.036*vSkin.w;
   float through=pow(max(.0,dot(-lightDir,v)),1.9);
   c*=silk*root*cover;
   c+=vec3(1.,.799,.63)*rim*(.174+.127*through)*fray*root;
   c+=vec3(.969,.866,.798)*sheen(wet,v)*(.512+.322*coat.a);
   float front=1.-smoothstep(.22,.76,length(p.xy-vec2(.25,-.31)));
   c*=spotlight(p)*(.855+.134*smoothstep(.39,.86,progress));
   c*=1.+detail*(.115*front-.017*tier);
   c+=detail*vec3(.968,.926,.839)*(.135*pow(max(0.,dot(wet,normalize(v+vec3(-.72,.32,.49)))),24.)+.089*pow(rim,.52))*root;
   c+=vec3(.172,.161,.15)*detail*smoothstep(.06,.62,progress)*(1.-softKey)*(.69+.31*relief);
   c=mix(c,c*vec3(.38,.357,.42),injury);
   // Keep the broad view's cue. Under the lens only the link and the
   // channel at its LOWER end respond with gold light.
   c+=vec3(.673,.365,.092)*active0*(.18+sq(smoothstep(.29,.98,progress)))*(1.-detail);
   float gate=active0*(1.-step(1.5,tier))*detail;
   float radius=length(vLocal.xy+vec2(.255,.316));
   float lid=gate*smoothstep(.45,.69,vPosition.x);
   float lip=bell((radius-.37*gate)*9.7);
   c*=1.-.809*lid*(1.-smoothstep(.183,.326,radius));
   c+=vec3(1.,.489,.097)*lid*(.064+1.16*lip);
   gl_FragColor=vec4(scatter(c,p),1.);
 }`

const linkSkin = /* glsl */ `
 varying vec4 vSkin;
 varying vec2 vPosition;
 void main(){
   float line=bell(vPosition.y*10.);
   float open=smoothstep(.14,.91,vSkin.x);
   float glow=.45*open*bell(vPosition.y*3.32);
   float bead=bell((vPosition.x-.07)*13.);
   vec3 silk=mix(vec3(1.,.925,.744),vec3(1.26,.702,.116),open);
   vec3 c=silk+open*(.24*line+.31*bead);
   float alpha=mix(.78,1.,open)*line+.105*bell(vPosition.y*4.)+glow+.16*bead;
   gl_FragColor=vec4(scatter(c,p),min(1.,alpha)*(1.-clamp(vSkin.y,0.,1.)));
 }`

// A fine glycocalyx at grazing angles. Sparse tapered ribbons use the
// same radius profile as the opaque surface, only on the featured bundle.
const coatVertex = /* glsl */ `
  float i=floor(uv.x*80.+.001);
  float start=mod(i,2.);
  float j=floor(i*.5);
  float z=.21+.767*fract(9.37*seed+j*.618);
  float phi=6.2831853*fract(j*.413+27.*seed);
  vec3 radial=cos(phi)*axisX+sin(phi)*axisY;
  float length0=.0041+.0034*fract(3.13*j+seed*5.1);
  vec3 root=foot+(h-.95*r)*z*along+radial*(r*girth(z)-.0009);
  vec3 side=normalize(cross(radial,cameraPosition-root));
  p=root+length0*start*(radial+.3*along)+side*(uv.y-.5)*mix(.0025,.00018,start);
  vPosition=vec2(start,abs(dot(radial,normalize(cameraPosition-root))));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

// Enlarged cations in endolymph converge on a short-tier channel.
// The cap depth-tests the last portion of each trajectory, so the
// glints disappear into the tip and cannot pass through to the far side.
const flux = /* glsl */ `
  float j=floor(uv.x*8.+.001);
  float x=mod(j,2.)-.5;
  float n=floor(j*.5);
  vec2 screenOffset=vec2(x,uv.y-.5);
  float rnd=fract(91.326*seed+n*.723);
  float t=fract(time*(1.14+.46*seed)+seed*33.4+n*.25);
  float density=smoothstep(.51,.83,rnd);
  vec3 apex=foot+along*(h-.088*r)-r*(.255*axisX+.316*axisY);
  vec3 crossFlow=axisX*(.045*sin(rnd*6.28+t*2.3))-axisY*(.035+.054*rnd);
  vec3 source=apex+(1.-t)*(along*(.138+.045*rnd)+crossFlow)-along*.021;
  vec3 side=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
  vec3 up=vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y);
  vPosition=screenOffset;
  float size=(.036+.014*rnd)*(.57+.42*t);
  p=source+(x*side+screenOffset.y*up)*size;
  vSkin.y=smoothstep(.01,.46,t)*(1.-smoothstep(.89,1.,t))*smoothstep(.14,.67,live)*density;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

type Piece = 'shaft' | 'link' | 'coat' | 'flux'

function instances(cells: Cell[], part: Piece, close: boolean) {
  const links = part === 'link' || part === 'flux'
  const quads = part === 'flux' ? 4 : part === 'coat' ? 40 : 0
  const rows = quads ? quads * 2 : part === 'link' ? 4 : close ? 16 : 8
  const cols = part === 'shaft' ? (close ? 20 : 7) : 1
  const data = grid(rows, cols, (s, t) => new Vector3(s, t, 0), part === 'shaft')
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', data.getAttribute('position'))
  g.setAttribute('uv', data.getAttribute('uv'))
  if (quads) {
    const index: number[] = []
    for (let i = 0; i < quads; i++) {
      const a = i * 4
      index.push(a, a + 2, a + 3, a + 3, a + 1, a)
    }
    g.setIndex(index)
  } else g.setIndex(data.getIndex())
  const base: number[] = [],
    shape: number[] = [],
    cell: number[] = [],
    column: number[] = [],
    other: number[] = [],
    width: number[] = []
  for (const c of cells) {
    for (const rod of c.rods) {
      if (links && !rod.tip) continue
      base.push(...rod.base.toArray())
      shape.push(rod.radius, rod.height, rod.offset, rod.level)
      cell.push(c.x, c.weight, c.offset, c.row)
      column.push(c.col + HALF)
      if (part === 'link' && rod.tip) {
        other.push(...rod.tip.base.toArray(), rod.tip.height)
        width.push(rod.tip.radius)
      }
    }
  }
  g.instanceCount = shape.length / 4
  for (const [name, values, size] of [
    ['foot', base, 3],
    ['shape', shape, 4],
    ['cell', cell, 4],
    ['bundle', column, 1],
    ['other', other, 4],
    ['upperRadius', width, 1],
  ] as const)
    if (values.length) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size))
  return g
}

export function cilia(uniforms: Uniforms, cells: Cell[]) {
  const group = new Group()
  const isClose = (c: Cell) => c.col === 0 && c.row === 1
  const focus = cells.filter(isClose)
  const add = (g: InstancedBufferGeometry, shader: ReturnType<typeof material>) => {
    const m = new Mesh(g, shader)
    m.frustumCulled = false
    group.add(m)
    return m
  }
  for (const close of [false, true]) {
    add(
      instances(close ? focus : cells.filter((c) => !isClose(c)), 'shaft', close),
      material(uniforms, 'varying vec3 vNormal,vLocal;\n' + common + shaft, lighting + surface, { side: DoubleSide }),
    )
  }
  const thread = { side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true } as const
  add(
    instances(cells, 'link', false),
    material(
      uniforms,
      'attribute vec4 other; attribute float upperRadius;\n' + common + link,
      lighting + linkSkin,
      thread,
    ),
  )
  const veil = add(
    instances(focus, 'coat', true),
    material(
      uniforms,
      common + coatVertex,
      `varying vec2 vPosition;
     void main(){
       float a=(1.-vPosition.x)*(1.-smoothstep(.04,.46,vPosition.y));
       gl_FragColor=vec4(.985,.917,.787,a*.54);
     }`,
      thread,
    ),
  )
  const ions = add(
    instances(focus, 'flux', true),
    material(
      uniforms,
      'uniform float time;\n' + common + flux,
      `varying vec2 vPosition;
     varying vec4 vSkin;
     void main(){
       float d=length(vPosition);
       vec3 c=vec3(1.,.488,.065)*bell(d*4.28)+vec3(1.,.835,.537)*bell(d*9.);
       gl_FragColor=vec4(c,vSkin.y);
     }`,
      { ...thread, blending: AdditiveBlending },
    ),
  )
  ions.renderOrder = 1
  return { group, veil, ions }
}
