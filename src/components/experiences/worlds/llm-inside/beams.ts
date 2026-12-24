/** Lamplight thrown from one word to others. It is painted on the land from above and hangs in the air as thin haze. */
import * as T from 'three'
import { adding } from './stage'

export type Beam = { x: number; z: number; /** 0 to 1. */ power: number; /** Half-width of the light where it lands. */ wide: number }
const MOST = 40
const vertex = /* glsl */`precision highp float;
in vec3 position; in vec4 aLand; uniform mat4 uSee; uniform vec3 uFrom; uniform float uHigh; out vec3 vOut;
void main() {
  vec2 way = aLand.xy - uFrom.xz; float l = length(way); way /= max(l, 1e-3); float t = position.x * (1. + aLand.w * .8 / max(l, 1e-3)), wide = mix(.10, aLand.w, clamp(t, 0., 1.)) * 1.5;
  vec2 p = uFrom.xz + way * l * t + vec2(-way.y, way.x) * position.y * wide; vOut = vec3(position.x, position.y, aLand.z); gl_Position = uSee * vec4(p.x, uHigh * mix(uFrom.y, .35, t), p.y, 1.);
}`
const fragment = /* glsl */`precision highp float; in vec3 vOut; uniform float uGain; layout(location = 0) out vec4 o;
void main() { float side = exp(-vOut.y * vOut.y * 5.5) - .004, along = smoothstep(0., .05, vOut.x) * (1. - smoothstep(.80, 1., vOut.x)) * mix(1.15, .8, vOut.x); o = vec4(vec3(1., .60, .24) * max(side, 0.) * along * vOut.z * uGain, 1.); }`

export class Beams {
  /** Light on the land, laid out like the map of the land. */
  readonly pool = new T.WebGLRenderTarget(384, 384, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false })
  private geometry = new T.InstancedBufferGeometry()
  private lands: T.InstancedBufferAttribute
  private scene = new T.Scene()
  private material: T.RawShaderMaterial
  private see = new T.Matrix4()
  private camera = new T.Camera()
  private from = new T.Vector3()
  private n = 0
  constructor() {
    const at: number[] = [], index: number[] = [], N = 10; for (let i = 0; i <= N; i++) at.push(i / N, -1, 0, i / N, 1, 0); for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
    this.geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3)); this.geometry.setIndex(index); this.lands = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.lands.setUsage(T.DynamicDrawUsage); this.geometry.setAttribute('aLand', this.lands)
    this.material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide, depthTest: false, depthWrite: false, ...adding, uniforms: { uSee: { value: this.see }, uFrom: { value: this.from }, uHigh: { value: 0 }, uGain: { value: 1 } } })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  shine(from: { x: number; y: number; z: number }, beams: readonly Beam[]) { this.n = Math.min(MOST, beams.length); this.from.set(from.x, from.y, from.z); beams.slice(0, MOST).forEach((b, i) => this.lands.setXYZW(i, b.x, b.z, b.power, b.wide)); this.lands.needsUpdate = true; this.geometry.instanceCount = this.n }
  /** Paints the light on the land; `frame` is the middle and half-width of the map. */
  paint(gl: T.WebGLRenderer, frame: T.Vector3) {
    gl.setRenderTarget(this.pool); gl.setClearColor(0, 1); gl.clear(); if (!this.n) return
    this.see.set(1 / frame.z, 0, 0, -frame.x / frame.z, 0, 0, 1 / frame.z, -frame.y / frame.z, 0, 0, 0, 0, 0, 0, 0, 1); this.material.uniforms.uHigh.value = 0; this.material.uniforms.uGain.value = 1; gl.render(this.scene, this.camera)
  }
  /** The haze itself, over the finished picture. */
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera) { if (!this.n) return; this.see.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.material.uniforms.uHigh.value = 1; this.material.uniforms.uGain.value = .30; gl.render(this.scene, this.camera) }
  dispose() { this.pool.dispose(); this.geometry.dispose(); this.material.dispose() }
}
