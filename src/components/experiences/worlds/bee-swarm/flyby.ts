import * as T from 'three'
import { workerLight } from './light'
import type { Frame } from './layout'
import type { Point } from './model'
import { passes, type FlybyPose } from './pass'

// A local, multisampled colour and depth buffer follows the bee. Its camera
// stays in perspective. Only the lens blur is applied in screen space.
const span = 28
const shutter = 23
const project = /* glsl */ `
uniform vec2 frame, centre;
uniform float width;
varying vec2 st;
void main(){
  st=uv;
  vec2 p=centre+vec2(position.x,-position.y)*width;
  gl_Position=vec4(p/frame*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`
const lens = /* glsl */ `
uniform sampler2D image;
uniform float width, blur, texels;
uniform vec2 motion;
varying vec2 st;
void main(){
  // Accumulate premultiplied colour including the clear parts of the
  // aperture. The body is always opaque. A close pass fills the focal disk.
  float radius=blur/width;
  float level=clamp(log2(texels*max(1./width,.56*radius))-.48,0.,5.);
  vec4 sampleSum=textureLod(image,st,level);
  vec2 direction=vec2(0.,1.);
  for(int i=0;i<14;i++){
    float k=(float(i)+.5)/14.;
    direction=mat2(-.737369,.67549,-.67549,-.737369)*direction;
    vec2 offset=direction*sqrt(k)*radius + motion*(fract(k*3.)-.5)/width;
    sampleSum+=textureLod(image,st+offset,level);
  }
  gl_FragColor=sampleSum/15.;
}`

export class Flyby {
  private lens = new T.PerspectiveCamera(16, 1, 1, 900)
  private sky = new T.Scene()
  private plate = new T.Scene()
  private ortho = new T.Camera()
  private image: T.WebGLRenderTarget
  private light: ReturnType<typeof workerLight>
  private stroke: T.InstancedMesh
  private rig = new T.Group()
  private u = {
    image: { value: null as T.Texture | null },
    frame: { value: new T.Vector2() },
    centre: { value: new T.Vector2() },
    width: { value: 0 },
    blur: { value: 0 },
    texels: { value: 0 },
    motion: { value: new T.Vector2() },
  }
  private screen = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      vertexShader: project,
      fragmentShader: lens,
      uniforms: this.u,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
    }),
  )
  constructor(body: T.BufferGeometry, wings: T.BufferGeometry, veins: T.Texture, mobile: boolean) {
    this.light = workerLight(veins)
    this.light.uniforms.uFlight.value = 1
    this.light.wing.defines = { SHUTTER: shutter }
    this.stroke = new T.InstancedMesh(wings, this.light.wing, shutter)
    this.stroke.frustumCulled = false
    this.rig.add(new T.Mesh(body, this.light.body), this.stroke)
    this.sky.add(this.rig)
    this.plate.add(this.screen)
    this.screen.frustumCulled = false
    const px = mobile ? 296 : 440
    this.image = new T.WebGLRenderTarget(px, px, {
      samples: 2,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    this.u.image.value = this.image.texture
    this.u.texels.value = px
  }
  prepare(gl: T.WebGLRenderer) {
    gl.setRenderTarget(this.image)
    gl.compile(this.sky, this.lens)
    gl.setRenderTarget(null)
    gl.compile(this.plate, this.ortho)
  }
  private photograph(gl: T.WebGLRenderer, t: number, p: FlybyPose) {
    const { distance, pitch, yaw, bank } = p
    this.lens.position.z = distance
    this.lens.fov = (2 * Math.atan((span * 0.5) / distance) * 180) / Math.PI
    this.lens.updateProjectionMatrix()
    this.rig.rotation.set(yaw, bank, pitch - Math.PI / 2, 'ZXY')
    const u = this.light.uniforms
    u.uTime.value = t + p.phase
    u.uGain.value = 1.12 + 0.046 * Math.cos(p.phase)
    gl.setRenderTarget(this.image)
    gl.setClearColor(0, 0)
    gl.clear()
    gl.render(this.sky, this.lens)
    gl.setRenderTarget(null)
  }
  render(gl: T.WebGLRenderer, f: Frame, t: number, pan: Point) {
    const u = this.u
    u.frame.value.set(f.width, f.height)
    for (const p of passes(f, t)) {
      const width = (span * p.length) / 13
      const x = p.x + pan.x * 1.25,
        y = p.y + pan.y * 1.25
      if (x < -width / 2 || x > f.width + width / 2) continue
      this.photograph(gl, t, p)
      u.centre.value.set(x, y)
      u.width.value = width
      u.motion.value.set(p.dx / 540, -p.dy / 540)
      u.blur.value = p.blur
      gl.render(this.plate, this.ortho)
    }
  }
  dispose() {
    this.stroke.dispose()
    this.image.dispose()
    this.light.dispose()
    this.screen.geometry.dispose()
    this.screen.material.dispose()
  }
}
