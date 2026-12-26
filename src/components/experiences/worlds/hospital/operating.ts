import * as T from 'three'
import { glowMap, Parts, place, X, type V } from './geometry'
import { clamp, mix } from './model'
import { theatreBeams } from './ward'

const heads = theatreBeams(-9.475, -.535)
const target = heads[0].target
const height = 1.669, radius = .238, depth = -.174
const rays = heads.flatMap(({ emitters }) => emitters.map(source => {
  const f = (height - target[1]) / (source[1] - target[1])
  const hit: V = [mix(target[0], source[0], f), height, mix(target[2], source[2], f)]
  return { source, hit }
}))
export const lightCount = rays.length
const plateX = (p: number) => target[0] + (clamp(p) - .5) * 1.322

/** Count geometrical paths to the centre of the demonstration spot. This count
 * is deliberately not expressed as illuminance or a percentage of brightness. */
export function reachesTable(p: number, index: number) {
  const pos = rays[index].hit
  return (pos[0] - plateX(p)) ** 2 + (pos[2] - depth) ** 2 > radius ** 2
}
export function visibleLightCount(p: number) {
  let n = 0
  for (let i = 0; i < lightCount; i++) if (reachesTable(p, i)) n++
  return n
}

export function operatingLights() {
  const root = new T.Group()
  const b = new Parts()
  b.cyl('#30485d', 0, 0, 0, radius, .036, 'matte', undefined, 60)
  b.cyl('#102d40', 0, .018, 0, radius - .022, .006, 'matte', undefined, 60)
  b.loop('#ffc36d', 0, 0, 0, radius, .008, 'lamp', X, 60)
  b.loop('#c69968', 0, .023, 0, radius * .84, .003, 'lamp', X, 48)
  const plate = b.finish(root)
  const material = new T.MeshBasicMaterial({
    transparent: true, opacity: .57, blending: T.AdditiveBlending, depthWrite: false,
  })
  const threads = new T.InstancedMesh(new T.CylinderGeometry(.005, .005, 1, 5), material, lightCount)
  threads.frustumCulled = false
  threads.renderOrder = 5
  root.add(threads)
  const shaft = new T.Object3D()
  const base = new T.Vector3(), axis = new T.Vector3(), up = new T.Vector3(0, 1, 0)
  const cyan = new T.Color(0x70efef), amber = new T.Color(0xffba55)
  const spot = place(root, new T.Mesh(new T.PlaneGeometry(.692, .692), new T.MeshBasicMaterial({
    map: glowMap(), color: 0xfff9dd, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })), ...target)
  spot.rotation.x = -Math.PI / 2
  const ring = place(root, new T.Mesh(new T.RingGeometry(.139, .148, 40),
    new T.MeshBasicMaterial({ color: 0xffedbb, transparent: true, opacity: .751 })), ...target)
  ring.rotation.x = -Math.PI / 2
  let previous = -1
  return {
    root,
    update(p: number) {
      if (p === previous) return
      previous = p
      const x = plateX(p)
      plate.position.set(x, height, depth)
      let lit = 0
      rays.forEach(({ source, hit }, i) => {
        const pass = reachesTable(p, i)
        if (pass) lit++
        base.set(...source); axis.set(...(pass ? target : hit)).sub(base)
        shaft.position.copy(base).addScaledVector(axis, .5)
        shaft.scale.y = axis.length()
        shaft.quaternion.setFromUnitVectors(up, axis.normalize()); shaft.updateMatrix()
        threads.setMatrixAt(i, shaft.matrix)
        threads.setColorAt(i, pass ? cyan : amber)
      })
      spot.material.opacity = .095 + .857 * lit / lightCount
      threads.instanceMatrix.needsUpdate = true
      threads.instanceColor!.needsUpdate = true
    },
  }
}
