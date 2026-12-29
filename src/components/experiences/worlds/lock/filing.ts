import * as T from 'three'
import { batch, box, group, keyBody, mount, screw, turn, type Rig } from './fixtures'
import { finish, pin, spring } from './hardware'
import { BORE, CUTS, FLOOR, PLUG, PITCH, SPRING_SEAT, STATIONS, WIRE, clamp, ease, lower, upper } from './model'
import { FILE_CONTACT, FILE_SECONDS, TRACK_SECONDS, type Pose } from './pose'

// Sweep a triangular file through a short bend. Its flat land lies on
// the floor of the cut and its faces are steeper than the tooth flanks.
// Only the shank bends, well in front of the blade.
function needleFile() {
  const profile = [
    [-0.195, 0],
    [0.195, 0],
    [0.232, 0.013],
    [0.254, 0.031],
    [1.14, 0.981],
    [1.157, 1.03],
    [1.143, 1.073],
    [0.057, 2.235],
    [0, 2.251],
    [-0.057, 2.235],
    [-1.143, 1.073],
    [-1.157, 1.03],
    [-1.14, 0.981],
    [-0.254, 0.031],
    [-0.232, 0.013],
  ]
  const path = [-1.94, -1.89, 1.65, ...Array.from({ length: 12 }, (_, i) => 1.65 + 0.26 * (i + 1)), 14.65]
  const verts: number[] = [],
    triangles: number[] = []
  const pos = new T.Vector3(0, 1.12, path[0])
  const q = new T.Quaternion()
  const point = new T.Vector3()
  const n = profile.length
  for (const [j, z] of path.entries()) {
    const t = ease((z - 1.65) / 3.12)
    q.setFromEuler(new T.Euler(0.335 * t, 0.718 * t, 0, 'YXZ'))
    if (j > 0) pos.add(point.set(0, 0, z - path[j - 1]).applyQuaternion(q))
    for (const [i, [x, y]] of profile.entries()) {
      point
        .set(x, y - 1.12, 0)
        .multiplyScalar(j === 0 ? 0.96 : 1)
        .applyQuaternion(q)
        .add(pos)
      verts.push(...point.toArray())
      const a = j * n + i,
        b = j * n + ((i + 1) % n)
      if (j > 0) triangles.push(a - n, b - n, a, b - n, b, a)
      if (j === 0 && i >= 2) triangles.push(0, i, i - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const ferrule = turn(
    [
      [0, 0],
      [1.36, 0],
      [1.88, 0.14],
      [1.96, 0.38],
      [1.94, 2.87],
      [1.68, 3.16],
      [0, 3.16],
    ],
    0,
    48,
    0.5,
  )
  const knob = turn(
    [
      [0, 0],
      [1.68, 0],
      [1.94, 0.18],
      [2.21, 1.39],
      [2.68, 4],
      [2.77, 6.7],
      [2.44, 8.73],
      [1.64, 9.6],
      [0, 9.88],
    ],
    17,
    48,
  )
  const shank = (part: T.BufferGeometry, z: number) =>
    part
      .rotateX(Math.PI / 2)
      .translate(0, 0, z)
      .applyQuaternion(q)
      .translate(pos.x, pos.y, pos.z)
  return batch([finish(g, 19), shank(ferrule, -0.053), shank(knob, 3.1)])
}

// A section of the five chambers in a bench jig. The comb lifts clear
// for each stroke. The changing lower pins represent choosing new parts.
export function filing(rig: Rig) {
  const rootNode = group(),
    rack = group(rootNode)
  const { metal } = rig
  const blank = keyBody(rig, rootNode, CUTS, true)
  const x0 = STATIONS[2],
    top = SPRING_SEAT,
    side = 2.48
  const beams = [
    box(24.8, 1.72, 4.7, 0.21, 0, 0.24).translate(x0, top + 0.86, -1.85),
    box(24.12, 17, 1.65, 0.18, 5).translate(x0, top - 8.52, -2.36),
  ]
  for (let i = 0; i < 6; i++) {
    const w = i === 0 || i === 5 ? side : PITCH - 2 * BORE
    const x = i === 5 ? STATIONS[4] + BORE + w / 2 : STATIONS[i] - BORE - w / 2
    beams.push(box(w, 16.84, 2.08, 0.065, 7, 0.13).translate(x, top - 8.42, -0.66))
    if (i === 0 || i === 5) beams.push(...screw(0.69, x, top - 1.98, 0.38, x))
  }
  const helix = spring()
  const slots = STATIONS.map((x, i) => {
    const channel = finish(new T.CylinderGeometry(BORE, BORE, 16.75, 32, 1, true, Math.PI / 2, Math.PI), 8)
    // Reverse the faces of the inner wall.
    const index = channel.index!
    for (let k = 0; k < index.count; k += 3) {
      const a = index.getX(k)
      index.setX(k, index.getX(k + 2))
      index.setX(k + 2, a)
    }
    const n = channel.getAttribute('normal')
    for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k))
    beams.push(channel.translate(x, top - 8.375, 0))
    const cut = CUTS[i]
    const foot = mount(pin(lower(cut), true), rack, metal, x)
    const head = mount(pin(upper(cut), false), rack, metal, x, PLUG)
    const coil = mount(helix, rack, metal, x)
    coil.frustumCulled = false
    return { foot, head, coil, cut: cut as number }
  })
  mount(batch(beams), rack, metal)
  const supports = [
    box(28.6, 2.22, 10.9, 0.53, 17, 0.24).translate(x0, FLOOR + 1.11, -1.56),
    box(27.92, 0.45, 9.7, 0.16, 0, 0.55).translate(x0, FLOOR + 2.23, -1.67),
    box(24.28, -PLUG - FLOOR - 2.44, 6.05, 0.18, 4).translate(x0, (-PLUG + FLOOR + 2.44) / 2, -0.63),
    box(27.4, 25.7, 2.7, 0.32, 17).translate(x0, FLOOR + 15.23, -5.07),
  ]
  for (const x of [1.94, 25.57]) {
    supports.push(
      box(1.88, 30.3, 1.83, 0.35, 4, 0.35).translate(x, FLOOR + 17.53, -3.61),
      ...screw(0.63, x, FLOOR + 3.35, 2.38, 1.37 * x),
    )
  }
  mount(batch(supports), rootNode, metal)

  const tool = mount(needleFile(), rootNode, metal)

  // A single curl is drawn with a different radius, age and trajectory
  // per instance, both in the colour pass and in the lamp's depth pass.
  const radius = 0.15
  const track = new T.CatmullRomCurve3(
    Array.from({ length: 8 }, (_, j) => new T.Vector3(radius * Math.sin(j), radius * Math.cos(j), radius * 0.38 * j)),
  )
  const curls = 18
  const chips = new T.InstancedMesh(finish(new T.TubeGeometry(track, 13, 0.049, 5, false), 12, 0.84), metal, curls)
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  chips.frustumCulled = false
  rootNode.add(chips)
  const chip = new T.Object3D()
  const line = mount(finish(new T.PlaneGeometry(20.22, 1.52), 12), rack, rig.seam, x0, PLUG, 1.12)

  function display(p: Pose) {
    blank.recut(p.cuts)
    const t = p.stroke,
      i = p.tool,
      filing = i >= 0 && t < 1
    tool.visible = filing
    const clear = filing ? ease(t / 0.137) * ease((1 - t) / 0.201) : 0
    rack.position.y = clear * 3.83
    if (filing) {
      const pass = ease((t - FILE_CONTACT) / 0.37)
      const retreat = 1 - ease(t / FILE_CONTACT) * ease((1 - t) / 0.33)
      const free = ease((retreat - 0.24) / 0.76)
      tool.position.set(
        STATIONS[i] + free * 14,
        p.heights[i] + retreat * 2.04 + free * 2.2,
        1.18 * (1 - pass) + retreat * 13.69,
      )
    }
    line.visible = !filing
    for (const [k, s] of slots.entries()) {
      const depth = p.cuts[k]
      if (s.cut !== depth) {
        s.foot.geometry.dispose()
        s.foot.geometry = pin(lower(depth), true)
        if (upper(depth) !== upper(s.cut)) {
          s.head.geometry.dispose()
          s.head.geometry = pin(upper(depth), false)
        }
        s.cut = depth
      }
      s.foot.position.y = p.heights[k]
      s.head.position.y = s.foot.position.y + lower(depth)
      s.coil.position.y = s.head.position.y + upper(depth)
      s.coil.scale.y = top - s.coil.position.y - WIRE
    }
    // Keep the zero-count mesh in the render list. That prepares the
    // instance shader before contact, without drawing any invisible chips.
    chips.count = 0
    if (!filing || t < FILE_CONTACT) return
    for (let j = 0; j < curls; j++) {
      const a = t - FILE_CONTACT - 0.009 * j
      if (a < 0) break
      const speed = 9 + ((j * 43) % 17),
        theta = j * 7.32
      const y = p.heights[i] + speed * 0.94 * a - 34 * a * a
      chip.position.set(
        STATIONS[i] + a * (speed * Math.cos(theta) - 4),
        Math.max(FLOOR + 0.19, y),
        1.22 + a * (5 + 0.47 * speed),
      )
      chip.rotation.set(16 * a, theta, 31 * a)
      const r = 0.089 + (0.114 * ((j * 71) % 31)) / 31
      chip.scale.setScalar((r / radius) * clamp((1 - t) * 8))
      chip.updateMatrix()
      chips.setMatrixAt(chips.count++, chip.matrix)
    }
    chips.instanceMatrix.needsUpdate = true
  }

  // Finish a stroke even if the user jumps to another chapter before
  // the chips land. The incoming scene already has its own pose.
  let last: Pose | undefined
  return {
    root: rootNode,
    update(p: Pose) {
      last = p.tool >= 0 ? { ...p } : undefined
      display(p)
    },
    depart(progress: number) {
      if (!last) return
      // The camera starts from rest with a cubic ease. Undo that easing to
      // let the chips continue in real time while the camera moves away.
      const elapsed = 0.5 + Math.sin(Math.asin(2 * progress - 1) / 3)
      const stroke = clamp(last.stroke + (elapsed * TRACK_SECONDS) / FILE_SECONDS)
      display({ ...last, stroke })
      if (stroke === 1) last = undefined
    },
  }
}
