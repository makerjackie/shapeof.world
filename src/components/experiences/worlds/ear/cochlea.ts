import {
  AdditiveBlending,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  Mesh,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import { clamp, ease, frequency, HIGH, LENGTH, LOW, mix, SECTIONS, WAVE_MM, WIDEN } from './model'
import { grid, material, type Uniforms } from './surface'
import { ROW, unwind } from './spiral'
import { Waves } from './wave'
import { bed, floorVertex } from './chamber'

// Arc-length samples shared by the duct, its lining, the fluid and the vibrating partition.
// The fourth row is updated by the fluid solver without retessellating any of the surfaces.
const frame = /* glsl */ `
uniform sampler2D rail;
uniform float open,unwound;
varying vec3 vP,vLoc;
varying vec2 vMotion;
varying float vOpen;
vec3 at(float s,float row){
  return texture2D(rail,vec2((s*${SECTIONS}.+.5)/${SECTIONS + 1}.,(row+.5)*.25)).xyz;
}
void main(){
  float s=uv.x, t=uv.y;
  vec3 origin=at(s,0.), side=at(s,1.), up=at(s,2.);
  vec2 wave=at(s,3.).xy;
  float released=unwound-s+.219*smoothstep(.886,.998,open);
  float spread=smoothstep(.34,.98,open)*smoothstep(.04,.218,released);
  float cap=mix(.14+.86*sqrt(smoothstep(0.,.018,s)*smoothstep(0.,.029,1.-s)),1.,spread);
  float w=mix(.15,.50,s)*mix(1.,${WIDEN}.,spread)*cap;
  float R=mix(.89,.485,s)*cap;
  float X=mix(R,.5*w+.44,spread);
  float Y=mix(R*.99,3.4,spread);
  vec3 p=origin;
  float parameter=t;
  vMotion=wave*spread;
  vOpen=spread;
`
const end = /* glsl */ `
  vLoc=vec3(s,t,parameter);
  vec4 world=modelMatrix*vec4(p,1.);
  vP=world.xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
}`

const common = /* glsl */ `
varying vec3 vLoc,vP;
varying vec2 vMotion;
varying float vOpen;
uniform float open,unwound;
vec3 nrm(){return normalize(cross(dFdx(vP),dFdy(vP)));}
vec3 light=vec3(-.372,.844,.386);
float reflectWindow(vec3 n, vec3 v){
  vec3 r=reflect(-v,n);
  float k=clamp(dot(r,light),0.,1.);
  return .22*pow(k,5.)+.56*pow(k,51.)+.46*pow(k,270.);
}
float glisten(vec3 n,vec3 v) {
  return pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
}
`

// The bony shelf joins the adjacent whorl, then tapers to the modiolus.
// It disappears under the dissection as each part of the ribbon comes free.
const axis = /* glsl */ `
  vec3 tip=at(1.,0.)+.54*at(1.,1.)-vec3(0.,0.,.21);
  float next=texture2D(rail,vec2((s*${SECTIONS}.+.5)/${SECTIONS + 1}.,.125)).w;
  float erode=1.-smoothstep(-.014,.053,unwound-s);
  float cell=clamp(next,0.,1.)*${SECTIONS}.;
  vec3 adjacent=mix(at(floor(cell)/${SECTIONS}.,0.),at(ceil(cell)/${SECTIONS}.,0.),fract(cell));
  float toCentre=smoothstep(1.,1.062,next);
  vec3 inner=mix(adjacent,tip,toCentre);
  float arch=sin(3.14159265*t);
  float relief=.004*sin(538.*s+8.*t)+.013*sin(276.*s-5.*t)+.045*sin(59.*s+t);
  p=mix(origin,inner,t*erode);
  p-=up*((.21-.12*s)+(.172-relief)*arch)*(1.-toCentre*t*t);
  p=mix(p,tip,smoothstep(.92,1.,t)*toCentre);
  p-=up*smoothstep(.04,.19,unwound-s)*.14;
  parameter=arch;
`
const bone = /* glsl */ `
void main(){
  vec3 v=normalize(cameraPosition-vP), n=nrm();
  float s=vLoc.x,t=vLoc.y,arch=vLoc.z;
  vec2 u=vec2(s*35.,t*1.5);
  vec4 ivory=field(u*2.4), cells=field(u*12.+ivory.ba), detail=field(u*47.);
  float fibres=field(vec2(s*664.,t*4.+ivory.g*.34)).b;
  float pit=smoothstep(.62,.95,cells.g);
  vec3 wet=bump(vP,n,.028*ivory.r-.013*pit+.003*detail.b+.004*fibres);
  float key=clamp(.17+.83*dot(wet,light),0.,1.);
  float gleam=reflectWindow(wet,v);
  vec3 c=mix(vec3(.357,.211,.129),vec3(.857,.683,.502),key);
  c*=.46+.27*cells.a+.31*fibres+.15*detail.g-.28*pit;
  c+=vec3(.75,.604,.462)*gleam;
  c*=.7+.18*arch;
  c=mix(c,vec3(.396,.243,.148),smoothstep(.8,.995,t)*smoothstep(.75,.97,s));
  gl_FragColor=vec4(c,1.);
}`

const tunnel = /* glsl */ `
  float phi=mix(2.298,3.72,spread)+t*mix(4.84,2.79,spread);
  float lip=.047*(exp(-t*56.)+exp((t-1.)*56.));
  float ridge=1.+.026*sin(s*47.+2.*phi+sin(s*61.))+.016*cos(s*112.+phi*4.)+lip;
  ridge+=.008*sin(178.*s-7.*phi)+.009*cos(287.*s+phi*3.);
  ridge=mix(ridge,1.+.011*sin(s*67.+phi*2.)+.019*sin(s*18.+phi*4.)+lip,spread);
  p+=side*X*cos(phi)*ridge+up*Y*sin(phi)*ridge;
  parameter=phi;
`
const shell = /* glsl */ `
void main(){
  float s=vLoc.x,t=vLoc.y,a=vLoc.z;
  vec3 v=normalize(cameraPosition-vP),n=nrm();
  vec2 u=vec2(s*35.,a*.74);
  vec4 rock=field(u*3.6);
  vec4 rind=field(u*13.+rock.rg);
  vec4 pores=field(u*46.);
  float stria=field(vec2(s*9.,u.y*41.+rock.r)).r;
  float pit=smoothstep(.64,.987,pores.a);
  float lip=exp(-min(t,1.-t)*57.);
  vec3 wet=bump(vP,n,.009*rind.g+.014*rock.a-.006*pit+.002*pores.b+.005*stria);
  float glow=reflectWindow(wet,v);
  float direct=clamp(.19+dot(wet,light)*.83,0.,1.);
  float interior=clamp(-sin(a)-.025,0.,1.);
  float vein=bell(34.*(t-.787+.043*rock.r+.069*sin(26.*s)));
  vec3 base=mix(vec3(.608,.404,.284),vec3(.988,.898,.758),smoothstep(.03,.96,rock.g+.21*rind.b));
  base+=vec3(.047,.062,.066)*(stria+pores.b-.99);
  float graininess=.68+.26*rind.r+.2*rock.a-.224*pit;
  vec3 c=base*graininess*(.26+.81*sqrt(direct))*(1.-.57*interior);
  c*=.76+.25*smoothstep(.04,.34,s)+.16*lip;
  c*=.87+.18*dot(n,light);
  c+=vec3(.146,.071,.025)*rock.b;
  c*=1.-vec3(.11,.34,.22)*vein;
  c+=vec3(1.,.909,.79)*(glow*mix(.46,1.,rind.a)+.18*glisten(n,v)+.13*lip);
  c=mix(c,c*vec3(.397,.51,.567)*(.6+.4*lip)+vec3(.035,.056,.069)*lip,vOpen);
  c*=1.-.33*vOpen*interior;
  c+=pow(vMotion.y,1.3)*vec3(.32,.107,.031)*(.46+.35*rind.b);
  gl_FragColor=vec4(c,1.);
}`

const ribbonVertex = /* glsl */ `
  float edge=sin(3.14159265*t);
  p+=side*(t-.5)*w+up*(${WAVE_MM}.*wave.x*edge*spread+.018*edge);
  parameter=edge;
`
const ribbon = /* glsl */ `
void main(){
  float s=vLoc.x,t=vLoc.y, arch=max(0.,vLoc.z);
  vec3 n=nrm(), v=normalize(cameraPosition-vP);
  vec2 q=vec2(s*35.,t*2.);
  vec4 raw=field(q*vec2(71.,4.));
  float filament=field(vec2(s*726.,t*2.+.58*raw.r)).g;
  float streak=field(vec2(s*332.,t*1.4)).r;
  vec3 wet=bump(vP,n,.003*raw.a+.004*filament*vOpen);
  float lightness=.55+.43*dot(wet,light);
  float fibre=.31*filament+.091*raw.r+.186*streak;
  float vein=bell((t-.055)*108.)+bell((t-.945)*108.);
  float power=pow(vMotion.y,1.18);
  float rim=1.-smoothstep(0.,.23,arch);
  // Keep the membrane dark away from the response. Phase-dependent transmission
  // follows the computed displacement, including the very small motion at the base.
  float moving=.5+.5*clamp(vMotion.x/max(.0016,vMotion.y),-1.,1.);
  float caustic=sq(smoothstep(.69,.995,moving))*smoothstep(.00045,.009,vMotion.y);
  float sideLight=.62+.38*clamp(.46-.094*vP.x+.15*vP.z,0.,1.);
  float iris=.7+.3*arch;
  vec3 quiet=mix(vec3(.9,.519,.147)*sideLight,vec3(.53,.502,.418),vOpen);
  vec3 pearl=mix(quiet,vec3(1.,.61,.125),power);
  vec3 c=pearl*(.12+lightness*.83+fibre)*(.62+.38*arch);
  c+=vec3(.87,.854,.761)*(.36*reflectWindow(wet,v)+.29*glisten(n,v));
  c+=vec3(.96,.537,.132)*(.09*vein+.12*rim+(.29+.17*filament)*caustic*arch);
  c+=vec3(.854,.411,.113)*power*(.334*arch+.11);
  c+=vec3(.89,.706,.447)*(.47*pow(power,3.)*arch)*(.51+.49*moving);
  float groove=bell((fract(s*218.+.062*raw.b)-.45)*6.)*(1.-smoothstep(.22,.72,fwidth(s)*218.));
  c*=1.-.16*groove*vOpen;
  c+=vec3(.426,.214,.029)*(1.-vOpen)*sideLight*iris;
  c*=1.-(.31-.16*filament)*(1.-arch)*(1.-vOpen);
  gl_FragColor=vec4(c,1.);
}`

// The membrane is held at both margins. The non-vibrating margins continue to
// the spiral lamina and the outer wall rather than floating above the fluid.
const edgeVertex = /* glsl */ `
  float sideSign=SIDE;
  float phi=t*6.2831853;
  float bead=cap*(.091+sin(s*271.)*.009+sin(s*439.)*.007);
  float climb=(.5+.5*cos(phi)*sideSign);
  float bony=cap*pow(climb,2.)*(1.-spread)*(.32-.12*s+.027*sin(137.*s)+.022*cos(47.*s));
  bony+=.033*climb*(sin(111.*s+sideSign)+.414*cos(231.*s));
  float thickness=X-.5*w;
  float centre=.5*w+.5*thickness;
  p+=side*(sideSign*centre+cos(phi)*(.5*thickness+.008*cap))+up*(bead*(sin(phi)-.42+.29*cos(phi)*sideSign)+bony);
  parameter=phi;
`
const cord = /* glsl */ `
void main(){
  vec3 v=normalize(cameraPosition-vP), n=nrm();
  vec2 u=vec2(vLoc.x*132.,vLoc.y*6.);
  vec4 m=field(u), f=field(u*vec2(7.,1.3)+m.rg);
  vec4 rough=field(u*vec2(12.,2.2)+f.rb*.24);
  vec3 wet=bump(vP,n,.006*f.r+.011*m.b+.002*rough.g);
  float strong=pow(vMotion.y,1.08);
  vec3 c=mix(vec3(.209,.097,.058),vec3(.906,.776,.567),.47+.43*dot(wet,light));
  c*=.44+.34*m.b+.21*f.g+.28*rough.a;
  float strand=bell(101.*(vLoc.y-.26+.087*m.g+.025*f.r))*smoothstep(.13,.75,m.a);
  c*=1.-vec3(.09,.31,.25)*strand;
  c+=vec3(1.,.892,.724)*(.73*reflectWindow(wet,v)+.22*glisten(n,v));
  c*=1.-.35*vOpen;
  c+=vec3(.37,.133,.029)*strong;
  gl_FragColor=vec4(c,1.);
}`

const liquid = /* glsl */ `
  float phi=mix(2.314,3.61,spread)-t*mix(1.462,3.77,spread);
  float ripple=(.012*sin(s*148.+phi*4.)+.024*sin(s*36.+phi*2.))*(1.-.82*spread);
  p+=side*X*cos(phi)*(1.021+ripple)+up*Y*sin(phi)*(mix(1.023,.86,spread)+ripple);
  parameter=phi;
`
const fluid = /* glsl */ `
void main(){
  vec3 v=normalize(cameraPosition-vP), n=nrm();
  vec2 u=vec2(vLoc.x*35.,vLoc.y*2.);
  vec4 r=field(1.4*u), f=field(u*8.);
  vec3 wet=bump(vP,n,.019*r.b+.003*f.g);
  float strip=pow(smoothstep(.77,1.,r.r),2.);
  float reflection=.86*reflectWindow(wet,v)+.47*glisten(n,v);
  vec3 refl=reflect(-v,wet);
  float glint=pow(max(0.,dot(refl,normalize(vec3(.48,-.37,.72)))),91.);
  glint+=.5*pow(max(0.,dot(refl,normalize(vec3(-.78,.196,.57)))),133.);
  float line=exp(-min(vLoc.y,1.-vLoc.y)*134.);
  float a=.033+.61*reflection+.073*strip+.274*line+.59*glint;
  vec3 c=mix(vec3(.632,.714,.726),vec3(.975,.956,.903),reflection);
  gl_FragColor=vec4(c+.44*glint,a*(1.-vOpen*.48));
}`

// Round off the ends exposed by opening the fluid space. These menisci are
// part of the cutaway illustration, not another anatomical membrane.
const meniscus = /* glsl */ `
  float phi=t*6.2831853;
  float a=uv.x*1.5707963;
  float edge=sin(a);
  vec3 outwards=cross(side,up)*sign(s-.5);
  float lip=.014*edge*edge;
  float tubeHeight=Y*mix(1.,.86,smoothstep(-.121,.04,sin(phi))*spread);
  p+=side*X*cos(phi)*(edge+lip)+up*tubeHeight*sin(phi)*(edge+lip);
  p+=outwards*cos(a)*X*mix(.74,.5,spread);
  parameter=uv.x;
`
const endFilm = /* glsl */ `
void main(){
  vec3 v=normalize(cameraPosition-vP), n=nrm();
  float s=vLoc.x,a=vLoc.z;
  float drop=field(vec2(vLoc.y*32.,a*8.)).r;
  float rim=smoothstep(.775,1.,a);
  float glint=reflectWindow(n,v);
  float inner=bell((a-.49)*5.);
  vec3 c=mix(vec3(.431,.247,.106),vec3(.361,.338,.298),s);
  c=mix(c,vec3(.973,.857,.739),.16*rim+.09*drop);
  c+=vec3(1.,.914,.793)*glint;
  c+=vec3(.82,.369,.089)*inner*(1.-s);
  gl_FragColor=vec4(c,(.12+.11*rim+.51*glint+.08*glisten(n,v))*(.37+.63*vOpen)*(1.-.52*s));
}`

const haloVertex = /* glsl */ `
  vec3 across=side*.56+up*.8;
  p+=across*(t-.5)*(5.5+w)+up*wave.x*spread*1.43;
`
const glow = /* glsl */ `
void main(){
  float f=bell((vLoc.y-.5)*4.)*pow(vMotion.y,1.91)*vOpen;
  gl_FragColor=vec4(1.,.435,.056,.29*f);
}`

export class Cochlea {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 300)
  readonly data = new Float32Array(ROW * 4)
  readonly wave = new Waves(this.data)
  private tex = new DataTexture(this.data, SECTIONS + 1, 4, RGBAFormat, FloatType)
  private open = { value: -1 }
  private unwound = { value: -1 }
  private organ = new Group()
  private floor: Mesh
  private span = new Vector3()
  private base = new Vector2()
  private line = new Vector2()
  private light: Mesh
  private core: Mesh

  constructor(shared: Uniforms) {
    this.tex.magFilter = this.tex.minFilter = NearestFilter
    const uniforms = { ...shared, rail: { value: this.tex }, open: this.open, unwound: this.unwound }
    this.floor = new Mesh(new PlaneGeometry(165, 165), material(uniforms, floorVertex, bed))
    this.scene.add(this.floor, this.organ)
    const sweep = (cols: number, vertex: string, fragment: string, glass = false, rows = SECTIONS, base = frame) => {
      const g = grid(rows, cols, (s, t) => new Vector3(s, t, 0))
      const m = material(uniforms, base + vertex + end, common + fragment, {
        side: DoubleSide,
        transparent: glass,
        depthWrite: !glass,
        forceSinglePass: true,
      })
      const mesh = new Mesh(g, m)
      mesh.frustumCulled = false
      this.organ.add(mesh)
      return mesh
    }
    this.core = sweep(16, axis, bone)
    sweep(44, tunnel, shell)
    sweep(24, ribbonVertex, ribbon)
    for (const sign of ['-1.', '1.']) sweep(12, edgeVertex.replace('SIDE', sign), cord)
    sweep(30, liquid, fluid, true)
    for (const endpoint of ['0.', '1.'])
      sweep(60, meniscus, endFilm, true, 17, frame.replace('s=uv.x', 's=' + endpoint))
    const light = sweep(12, haloVertex, glow, true)
    light.material.blending = AdditiveBlending
    light.renderOrder = 3
    this.light = light
  }

  /** Project the same endpoints used for drawing. Drag is distance along this diagonal. */
  pitch(x: number, y: number, grab: boolean) {
    if (this.open.value < 0.98) return
    const p = new Vector2(x, y).sub(this.base)
    const fraction = clamp(p.dot(this.line) / Math.max(1, this.line.lengthSq()))
    if (grab && p.addScaledVector(this.line, -fraction).length() > Math.max(54, this.line.length() * 0.114)) return
    return clamp(Math.round(frequency(LENGTH * fraction)), LOW, HIGH)
  }

  pose(w: number, h: number, open: number, approach: number, delta: number) {
    const portrait = w / h < 0.9,
      low = h < 510 && !portrait
    const cam = this.camera
    if (open !== this.open.value) {
      this.open.value = open
      this.unwound.value = 1 - (1 - clamp(open / 0.922)) ** 1.35
      this.span = unwind(this.data, this.unwound.value)
    }
    this.wave.advance(open > 0.74 ? delta : 0)
    this.tex.needsUpdate = true
    const extent = portrait ? 0.756 : low ? 0.782 : 0.857
    const tilt = portrait ? 0.445 : low ? 0.275 : 0.34
    const twist = Math.atan2(tilt * h, extent * w)
    const z = mix(-0.78, twist, ease(open)),
      angle = mix(-0.41, -1.035, open)
    this.organ.rotation.set(angle, 0, z, 'ZXY')
    this.floor.rotation.z = z
    this.floor.position.z = -4.5 - 3.5 * open
    this.light.visible = open > 0.45
    this.core.visible = open < 0.98
    const height = this.span.y * 0.86 + this.span.z * 0.57 + 2.5,
      width = this.span.x + 2.1
    const tall = height * Math.cos(z) + width * Math.abs(Math.sin(z))
    const wide = width * Math.cos(z) + height * Math.abs(Math.sin(z))
    const fit = Math.max(tall / (portrait ? 0.621 : 0.89), wide / ((w / h) * (portrait ? 0.972 : 0.87)))
    const final = (LENGTH * Math.cos(twist)) / ((w / h) * extent)
    const room = mix(portrait ? 0.735 : low ? 0.785 : 0.711, 1, ease(open * 3))
    const clearance = portrait ? 0.119 * ease(open / 0.12) * (1 - ease((open - 0.18) / 0.24)) : 0
    const view = mix(fit * (room + clearance), final, ease((open - 0.68) / 0.32))
    cam.position.set(0, 0, ((view * 0.5) / Math.tan((cam.fov * Math.PI) / 360)) * (1 + 0.58 * (1 - approach)))
    const x = portrait ? 0.5 : mix(0.65, low ? 0.544 : 0.505, open)
    const y = portrait ? mix(0.561, 0.557, open) : low ? mix(0.428, 0.525, open) : mix(0.434, 0.515, open)
    cam.setViewOffset(w, h, w * (0.5 - x), h * (0.5 - y), w, h)
    cam.updateMatrixWorld()
    this.organ.updateMatrixWorld()
    const project = (i: number, target: Vector2) => {
      const p = new Vector3()
        .fromArray(this.data, 4 * i)
        .applyMatrix4(this.organ.matrixWorld)
        .project(cam)
      target.set(((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2)
    }
    project(0, this.base)
    project(SECTIONS, this.line)
    this.line.sub(this.base)
  }
  dispose() {
    this.tex.dispose()
  }
}
