import {
  BufferAttribute, BufferGeometry, Camera, GLSL3, Matrix4, Mesh, RawShaderMaterial, Scene, Texture,
  Vector2, Vector3, Vector4, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import first from './art/first-data.webp?inline'
import seed from './art/storm-data.webp?inline'
import planet from './art/planet.webp?url'
import clouds from './art/cloud-mask.webp?url'
import pacific from './art/pacific-mask.webp?url'
import { globeFragment } from './globe-shader'
import { megi } from './model'
import { vertex } from './shaders'
import type { StormRenderer } from './storm'

const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]), 3))
const empty = () => ({ value: null as Texture | null })

export class Globe {
  private scene = new Scene()
  private flat = new Camera()
  private abort = new AbortController()
  private size = new Vector2()
  private last = new Matrix4()
  private preview = empty()
  private axis = new Vector3()
  private uniforms = {
    uCam: { value: new Vector3() }, uSun: { value: new Vector3() }, uUnproject: { value: new Matrix4() },
    uNudge: { value: new Vector2() }, uFlow: { value: new Vector4() },
    uFirst: empty(), uBase: empty(), uCloud: empty(), uWide: empty(), uStorm: empty(), uWeather: empty(),
    uPacific: empty(), uCoast: empty(), uPacificMix: { value: 0 }, uCoastMix: { value: 0 },
    uLocal: { value: 0 }, uRegion: { value: 0 }, uDetail: { value: 0 },
    uPixel: { value: 0 }, uEyeRadius: { value: megi.eyeRadius },
  }
  private material = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: vertex, fragmentShader: globeFragment, uniforms: this.uniforms,
    depthTest: false, depthWrite: false,
  })
  readonly picture = new WebGLRenderTarget(2, 2, { depthBuffer: false })
  frames = 0

  constructor(private gl: WebGLRenderer) {
    const mesh = new Mesh(triangle, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    const u = this.uniforms
    void this.layer(first, u.uFirst)
    void this.layer(seed, this.preview)
    void this.layer(planet, u.uBase)
    void this.layer(clouds, u.uCloud)
    void this.layer(pacific, u.uPacific)
  }

  private async layer(url: string, slot: ReturnType<typeof empty>) {
    const { signal } = this.abort
    try {
      // The small preview is bundled with the module. Decode the bytes
      // locally: the site's connect-src deliberately excludes data URLs.
      const bytes = url.startsWith('data:')
        ? new Blob([Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: 'image/webp' })
        : await (await fetch(url, { signal })).blob()
      const bitmap = await createImageBitmap(bytes, { colorSpaceConversion: 'none' })
      if (!signal.aborted) {
        const texture = new Texture(bitmap)
        texture.flipY = false
        texture.needsUpdate = true
        this.gl.initTexture(texture)
        slot.value = texture
      }
      bitmap.close()
    } catch {
      // A missing fine map leaves the self-contained preview intact.
    }
  }

  get ready() {
    const u = this.uniforms
    return Boolean(u.uFirst.value || (u.uBase.value && u.uCloud.value))
  }

  prime(storm: StormRenderer) {
    if (!this.preview.value) return
    storm.prime(this.preview.value)
    this.preview.value = null
  }

  get sharpening() {
    const u = this.uniforms
    return (u.uBase.value && u.uCloud.value && u.uDetail.value < 1) || (u.uPacific.value && u.uPacificMix.value < 1)
  }

  render(camera: PerspectiveCamera, sun: Vector3, storm: StormRenderer | null, delta: number) {
    const { gl, uniforms: u } = this
    gl.getDrawingBufferSize(this.size)
    const resize = this.picture.width !== this.size.x || this.picture.height !== this.size.y
    const changed = resize || this.sharpening || !camera.position.equals(u.uCam.value) || !sun.equals(u.uSun.value)
    if (resize) this.picture.setSize(this.size.x, this.size.y)
    u.uUnproject.value.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix).invert()
    u.uCam.value.copy(camera.position)
    u.uSun.value.copy(sun)
    u.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / this.size.y
    if (u.uBase.value && u.uCloud.value) u.uDetail.value = u.uFirst.value ? Math.min(1, u.uDetail.value + delta * 2.6) : 1
    if (u.uPacific.value) u.uPacificMix.value = Math.min(1, u.uPacificMix.value + delta * 3)
    if (storm) {
      const { drift, shear, blend, outerBlend } = storm.phase
      u.uFlow.value.set(drift, shear, blend, outerBlend)
      u.uStorm.value = storm.satellite
      u.uWeather.value = storm.roof
      u.uWide.value = storm.regional
      u.uCoast.value = storm.coast
      if (storm.coast) u.uCoastMix.value = Math.min(1, u.uCoastMix.value + delta * 3)
      if (storm.mapped) u.uLocal.value = Math.min(1, u.uLocal.value + delta * 3)
      if (storm.regional) u.uRegion.value = Math.min(1, u.uRegion.value + delta * 3)
    }
    // Once the camera settles, only the vortex moves. Bound the 2300 km
    // cap conservatively in eye space and retain the rest of the target.
    const pos = this.axis.set(0, 12, 0).applyMatrix4(camera.matrixWorldInverse)
    const z = -pos.z
    this.picture.scissorTest = !changed && this.last.equals(u.uUnproject.value) && z > 8000
    if (this.picture.scissorTest) {
      const spread = 2400 * (1 + Math.max(Math.abs(pos.x), Math.abs(pos.y)) / z) / (z - 2400)
      const half = Math.ceil(spread / u.uPixel.value) + 2
      pos.applyMatrix4(camera.projectionMatrix)
      this.picture.scissor.set(Math.floor((pos.x+1)*this.size.x/2)-half, Math.floor((pos.y+1)*this.size.y/2)-half, half*2, half*2)
    }
    this.last.copy(u.uUnproject.value)
    gl.setRenderTarget(this.picture)
    gl.render(this.scene, this.flat)
    gl.setRenderTarget(null)
    this.frames++
  }

  dispose() {
    this.abort.abort()
    this.preview.value?.dispose()
    for (const layer of [this.uniforms.uFirst, this.uniforms.uBase, this.uniforms.uCloud, this.uniforms.uPacific]) layer.value?.dispose()
    this.material.dispose()
    this.picture.dispose()
  }
}
