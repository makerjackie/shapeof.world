/** Microtubules: thirteen rows of tubulin around a hollow middle. They lie along x and never end. */
import * as T from 'three'
import { STEP } from './gait'
import { geometry, grow, type Part } from './molecules'
import { pigment } from './press'
import { dyes } from './palette'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
export class Road {
  readonly group = new T.Group()
  private made: { dispose(): void }[] = []
  private uniforms = { uBase: { value: 0 }, uA: { value: rgb(dyes.road[0]) }, uB: { value: rgb(dyes.road[1]) } }
  constructor(parts: Part[], fine: number, lines: { y: number; z: number; long: number; near?: number; turn?: number }[]) {
    const { turn, rise } = parts[0] as unknown as { turn: number; rise: number }
    const shape = { fine: geometry(grow(parts, { step: fine, blur: 0.23, level: 1.6 })), mid: geometry(grow(parts, { step: 0.75, blur: 0.42, level: 5 })), far: geometry(grow(parts, { step: 1.3, blur: 0.7, level: 10 })) }
    const material = pigment({
      uniforms: this.uniforms, attrs: 'in vec4 iRow; in vec2 iLine;', head: 'uniform float uBase; uniform vec3 uA, uB;',
      place: /* glsl */`float a = iRow.y; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a)); at.yz = r * at.yz; out_.yz = r * out_.yz; at += vec3(iRow.x, iLine.xy);
        float who = iRow.z + uBase; vId = 20. + mod(who * 13. + iRow.w, 97.) * 2. + vTone; vHue = vec4(mix(uA, uB, vTone) * (.93 + .11 * hash1(vId * 1.7 + iLine.x)), 0.);`,
      dye: 'col = vHue.rgb;',
    })
    this.made.push(material, shape.fine, shape.mid, shape.far)
    const lists: Record<keyof typeof shape, number[]> = { fine: [], mid: [], far: [] }
    for (const line of lines) for (let k = -Math.ceil(line.long); k <= line.long; k++) for (let row = 0; row < 13; row++) {
      const away = Math.abs(k), level = line.near === undefined ? 'far' : away < line.near ? 'fine' : away < line.near * 2.6 ? 'mid' : 'far', a = row * turn + (line.turn ?? 0)
      // The side turned away from the eye is never seen.
      if (Math.cos(a) * 0.5 + Math.sin(a) * 0.86 < -0.42) continue
      lists[level].push(k * STEP + row * rise, a, k, row, line.y, line.z)
    }
    for (const level of ['fine', 'mid', 'far'] as const) {
      const data = lists[level], n = data.length / 6; if (!n) continue
      const g = new T.InstancedBufferGeometry(); g.index = shape[level].index; for (const name of Object.keys(shape[level].attributes)) g.setAttribute(name, shape[level].getAttribute(name))
      const all = new T.InstancedInterleavedBuffer(new Float32Array(data), 6); g.setAttribute('iRow', new T.InterleavedBufferAttribute(all, 4, 0)); g.setAttribute('iLine', new T.InterleavedBufferAttribute(all, 2, 4)); g.instanceCount = n
      const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; this.group.add(mesh); this.made.push(g)
    }
  }
  update(scroll: number) { const base = Math.floor(scroll / STEP); this.uniforms.uBase.value = ((base % 9700) + 9700) % 9700; this.group.position.x = -(scroll - base * STEP) }
  dispose() { for (const m of this.made) m.dispose() }
}
