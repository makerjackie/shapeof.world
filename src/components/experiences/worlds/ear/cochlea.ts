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
import { clamp, ease, frequency, place, HIGH, LENGTH, LOW, mix, SECTIONS, WAVE_MM, WIDEN } from './model'
import { grid, material, type Uniforms } from './surface'
import { ROW, unwind } from './spiral'
import { Waves } from './wave'
import { bed, floorVertex } from './chamber'
import { pea } from './scale'

// Arc-length samples shared by the duct, its lining, the fluid and the vibrating partition.
// The fourth row is updated by the fluid solver without retessellating any of the surfaces.
const frame = /* glsl */ `
uniform sampler2D rail;
uniform float open,unwound;
varying vec3 vP,vLoc;
varying vec2 vMotion;
varying float vOpen,vLoss;
vec3 at(float s,float row){
  return texture2D(rail,vec2((s*${SECTIONS}.+.5)/${SECTIONS + 1}.,(row+.5)*.25)).xyz;
}
void main(){
  float s=uv.x, t=uv.y;
  vec3 origin=at(s,0.), side=at(s,1.), up=at(s,2.);
  vec2 wave=at(s,3.).xy;
  float released=unwound-s+.219*smoothstep(.886,.998,open);
  float spread=smoothstep(.34,.98,open)*smoothstep(.04,.218,released);
  float cap=mix(.14+.86*sqrt(smoothstep(0.,.029,1.-s)),1.,spread);
  float w=mix(.15,.50,s)*mix(1.,${WIDEN}.,spread)*cap;
  float R=mix(.946,.478,s)*cap;
  float X=mix(R,.5*w+.219,spread);
  float Y=mix(R*.99,3.4,spread);
  vec3 p=origin;
  float parameter=t;
  vMotion=wave*spread;
  vOpen=spread;
  vLoss=at(s,3.).z*spread;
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
varying float vOpen,vLoss;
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
  vec3 v=normalize(cameraPosition-vP),n=nrm();
  float s=vLoc.x,t=vLoc.y,arch=vLoc.z;
  vec2 u=vP.xy+vec2(.216,-.544)*vP.z;
  vec4 pores=field(u*35.),micro=field(u*66.);
  float pit=smoothstep(.767,.945,pores.g);
  vec3 wet=bump(vP,n,.0011*micro.a-.0038*pit);
  float lightness=clamp(.19+.65*dot(wet,light),0.,1.);
  vec3 c=mix(vec3(.222,.193,.151),vec3(.987,.91,.823),lightness);
  c*=.831+.13*pores.a+.081*micro.b-.13*pit;
  c+=vec3(.79,.746,.68)*reflectWindow(wet,v)*.31;
  c*=.46+.228*arch;
  c=mix(c,vec3(.708,.636,.519),smoothstep(.8,.995,t)*smoothstep(.75,.97,s)*.55);
  gl_FragColor=vec4(c,1.);
}`

