/** What grows on the banks: words out of the model's own vocabulary, standing like reeds. */
import * as T from 'three'
import { mapGlsl } from './ground'
import { skyGlsl, type Light } from './light'

const ROW = 16, CELL = 64
/** Draws the words on one sheet: sharp shape in red, a soft copy in green that gives the edge its light. */
export function sheetOf(words: readonly string[], font: string) {
  const size = ROW * CELL, sharp = pen(size), soft = pen(size); soft.shadowColor = '#fff'; soft.shadowBlur = 7; soft.shadowOffsetX = size * 2
  for (let i = 0; i < ROW * ROW; i++) {
    const word = words[i % words.length], x = (i % ROW + .5) * CELL, y = (Math.floor(i / ROW) + .5) * CELL; let px = 46
    for (const c of [sharp, soft]) { c.font = `600 ${px}px ${font}`; px = Math.min(px, px * 54 / c.measureText(word).width); c.font = `600 ${px}px ${font}` }
    // Stands on the bottom edge of its cell.
    sharp.fillText(word, x, y + CELL * .47 - px * .12); soft.fillText(word, x - size * 2, y + CELL * .47 - px * .12)
  }
  const a = sharp.getImageData(0, 0, size, size), b = soft.getImageData(0, 0, size, size); for (let i = 0; i < a.data.length; i += 4) { a.data[i] = a.data[i + 3]; a.data[i + 1] = b.data[i + 3]; a.data[i + 2] = 0; a.data[i + 3] = 255 }
  const t = new T.DataTexture(new Uint8Array(a.data.buffer), size, size, T.RGBAFormat); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
function pen(size: number) { const c = document.createElement('canvas'); c.width = c.height = size; const p = c.getContext('2d', { willReadFrequently: true })!; p.fillStyle = '#fff'; p.textAlign = 'center'; p.textBaseline = 'alphabetic'; return p }

export class Reeds {
  readonly mesh: T.Mesh
  readonly uniforms: Record<string, T.IUniform>
  private geometry = new T.InstancedBufferGeometry()
  constructor(light: Light, map: { uMap: T.IUniform; uFrame: T.IUniform; uPool: T.IUniform }, side: number, rings: number) {
    const cells = new Float32Array(side * side * rings * 3); let i = 0
    // Nearest first, so that near letters hide far ones cheaply.
    for (let r = 0; r < rings; r++) for (let y = side - 1; y >= 0; y--) for (let x = 0; x < side; x++) cells.set([x - side / 2, y - side / 2, r], i++ * 3)
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3)); this.geometry.setIndex([0, 1, 2, 2, 1, 3]); this.geometry.setAttribute('aCell', new T.InstancedBufferAttribute(cells, 3)); this.geometry.instanceCount = i
    this.uniforms = { ...light.uniforms, ...map, uSheet: { value: null }, uMiddle: { value: new T.Vector2() }, uSpace: { value: .5 }, uPart: { value: 0 }, uSide: { value: side }, uRings: { value: rings }, uTall: { value: 1 }, uClear: { value: Array.from({ length: 12 }, () => new T.Vector3(0, 0, 0)) } }
    this.mesh = new T.Mesh(this.geometry, new T.ShaderMaterial({ uniforms: this.uniforms, side: T.DoubleSide, alphaToCoverage: true, vertexShader: /* glsl */`
attribute vec3 aCell; uniform vec2 uMiddle; uniform float uSpace, uPart, uSide, uRings, uTall; uniform vec3 uClear[12]; uniform vec3 uEye; uniform float uTime; uniform sampler2D uNoise; varying vec2 vAt; varying vec4 vKind; varying vec3 vWorld, vPool;
${mapGlsl}
vec4 hash(vec2 p) { vec4 q = fract(vec4(p.xyx, p.y) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
void main() {
  float space = uSpace * exp2(aCell.z), half_ = uSide * .5 * space; vec2 cell = floor(uMiddle / space) + aCell.xy; vec4 h = hash(cell + aCell.z * 71.);
  vec2 p = (cell + .15 + .7 * h.xy) * space; vec2 from = abs(p - uMiddle);
  float edge = max(from.x, from.y), size = 1.;
  // Each ring leaves room for the finer one inside it; the finest and the outermost come and go with the height of the eye.
  if (aCell.z > .5) size *= step(half_ * .5 * .96, edge);
  size *= smoothstep(half_, half_ * .86, edge); if (aCell.z < .5) size *= 1. - uPart; if (aCell.z > uRings - 1.5) size *= mix(.4, 1., uPart);
  float d = bank(p), grow = texture2D(uNoise, p * .035).r, lush = smoothstep(.05, .75, d);
  size *= step(.10 + .22 * h.z, d) * mix(.42, 1., lush) * (.42 + 1.0 * grow) * (.62 + .75 * h.w * h.w) * uTall;
  for (int i = 0; i < 12; i++) size *= smoothstep(uClear[i].z * .55, uClear[i].z, length(p - uClear[i].xy));
  size *= pow(space / .5, .74); if (h.w > .93) size *= 1.35;
  vec3 look = uEye - vec3(p.x, 0., p.y); float l = length(look); look /= l; size *= smoothstep(2.2, 4.6, l);
  float yaw = atan(look.x, look.z) + (h.z - .5) * .7; vec3 right = vec3(cos(yaw), 0., -sin(yaw)), up = normalize(mix(vec3(0., 1., 0.), normalize(cross(look, vec3(cos(yaw), 0., -sin(yaw)))), .22 + .5 * look.y));
  float sway = (sin(uTime * 1.1 + p.x * .5 + p.y * .35) + .6 * sin(uTime * 2.3 + p.x * 1.7)) * .045 * position.y;
  vec3 at = vec3(p.x, -.02, p.y) + (right * (position.x + sway) + up * position.y) * size * .96;
  float n = floor(h.x * 97. + h.y * 159.); vAt = (vec2(mod(n, ${ROW}.), floor(n / ${ROW}.)) + vec2(position.x + .5, 1. - position.y)) / ${ROW}.;
  vKind = vec4(position.y, h.w, smoothstep(.32, .68, texture2D(uNoise, p * .021 + .2).g), size); vWorld = at; vPool = poolAt(p); gl_Position = size < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
}`, fragmentShader: /* glsl */`
uniform sampler2D uSheet; uniform vec3 uFoot, uReed, uReedToo, uEdge, uLampAt; uniform float uLamp; varying vec2 vAt; varying vec4 vKind; varying vec3 vWorld, vPool;
${skyGlsl}
void main() {
  vec4 s = texture2D(uSheet, vAt); if (s.r < .12) discard;
  vec2 px = vec2(1. / ${ROW * CELL}.); vec2 slope = vec2(texture2D(uSheet, vAt - vec2(px.x * 2., 0.)).g - texture2D(uSheet, vAt + vec2(px.x * 2., 0.)).g, texture2D(uSheet, vAt + vec2(0., px.y * 2.)).g - texture2D(uSheet, vAt - vec2(0., px.y * 2.)).g);
  vec3 view = normalize(vWorld - uEye); float into = max(dot(view, uSun), 0.), edge = smoothstep(.86, .50, s.g);
  vec3 c = mix(uFoot, mix(uReed, uReedToo, smoothstep(.25, .75, vKind.z + (vKind.y - .5) * .5)) * (.55 + 1.1 * vKind.y), smoothstep(.0, .75, vKind.x));
  // Light from behind runs along the upper edges.
  c += uEdge * edge * (.05 + .95 * max(slope.y * 2.2 + slope.x * sign(uSun.x - view.x) * 1.1, 0.)) * (.10 + .90 * into * into * into * into) * smoothstep(.05, .8, vKind.x);
  vec3 away = vWorld - uLampAt; c += vec3(1., .50, .16) * uLamp * .55 / (1. + 1.3 * dot(away, away)) * (.4 + edge);
  c += vPool * (.10 + .55 * edge) * (.4 + .6 * vKind.x); c *= 1. - .62 * uAbove;
  gl_FragColor = vec4(far(c, vWorld), clamp((s.r - .12) * 1.5, 0., 1.));
}` })); this.mesh.frustumCulled = false
  }
  /** Centres the growth in front of the eye; higher up it stands further apart. */
  stand(x: number, z: number, height: number, low: number, space: number) { const level = Math.max(0, Math.log2(height / low)), whole = Math.floor(level); this.uniforms.uMiddle.value.set(x, z); this.uniforms.uSpace.value = space * 2 ** whole; this.uniforms.uPart.value = level - whole }
  set sheet(t: T.Texture) { this.uniforms.uSheet.value?.dispose(); this.uniforms.uSheet.value = t }
  dispose() { this.uniforms.uSheet.value?.dispose(); this.geometry.dispose(); (this.mesh.material as T.Material).dispose() }
}
