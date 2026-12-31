import * as T from 'three'
import { smooth } from './model'
import { build, texture, type Workshop, type XYZ } from './workshop'
import { strain } from '~/lib/frame-pace'

/** Follow sustained frame cost, independently of Fine's supersampling.
 * A lone missed frame (loading, garbage collection or switching tabs)
 * must not reallocate the drawing buffer. Require a slow mean AND at
 * least eight misses, then wait for sustained headroom before climbing. */
export class DrawingDensity {
  scale = 1
  private count = 0
  private misses = 0
  private elapsed = 0
  private steady = 0
  private slow = 0

  constructor(private mobile: boolean) {}

  rest() {
    this.count = this.misses = this.elapsed = this.steady = this.slow = 0
  }

  tick(seconds: number) {
    if (seconds <= 0 || seconds > .22) return false
    seconds = strain(seconds)
    const budget = 1 / (this.mobile ? 45 : 55)
    this.elapsed += Math.min(seconds, .05)
    if (seconds > budget) ++this.misses
    if (++this.count < 24) return false
    const mean = this.elapsed / this.count
    const previous = this.scale
    const late = this.misses >= 8 && mean > budget
    this.slow = late ? this.slow + 1 : 0
    if (late) {
      // A single slow window should cost at most one step. At the normal
      // floor a 48 fps desktop still needs headroom, even though it has
      // never dropped to 34 fps. Require three slow windows for that.
      const floor = this.slow >= 3 ? (this.mobile ? .72 : .8) : (this.mobile ? .8 : .9)
      const minimum = mean > 1/34 ? .65 : floor
      this.scale = Math.min(previous, Math.max(minimum, previous * .88))
    }
    this.steady = mean < 1/(this.mobile ? 54 : 58) && this.misses < 7 ? this.steady + 1 : 0
    if (this.steady >= 12 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + .1)
      this.steady = 0
    }
    this.count = this.misses = this.elapsed = 0
    return this.scale !== previous
  }
}

/** The emissive signs, road paint and window grids have their own filtering.
 * A narrow round shaft needs something different. When its highlight can
 * cross the entire shaft in a pixel, show its filtered elevation instead. */
export function detailWeight(pixels: number) {
  return smooth(.91, 2.45, pixels)
}

export function pixelsPerMetre(camera: T.PerspectiveCamera, height: number, p: T.Vector3) {
  const m = camera.matrixWorldInverse.elements
  const depth = -(m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14])
  return .5 * height * camera.projectionMatrix.elements[5] / Math.max(camera.near, depth)
}

type Panel = { w: number; h: number; at: XYZ; twin?: XYZ; turn?: number }

/** One print represents a whole set of parallel strokes. Mipmaps are built
 * in both directions, with comparable texel pitch along and across the run.
 * Transparent margins include the filter support at the outer edges. */
export class DetailBands {
  private runs: ((camera: T.PerspectiveCamera, height: number) => void)[] = []

  add(parent: T.Group, name: string, gauge: number, panel: Panel, map: T.Texture, draw: (kit: Workshop) => void) {
    const { w, h, at, twin, turn = 0 } = panel
    const metal = new T.MeshStandardMaterial({
      map, roughness: .77, metalness: .05, side: T.DoubleSide, transparent: true, depthWrite: false,
    })
    metal.forceSinglePass = true
    const geo = new T.PlaneGeometry(w,h)
    const sheet = twin ? new T.InstancedMesh(geo,metal,2) : new T.Mesh(geo,metal)
    sheet.name = name + ' / elevation'
    if (twin && sheet instanceof T.InstancedMesh) {
      const rotation = new T.Matrix4().makeRotationY(turn)
      sheet.setMatrixAt(0,rotation.setPosition(...at))
      sheet.setMatrixAt(1,rotation.setPosition(...twin))
    } else {
      sheet.position.set(...at)
      sheet.rotation.y = turn
    }
    sheet.renderOrder = -12
    parent.add(sheet)
    const bars = build(parent, name, draw)
    const finishes: T.Material[] = []
    bars.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      o.renderOrder = -11
      o.material.transparent = true
      o.material.forceSinglePass = true
      finishes.push(o.material)
    })
    const local = new T.Vector3(...at), center = new T.Vector3()
    if (twin) local.lerp(new T.Vector3(...twin),.5)
    this.runs.push((camera, height) => {
      parent.localToWorld(center.copy(local))
      const detail = detailWeight(gauge * pixelsPerMetre(camera, height, center))
      // Draw the print first, then cover it with the solid parts. Bring the
      // solids almost to full strength before removing their backing.
      sheet.visible = detail < 1
      metal.opacity = 1 - smooth(.18, 1, detail)
      bars.visible = detail > 0
      for (const m of finishes) m.opacity = smooth(0, .85, detail)
    })
  }

  update(camera: T.PerspectiveCamera, height: number) {
    for (const run of this.runs) run(camera, height)
  }
}