// The cut bone has a real thickness. Fold the two lips over to form rounded
// margins. Towards the apex more of the shell is left intact.
const tunnel = /* glsl */ `
  float inside=smoothstep(.46,.54,t)-.5*smoothstep(.958,1.,t)+.5*(1.-smoothstep(0.,.042,t));
  float along=clamp((min(t,1.-t)-.042)/.41,0.,1.);
  float cut=mix(.806,.029,smoothstep(.274,.968,s))+.063*sin(12.6*s);
  float phi=mix(1.571+cut,3.72,spread)+along*mix(6.283-2.*cut,2.79,spread);
  float fillet=.047*(exp(-pow(abs(t-.5)*18.,2.))-exp(-pow(abs(min(t,1.-t)-.027)*29.,2.)));
  phi+=fillet;
  float ridge=1.+.045*sin(s*34.+1.5*phi+sin(s*38.))+.025*cos(s*63.+phi*3.2);
  ridge+=.006*sin(129.*s-7.*phi)+.007*cos(215.*s+phi*3.);
  ridge=mix(ridge,1.+.011*sin(s*67.+phi*2.)+.019*sin(s*18.+phi*4.),spread);
  float base=ridge+mix(.029,-.19,inside)*(1.-.976*spread);
  p+=side*X*cos(phi)*base+up*Y*sin(phi)*base;
  parameter=phi;
`
const shell = /* glsl */ `
void main(){
  float s=vLoc.x,t=vLoc.y,a=vLoc.z;
  vec3 v=normalize(cameraPosition-vP),n=nrm();
  vec2 q=vP.xy+vec2(-.088,.076)*vP.z;
  vec4 cortex=field(q*2.4);
  vec4 rind=field(q*9.);
  vec4 pores=field(q*33.+rind.rg*.44);
  vec4 fine=field(q*58.);
  float pit=smoothstep(.812,.97,pores.a+.042*rind.r);
  float lip=1.-smoothstep(.035,.066,abs(t-.5));
  float inside=smoothstep(.544,.58,t);
  vec3 wet=bump(vP,n,.0035*rind.g+.006*cortex.a-.0038*pit+.0013*fine.b);
  float glow=reflectWindow(wet,v);
  float direct=clamp(.18+dot(wet,light)*.808,0.,1.);
  float occlusion=1.-.32*smoothstep(.12,.93,s)*smoothstep(.24,.88,t);
  occlusion*=.77+.24*smoothstep(-3.,1.48,-.52*vP.x+.77*vP.y+.3*vP.z);
  float interior=clamp(-sin(a)-.025,0.,1.);
  vec3 base=mix(vec3(.808,.718,.604),vec3(.982,.937,.841),cortex.g+.07*rind.b);
  base*=.923+.106*rind.r+.049*fine.a-.235*pit;
  vec3 c=base*(.34+.72*sqrt(direct))*occlusion;
  c*=1.-.438*inside-.235*interior;
  c=mix(c,c*vec3(.72,.9,.98),inside);
  c+=vec3(.99,.965,.915)*(.42*glow*(.51+.41*pores.g)+.127*glisten(n,v)+.072*lip);
  // Once opened, just a trace of the fluid boundary catches the window.
  // Leave the space under the membrane clear, including in the wave trough.
  float grazing=glisten(n,v);
  vec3 film=vec3(.63,.732,.726)+.21*glow+.11*grazing;
  film+=pow(vMotion.y,1.3)*vec3(.429,.157,.024);
  float clear=.017+.046*glow+.064*grazing+.028*lip;
  clear*=.21+.79*smoothstep(.0,.083,min(s,1.-s));
  gl_FragColor=vec4(mix(c,film,vOpen),mix(1.,clear,vOpen));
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
  // The wider, more compliant apex has a softer, less regular weave.
  // This is a shading cue only. w and wave come from the physical model.
  float loosen=s*s;
  float drift=(.29*sin(5.63*t+31.*s)+.06*raw.a+.31*sin(3.14*t))*loosen;
  float course=315.*s-116.*s*s+drift;
  float filament=field(vec2(course*3.23,t*2.+.58*raw.r)).g;
  float streak=field(vec2(course*1.47,t*1.4)).r;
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
  vec3 quiet=mix(vec3(.72,.826,.791)*sideLight,mix(vec3(.528,.507,.434),vec3(.64,.597,.501),loosen),vOpen);
  vec3 pearl=mix(quiet,vec3(1.,.61,.125),power);
  vec3 c=pearl*(.12+lightness*.83+fibre)*(.62+.38*arch);
  c+=vec3(.87,.854,.761)*(.36*reflectWindow(wet,v)+.29*glisten(n,v));
  c+=vec3(.96,.537,.132)*(.09*vein+.12*rim+(.29+.17*filament)*caustic*arch);
  c+=vec3(.854,.411,.113)*power*(.334*arch+.11);
  c+=vec3(.89,.706,.447)*(.47*pow(power,3.)*arch)*(.51+.49*moving);
  float groove=bell((fract(course+.054*raw.b)-.45)*5.86)*(1.-smoothstep(.22,.73,fwidth(course)));
  c*=1.-(.18-.075*s)*groove*vOpen;
  c=mix(vec3(.359,.429,.381)*iris+.23*c+.37*reflectWindow(wet,v),c,vOpen);
  c*=1.-(.31-.16*filament)*(1.-arch)*(1.-vOpen);
  // Only the affected stretch is muted. The basal extreme beyond the notch remains.
  c*=1.-vLoss*vec3(.922,.911,.878);
  gl_FragColor=vec4(c,mix(.772,.89+.104*power-.078*loosen*(1.-arch),vOpen));
}`

