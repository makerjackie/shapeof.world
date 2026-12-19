import * as T from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { isRenderableMesh, type VisualMesh } from '../sim/visual-pack'

/** Placeholder materials: the two greys of the upstream model (rgba 0.2 and 0.7). The look pass replaces these. */
function placeholderMaterial(rgba: ArrayLike<number>) {
  const dark = rgba[0] < 0.4
  return new T.MeshStandardMaterial({
    color: new T.Color(rgba[0], rgba[1], rgba[2]).convertSRGBToLinear(),
    metalness: dark ? 0.15 : 0.3,
    roughness: dark ? 0.62 : 0.42,
  })
}

export type RobotBody = { body: number; group: T.Group }
export type RobotRig = {
  bodies: Array<RobotBody>
  /** Meshes the pointer can grab; userData.body is the MuJoCo body id. */
  pickables: Array<T.Mesh>
  triangles: number
  dispose: () => void
}

/**
 * One group per MuJoCo body, each mesh at the geom pose written in the XML. The group matrices are
 * set from the simulation every frame (MuJoCo frame, z up; the caller rotates the root to y up).
 */
export function buildRobotRig(meshes: ReadonlyArray<VisualMesh>, bodyId: (name: string) => number): RobotRig {
  const materials = new Map<string, T.MeshStandardMaterial>()
  const geometries: Array<T.BufferGeometry> = []
  const groups = new Map<number, T.Group>()
  const pickables: Array<T.Mesh> = []
  let triangles = 0
  for (const item of meshes) {
    if (!isRenderableMesh(item.mesh)) continue
    const body = bodyId(item.body)
    if (body < 0) throw new Error(`visual mesh ${item.mesh} hangs on unknown body ${item.body}`)
    let group = groups.get(body)
    if (!group) {
      group = new T.Group()
      group.name = item.body
      group.matrixAutoUpdate = false
      groups.set(body, group)
    }
    const indexed = new T.BufferGeometry()
    indexed.setAttribute('position', new T.BufferAttribute(item.positions, 3))
    indexed.setIndex(new T.BufferAttribute(item.indices, 1))
    const geometry = toCreasedNormals(indexed, Math.PI / 5)
    indexed.dispose()
    geometries.push(geometry)
    const key = item.rgba.join(',')
    let material = materials.get(key)
    if (!material) {
      material = placeholderMaterial(item.rgba)
      materials.set(key, material)
    }
    const mesh = new T.Mesh(geometry, material)
    mesh.name = item.mesh
    mesh.position.set(item.pos[0], item.pos[1], item.pos[2])
    mesh.quaternion.set(item.quat[1], item.quat[2], item.quat[3], item.quat[0]) // MuJoCo w,x,y,z
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.userData.body = body
    group.add(mesh)
    pickables.push(mesh)
    triangles += item.nf
  }
  return {
    bodies: [...groups].map(([body, group]) => ({ body, group })),
    pickables,
    triangles,
    dispose: () => {
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials.values()) material.dispose()
    },
  }
}

/** MuJoCo world (z up) to three.js world (y up): (x, y, z) -> (x, z, -y). */
export function mujocoToThree(x: number, y: number, z: number, out: T.Vector3) {
  return out.set(x, z, -y)
}

/** three.js world back to MuJoCo world. */
export function threeToMujoco(point: T.Vector3): [number, number, number] {
  return [point.x, -point.z, point.y]
}
