/** One cell, in millimetres: the steel can comes off, and the 79 cm of foil inside unrolls. The layers have their measured thickness. */
import * as T from 'three'
import { CELL, CORE_MM, TURN } from './model'
import { clamp, ease, mix, release, rolledMetal, type Stuff } from './studio'

const R = CELL.canMm / 2, ROLL = CELL.rollMm / 2, LOW = 2.4, TOP = 65.6, num = (v: number) => v.toFixed(5)
/** How much of the strip is pulled out, of 790 mm. */
export const PULLED = 300
/** The radius of what is still wound up, from the area of the strip that left. */
export const left = (pulled: number) => Math.sqrt(Math.max(CORE_MM ** 2, ROLL ** 2 - pulled * TURN / 1000 / Math.PI))

/** Colour of the winding at a radius (mm) and an angle: copper, graphite, separator, cathode, aluminium and back; metal in w. */
const WINDING = /* glsl */`uniform float uOuter, uTurn; varying vec3 vMm;
vec4 winding(float r, float angle, float width) {
  float turn = (uOuter - r) / ${num(TURN / 1000)} + angle / 6.28318, um = fract(turn) * ${num(TURN)}, w = max(width * 1000., .6), k[8]; vec4 c = vec4(0.); float sum = 0.;
  vec4 cu = vec4(.95, .45, .2, 1.), gr = vec4(.03, .031, .036, .35), se = vec4(.86, .88, .9, 0.), ca = vec4(.02, .022, .04, 0.), al = vec4(.86, .88, .9, 1.);
  k[0] = ${num(CELL.copper)}; k[1] = ${num(CELL.graphite)}; k[2] = ${num(CELL.separator)}; k[3] = ${num(CELL.cathode)}; k[4] = ${num(CELL.aluminium)}; k[5] = k[3]; k[6] = k[2]; k[7] = k[1]; float at = 0.;
  // Every layer counts for as much of the pixel as it covers, so that the thin ones never flicker.
  for (int j = 0; j < 8; j++) { vec4 t = j == 0 ? cu : j == 1 || j == 7 ? gr : j == 2 || j == 6 ? se : j == 4 ? al : ca; for (int s = -1; s <= 1; s++) { float o = float(s) * ${num(TURN)}, a = max(at + o, um - w * .5), b = min(at + k[j] + o, um + w * .5), part = max(b - a, 0.); c += t * part; sum += part; } at += k[j]; }
  return c / max(sum, 1e-4);
}`

/** A strip that follows a line drawn from above: `inner` to `outer` is its thickness, `low` to `high` its width. */
class Strip {
  readonly mesh: T.Mesh
  private position: T.BufferAttribute
  private normal: T.BufferAttribute
  constructor(material: T.Material, readonly count: number, private inner: number, private outer: number, private low: number, private high: number) {
    const g = new T.BufferGeometry(), faces: number[] = [], uv: number[] = [], n = count
    this.position = new T.BufferAttribute(new Float32Array((n * 8 + 4) * 3), 3).setUsage(T.DynamicDrawUsage); this.normal = new T.BufferAttribute(new Float32Array((n * 8 + 4) * 3), 3).setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) uv.push(i / n * 4, [0, 1, 1, 1, 1, 0, 0, 0][k])
    uv.push(0, 0, 0, 1, 0, 1, 0, 0)
    for (let i = 0; i + 1 < n; i++) for (const k of [0, 2, 4, 6]) { const a = i * 8 + k, b = a + 1, c = a + 8, d = a + 9; faces.push(a, c, b, b, c, d) }
    faces.push(n * 8, n * 8 + 2, n * 8 + 1, n * 8, n * 8 + 3, n * 8 + 2)
    g.setAttribute('position', this.position); g.setAttribute('normal', this.normal); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(faces)
    this.mesh = new T.Mesh(g, material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
  }
  /** `line` holds x, z and heading; the strip covers its share from `a` to `b`. */
  lay(line: Float32Array, points: number, a: number, b: number) {
    const p = this.position, q = this.normal, { count: n, inner, outer, low, high } = this
    let x = 0, z = 0, t = 0
    for (let i = 0; i < n; i++) {
      const f = mix(a, b, i / (n - 1)) * (points - 1), j = Math.min(points - 2, Math.floor(f)), s = f - j
      x = mix(line[j * 3], line[j * 3 + 3], s); z = mix(line[j * 3 + 1], line[j * 3 + 4], s); t = mix(line[j * 3 + 2], line[j * 3 + 5], s)
      const nx = -Math.sin(t), nz = Math.cos(t), at = i * 8, put = (k: number, o: number, y: number, ax: number, ay: number, az: number) => { p.setXYZ(at + k, x + nx * o, y, z + nz * o); q.setXYZ(at + k, ax, ay, az) }
      put(0, outer, low, nx, 0, nz); put(1, outer, high, nx, 0, nz); put(2, outer, high, 0, 1, 0); put(3, inner, high, 0, 1, 0); put(4, inner, high, -nx, 0, -nz); put(5, inner, low, -nx, 0, -nz); put(6, inner, low, 0, -1, 0); put(7, outer, low, 0, -1, 0)
    }
    const nx = -Math.sin(t), nz = Math.cos(t), ex = Math.cos(t), ez = Math.sin(t), end = n * 8
    ;[[outer, low], [outer, high], [inner, high], [inner, low]].forEach(([o, y], k) => { p.setXYZ(end + k, x + nx * o, y, z + nz * o); q.setXYZ(end + k, ex, 0, ez) })
    p.needsUpdate = q.needsUpdate = true
  }
}

