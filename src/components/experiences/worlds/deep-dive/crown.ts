import * as T from 'three'
import { ease, EXTINCTION, FLOOD_AXIS, SOURCE_X, SOURCE_Y, SOURCE_Z } from './model'
import type { Uniforms } from './water'

// Atolla wyvillei. One bell radius is 6 cm. Angles run around the oral–aboral axis.
// The two notches per tentacle divide the margin into 44 separate, rippled lappets.
const TAU = 2*Math.PI, ARMS = 22, RADIUS = .06
const { sin, cos, exp } = Math
function bell(r: number, a: number) {
  const fringe = ease(.66,1,r)
  const fold = cos(2*ARMS*a+.38*sin(5*a)+.22*sin(11*a))
  const radius = r*(1 + .023*sin(3*a+.47) + .014*sin(9*a) + .022*cos(2*a) + fringe*(.022*fold-.022))
  const groove = .095*exp(-(((r-.655)/.036)**2))
  const height = .54*Math.sqrt(Math.max(0,1-(r/1.03)**2)) - .071*r*r - groove
    + .023*cos(ARMS*a+r)*sin(Math.PI*r)**2 + .025*fold*ease(.62,.86,r) - .163*fringe
    + .029*sin(6*a)*r*r + .061*sin(3*a)*r
  return new T.Vector3(radius*cos(a),radius*sin(a),height)
}

function anatomy() {
  let state = 34872
  const random = () => { state = (Math.imul(1664525,state) + 1013904223) | 0; return (state >>> 0) / 4294967296 }
  const pos: number[] = [], ix: number[] = [], organ: number[] = []
  const spots: number[] = [], speck: number[] = []
  const point = (p: T.Vector3, strength: number, width: number) => {
    spots.push(p.x,p.y,p.z)
    speck.push(strength, width, random())
  }
  const body = (g: T.BufferGeometry, kind: number) => {
    const p = g.getAttribute('position'), start = pos.length/3
    for (let i=0;i<p.count;i++) {
      pos.push(p.getX(i),p.getY(i),p.getZ(i))
      organ.push(kind)
    }
    if (g.index) for (const index of g.index.array) ix.push(start+index)
    g.dispose()
  }
  const across = ARMS * 18, rings = 64
  for (let j=0;j<=rings;j++) {
    const r = j / rings
    for (let k=0;k<across;k++) {
      const a = k/across*TAU
      const p = bell(r,a)
      pos.push(p.x,p.y,p.z)
      organ.push(0)
      const i = j*across+k, next = j*across + (k+1)%across
      if (j > 0) ix.push(i-across, i, next, i-across, next, next-across)
    }
  }
  // Paired radial canals, small clusters of photocytes and scattered glints in the crown.
  for (let k=0;k<ARMS*2;k++) {
    const a = k*TAU/(ARMS*2), intensity = .16+random()*.84
    const points = []
    for (let j=0;j<=15;j++) {
      const r = .421+.504*j/15
      const q = bell(r,a+.021*sin(8*r+3*a))
      q.z -= .021
      points.push(q)
    }
    body(new T.TubeGeometry(new T.CatmullRomCurve3(points), 15, .004+random()*.004, 5), 2)
    for (let v=0;v<85;v++) {
      const side = k%2 ? -1 : 1
      const t = random(), r = .682+.312*t
      const theta = a+side*(.007+.055*t)+.031*sin(3*a+4*t)+(random()-.5)*.076
      const p = bell(r,theta)
      p.z += (random()-.48)*.087
      point(p, intensity*(.25+random()**2)*(.34+t), .008+random()**2*.041)
    }
    for (let j=0;j<18;j++) {
      const p = bell(.631+random()*.042,a+.026*sin(j*.23))
      point(p, .11+random()**3, .009+.025*random())
    }
  }

  // The eight folded sacs show through the transparent central disc.
  for (let i=0;i<8;i++) {
    const a = i*TAU/8+.087
    const loop = Array.from({length:21},(_,j) => {
      const angle = a+.218*cos(j*TAU/20)+.043*sin(j*TAU/10+i)
      const p = bell(.38+.089*sin(j*TAU/20+.38*i),angle)
      p.z -= .071
      return p
    })
    body(new T.TubeGeometry(new T.CatmullRomCurve3(loop), 24, .049, 8), 3)
  }
  for (let j=0;j<330;j++) {
    const a = random()*TAU, r = .59*Math.sqrt(random())
    point(bell(r,a),.096+random()**3*.51,.006+random()*.028)
  }

  // Tapered, independent arms. One conspicuously longer tentacle trails behind the other 21.
  for (let i=0;i<ARMS;i++) {
    const a = i*TAU/ARMS, long = i === 12, length = .48 + .88*random()
    let knots = [bell(.938,a)]
    if (long) {
      knots = knots.concat([
        [-1.09,-.5,-.53],[-.935,-.83,-.92],[-1.13,-1.03,-1.31],
        [-1.58,-.92,-1.51],[-2.19,-.68,-1.38],[-2.66,-.71,-1.08],
        [-2.81,-.82,-.84],[-2.71,-.88,-.79],[-2.6,-.9,-.83],
      ].map(p => new T.Vector3(...p)))
    } else {
      const curl = (random()-.5)*1.31, lean = (random()-.41)*.91
      for (let j=1;j<=9;j++) {
        const t = j/9, bend = a+curl*t*t+.113*sin(8*t+i*12.4)*t
        const r = .939+lean*t-.185*t*t+.103*sin(t*6.2+i*.87)*t
        knots.push(new T.Vector3(r*cos(bend)-t*t*.2, r*sin(bend)-t*t*.18, -.077-length*t+.073*cos(t*7+i)))
      }
    }
    const curve = new T.CatmullRomCurve3(knots), seg = long ? 148 : 32
    const g = new T.TubeGeometry(curve,seg,.024,6)
    const attr = g.getAttribute('position'), vertex = new T.Vector3()
    for (let k=0;k<=seg;k++) {
      const t = k/seg, p = curve.getPointAt(t)
      const r = (.096+.89*(1-t)**1.31) * (1 + .163*sin(t*(long?210:64)+i))
      for (let v=0;v<=6;v++) {
        const j = k*7+v
        vertex.fromBufferAttribute(attr,j).sub(p).multiplyScalar(r).add(p)
        attr.setXYZ(j,vertex.x,vertex.y,vertex.z)
      }
    }
    body(g, long ? 4 : 1)
  }
  const tissue = new T.BufferGeometry().setIndex(ix)
  tissue.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  tissue.setAttribute('organ',new T.Float32BufferAttribute(organ,1))
  tissue.computeVertexNormals()
  const cells = new T.BufferGeometry()
  cells.setAttribute('position',new T.Float32BufferAttribute(spots,3))
  cells.setAttribute('speck',new T.Float32BufferAttribute(speck,3))
  return { tissue, cells }
}

