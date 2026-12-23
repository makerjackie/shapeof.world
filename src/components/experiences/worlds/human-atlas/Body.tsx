import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as T from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import type { SystemId } from './anatomy'
import { loadFine, type Atlas, type Piece, type Point, type Surface, type Who } from './atlas-file'
import type { Organ } from './content'
import { createExplosionLayout } from './explosion-layout'
import { faces, glass, makeLook, paint, seams, Table, type Flags, type Look } from './paint'
import { crosses, fill, outlines, shrink, stack, type Face, type Plane, type Region } from './section'
import { APART, BARE, CLEAR, FAT, GLASS, HOLLOW, isHollow, OUTSIDE, RESERVED, SHOWN, SLICES, STAGES } from './shapes'

export type Mode = 'whole' | 'layers' | 'cut' | 'apart' | 'close'
export type Sex = 'both' | Who
/** Three things can stand on the stage: her, him, and the one organ held up close. */
export type Key = Who | 'part'
export type Way = 'y' | 'z' | 'x'
/** Where a body stands and how far it is turned about its own height. */
export type Place = { x: number; y: number; z: number; turn: number }
/** What the visitor chose, read in every frame. */
export type View = {
  mode: Mode; who: Sex
  /** 0 skin … 4 bones; in between, the next stage sweeps down over the body. */
  peel: number
  explode: number
  /** The knife through the whole body: direction and how far it has gone. */
  way: Way; cut: number
  /** The knife through the organ, and its shell made clear. */
  organ: Organ; open: number; clear: boolean
  /** Systems switched by hand; they replace the stages. */
  systems: readonly SystemId[] | null
  picked: Partial<Record<Key, readonly number[]>>
  /** Only the picked pieces are drawn. */
  alone: boolean
  places: Partial<Record<Key, Place>>
  dressed: boolean; audit: boolean; still: boolean
  /** The camera is still on its way. */
  flying?: boolean
}
/** Where things are right now, for the camera, the names and the taps. */
export type Live = { key: Key; atlas: Atlas; table: Table; look: Look; shown: Partial<Record<SystemId, Flags>>; explode: number; sheet: { width: number; height: number }; root: T.Object3D; plane: Plane | null; face: Face | null; on: boolean; ready: boolean }
export type Lives = MutableRefObject<Partial<Record<Key, Live>>>
export const onStage = (v: View): Key[] => v.mode === 'close' && !v.alone ? ['part'] : v.mode === 'apart' && v.who === 'both' ? ['him'] : v.who === 'both' ? ['her', 'him'] : [v.who]

const toGeometry = (s: Surface) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(s.positions, 3)); g.setAttribute('normal', new T.BufferAttribute(s.normals, 4, true)); g.setAttribute('aOwner', new T.BufferAttribute(s.owner, 1)); g.setAttribute('aExtra', new T.BufferAttribute(s.extra, 1)); g.setIndex(new T.BufferAttribute(s.drawn, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, .85, 0), 30); return g }
/** Which systems a stage needs first, so that their fine meshes come first. */
const ORDER: SystemId[] = ['muscular', 'skeletal', 'integumentary', 'clothing', 'sensory', 'arterial', 'venous', 'nervous', 'connective', 'cardiac', 'respiratory', 'digestive', 'urinary', 'reproductive', 'breast', 'endocrine', 'lymphatic']
const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b)

