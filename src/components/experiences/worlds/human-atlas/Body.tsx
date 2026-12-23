import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as T from 'three'
import type { SystemId } from './anatomy'
import { loadFine, type Atlas, type Surface } from './atlas-file'
import { createExplosionLayout } from './explosion-layout'
import { glass, look, paint, Table, type Flags } from './paint'
import { APART, CLEAR, GLASS, RESERVED, SHOWN, SLICES, STAGES } from './shapes'

export type Mode = 'whole' | 'layers' | 'apart' | 'close'
/** What the visitor chose, read in every frame. */
export type View = {
  mode: Mode
  /** 0 skin … 4 bones; in between, the next stage sweeps down over the body. */
  peel: number
  explode: number
  /** Systems switched by hand; they replace the stages. */
  systems: readonly SystemId[] | null
  picked: readonly number[]
  /** Only these pieces are drawn. */
  only: readonly number[] | null
  still: boolean
}
/** Where things are right now, for the camera and for taps. */
export type Live = { atlas: Atlas; table: Table; shown: Record<SystemId, Flags>; explode: number; sheet: { width: number; height: number } }

const toGeometry = (s: Surface) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(s.positions, 3)); g.setAttribute('normal', new T.BufferAttribute(s.normals, 4, true)); g.setAttribute('aOwner', new T.BufferAttribute(s.owner, 1)); g.setIndex(new T.BufferAttribute(s.index, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, .85, 0), 30); return g }
/** Which systems a stage needs first, so that their fine meshes come first. */
const ORDER: SystemId[] = ['muscular', 'skeletal', 'integumentary', 'sensory', 'arterial', 'venous', 'nervous', 'connective', 'cardiac', 'respiratory', 'digestive', 'urinary', 'endocrine', 'lymphatic', 'reproductive']

