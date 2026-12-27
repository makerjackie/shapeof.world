import * as T from 'three'
import { LOBBY } from './bridge'
import { group, pi, vec } from './craft'
import { agentGeometry, baggageHandler, createPerson, crowdGeometry, seatedGeometry } from './people'
import { gateWalk, hallWalk, passage, WAITING, type Place } from './concourse'
import { envelope, type Shot, type Plan } from './model'

type Walk = { x: number; y: number; z: number; yaw: number }

/** Only upload the subset of each pose visible through this lens. Buffer
 * matrices are reused when the viewer pauses or inspects the terminal. */
function extras(parent: T.Group) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .79 })
  const frustum = new T.Frustum(), lens = new T.Matrix4(), bound = new T.Sphere(vec(), 1.23)
  function build(places: Place[], geometry: (seed: number) => T.BufferGeometry) {
    const batches = new Map<number, T.Matrix4[]>()
    for (const { x, z, yaw, seed } of places) {
      if (!batches.has(seed)) batches.set(seed, [])
      batches.get(seed)!.push(new T.Matrix4().makeRotationY(yaw).setPosition(x, LOBBY + .009, z))
    }
    return [...batches].map(([seed, list]) => {
      const mesh = new T.InstancedMesh(geometry(seed), material, list.length)
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      parent.add(mesh)
      return { mesh, list }
    })
  }
  const groups = [...build(WAITING.standing, crowdGeometry), ...build(WAITING.seated, seatedGeometry),
    ...build(WAITING.staff, agentGeometry)]
  return (camera: T.PerspectiveCamera) => {
    if (!parent.visible || !parent.parent?.visible) return
    frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const { mesh, list } of groups) {
      let n = 0
      for (const matrix of list) {
        bound.center.setFromMatrixPosition(matrix)
        bound.center.y += .86
        if (frustum.intersectsSphere(bound)) mesh.setMatrixAt(n++, matrix)
      }
      mesh.count = n
      mesh.visible = n > 0
      if (n) mesh.instanceMatrix.needsUpdate = true
    }
  }
}

/** Compression is editorial. Derive the gait phase from distance for tracked
 * walks so pausing the film and scrubbing it backwards also moves the feet. */
export function travellers(scene: T.Scene) {
  const visitors = group(scene)
  const crowd = group(visitors)
  const cull = extras(crowd)
  const hero = createPerson('hero')
  const stream = Array.from({ length: 13 }, (_, i) => createPerson('pax', i))
  const aisle = Array.from({ length: 12 }, (_, i) => createPerson('pax', 30 + i))
  const staff = Array.from({ length: 7 }, (_, i) => createPerson('crew', i === 0 ? 0 : (i - 1) % 4 + 1))
  visitors.add(hero.root, ...[...stream, ...aisle, ...staff].map(v => v.root))
  const head = vec()
  const move = (person: typeof hero, p: Walk, time: number, walk: number, gesture = 0) => {
    person.root.position.set(p.x, p.y + .011, p.z)
    person.root.rotation.y = p.yaw
    person.update(time, walk, gesture)
  }
  function place(shot: Shot, u: number, minute: number, plan: Plan, time: number, cut: number) {
    const transfer = shot === 'transfer', boarding = shot === 'board', belt = shot === 'sort'
    const close = minute > -1 && minute < plan.push + .4 && !belt
    visitors.visible = close
    if (!close) return head
    crowd.visible = transfer || boarding || shot === 'dock' || (shot === 'dispatch' && cut <= .06)
    hero.root.visible = transfer || (boarding && minute < plan.seated)
    if (transfer) {
      const pos = hallWalk(u)
      move(hero, pos, pos.distance / 1.4, 1, Math.max(envelope(u, .018, .069, .184, .24), envelope(u, .4, .47, .504, .55)))
    } else if (boarding) {
      const pos = gateWalk(u)
      move(hero, pos, pos.distance / 1.4, 1, envelope(u, .02, .06, .126, .17))
    }
    for (const [i, person] of aisle.entries()) {
      const pose = passage(i, u * 13)
      person.root.visible = (transfer || boarding) && pose.z > -81
      if (person.root.visible) move(person, pose, pose.distance / 1.4, 1)
    }
    const exits = minute > 2 && minute < plan.deplane
    const enters = minute >= plan.boarding && minute < plan.seated
    for (const [i, person] of stream.entries()) {
      const walk = (i + 1) / (stream.length + 1)
      const f = boarding ? (u + walk) % 1 : (time * .034 + walk) % 1
      person.root.visible = (exits || enters) && f <= .98
      if (!person.root.visible) continue
      const pose = gateWalk(exits ? 1 - f : f)
      if (exits) pose.yaw += pi
      move(person, pose, (exits ? -1 : 1) * pose.distance / 1.4, 1)
    }
    const handler = (idx: number, x: number, z: number, yaw: number, show: boolean, motion = 0, gesture = 0) => {
      const person = staff[idx]
      person.root.visible = show
      if (show) move(person, { x, y: .051, z, yaw }, time, motion, gesture)
    }
    const phase = Math.sin(time * .78), step = Math.cos(time * .55)
    handler(0, 20.68, -3.1, -pi + .17, shot === 'dock' || shot === 'push', 0, shot === 'dock' && minute < .25 ? 1 : .16)
    const porter = staff[1]
    porter.root.visible = minute > 1 && minute < plan.bags
    if (porter.root.visible) {
      const q = (minute - plan.bags + 4) / .75
      const h = baggageHandler(q)
      porter.root.position.set(h.x, h.y, h.z)
      porter.root.rotation.y = h.yaw
      porter.update(time, 0, 0, q)
    }
    handler(2, 9.13, 9.04 + .32 * phase, .88, minute > .52 && minute < plan.bags, 0)
    handler(3, -7.68, 8.8, pi, minute > 2 && minute < plan.catering)
    handler(4, -5 + 1.6 * phase, 8.75, Math.cos(time * .78) < 0 ? pi : 0, minute > 10 && minute < plan.fuel, Math.abs(Math.cos(time * .78)) * .86)
    handler(5, -10.25, -5.6 + 1.9 * step, Math.sin(time * .55) > 0 ? pi / 2 : -pi / 2, minute > 2 && minute < plan.closed, .72 * Math.abs(Math.sin(time * .55)))
    handler(6, 18.5, 3.6, pi, minute > 1 && minute < plan.closed, 0)
    head.copy(hero.root.position); head.y += 1.04
    return head
  }
  return Object.assign(place, { cull })
}