export function Body({ who, atlas, view, lives, plain, onReady, onFine }: { who: Key; atlas: Atlas; view: MutableRefObject<View>; lives: Lives; plain: boolean; onReady: (key: Key) => void; onFine: (share: number) => void }) {
  const { gl, camera, size } = useThree(), tall = size.width / size.height < .9, [fine, setFine] = useState<Partial<Record<SystemId, { geometry: T.BufferGeometry; surface: Surface }>>>({}), root = useRef<T.Group>(null)
  const kit = useMemo(() => {
    const look = makeLook(), table = new Table(atlas), strength = { value: 0 }, shell: Flags = { shown: { value: new T.Vector2() }, slice: { value: new T.Vector3() } }; look.table.value = table.texture; look.there.value = 0
    const systems = (Object.keys(atlas.surfaces) as SystemId[]).map(system => ({ system, surface: atlas.surfaces[system]!, rough: toGeometry(atlas.surfaces[system]!), ...paint(system, plain, look) })), skin = atlas.pieces.find(p => p.name === 'Skin')
    // Where the heart, the ribs and the diaphragm are, for breath and heartbeat.
    const box = (re: RegExp, system?: SystemId) => { const b = new T.Box3(); for (const p of atlas.pieces) if ((!system || p.system === system) && re.test(p.name)) b.union(new T.Box3(new T.Vector3(...p.low), new T.Vector3(...p.high))); return b }, h = box(/./, 'cardiac'), c = h.getCenter(new T.Vector3()), s = h.getSize(new T.Vector3())
    if (who === 'part') {
      const valve = box(/^(mitral|tricuspid) valve/), m = valve.isEmpty() ? c : valve.getCenter(new T.Vector3()); look.axis.value.set(.878, -.263, .398).normalize(); look.heart.value.set(m.x, m.y, m.z, .088)
      const lung = box(/segment/), t = box(/^trachea$/); if (!lung.isEmpty() && !t.isEmpty()) look.chest.value.set(lung.max.y, 0, lung.min.z, t.getCenter(new T.Vector3()).x)
    } else { look.heart.value.set(c.x, c.y, c.z, Math.max(s.x, s.y, s.z) / 2); look.chest.value.set(c.y, h.min.y - .03, c.z - .11, 0) }
    return { look, table, systems, strength, shell, skin, clear: glass(look, shell, strength), pane: glass(look, null, { value: 1 }), face: faces(look), seam: seams(look), extent: new Map<string, [number, number]>() }
  }, [atlas, plain, who])
  useEffect(() => {
    lives.current[who] = { key: who, atlas, table: kit.table, look: kit.look, shown: Object.fromEntries(kit.systems.map(s => [s.system, s.flags])) as Live['shown'], explode: 0, sheet: { width: 1, height: 1 }, root: root.current!, plane: null, face: null, on: false, ready: false }; const all = lives.current; onReady(who)
    return () => { delete all[who] }
  }, [atlas, kit, lives, onReady, who])
  useEffect(() => () => { kit.table.texture.dispose(); kit.clear.dispose(); kit.pane.dispose(); kit.face.colour.dispose(); kit.face.depth.dispose(); kit.seam.dispose(); kit.systems.forEach(s => { s.rough.dispose(); s.solid.dispose(); s.depth.dispose() }) }, [kit])
  // From further away the simple mesh looks the same. The detailed one of whatever is on screen is fetched and drawn when someone comes close and stays there.
  const near = useRef(false), stayed = useRef(0)
  useEffect(() => {
    if (who === 'part') return
    const abort = new AbortController(), made: T.BufferGeometry[] = [], left = ORDER.filter(s => atlas.surfaces[s]), sum = (l: SystemId[]) => l.reduce((s, k) => s + (atlas.sizes[k] ?? 0), 0), wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms)); let live = true, busy = false
    void (async () => {
      while (left.length && live) {
        const now = wanted(view.current, atlas, who), here = onStage(view.current).includes(who), next = here ? left.find(s => now.has(s) && (near.current || s === 'sensory')) : undefined
        if (!next) { if (busy) { busy = false; onFine(1) } await wait(260); continue }
        busy = true; onFine(1 - sum(left.filter(s => now.has(s))) / (sum([...now]) || 1)); left.splice(left.indexOf(next), 1)
        try { const surface = await loadFine(next, atlas, abort.signal), geometry = toGeometry(surface); if (!live) return geometry.dispose(); made.push(geometry); setFine(f => ({ ...f, [next]: { geometry, surface } })) } catch { if (!live) return /* The simpler mesh stays; nothing is missing. */ }
        await wait(30)
      }
      if (live) onFine(1)
    })()
    return () => { live = false; abort.abort(); made.forEach(g => g.dispose()) }
  }, [atlas, view, onFine, gl, who])

  const layout = useRef({ key: '', at: new Map<number, [number, number, number]>() }), was = useRef(''), clear = useRef<T.Mesh>(null), pane = useRef<T.Group>(null), quiet = useRef(0), clock = useRef(0), cutter = useRef({ key: '', wait: 0 }), cap = useRef<T.Mesh>(null), capDepth = useRef<T.Mesh>(null), seam = useRef<T.LineSegments>(null)
  const surfaceOf = (s: SystemId) => near.current && fine[s]?.surface || atlas.surfaces[s]!
  useFrame((_, delta) => {
    const v = view.current, l = lives.current[who], g = root.current; if (!l || !g) return
    const { look } = kit, dt = Math.min(delta, .05), on = onStage(v).includes(who), place = v.places[who] ?? { x: 0, y: 0, z: 0, turn: 0 }; l.on = on; l.root = g
    const fresh = look.there.value < .02; look.there.value = v.still ? on ? 1 : 0 : T.MathUtils.damp(look.there.value, on ? 1 : 0, on ? 5 : 9, dt); if (on && look.there.value > .995) look.there.value = 1
    g.visible = look.there.value > .02; l.ready = look.there.value > .6; if (!g.visible) return
    if (v.still || fresh) { g.position.set(place.x, place.y, place.z); g.rotation.y = place.turn } else { g.position.set(T.MathUtils.damp(g.position.x, place.x, 5, dt), T.MathUtils.damp(g.position.y, place.y, 5, dt), T.MathUtils.damp(g.position.z, place.z, 5, dt)); g.rotation.y = T.MathUtils.damp(g.rotation.y, place.turn, 5, dt) }
    g.updateMatrixWorld()
    const target = (_.controls as unknown as { target?: T.Vector3 } | null)?.target, mm = target ? 2 * camera.position.distanceTo(target) * Math.tan(T.MathUtils.degToRad((camera as T.PerspectiveCamera).fov / 2)) / gl.domElement.height * 1000 : 9, limit = plain ? .62 : 1.02
    stayed.current = mm < limit && !v.flying ? stayed.current + dt : 0; if (stayed.current > .35) near.current = true; else if (mm > limit * 1.15) near.current = false
    // Life: a heartbeat a little under one second, a breath every four and a half.
    const alive = !v.still && !v.alone && l.explode < .01 && v.mode !== 'apart'; if (alive && !isWorldPaused()) clock.current += dt
    const beat = clock.current * 1.15, q = beat % 1, breath = (1 - Math.cos(clock.current / 4.5 * Math.PI * 2)) / 2
    look.life.value.set(smooth(0, .08, q) * (1 - smooth(.12, .24, q)), smooth(.14, .3, q) * (1 - smooth(.46, .66, q)), breath, !alive ? 0 : who !== 'part' ? 1 : v.organ.life === 'heart' ? 2 : v.organ.life === 'lungs' ? 3 : 0)
    look.flow.value.set(T.MathUtils.damp(look.flow.value.x, v.mode === 'layers' && !v.alone && !v.still && Math.abs(v.peel - 2) < .6 ? 1 : 0, 4, dt), beat)
    look.dressed.value = v.dressed ? 1 : 0; look.audit.value = T.MathUtils.damp(look.audit.value, v.audit ? 1 : 0, 6, dt)

    const whole = who !== 'part' && v.mode === 'whole' && !v.systems && !v.alone, k = Math.min(STAGES.length - 2, Math.floor(v.peel)), f = v.peel - k, a = STAGES[k], b = STAGES[k + 1], top = atlas.box.high[1] + .05
    look.slices.value = whole ? 1 : 0; look.front.value = T.MathUtils.lerp(top, -.06, f); look.edge.value = whole ? .9 : f > .001 && f < .999 && v.mode === 'layers' ? 1 : 0; const t = _.clock.elapsedTime + (who === 'him' ? 2.4 : 0); if (!v.still) look.borders.value.set(-.055 + Math.sin(t * .42) * .06, .075 + Math.sin(t * .42 + .9) * .06)
    for (const s of kit.systems) {
      const u = s.flags.shown.value, as = s.system === 'clothing' ? 'integumentary' : s.system, shown = s.system !== 'clothing' || v.dressed
      if (who === 'part') u.setScalar(1)
      else if (!shown) u.setScalar(0)
      else if (v.systems) u.setScalar(v.systems.includes(as) ? 1 : 0)
      else if (v.mode === 'apart') u.setScalar(APART.includes(s.system) ? 1 : 0)
      else if (v.mode === 'cut') u.setScalar(OUTSIDE.includes(s.system) ? 1 : 0)
      else if (v.mode === 'close') u.setScalar(0)
      else u.set(SHOWN[b].includes(s.system) ? 1 : 0, SHOWN[a].includes(s.system) ? 1 : 0)
      s.flags.slice.value.set(...SLICES.map(x => shown && x.includes(s.system) ? 1 : 0) as [number, number, number])
    }
    kit.shell.shown.value.set(GLASS.includes(b) ? 1 : 0, GLASS.includes(a) ? 1 : 0); kit.strength.value = T.MathUtils.damp(kit.strength.value, who !== 'part' && v.mode === 'layers' && !v.systems && !v.alone ? 1 : 0, 5, dt); if (clear.current) clear.current.visible = kit.strength.value > .01 && kit.shell.shown.value.lengthSq() > 0
    const picked = v.picked[who] ?? []; quiet.current = T.MathUtils.damp(quiet.current, Object.values(v.picked).some(x => x?.length) && !v.alone ? 1 : 0, 6, dt); look.hush.value = quiet.current * (v.mode === 'apart' ? .9 : .62)
    const goal = who !== 'part' && v.mode === 'apart' ? v.explode : 0, moving = Math.abs(l.explode - goal) > .0002; if (moving) l.explode = v.still ? goal : T.MathUtils.damp(l.explode, goal, 5, dt); else l.explode = goal
    const seeThrough = who === 'part' && v.clear, rule = who === 'part' ? v.organ : null
    const key = `${v.alone}|${v.systems?.join() ?? ''}|${v.mode}|${picked.join()}|${tall}|${v.peel > .5 && v.peel < 1.5}|${seeThrough}|${rule?.name}`
    if (key !== was.current || moving) {
      was.current = key
      if (who === 'part') for (const p of atlas.pieces) { kit.table.place(p.index, 0, 0, 0, 1); kit.table.pick(p.index, picked.includes(p.index)); const shellOf = !!rule?.clear?.test(p.name); kit.table.rule(p.index, !!rule?.cut && !rule.cut.spare?.test(p.name), shellOf && (seeThrough || /cornea/i.test(p.name)) && !picked.includes(p.index)) }
      else settle(v, l, picked, layout.current, tall ? .8 : 1.25)
      kit.table.texture.needsUpdate = true
    }
    if (pane.current) pane.current.visible = who === 'part' && !!rule?.clear && (seeThrough || /cornea/.test(rule.clear.source))

    // The knife.
    const plane = who === 'part' ? rule?.cut && v.open > .002 ? organPlane(atlas, rule, v.open, kit.extent) : null : v.mode === 'cut' && !v.alone && !v.systems ? bodyPlane(atlas, v.way, v.cut) : null, tool = cutter.current; l.plane = plane
    if (plane) look.cut.value.set(...plane.normal, plane.distance); else look.cut.value.set(0, 1, 0, 99)
    const cutKey = plane ? `${plane.normal.join()}|${plane.distance.toFixed(5)}|${near.current && Object.keys(fine).length}|${seeThrough}|${rule?.name}` : ''
    if (tool.wait > 0) tool.wait--
    else if (cutKey !== tool.key) {
      tool.key = cutKey; const began = performance.now(), before = cap.current?.geometry
      l.face = plane ? slice(atlas, plane, surfaceOf, kit.table, who === 'part' ? null : kit.skin ?? null, look.dressed.value > .5) : null
      if (cap.current && capDepth.current) { const n = new T.BufferGeometry(); if (l.face && plane) { const count = l.face.owner.length, normals = new Float32Array(count * 3); for (let i = 0; i < count; i++) normals.set(plane.normal, i * 3); n.setAttribute('position', new T.BufferAttribute(l.face.positions, 3)); n.setAttribute('normal', new T.BufferAttribute(normals, 3)); n.setAttribute('aOwner', new T.BufferAttribute(l.face.owner, 1)); n.setAttribute('aExtra', new T.BufferAttribute(new Float32Array(count), 1)); n.setIndex(new T.BufferAttribute(l.face.index, 1)) } cap.current.geometry = capDepth.current.geometry = n; before?.dispose(); if (seam.current) { const m = new T.BufferGeometry(); if (l.face) { m.setAttribute('position', new T.BufferAttribute(l.face.positions, 3)); m.setIndex(new T.BufferAttribute(l.face.lines, 1)) } seam.current.geometry.dispose(); seam.current.geometry = m } }
      // Slow machines cut less often while the knife moves.
      tool.wait = Math.min(8, Math.floor((performance.now() - began) / 9))
    }
    if (cap.current && capDepth.current) cap.current.visible = capDepth.current.visible = !!l.face?.index.length; if (seam.current) seam.current.visible = !!l.face?.index.length
  }, -.5)
  const inside = kit.systems.find(s => s.system === 'integumentary')
  return <group ref={root} visible={false}>
    {!plain && kit.systems.map(s => <Caster key={s.system} rough={s.rough} depth={s.depth} flags={s.flags} look={kit.look} view={view} who={who} />)}
    {kit.systems.map(s => <System key={s.system} rough={s.rough} fine={fine[s.system]?.geometry} near={near} solid={s.solid} flags={s.flags} look={kit.look} view={view} who={who} shadow={!plain} />)}
    <mesh ref={cap} material={kit.face.colour} renderOrder={1} frustumCulled={false} raycast={() => null} visible={false}><bufferGeometry /></mesh>
    <mesh ref={capDepth} material={kit.face.depth} renderOrder={2} frustumCulled={false} raycast={() => null} visible={false}><bufferGeometry /></mesh>
    <lineSegments ref={seam} material={kit.seam} renderOrder={3} frustumCulled={false} raycast={() => null} visible={false}><bufferGeometry /></lineSegments>
    {inside && <mesh ref={clear} geometry={fine.integumentary?.geometry ?? inside.rough} material={kit.clear} renderOrder={3} frustumCulled={false} raycast={() => null} />}
    {who === 'part' && <group ref={pane}>{kit.systems.map(s => <mesh key={s.system} geometry={s.rough} material={kit.pane} renderOrder={4} frustumCulled={false} raycast={() => null} />)}</group>}
  </group>
}
const inUse = (v: View, f: Flags, look: Look, who: Key) => { const s = f.shown.value, c = f.slice.value; return v.alone || !!v.picked[who]?.length || (look.slices.value > .5 ? c.x + c.y + c.z > 0 : s.x + s.y > 0) }
/** Draws nothing itself: every point lands outside the picture. */
const NOTHING = new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(2., 2., 2., 1.); }', fragmentShader: 'void main() { discard; }', colorWrite: false, depthWrite: false })
type Drawn = { rough: T.BufferGeometry; flags: Flags; look: Look; view: MutableRefObject<View>; who: Key }
/** Shadows come from the simple mesh; nobody sees the difference and it is a quarter of the work. */
function Caster({ rough, depth, flags, look, view, who }: Drawn & { depth: T.Material }) {
  const mesh = useRef<T.Mesh>(null); useFrame(() => { if (mesh.current) mesh.current.visible = inUse(view.current, flags, look, who) })
  return <mesh ref={mesh} geometry={rough} material={NOTHING} customDepthMaterial={depth} castShadow frustumCulled={false} raycast={() => null} />
}
function System({ rough, fine, near, solid, flags, look, view, who, shadow }: Drawn & { fine?: T.BufferGeometry; near: MutableRefObject<boolean>; solid: T.Material; shadow: boolean }) {
  const mesh = useRef<T.Mesh>(null)
  // Nothing of it on screen: do not draw it at all.
  useFrame(() => { const m = mesh.current; if (!m) return; m.visible = inUse(view.current, flags, look, who); m.geometry = near.current && fine || rough })
  return <mesh ref={mesh} geometry={rough} material={solid} receiveShadow={shadow} frustumCulled={false} raycast={() => null} />
}
function wanted(v: View, atlas: Atlas, who: Key): Set<SystemId> {
  if (v.alone) return new Set((v.picked[who] ?? []).map(i => atlas.pieces[i].system))
  if (v.systems) return new Set(v.systems)
  if (v.mode === 'layers') return new Set([...SHOWN[STAGES[Math.floor(v.peel)]], ...SHOWN[STAGES[Math.ceil(v.peel)]]])
  return new Set(v.mode === 'whole' ? SLICES.flat() : v.mode === 'cut' ? OUTSIDE : APART)
}

