import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { beat } from './beat'
import { pointOn } from './circuit'
import { useHeart, type View } from './Heart'
import { Ink } from './liquid'
import type { ValveName } from './load'
import { poseAt, speedAt, timesAt } from './model'
import { bendAt, type Section } from './skin'

const ROUTE_NAMES = ['right_upper', 'right_lower', 'left_a', 'left_b'] as const
/** Millimetres a shut valve keeps free of blood before and after its ring: the leaflets of the inlets hang down, the pockets of the outlets bulge up. */
const CLEAR = { inlet: [6, 15], outlet: [9, 17] } as const
type Gate = { k: 'inlet' | 'outlet'; mark: number; i: number; ring: { at: T.Vector3Tuple; axis: T.Vector3Tuple; radius: number }; x: number; y: number; z: number }
/** Blood carried by the beat: it stops at a shut valve and rushes through an open one. Lies on the given sheet, which follows the cut. */
export function Blood({ view, simple, sheet, section, across }: { view: MutableRefObject<View>; simple: boolean; sheet: T.BufferGeometry; section: Section; across: { uX: { value: T.Vector3 }; uY: { value: T.Vector3 } } }) {
  const heart = useHeart(), { gl, camera, size, invalidate } = useThree(), count = simple ? 700 : 1200, mesh = useRef<T.Mesh>(null)
  const liquid = useMemo(() => new Ink(count, section, across), [count, section, across]), kit = useMemo(() => ({ at: new T.Vector3(), ahead: new T.Vector3(), side: new T.Vector3(), up: new T.Vector3(), way: new T.Vector3() }), [])
  /** Each route with its middle line as it lies in this frame, its two valves and how firmly they hold the blood back. */
  const paths = useMemo(() => ROUTE_NAMES.map((name, n) => {
    const route = heart.routes[name], first = (mm: number) => Math.max(0, route.at.findIndex(a => a >= mm)), gate = (k: Gate['k'], valve: ValveName): Gate => ({ k, mark: route[k], i: first(route[k]), ring: heart.rings[valve], x: 0, y: 0, z: 0 })
    return { route, fresh: n > 1, line: new Float32Array(route.p.length), door: [first(route.inlet * .3), first(route.inlet), first(route.outlet)] as const, gates: n < 2 ? [gate('inlet', 'tricuspid'), gate('outlet', 'pulmonary')] : [gate('inlet', 'mitral'), gate('outlet', 'aortic')] }
  }), [heart]), hold = useRef({ inlet: 0, outlet: 1, ms: 0 })
  const cache = useMemo(() => ({
    valid: false, rate: 0, cut: new T.Vector4(), width: 0, height: 0,
    pose: new T.Matrix4(), lens: new T.Matrix4(), pixels: new T.Vector2(),
  }), [])
  // A restored context has no offscreen density texture, even if the
  // camera and clock are exactly where the visitor left them.
  useEffect(() => {
    const canvas = gl.domElement
    const release = () => { cache.valid = false; liquid.dispose() }
    const refresh = () => { cache.valid = false; invalidate() }
    canvas.addEventListener('webglcontextlost', release)
    canvas.addEventListener('webglcontextrestored', refresh)
    return () => {
      canvas.removeEventListener('webglcontextlost', release)
      canvas.removeEventListener('webglcontextrestored', refresh)
      liquid.dispose()
    }
  }, [cache, gl, invalidate, liquid])
  const drops = useMemo(() => Array.from({ length: count }, (_, i) => {
    const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x) }, path = paths[i % 4]
    return { path, at: r(1) * path.route.length, wide: Math.sqrt(r(2)) * .55, angle: r(3) * 6.283, turn: (r(5) - .5) * .0016, pace: .82 + r(6) * .36, size: 3.6 + r(7) * r(7) * 6 }
  }), [paths, count])
  useEffect(() => { drops.forEach((d, i) => liquid.fresh.setX(i, d.path.fresh ? 1 : 0)); liquid.fresh.needsUpdate = true }, [drops, liquid])
  useFrame((_, delta) => {
    const v = view.current, on = beat.blood.value = T.MathUtils.damp(beat.blood.value, v.blood, 3, delta); beat.time.value += v.step * .001; if (mesh.current) mesh.current.visible = on > .01; if (on <= .01 || beat.cut.value.w > 94) return
    const plane = beat.cut.value, step = v.step, h = hold.current
    // The projected density is only a function of the drops, section and
    // camera. A held step can spend minutes waiting for the next press.
    camera.updateMatrixWorld()
    const stationary = !step && cache.valid && v.ms === h.ms && v.rate === cache.rate &&
      Math.abs(cache.cut.x - plane.x) < 1e-6 && Math.abs(cache.cut.y - plane.y) < 1e-6 &&
      Math.abs(cache.cut.z - plane.z) < 1e-6 && Math.abs(cache.cut.w - plane.w) < 1e-4
    const render = () => {
      liquid.render(gl, camera as T.PerspectiveCamera, size.width * .4, size.height * .4)
      cache.pose.copy(camera.matrixWorld)
      cache.lens.copy(camera.projectionMatrix)
      gl.getDrawingBufferSize(cache.pixels)
      cache.width = size.width
      cache.height = size.height
    }
    if (stationary) {
      if (!cache.pose.equals(camera.matrixWorld) || !cache.lens.equals(camera.projectionMatrix) ||
          cache.width !== size.width || cache.height !== size.height ||
          cache.pixels.x !== gl.domElement.width || cache.pixels.y !== gl.domElement.height) render()
      return
    }
    cache.valid = true
    cache.rate = v.rate
    cache.cut.copy(plane)
    const pose = poseAt(v.ms, timesAt(v.rate)), { at, ahead, side, up, way } = kit
    const jumped = Math.abs(v.ms - h.ms - v.step) > 1
    const out = liquid.drops.array as Float32Array, flow = liquid.flow.array as Float32Array
    h.ms = v.ms
    // A valve pushes the blood off as it shuts. When it opens the blood is let go gently, or it would jump back.
    for (const k of ['inlet', 'outlet'] as const) { const shut = 1 - Math.min(1, pose[k] * 2.2); h[k] = jumped || shut > h[k] ? shut : Math.max(shut, h[k] - step / 150) }
    for (const { route: r, line, gates } of paths) {
      for (let i = 0; i < line.length; i++) line[i] = r.p[i] + r.s[i] * pose.squeeze + r.k[i] * pose.kick
      for (const g of gates) { const i = g.i * 3, [x, y, z] = g.ring.at; g.x = x + line[i] - r.p[i]; g.y = y + line[i + 1] - r.p[i + 1]; g.z = z + line[i + 2] - r.p[i + 2] }
    }
    drops.forEach((drop, i) => {
      const { path } = drop, { route } = path, speed = speedAt(drop.at, route, pose) * drop.pace
      drop.at += speed * step
      drop.angle += drop.turn * step
      if (drop.at >= route.length) drop.at -= route.length
      const below = drop.at > route.inlet && drop.at < route.outlet, r = pointOn(route, drop.at, pose, at) * (below ? 1 - .28 * pose.squeeze : 1); pointOn(route, Math.min(route.length, drop.at + 2), pose, ahead)
      way.copy(ahead).sub(at).normalize(); side.set(way.y, -way.x, .2).normalize(); up.crossVectors(way, side).normalize()
      at.addScaledVector(side, Math.cos(drop.angle) * r * drop.wide).addScaledVector(up, Math.sin(drop.angle) * r * drop.wide)
      const past = () => at.x * plane.x + at.y * plane.y + at.z * plane.z - plane.w - (path.fresh && drop.at > route.outlet - 12 ? bendAt(at.y) : 0)
      const ends = Math.min(1, drop.at / 10, (route.length - drop.at) / 10), over = past(), inside = drop.at > route.inlet * .3 && drop.at < route.outlet + 6; let hidden = over > (!inside ? .4 : plane.y > .6 ? 34 : path.fresh ? 14 : 5)
      // Blood in the half that was taken away is shown just behind the cut, so no chamber looks empty. It has to land in the same chamber, not outside its wall.
      if (inside && over > -.8 && !hidden) {
        const back = over * 1.3 + 1.5; at.x -= plane.x * back; at.y -= plane.y * back; at.z -= plane.z * back
        const { line } = path, from = path.door[drop.at < route.inlet ? 0 : 1], to = path.door[drop.at < route.inlet ? 1 : 2]; let best = 1e9, k = from
        for (let j = from; j <= to; j += 2) { const d = Math.hypot(at.x - line[j * 3], at.y - line[j * 3 + 1], at.z - line[j * 3 + 2]) - route.r[j] * .9; if (d < best) { best = d; k = j } }
        if (best > 0) { const x = line[k * 3], y = line[k * 3 + 1], z = line[k * 3 + 2], wide = route.r[k] * .9, f = wide / (wide + best); hidden = best > 6; at.set(x + (at.x - x) * f, y + (at.y - y) * f, z + (at.z - z) * f) }
      }
      for (const g of path.gates) {
        const firm = h[g.k]; if (hidden || firm < .01 || Math.abs(drop.at - g.mark) > 45) continue
        const [x, y, z] = g.ring.axis, dx = at.x - g.x, dy = at.y - g.y, dz = at.z - g.z, along = dx * x + dy * y + dz * z, off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)), before = drop.at < g.mark, want = CLEAR[g.k][before ? 0 : 1], short = want - (before ? -along : along)
        const push = Math.min(want + 8, 2 * Math.log1p(Math.exp(Math.min(20, short / 2)))) * firm * (1 - T.MathUtils.smoothstep(off, g.ring.radius * 1.15, g.ring.radius * 1.6)) * (before ? -1 : 1); at.x += x * push; at.y += y * push; at.z += z * push
      }
      flow[i * 3] = way.x * speed
      flow[i * 3 + 1] = way.y * speed
      flow[i * 3 + 2] = way.z * speed
      out[i * 4] = at.x; out[i * 4 + 1] = at.y; out[i * 4 + 2] = at.z; out[i * 4 + 3] = hidden ? 0 : drop.size * ends
    })
    liquid.flow.needsUpdate = liquid.drops.needsUpdate = true
    render()
  })
  return <mesh ref={mesh} geometry={sheet} material={liquid.surface} renderOrder={1.5} frustumCulled={false} />
}
