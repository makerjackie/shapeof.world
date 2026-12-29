import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Points, Vector3 } from 'three'
import { TAU } from './model'
import { DRUM_RX, DRUM_RY, FOOT_RX, FOOT_RY, HANDLE, PLATE, REFLECTED } from './middle-model'
import { grid, material, random, type Uniforms } from './surface'

// Aperture to the vestibule, its fluid, and the effective (projected) areas.
// Both ellipses have the textbook areas, independent of the view.
export const windowPoint = (r: number, angle: number, z: number) =>
  new Vector3(PLATE.x + FOOT_RX * r * Math.cos(angle), PLATE.y + FOOT_RY * r * Math.sin(angle), PLATE.z + z)
const vertex = /* glsl */ `
 varying vec3 p;
 varying vec2 st;
 uniform vec3 foot,motion;
 uniform float drive, fitted, transfer;
 void main(){
  p=position;
  st=uv;
  #ifdef DISC
    p+=motion*(1.-pow(uv.x,1.35));
  #else
    float fall=exp(-uv.x*3.2);
    p.z+=(foot.z+${-PLATE.z})*fall;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }
`
const membrane = /* glsl */ `
 varying vec3 p;
 varying vec2 st;
 uniform float transfer,drive,fitted;
 void main(){
   vec3 n=normalize(cross(dFdx(p),dFdy(p))),v=normalize(cameraPosition-p);
   vec4 f=field(p.xy*.79);
   vec4 g=field(p.xy*4.1+f.ba*.19);
   float lip=bell((st.x-.969+.005*g.g)*33.);
   float wrinkle=field(st*vec2(18.,26.)).r;
   float spec=pow(max(0.,dot(n,normalize(v+vec3(-.76,.37,.47)))),96.);
   vec3 pearl=mix(vec3(.419,.392,.437),vec3(.931,.826,.737),.74*f.b+.19*g.r);
   pearl+=vec3(.491,.369,.208)*lip;
   pearl+=vec3(1.,.996,.984)*spec*(.3+.13*wrinkle);
   float force=.27+.6*max(.0,drive);
   pearl+=vec3(.616,.29,.063)*(force+.27*lip);
   gl_FragColor=vec4(pearl,(.36+.47*lip+.16*f.a+.29*spec)*transfer*fitted);
 }`
const vestibule = /* glsl */ `
 varying vec3 p;
 varying vec2 st;
 uniform float transfer,drive,fitted,pulse;
 void main(){
   vec3 n=normalize(cross(dFdx(p),dFdy(p))),v=normalize(cameraPosition-p);
   vec4 f=field(p.xy*1.23+.29*p.z);
   vec4 g=field(p.xy*5.57+.92*p.z);
   vec3 wet=bump(p,n,.026*f.b+.006*g.a);
   float deep=st.x;
   float r=pow(max(0.,dot(wet,normalize(v+vec3(.15,.81,.54)))),52.);
   float rim=pow(1.-clamp(dot(n,v),0.,1.),2.);
   float front=pulse-6.95*deep;
   float motion=fitted*transfer;
   float ripple=pow(.5+.5*cos(6.283185*front+f.a*.64),6.)*exp(-deep*1.56)*motion;
   vec3 c=mix(vec3(.132,.262,.281),vec3(.491,.737,.753),.68*f.r+.21*g.r);
   c*=.6+.47*rim;
   c+=vec3(.614,.873,.886)*ripple;
   c+=vec3(.707,.742,.718)*(.28*rim+.74*r);
   float alpha=(.357+.31*r+.25*rim+.439*ripple)*transfer*(1.-smoothstep(.213,.755,deep));
   gl_FragColor=vec4(c,alpha);
 }`
const surface = /* glsl */ `
 varying vec3 p;
 varying vec2 st;
 uniform float drive,transfer,pulse,fitted;
 void main(){
   vec4 f=field(4.2*p.xy);
   float edge=bell((st.x-.938)*18.);
   vec3 water=mix(vec3(.23,.471,.526),vec3(.76,.902,.919),f.a*.52+.32*edge);
   vec3 c=mix(water,vec3(.949,.688,.33)*(.74+.29*edge),fitted);
   gl_FragColor=vec4(c,.81+.19*edge);
 }`