const spanAlong = (pieces: readonly Piece[], [x, y, z]: Point): [number, number] => { let lo = Infinity, hi = -Infinity; for (const p of pieces) { const c = x * p.center[0] + y * p.center[1] + z * p.center[2], r = (Math.abs(x) * (p.high[0] - p.low[0]) + Math.abs(y) * (p.high[1] - p.low[1]) + Math.abs(z) * (p.high[2] - p.low[2])) / 2; lo = Math.min(lo, c - r); hi = Math.max(hi, c + r) } return [lo, hi] }
export function bodyPlane(atlas: Atlas, way: Way, cut: number): Plane { const k = way === 'x' ? 0 : way === 'y' ? 1 : 2, { low, high } = atlas.box; return { normal: [0, 1, 2].map(i => i === k ? 1 : 0) as Point, distance: T.MathUtils.lerp(high[k] + .004, low[k] - .002, cut) } }
export function organPlane(atlas: Atlas, organ: Organ, open: number, known: Map<string, [number, number]>): Plane {
  const cut = organ.cut!, l = Math.hypot(...cut.normal), normal = cut.normal.map(x => x / l) as Point; let span = known.get(organ.name)
  if (!span) { const on = atlas.pieces.filter(p => !cut.spare?.test(p.name)); span = spanAlong(on, normal); known.set(organ.name, span) }
  return { normal, distance: T.MathUtils.lerp(span[1] + .0005, span[1] - (span[1] - span[0]) * cut.to, open) }
}
/** Slices everything the plane meets. In a whole body the space between the pieces is filled up to the skin. */
function slice(atlas: Atlas, plane: Plane, surfaceOf: (s: SystemId) => Surface, table: Table, skin: Piece | null, dressed: boolean): Face {
  const regions: Region[] = []; void dressed
  for (const p of atlas.pieces) {
    if (p === skin || p.system === 'clothing' || p.system === 'integumentary' || RESERVED.test(p.name) || !table.isCut(p.index) || table.isClear(p.index) || !crosses(p, plane)) continue
    regions.push(...fill(p.index, outlines(surfaceOf(p.system), p.index, plane), isHollow(p) ? HOLLOW : -1))
  }
  if (skin && crosses(skin, plane)) { const loops = outlines(surfaceOf('integumentary'), skin.index, plane), outer = shrink(loops, 0); regions.push(...outer.flatMap(l => fill(skin.index, [l]).map(r => ({ ...r, area: 99 + l.area }))), ...shrink(loops, .0022).flatMap(l => fill(FAT, [l]).map(r => ({ ...r, area: 50 + l.area })))) }
  return stack(regions, plane)
}
/** Puts every piece where it belongs for this amount of taking apart, and marks the picked ones. */
function settle(v: View, l: Live, chosen: readonly number[], layout: { key: string; at: Map<number, [number, number, number]> }, aspect: number) {
  const { pieces } = l.atlas, on = new Set(v.systems ?? APART), picked = new Set(chosen), key = [...on, aspect].join(), muscles = v.mode === 'layers' && v.peel > .5 && v.peel < 1.5 && !v.systems || v.mode === 'whole' && !v.systems
  if (layout.key !== key) {
    const { cells, width, height } = createExplosionLayout(pieces.filter(p => on.has(p.system) && !RESERVED.test(p.name)).map(p => ({ id: String(p.index), system: p.system, bounds: [p.low, p.high] as [number[], number[]] })), aspect)
    layout.key = key; l.sheet = { width, height }; layout.at.clear(); for (const p of pieces) { const c = cells.get(String(p.index)); if (c) layout.at.set(p.index, [c.x, c.y + .85, 0]) }
  }
  const groups = [...on], e = l.explode, near = T.MathUtils.smoothstep(e, 0, .5), far = T.MathUtils.smoothstep(e, .42, 1)
  for (const p of pieces) {
    const [x, y, z] = p.center, g = groups.indexOf(p.system) / Math.max(1, groups.length) * Math.PI * 2, to = layout.at.get(p.index) ?? [x, y, z]
    const dx = T.MathUtils.lerp((Math.sin(g) * .5 + x * .7) * near, to[0] - x, far), dy = T.MathUtils.lerp((y - .85) * .3 * near, to[1] - y, far), dz = T.MathUtils.lerp((Math.cos(g) * .5 + z * .7) * near, to[2] - z, far)
    l.table.place(p.index, dx, dy, dz, v.alone ? picked.has(p.index) ? 1 : -1 : picked.has(p.index) ? 1 : RESERVED.test(p.name) && !v.systems || e < .02 && CLEAR.test(p.name) || muscles && BARE.test(p.name) ? -1 : 0); l.table.pick(p.index, picked.has(p.index) && !v.alone)
  }
}