const motion = /* glsl */`
uniform float uTime, uLamp, uEncounter;
uniform vec2 uFrame;
const float PI = 3.14159265;
vec3 swim(vec3 p) {
  float r = length(p.xy);
  float t = uTime*2.12 - .943*r;
  float stroke = sin(t)+.19*sin(2.*t);
  float skirt = smoothstep(.41,1.,r);
  float below = max(0., -p.z-.11);
  p.xy *= 1.+skirt*stroke*.052;
  p.z += .081*skirt*stroke;
  p.x += sin(1.21*uTime-3.5*below+1.71*p.y)*.093*below;
  p.y += cos(.93*uTime-2.2*below+p.x)*.093*below;
  return p;
}
// A propagating alarm display, with a dimmer trail behind each bright wave.
float alarm(vec3 p) {
  float a = atan(p.y,p.x);
  float t = uTime*2.89-.89*length(p.xy);
  float flash = .5+.5*cos(a*2.-t);
  float flicker = .5+.5*sin(a*3.+t*.513);
  return .21+1.21*pow(flash,2.3)+.34*flicker;
}
`
const tissueVertex = motion + /* glsl */`
attribute float organ;
varying vec3 vP, vN, vEye, vIncoming;
varying float vKind;
void main() {
  vP = position; vKind = organ;
  vec4 world = modelMatrix*vec4(swim(position),1.);
  vec4 view = viewMatrix*world;
  vEye = normalize(-view.xyz);
  const vec3 source = vec3(${SOURCE_X}, ${SOURCE_Y}, ${SOURCE_Z});
  vec3 q = world.xyz - source;
  float d = length(q);
  float angle = dot(q/d,normalize(vec3(${FLOOD_AXIS.join(',')})));
  float flux = 10.8*smoothstep(.899,.995,angle)*max(.0,angle)*max(.0,angle)/(.24 + d*d);
  vIncoming = uLamp * flux * exp(-d*vec3(${EXTINCTION.join(',')}));
  vN = normalMatrix * normal;
  gl_Position = projectionMatrix*view;
}`
const tissueFragment = motion + /* glsl */`
varying vec3 vP, vN, vEye, vIncoming;
varying float vKind;
uniform sampler2D uNoise;
void main() {
  vec3 n = normalize(vN);
  float rim = pow(max(0.,1.-abs(dot(n, normalize(vEye)))),1.73);
  float r = length(vP.xy);
  float phi = atan(vP.y,vP.x);
  float grain = texture2D(uNoise,vP.xy*1.18+vP.z*.137).r;
  float rib = pow(.5+.5*cos(phi*44.+.61*sin(phi*5.)+r),3.);
  float blue = alarm(vP);
  float outer = smoothstep(.51,.81,r);
  float edge = smoothstep(.57,.69,r)*(1.-smoothstep(.70,.762,r));
  float tentacle = step(.48,vKind)*(1.-step(1.55,vKind))+step(3.5,vKind);
  float canal = step(1.5,vKind)*(1.-step(2.5,vKind));
  float sac = step(2.5,vKind)*(1.-step(3.5,vKind));
  float shine = pow(abs(dot(n,normalize(vec3(.63,-.47,.82)))),19.);
  float pore = texture2D(uNoise, vec2(phi*3.,r*2.2)*.142).g;
  float fold = .5+.5*cos(22.*phi+1.4*r-3.*vP.z+sin(2.4*phi));
  float axial = (1.-smoothstep(.0,.45,r));
  float marrow = mix(.41,1.,pore);
  float light = clamp(.43+.27*n.y-.24*n.x,0.,1.);
  float flash = (.058+rim*.225+outer*(.008+rib*.21)+.117*edge+.22*shine)*(1.-.47*axial);
  flash *= 1.-.84*canal-.39*sac;
  flash += .07*pow(fold,2.)*marrow;
  flash *= (.39+grain*.59+.32*pore)*(.3+.77*blue);
  flash = mix(flash, (.126+rim*.22+shine*.17)*(.63+blue*.36)*exp(vP.z*.47),tentacle);
  vec3 c = vec3(.13,.54,1.)*flash;
  c += vec3(.33,.563,.71)*shine*rim*.63;
  // Weak grazing white light on the side facing the vehicle. Red is otherwise hidden.
  vec3 red = sqrt(vIncoming * 8.) * (1.-smoothstep(-.69,.69,vP.x)) * (.67+.39*grain)*(1.-.58*tentacle-.41*canal);
  c += vec3(.86,.073,.023)*red*(light+.12*outer+.13*rim+.29*sac+.14*fold);
  c += vec3(.73,.74,.81)*red*shine*.19;
  float a = .62+.14*rim+.12*outer + .12*tentacle - .31*canal - .24*sac;
  gl_FragColor = vec4(c, min(a,.92)*uEncounter);
}`
const cellVertex = motion + /* glsl */`
attribute vec3 speck;
varying vec3 vGlow;
void main() {
  vec4 v = modelViewMatrix * vec4(swim(position),1.);
  gl_Position = projectionMatrix*v;
  float size = .071 * speck.y * uFrame.y * projectionMatrix[1][1] / (-v.z*.78);
  gl_PointSize = max(1.,size);
  float pulse = alarm(position) * (.82+.18*sin(4.75*uTime+speck.z*128.));
  float intensity = speck.x*pulse*1.14;
  vGlow = uEncounter * intensity * mix(vec3(.019,.364,1.),vec3(.395,.862,1.),speck.z);
}`
const cellFragment = /* glsl */`
varying vec3 vGlow;
void main() {
  vec2 p = gl_PointCoord*2.-1.;
  float r2 = dot(p,p);
  float glow = exp(-r2*29.) + .236*exp(-r2*4.8);
  gl_FragColor = vec4(vGlow,glow);
}`

