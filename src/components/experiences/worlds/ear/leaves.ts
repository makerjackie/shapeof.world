import { DoubleSide, Group, Mesh, Vector3, type PerspectiveCamera } from 'three'
import { ease, TAU } from './model'
import { CONTACT, flight, RUSTLE, twilight } from './rustle'
import { grid, material, type Uniforms } from './surface'

// Petiole to apex is local +X. The blade cups along its central vein,
// twists and curls at the tip. Alternate teeth on the two margins.
function blade(seed: number) {
  return grid(232, 28, (s, t) => {
    const f = 2 * t - 1
    const side = Math.sign(f)
    const phase = 23.2 * s + 0.23 * side + 0.191 * Math.sin(29 * s + seed) + 0.226 * Math.sin(44 * s)
    const tooth = 2 * (phase - Math.floor(phase)) - 1
    const saw = 1 - Math.abs(tooth - 0.48) * (0.82 + 0.19 * Math.sin(130 * s + seed))
    const width =
      Math.pow(Math.sin(Math.PI * s), 0.73) *
      (0.244 - 0.074 * s + 0.024 * Math.sin(5.49 * s)) *
      (1 - 0.44 * ease((s - 0.706) / 0.265))
    const profile = 1 + side * (0.039 + 0.057 * Math.sin(12 * s + seed)) + 0.052 * saw * f ** 8
    const edge = width * f * profile
    const curl = Math.sin(Math.PI * s)
    const mid = 0.114 * curl - 0.023 * Math.sin(TAU * s)
    const twist = 0.218 * Math.sin(seed + 6.5 * s)
    const fold = edge * (twist + 0.333 * f) + curl * 0.016 * Math.sin(27 * s + seed + 4 * f) * f * f
    const ripple = 0.006 * Math.cos(51 * s + 2 * f) * Math.abs(edge)
    return new Vector3(s, edge + 0.021 * curl, mid + fold + ripple)
  })
}

function stalk(rooted: boolean) {
  return grid(
    36,
    10,
    (s, t) => {
      const x = (s - 1) * (rooted ? 3.6 : 0.237)
      const angle = t * TAU
      const r = (0.0051 - 0.0059 * x) * (1 + 0.46 * Math.exp(-((1 - s) ** 2) * 117))
      const y = 0.064 * x + (rooted ? 0.128 : -0.63) * x * x
      const z = (0.209 * x) / (1 + x * x)
      return new Vector3(x, y + r * Math.cos(angle), z - r * Math.sin(angle))
    },
    true,
  )
}

const vertex = /* glsl */ `
uniform float elapsed,attached;
varying vec3 vP;
varying vec2 vQ;
varying float vEdge;
void main(){
  vec3 p=position;
  float s=max(p.x,0.);
  float flex=sin(3.141593*s);
  vQ=vec2(p.x,p.y-.021*flex);
  vEdge=abs(uv.y*2.-1.);
  // Keep both attachment points fixed while a ripple runs along the midrib.
  float wave=elapsed*6.19-s*4.;
  p.z+=flex*(.044*sin(wave)+.173*vQ.y*cos(wave*1.6))*(1.-.59*attached);
  vP=(modelViewMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*vec4(vP,1.);
}`
const skin = /* glsl */ `
uniform float elapsed,attached,fade;
varying vec3 vP;
varying vec2 vQ;
varying float vEdge;
void main(){
  float u=vQ.x;
  float y=abs(vQ.y);
  vec2 q=vQ+vec2(3.2,1.7)*attached;
  vec4 large=field(q*5.83);
  vec4 colour=field(q*14.32+.68*large.rg);
  vec4 cell=field(q*41.4+.65*colour.rg);
  vec4 grain0=field(q*116.5+.43*cell.br);
  vec4 pits=field(q*291.+grain0.gr);
  float aa=clamp(.66*length(fwidth(vQ)),.0004,.023);
  float mid=bell(y/(.0056*(1.-.874*u)+aa));
  // Paired curving lateral veins emerge from the midrib, then fork
  // and disappear into a finer net near the toothed edge.
  float x=u-y*(.741+.426*u+.97*y)+.0039*(cell.a-.5);
  float side=step(0.,vQ.y);
  float vein=8.39*x+2.43*x*x+.183*sin(8.*x+side*1.6)+.337*side;
  float along=abs(fract(vein+.5)-.5);
  float line=bell(along/(.025+.54*aa*10.))*(1.-.679*vEdge)*smoothstep(.01,.096,u);
  float branch=bell((abs(fract(3.*vein-.91*y+cell.b*.284)-.5))/.077)*.468;
  float lace=bell((colour.a*.19+.52*cell.r+.29*grain0.r-.495)*21.);
  float veinlets=(.51*branch+.24*lace)*(1.-smoothstep(.004,.013,aa));
  float spot=smoothstep(.826,.968,.57*cell.g+.28*grain0.a+.15*colour.r);
  float skin=.0012*cell.r+.00048*grain0.a+.00017*pits.a+.0012*line+.00062*veinlets+.0026*mid;
  vec3 face=normalize(cross(dFdx(vP),dFdy(vP)));
  vec3 n=bump(vP,face,skin*length(dFdx(vP))/max(aa,.001));
  vec3 V=normalize(-vP),L=normalize(vec3(.55,.76,-.42));
  float diffuse=clamp(.65+.39*dot(n,L),.17,1.);
  float through=pow(max(.0,dot(n,-L)),1.39);
  float thin=pow(1.-clamp(dot(V,n),.0,1.),2.);
  float age=.394*large.b+.195*colour.b+.167*cell.a+.12*grain0.a+.28*vEdge;
  vec3 fall=mix(vec3(.513,.412,.077),vec3(.936,.544,.109),smoothstep(.32,.663,age));
  fall=mix(fall,vec3(.52,.194,.046),smoothstep(.706,.995,age));
  vec3 summer=mix(vec3(.194,.245,.071),vec3(.556,.578,.202),age);
  vec3 c=mix(fall,summer,attached);
  c=mix(c,vec3(.973,.769,.337),mid*.913+line*.638+veinlets*.38);
  c*=.73+.176*colour.g+.147*grain0.a+.117*pits.g-.6*spot;
  c*=1.-.153*bell((y-.008)/(.0039+aa))-.087*bell((along-.048)/.019);
  c*=diffuse+.714*through+.307*thin;
  c+=vec3(.49,.373,.121)*through*(.637+.25*colour.r)*(1.-attached*.38);
  float margin=smoothstep(.948,1.,vEdge);
  c+=vec3(.571,.434,.184)*margin*(.26+.54*through)*(.52+.46*grain0.r);
  float wet=pow(max(dot(n,normalize(V+L)),0.),29.);
  c+=vec3(.938,.764,.497)*wet*(.172+.225*colour.b);
  c*=mix(1.,.318+.569*smoothstep(.03,.98,u),attached);
  float shadow=bell((elapsed-1.952)/.343)*attached*smoothstep(.3,.91,u);
  gl_FragColor=vec4(c*(1.-.54*shadow),fade);
}`
const bark = /* glsl */ `
uniform float attached,fade;
varying vec2 vQ;
varying vec3 vP;
void main(){
  vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
  float key=.62+.47*dot(n,normalize(vec3(.37,.798,.114)));
  float raw=field(vQ*vec2(51.,316.)).g;
  vec3 c=mix(vec3(.489,.258,.116),vec3(.84,.569,.244),raw);
  gl_FragColor=vec4(c*key*(1.-.649*attached),fade);
}`

