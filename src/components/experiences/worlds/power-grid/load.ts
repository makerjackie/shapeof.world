import * as T from 'three'

/** The pictures hold sqrt(v / (1 + v)), so a lamp keeps its real brightness. The shaders undo it. */
export const BRIGHT = 'vec3 bright(vec3 c) { c *= c; return c / max(1. - c, .004); }'
/** Film-like response, and a little noise so dusk skies do not band. */
export const FINISH = `
vec3 finish(vec3 x, vec2 at) {
  x = max(x, 0.); x = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
  x = mix(x * 12.92, 1.055 * pow(max(x, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, x));
  return x + (fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715)))) - .5) / 255.;
}`
export const HASH = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .103, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return v; }`

const pictures = new T.TextureLoader()
export function picture(url: string, onReady?: () => void) {
  const t = pictures.load(url, () => onReady?.())
  t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.wrapS = t.wrapT = T.ClampToEdgeWrapping
  return t
}
export async function unpack(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url); if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const data = await response.arrayBuffer(), head = new Uint8Array(data, 0, 2)
  // Some servers undo the gzip on the way; then there is nothing left to do.
  return head[0] === 0x1f && head[1] === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
}

/** One triangle that covers the picture. */
export function screen(material: T.ShaderMaterial) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; return mesh
}
export const SCREEN = 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }'

export type Size = { width: number; height: number; dpr: number; tall: boolean }
/** One of the pictures of the world. The stage shows one at a time. */
export type Place = {
  /** Starts fetching; true once there is something worth looking at. */
  ready(): boolean
  frame(gl: T.WebGLRenderer, size: Size, dt: number): void
  dispose(): void
  camera?: T.Camera
}
export const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