export class Crown {
  private u
  readonly body = new T.Group()
  constructor(u: Uniforms) {
    this.u = { ...u, uEncounter: { value: 0 } }
    const { tissue, cells } = anatomy()
    const sheet = new T.Mesh(tissue,new T.ShaderMaterial({
      uniforms:this.u, vertexShader:tissueVertex, fragmentShader:tissueFragment, transparent:true, depthWrite:false, side:T.DoubleSide,
    }))
    const light = new T.Points(cells,new T.ShaderMaterial({
      uniforms:this.u, vertexShader:cellVertex, fragmentShader:cellFragment, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    }))
    sheet.renderOrder = 3; light.renderOrder = 4
    this.body.add(sheet,light)
    this.body.scale.setScalar(RADIUS)
  }
  update(camera: T.PerspectiveCamera, depth: number, tall: boolean) {
    const progress = ease(500,980,depth), time = this.u.uTime.value
    this.u.uEncounter.value = ease(500,583,depth)
    this.body.visible = this.u.uEncounter.value > 0
    if (!this.body.visible) return
    // A close pass at the port, in front of the much larger submersible.
    const x = (tall ? .614 : .73) - .067*progress + .008*sin(.47*time)
    const y = (tall ? .659 : .619) - .152*progress + .009*sin(.78*time)
    const size = (tall ? camera.aspect*.769 : .534)*(.49+.51*progress)
    const dist = RADIUS/(Math.tan(camera.fov*Math.PI/360)*size)
    const port = this.body.position.set(2*x-1,1-2*y,.01).unproject(camera)
    const viewZ = -port.clone().applyMatrix4(camera.matrixWorldInverse).z
    port.sub(camera.position).multiplyScalar(dist/viewZ).add(camera.position)
    const pose = new T.Quaternion().setFromEuler(new T.Euler(-1.244+.178*progress+.065*sin(time*.815),.16+.128*sin(.37*time),-.315+.082*sin(.55*time),'ZXY'))
    this.body.quaternion.copy(camera.quaternion).multiply(pose)
  }
}