// The membrane is held at both margins. The non-vibrating margins continue to
// the spiral lamina and the outer wall rather than floating above the fluid.
const edgeVertex = /* glsl */ `
  float sideSign=SIDE;
  float phi=t*6.2831853;
  float bead=cap*(.091+sin(s*271.)*.009+sin(s*439.)*.007)*(1.-.58*spread);
  float climb=(.5+.5*cos(phi)*sideSign);
  float bony=cap*pow(climb,2.)*(1.-spread)*(.193-.085*s+.021*sin(137.*s)+.013*cos(47.*s));
  bony+=.033*climb*(sin(111.*s+sideSign)+.414*cos(231.*s));
  float thickness=X*mix(.742,1.,spread)-.5*w;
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
  vec4 little=field(19.*(vP.xy+vec2(.21,.69)*vP.z));
  wet=mix(bump(vP,n,.005*little.r),wet,vOpen);
  vec3 lamina=mix(vec3(.115,.131,.114),vec3(.728,.67,.53),.39+.45*dot(wet,light));
  lamina*=.849+.173*little.r-.18*smoothstep(.75,.967,little.a);
  lamina+=vec3(.96,.953,.916)*(.32*reflectWindow(wet,v)+.15*glisten(n,v));
  c=mix(lamina*.738,vec3(.563,.524,.422)+.386*c,vOpen);
  c+=vec3(.37,.133,.029)*strong;
  c*=1.-.85*vLoss;
  gl_FragColor=vec4(c,mix(1.,.458+.235*strong,vOpen));
}`

const liquid = /* glsl */ `
  float phi=mix(2.314,3.61,spread)-t*mix(1.462,3.77,spread);
  float ripple=(.009*sin(s*148.+phi*4.)+.017*sin(s*36.+phi*2.))*(1.-.82*spread);
  float cut=mix(.806,.029,smoothstep(.274,.968,s))+.063*sin(12.6*s);
  phi=mix(1.571+cut*(1.-2.*t),phi,spread);
  p+=side*X*cos(phi)*(mix(.857,1.021,spread)+ripple)+up*Y*sin(phi)*(mix(.866,.86,spread)+ripple);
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
  float narrow=pow(max(0.,dot(refl,normalize(vec3(.13,.81,.58)))),63.);
  glint+=(1.-vOpen)*(.82*narrow+.59*pow(max(0.,dot(refl,normalize(vec3(.53,.77,-.38)))),71.));
  float a=.034+.71*reflection+.074*strip+.36*line+.85*glint+.116*(1.-vOpen);
  vec3 c=mix(vec3(.498,.706,.752),vec3(.975,.956,.903),reflection);
  float taper=smoothstep(.0,.097,min(vLoc.x,1.-vLoc.x));
  gl_FragColor=vec4(c+.44*glint,a*mix(1.,.238*taper,vOpen));
}`

