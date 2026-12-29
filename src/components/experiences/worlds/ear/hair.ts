import { Color, Mesh, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, Vector2, Vector3 } from 'three'
import { bundles, HALF, PITCH } from './bundles'
import { cilia } from './cilia'
import { Deflection } from './deflection'
import { organ, sockets } from './organ'
import { clamp, ease, mix } from './model'
import { material, type Uniforms } from './surface'

export class OrganOfCorti {
  readonly scene = new Scene()
  readonly roots: ReturnType<typeof sockets>
  private fibres: ReturnType<typeof cilia>
  readonly lens = new Vector3()
  readonly camera = new PerspectiveCamera(34, 1, 0.034, 170)
  private ray = new Raycaster()
  private plane = new Plane(new Vector3(0, 0, 1), -0.27)
  private focus = new Vector3()
  private w = 1
  private h = 1
  private response = new Deflection()
  private u = {
    tilt: { value: this.response.tilt },
    touch: { value: 0 },
    force: { value: 0 },
    loss: { value: 0 },
    detail: { value: 0 },
  }
  private ages = Array.from({ length: HALF * 2 + 1 }, () => ({ value: 3 }))
  private down = false
  private strength = 0
  private loss = 0
  constructor(shared: Uniforms) {
    const cells = bundles()
    this.roots = sockets(cells)
    const u = { ...shared, ...this.u, roots: { value: this.roots } }
    this.scene.background = new Color(0x170e13)
    const rear = new Mesh(
      new PlaneGeometry(110, 110),
      material(
        u,
        /* glsl */ `
    varying vec2 q;
    void main(){
      q=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
        /* glsl */ `
    varying vec2 q;
    void main(){
      vec4 soft=field(q*.31);
      vec4 fine=field(1.07*q+soft.gr);
      float ray=bell((q.x+.26*q.y-1.51)/6.);
      float light=.127+.198*soft.r+.084*fine.b+.32*ray;
      gl_FragColor=vec4(vec3(.267,.197,.236)*light,1.);
    }
  `,
      ),
    )
    rear.position.z = -3.71
    this.fibres = cilia(u, cells)
    this.scene.add(rear, organ(cells, u, this.ages), this.fibres.group)
    this.camera.up.set(0, 0, 1)
  }
  contact(x: number, calm: boolean) {
    const u = this.u
    this.down = true
    u.touch.value = x
    const age = this.ages[HALF + Math.round(x / PITCH)]
    if (age.value > 0.61) age.value = calm ? 0.386 : 0
    this.strength = 1
    u.force.value = 1
  }
  release() {
    this.down = false
  }
  get moving() {
    return (
      this.down ||
      this.response.moving ||
      this.strength > 0.003 ||
      this.ages.some((a) => a.value < 1.89) ||
      Math.abs(this.loss - this.u.loss.value) > 0.001
    )
  }
  position(x: number, y: number, grab = false) {
    this.ray.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera)
    const p = this.ray.ray.intersectPlane(this.plane, new Vector3())
    if (!p || (grab && (p.y < -4.92 || p.y > 4.62))) return
    // In the close-up we follow the central bundle, even when the
    // oblique projection puts its tips over the next column.
    if (this.u.detail.value > 0.92) return clamp(p.x, -0.42 * PITCH, 0.42 * PITCH)
    return clamp(p.x, -4.94 * PITCH, 4.94 * PITCH)
  }
  pose(w: number, h: number, entry: number, close: number, damage: number, loss: number, delta: number, calm: boolean) {
    this.w = w
    this.h = h
    const cam = this.camera,
      u = this.u
    this.response.update(delta, this.down ? u.touch.value : null, calm)
    this.loss = loss * damage
    u.loss.value =
      calm || Math.abs(this.loss - u.loss.value) < 0.002
        ? this.loss
        : mix(u.loss.value, this.loss, 1 - Math.exp(-8.3 * delta))
    if (!this.down) {
      if (calm) for (const a of this.ages) a.value = 3
      this.strength = calm ? 0 : this.strength * Math.exp(-8.1 * delta)
      if (this.strength < 0.003) this.strength = 0
      u.force.value = this.strength
    }
    if (!calm) {
      for (const a of this.ages) a.value += delta
      if (this.down) {
        const timer = this.ages[HALF + Math.round(u.touch.value / PITCH)]
        if (timer.value > 0.792) timer.value = 0.017
      }
    }
    const portrait = w / h < 0.9,
      low = h <= 510 && !portrait,
      short = portrait ? ease((803 - h) / 185) : 0
    const t = ease(close)
    u.detail.value = t
    this.fibres.veil.visible = t > 0.51
    this.fibres.ions.visible = t > 0.51 && this.response.tilt[HALF] > 0.09
    // One continuous move from the reticular lamina into a single bundle.
    const rise = mix(0.849, 0.416, t),
      yaw = mix(0.183, 0.758, t)
    const far = portrait ? 14.82 + short * 3.17 : low ? 11.96 : 10.71
    const near = portrait ? 3.71 + short * 0.347 : low ? 2.51 : 2.24
    const size = far * Math.pow(near / far, t) * (1 + 0.486 * (1 - entry))
    cam.fov = mix(34, 19, t)
    const radius = (0.5 * size) / Math.tan((cam.fov * Math.PI) / 360)
    this.focus.set(0.069 * t, mix(-0.828, -0.109, t), mix(0.011, 0.405, t))
    const flat = radius * Math.cos(rise)
    this.lens.set(radius, mix(0.292, 1.03, t), mix(2.2, 8.8, t))
    cam.position.set(-Math.sin(yaw) * flat, -Math.cos(yaw) * flat, Math.sin(rise) * radius).add(this.focus)
    cam.lookAt(this.focus)
    const x = portrait ? mix(0.5, 0.445, t) : mix(0.625, 0.635, t),
      y = portrait
        ? mix(0.552 + 0.044 * short, 0.561 + 0.015 * short, t)
        : low
          ? mix(0.428, 0.427, t)
          : mix(0.447, 0.425, t)
    cam.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h)
    cam.updateMatrixWorld()
  }
}
