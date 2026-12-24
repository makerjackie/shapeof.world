/** The nose of the ship from the inside. The shape and the light come from tools/cabin.py. */
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { BackScreen, Clock, drawing } from './dials'
import { cabinGlsl, cabinLight, type Pictures } from './lamplight'
import { lever, Plant } from './plant'

export class Cabin {
  readonly group = new T.Group()
  readonly light = cabinLight()
  readonly ship = new Clock('ship', this.light, -0.118)
  readonly earth = new Clock('earth', this.light, 0.092)
  readonly plant = new Plant(this.light)
  readonly screen: BackScreen
  readonly lever = lever(this.light)
  private home = drawing(this.light)
  /** True once the shape and its light have arrived. */
  here = false
  private done: (() => void)[] = []
  private textures: T.Texture[] = []
  constructor(behind: T.Texture) {
    this.screen = new BackScreen(this.light, behind)
    this.group.add(this.ship.mesh, this.earth.mesh, this.plant.mesh, this.screen.mesh, this.lever.group, this.home.mesh); this.group.visible = false
  }
  async open(shape: string, pictures: Pictures, small: boolean) {
    const loader = new T.TextureLoader(), picture = async (url: string) => { const t = await loader.loadAsync(url); t.colorSpace = T.NoColorSpace; t.generateMipmaps = !small; t.minFilter = small ? T.LinearFilter : T.LinearMipmapLinearFilter; t.anisotropy = 2; this.textures.push(t); return t }
    const names = Object.keys(pictures) as (keyof Pictures)[], [data, ...maps] = await Promise.all([fetch(shape).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(shape))), ...names.map(n => picture(pictures[n])), MeshoptDecoder.ready] as const) as unknown as [ArrayBuffer, ...T.Texture[]]
    names.forEach((n, i) => { const key = `u${n[0].toUpperCase()}${n.slice(1)}` as keyof typeof this.light; this.light[key].value = maps[i] as never })
    const [corners, count, vb, ib] = new Uint32Array(data.slice(0, 16)), at = new Uint8Array(corners * 8), index = new Uint8Array(count * 4)
    MeshoptDecoder.decodeVertexBuffer(at, corners, 8, new Uint8Array(data, 16, vb)); MeshoptDecoder.decodeIndexBuffer(index, count, 4, new Uint8Array(data, 16 + vb, ib))
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Uint16Array(at.buffer), 4), 3, 0, true)); g.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer), 1))
    const m = new T.ShaderMaterial({ uniforms: this.light, side: T.DoubleSide, vertexShader: 'varying vec3 vP; void main() { vP = position * 4. - 2.; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: `varying vec3 vP;${cabinGlsl} void main() { vec3 d = normalize(vP); float near = 1. - .92 * smoothstep(.47, .72, -d.y / length(d.xz)); gl_FragColor = vec4(cabinAt(d) * near, 1.); }` })
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh); this.group.visible = this.here = true; this.done.push(() => { g.dispose(); m.dispose() })
  }
  dispose() { this.done.forEach(d => d()); this.textures.forEach(t => t.dispose()); this.ship.dispose(); this.earth.dispose(); this.plant.dispose(); this.screen.dispose(); this.lever.dispose(); this.home.dispose() }
}