// Round off the ends exposed by opening the fluid space. These menisci are
// part of the cutaway illustration, not another anatomical membrane.
// Viewed from the cut side at the base. Reissner's membrane runs from
// the inner shelf obliquely to the lateral wall, above the basilar membrane.
const vestibular = /* glsl */ `
  vec3 medial=side*(.49*w+.12*cap)+up*.035;
  vec3 lateral=-side*X*.59+up*Y*.548;
  p+=mix(medial,lateral,t)+up*.024*sin(3.14159*t);
`
const partition = /* glsl */ `
void main(){
  vec3 v=normalize(cameraPosition-vP),n=nrm();
  vec4 ripples=field(vec2(vLoc.x*141.,vLoc.y*5.));
  vec3 wet=bump(vP,n,ripples.r*.008);
  float spec=reflectWindow(wet,v);
  float rim=exp(-min(vLoc.y,1.-vLoc.y)*37.);
  vec3 c=mix(vec3(.613,.794,.782),vec3(1.,.991,.886),.52*rim+spec);
  gl_FragColor=vec4(c,(.096+.44*rim+.65*spec+.11*glisten(n,v))*(1.-smoothstep(.01,.56,vOpen)));
}`
// Section of the opened basal turn. The upper duct and lower duct flank
// a wedge-shaped scala media, bounded by the two membranes.
const sectionVertex = /* glsl */ `
  float phi=(t-.5)*6.2831853;
  float d=uv.x;
  p+=side*X*cos(phi)*d+up*Y*sin(phi)*d;
  parameter=d;
`
const section = /* glsl */ `
void main(){
  float a=(vLoc.y-.5)*6.2831853;
  vec2 q=vLoc.z*vec2(cos(a),sin(a));
  if(vLoc.z>.811&&q.y>.725&&abs(q.x)<.656) discard;
  float bony=smoothstep(.779,.81,vLoc.z);
  vec4 grain0=field(q*23.);
  float pit=smoothstep(.776,.968,grain0.r);
  float lid=.036+.687*(.217-q.x);
  float slant=bell((q.y-lid)*39.)*smoothstep(-.014,.05,q.y);
  float base=bell(q.y*28.);
  float media=smoothstep(0.,.11,q.y)*(1.-smoothstep(lid-.02,lid+.02,q.y));
  vec3 water=mix(vec3(.142,.212,.257),vec3(.415,.52,.511),media);
  water+=vec3(.212,.243,.239)*smoothstep(0.,.817,vLoc.z);
  water+=vec3(.71,.648,.54)*(base+.8*slant);
  float rim=bell((vLoc.z-.704)*12.);
  vec4 reflection=field(q*2.9+grain0.rb*.017);
  water*=.914+.16*reflection.r;
  water+=vec3(.491,.527,.508)*rim*(.89*reflection.b+.23*reflection.g);
  vec3 c=mix(water,vec3(.914,.835,.742)*(.77+.15*grain0.b-.13*pit),bony);
  gl_FragColor=vec4(c,1.-smoothstep(.0,.32,open));
}`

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
  gl_FragColor=vec4(c,(.046+.064*rim+.292*glint+.058*glisten(n,v))*(.037+.963*vOpen)*(1.-.52*s));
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
  private seed: Mesh
  private seedCentre = new Vector2()
  private partitions: Mesh[] = []

  constructor(shared: Uniforms) {
    this.tex.magFilter = this.tex.minFilter = NearestFilter
    const uniforms = {
      ...shared,
      rail: { value: this.tex },
      open: this.open,
      unwound: this.unwound,
      seedCentre: { value: this.seedCentre },
    }
    this.floor = new Mesh(new PlaneGeometry(165, 165), material(uniforms, floorVertex, bed))
    this.seed = pea(uniforms)
    this.scene.add(this.floor, this.organ, this.seed)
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
    const housing = sweep(72, tunnel, shell, true)
    housing.material.depthWrite = true
    housing.renderOrder = -3
    const band = sweep(24, ribbonVertex, ribbon, true)
    band.material.depthWrite = true
    band.renderOrder = -1
    const upper = sweep(12, vestibular, partition, true)
    upper.renderOrder = 1
    this.partitions.push(upper)
    const cut = sweep(84, sectionVertex, section, true, 18, frame.replace('s=uv.x', 's=0.'))
    cut.renderOrder = 2
    this.partitions.push(cut)
    for (const sign of ['-1.', '1.']) {
      const edge = sweep(12, edgeVertex.replace('SIDE', sign), cord, true)
      edge.material.depthWrite = true
      edge.renderOrder = -2
    }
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

  pose(w: number, h: number, open: number, approach: number, delta: number, dive = 0, hz = 1000) {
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
    const z = mix(-0.77, twist, ease(open)),
      angle = mix(-0.6, -0.932, open)
    this.organ.rotation.set(angle, 0.41 * (1 - ease(open * 2.4)), z, 'ZXY')
    this.floor.rotation.z = z
    this.floor.position.z = -4.5 - 3.5 * open
    this.light.visible = open > 0.45
    this.core.visible = open < 0.98
    this.seed.visible = open < 0.2
    this.partitions[0].visible = open < 0.91
    this.partitions[1].visible = open < 0.32
    const exit = ease(open / 0.2)
    const compact = portrait ? ease((819 - h) / 184) : 0
    // Keep the two specimens on a diagonal on a narrow screen, at one common scale.
    this.seed.position.set(
      portrait ? -4.94 - 1.08 * compact : low ? -8.29 : -8.54,
      portrait ? -7.93 + 0.59 * compact : low ? -1.58 : -1.85,
      -2.4,
    )
    this.seed.position.y -= exit * 9
    this.seed.position.x -= exit * 5
    const height = this.span.y * 0.86 + this.span.z * 0.57 + 2.5,
      width = this.span.x + 2.1
    const tall = height * Math.cos(z) + width * Math.abs(Math.sin(z))
    const wide = width * Math.cos(z) + height * Math.abs(Math.sin(z))
    const fit = Math.max(tall / (portrait ? 0.621 : 0.89), wide / ((w / h) * (portrait ? 0.972 : 0.87)))
    const final = (LENGTH * Math.cos(twist)) / ((w / h) * extent)
    const room = mix(portrait ? 0.735 : low ? 0.785 : 0.711, 1, ease(open * 3))
    const clearance = portrait ? 0.119 * ease(open / 0.12) * (1 - ease((open - 0.18) / 0.24)) : 0
    const fitCoil = portrait
      ? Math.max(27.68 + compact * 1.81, (12.26 * h) / w)
      : Math.max(low ? 14.48 : 12.24, low ? (24.7 * h) / w : (18.64 * h) / w)
    const view = mix(fitCoil, mix(fit * (room + clearance), final, ease((open - 0.68) / 0.32)), ease(open / 0.29))
    cam.position.set(0, 0, ((view * 0.5) / Math.tan((cam.fov * Math.PI) / 360)) * (1 + 0.58 * (1 - approach)))
    const x = mix(
      portrait ? 0.667 : low ? 0.829 : 0.759,
      portrait ? 0.5 : mix(0.65, low ? 0.544 : 0.505, open),
      ease(open / 0.239),
    )
    this.seedCentre.copy(this.seed.position).multiplyScalar(cam.position.z / (cam.position.z - this.seed.position.z))
    const y = portrait
      ? mix(0.458 + 0.023 * compact, 0.557, ease(open / 0.295))
      : low
        ? mix(0.438, 0.525, open)
        : mix(0.453, 0.515, open)
    cam.setViewOffset(w, h, w * (0.5 - x), h * (0.5 - y), w, h)
    if (dive > 0) {
      const focus = new Vector3(place(hz) - LENGTH * 0.5, 0, 0).applyQuaternion(this.organ.quaternion)
      const t = ease(dive)
      cam.position.x = focus.x * t
      cam.position.y = focus.y * t
      cam.position.z *= 1 - 0.82 * t
    }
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
