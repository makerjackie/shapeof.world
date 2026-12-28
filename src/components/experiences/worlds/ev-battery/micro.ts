/**
 * Between two layers: graphite on the left, the cathode on the right, liquid in between, and a wire over the top.
 * Lithium goes through the liquid, electrons go round by the wire, one for one. Sizes and distances are drawn for
 * looking at; how fast things go follows the model.
 */
import * as T from 'three'
import { dice, NOISE, Pile, shared, softBox, tube } from './light'
import { door, flow } from './model'

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2
export const EDGE_A = -19, EDGE_C = 19
/** Where the names of things sit. */
export const GAP_MARKS: Array<[number, number, number]> = [[EDGE_A - 13, -15, 14], [0, -20, 14], [EDGE_C + 13, -15, 14], [28, 37, -5], [EDGE_A + 7, 24, 8]]
const DEEP = 25, SHEETS = 10, GAP_A = 5.2, SLABS = 8, GAP_C = 6.9, HOP = 4.9, ROWS = 5, LANE_A = SHEETS - 1, LANE_C = SLABS - 1, HELD = 5, MOST = 170, ROOM = MOST + (LANE_A + LANE_C) * ROWS
const rowZ = (i: number) => -19 + i * 7.4, laneA = (n: number) => ({ y: (Math.floor(n / ROWS) - (LANE_A - 1) / 2) * GAP_A, z: rowZ(n % ROWS) }), laneC = (n: number) => ({ y: (Math.floor(n / ROWS) - (LANE_C - 1) / 2) * GAP_C, z: rowZ(n % ROWS) })

const LOOK = /* glsl */`uniform float uCold, uTime, uMilk; uniform vec3 uEye; varying vec3 vPos, vNormal2, vTint, vFinish;
vec3 depthOf(vec2 s) { float r = length(s * vec2(.8, 1.)); vec3 warm = mix(vec3(1.05, .5, .2), vec3(.13, .035, .04), smoothstep(.0, 1.25, r)), cold = mix(vec3(.2, .47, .74), vec3(.012, .04, .11), smoothstep(.0, 1.25, r)); return mix(warm, cold, smoothstep(.05, .85, uCold)) * .285; }
vec3 murk(vec3 c, vec3 p, vec2 s) { float d = length(p - uEye), k = 1. - exp(-pow(max(d - uMilk, 0.) / mix(122., 94., uCold), 1.7)); return mix(c, depthOf(s), clamp(k, 0., .94)); }
vec3 matter(vec3 p, vec3 n, vec3 v, vec3 hue, float rough, float metal) {
  vec3 key = normalize(vec3(.3, .85, .55)), back = normalize(vec3(.1, .15, -1.)), side = normalize(vec3(-.8, .1, .3)); vec3 k = mix(vec3(1.25, .98, .72), vec3(.89, 1., 1.22), uCold), b = depthOf(vec2(0.)) * 2.35; float nv = clamp(dot(n, v), 0., 1.), f = pow(1. - nv, 3.);
  float s = pow(clamp(dot(n, normalize(key+v)),0.,1.), mix(130.,18.,rough))*mix(2.7,.74,rough);
  float contact = mix(.65,1.,smoothstep(-.75,.55,n.y));
  hue *= contact; vec3 r = reflect(-v, n), room = mix(depthOf(vec2(.9)), b * 1.7, smoothstep(-.3, .8, r.y * .6 - r.z * .6)) + k * pow(clamp(dot(r, key), 0., 1.), 9.) * .8;
  return hue * (1. - metal) * (k * (max(dot(n, key), 0.) * 1.31 + max(dot(n, side), 0.) * .19) + b * (max(dot(n, back), 0.) * .9 + .42 + .2 * n.y)) + mix(vec3(.045), hue, metal) * (k * s + room * mix(.35, 1.15, metal)) + b * f * .5;
}`
const FRAME = 'uniform vec2 uSize; vec2 spot() { return gl_FragCoord.xy / uSize * 2. - 1. - uShift; }'
const FINISH = 'gl_FragColor = vec4(murk(c, vPos, spot()), 1.); }'

type Swimmer = { x: number; y: number; z: number; lane: number; coat: number; wait: number; seed: number; from: number }
type Lane = { q: number; goal: number; ready: number }

/** A current source closes the external circuit in the charge view, in place of the driven wheel. */
function powerModule() {
  const pile = new Pile()
  const ceramic = { rough:.33, metal:.37 }, steel = { rough:.28, metal:.86 }
  pile.add(softBox(19,11.6,6,.35,7),'#465462',ceramic)
  pile.add(softBox(17.7,9.9,1.2,.3,8),'#141d24',ceramic,[0,0,2.85])
  for (const side of [-1,1]) {
    pile.add(new T.CylinderGeometry(1.95,1.95,4.1,16),'#c4c8cd',steel,[side*10.4,0,0],[0,0,Math.PI/2])
    for (let i=0; i<3; i++) pile.add(new T.TorusGeometry(1.77,.34,6,16),'#222934',ceramic,
      [side*(11.7+i*.88),0,0],[0,Math.PI/2,0])
    for (const y of [-3.55,3.55]) {
      pile.add(new T.CylinderGeometry(.45,.45,.29,10),'#c1c7c8',steel,[side*7.38,y,3.48],[Math.PI/2,0,0])
    }
  }
  for (let i=0; i<7; i++) {
    pile.add(softBox(1.3,4.1,.47,.35,4),'#75dcff',{rough:.3,glow:(i+.5)/7},[(i-3)*2,0,3.54])
  }
  return pile.geometry()
}

