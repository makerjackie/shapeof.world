/** Round, vented canopies with two-stage inflation, full-length risers,
 * gathered skirts and radial gores. Every line end follows the same cloth
 * profile. Diameters are nominal cloth sizes, projected radii are smaller. */
import * as T from 'three'
import { DROGUE, MAINS, REEF, SPLASH } from './arrival'
import { clamp, ease, mix, vec } from './math'
import { UNCOVER } from './reentry'

const TAU = 2 * Math.PI
const up = vec(0, 1, 0)
type Kind = 'drogue' | 'main' | 'lid' | 'pilot'

export function chuteAt(kind: Kind, get: number, index: number) {
  const main = kind === 'main', small = kind === 'drogue', lid = kind === 'lid'
  const start = lid ? UNCOVER + .11 : small ? DROGUE : main ? MAINS + .31 : MAINS
  const age = get - start - index * (main ? .067 : .026)
  const exit = lid ? DROGUE + 3 : small ? MAINS : main ? SPLASH : MAINS + 1.13
  const away = Math.max(0, get - exit)
  const life = main ? 3.6 : small ? 2.67 : 1.21
  const length = ease(0, main ? 1.26 : small ? .62 : .29, age)
  const fill = ease(main ? .87 : .12, main ? 1.85 : small ? 1.41 : .55, age)
  const reef = main ? ease(MAINS + REEF, MAINS + REEF + 3.8, get - .08 * index)
    : small ? ease(1.86, 3.52, age) : 1
  const width = fill * (main ? mix(.305, 1, reef) : small ? mix(.68, 1, reef) : 1)
  const open = width * ease(life, 0, away)
  const nominal = main ? 25.3 : small ? 5.03 : lid ? 2.19 : 3.35
  const span = nominal * .424
  const line = main ? 48.2 : small ? 15.9 : lid ? 3.45 : 8.3
  return {
    visible: age > 0 && away < life,
    away, reef, open, span,
    radius: span * (.014 + .99 * open),
    length: line * length * (1 - .07 * reef * fill) * (1 - .67 * ease(0, life, away)),
    reach: span * length * (1.34 - open * .44),
  }
}

function canopyGrid(gores: number) {
  const rows = 13, cols = gores * 5
  const uv = new Float32Array((rows + 1) * (cols + 1) * 3)
  const indices = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const a = i * (cols + 1) + j
    uv[a * 3] = j / cols
    uv[a * 3 + 1] = i / rows
    if (i < rows && j < cols) indices.push(a, a + 1, a + cols + 1, a + cols + 1, a + 1, a + cols + 2)
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.BufferAttribute(uv, 3))
  shape.setIndex(indices)
  return shape
}

function ripstop(main: boolean, gores: number, index: number) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uRadius: { value: 0 }, uReach: { value: 0 }, uReef: { value: 0 },
      uGores: { value: gores }, uSun: { value: vec() }, uMain: { value: main ? 1 : 0 },
      uTurn: { value: index * 1.71 },
    },
    vertexShader: /* glsl */`
uniform float uRadius,uReach,uTime,uReef,uGores,uTurn;
varying vec2 vPanel;
varying vec3 vP;
void main(){
  float a = 6.2831853*position.x, s = position.y;
  float phi = mix(.094,1.693,s);
  float hem = cos(a*uGores);
  float sway = sin(a*3.+uTime*1.39+uTurn)+.65*sin(a*6.-uTime*2.41-uTurn);
  float gather = (1.-uReef) * sin(3.141593*s);
  float radius = uRadius * (sin(phi) + .43*gather);
  float bulge = smoothstep(.05,.57,s) * (1.-smoothstep(.85,1.,s));
  radius *= 1.+(.018*sway-.018*hem)*bulge;
  float y = uReach*((cos(phi)+.1219)*.9-.016*hem*(1.-s)+.016*sway*sin(3.141593*s));
  vec3 p = vec3(sin(a)*radius,y,cos(a)*radius);
  vP = (modelMatrix*vec4(p,1.)).xyz;
  vPanel = position.xy;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
}`,
    fragmentShader: /* glsl */`
varying vec2 vPanel;
varying vec3 vP;
uniform float uMain,uGores,uTurn;
uniform vec3 uSun;
void main(){
  vec3 n = normalize(cross(dFdx(vP),dFdy(vP)));
  float across = vPanel.x*uGores;
  float radial = vPanel.y;
  float pixel = clamp(fwidth(across),.007,.28);
  float edge = min(fract(across),1.-fract(across));
  float seam = 1.-smoothstep(.006,.019+pixel*.59,edge);
  float cut = fract(radial*21.);
  float ribbon = 1.-smoothstep(.028,.087+fwidth(radial)*8.,min(cut,1.-cut));
  float safety = 1.-smoothstep(.002,.03,min(radial,1.-radial));
  float red = step(0.,sin((vPanel.x*4.+.125)*6.2831853));
  if(uMain<.5)red = step(0.,sin(vPanel.x*12.56637));
  vec3 paper = mix(vec3(.75,.734,.716),vec3(.95,.085,.014),red);
  paper *= 1.-.21*seam-.093*ribbon;
  paper = mix(paper,vec3(.32,.141,.081),.66*safety);
  float sunny = dot(n,normalize(uSun+vec3(0.,.52,0.)));
  float sky = .5+.5*n.y;
  float bright = .24+sky*.67+.46*max(0.,sunny)+.12*max(0.,-sunny);
  float tilt = .85+.16*abs(dot(normalize(cameraPosition-vP),n));
  vec3 light = mix(vec3(.64,.76,1.04),vec3(1.21,.91,.72),.48+sunny*.42);
  vec3 c = paper*bright*light*tilt;
  c *= .936+.068*sin(floor(across)*2.35+uTurn)+.044*cos(across*6.28318);
  gl_FragColor = vec4(c,1.);
}`,
  })
}