const ray = new T.Raycaster(), box = new T.Box3(), hit = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), shift = new T.Vector3(), back = new T.Matrix4()
/** The piece under a point of the screen, tested against the simple meshes. */
export function pieceAt(l: Live, v: View, pointer: T.Vector2, camera: T.Camera, slack: number): { index: number; distance: number } | null {
  ray.setFromCamera(pointer, camera); return along(l, v, ray.ray, slack)
}
/** The first piece a line of sight meets, in world units. */
export function along(l: Live, v: View, sight: T.Ray, slack: number): { index: number; distance: number } | null {
  const line = sight.clone().applyMatrix4(back.copy(l.root.matrixWorld).invert()), d = l.table.data, cut = l.plane; let best = Infinity, found = -1, loose = Infinity, near = -1
  const gone = (p: T.Vector3) => !!cut && cut.normal[0] * p.x + cut.normal[1] * p.y + cut.normal[2] * p.z > cut.distance
  for (const p of l.atlas.pieces) {
    const show = d[p.index * 4 + 3]; if (show < -.5 || l.table.isClear(p.index)) continue
    const flags = l.shown[p.system]; if (!flags || show < .5 && (l.look.slices.value > .5 ? flags.slice.value.lengthSq() : flags.shown.value.lengthSq()) === 0) continue
    shift.set(d[p.index * 4], d[p.index * 4 + 1], d[p.index * 4 + 2]); box.min.fromArray(p.low).add(shift); box.max.fromArray(p.high).add(shift)
    if (slack) { const off = line.distanceToPoint(box.getCenter(hit)); if (off < slack + p.size * .3 && off / (p.size + slack) < loose) { loose = off / (p.size + slack); near = p.index } }
    if (!line.intersectBox(box, hit) || hit.distanceTo(line.origin) > best && !box.containsPoint(line.origin)) continue
    const s = l.atlas.surfaces[p.system]!, from = s.firstTriangle[p.index - s.firstPart], to = s.firstTriangle[p.index - s.firstPart + 1] - s.lids[p.index - s.firstPart], skin = p.system === 'integumentary'
    for (let t = from; t < to; t++) {
      a.fromArray(s.positions, s.index[t * 3] * 3).add(shift); b.fromArray(s.positions, s.index[t * 3 + 1] * 3).add(shift); c.fromArray(s.positions, s.index[t * 3 + 2] * 3).add(shift)
      if (!line.intersectTriangle(a, b, c, false, hit)) continue
      const far = hit.distanceTo(line.origin); if (far >= best || skin && v.dressed && s.extra[s.index[t * 3]] > .4) continue
      hit.sub(shift); if (show < .5 && !visibleAt(l.look, flags, hit) || l.table.isCut(p.index) && gone(hit)) continue
      best = far; found = p.index
    }
  }
  if (l.face && cut) {
    const { positions, index, owner } = l.face; let top = -1, far = best
    for (let t = 0; t < index.length; t += 3) { a.fromArray(positions, index[t] * 3); b.fromArray(positions, index[t + 1] * 3); c.fromArray(positions, index[t + 2] * 3); if (!line.intersectTriangle(a, b, c, false, hit)) continue; const q = hit.distanceTo(line.origin); if (q <= far + 1e-4) { far = Math.min(far, q); top = owner[index[t]] } }
    if (top >= 0) { best = far; found = top }
  }
  const index = found >= 0 ? found : near; return index >= 0 && index < HOLLOW ? { index, distance: best } : null
}
function visibleAt(look: Look, f: Flags, at: T.Vector3) {
  if (look.slices.value > .5) { const x = at.x + (at.y - .9) * -.11, s = f.slice.value; return (x < look.borders.value.x ? s.x : x < look.borders.value.y ? s.y : s.z) > .5 }
  return (at.y > look.front.value ? f.shown.value.x : f.shown.value.y) > .5
}
/** How many places on a piece are tried before its name gives up. */
export const TRIES = 14
/** A good spot on a piece for its name to point at: on the cut face if it is cut, otherwise on the side turned to the viewer. `nth` asks for another one, further from the middle, because something stands in front of the first. */
export function spotOf(l: Live, piece: Piece, toward: T.Vector3, out: T.Vector3, nth = 0): boolean {
  const cut = l.plane, face = nth ? undefined : l.face?.spots.get(piece.index); if (face) { out.fromArray(face); return true }
  const s = l.atlas.surfaces[piece.system]!, from = s.firstTriangle[piece.index - s.firstPart] * 3, to = (s.firstTriangle[piece.index - s.firstPart + 1] - s.lids[piece.index - s.firstPart]) * 3, step = Math.max(3, Math.floor((to - from) / 900) * 3), whole = l.table.isCut(piece.index), found: { score: number; t: number }[] = []
  const middle = (t: number) => a.fromArray(s.positions, s.index[t] * 3).add(b.fromArray(s.positions, s.index[t + 1] * 3)).add(b.fromArray(s.positions, s.index[t + 2] * 3)).divideScalar(3)
  for (let t = from; t < to; t += step) {
    middle(t); if (cut && whole && cut.normal[0] * a.x + cut.normal[1] * a.y + cut.normal[2] * a.z > cut.distance) continue
    b.copy(a).sub(c.fromArray(piece.center)); const ahead = b.dot(toward), side = Math.sqrt(Math.max(0, b.lengthSq() - ahead * ahead)), score = ahead - side * 1.15; found.push({ score, t })
  }
  if (!found.length) return false
  found.sort((x, y) => y.score - x.score); out.copy(middle(found[Math.floor(nth / TRIES * found.length * .85)].t)); return true
}