export function Body({ atlas, view, live, plain, onReady, onFine }: { atlas: Atlas; view: MutableRefObject<View>; live: MutableRefObject<Live | null>; plain: boolean; onReady: () => void; onFine: (share: number) => void }) {
  const { gl, invalidate, size } = useThree(), tall = size.width / size.height < .9, [fine, setFine] = useState<Partial<Record<SystemId, T.BufferGeometry>>>({})
  const kit = useMemo(() => {
    const table = new Table(atlas)
    const systems = (Object.keys(atlas.surfaces) as SystemId[]).map(system => ({ system, rough: toGeometry(atlas.surfaces[system]), ...paint(system, plain) }))
    const strength = { value: 0 }, shell: Flags = { shown: { value: new T.Vector2() }, slice: { value: new T.Vector3() } }
    return { table, systems, strength, shell, clear: glass(shell, strength) }
  }, [atlas, plain])
  useEffect(() => { look.table.value = kit.table.texture; live.current = { atlas, table: kit.table, shown: Object.fromEntries(kit.systems.map(s => [s.system, s.flags])) as Live['shown'], explode: 0, sheet: { width: 1, height: 1 } }; onReady(); return () => { live.current = null } }, [atlas, kit, live, onReady])
  useEffect(() => () => { kit.table.texture.dispose(); kit.clear.dispose(); kit.systems.forEach(s => { s.rough.dispose(); s.solid.dispose(); s.depth.dispose() }) }, [kit])
  // The fine meshes come one after another once the body is on screen.
  useEffect(() => {
    const abort = new AbortController(), made: T.BufferGeometry[] = [], all = ORDER.reduce((s, k) => s + atlas.sizes[k], 0); let done = 0, live = true
    const wait = () => new Promise<void>(r => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => r(), { timeout: 500 }); else setTimeout(r, 60) })
    void (async () => {
      const left = [...ORDER]
      while (left.length && live) {
        // Whatever the visitor is looking at goes to the front of the queue.
        const now = wanted(view.current, atlas), next = left.find(s => now.has(s)) ?? left[0]; left.splice(left.indexOf(next), 1)
        try { const g = toGeometry(await loadFine(next, atlas, abort.signal)); if (!live) return g.dispose(); made.push(g); await wait(); if (!live) return; setFine(f => ({ ...f, [next]: g })); invalidate() } catch { if (!live) return /* The simpler mesh stays; nothing is missing. */ }
        done += atlas.sizes[next]; onFine(done / all); await wait()
      }
    })()
    return () => { live = false; abort.abort(); made.forEach(g => g.dispose()) }
  }, [atlas, view, onFine, invalidate, gl])

  const layout = useRef({ key: '', at: new Map<number, [number, number, number]>() }), was = useRef(''), clear = useRef<T.Mesh>(null), quiet = useRef(0)
  useFrame((_, delta) => {
    const v = view.current, l = live.current; if (!l) return
    const dt = Math.min(delta, .05), whole = v.mode === 'whole' && !v.systems && !v.only, k = Math.min(STAGES.length - 2, Math.floor(v.peel)), f = v.peel - k, a = STAGES[k], b = STAGES[k + 1]
    look.slices.value = whole ? 1 : 0; look.front.value = T.MathUtils.lerp(1.8, -.06, f); look.edge.value = whole ? .9 : f > .001 && f < .999 && v.mode === 'layers' ? 1 : 0
    for (const s of kit.systems) {
      const u = s.flags.shown.value
      if (v.systems) u.setScalar(v.systems.includes(s.system) ? 1 : 0)
      else if (v.mode === 'apart') u.setScalar(APART.includes(s.system) ? 1 : 0)
      else if (v.mode === 'close') u.setScalar(0)
      else u.set(SHOWN[b].includes(s.system) ? 1 : 0, SHOWN[a].includes(s.system) ? 1 : 0)
      s.flags.slice.value.set(...SLICES.map(x => x.includes(s.system) ? 1 : 0) as [number, number, number])
    }
    kit.shell.shown.value.set(GLASS.includes(b) ? 1 : 0, GLASS.includes(a) ? 1 : 0); kit.strength.value = T.MathUtils.damp(kit.strength.value, v.mode === 'layers' && !v.systems && !v.only ? 1 : 0, 5, dt); if (clear.current) clear.current.visible = kit.strength.value > .01 && kit.shell.shown.value.lengthSq() > 0
    quiet.current = T.MathUtils.damp(quiet.current, v.picked.length && !v.only ? 1 : 0, 6, dt); look.hush.value = quiet.current * (v.mode === 'apart' ? .9 : .62)
    const moving = Math.abs(l.explode - v.explode) > .0002; if (moving) l.explode = v.still ? v.explode : T.MathUtils.damp(l.explode, v.explode, 5, dt); else l.explode = v.explode
    const key = `${v.only?.join() ?? ''}|${v.systems?.join() ?? ''}|${v.mode}|${v.picked.join()}|${tall}`
    if (key === was.current && !moving) return
    was.current = key; settle(v, l, layout.current, tall ? .8 : 1.25)
  }, -.5)
  return <group>
    {!plain && kit.systems.map(s => s.system === 'reproductive' ? null : <Caster key={s.system} rough={s.rough} depth={s.depth} flags={s.flags} view={view} />)}
    {kit.systems.map(s => <System key={s.system} rough={s.rough} fine={fine[s.system]} solid={s.solid} flags={s.flags} view={view} shadow={!plain} />)}
    <mesh ref={clear} geometry={fine.integumentary ?? kit.systems.find(s => s.system === 'integumentary')!.rough} material={kit.clear} renderOrder={3} frustumCulled={false} raycast={() => null} />
  </group>
}
const inUse = (v: View, f: Flags) => { const s = f.shown.value, c = f.slice.value; return !!v.only || v.picked.length > 0 || (look.slices.value > .5 ? c.x + c.y + c.z > 0 : s.x + s.y > 0) }
/** Draws nothing itself: every point lands outside the picture. */
const NOTHING = new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(2., 2., 2., 1.); }', fragmentShader: 'void main() { discard; }', colorWrite: false, depthWrite: false })
/** Shadows come from the simple mesh; nobody sees the difference and it is a quarter of the work. */
function Caster({ rough, depth, flags, view }: { rough: T.BufferGeometry; depth: T.Material; flags: Flags; view: MutableRefObject<View> }) {
  const mesh = useRef<T.Mesh>(null); useFrame(() => { if (mesh.current) mesh.current.visible = inUse(view.current, flags) })
  return <mesh ref={mesh} geometry={rough} material={NOTHING} customDepthMaterial={depth} castShadow frustumCulled={false} raycast={() => null} />
}
function System({ rough, fine, solid, flags, view, shadow }: { rough: T.BufferGeometry; fine?: T.BufferGeometry; solid: T.Material; flags: Flags; view: MutableRefObject<View>; shadow: boolean }) {
  const mesh = useRef<T.Mesh>(null)
  // Nothing of it on screen: do not draw it at all.
  useFrame(() => { if (mesh.current) mesh.current.visible = inUse(view.current, flags) })
  return <mesh ref={mesh} geometry={fine ?? rough} material={solid} receiveShadow={shadow} frustumCulled={false} raycast={() => null} />
}
function wanted(v: View, atlas: Atlas): Set<SystemId> {
  if (v.only) return new Set(v.only.map(i => atlas.pieces[i].system))
  if (v.systems) return new Set(v.systems)
  if (v.mode === 'layers') return new Set([...SHOWN[STAGES[Math.floor(v.peel)]], ...SHOWN[STAGES[Math.ceil(v.peel)]]])
  return new Set(v.mode === 'whole' ? SLICES.flat() : APART)
}
/** Puts every piece where it belongs for this amount of taking apart, and marks the picked ones. */
function settle(v: View, l: Live, layout: { key: string; at: Map<number, [number, number, number]> }, aspect: number) {
  const { pieces } = l.atlas, on = new Set(v.systems ?? APART), chosen = v.only ? new Set(v.only) : null, picked = new Set(v.picked), key = [...on, aspect].join()
  if (layout.key !== key) {
    const { cells, width, height } = createExplosionLayout(pieces.filter(p => on.has(p.system) && !RESERVED.test(p.name)).map(p => ({ id: p.id, system: p.system, bounds: [p.low, p.high] as [number[], number[]] })), aspect)
    layout.key = key; l.sheet = { width, height }; layout.at.clear(); for (const p of pieces) { const c = cells.get(p.id); if (c) layout.at.set(p.index, [c.x, c.y + .85, 0]) }
  }
  const groups = [...on], e = l.explode, near = T.MathUtils.smoothstep(e, 0, .5), far = T.MathUtils.smoothstep(e, .42, 1)
  for (const p of pieces) {
    const [x, y, z] = p.center, g = groups.indexOf(p.system) / Math.max(1, groups.length) * Math.PI * 2, to = layout.at.get(p.index) ?? [x, y, z]
    const dx = T.MathUtils.lerp((Math.sin(g) * .5 + x * .7) * near, to[0] - x, far), dy = T.MathUtils.lerp((y - .85) * .3 * near, to[1] - y, far), dz = T.MathUtils.lerp((Math.cos(g) * .5 + z * .7) * near, to[2] - z, far)
    l.table.place(p.index, dx, dy, dz, chosen ? chosen.has(p.index) ? 1 : -1 : picked.has(p.index) ? 1 : RESERVED.test(p.name) && !v.systems || e < .02 && CLEAR.test(p.name) ? -1 : 0); l.table.pick(p.index, picked.has(p.index) && !chosen)
  }
  l.table.texture.needsUpdate = true
}

