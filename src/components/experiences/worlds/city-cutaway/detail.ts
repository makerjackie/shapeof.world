import * as T from 'three'
import { smooth } from './model'
import { build, texture, type Workshop, type XYZ } from './workshop'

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
