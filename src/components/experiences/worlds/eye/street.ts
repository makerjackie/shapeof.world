/** The two pictures of the street. They are stored so that lamps keep their real brightness, and are unpacked once on the graphics card. */
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, TextureLoader, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three'
import farUrl from './art/street-far.webp?url'
import wideUrl from './art/street-wide.webp?url'

export type Street = ReturnType<typeof createStreet>
export function createStreet(gl: WebGLRenderer) {
  const make = (width: number, height: number) => new WebGLRenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, colorSpace: NoColorSpace, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false, anisotropy: 4 })
  const wide = make(1920, 1280), far = make(1200, 1200), stage = new Scene(), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1), loader = new TextureLoader()
  const paint = new ShaderMaterial({ depthTest: false, uniforms: { uPacked: { value: null as Texture | null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D uPacked; varying vec2 vUv; void main() { vec3 s = texture2D(uPacked, vUv).rgb; s *= s; gl_FragColor = vec4(s / (1.004 - min(s, 1.)), 1.); }' })
  const sheet = new PlaneGeometry(2, 2); stage.add(new Mesh(sheet, paint)); let gone = false
  const made = {
    wide: wide.texture, far: far.texture,
    /** Counts the pictures that have arrived. */
    ready: 0,
    dispose() { gone = true; wide.dispose(); far.dispose(); paint.dispose(); sheet.dispose() },
  }
  const unpack = (url: string, into: WebGLRenderTarget) => loader.load(url, packed => {
    if (gone) return packed.dispose()
    packed.colorSpace = NoColorSpace; packed.generateMipmaps = false; packed.minFilter = LinearFilter
    const before = gl.getRenderTarget(); paint.uniforms.uPacked!.value = packed; gl.setRenderTarget(into); gl.render(stage, eye); gl.setRenderTarget(before); packed.dispose(); made.ready++
  })
  unpack(wideUrl, wide); unpack(farUrl, far)
  return made
}