const ray = new T.Raycaster(), box = new T.Box3(), hit = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), shift = new T.Vector3()
/** The piece under a point of the screen, tested against the simple meshes. */
export function pieceAt(l: Live, v: View, pointer: T.Vector2, camera: T.Camera, slack: number): number {
  ray.setFromCamera(pointer, camera); let best = Infinity, found = -1, loose = Infinity, near = -1; const d = l.table.data
  for (const p of l.atlas.pieces) {
    const show = d[p.index * 4 + 3]; if (show < -.5) continue
    const flags = l.shown[p.system]; if (show < .5 && (look.slices.value > .5 ? flags.slice.value.lengthSq() : flags.shown.value.lengthSq()) === 0) continue
    shift.set(d[p.index * 4], d[p.index * 4 + 1], d[p.index * 4 + 2]); box.min.fromArray(p.low).add(shift); box.max.fromArray(p.high).add(shift)
    if (slack) { const off = ray.ray.distanceToPoint(box.getCenter(hit)); if (off < slack + p.size * .3 && off / (p.size + slack) < loose) { loose = off / (p.size + slack); near = p.index } }
    if (!ray.ray.intersectBox(box, hit) || hit.distanceTo(ray.ray.origin) > best && !box.containsPoint(ray.ray.origin)) continue
    const s = l.atlas.surfaces[p.system], from = s.firstTriangle[p.index - s.firstPart], to = s.firstTriangle[p.index - s.firstPart + 1]
    for (let t = from; t < to; t++) {
      a.fromArray(s.positions, s.index[t * 3] * 3).add(shift); b.fromArray(s.positions, s.index[t * 3 + 1] * 3).add(shift); c.fromArray(s.positions, s.index[t * 3 + 2] * 3).add(shift)
      if (!ray.ray.intersectTriangle(a, b, c, false, hit)) continue
      const far = hit.distanceTo(ray.ray.origin); if (far >= best) continue
      hit.sub(shift); if (show < .5 && !visibleAt(flags, hit)) continue
      best = far; found = p.index
    }
  }
  return found >= 0 ? found : near
}
function visibleAt(f: Flags, at: T.Vector3) {
  if (look.slices.value > .5) { const x = at.x + (at.y - .9) * .1, s = f.slice.value; return (x < look.borders.value.x ? s.x : x < look.borders.value.y ? s.y : s.z) > .5 }
  return (at.y > look.front.value ? f.shown.value.x : f.shown.value.y) > .5
}