const airVertex = /* glsl */ `
  uniform float pulse,transfer,fitted,drive,screen;
  uniform vec3 foot,motion;
  varying float light,reflected;
  attribute vec2 seeds;
  void main(){
    float spread=seeds.x*.042;
    float echo=fract(pulse*.81+spread);
    float push=fract(pulse*.65+spread+floor(seeds.y*3.)/3.);
    float u=mix(echo,push,fitted);
    float near=1.-abs(2.*u-1.);
    float radius=position.x,a=position.y;
    vec2 disk=vec2(cos(a),sin(a))*radius;
    vec3 end=foot+vec3(disk*vec2(${FOOT_RX},${FOOT_RY}),.12);
    vec3 start=vec3(${HANDLE.x},${HANDLE.y},${HANDLE.z})+
         vec3(disk*vec2(${DRUM_RX},${DRUM_RY}),.41+1.25*radius+.91*disk.y-.3*disk.x)
         +vec3(0.,.26,0.)+motion*(1.-pow(radius,1.35));
    float con=clamp(u*1.93,0.,1.);
    vec3 focused=mix(start,end,con);
    // The bright markers show where the load is collected. The return path
    // illustrates the reflected wavefront, not motion of individual molecules.
    vec3 wave=end+vec3(disk*2.08+vec2(.19,-.1),8.16)*(1.-near);
    vec3 p=mix(wave,focused,fitted);
    vec4 mv=viewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(screen*(.072+seeds.y*.096)/max(.1,-mv.z),1.,11.);
    reflected=(1.-fitted)*step(.5,u);
    float contact=(.27+.731*(1.-con))*(1.-smoothstep(.46,.531,u))*smoothstep(0.,.044,u);
    float arrival=.847*smoothstep(0.,.105,near)*mix(1.,${REFLECTED},reflected);
    light=transfer*mix(arrival,contact,fitted)*(.43+.59*seeds.y);
  }`
function force(uniforms: Uniforms) {
  const g = new BufferGeometry(),
    dice = random(24)
  const xyz: number[] = [],
    seeds: number[] = []
  for (let i = 0; i < 2184; i++) {
    xyz.push(Math.sqrt(dice()), i * 2.39996, 0)
    seeds.push(dice(), dice())
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3))
  g.setAttribute('seeds', new BufferAttribute(new Float32Array(seeds), 2))
  const markers = new Points(
    g,
    material(
      uniforms,
      airVertex,
      /* glsl */ `
 varying float light,reflected;
 void main(){
   float z=length(gl_PointCoord-.5);
   vec3 c=mix(vec3(1.,.608,.196),vec3(1.,.879,.664),reflected);
   gl_FragColor=vec4(c,light*(.98*bell(z*4.)+.34*bell(z*2.6)));
 }`,
      { transparent: true, depthWrite: false, blending: AdditiveBlending },
    ),
  )
  markers.renderOrder = 9
  markers.frustumCulled = false
  return markers
}

export function coupling(uniforms: Uniforms) {
  const group = new Group()
  const clear = { side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true }
  const rows = 74,
    sides = 94
  const space = grid(
    rows,
    sides,
    (s, t) => {
      const a = TAU * t
      const swell =
        1 + (1 - Math.exp(-s * 11.6)) * (2.75 + 0.27 * Math.cos(3 * a)) + s * 0.65 * Math.sin(s * 12 + 2 * a)
      const p = windowPoint(swell, a, -s * 24.38)
      p.y += 0.51 * Math.sin(s * 14) + s * 4.13
      return p
    },
    true,
  )
  // The far end is fully transparent beyond the last ripple.
  space.setDrawRange(0, Math.ceil(rows * 0.755) * sides * 6)
  const chamber = new Mesh(space, material(uniforms, vertex, vestibule, clear))
  const disk = grid(
    48,
    108,
    (s, t) =>
      new Vector3(
        HANDLE.x + DRUM_RX * s * Math.cos(t * TAU),
        HANDLE.y + DRUM_RY * s * Math.sin(t * TAU) + 0.26,
        HANDLE.z + 0.41 + 1.25 * s + 0.91 * s * Math.sin(t * TAU) - 0.3 * s * Math.cos(t * TAU),
      ),
    true,
  )
  const drum = new Mesh(disk, material(uniforms, '#define DISC\n' + vertex, membrane, clear))
  const liquid = new Mesh(
    grid(21, 72, (s, t) => windowPoint(s * 1.216, t * TAU, -0.088), true),
    material(uniforms, vertex, surface, clear),
  )
  chamber.renderOrder = -3
  liquid.renderOrder = -2
  drum.renderOrder = 4
  const markers = force(uniforms)
  group.add(chamber, liquid, drum, markers)
  return { group, chamber, drum, markers }
}
