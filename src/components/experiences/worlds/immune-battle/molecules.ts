/**
 * Unpacks the measured proteins and grows a skin around their points. The file
 * holds nothing but points (see `tools/build-molecules.mjs`), in nanometres.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type Quaternion } from 'three'
import packed from './art/molecules.bin?url'
import { surface, type Light } from './light'
import { skin } from './mesh'

export type Part = { name: string; count: number; fine?: boolean; copies?: number; points: Float32Array }

export function unpack(raw: Uint8Array): Map<string, Part> {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), start = 4 + view.getUint32(0, true)
  const { quantum, parts } = JSON.parse(new TextDecoder().decode(raw.subarray(4, start))) as { quantum: number; parts: Omit<Part, 'points'>[] }
  const total = parts.reduce((sum, part) => sum + part.count, 0), found = new Map<string, Part>()
  let at = 0
  for (const part of parts) {
    const points = new Float32Array(part.count * 3)
    for (let k = 0; k < 3; k++) for (let i = 0, sum = 0; i < part.count; i++) { sum += (raw[start + k * total + at + i]! | raw[start + (k + 3) * total + at + i]! << 8) << 16 >> 16; points[i * 3 + k] = sum * quantum }
    found.set(part.name, { ...part, points }); at += part.count
  }
  return found
}
export async function loadMolecules() {
  const answer = await fetch(packed); if (!answer.ok) throw new Error(`molecules: ${answer.status}`)
  let raw = new Uint8Array(await answer.arrayBuffer())
  // Some servers unpack it on the way.
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  return unpack(raw)
}

/** One smooth skin around a set of parts. `tones` colours each part; `copies` turns the whole around the y axis. */
export function grow(parts: Part[], { step, blur, level, tones = parts.map(() => 0), copies = 1 }: { step: number; blur: number; level: number; tones?: number[]; copies?: number }) {
  const position: number[] = [], normal: number[] = [], open: number[] = [], tone: number[] = [], index: number[] = []
  parts.forEach((part, which) => {
    const { points } = part, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], edge = blur * 3 + step * 2
    for (let i = 0; i < points.length; i++) { const k = i % 3; low[k] = Math.min(low[k]!, points[i]!); high[k] = Math.max(high[k]!, points[i]!) }
    const size = [0, 1, 2].map(k => Math.ceil((high[k]! - low[k]! + edge * 2) / step) + 1) as [number, number, number], from = low.map(v => v - edge) as [number, number, number], [nx, ny, nz] = size, field = new Float32Array(nx * ny * nz), reach = Math.ceil(blur * 2.8 / step)
    for (let i = 0; i < points.length; i += 3) {
      const px = (points[i]! - from[0]) / step, py = (points[i + 1]! - from[1]) / step, pz = (points[i + 2]! - from[2]) / step, cx = Math.round(px), cy = Math.round(py), cz = Math.round(pz), s = step * step / (2 * blur * blur)
      for (let z = Math.max(0, cz - reach); z <= Math.min(nz - 1, cz + reach); z++) for (let y = Math.max(0, cy - reach); y <= Math.min(ny - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach); x <= Math.min(nx - 1, cx + reach); x++) field[x + nx * (y + ny * z)]! += Math.exp(-((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) * s)
    }
    const dense = field.slice(); for (let i = 0; i < field.length; i++) field[i]! -= level
    const made = skin({ size, low: from, step, field }), at = made.getAttribute('position'), n = made.getAttribute('normal'), first = position.length / 3
    const thick = (x: number, y: number, z: number) => { const i = Math.round((x - from[0]) / step), j = Math.round((y - from[1]) / step), l = Math.round((z - from[2]) / step); return i < 0 || j < 0 || l < 0 || i >= nx || j >= ny || l >= nz ? 0 : Math.min(1, dense[i + nx * (j + ny * l)]! / level) }
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), z = at.getZ(i), u = n.getX(i), v = n.getY(i), w = n.getZ(i)
      let shut = 0; for (const d of [0.45, 0.9, 1.6]) shut += thick(x + u * d, y + v * d, z + w * d)
      position.push(x, y, z); normal.push(u, v, w); open.push(Math.max(0.12, 1 - shut * 0.42)); tone.push(tones[which]!)
    }
    for (const i of made.getIndex()!.array) index.push(first + i)
    made.dispose()
  })
  const once = position.length / 3, faces = index.length
  for (let c = 1; c < copies; c++) {
    const turn = c / copies * Math.PI * 2, cos = Math.cos(turn), sin = Math.sin(turn), spun = (list: number[], i: number) => list.push(list[i * 3]! * cos + list[i * 3 + 2]! * sin, list[i * 3 + 1]!, -list[i * 3]! * sin + list[i * 3 + 2]! * cos)
    for (let i = 0; i < once; i++) { spun(position, i); spun(normal, i); open.push(open[i]!); tone.push(tone[i]!) }
    for (let i = 0; i < faces; i++) index.push(index[i]! + c * once)
  }
  const made = new BufferGeometry()
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['aOpen', open, 1], ['aTone', tone, 1]] as const) made.setAttribute(name, new BufferAttribute(new Float32Array(list), size))
  made.setIndex(position.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(index), 1) : new BufferAttribute(new Uint16Array(index), 1))
  return made
}