export class Micro {
  readonly scene = new T.Scene()
  /** During the downhill probe this is the share of wheel braking now
   * supplied by friction. The warm tint is a power key, not incandescence. */
  readonly brakeShare = { value:0 }
  private sparks: T.Mesh
  private chargeLevel: number | null = null
  readonly u = { uCold: shared.uCold, uTime: shared.uTime, uEye: shared.uEye, uMilk: { value: 60 }, uSize: { value: new T.Vector2(1, 1) }, uShift: { value: new T.Vector2() }, uStir: { value: 0 }, uMetal: { value: 0 }, uRun: { value: 0 }, uSpark: { value: 1 } }
  /** Discharging is +1, charging is -1. */
  way: 1 | -1 = 1
  amps = 1.2
  celsius = 25
  /** Share of arriving ions that find no way in, while charging. */
  stuck = 0
  /** Metal on the graphite, 0 to 1. */
  metal = 0
  /** Ions that got home, and ions that turned to metal, since the page last asked. */
  arrived = 0
  blocked = 0
  readonly wheel: T.Mesh
  readonly supply: T.Mesh
  private lineMap:T.DataTexture
  private roll = dice(41)
  private a: Lane[] = Array.from({ length: LANE_A * ROWS }, () => { const q = this.roll(); return { q, goal: q, ready: 0 } })
  private c: Lane[] = Array.from({ length: LANE_C * ROWS }, () => { const q = this.roll(); return { q, goal: q, ready: 0 } })
  private swim: Swimmer[] = []
  private due = 0
  private ions: T.InstancedBufferAttribute
  private ionMesh: T.InstancedBufferGeometry
  private coats: T.InstancedBufferAttribute
  private coatTurn: T.InstancedBufferAttribute
  private coatMesh: T.InstancedBufferGeometry
  private grown: number
  private solvent: T.InstancedBufferGeometry
  private solvents: number
  private metalMesh: T.InstancedBufferGeometry
  private ferns: T.Mesh