function leaf(shared: Uniforms, rooted: boolean) {
  const group = new Group()
  const u = { ...shared, attached: { value: rooted ? 1 : 0 } }
  const options = { side: DoubleSide, transparent: true, forceSinglePass: true } as const
  group.add(
    new Mesh(blade(rooted ? 4.8 : 1.3), material(u, vertex, skin, options)),
    new Mesh(stalk(rooted), material(u, vertex, bark, options)),
  )
  return group
}

export class Leaves {
  readonly group = new Group()
  private elapsed = { value: 0 }
  private fade = { value: 0 }
  private loose: Group
  private branch: Group
  private start: number | null = null
  private age = 0
  private darkness = 0
  private before = 0
  private axis = new Vector3()
  constructor(shared: Uniforms) {
    const u = { ...shared, elapsed: this.elapsed, fade: this.fade }
    this.loose = leaf(u, false)
    this.branch = leaf(u, true)
    this.group.add(this.loose, this.branch)
    this.group.visible = false
  }
  play(at: number) {
    this.before = this.darkness
    this.start = at
    this.age = 0
  }
  get moving() {
    return this.start !== null && this.age < RUSTLE
  }
  reset() {
    this.before = this.darkness = 0
    this.start = null
    this.group.visible = false
  }
  pose(cam: PerspectiveCamera, time: number, ratio: number, x: number, y: number, distance: number, calm: boolean) {
    this.age = this.start === null ? 0 : Math.max(0, (time - this.start) * 0.001)
    const t = calm ? CONTACT : this.age
    this.elapsed.value = t
    this.fade.value = ease(t / 0.52) * (1 - ease((t - 2.36) / 0.93))
    this.group.visible = this.fade.value > 0
    if (this.group.visible) {
      const z = distance * 0.603
      const h = 2 * z * Math.tan((cam.fov * Math.PI) / 360)
      this.group.quaternion.copy(cam.quaternion)
      this.group.position
        .copy(cam.position)
        .add(this.axis.set((0.5 - x) * h * ratio, (y - 0.5) * h, -z).applyQuaternion(cam.quaternion))
      this.group.scale.setScalar(h)
      const a = flight(t, ratio)
      this.loose.position.copy(a.root)
      this.loose.rotation.copy(a.rotation)
      this.loose.scale.setScalar(a.span)
      this.branch.position.copy(a.stem)
      this.branch.rotation.copy(a.attached)
      this.branch.scale.setScalar(a.scale)
    }
    this.darkness = calm ? 0.61 : twilight(t) + this.before * (1 - ease(t / 0.84)) * (1 - twilight(t))
    return this.darkness
  }
}