/** A bay of the handrail repeated from one upright to the next. */
export function balustrade(detail: DetailBands, parent: T.Group, quay: boolean, span: number, at: XYZ, twin: XYZ, draw: (kit: Workshop) => void) {
  const count = quay ? 16 : 11
  const map = texture(256, 128, g => {
    g.fillStyle = quay ? '#59656a' : '#7b888c'
    const width = 256 * (quay ? .07 : .08) / (span/count)
    g.fillRect(0, 17, width/2, 98)
    g.fillRect(256 - width/2, 17, width/2, 98)
    for (const y of [17, 69]) {
      g.fillRect(0, y-3, 256, quay ? 7 : 9)
      g.fillStyle = '#90a1a6'
      g.fillRect(0, y-3, 256, 2)
      g.fillStyle = quay ? '#59656a' : '#7b888c'
    }
  })
  map.wrapS = T.RepeatWrapping
  map.repeat.x = count
  map.anisotropy = 8
  detail.add(parent, 'Parapet rails', quay ? .07 : .08, { w:span, h:1.25, at, twin, turn:quay ? Math.PI/2 : 0 }, map, draw)
}

/** A different end of a long block can pass each side-plane test even
 * when no part of the block is in the picture. Intersect the possible
 * ranges along the street, allowing the most favourable y and z for each
 * plane. An empty interval proves that all of the geometry is outside. */
function visibleAlongStreet(frustum: T.Frustum, {min, max}: T.Box3) {
  let west = min.x, east = max.x
  for (const plane of frustum.planes) {
    const {x, y, z} = plane.normal
    const d = plane.constant + y * (y < 0 ? min.y : max.y) + z * (z < 0 ? min.z : max.z)
    if (x > 0) west = Math.max(west, -d / x)
    else if (x < 0) east = Math.min(east, -d / x)
    else if (d < 0) return false
    if (west > east) return false
  }
  return true
}

/** A sphere around the full rail line also contains most of the sky.
 * Use a tighter bound on long runs after matrixWorld has been updated.
 * Keep all casters in the first, static shadow pass and restore the
 * scene before raycasting. Moving instance lists do their own culling. */
export function clipLongRuns(scene: T.Scene) {
  const runs: { mesh: T.Mesh; bounds: T.Box3 }[] = []
  const size = new T.Vector3()
  scene.traverse(mesh => {
    if (!(mesh instanceof T.Mesh) || !mesh.frustumCulled) return
    const instances = mesh instanceof T.InstancedMesh
    if (instances && mesh.instanceMatrix.usage !== T.StaticDrawUsage) return
    const shape = instances ? mesh : mesh.geometry
    if (!shape.boundingBox) shape.computeBoundingBox()
    const bounds = shape.boundingBox as T.Box3
    bounds.getSize(size)
    if (Math.max(size.x, size.y, size.z) > 6) runs.push({ mesh, bounds })
  })
  const frustum = new T.Frustum(), vp = new T.Matrix4(), box = new T.Box3()
  const hidden: T.Mesh[] = []
  scene.onBeforeRender = (renderer, _scene, camera) => {
    if (renderer.shadowMap.needsUpdate || renderer.shadowMap.autoUpdate) return
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    // The figures supply a new extent in the same box on every pose.
    for (const {mesh,bounds} of runs) {
      if (!mesh.visible || (mesh instanceof T.InstancedMesh && mesh.instanceMatrix.version)) continue
      if (!visibleAlongStreet(frustum, box.copy(bounds).expandByScalar(.35).applyMatrix4(mesh.matrixWorld))) {
        mesh.visible = false
        hidden.push(mesh)
      }
    }
  }
  scene.onAfterRender = () => {
    for (const mesh of hidden) mesh.visible = true
    hidden.length = 0
  }
}
