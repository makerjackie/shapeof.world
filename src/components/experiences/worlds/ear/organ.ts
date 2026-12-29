import {
  DataTexture,
  RedFormat,
  LinearFilter,
  LinearMipmapLinearFilter,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  Points,
  Vector3,
} from 'three'
import { HALF, PITCH, ROW_Y, centreX, mount, relief, ridge, type Cell } from './bundles'
import { TAU, clamp, ease } from './model'
import { lighting } from './cilia'
import { grid, material, random, type Uniforms } from './surface'

const baseVertex = /* glsl */ `
 varying vec3 p,n;
 varying vec2 st;
 void main(){
  p=position;n=normal;st=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`

// Contact occlusion in the reticular lamina. Bake into a single-channel field
// from the same sub-cell positions as the instanced rods. No per-rod draw calls.
export function sockets(cells: Cell[]) {
  const width = 1536,
    height = 512
  const bytes = new Uint8Array(width * height)
  for (const cell of cells)
    for (const { base, radius } of cell.rods) {
      const x = (base.x + 12) * 64,
        y = (base.y + 4) * 64
      const r = radius * 64
      for (let j = Math.floor(y) - 8; j <= Math.ceil(y) + 6; j++) {
        for (let i = Math.floor(x) - 6; i <= Math.ceil(x) + 7; i++) {
          const dx = (i + 0.5 - x) / r,
            dy = (j + 0.5 - y) / r
          const pit = 0.71 * Math.exp(-1.17 * (dx * dx + dy * dy))
          const shadow = 0.28 * Math.exp(-0.48 * ((dx - 0.68) ** 2 + (dy + 0.65) ** 2))
          const k = j * width + i
          bytes[k] = Math.max(bytes[k], Math.round((pit + shadow) * 255))
        }
      }
    }
  const map = new DataTexture(bytes, width, height, RedFormat)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

const lamina = /* glsl */ `
 varying vec3 n;
 uniform float loss,touch,force;
 uniform sampler2D roots;
 void main(){
   vec3 N=normalize(n);
   if(N.z<0.)N=-N;
   vec3 v=normalize(cameraPosition-p);
   vec2 u=p.xy;
   vec4 cell=field(u*3.);
   vec4 tissue=field(u*13.+cell.rg*.58);
   vec4 fine=field(u*42.+tissue.gr*.49);
   vec4 tips=field(u*87.);
   float row=clamp(floor((p.y+.875)/1.39),0.,2.);
   float inner=1.-step(-1.466,p.y);
   float x=p.x-.112*row*(1.-inner);
   float i=floor(x/${PITCH}+.5);
   float dx=x-i*${PITCH}, dy=p.y-mix(-.18+1.39*row,-2.97,inner);
   float slope=mix(.47-1.01*sqrt(.067+dx*dx)-.082*dx*dx,.064-.17*dx*dx,inner);
   float base=dy-slope;
   float margin=length(vec2(dx,dy*1.17));
   float hair=1.-smoothstep(.56,.83,abs(dx));
   float cover=bell(base*6.5)*hair;
   float shadow=bell((base+.179)*3.91)*hair;
   float septum=bell((margin-.779+.044*cell.r+.024*tissue.b)/.053);
   float lip=bell((margin-.673+.044*cell.r+.024*tissue.b)/.106);
   float plump=bell(1.31*margin);
   float supporting=smoothstep(-2.63,-2.34,p.y)*(1.-smoothstep(-1.12,-.827,p.y));
   float pillar=cos(6.283185*(p.x+.135*p.y+.01*cell.g)/.94);
   float seam=pow(.5+.5*pillar,12.)*supporting;
   float root=1.-.63*shadow-.21*cover;
   float dots=smoothstep(.4,.984,fine.a);
   vec3 wet=bump(p,N,.022*cell.b+.006*tissue.r+.0022*tips.g+.0057*dots-.013*septum-.016*seam+.007*lip);
   float lit=clamp(.223+.68*dot(wet,lightDir),0.,1.);
   vec3 baseColor=mix(vec3(.287,.233,.311),vec3(.674,.568,.537),plump*.79+.23*cell.a);
   baseColor*=.781+.24*tissue.g+.099*fine.r-.124*septum+.143*lip;
   vec3 c=baseColor*(.36+.72*lit)*root;
   c+=vec3(.155,.119,.132)*dots*(.29+.72*tissue.r);
   c*=1.-.31*seam+.09*pillar*supporting;
   c+=vec3(.925,.834,.811)*sheen(wet,v)*(.28+.859*tips.a)*(.31+.43*tissue.g);
   c*=spotlight(p)*(.7+.25*smoothstep(-3.41,-2.73,p.y));
   float response=bell((touch-i*${PITCH})*.81)*force*(1.-detail);
   c+=vec3(.548,.222,.038)*response*bell((base-.18)*2.074)*hair;
   float pit=texture2D(roots,u/vec2(24.,8.)+.5).r;
   c*=1.-.84*pit;
   c*=1.-.72*loss*bell(p.x/3.62);
   c=mix(scatter(c,p),vec3(.118,.087,.109),smoothstep(4.4,8.7,p.y));
   gl_FragColor=vec4(c,1.);
 }`

function scatterMicrovilli(uniforms: Uniforms) {
  const xyz: number[] = [],
    size: number[] = [],
    dice = random(472)
  for (let i = 0; i < 29500; i++) {
    const x = 18 * (dice() - 0.5),
      y = 7.1 * dice() - 3.51
    const row = y < -1.51 ? 0 : clamp(Math.round((y + 0.18) / 1.39) + 1, 1, 3)
    const dx = x - centreX(Math.round(x / PITCH), row),
      dy = y - ROW_Y[row]
    if (Math.abs(dy - ridge(dx, row === 0)) < 0.23 || Math.hypot(dx, dy) < 0.52 || (y < -1.04 && y > -2.31)) continue
    xyz.push(x, y, mount(x, y) + 0.013 + 0.027 * dice())
    size.push(0.42 + 0.77 * dice())
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3))
  g.setAttribute('amount', new BufferAttribute(new Float32Array(size), 1))
  return new Points(
    g,
    material(
      uniforms,
      /* glsl */ `
   attribute float amount;
   uniform float screen;
   varying float intensity;
   void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     gl_PointSize=clamp(.087*screen*amount/(-p.z),1.,17.);
     gl_Position=projectionMatrix*p;
     intensity=.06+.51*amount;
   }
 `,
      /* glsl */ `
   varying float intensity;
   void main(){
     float d=length(gl_PointCoord-.5);
     float spark=bell(length(gl_PointCoord-.384)*4.);
     gl_FragColor=vec4(mix(vec3(.216,.147,.19),vec3(.85,.754,.656),spark),intensity*(1.-smoothstep(.23,.5,d)));
   }
 `,
      { transparent: true, depthWrite: false },
    ),
  )
}

