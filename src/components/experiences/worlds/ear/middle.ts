import {
  DoubleSide,
  Group,
  Mesh,
  SphereGeometry,
  PlaneGeometry,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import { clamp, ease, mix, TAU } from './model'
import { chain, HANDLE, NECK, PLATE, point } from './middle-model'
import {
  annulus,
  chamber,
  boneVertex,
  ossicleSkin,
  tissue,
  tissueVertex,
  ligamentVertex,
  ligament,
} from './bone-shaders'
import { coupling, windowPoint } from './coupling'
import { grid, material, type Uniforms } from './surface'
import { scan } from './scan'
import { rice } from './scale'
import url from './art/ossicles.bin?url'

const ligaments = [
  [0, point(2.71, 4.33, 1.47), point(3.56, 13.31, 1.48), 0.144],
  [0, point(3.11, 1.13, 1.77), point(13.4, 1.92, 1.31), 0.152],
  [0, point(2.72, 0.27, 2.03), point(15.8, -0.21, -0.93), 0.118],
  [1, point(-2.28, 3.06, 2.09), point(-12.18, 3.4, 1.51), 0.158],
  [1, point(0.75, 4.56, 1.53), point(-0.3, 13.71, 1.72), 0.079],
  [2, point(-0.45, -1.47, -0.68), point(-6.89, -0.73, -4.1), 0.082],
] as const

/** The middle-ear cavity is drawn in the coordinates of the segmented chain.
 * The circular sweep starts at the oval window and recedes behind the ossicles. */
function cavity(uniforms: Uniforms) {
  const rows = 76,
    sides = 120
  const shape = grid(
    rows,
    sides,
    (s, t) => {
      const a = t * TAU,
        r = s * 7.4
      const p = windowPoint(1.08, a, -0.179)
      p.x += Math.cos(a) * r
      p.y += Math.sin(a) * r
      p.z += 0.22 * Math.sin(a * 4 + 1.2 * r) * ease(s * 4) + 0.118 * Math.cos(a * 7 + 3 * r) * ease(s * 4)
      p.z +=
        0.82 * Math.exp(-(((r - 1.348) / 1.13) ** 2)) - 0.22 + (0.94 * Math.sin(2 * a + 0.8 * r) - 0.683) * ease(s * 3)
      p.z -= ease(s) * 1.785
      return p
    },
    true,
  )
  // Keep the neighbouring vertices for the normal calculation, but stop
  // sending rings once the recess has faded completely into the wall.
  shape.setDrawRange(0, Math.ceil(rows * 0.88) * sides * 6)
  const wall = new Mesh(
    shape,
    material(uniforms, tissueVertex, tissue, {
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  wall.renderOrder = -4
  return wall
}

export class MiddleEar {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(32, 1, 0.072, 150)
  private uniforms: Uniforms
  private suspension = new Group()
  private objects = [new Group(), new Group(), new Group()]
  private fibres: { bone: number; origin: Vector3; shift: Vector3 }[] = []
  private rice: Mesh
  private backdrop: Mesh
  private wall: Mesh
  private parts: ReturnType<typeof coupling>
  private spring: Mesh
  private handle = new Vector2()
  private root = new Vector2()
  private extent = 0
  private cameraRight = new Vector3()
  private cameraUp = new Vector3()
  private viewDirection = new Vector3()
  constructor(shared: Uniforms) {
    const u = (this.uniforms = {
      ...shared,
      transfer: { value: 0 },
      drive: { value: 0 },
      foot: { value: PLATE.clone() },
      motion: { value: new Vector3() },
      pulse: { value: 0 },
      fitted: { value: 1 },
    })
    this.backdrop = new Mesh(new PlaneGeometry(94, 94), material(u, tissueVertex, chamber))
    this.scene.add(this.backdrop)
    this.wall = cavity(u)
    this.parts = coupling(u)
    this.rice = rice(u)
    this.scene.add(this.rice, this.parts.group, this.wall, ...this.objects, this.suspension)
    const rim = grid(
      23,
      108,
      (s, t) =>
        windowPoint(1.02 + s * 0.38, t * TAU, -0.12 + 0.343 * Math.sin(s * Math.PI) + 0.04 * Math.sin(7 * t * TAU)),
      true,
    )
    this.spring = new Mesh(rim, material(u, tissueVertex, annulus, { side: DoubleSide }))
    this.scene.add(this.spring)
    // A fine cartilaginous cap bridges the incudostapedial articulation.
    const cartilage = new Mesh(
      new SphereGeometry(1, 26, 18),
      material(u, tissueVertex, annulus, { defines: { CARTILAGE: 1 }, transparent: true }),
    )
    cartilage.position.copy(point(-0.042, -1.408, -0.019))
    cartilage.scale.set(0.254, 0.228, 0.185)
    this.objects[2].add(cartilage)
    this.suspend()
  }
  async load() {
    const meshes = await scan(url, 2048, 3)
    meshes.forEach((g, i) => {
      const m = material({ ...this.uniforms, index: { value: i } }, boneVertex, ossicleSkin, { transparent: true })
      const bone = new Mesh(g, m)
      bone.renderOrder = 1
      this.objects[i].add(bone)
    })
  }
  private suspend() {
    for (const [bone, origin, anchor, r] of ligaments) {
      const a = anchor.clone().sub(origin).normalize()
      const u = new Vector3().crossVectors(a, new Vector3(0.15, 0.24, 0.94)).normalize()
      const v = new Vector3().crossVectors(a, u)
      const strip = grid(
        28,
        23,
        (s, t) => {
          const angle = t * TAU
          const radius = r * (0.65 + 0.78 * (2 * s - 1) ** 2 + 0.16 * Math.sin(angle * 3 + 0.1 * s))
          return origin
            .clone()
            .lerp(anchor, s)
            .addScaledVector(u, radius * Math.cos(angle))
            .addScaledVector(v, 0.76 * radius * Math.sin(angle) - 0.136 * Math.sin(s * Math.PI))
        },
        true,
      )
      const shift = new Vector3()
      this.fibres.push({ bone, origin, shift })
      const mesh = new Mesh(
        strip,
        material({ ...this.uniforms, shift: { value: shift } }, ligamentVertex, ligament, {
          side: DoubleSide,
          transparent: true,
          forceSinglePass: true,
          depthWrite: false,
        }),
      )
      mesh.renderOrder = 2
      this.suspension.add(mesh)
    }
  }
  pose(
    w: number,
    h: number,
    arrive: number,
    transfer: number,
    leave: number,
    fitted: number,
    drive: number,
    pulse: number,
  ) {
    const ratio = w / h,
      portrait = ratio < 0.9,
      low = h < 510 && !portrait
    const short = portrait ? ease((804 - h) / 191) : 0
    const u = this.uniforms,
      cam = this.camera
    const t = ease(transfer)
    const stroke = chain(drive * fitted)
    u.transfer.value = t
    u.drive.value = drive
    u.fitted.value = fitted
    u.pulse.value = pulse
    u.foot.value.copy(stroke.foot)
    u.motion.value.copy(stroke.handle).sub(HANDLE)
    this.spring.position.z = 0.61 * (stroke.foot.z - PLATE.z)
    this.objects.forEach((group, i) => {
      group.quaternion.copy(i === 2 ? stroke.tilt : stroke.rotate)
      group.position.copy(i === 2 ? stroke.shift : stroke.offset)
      group.position.y += (1 - fitted) * 2.7
      group.visible = fitted > 0.002
    })
    // Match the final zero of each material's fade. No draw calls for
    // invisible ligaments or particles on either side of the transition.
    this.suspension.visible = t < 0.5 && fitted > 0
    if (this.suspension.visible) {
      for (const { bone, origin, shift } of this.fibres) {
        const o = this.objects[bone]
        shift.copy(origin).applyQuaternion(o.quaternion).add(o.position).sub(origin)
      }
    }
    this.parts.markers.visible = t > 0
    this.parts.drum.visible = t > 0.001 && fitted > 0.001
    this.parts.chamber.visible = t > 0.001
    this.wall.visible = t < 0.49
    this.wall.position.z = -t * 4.7
    this.rice.visible = t < 0.25
    const yaw = mix(-0.585, -0.99, t),
      pitch = mix(-0.764, -0.486, t)
    const target = new Vector3(mix(0.25, 0.43, t), mix(0.2, -1.83, t), mix(0.67, -0.29, t)).lerp(PLATE, ease(leave))
    const distance = mix(
      portrait ? Math.max(19.13 + short * 5.89, 9.56 / ratio) : low ? 14.16 : 13.32,
      portrait ? Math.max(26.7 + short * 3.6, 13.5 / ratio) : low ? 21 : 19.6,
      t,
    )
    const size = distance * (1 + 0.52 * (1 - arrive)) * (1 - 0.69 * ease(leave))
    const radius = (size * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
    const dir = this.viewDirection.set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    )
    cam.position.copy(target).addScaledVector(dir, radius)
    cam.lookAt(target)
    const cx = portrait ? 0.5 : mix(0.662, low ? 0.701 : 0.638, t),
      cy = portrait ? mix(0.53 + 0.021 * short, 0.518 + 0.056 * short, t) : low ? 0.418 : 0.435
    cam.setViewOffset(w, h, w * (0.5 - cx), h * (0.5 - cy), w, h)
    cam.updateMatrixWorld()
    const side = this.cameraRight.set(1, 0, 0).applyQuaternion(cam.quaternion)
    const up = this.cameraUp.set(0, 1, 0).applyQuaternion(cam.quaternion)
    this.backdrop.position.copy(target).addScaledVector(dir, -12.42)
    this.backdrop.quaternion.copy(cam.quaternion)
    this.rice.position
      .copy(target)
      .addScaledVector(dir, 0.27)
      .addScaledVector(side, (portrait ? -0.89 : -7.31) - 2 * t)
      .addScaledVector(up, (portrait ? -5.71 : -3.43) - 6 * t)
    this.rice.quaternion
      .copy(cam.quaternion)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), portrait ? 0.143 : 0.565))
    const project = (p: Vector3, out: Vector2) => {
      const q = p.clone().project(cam)
      out.set(((q.x + 1) * w) / 2, ((1 - q.y) * h) / 2)
    }
    project(stroke.handle, this.handle)
    project(NECK, this.root)
    this.extent = h / size
  }
  hit(x: number, y: number) {
    const p = new Vector2(x, y).sub(this.root),
      d = this.handle.clone().sub(this.root)
    const t = clamp(p.dot(d) / Math.max(1, d.lengthSq()), 0.18, 1)
    return p.addScaledVector(d, -t).length() < Math.max(37, 1.04 * this.extent)
  }
  drag(dx: number, dy: number) {
    return clamp((-dx - 0.54 * dy) / Math.max(52, 1.27 * this.extent), -1, 1)
  }
}