  constructor(light: boolean, wheel: T.BufferGeometry) {
    const roll = this.roll, ball = (detail: number) => new T.IcosahedronGeometry(1, detail), fragment = (body: string) => `${NOISE}${LOOK} uniform vec2 uShift; ${FRAME} void main() { vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); if (!gl_FrontFacing) n = -n; ${body} ${FINISH}`
    const plain = fragment('vec3 c = matter(vPos, n, v, vTint, vFinish.x, vFinish.y) + vTint * vFinish.z;'), back = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.u, depthWrite: false, depthTest: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `${NOISE}${LOOK} uniform vec2 uShift; ${FRAME} uniform float uStir; void main() { vec2 s = spot(); float w = cloud(s * 1.6 + vec2(uStir * .03, uStir * .02)) + .35 * cloud(s * vec2(5., 2.6) - uStir * .05); gl_FragColor = vec4(depthOf(s) * (.62 + .62 * w), 1.); }` })); back.frustumCulled = false; back.renderOrder = -5; this.scene.add(back)
    /** Many copies of one shape: place and size in aAt, colour in aHue, roughness, metal and glow in aFin. */
    const many = (shape: T.BufferGeometry, at: number[], hue: number[], fin: number[], stirs = false) => {
      const g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const n of ['position', 'normal']) g.setAttribute(n, shape.getAttribute(n)); g.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aHue', new T.InstancedBufferAttribute(new Float32Array(hue), 3)); g.setAttribute('aFin', new T.InstancedBufferAttribute(new Float32Array(fin), 3)); g.instanceCount = at.length / 4; void stirs
      const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.u, vertexShader: 'attribute vec4 aAt; attribute vec3 aHue, aFin; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { vPos = position * aAt.w + aAt.xyz; vNormal2 = normal; vTint = aHue; vFinish = aFin; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }', fragmentShader: plain })); m.frustumCulled = false; this.scene.add(m); return g
    }
    // Graphite: sheets one atom thick, a honeycomb with gaps where lithium lives.
    const at: number[] = [], hue: number[] = [], fin: number[] = [], rods: number[] = [], L = 2.15, zNear = light ? 6 : 14, zFar = light ? -22 : -24
    for (let s = 0; s < SHEETS; s++) { const y = (s - (SHEETS - 1) / 2) * GAP_A, slide = s % 2 ? L : 0; for (let i = 0; i * L * 1.5 < DEEP + 4; i++) for (let j = 0; j * L * Math.sqrt(3) < zNear - zFar; j++) for (const b of [0, 1]) {
      const spot = (ii: number, jj: number, bb: number): [number, number] => [EDGE_A - 0.6 - ii * L * 1.5 - (bb ? L * 0.5 : 0) - slide * 0, zNear - (jj + (bb ? 0.5 : 0) + (ii % 2 ? 0.5 : 0)) * L * Math.sqrt(3)]; const [x, z] = spot(i, j, b); at.push(x, y, z, 0.62); hue.push(0.075, 0.08, 0.095); fin.push(0.35, 0.35, 0)
      // Each atom of the first kind reaches its three neighbours.
      if (!b) for (const [p, q] of [spot(i, j, 1), spot(i, j - 1, 1), spot(i - 1, i % 2 ? j : j - 1, 1)].map(e => e)) { const dx = p - x, dz = q - z; if (Math.hypot(dx, dz) < L * 1.2) rods.push(x + dx / 2, y, z + dz / 2, Math.atan2(dz, dx), Math.hypot(dx, dz)) }
    } }
    many(ball(1), at, hue, fin)
    const rod = new T.CylinderGeometry(0.2, 0.2, 1, 5, 1, true).rotateZ(Math.PI / 2), rg = new T.InstancedBufferGeometry(); rg.index = rod.index; for (const n of ['position', 'normal']) rg.setAttribute(n, rod.getAttribute(n)); rg.setAttribute('aRod', new T.InstancedBufferAttribute(new Float32Array(rods.filter((_, k) => k % 5 < 3)), 3)); rg.setAttribute('aLie', new T.InstancedBufferAttribute(new Float32Array(rods.filter((_, k) => k % 5 >= 3)), 2)); rg.instanceCount = rods.length / 5
    const rm = new T.Mesh(rg, new T.ShaderMaterial({ uniforms: this.u, vertexShader: 'attribute vec3 aRod; attribute vec2 aLie; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { float c = cos(aLie.x), s = sin(aLie.x); vec3 q = vec3(position.x * aLie.y, position.yz); vPos = vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + aRod; vNormal2 = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z); vTint = vec3(.1, .105, .12); vFinish = vec3(.4, .4, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }', fragmentShader: plain })); rm.frustumCulled = false; this.scene.add(rm)
    // The cathode: slabs of metal atoms between two layers of oxygen, with a gap between slabs.
    const ca: number[] = [], ch: number[] = [], cf: number[] = [], D = 3.5; for (let s = 0; s < SLABS; s++) { const y = (s - (SLABS - 1) / 2) * GAP_C; for (let i = 0; i * D * 0.866 < DEEP; i++) for (let j = 0; j * D < zNear - zFar; j++) for (const k of [0, 1, 2]) { const x = EDGE_C + 1.2 + i * D * 0.866 + (k === 1 ? 0 : k ? 1.15 : -1.15), z = zNear - (j + (i % 2 ? 0.5 : 0) + (k ? 0.33 : 0)) * D; if (k !== 1) { ca.push(x, y + (k ? 1.05 : -1.05), z, 1.12); ch.push(0.16, 0.2, 0.42); cf.push(0.45, 0, 0) } else { ca.push(x, y, z, 1.25); ch.push(0.05, 0.42, 0.44); cf.push(0.3, 0.2, 0) } } }
    many(ball(light ? 1 : 2), ca, ch, cf)
    // Foils, wire and separator.
    const solid = new Pile(); solid.add(softBox(5, 54, zNear - zFar + 4, 0.08, 10), '#7d4a33', { rough: 0.42, metal: 0.8 }, [EDGE_A - DEEP - 5.5, 0, (zNear + zFar) / 2]); solid.add(softBox(5, 54, zNear - zFar + 4, 0.08, 10), '#cfd6de', { rough: 0.28, metal: 0.95 }, [EDGE_C + DEEP + 5.5, 0, (zNear + zFar) / 2])
    // The separator: a film full of holes, drawn as a net of upright ribs with fine threads between them.
    { const net = '#e9e9e6', soft = { rough: 0.85 }, step = light ? 6.6 : 5; for (const [layer, x] of [-2.1, 2.1].entries()) { const shift = layer * step * 0.5, wave = (y: number, z: number) => 0.55 * Math.sin(y * 0.31 + z * 1.7 + layer * 2); for (let z = zFar - 4 + shift; z < zNear + 2; z += step) solid.add(tube(Array.from({ length: 12 }, (_, n) => { const y = -30 + (n * 60) / 11; return [x + wave(y, z) * 0.6, y, z + wave(y, z + 3)] as [number, number, number] }), 0.72, 44, 7), net, soft)
      for (let y = -28 + shift * 0.6; y < 29; y += step * 0.56) solid.add(tube(Array.from({ length: 14 }, (_, n) => { const z = zFar - 5 + (n * (zNear - zFar + 8)) / 13; return [x + wave(y, z) * 0.6, y + 0.7 * Math.sin(z * 0.62 + y * 2.3), z] as [number, number, number] }), 0.3 + 0.12 * roll(), 40, 5), net, soft) } }
    const plate = new T.Mesh(solid.geometry(), new T.ShaderMaterial({ uniforms: this.u, vertexShader: 'attribute vec3 aTint, aFinish; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { vec4 p = modelMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); vTint = aTint; vFinish = aFinish; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: plain })); plate.frustumCulled = false; this.scene.add(plate)
    const X = DEEP + 24.5, line = new T.CatmullRomCurve3([[-X, 24, -5], [-X, 34, -5], [-X + 5, 41.5, -5], [-X + 16, 43, -5], [-14, 43, -5], [0, 43, -5], [14, 43, -5], [X - 16, 43, -5], [X - 5, 41.5, -5], [X, 34, -5], [X, 24, -5]].map(p => new T.Vector3(...p as [number, number, number])), false, 'centripetal'); line.arcLengthDivisions = 400
    const cable = new T.Mesh(new T.TubeGeometry(line, 220, 1.05, 14), new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vPos, vNormal2, vTint, vFinish; void main() { vPos = position; vNormal2 = normal; vTint = vec3(.95, .45, .2); vFinish = vec3(.25, .9, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `${NOISE}${LOOK} uniform vec2 uShift; ${FRAME} void main() { vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); float f = pow(1. - clamp(dot(n, v), 0., 1.), 1.6), a = .22 + .6 * f; vec3 c = matter(vPos, n, v, vTint, .25, .9); gl_FragColor = vec4(murk(c, vPos, spot()) * a, a); }` })); cable.frustumCulled = false; cable.renderOrder = 3; this.scene.add(cable)
    // Electrons: sparks in the wire. They sit on the curve at a fixed spacing and all move together.
    const beads = 96, table = line.getSpacedPoints(255), tex = new T.DataTexture(new Float32Array(table.flatMap(p => [p.x, p.y, p.z, 1])), 256, 1, T.RGBAFormat, T.FloatType); tex.needsUpdate = true; const eg = new T.InstancedBufferGeometry(), eb = ball(1); eg.index = eb.index; for (const n of ['position', 'normal']) eg.setAttribute(n, eb.getAttribute(n)); eg.setAttribute('aK', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: beads }, (_, k) => k / beads)), 1)); eg.instanceCount = beads
    // Keep a slow-moving envelope on the electron markers. Even at low
    // refresh rates the wire's apparent direction should not alias.
    const sparks = new T.Mesh(eg, new T.ShaderMaterial({
      uniforms:{ ...this.u, uLine:{ value:tex } },
      vertexShader:`
        attribute float aK;
        uniform sampler2D uLine;
        uniform float uRun, uSpark;
        varying vec3 vC;
        void main() {
          float s = fract(aK + uRun) * 255., i = floor(s);
          vec3 p = mix(texelFetch(uLine,ivec2(int(i),0),0).xyz,
                       texelFetch(uLine,ivec2(int(min(i + 1.,255.)),0),0).xyz,s-i);
          float pulse = .5 + .5*cos(50.26548246*aK);
          float highlight = .21 + .79*pulse*pulse;
          vC = (vec3(.35,.85,1.) * (.92 + 3.3*uSpark) + max(normal.y,0.)) * highlight;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + position*(.43 + .17*highlight + .09*uSpark),1.);
        }
      `,
      fragmentShader:'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }',
    }))
    sparks.name = 'electrons'
    sparks.frustumCulled = false
    sparks.renderOrder = 2
    this.scene.add(sparks)
    this.sparks = sparks
    this.lineMap = tex
    this.supply = new T.Mesh(powerModule(),new T.ShaderMaterial({
      uniforms:this.u,
      vertexShader:plate.material.vertexShader,
      fragmentShader:'uniform float uSpark; '+fragment(`
        vec3 c = matter(vPos,n,v,vTint,vFinish.x,vFinish.y);
        if (vFinish.z>.01) {
          float on = smoothstep(vFinish.z-.06,vFinish.z+.06,uSpark*1.14);
          c = vTint * (.047 + on * 2.32);
        }
      `),
    }))
    this.supply.position.set(0,43,-5)
    this.scene.add(this.supply)
    this.wheel = new T.Mesh(wheel, new T.ShaderMaterial({
      uniforms:{ ...this.u, uBrake:this.brakeShare },
      vertexShader:`
        attribute vec3 aTint, aFinish;
        varying vec3 vPos, vNormal2, vTint, vFinish, vWheel;
        void main() {
          vWheel = position;
          vec4 p = modelMatrix * vec4(position, 1.);
          vPos = p.xyz;
          vNormal2 = normalize(mat3(modelMatrix) * normal);
          vTint = aTint;
          vFinish = aFinish;
          gl_Position = projectionMatrix * viewMatrix * p;
        }
      `,
      fragmentShader:'uniform float uBrake; varying vec3 vWheel; '+fragment(`
        vec3 c = matter(vPos,n,v,vTint,vFinish.x,vFinish.y);
        float r = length(vWheel.xy);
        if (abs(vWheel.z-.03)<.012 && r>.098 && r<.184) {
          // Leave room below the tone curve for a change in friction.
          c += vec3(2.4,.5,.08)*uBrake*uBrake;
        }
      `),
    }))
    this.wheel.scale.setScalar(27)
    this.wheel.position.set(0, 43, -4)
    this.scene.add(this.wheel)
    // Solvent: small molecules with two oxygens that like lithium. They tremble, less so in the cold.
    const drop = new Pile(); for (const [x, y, z, r, c] of [[0, 0, 0, 0.62, '#8f98a3'], [0.95, 0.35, 0, 0.6, '#8fd0d6'], [-0.6, 0.85, 0.1, 0.55, '#8fd0d6'], [-0.7, -0.75, 0, 0.62, '#8f98a3'], [0.35, -1.05, 0.2, 0.5, '#e2eaee']] as const) drop.add(ball(1), c, { rough: 0.3 }, new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeScale(r, r, r))); const dg = drop.geometry(), solvents = light ? 170 : 420, spots: number[] = []; for (let k = 0; k < solvents; k++) spots.push(EDGE_A + 3 + roll() * (EDGE_C - EDGE_A - 6), (roll() - 0.5) * 56, zFar - 8 + roll() * (zNear - zFar + 2), roll())
    const wet = (body: string, mobile: boolean) => new T.ShaderMaterial({ uniforms: this.u, vertexShader: `${NOISE} attribute vec3 aTint, aFinish; attribute vec4 aAt; ${mobile ? 'attribute vec4 aTurn;' : ''} uniform float uStir; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { ${body} vTint = aTint; vFinish = aFinish; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }`, fragmentShader: plain })
    const sg = new T.InstancedBufferGeometry(); for (const n of ['position', 'normal', 'aTint', 'aFinish']) sg.setAttribute(n, dg.getAttribute(n)); sg.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(spots), 4)); sg.instanceCount = solvents
    this.solvent = sg; this.solvents = solvents; const sm = new T.Mesh(sg, wet('float k = aAt.w, t = uStir * (.7 + .6 * k) + k * 60.; float a = t * .9, b = t * .7 + k * 9.; mat3 m = mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)) * mat3(1., 0., 0., 0., cos(b), sin(b), 0., -sin(b), cos(b)); vec3 o = vec3(sin(t * .8 + k * 40.), sin(t * .66 + k * 71.), cos(t * .73 + k * 23.)) * 2.6; vPos = m * position * .92 + aAt.xyz + o; vNormal2 = m * normal;', false)); sm.frustumCulled = false; this.scene.add(sm)
    // The coat: four of those molecules round every ion in the liquid.
    this.coatMesh = new T.InstancedBufferGeometry(); for (const n of ['position', 'normal', 'aTint', 'aFinish']) this.coatMesh.setAttribute(n, dg.getAttribute(n)); this.coats = new T.InstancedBufferAttribute(new Float32Array(ROOM * 16), 4); this.coatTurn = new T.InstancedBufferAttribute(new Float32Array(ROOM * 16), 4); this.coatMesh.setAttribute('aAt', this.coats); this.coatMesh.setAttribute('aTurn', this.coatTurn); this.coatMesh.instanceCount = 0
    const cm = new T.Mesh(this.coatMesh, wet('vec3 z = normalize(aTurn.xyz), x = normalize(cross(vec3(.31, .87, .39), z)), y = cross(z, x); vec3 q = position.zyx * vec3(1., 1., -1.); vPos = (x * q.x + y * q.y + z * (q.z + 1.)) * aAt.w + aAt.xyz; vec3 w = normal.zyx * vec3(1., 1., -1.); vNormal2 = x * w.x + y * w.y + z * w.z;', true)); (cm.material as T.ShaderMaterial).side = T.DoubleSide; cm.frustumCulled = false; this.scene.add(cm)
    // Lithium.
    const N = (LANE_A + LANE_C) * ROWS * HELD + ROOM; this.ions = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.ionMesh = new T.InstancedBufferGeometry(); const ib = ball(2); this.ionMesh.index = ib.index; for (const n of ['position', 'normal']) this.ionMesh.setAttribute(n, ib.getAttribute(n)); this.ionMesh.setAttribute('aAt', this.ions)
    const im = new T.Mesh(this.ionMesh, new T.ShaderMaterial({ uniforms: this.u, vertexShader: 'attribute vec4 aAt; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { vPos = position * aAt.w + aAt.xyz; vNormal2 = normal; vTint = vec3(1., .23, .05); vFinish = vec3(.14, 0., .42); gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }', fragmentShader: fragment('float f = pow(1. - clamp(dot(n, v), 0., 1.), 2.); vec3 c = matter(vPos, n, v, vTint, .16, 0.) + mix(vec3(1., .16, .03), vec3(1., .55, .2), f) * vFinish.z;') })); im.frustumCulled = false; this.scene.add(im)
    im.name = 'lithium'
    // Metal: a thin crust on the edge of the graphite first, then ferns that reach for the other side.
    const frost: Array<[number, number, number, number, number]> = []; for (let k = 0; k < (light ? 260 : 560); k++) { const y = (roll() - 0.5) * 48, z = zFar + 4 + roll() * (zNear - zFar - 5), pile = roll() ** 2 * 1.5; frost.push([EDGE_A + 0.7 + pile, y, z, 0.75 + roll() * 0.6, 0.02 + pile * 0.1 + roll() * 0.3]) }
    const SIDES = 5, spine: number[] = [], side: number[] = [], grow: number[] = [], faces: number[] = []
    /** One branch: a thin tapering crystal, with smaller ones to both sides of it, like frost on a window. */
    const fern = (from: T.Vector3, way: T.Vector3, flat: T.Vector3, long: number, thick: number, born: number, order: number) => {
      const steps = Math.max(3, Math.round(long / 1.3)), over = new T.Vector3().crossVectors(way, flat).normalize(), at = spine.length / 3, p = from.clone(), d = way.clone(), bend = (roll() - 0.5) * 0.05, later: Array<() => void> = []
      for (let s = 0; s <= steps; s++) { const f = s / steps, r = thick * (s === steps ? 0.04 : (1 - 0.72 * f) * (s % 2 ? 1.12 : 0.88)), t = born + (f * long * 0.62) / 34; for (let k = 0; k < SIDES; k++) { const a = (k / SIDES) * TAU, nx = Math.cos(a), ny = Math.sin(a) * 0.62; spine.push(p.x, p.y, p.z); side.push(flat.x * nx + over.x * ny, flat.y * nx + over.y * ny, flat.z * nx + over.z * ny); grow.push(r, t); if (s < steps) { const i = at + s * SIDES, j = (k + 1) % SIDES; faces.push(i + k, i + j, i + SIDES + k, i + j, i + SIDES + j, i + SIDES + k) } }
        if (order < 2 && s > 0 && s < steps - 1 && s % (order ? 3 : 4) === 2) for (const w of [-1, 1]) { const out = d.clone().multiplyScalar(0.52).addScaledVector(flat, 0.86 * w).normalize(), root = p.clone(); later.push(() => fern(root, out, new T.Vector3().crossVectors(out, over).normalize(), long * (1 - f) * (order ? 0.42 : 0.62) * (0.8 + 0.4 * roll()), thick * (1 - 0.4 * f) * (order ? 0.6 : 0.68), t + 0.02, order + 1)) }
        p.addScaledVector(d, long / steps); d.addScaledVector(flat, bend).normalize() }
      later.forEach(f => f())
    }
    for (const [y, z, long] of [[12, 12, 24], [-10, 13, 27], [23, 5, 15], [-23, 9, 17], [1, -4, 24]]) { const way = new T.Vector3(1, (roll() - 0.5) * 0.24, (roll() - 0.5) * 0.2).normalize(), flat = new T.Vector3(0, 0.95, 0.31).addScaledVector(way, -way.y * 0.95).normalize(); fern(new T.Vector3(EDGE_A + 0.6, y, Math.min(z, zNear)), way, flat, long, 1.5, 0.2 + roll() * 0.12, 0) }
    const SHINE = fragment('vec3 c = matter(vPos, normalize(n + (vec3(soft3(vPos * 1.7), soft3(vPos * 1.7 + 5.), soft3(vPos * 1.7 + 11.)) - .5) * .5), v, vTint, .26, 1.) * 1.5 + vec3(.92, .95, 1.) * (.16 + .3 * max(n.y, 0.));'), HUE = 'vTint = vec3(.86, .89, .93); vFinish = vec3(.22, 1., 0.);'
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(spine, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(side, 3)); bg.setAttribute('aGrow', new T.Float32BufferAttribute(grow, 2)); bg.setIndex(faces)
    const bm = this.ferns = new T.Mesh(bg, new T.ShaderMaterial({ uniforms: this.u, side: T.DoubleSide, vertexShader: `attribute vec2 aGrow; uniform float uMetal; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { vPos = position + normal * aGrow.x * smoothstep(0., .07, uMetal * 1.12 - aGrow.y); vNormal2 = normal; ${HUE} gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }`, fragmentShader: SHINE })); bm.frustumCulled = false; bm.visible = false; this.scene.add(bm)
    this.grown = frost.length; const mg = this.metalMesh = new T.InstancedBufferGeometry(); const mb = ball(1); mg.index = mb.index; for (const n of ['position', 'normal']) mg.setAttribute(n, mb.getAttribute(n)); mg.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(frost.flatMap(m => m.slice(0, 4))), 4)); mg.setAttribute('aBorn', new T.InstancedBufferAttribute(new Float32Array(frost.map(m => m[4])), 1)); mg.instanceCount = 0
    const mm = new T.Mesh(mg, new T.ShaderMaterial({ uniforms: this.u, vertexShader: 'attribute vec4 aAt; attribute float aBorn; uniform float uMetal; varying vec3 vPos, vNormal2, vTint, vFinish; void main() { float s = smoothstep(0., .05, uMetal * 1.12 - aBorn); vPos = position * aAt.w * s + aAt.xyz; vNormal2 = normal; vTint = vec3(.86, .89, .93); vFinish = vec3(.22, 1., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.); }', fragmentShader: fragment('vec3 c = matter(vPos, normalize(n + (vec3(soft3(vPos * 1.7), soft3(vPos * 1.7 + 5.), soft3(vPos * 1.7 + 11.)) - .5) * .55), v, vTint, .26, 1.) * 1.35 + .03;') })); mm.frustumCulled = false; this.scene.add(mm)
    // The liquid is already busy when the visitor gets there.
    this.amps = 4; for (let k = 0; k < 220; k++) this.tick(0.05, 0); this.amps = 1.2; this.arrived = 0
  }

  /** A specimen and its external circuit change together at a chapter boundary. */
  restart(direction: 1 | -1) {
    this.way = direction
    this.chargeLevel = null
    this.brakeShare.value = 0
    this.swim.length = 0
    this.due = this.arrived = this.blocked = this.metal = 0
    for (const side of [this.a,this.c]) for (const lane of side) {
      lane.goal = lane.q
      lane.ready = 0
    }
  }

  /** One instant, rather than a new charge being accumulated on screen.
   * Put some ions in transit immediately, even in the still presentation.
   * At zero incoming current there must be no leftovers from the last run. */
  captureRecovery(soc:number, amperes:number) {
    this.restart(-1)
    this.chargeLevel = clamp(soc)
    this.stuck = 0
    this.amps = amperes/15
    const sample = dice(73)
    for (const lanes of [this.a,this.c]) {
      for (const lane of lanes) lane.q = lane.goal = sample()
    }
    const count = Math.min(MOST,Math.ceil(amperes/4.5))
    for (let i=0;i<count;i++) {
      const lane = Math.floor(sample()*this.a.length)
      const { y,z } = laneA(lane)
      const x = (sample()-.5)*(EDGE_C-EDGE_A-6)
      this.swim.push({ x, y:y+sample()*2-1, z, lane, coat:1, wait:0, seed:sample()*100, from:0 })
    }
  }

  /** Moves everything on by `delta` seconds. */
  tick(delta: number, metalWants: number) {
    const roll = this.roll, k = flow(this.celsius), d = clamp(door(this.celsius), 0.1, 1.6), out = this.way > 0 ? this.a : this.c, into = this.way > 0 ? this.c : this.a, startX = this.way > 0 ? EDGE_A : EDGE_C, spotOut = this.way > 0 ? laneA : laneC, spotIn = this.way > 0 ? laneC : laneA, endX = -startX
    this.solvent.instanceCount = Math.round(this.solvents * (this.way > 0 ? 1 : 0.4 - 0.32 * this.metal))
    this.u.uStir.value += delta * (0.35 + 2.4 * k ** 1.3)
    // Thermal agitation persists at open circuit. Net drift does not.
    const active = clamp(this.amps)
    this.sparks.visible = active > 0
    const run = (0.012 * active + 0.0125 * this.amps) * this.way * delta
    if (run) this.u.uRun.value = (this.u.uRun.value + run + 1) % 1
    this.u.uSpark.value = clamp(this.amps / 12)
    this.wheel.rotation.z -= this.way > 0 ? delta * (.5 * active + .62 * this.amps) : 0
    this.metal += clamp(metalWants - this.metal, -delta * .55, delta * .34); this.u.uMetal.value = this.metal; this.metalMesh.instanceCount = this.metal > 0.002 ? this.grown : 0; this.ferns.visible = this.metal > 0.15
    // Ions leave their gap one after another, as many as the current asks for.
    if (!active) { this.write(); return }
    this.due += delta * (3.6 * active + 1.25 * this.amps); while (this.due > 1) { this.due -= 1; if (this.swim.length < MOST) { const free = out.filter(l => l.goal - l.q < 0.2 && l.ready <= 0); if (free.length) free[Math.floor(roll() * free.length)].goal += 1 } }
    const slide = delta * (1.3 + 0.32 * this.amps) * (0.35 + 0.65 * Math.min(1, d)); out.forEach((l, n) => { if (l.goal > l.q) { const was = Math.floor(l.q); l.q = Math.min(l.goal, l.q + slide); if (Math.floor(l.q) > was && this.swim.length < ROOM) { const p = spotOut(n); this.swim.push({ x: startX, y: p.y, z: p.z, lane: this.toLane(p, into.length, spotIn), coat: 0, wait: 0, seed: roll() * 100, from: 0 }) } } })
    into.forEach(l => { if (l.goal > l.q) l.q = Math.min(l.goal, l.q + slide * 1.6) })
    const speed = k * (6.5 + 1.5 * this.amps), shake = 5 * Math.sqrt(k), t = this.u.uStir.value, keep: Swimmer[] = []
    for (const s of this.swim) {
      const goal = spotIn(s.lane), left = Math.abs(endX - s.x), sign = Math.sign(endX - startX); s.from += delta
      if (left > 2.6) { const near = clamp(1 - left / 22), pull = near * near * speed * 0.9; s.coat = Math.min(1, s.coat + delta * (1 + 2 * d)); s.x += sign * speed * delta * (0.65 + 0.5 * Math.sin(s.seed + t * 0.6)) * (0.4 + 0.6 * s.coat); const dy = goal.y - s.y, dz = goal.z - s.z, m = Math.hypot(dy, dz) + 1e-3; s.y += (dy / m) * Math.min(m, pull * delta * 1.7) + Math.sin(t * 1.7 + s.seed * 3) * shake * delta * (1 - near); s.z += (dz / m) * Math.min(m, pull * delta * 1.7) + Math.cos(t * 1.4 + s.seed * 5) * shake * delta * (1 - near); s.wait = 0; keep.push(s) }
      else {
        // At the door the coat has to come off, and that is what the cold makes hard.
        s.wait += delta * d; s.coat = clamp(1 - s.wait * 2.4); s.y += (goal.y - s.y) * Math.min(1, delta * 5); s.z += (goal.z - s.z) * Math.min(1, delta * 5)
        if (s.coat <= 0) { const l = into[s.lane]; if (this.way < 0 && roll() < this.stuck) { this.blocked++; continue } if (l.goal - l.q < 0.6) { l.goal += 1; this.arrived++; continue } } keep.push(s)
      }
    }
    this.swim = keep; this.write()
  }
  private toLane(p: { y: number; z: number }, n: number, spot: (n: number) => { y: number; z: number }) { let best = 0, near = 1e9; for (let k = 0; k < n; k++) { const s = spot(k), d = Math.abs(s.y - p.y) + Math.abs(s.z - p.z) * 0.6 + this.roll() * 16; if (d < near) { near = d; best = k } } return best }
  private write() {
    const at = this.ions.array as Float32Array; let n = 0; const put = (x: number, y: number, z: number, r: number) => { at[n * 4] = x; at[n * 4 + 1] = y; at[n * 4 + 2] = z; at[n * 4 + 3] = r; n++ }, t = this.u.uStir.value
    const hold = (lanes: Lane[], side: number, spot: (n: number) => { y: number; z: number }, leaving: boolean) => {
      const slots = lanes.length*HELD
      // The two sample patches have unequal areas. Move the same number of
      // representative sites between them as starting charge changes.
      const movable = this.chargeLevel === null ? 0 : Math.round(114*this.chargeLevel)
      const occupied = this.chargeLevel === null ? slots : 35 + (side < 0 ? movable : 114-movable)
      lanes.forEach((l, k) => {
        const p = spot(k), f = l.q - Math.floor(l.q)
        for (let h=0;h<HELD;h++) {
          // 67 is coprime to both patch sizes, so this visits each site once.
          if (((k*HELD+h)*67)%slots >= occupied) continue
          const step = leaving ? h + 1 - f : h + f
          const fade = clamp(leaving ? (HELD-h-1+f)*2 : (HELD-h-f)*2)
          put(side * (EDGE_C + 2.4 + step*HOP) - side*HOP*.55,
            p.y+.18*Math.sin(t+k+h*2), p.z+.18*Math.cos(t*1.1+k*3+h), 1.28*fade)
        }
      })
    }
    hold(this.a, -1, laneA, this.way > 0); hold(this.c, 1, laneC, this.way < 0); for (const s of this.swim) put(s.x, s.y, s.z, 1.4)
    this.ionMesh.instanceCount = n; this.ions.needsUpdate = true
    const c = this.coats.array as Float32Array, w = this.coatTurn.array as Float32Array; let m = 0; for (const s of this.swim) for (let k = 0; k < 4; k++) { if (s.coat < 0.02) continue; const a = s.seed + t * 0.5, dir = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]][k], x = dir[0] * Math.cos(a) - dir[2] * Math.sin(a), z = dir[0] * Math.sin(a) + dir[2] * Math.cos(a), y = dir[1], far = (2.1 + (1 - s.coat) * 5) / 1.732; c.set([s.x + x * far, s.y + y * far, s.z + z * far, 0.9 * Math.min(1, s.coat * 2)], m * 4); w.set([x, y, z, 0], m * 4); m++ }
    this.coatMesh.instanceCount = m; this.coats.needsUpdate = true; this.coatTurn.needsUpdate = true
  }
  get swimming() { return this.swim.length }
  dispose() {
    this.lineMap.dispose()
    const materials = new Set<T.Material>()
    this.scene.traverse(o=>{
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        materials.add(o.material)
      }
    })
    for (const m of materials) m.dispose()
  }
}
