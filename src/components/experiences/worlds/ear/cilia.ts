import { DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector3 } from 'three'
import { grid, material, type Uniforms } from './surface'
import { type Cell } from './bundles'

const common = /* glsl */ `
 uniform float touch,force,loss;
 attribute vec3 foot;
 attribute vec4 shape,cell;
 varying vec3 p;
 varying vec4 vSkin;
 varying vec2 vPosition;
 float bell(float d){return exp(-d*d);}
 void main(){
   float r=shape.x,h=shape.y,seed=shape.z,rank=shape.w;
   float cx=cell.x,location=cell.y,group=cell.z,row=cell.w;
   float stimulus=bell((touch-cx)*.92)*force;
   float exposure=loss*pow(location,.78)*(row<.5?.74:1.);
   float threshold=.408*group+.16*seed;
   float broken=smoothstep(threshold+.128,threshold+.311,exposure);
   float cut=broken*smoothstep(.46,.68,fract(seed*19.1));
   float collapse=smoothstep(.05+threshold,.32+threshold,exposure);
   float live=stimulus*(1.-collapse);
   float angle=mix(.025+.54*live+.034*(seed-.5),1.41+.23*(group-.5)+.137*(seed-.5),collapse);
   float turn=collapse*(.94*sin(23.5*group)+.41*(seed-.5));
   vec3 along=normalize(vec3(sin(angle)*sin(turn),sin(angle)*cos(turn),cos(angle)));
   vec3 axisX=normalize(cross(vec3(0.,1.,0.),along));
   vec3 axisY=cross(along,axisX);
   float phase=6.2831853*uv.y;
   vec3 section=cos(phase)*axisX+sin(phase)*axisY;
   vSkin=vec4(live,collapse,rank,seed);
   vPosition=vec2(uv.x,row);
`
const rod = /* glsl */ `
   float cap=smoothstep(.625,1.,uv.x);
   float intact=1.-cut;
   float bevel=sin(cap*1.571)*intact;
   float shaft=min(uv.x/.625,1.);
   float size=r*(.38+.62*smoothstep(.0,.187,shaft))*(1.-.09*shaft);
   float reach=(h-r)*shaft+r*bevel;
   reach*=1.-cut*(.39+.36*seed);
   reach+=cut*shaft*r*(.57*sin(phase*3.+seed*7.)+.32*sin(phase));
   float bend=collapse*.113*shaft*shaft;
   vec3 normal0=normalize(section*cos(cap*1.54)+along*bevel);
   vec3 axis=foot+along*reach+axisX*(bend*(seed-.5)-.013*cell.z*shaft*shaft);
   p=axis+section*size*cos(cap*1.566);
   vNormal=normal0;
   vSkin.y+=cut*.068;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`
const link = /* glsl */ `
   vec3 a=foot+along*h-axisX*(.013*cell.z);
   vec3 b=other+along*(h+.093)-axisY*(r*.89)-axisX*(.013*cell.z);
   vec3 axis=normalize(b-a);
   vec3 span=normalize(cross(cameraPosition-a,axis));
   p=mix(a,b,uv.x)+span*(uv.y-.5)*.0066*(1.-broken);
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
 return mix(vec3(.079,.056,.068),mix(c,vec3(.264,.218,.246),haze),fade);
}`
const enamel = /* glsl */ `
 varying vec4 vSkin;
 varying vec3 vNormal;
 varying vec2 vPosition;
 void main(){
   float touch0=vSkin.x,injury=clamp(vSkin.y,0.,1.),level=vSkin.z;
   float progress=vPosition.x,inner=1.-step(.5,vPosition.y);
   vec3 N=normalize(vNormal),v=normalize(cameraPosition-p);
   vec2 q=p.xy+p.z*vec2(.72,.61);
   vec4 specks=field(q*161.);
   vec4 pearl=field(q*36.);
   vec3 wet=bump(p,N,.0007*specks.a+.00107*pearl.b);
   float light=clamp(.351+.56*dot(wet,lightDir)+.22*dot(N,windowLight),0.,1.);
   float root=.397+.586*smoothstep(.01,.69,progress);
   float touchLight=touch0*pow(smoothstep(.29,.98,progress),2.);
   float rim=pow(max(0.,1.-dot(N,v)),2.);
   vec3 hue=mix(vec3(.579,.481,.504),vec3(1.,.945,.801),.37+.47*light+.091*inner);
   float shade=.91+.068*specks.r+.046*pearl.b+.031*vSkin.w;
   vec3 c=hue*shade*sqrt(light)*root;
   c+=vec3(.14,.116,.092)*rim*root;
   c+=vec3(.95,.888,.856)*sheen(wet,v)*(.45+.67*specks.a);
   c*=spotlight(p)*(.88+.11*smoothstep(.39,.86,progress));
   c=mix(c,c*vec3(.38,.357,.42),injury);
   c+=vec3(.673,.365,.092)*(touchLight+.18*touch0);
   // The ion channel is at the lower end of the tip link, on the shorter rod.
   float site=bell((progress-.955)*8.)*(1.-step(1.5,level));
   c+=vec3(.928,.44,.062)*touch0*site;
   gl_FragColor=vec4(scatter(c,p),1.);
 }`

function instances(cells: Cell[], links: boolean) {
  const data = grid(links ? 1 : 8, links ? 1 : 8, (s, t) => new Vector3(s, t, 0), !links)
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', data.getAttribute('position'))
  g.setAttribute('uv', data.getAttribute('uv'))
  g.setIndex(data.getIndex())
  const base: number[] = [],
    shape: number[] = [],
    cell: number[] = [],
    other: number[] = []
  for (const bundle of cells) {
    for (const rod of bundle.rods) {
      if (links && !rod.tip) continue
      base.push(...rod.base.toArray())
      shape.push(rod.radius, rod.height, rod.offset, rod.level)
      cell.push(bundle.x, bundle.weight, bundle.offset, bundle.row)
      if (links) other.push(...rod.tip!.base.toArray())
    }
  }
  g.instanceCount = shape.length / 4
  for (const [name, values, width] of [
    ['foot', base, 3],
    ['shape', shape, 4],
    ['cell', cell, 4],
    ['other', other, 3],
  ] as const)
    if (values.length) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), width))
  return g
}
export function cilia(uniforms: Uniforms, cells: Cell[]) {
  const group = new Group()
  const rods = new Mesh(
    instances(cells, false),
    material(uniforms, 'varying vec3 vNormal;\n' + common + rod, lighting + enamel, { side: DoubleSide }),
  )
  const links = new Mesh(
    instances(cells, true),
    material(
      uniforms,
      'attribute vec3 other;\n' + common + link,
      lighting +
        /* glsl */ `
 varying vec4 vSkin;
 void main(){
  gl_FragColor=vec4(scatter(mix(vec3(.94,.889,.78),vec3(1.,.758,.309),vSkin.x),p),.85*(1.-clamp(vSkin.y,0.,1.)));
 }`,
      { side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true },
    ),
  )
  rods.frustumCulled = links.frustumCulled = false
  group.add(rods, links)
  return group
}