class Canopy {
  readonly root = new T.Group()
  private lines: T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  private cloth: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private riser: T.Mesh<T.CylinderGeometry, T.MeshStandardMaterial>
  private count: number
  constructor(readonly kind: Kind, readonly index: number) {
    const main = kind === 'main', count = this.count = main ? 40 : 16
    const shape = new T.BufferGeometry()
    shape.setAttribute('position', new T.BufferAttribute(new Float32Array((count + 1) * 6), 3))
    this.lines = new T.LineSegments(shape, new T.LineBasicMaterial({ color: 0x4a4540, opacity: main ? .32 : .44, transparent: true, depthWrite: false }))
    this.lines.frustumCulled = false
    this.cloth = new T.Mesh(canopyGrid(count), ripstop(main, count, index))
    this.cloth.frustumCulled = false
    const thick = main ? .042 : .022
    this.riser = new T.Mesh(new T.CylinderGeometry(thick * .71, thick, 1, 5), new T.MeshStandardMaterial({ color: 0x868278 }))
    this.root.add(this.lines, this.riser, this.cloth)
  }
  frame(get: number, time: number, sun: T.Vector3, attach: T.Vector3, calm: boolean) {
    const { kind, index, root } = this
    const q = chuteAt(kind, get, index)
    root.visible = q.visible
    if (!root.visible) return
    const main = kind === 'main', small = kind === 'drogue', lid = kind === 'lid'
    const spread = small ? .245 : lid ? 0 : .197 + .132 * q.reef
    const angle = small ? .77 + index * Math.PI : -.765 + index * TAU / 3
    const swing = calm ? 0 : Math.sin(time * 1.42 + .21 * index) * .033
    const dir = vec(Math.sin(angle) * spread - .084 + swing, 1, Math.cos(angle) * spread - .021 + .53 * swing).normalize()
    root.position.copy(attach)
    root.quaternion.setFromUnitVectors(up, dir)
    root.rotateY(index * .719 + .039 * time)
    const s = q.away
    root.position.addScaledVector(dir, s * (main ? 2.5 : 36))
    if (!lid) root.position.x -= (main ? 4.9 : .48) * s + .78 * s * s
    this.cloth.position.y = q.length
    const u = this.cloth.material.uniforms
    u.uTime.value = time; u.uRadius.value = q.radius; u.uReach.value = q.reach
    u.uReef.value = q.reef; u.uSun.value.copy(sun)
    if (main && s > 0) {
      root.rotateZ(.32 * Math.sin(s * 2.2) + .03 * index)
      root.position.y += .85 * s
    }
    const junction = q.length * (main ? .527 : .32)
    this.riser.position.y = junction / 2
    this.riser.scale.y = Math.max(.001, junction)
    const line = this.lines.geometry.attributes.position
    for (let i = 0; i < this.count; i++) {
      const a = i * TAU / this.count
      line.setXYZ(i * 2, 0, junction, 0)
      line.setXYZ(i * 2 + 1, Math.sin(a) * q.radius * .993, q.length, Math.cos(a) * q.radius * .993)
    }
    line.setXYZ(this.count * 2, 0, 0, 0)
    line.setXYZ(this.count * 2 + 1, 0, junction, 0)
    line.needsUpdate = true
  }
  apex(get: number) {
    const q = chuteAt(this.kind, get, this.index)
    return vec(0, q.length + q.reach, 0).applyQuaternion(this.root.quaternion).add(this.root.position)
  }
  dispose() {
    for (const o of [this.cloth, this.lines, this.riser]) { o.geometry.dispose(); o.material.dispose() }
  }
}

export class EarthLandingSystem {
  readonly group = new T.Group()
  private mains = [0, 1, 2].map(i => new Canopy('main', i))
  private all = [
    new Canopy('lid', 0),
    ...[0, 1].map(i => new Canopy('drogue', i)),
    ...this.mains,
    ...[0, 1, 2].map(i => new Canopy('pilot', i)),
  ]
  constructor() { this.group.add(...this.all.map(c => c.root)) }
  frame(get: number, time: number, sun: T.Vector3, cabin: T.Group, cover: T.Mesh, calm: boolean) {
    const transform = (p: T.Vector3) => p.applyQuaternion(cabin.quaternion).add(cabin.position)
    for (const c of this.all) {
      const a = c.kind === 'drogue' ? .5 + c.index * Math.PI : 1.71 + c.index * TAU / 3
      const at = c.kind === 'lid' ? vec(0, 3.1, 0).applyQuaternion(cover.quaternion).add(cover.position)
        : vec(Math.sin(a) * .39, 2.28, Math.cos(a) * .39)
      const from = c.kind === 'pilot' && this.mains[c.index].root.visible ? this.mains[c.index].apex(get) : transform(at)
      c.frame(get, time, sun, from, calm)
    }
  }
  dispose() { for (const c of this.all) c.dispose() }
}
