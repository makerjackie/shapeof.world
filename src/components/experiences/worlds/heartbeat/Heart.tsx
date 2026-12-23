import { useFrame, useLoader, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { assetUrl } from '~/lib/asset-host'
import { beat, makeFlesh, type Flesh } from './flesh'
import { HeartLoader, type Heart as HeartData, type PartName, type Wire } from './load'
import { poseAt, speedAt, timesAt, type Pose, type Route } from './model'

export const HEART_URL = '/assets/heartbeat/v1/heart.bin'
/** What the clock and the visitor decide, read by the scene in every frame. */
export type View = {
  /** Milliseconds since the sinus node fired, and beats a minute. */
  ms: number; rate: number
  /** Milliseconds that went by in the heart during this frame. */
  step: number
  /** 0 whole … 1 cut open to the middle. */
  open: number; cut: CutName
  wave: boolean; blood: boolean
}
export const useHeart = () => useLoader(HeartLoader, assetUrl(HEART_URL)) as HeartData

/** Two ways to cut: `rooms` runs through all four chambers and is seen from above; `outlet` is seen from the front and runs through the way out of the left ventricle. */
export type CutName = 'rooms' | 'outlet'
export const CUTS: Record<CutName, { n: T.Vector3; open: number; closed: number }> = {
  rooms: { n: new T.Vector3(.15, .87, .47).normalize(), open: -15, closed: 96 },
  outlet: { n: new T.Vector3(.06, .4, .915).normalize(), open: 3, closed: 62 },
}
/** Turns and moves the shared cut towards where it should be. */
export function moveCut(n: T.Vector3, w: number, delta: number, speed = 5) {
  const c = beat.cut.value, f = 1 - Math.exp(-speed * delta), k = c.w > 60 ? 1 : f
  const x = c.x + (n.x - c.x) * k, y = c.y + (n.y - c.y) * k, z = c.z + (n.z - c.z) * k, l = Math.hypot(x, y, z); c.set(x / l, y / l, z / l, c.w + (w - c.w) * f)
}

export function Heart({ view, onPick }: { view: MutableRefObject<View>; onPick?: (at: T.Vector3) => void }) {
  const heart = useHeart()
  const list = useMemo(() => [...heart.parts].map(([name, geometry]) => ({ name, geometry, ...makeFlesh(name) })), [heart])
  useEffect(() => () => list.forEach(l => { l.surface.dispose(); l.depth.dispose(); l.cap?.dispose(); l.counts.forEach(c => c.dispose()) }), [list])
  useFrame((_, delta) => {
    const v = view.current, t = timesAt(v.rate), pose = poseAt(v.ms, t)
    beat.squeeze.value = pose.squeeze; beat.kick.value = pose.kick; beat.inlet.value = pose.inlet; beat.outlet.value = pose.outlet
    beat.now.value = ((v.ms % t.beat) + t.beat) % t.beat; beat.back.value = Math.min(t.stop + 30, t.beat)
    beat.wave.value = T.MathUtils.damp(beat.wave.value, v.wave ? 1 : 0, 5, delta)
    const cut = CUTS[v.cut]; if (!locked.on) moveCut(cut.n, T.MathUtils.lerp(cut.closed, cut.open, v.open), delta)
  })
  const pick = onPick && ((e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(e.point) })
  return <group>{list.map((l, i) => <Piece key={l.name} order={10 * i} {...l} onClick={pick} />)}</group>
}
/** While a red cell is followed, the camera places the cut instead. */
export const locked = { on: false }
const SHEET = new T.PlaneGeometry(320, 320), FORWARD = new T.Vector3(0, 0, 1), way = new T.Vector3()
function Piece({ name, geometry, surface, depth, counts, cap, order, onClick }: Flesh & { name: PartName; geometry: T.BufferGeometry; order: number; onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const extra = useRef<T.Group>(null), sheet = useRef<T.Mesh>(null), skin = useRef<T.Mesh>(null)
  // The slanted cut leaves only a crumb of the lung artery, floating in the air.
  useFrame(() => { const c = beat.cut.value, scrap = name === 'pulm' && c.y > .7 && c.w < 2; way.set(c.x, c.y, c.z); if (extra.current) extra.current.visible = c.w < 94 && !scrap; if (skin.current) skin.current.visible = !scrap; if (sheet.current) { sheet.current.quaternion.setFromUnitVectors(FORWARD, way); sheet.current.position.copy(way).multiplyScalar(c.w) } })
  return <>
    <mesh ref={skin} name={name} geometry={geometry} material={surface} customDepthMaterial={depth} castShadow receiveShadow frustumCulled={false} onClick={onClick} />
    {cap && <group ref={extra}>
      {counts.map((m, i) => <mesh key={i} geometry={geometry} material={m} renderOrder={order + 1 + i} frustumCulled={false} raycast={() => null} />)}
      <mesh ref={sheet} geometry={SHEET} material={cap} renderOrder={order + 3} receiveShadow raycast={() => null} />
    </group>}
  </>
}

/** Point `at` millimetres along a route, moved with the walls. Writes into `out`; returns the channel's half width there. */
export function pointOn(route: Route, at: number, pose: Pose, out: T.Vector3): number {
  let lo = 0, hi = route.at.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (route.at[mid] <= at) lo = mid; else hi = mid }
  const f = T.MathUtils.clamp((at - route.at[lo]) / Math.max(1e-6, route.at[hi] - route.at[lo]), 0, 1), get = (c: number) => {
    const a = lo * 3 + c, b = hi * 3 + c
    return route.p[a] * (1 - f) + route.p[b] * f + (route.s[a] * (1 - f) + route.s[b] * f) * pose.squeeze + (route.k[a] * (1 - f) + route.k[b] * f) * pose.kick
  }
  out.set(get(0), get(1), get(2)); return route.r[lo] * (1 - f) + route.r[hi] * f
}

/** One disc, thinner in the middle, like a red cell. Drawn a thousand times too large. */
export function cellShape(radius: number): T.BufferGeometry {
  const line: T.Vector2[] = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI, r = Math.sin(a), y = Math.cos(a); line.push(new T.Vector2(r * radius, y * radius * (.17 + .24 * r * r) * (r > .98 ? .9 : 1))) }
  return new T.LatheGeometry(line, 18)
}
const CELLS = 1500
const ROUTE_NAMES = ['right_upper', 'right_lower', 'left_a', 'left_b'] as const
/** Red cells carried by the beat: they stop at a shut valve and rush through an open one. */
export function Blood({ view }: { view: MutableRefObject<View> }) {
  const heart = useHeart(), mesh = useRef<T.InstancedMesh>(null)
  const kit = useMemo(() => ({ shape: cellShape(1.5), paint: new T.MeshStandardMaterial({ roughness: .42 }), at: new T.Vector3(), ahead: new T.Vector3(), side: new T.Vector3(), up: new T.Vector3(), way: new T.Vector3(), m: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler(), s: new T.Vector3() }), [])
  const cells = useMemo(() => Array.from({ length: CELLS }, (_, i) => {
    const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x) }, route = heart.routes[ROUTE_NAMES[i % 4]]
    return { route, at: r(1) * route.length, wide: Math.sqrt(r(2)) * .82, angle: r(3) * 6.283, spin: r(4) * 6.283, turn: (r(5) - .5) * .006, blue: i % 4 < 2, pace: .82 + r(6) * .36 }
  }), [heart])
  useEffect(() => { const c = new T.Color(); cells.forEach((cell, i) => mesh.current?.setColorAt(i, c.set(cell.blue ? '#4a63c0' : '#e0382c').offsetHSL(0, 0, Math.sin(i * 7.7) * .05))); if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true }, [cells])
  useEffect(() => () => { kit.shape.dispose(); kit.paint.dispose() }, [kit])
  useFrame(() => {
    const m = mesh.current, v = view.current; if (!m) return
    m.visible = v.blood; if (!v.blood) return
    const pose = poseAt(v.ms, timesAt(v.rate)), { at, ahead, side, up, way, q, e, s } = kit, plane = beat.cut.value, step = Math.min(v.step, 40)
    cells.forEach((cell, i) => {
      cell.at += speedAt(cell.at, cell.route, pose) * step * cell.pace; cell.spin += cell.turn * step
      if (cell.at >= cell.route.length) cell.at -= cell.route.length
      const r = pointOn(cell.route, cell.at, pose, at); pointOn(cell.route, Math.min(cell.route.length, cell.at + 2), pose, ahead)
      way.copy(ahead).sub(at).normalize(); side.set(way.y, -way.x, .2).normalize(); up.crossVectors(way, side).normalize()
      at.addScaledVector(side, Math.cos(cell.angle) * r * cell.wide).addScaledVector(up, Math.sin(cell.angle) * r * cell.wide)
      const ends = Math.min(1, cell.at / 6, (cell.route.length - cell.at) / 6), over = at.x * plane.x + at.y * plane.y + at.z * plane.z - plane.w, inside = cell.at > cell.route.inlet * .3 && cell.at < cell.route.outlet + 6, hidden = over > (!inside ? .4 : plane.y > .6 ? 34 : cell.blue ? 5 : 14)
      // Blood in the half that was taken away is shown just behind the cut, so no chamber looks empty.
      if (inside && over > -.8 && !hidden) { const back = over * 1.3 + 1.5; at.x -= plane.x * back; at.y -= plane.y * back; at.z -= plane.z * back }
      s.setScalar(hidden ? 0 : ends); q.setFromEuler(e.set(cell.spin, cell.angle, cell.spin * .6)); m.setMatrixAt(i, kit.m.compose(at, q, s))
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[kit.shape, kit.paint, CELLS]} frustumCulled={false} castShadow />
}

/** The heart's own wiring, lit where the signal is. */
export function Wires({ view }: { view: MutableRefObject<View> }) {
  const heart = useHeart(), show = useMemo(() => ({ value: 0 }), [])
  const { geometry, material } = useMemo(() => {
    const wide: Record<Wire['kind'], number> = { atrial: .42, his: 1, branch: .72, purkinje: .34 }, P: number[] = [], S: number[] = [], K: number[] = [], N: number[] = [], W: number[] = [], I: number[] = [], sides = 6
    for (const w of heart.wires) {
      const n = w.p.length / 3, first = P.length / 3, at = (i: number) => new T.Vector3().fromArray(w.p, i * 3), up = new T.Vector3(.3, .2, .93)
      for (let i = 0; i < n; i++) {
        const way = at(Math.min(n - 1, i + 1)).sub(at(Math.max(0, i - 1))).normalize(), a = new T.Vector3().crossVectors(way, up).normalize(), b = new T.Vector3().crossVectors(way, a)
        for (let k = 0; k < sides; k++) { const g = k / sides * Math.PI * 2, o = a.clone().multiplyScalar(Math.cos(g)).addScaledVector(b, Math.sin(g)), p = at(i).addScaledVector(o, wide[w.kind]); P.push(p.x, p.y, p.z); N.push(o.x, o.y, o.z); W.push(w.from + (w.to - w.from) * i / (n - 1)); for (let c = 0; c < 3; c++) { S.push(w.s[i * 3 + c]); K.push(w.k[i * 3 + c]) } }
        if (i) for (let k = 0; k < sides; k++) { const q = first + (i - 1) * sides + k, r = first + (i - 1) * sides + (k + 1) % sides; I.push(q, r, q + sides, r, r + sides, q + sides) }
      }
    }
    const g = new T.BufferGeometry(), put = (name: string, a: number[], size: number) => g.setAttribute(name, new T.Float32BufferAttribute(a, size)); put('position', P, 3); put('normal', N, 3); put('aSqueeze', S, 3); put('aKick', K, 3); put('aWhen', W, 1); g.setIndex(I)
    const m = new T.ShaderMaterial({
      transparent: true, depthTest: false, uniforms: { uSqueeze: beat.squeeze, uKick: beat.kick, uNow: beat.now, uShow: show },
      vertexShader: 'attribute vec3 aSqueeze, aKick; attribute float aWhen; uniform float uSqueeze, uKick; varying float vWhen, vRim; void main() { vWhen = aWhen; vec4 at = modelViewMatrix * vec4(position + aSqueeze * uSqueeze + aKick * uKick, 1.); vRim = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * at; }',
      fragmentShader: 'uniform float uNow, uShow; varying float vWhen, vRim; void main() { float age = uNow - vWhen, front = exp(-age * age / (age > 0. ? 320. : 20.)), past = step(0., age) * exp(-age / 160.); vec3 c = mix(vec3(.86, .74, .4), vec3(.6, 1.3, 1.5), max(front, past * .5)) + front * vec3(.9, 1.1, 1.1); gl_FragColor = vec4(c * (.55 + .45 * vRim), uShow * (.5 + .5 * max(front, past))); }',
    })
    return { geometry: g, material: m }
  }, [heart, show])
  const mesh = useRef<T.Mesh>(null)
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame((_, dt) => { show.value = T.MathUtils.damp(show.value, view.current.wave ? 1 : 0, 5, dt); if (mesh.current) mesh.current.visible = show.value > .01 })
  return <mesh ref={mesh} geometry={geometry} material={material} renderOrder={4} frustumCulled={false} />
}