function inner(cell: Cell, uniforms: Uniforms, age: { value: number }) {
  const { x, y } = cell
  const u = { ...uniforms, cx: { value: x }, age }
  const body = new Mesh(
    grid(
      23,
      32,
      (s, t) => {
        const a = t * TAU,
          r = 0.773 * (0.77 + 0.23 * Math.sin(s * Math.PI * 1.27)) * Math.sqrt(ease((1 - s) * 3))
        return new Vector3(
          x + r * Math.cos(a),
          y + 0.87 * r * Math.sin(a) + 0.215 * s,
          relief(x, y) - 0.038 - 1.841 * s,
        )
      },
      true,
    ),
    material(
      u,
      baseVertex,
      lighting +
        /* glsl */ `
  varying vec3 n;
  varying vec2 st;
  uniform float touch,force,cx,loss;
  void main(){
   vec3 N=normalize(n);
   vec3 eye=normalize(cameraPosition-p);
   if(dot(N,eye)<0.)N=-N;
   vec4 a=field(p.xz*7.);vec4 b=field(p.xz*33.);
   float light=clamp(.45+.45*dot(N,lightDir),0.,1.);
   vec3 c=mix(vec3(.156,.112,.152),vec3(.59,.484,.419),light*(.6+.32*a.r+.14*b.g));
   c*=.54+.37*bell((st.x-.297)*3.);
   float pigment=smoothstep(.68,1.,st.x);
   float signal=force*bell((touch-cx)*.93);
   c+=vec3(.796,.382,.09)*signal*(.17+.78*pigment);
   c+=vec3(.46,.388,.39)*sheen(N,eye);
   c*=1.-.62*loss*bell(cx/3.62);
   gl_FragColor=vec4(scatter(c,p),1.);
  }`,
      { side: DoubleSide },
    ),
  )
  const nerve = new Mesh(
    grid(
      62,
      10,
      (s, t) => {
        const a = TAU * t,
          r = 0.033 + 0.011 * Math.cos(s * 17.79) ** 2 + 0.136 * Math.exp(-167 * s * s)
        return new Vector3(
          x - 3.63 * s * s - 0.1 * Math.sin(s * 13 + x) + r * Math.cos(a),
          y - 6.17 * s + 0.044 + 0.148 * s * Math.sin(s * 16),
          relief(x, y) - 1.413 - 0.655 * s + 0.121 * Math.sin(s * 17.5) + r * Math.sin(a),
        )
      },
      true,
    ),
    material(
      u,
      baseVertex,
      /* glsl */ `
   uniform float cx,age,loss,screen;
   varying vec2 st;
   void main(){
     float q=st.x*8.26-age*4.65;
     float path=(1.-loss*bell(cx/3.62));
     float dots=bell(q*8.)+.92*bell((q+.391)*8.)+.81*bell((q+.782)*8.)+.56*bell((q+1.173)*8.);
     vec3 c=vec3(.198,.147,.159)*(.64+.34*cos(st.y*6.28318));
     c+=vec3(1.,.563,.158)*smoothstep(.145,.22,gl_FragCoord.y/screen)*path*(.042*bell(q*.73)+1.43*dots);
     gl_FragColor=vec4(c,1.-smoothstep(.42,1.,st.x));
   }`,
      { transparent: true, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending, depthWrite: false },
    ),
  )
  const lights = new BufferGeometry()
  lights.setAttribute('position', new BufferAttribute(Float32Array.of(0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0), 3))
  const signal = new Points(
    lights,
    material(
      { ...u, site: { value: new Vector3(x, y, relief(x, y)) } },
      /* glsl */ `
    uniform float age,screen;
    uniform vec3 site;
    varying float energy;
    void main(){
      float s=(age*4.65-.391*position.x)/8.26;
      vec3 p=site+vec3(-3.63*s*s-.1*sin(s*13.+site.x),
       -6.17*s+.044+.148*s*sin(s*16.),-1.413-.655*s+.121*sin(s*17.5));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      energy=(1.-position.x*.105)*smoothstep(.01,.085,s)*(1.-smoothstep(.35,.76,s));
      gl_PointSize=clamp(screen*.47/max(.01,-mv.z),1.,77.);
      gl_Position=projectionMatrix*mv;
      energy*=smoothstep(.15,.22,.5+.5*gl_Position.y/gl_Position.w);
    }
 `,
      /* glsl */ `
    varying float energy;
    void main(){
      float d=length(gl_PointCoord-.5);
      gl_FragColor=vec4(1.,.598,.19,energy*(bell(d*8.)+.4*bell(d*4.)));
    }
 `,
      { transparent: true, depthWrite: false, blending: AdditiveBlending },
    ),
  )
  signal.frustumCulled = false
  return [body, nerve, signal]
}

export function organ(cells: Cell[], uniforms: Uniforms, ages: { value: number }[]) {
  const plate = grid(156, 110, (s, t) => {
    const x = (s - 0.5) * (2 * HALF + 1.79) * PITCH,
      y = t * 12.66 - 3.68
    return new Vector3(x, y, mount(x, y) - 3.94 * ease((y - 4.69) / 4.12))
  })
  const group = new Group()
  group.add(
    new Mesh(plate, material(uniforms, baseVertex, lighting + lamina, { side: DoubleSide })),
    scatterMicrovilli(uniforms),
  )
  for (const cell of cells) if (cell.row === 0) group.add(...inner(cell, uniforms, ages[cell.col + HALF]))
  return group
}