const POINTS = 180
type Sheet = { fan: number; curl: number; short: number; strips: Array<{ strip: Strip; bare: number }>; line: Float32Array }

function etching() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d')!
  g.clearRect(0, 0, 1024, 256); g.fillStyle = '#1b2024'; g.font = '600 62px ui-monospace, Menlo, monospace'; g.fillText('21700', 300, 92); g.font = '400 42px ui-monospace, Menlo, monospace'; g.fillText('3.6 V   5.0 Ah   18 Wh', 300, 168)
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) if (!x || y === 13 || (x * 7 + y * 13 + x * y * 3) % 5 < 2) g.fillRect(96 + x * 11, 40 + y * 11, 10, 10)
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return map
}

export class Roll {
  readonly group = new T.Group()
  private can = new T.Group()
  private wound = new T.Group()
  private sheets: Sheet[] = []
  private free = new T.Group()
  private u = { uOuter: { value: ROLL }, uTurn: { value: 0 } }
  private side: T.Mesh
  private top: T.Mesh
  private mark = etching()
  private was = -1

  constructor(s: Stuff, light: boolean) {
    const round = light ? 64 : 128, solid = (g: T.BufferGeometry, m: T.Material, into: T.Object3D) => { const mesh = new T.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; into.add(mesh); return mesh }
    const lathe = (line: Array<[number, number]>) => new T.LatheGeometry(line.map(p => new T.Vector2(...p)), round)
    const steel = s.steel.clone(); steel.roughness = .19; steel.bumpMap = s.rolled; steel.bumpScale = .12; steel.side = T.DoubleSide
    const shell = solid(lathe([[0, 0], [9.5, 0], [10.1, .12], [10.4, .45], [R, 1.1], [R, 61.8], [10.42, 62.4], [9.95, 63], [9.6, 63.6], [9.5, 64.1], [9.6, 64.6], [9.95, 65.1], [10.4, 65.6], [R, 66.1], [R, 68.3], [10.4, 68.9], [10.05, 69.25], [9.5, 69.3], [9.05, 69.15]]), steel, this.can); shell.userData.own = steel
    solid(lathe([[9.1, 69.1], [8.9, 69.32], [7.1, 69.32], [6.4, 69.05], [6.2, 68.8]]), s.blue, this.can)
    solid(lathe([[6.5, 69], [6.3, 69.5], [5.9, 70.1], [5.5, 70.35], [4.6, 70.4], [4.4, 70.3], [4.2, 70.4], [0, 70.42]]), steel, this.can)
    for (let k = 0; k < 3; k++) { const vent = solid(new T.CapsuleGeometry(.42, 1.7, 4, 10).rotateZ(Math.PI / 2).scale(1, .3, 1), s.plastic, this.can), a = k * 2.0944; vent.position.set(Math.cos(a) * 5.35, 70.28, -Math.sin(a) * 5.35); vent.rotation.y = a + Math.PI / 2 }
    const ink = new T.MeshPhysicalMaterial({ map: this.mark, transparent: true, opacity: .62, roughness: .6, metalness: .4, envMap: s.steel.envMap, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), words = new T.Mesh(new T.CylinderGeometry(R + .012, R + .012, 11, 64, 1, true, -.95, 2.1), ink); words.position.y = 17; words.userData.own = ink; this.can.add(words)

    // What is still wound up. Its top is drawn turn by turn; the rest is the bare copper of the last turn.
    const copper = rolledMetal(s.copper, 19, .1), silver = rolledMetal(s.aluminium, 21, .1), coat = s.graphite.clone(); coat.bumpScale = .3
    this.side = solid(new T.CylinderGeometry(1, 1, TOP - LOW, round, 1, true).translate(0, (TOP + LOW) / 2, 0), copper, this.wound); this.side.userData.own = copper
    const face = new T.MeshPhysicalMaterial({ roughness: .5, metalness: 0, envMap: s.steel.envMap })
    face.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.u)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = vec3(position.x * uOuter, position.y, position.z * uOuter);').replace('void main() {', 'uniform float uOuter;\nvoid main() {')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${WINDING}`).replace('#include <map_fragment>', `float rr = length(vMm.xz), aa = atan(vMm.z, vMm.x) + uTurn, px = length(vec2(dFdx(rr), dFdy(rr))); vec4 wind = winding(rr, aa, px); diffuseColor.rgb = wind.rgb;`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wind.w;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.62, .3, wind.w);')
    }
    this.top = solid(new T.RingGeometry(.001, 1, round, 40).rotateX(-Math.PI / 2).translate(0, TOP, 0), face, this.wound); this.top.userData.own = face
    solid(new T.CylinderGeometry(CORE_MM * .86, CORE_MM * .86, .3, 40).translate(0, TOP + .02, 0), s.plastic, this.wound); solid(new T.TorusGeometry(CORE_MM * .87, .12, 8, 48).rotateX(Math.PI / 2).translate(0, TOP + .1, 0), s.white, this.wound)

    // The four sheets that come off it, from the outside in. Near their ends both foils are bare: that is where the current leaves.
    const n = light ? 110 : 170, sheet = (fan: number, curl: number, short: number, list: Array<[T.Material, number, number, number, number, number]>) => this.sheets.push({ fan, curl, short, line: new Float32Array(POINTS * 3), strips: list.map(([m, a, b, low, high, bare]) => { const strip = new Strip(m, n, a, b, low, high); this.free.add(strip.mesh); return { strip, bare } }) })
    sheet(1, .5, 152, [[copper, -.028, .028, LOW, TOP, 0], [coat, .028, .112, LOW + 1.1, TOP - 1.1, 46], [coat, -.112, -.028, LOW + 1.1, TOP - 1.1, 50]])
    sheet(.34, .3, 112, [[s.separator, -.022, .022, LOW - 1, TOP + 1.1, 0]])
    sheet(-.34, -.2, 36, [[silver, -.028, .028, LOW, TOP, 0], [s.cathode, .028, .103, LOW + 1.3, TOP - 1.3, 44], [s.cathode, -.103, -.028, LOW + 1.3, TOP - 1.3, 40]])
    sheet(-1, -.5, 0, [[s.separator, -.022, .022, LOW - 1, TOP + 1.1, 0]])
    this.sheets[2].strips[0].strip.mesh.userData.own = silver; this.sheets[0].strips[1].strip.mesh.userData.own = coat; this.group.add(this.can, this.wound, this.free)
  }

  /** `bare` 0 to 1 takes the can off; `out` 0 to 1 pulls the strip. */
  set(bare: number, out: number) {
    this.can.position.y = 118 * bare ** 1.6; this.can.visible = bare < .995; this.wound.visible = bare > .001
    const pulled = PULLED * out, outer = left(pulled); this.side.scale.set(outer, 1, outer); this.top.scale.set(outer, 1, outer); this.u.uOuter.value = outer
    this.free.visible = pulled > 2; if (!this.free.visible || Math.abs(this.was - pulled) < .02) return
    this.was = pulled; this.u.uTurn.value = -(ROLL - outer) / (TURN / 1000) * Math.PI * 2
    this.sheets.forEach((sheet, k) => {
      const long = Math.max(3, pulled - sheet.short * ease(.1, .9, out)), step = long / (POINTS - 1), { line } = sheet; let x = 0, z = outer - .05 - k * .1, t = 0
      for (let i = 0; i < POINTS; i++) {
        const u = i / (POINTS - 1), s = u * long / PULLED, open = ease(.04, 1, s) * s
        t = 1.02 * Math.sin(s * 6.1) * ease(0, .12, s) + sheet.fan * .2 * open * out + sheet.curl * ease(.82, 1.04, u) * .5 * out
        line[i * 3] = x; line[i * 3 + 1] = z; line[i * 3 + 2] = t; x += Math.cos(t) * step; z += Math.sin(t) * step
      }
      for (const { strip, bare: naked } of sheet.strips) strip.lay(line, POINTS, 0, clamp(1 - naked * ease(.2, .7, out) / long, .02, 1))
    })
  }
  dispose() { release(this.group); this.mark.dispose() }
}
