/** What moves apart from the people: lifts, ropes, counterweights, door leaves, signs. Boxes, panes and glyphs, each kind drawn in one go. */
import * as T from 'three'
import { METRO, SHAFTS } from '../cast'
import { FLOORS, LEVELS, type CarView } from '../model'
import { lightGLSL, toneGLSL, type Uniforms } from './light'

const HALL = -3.8, TOP = 30.2, CREAM = [.93, .87, .74], AMBER = [1, .66, .26], RED = [.93, .22, .08], BRASS = [.62, .36, .12], IRON = [.055, .07, .068], TILE = [.075, .205, .145]
const CELLS = ['1', '2', '3', '4', '5', '6', '7', '8', 'A', 'B', 'C', '▲', '▼', 'wheel', 'glow', 'dot']

function glyphs() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  CELLS.forEach((s, i) => {
    const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 256 + 128
    if (s === '▲' || s === '▼') { const d = s === '▲' ? 1 : -1; g.beginPath(); g.moveTo(x, y - 74 * d); g.lineTo(x + 84, y + 66 * d); g.lineTo(x - 84, y + 66 * d); g.fill() }
    else if (s === 'wheel') { g.lineWidth = 20; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 104, 0, 7); g.stroke(); g.lineWidth = 15; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 100, y + Math.sin(a) * 100); g.stroke() } g.beginPath(); g.arc(x, y, 26, 0, 7); g.fill() }
    else if (s === 'glow' || s === 'dot') { const r = g.createRadialGradient(x, y, 0, x, y, 124); if (s === 'glow') for (let k = 0; k <= 10; k++) r.addColorStop(k / 10, `rgba(255,255,255,${(1 - k / 10) ** 2.6})`); else { r.addColorStop(0, '#fff'); r.addColorStop(.86, '#fff'); r.addColorStop(.92, 'rgba(255,255,255,0)') } g.fillStyle = r; g.fillRect(x - 126, y - 126, 252, 252); g.fillStyle = '#fff' }
    else { g.font = `600 226px "Avenir Next", "Futura", "Century Gothic", "Montserrat", "Helvetica Neue", Arial, sans-serif`; g.fillText(s, x, y + 82) }
  })
  const t = new T.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; return t
}

class Batch {
  readonly mesh: T.Mesh; n = 0; private a: T.InstancedBufferAttribute; private b: T.InstancedBufferAttribute; private c: T.InstancedBufferAttribute; private g = new T.InstancedBufferGeometry()
  constructor(shape: T.BufferGeometry, readonly most: number, material: T.ShaderMaterial, order = 0) {
    for (const k of Object.keys(shape.attributes)) this.g.setAttribute(k, shape.getAttribute(k)); this.g.setIndex(shape.getIndex())
    const make = (k: string) => { const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage); this.g.setAttribute(k, a); return a }
    this.a = make('spot'); this.b = make('size'); this.c = make('paint'); this.mesh = new T.Mesh(this.g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order
  }
  /** `w`: light of its own for boxes, the glyph for signs. `k`: turn. */
  add(x: number, y: number, z: number, k: number, sx: number, sy: number, sz: number, w: number, c: readonly number[], a = 1) { if (this.n >= this.most) return; const i = this.n++; this.a.setXYZW(i, x, y, z, k); this.b.setXYZW(i, sx, sy, sz, w); this.c.setXYZW(i, c[0], c[1], c[2], a) }
  done() { this.g.instanceCount = this.n; for (const x of [this.a, this.b, this.c]) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = true } }
  dispose() { this.g.dispose(); (this.mesh.material as T.Material).dispose() }
}

export type LiftState = {
  cars: CarView[]; /** landing doors: how far open, per lift; only the floor it stands at */ rule: string
  /** is anyone waiting on this floor */ calls: boolean[]; /** the lift the visitor points at, or -1 */ marked: number
  zones: readonly number[] | null; lamps: readonly T.Vector3[]
}