/** Many copies of one shape, each with a place, a turn, a size and a glow. */
export function createCopies(light: Light, shape: BufferGeometry, most: number, colours: [string, string], look: { rough?: number; sway?: number } = {}) {
  const geometry = new InstancedBufferGeometry(); geometry.index = shape.index; for (const name of Object.keys(shape.attributes)) geometry.setAttribute(name, shape.getAttribute(name))
  const place = new InstancedBufferAttribute(new Float32Array(most * 4), 4), turn = new InstancedBufferAttribute(new Float32Array(most * 4), 4), glow = new InstancedBufferAttribute(new Float32Array(most), 1)
  for (const [name, list] of [['iPlace', place], ['iTurn', turn], ['iGlow', glow]] as const) { list.setUsage(DynamicDrawUsage); geometry.setAttribute(name, list) }
  geometry.instanceCount = 0; geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
  const from = { value: new Vector3() }, to = { value: new Vector3() }, colour = (hex: string, into: Vector3) => { const n = parseInt(hex.slice(1), 16), part = (s: number) => { const v = (n >> s & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; into.set(part(16), part(8), part(0)) }
  colour(colours[0], from.value); colour(colours[1], to.value)
  const material = surface(light, {
    uniforms: { uFrom: from, uTo: to, uRough: { value: look.rough ?? 0.25 } },
    vertexShader: /* glsl */ `attribute float aOpen, aTone, iGlow; attribute vec4 iPlace, iTurn; varying vec3 vNormal, vView, vOwn; varying float vOpen, vTone, vGlow;
      void main() { vec4 seen = modelViewMatrix * vec4(iPlace.xyz + spin(iTurn, position) * iPlace.w, 1.); vNormal = normalMatrix * spin(iTurn, normal); vView = -seen.xyz; vOwn = position; vOpen = aOpen; vTone = aTone; vGlow = iGlow; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; varying float vOpen, vTone, vGlow; uniform vec3 uFrom, uTo; uniform float uRough;
      void main() { vec3 n = normalize(vNormal), v = normalize(vView), b = bumps(vOwn * 2.4); n = normalize(n - (b - dot(b, n) * n) * uRough);
        vec3 colour = mix(uFrom, uTo, vTone) * (.9 + .2 * cloud(vOwn * .9)); vec3 c = lit(colour, n, v, vOpen, .25); c += colour * vGlow * (.35 + 1.2 * pow(1. - clamp(dot(n, v), 0., 1.), 2.));
        gl_FragColor = vec4(haze(c, length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const mesh = new Mesh(geometry, material); mesh.frustumCulled = false
  let used = 0
  const made = {
    mesh, shape,
    colour(first: string, second: string) { colour(first, from.value); colour(second, to.value) },
    clear() { used = 0 },
    add(at: Vector3, q: Quaternion, size = 1, shine = 0) { if (used >= most) return; place.setXYZW(used, at.x, at.y, at.z, size); turn.setXYZW(used, q.x, q.y, q.z, q.w); glow.setX(used, shine); used++ },
    done() { geometry.instanceCount = used; for (const list of [place, turn, glow]) { list.clearUpdateRanges(); list.addUpdateRange(0, used * list.itemSize); list.needsUpdate = true } },
    dispose() { geometry.dispose(); shape.dispose(); material.dispose() },
  }
  return made
}
