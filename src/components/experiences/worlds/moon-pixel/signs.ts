/** Road signs, painted on a canvas and mounted on a steel gantry. */
import * as T from 'three'
import type { Sign } from './route'

const FONT = '"PingFang SC","Noto Sans SC","Microsoft YaHei",Inter,Arial,sans-serif'
const TONES = { green: ['#0b7a4b', '#086a40', '#fff'], brown: ['#7a4420', '#69391a', '#fff'], blue: ['#1257a8', '#0d4a92', '#fff'], yellow: ['#f0b71d', '#dfa613', '#14120c'], limit: ['#f4f4f0', '#e6e6e0', '#141414'] } as const
export const RATIO = 2
function fit(c: CanvasRenderingContext2D, text: string, size: number, width: number, weight = 700) { let s = size; do { c.font = `${weight} ${s}px ${FONT}`; s -= 4 } while (c.measureText(text).width > width && s > 20); return s + 4 }

export function paintSign(sign: Sign, english: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), W = canvas.width = 1280, H = canvas.height = W / RATIO, c = canvas.getContext('2d')!, [base, low, ink] = TONES[sign.tone]
  const box = (x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
  c.textAlign = 'center'; c.textBaseline = 'middle'
  if (sign.tone === 'limit') {
    const [speed, foot] = sign.rows, r = H * .385
    c.fillStyle = '#c4161c'; c.beginPath(); c.arc(W / 2, r + 6, r, 0, 7); c.fill(); c.fillStyle = '#f7f7f3'; c.beginPath(); c.arc(W / 2, r + 6, r * .8, 0, 7); c.fill()
    c.fillStyle = ink; fit(c, speed.en, 150, r * 1.42, 800); c.fillText(speed.en, W / 2, r - 14); c.font = `700 58px ${FONT}`; c.fillText('km/s', W / 2, r + 82)
    c.fillStyle = TONES.green[0]; box(110, H - 122, W - 220, 116, 18); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; box(120, H - 112, W - 240, 96, 12); c.stroke()
    const text = english ? foot.en : foot.zh; c.fillStyle = '#fff'; fit(c, text, 60, W - 300); c.fillText(text, W / 2, H - 62)
  } else {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, base); g.addColorStop(1, low); c.fillStyle = g; box(2, 2, W - 4, H - 4, 44); c.fill()
    // The board is made of upright strips riveted together.
    for (let x = W / 4; x < W - 9; x += W / 4) { c.fillStyle = '#0000001c'; c.fillRect(x, 2, 3, H - 4); c.fillStyle = '#ffffff14'; c.fillRect(x + 3, 2, 2, H - 4) }
    c.strokeStyle = ink; c.lineWidth = 11; box(20, 20, W - 40, H - 40, 32); c.stroke(); c.fillStyle = ink
    const rows = sign.rows, wide = W - 150
    const split = (text: string) => text.split('　')
    rows.forEach((row, i) => {
      const y = H * (i ? .72 : .28), text = english ? row.en : row.zh, parts = split(text), size = english ? 128 : 134
      if (parts.length > 1) {
        const joined = parts.join('  '), s = fit(c, joined, size, wide); c.font = `700 ${s}px ${FONT}`
        c.textAlign = 'left'; c.fillText(parts[0], 76, y - (english ? 0 : 22)); c.textAlign = 'right'; c.fillText(parts[1], W - 76, y - (english ? 0 : 22)); c.textAlign = 'center'
      } else { fit(c, text, size, wide); c.fillText(text, W / 2, y - (english ? 0 : 22)) }
      if (!english) { const small = row.en.replace('　', '  ·  '); fit(c, small, 50, wide, 600); c.fillText(small, W / 2, y + 74) }
    })
    c.globalAlpha = .55; c.fillRect(64, H / 2 - 3, W - 128, 5); c.globalAlpha = 1
  }
  return canvas
}