export class Parts {
  readonly group = new T.Group(); private boxes: Batch; private panes: Batch; private signs: Batch; private glows: Batch; private atlas = glyphs()
  constructor(shared: Uniforms) {
    const box = new T.BoxGeometry(1, 1, 1); box.deleteAttribute('uv'); const flat = new T.BufferGeometry(); flat.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); flat.setIndex([0, 1, 2, 0, 2, 3])
    const head = 'in vec4 spot, size, paint; out vec4 vC; out vec3 vP, vN; out vec2 vU; out float vW;'
    this.boxes = new Batch(box, 520, new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...shared }, vertexShader: `${head} void main() { vP = spot.xyz + position * size.xyz; vN = normal; vC = paint; vW = size.w; vU = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `precision highp float; precision highp int; precision highp sampler2DShadow; ${lightGLSL} ${toneGLSL} in vec4 vC; in vec3 vP, vN; in vec2 vU; in float vW; out vec4 pixel;
        void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (vW > 1.5) { pixel = vec4(develop(vC.rgb * vW), 1.); return; } vec3 l; int f = vP.y < 4.9 ? 0 : int((vP.y - 5.) / 3.6 + 1.);
          if (vP.z < -3.98) { int i = clamp(int(vP.x / 2.9 + 1.5), 0, 2); float d = max(0., abs(vP.y - uCars[i].x - 1.2) - 1.1); l = vec3(.05, .06, .06) + CAR * (exp(-d * .8) * .9 + exp(-d * .2) * .16); if (vP.y > ${TOP.toFixed(1)}) l = vec3(.55, .5, .42); }
          else l = vec3(.50, .47, .42) * (.8 + .2 * n.z) + LAMP * lampsAt(vP.x, f) * .42 + spill(vP, n);
          vec3 r = reflect(-v, n); vec3 s = vC.rgb * mix(vec3(1., .8, .55), vec3(.7, .85, .95), smoothstep(-.1, .5, r.y)) * .4 * vW; pixel = vec4(develop(vC.rgb * l + s), 1.); }` }))
    this.panes = new Batch(flat, 80, new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: { ...shared }, vertexShader: `${head} void main() { vP = spot.xyz + position * size.xyz; vN = vec3(0., 0., 1.); vC = paint; vW = size.w; vU = position.xy + .5; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `precision highp float; in vec4 vC; in vec3 vP; in vec2 vU; out vec4 pixel; void main() { vec3 v = normalize(cameraPosition - vP); float s = fract((vP.x + vP.y * .55 + v.x * 6.) * .42), band = smoothstep(.0, .05, s) * smoothstep(.30, .22, s) + .6 * smoothstep(.36, .39, s) * smoothstep(.46, .44, s); pixel = vec4(vC.rgb, vC.a * (.55 + band * .9)); }` }), 3)
    this.signs = new Batch(flat, 90, this.glyph(false, shared), 4); this.glows = new Batch(flat, 90, this.glyph(true, shared), 7)
    this.group.add(this.boxes.mesh, this.panes.mesh, this.signs.mesh, this.glows.mesh)
  }
  private glyph(add: boolean, shared: Uniforms) {
    return new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { ...shared, uAtlas: { value: this.atlas } }, vertexShader: 'in vec4 spot, size, paint; out vec4 vC; out vec2 vU; void main() { float s = sin(spot.w), c = cos(spot.w); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c); vec2 cell = vec2(mod(size.w, 4.), 3. - floor(size.w / 4.)); vU = (cell + position.xy + .5) / 4.; vC = paint; gl_Position = projectionMatrix * viewMatrix * vec4(spot.xyz + vec3(q * size.xy, 0.), 1.); }', fragmentShader: `precision highp float; uniform sampler2D uAtlas; in vec4 vC; in vec2 vU; out vec4 pixel; void main() { float a = texture(uAtlas, vU).a * vC.a; if (a < .004) discard; pixel = vec4(vC.rgb${add ? ' * a, 1.' : ', a'}); }` })
  }

  update({ cars, calls, zones, lamps, marked, rule }: LiftState, time: number) {
    const { boxes, panes, signs, glows } = this; for (const b of [boxes, panes, signs, glows]) b.n = 0
    const leaf = (x: number, y: number, z: number, h: number, w: number) => { for (const s of [-1, 1]) boxes.add(x + s * (w / 2 - .016), y + h / 2, z, 0, .032, h, .035, .9, BRASS); boxes.add(x, y + .06, z, 0, w, .12, .03, .8, BRASS); boxes.add(x, y + h - .025, z, 0, w, .05, .03, .8, BRASS); panes.add(x, y + h / 2, z + .01, 0, w - .06, h - .15, 1, 0, [.80, .92, .90], .17) }
    SHAFTS.forEach((x, i) => {
      const car = cars[i], y = car.y
      for (let f = 0; f < FLOORS; f++) { const open = car.door > 0 && Math.abs(LEVELS[f] - y) < .02 ? car.door * car.door * (3 - 2 * car.door) : 0; for (const s of [-1, 1]) { leaf(x + s * (.325 + open * .60), LEVELS[f], HALL - .10, 2.3, .65); panes.add(x + s * .93, LEVELS[f] + 1.16, HALL - .02, 0, .46, 2.3, 1, 0, [.80, .92, .90], .10) } }
      const open = car.door * car.door * (3 - 2 * car.door); for (const s of [-1, 1]) boxes.add(x + s * (.33 + open * .52), y + 1.15, -4.15, 0, .035, 2.3, .03, 1, BRASS)
      // ropes over a wheel, and the weight that goes the other way
      for (const r of [-.09, 0, .09]) boxes.add(x + r, (y + 2.6 + TOP + 1.3) / 2, -5.0, 0, .022, TOP + 1.3 - y - 2.6, .022, .35, [.30, .29, .26])
      const w = TOP - 2.4 - y; boxes.add(x, w + .85, -5.90, 0, 1.5, 1.7, .1, .4, IRON); for (const k of [.18, .5, .82]) boxes.add(x, w + 1.7 * k, -5.84, 0, 1.5, .05, .02, .8, BRASS)
      for (const r of [-.5, .5]) boxes.add(x + r, (w + 1.7 + TOP) / 2, -5.9, 0, .02, Math.max(0, TOP - w - 1.7), .02, .3, [.26, .25, .23])
      signs.add(x - .52, TOP + 1.35, -4.75, -y / .5, 1.22, 1.22, 1, 13, [.16, .22, .20])
      glows.add(x, y + 1.35, -4.1, 0, 4.4, 5.4, 1, 14, [1, .55, .22], .20 + open * .06); if (open > 0) glows.add(x, y + 1.0, -3.3, 0, 5.4, 4.4, 1, 14, [1, .60, .28], .16 * open)
      // over the lobby doors: where the lift is now, or which floors it serves
      const at = LEVELS.reduce((b, v, k) => Math.abs(v - y) < Math.abs(LEVELS[b] - y) ? k : b, 0), hot = marked === i ? 1.35 : 1
      if (zones) { const own = zones.flatMap((c, k) => c === i ? [k + 1] : []); boxes.add(x, 3.02, HALL + .05, 0, 1.75, .74, .08, .5, IRON); own.forEach((f, k) => signs.add(x + (k - (own.length - 1) / 2) * .54, 3.02, HALL + .10, 0, .78, .78, 1, f, AMBER.map(v => v * hot))) }
      else { boxes.add(x, 2.80, HALL + .04, 0, .98, .52, .07, .5, IRON); signs.add(x + (car.dir ? .17 : 0), 2.80, HALL + .085, 0, .56, .56, 1, at, AMBER.map(v => v * hot)); if (car.dir) signs.add(x - .22, 2.80, HALL + .085, 0, .27, .27, 1, car.dir > 0 ? 11 : 12, AMBER.map(v => v * hot)) }
      for (let f = 1; f < FLOORS; f++) { const here = Math.abs(LEVELS[f] - y) < .02 && car.door > 0; boxes.add(x, LEVELS[f] + 2.56, HALL + .02, 0, .26, .12, .04, here ? 2.2 : .3, here ? AMBER : [.16, .20, .18]) }
    })
    for (let f = 0; f < FLOORS; f++) {
      signs.add(-4.54, LEVELS[f] + (f ? 1.62 : 1.95), HALL + .02, 0, 1.12, 1.12, 1, f, CREAM.map(v => v * (.55 + .25 * lamps[f].z)), .95)
      for (const c of [SHAFTS[0], SHAFTS[1]]) { const x = c + 1.45, y = LEVELS[f] + 1.1, on = calls[f]; boxes.add(x, y, HALL + .03, 0, .07, .07, .03, on ? 2.4 : .3, on ? RED : [.5, .48, .42]); if (on) glows.add(x, y, HALL + .06, 0, 1.1, 1.1, 1, 14, [1, .30, .10], .5 + .12 * Math.sin(time * 4)) }
    }
    for (const g of GLOBES) glows.add(g[0], g[2], g[1] + .3, 0, 2.7 * g[3] / .25, 2.7 * g[3] / .25, 1, 14, [1, .74, .42], .30 * (g[0] < 0 ? lamps[0].x : lamps[0].y))
    // the way up from the metro: a tiled wall, a roof, a lit back
    const { x: m, front, back } = METRO, deep = front - back, mid = (front + back) / 2
    boxes.add(m, 1.06, front, 0, 3.0, 2.12, .12, .5, TILE); boxes.add(m, 2.15, front, 0, 3.0, .07, .16, 1, BRASS); boxes.add(m + .3, 2.72, mid, 0, 4.1, .2, deep + .5, .3, IRON); boxes.add(m + 2.15, 1.35, front, 0, .1, 2.7, .1, .3, IRON); boxes.add(m - 1.45, 2.4, front, 0, .1, .55, .1, .3, IRON)
    boxes.add(m + .3, 1.35, back, 0, 3.8, 2.7, .1, .6, CREAM.map(v => v * .72)); boxes.add(m - 1.55, 1.35, mid, 0, .1, 2.7, deep, .4, TILE); boxes.add(m + .3, 2.58, mid, 0, 3.4, .05, .12, 1.9, [1, .82, .55]); signs.add(m, 1.12, front + .08, 0, 1.15, 1.15, 1, 12, AMBER); glows.add(m + 1.4, 1.5, mid, 0, 3.6, 3.6, 1, 14, [1, .70, .38], .30)
    for (const b of [boxes, panes, signs, glows]) b.done(); void rule
  }
  dispose() { this.atlas.dispose(); for (const b of [this.boxes, this.panes, this.signs, this.glows]) b.dispose() }
}
/** x, z, height, radius: the glass globes in the lobby, as in tools/building.py */
const GLOBES = [[-9.9, -3.9, 3.35, .26], [-8.7, -2.2, 2.95, .2], [-7.4, -4.4, 3.6, .3], [-6.2, -2.7, 3.2, .22], [6.3, -4.2, 3.3, .24], [7.7, -2.4, 3.65, .3], [9.2, -3.9, 3.05, .22], [10.5, -2.6, 3.45, .2]]