const STEEL = new T.Color('#8d949b')
/** Lit from behind the traveller by the Sun, with a cool rest of light from the sky. */
export const litMaterial = (options: { map?: T.Texture; colour?: T.Color; shine?: number } = {}) => new T.ShaderMaterial({
  transparent: true, defines: options.map ? { MAPPED: 1 } : {},
  uniforms: { uMap: { value: options.map ?? null }, uColour: { value: options.colour ?? new T.Color('#fff') }, uShow: { value: 1 }, uShine: { value: options.shine ?? .3 }, uLight: { value: 1 } },
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vAt; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */`uniform sampler2D uMap; uniform vec3 uColour; uniform float uShow, uShine, uLight; varying vec2 vUv; varying vec3 vN, vAt;
void main() {
  vec3 n = normalize(vN), v = -normalize(vAt), l = normalize(vec3(.28, .34, 1.)); vec4 base = vec4(uColour, 1.);
  #ifdef MAPPED
    base = texture2D(uMap, vUv); if (base.a < .02) discard;
  #endif
  float sun = max(dot(n, l), 0.), h = pow(clamp(dot(n, normalize(l + v)), 0., 1.), 26.);
  gl_FragColor = vec4(base.rgb * (sun * .98 + .05 + .05 * max(n.y, 0.)) * uLight + vec3(1., .95, .86) * h * uShine * uLight, base.a * uShow);
}`,
})

export class SignPost {
  readonly group = new T.Group()
  private texture: T.CanvasTexture
  private face: T.ShaderMaterial
  private steel = litMaterial({ colour: STEEL, shine: .5 })
  private parts: T.BufferGeometry[] = []
  constructor(sign: Sign, readonly size: number, english: boolean, anisotropy: number) {
    this.texture = new T.CanvasTexture(paintSign(sign, english)); this.texture.colorSpace = T.SRGBColorSpace; this.texture.anisotropy = anisotropy
    this.face = litMaterial({ map: this.texture, shine: .015 })
    const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => { this.parts.push(g); const mesh = new T.Mesh(g, m); mesh.position.set(x, y, z); this.group.add(mesh); return mesh }
    const w = 2.1, h = w / RATIO, low = .62, mid = low + h / 2, limit = sign.tone === 'limit'
    add(new T.PlaneGeometry(w, h), this.face, 0, mid, 0)
    const tube = (r: number, l: number) => new T.CylinderGeometry(r, r, l, 12)
    if (limit) for (const x of [-.5, .5]) add(tube(.028, 1.6), this.steel, x, .72, -.06)
    else {
      // Gantry: two legs, and a truss across that carries the board.
      for (const x of [-1.42, 1.42]) { add(tube(.05, 2.05), this.steel, x, .86, -.12); add(tube(.05, 2.05), this.steel, x, .86, -.34); for (let y = 0; y < 5; y++) { const b = add(tube(.016, .3), this.steel, x, .1 + y * .4, -.23); b.rotation.x = Math.PI / 2 + (y % 2 ? .7 : -.7) } }
      for (const [y, z] of [[1.86, -.12], [1.86, -.34], [1.6, -.12], [1.6, -.34]]) add(tube(.026, 2.9), this.steel, 0, y, z).rotation.z = Math.PI / 2
      for (let i = 0; i < 12; i++) { const b = add(tube(.013, .36), this.steel, -1.3 + i * .236, 1.73, -.12); b.rotation.z = i % 2 ? .72 : -.72; const d = add(tube(.012, .22), this.steel, -1.3 + i * .236, 1.86, -.23); d.rotation.x = Math.PI / 2 }
      for (const x of [-.7, 0, .7]) add(new T.BoxGeometry(.05, h * .98, .035), this.steel, x, mid, -.035)
    }
    this.group.scale.setScalar(size / 2.1)
  }
  show(value: number, light = 1) { this.group.visible = value > .01; this.face.uniforms.uShow.value = value; this.steel.uniforms.uShow.value = value; this.face.uniforms.uLight.value = light; this.steel.uniforms.uLight.value = light }
  dispose() { this.texture.dispose(); this.face.dispose(); this.steel.dispose(); this.parts.forEach(g => g.dispose()) }
}
