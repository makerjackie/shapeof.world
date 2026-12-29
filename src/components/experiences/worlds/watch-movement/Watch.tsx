import { useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import * as T from 'three'
import { watchBatches } from './batches'
import type { PieceId } from './content'
import { upright } from './layout'
import { gripFor, useDrag, type Adjust, type Turn } from './drag'
import { lockingContact } from './escapement'
import { makeFinish, toneOf } from './finish'
import { frameSeconds } from './renderBudget'
import { Hairspring, indexPins } from './hairspring'
import { PackedLoader } from './load'
import { Mainspring } from './mainspring'
import { arborAngle, BALANCE, balanceAngle, crossing, ESCAPEMENT_TURN, forkAngle, handSeconds, smallSeconds, TAU, wheel, wheelAngle, WHEELS, type Settings, type WatchState } from './model'
import { probeFor, ProbeTap, sourceOf, TOOTH_MARKS, type Press, type Probe } from './repair'
import { pieceOf, placeOf, proofPlace, repairPlace, TALL_REACH, type Stage } from './stages'
import { makeStop } from './stop'
import { Strap } from './strap'

export const MODEL_URL = '/assets/watch-movement/v1/movement.bin'
/** What the scene is showing. The UI writes it, every frame reads it. */
export type View = { stage: Stage; traveling: boolean; open: number; loose: boolean; settings: Settings; picked: PieceId | null; hover: PieceId | null
  reduced?: boolean
  stopReady?: boolean
  repair?: { selected: Probe | null; pick: (part: Probe, point?: Press) => void; open: number; reduced: boolean; tooth?: number }
  /** The hands are being run forward: too fast for the small seconds to be read. */
  rush: boolean }
type Part = { name: string; body: T.Object3D; home: T.Vector3; away: T.Vector3; fade: number; dim: number; glow: number; skins: T.Material[] }
export type Parts = Map<string, Part>
const snap: typeof T.MathUtils.damp = (_, to) => to

/** Overall light for each picture. */
const POWER: Record<Stage, number> = { worn: 1.3, held: 1.45, apart: 1.15, spring: 1.45, train: 1.4, escape: 1.05, balance: 1.22, seconds: 1.05, minutes: 1.1, hours: 1.35, hands: 1.4, part: 1.35 }

function collect(root: T.Object3D): Parts {
  const parts: Parts = new Map()
  for (const body of [...root.children]) {
    const skins: T.Material[] = []
    body.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      const name = (o.material as T.Material).name, material = makeFinish(name, body.name)
      o.material = material; skins.push(material)
      // Raycaster also visits hidden meshes. Skip the expensive triangles of
      // the case and straps when working under the back.
      const cast = o.raycast
      o.raycast = (ray, hits) => { if (body.visible && o.visible) cast.call(o, ray, hits) }
      o.castShadow = body.name !== 'arm' && body.name !== 'sleeve' && name !== 'glass' && name !== 'print'; o.receiveShadow = name !== 'glass'
      if (name === 'glass') o.renderOrder = 2
    })
    parts.set(body.name, { name: body.name, body, home: body.position.clone(), away: new T.Vector3(), fade: 0, dim: 0, glow: 0, skins })
  }
  return parts
}

export function Watch({ state, view, parts: shared, watch, arm, onPick, onHover, onTurn, onAdjust, children }: {
  state: MutableRefObject<WatchState>; view: MutableRefObject<View>; parts: MutableRefObject<Parts>
  /** The group that turns with the watch, and the one that stays with the wrist. */
  watch: RefObject<T.Group | null>; arm: RefObject<T.Group | null>
  onPick: (piece: PieceId) => void; onHover: (piece: PieceId | null) => void
  /** The visitor is turning a hand, by this many seconds. */
  onTurn: Turn; onAdjust: Adjust; children?: ReactNode
}) {
  const drag = useDrag(view.current.stage)
  const gltf = useLoader(PackedLoader, MODEL_URL)
  const { gl, scene, size } = useThree(), get = useThree(s => s.get)
  const worn = useRef(view.current.stage === 'worn' ? 0 : 1), power = useRef(POWER[view.current.stage]), pointer = useRef(0)
  const previousSwing = useRef(0), overProbe = useRef<Probe | null>(null)
  const tap = useMemo(() => new ProbeTap(), [])
  const probing = view.current.stage === 'train' && !!view.current.repair
  useEffect(() => {
    if (!probing) return
    const cancel = () => tap.cancel(), move = (e: PointerEvent) => tap.move(e)
    window.addEventListener('pointerdown', cancel, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointercancel', cancel, true)
    window.addEventListener('pointerup', cancel)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('pointerdown', cancel, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('pointerup', cancel)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
      overProbe.current = null; cancel()
    }
  }, [tap, probing])

  const kit = useMemo(() => {
    const root = gltf.scene.clone(true), parts = collect(root)
    const original = [...root.children]
    // The spring steel parts are drawn here because they change shape.
    const add = (name: string, made: T.Mesh, at: T.Vector3Tuple, skin: T.Material) => {
      const body = new T.Group(); body.name = name; body.position.set(...at); body.add(made); root.add(body)
      parts.set(name, { name, body, home: body.position.clone(), away: new T.Vector3(), fade: 0, dim: 0, glow: 0, skins: [skin] })
    }
    const blue = makeFinish('spring'), steel = makeFinish('steelPolish'), hair = new Hairspring(blue), main = new Mainspring(steel)
    add('hairspring', hair.mesh, [BALANCE[0], BALANCE[1], 0], blue); add('mainspring', main.mesh, [wheel('barrel').x, wheel('barrel').y, 0], steel)
    // The hands are thin, so each gets a wider invisible handle to be caught by.
    const grips: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = []
    for (const [name, long, z] of [['minuteHand', 14, -3.6], ['hourHand', 8.8, -3.1]] as const) {
      const grip = new T.Mesh(new T.PlaneGeometry(3.6, long).translate(0, -long / 2, z), new T.MeshBasicMaterial({ side: T.DoubleSide })); grip.visible = false; grip.userData = { grip: name, z }
      parts.get(name)?.body.add(grip)
      grips.push(grip)
    }
    // A strap half is many meshes, one per material; each bends the same way.
    const straps = (['six', 'twelve'] as const).flatMap(half => {
      const out: Strap[] = []; parts.get(half === 'six' ? 'strapSix' : 'strapTwelve')?.body.traverse(o => { if (o instanceof T.Mesh) out.push(new Strap(o, half)) }); return out
    })
    const wrist = ['arm', 'sleeve'].map(name => parts.get(name)!).filter(Boolean)
    for (const p of wrist) { p.body.removeFromParent(); parts.delete(p.name) }
    // In the winding lesson the ratchet is raised to expose the spring.
    // Extend its square drive by exactly the separation of those two pieces.
    const arbor = parts.get('arbor')!
    const drive = new T.Mesh(new T.BoxGeometry(.55, .55, 1), arbor.skins[0])
    drive.castShadow = true; drive.receiveShadow = true; drive.visible = false
    arbor.body.add(drive)
    const regulator = parts.get('regulator')!, spring = parts.get('hairspring')!
    const stud = makeFinish('brassPolish')
    spring.skins.push(stud)
    const pins = indexPins(regulator.body, regulator.skins[0], spring.body, stud)
    const accents = (part: string, kind: 'witness' | 'contact') => parts.get(part)!.skins.flatMap(m => {
      const spot = toneOf(m)[kind]
      return spot ? [spot.value] : []
    })
    const tip = accents('escape', 'contact'), stone = accents('fork', 'contact'), witness = accents('escape', 'witness'), stop = makeStop()
    // A polished underside can reflect only the dark gap between the lamps.
    // In the dial-side cutaway return a little of their diffuse light as well,
    // especially from the 0.12 mm shaft linking the hand to the fourth wheel.
    const undersides = ['fourth', 'escape'].flatMap(id => parts.get(id)!.skins)
      .filter((m): m is T.MeshPhysicalMaterial => m instanceof T.MeshPhysicalMaterial && m.metalness === 1)
    root.add(stop.root)
    return { root, parts, original, hair, main, straps, wrist, drive, pins, grips, tip, stone, witness, stop, undersides }
  }, [gltf])

  const batches = useRef<ReturnType<typeof watchBatches> | null>(null)
  useLayoutEffect(() => {
    const live = watchBatches(kit.root, kit.original)
    batches.current = live
    return () => { batches.current = null; live.dispose() }
  }, [kit])
  useEffect(() => { shared.current = kit.parts }, [kit, shared])
  useEffect(() => {
    const group = arm.current; if (!group) return
    for (const p of kit.wrist) group.add(p.body)
    return () => { for (const p of kit.wrist) group.remove(p.body) }
  }, [arm, kit])
  useEffect(() => () => {
    kit.stop.dispose()
    for (const grip of kit.grips) { grip.geometry.dispose(); grip.material.dispose() }
    kit.pins.dispose(); kit.drive.geometry.dispose(); kit.hair.dispose(); kit.main.dispose(); kit.straps.forEach(s => s.dispose())
    for (const p of [...kit.parts.values(), ...kit.wrist]) p.skins.forEach(m => m.dispose())
  }, [kit])

  useFrame((_, delta) => {
    const dt = frameSeconds(delta), { stage, open, loose, settings, picked, hover, rush, repair } = view.current, s = state.current
    const reduced = view.current.reduced || !!repair?.reduced
    const damp = reduced ? snap : T.MathUtils.damp
    power.current = damp(power.current, POWER[stage], 2.5, dt)
    scene.environmentIntensity = power.current
    const turn = (name: string, angle: number) => { const p = kit.parts.get(name); if (p) p.body.rotation.z = angle }
    for (const w of WHEELS) turn(w.id, wheelAngle(w, s, settings))
    const fork = forkAngle(s, settings)
    turn('fork', ESCAPEMENT_TURN + fork)
    const mark = stage === 'escape' && repair?.tooth !== undefined ? TOOTH_MARKS[repair.tooth] : undefined
    for (const v of kit.witness) { if (mark) v.set(...mark, 1); else v.z = 0 }
    if (stage === 'escape') {
      const { side, swing } = crossing(s, settings)
      const locked = swing < 0 ? side : side === 'entry' ? 'exit' : 'entry'
      const angle = kit.parts.get('escape')!.body.rotation.z - ESCAPEMENT_TURN
      const spot = lockingContact(angle * 360 / TAU, fork * 360 / TAU, locked)
      const strength = 1 - T.MathUtils.smoothstep(spot.gap, .001, .012)
      for (const v of kit.tip) v.set(...spot.tip, strength)
      for (const v of kit.stone) v.set(...spot.face, strength)
    } else {
      for (const v of kit.tip) v.z = 0
      for (const v of kit.stone) v.z = 0
    }
    const swing = balanceAngle(s, settings); turn('balance', swing); turn('collet', swing)
    // Moving the pins away from the fixed stud shortens the working coil.
    pointer.current = damp(pointer.current, (settings.length - 1) * 1.15, 8, dt); turn('regulator', pointer.current)
    const arbor = arborAngle(s, settings), barrel = wheelAngle(wheel('barrel'), s, settings)
    turn('arbor', arbor); turn('ratchet', arbor); turn('crownWheel', -arbor * 80 / 62); turn('mainspring', barrel); turn('barrelLid', barrel); kit.main.set(s.reserve)
    const crown = kit.parts.get('crown'); if (crown) crown.body.rotation.x = arbor * 4
    const minutes = handSeconds(s, settings) / 3600 * TAU
    turn('cannon', minutes); turn('minuteHand', minutes); turn('minuteWheel', -minutes / 3); turn('hourWheel', minutes / 12); turn('hourHand', minutes / 12); turn('secondHand', smallSeconds(s, settings) / 60 * TAU)

    const quick = stage === 'apart' ? 11 : stage === 'part' ? 6 : 3.6, family = stage === 'apart' ? hover : null
    const bench = stage === 'train' ? repair : undefined
    const selected = bench?.selected, source = selected && sourceOf(selected)
    const proof = !!repair && stage === 'seconds'
    for (const m of kit.undersides) {
      const metal = m.name === 'steelPolish' ? .74 : .85
      m.metalness = proof ? damp(m.metalness, metal, 5, dt) : 1
    }
    kit.stop.update(!!bench || (!!repair && stage === 'held'), !!s.jammed, reduced, selected === 'fourth', dt)
    for (const p of kit.parts.values()) {
      if (bench) {
        // A scrub is reversible immediately, including when the finger changes
        // direction between two frames. The train itself never leaves its pivots.
        const to = repairPlace(p.name, bench.open), id = probeFor(p.name, null)
        p.away.set(to.x, to.y, to.z); p.body.position.copy(p.home).add(p.away); p.fade = to.fade
        const lit = id && (id === selected || id === overProbe.current)
        const upstream = id && id === source
        p.dim = lit || upstream ? 0 : Math.max(to.dim, selected ? .29 : 0)
        p.glow = lit ? .94 : upstream ? .47 : 0
        show(p)
        continue
      }
      const to = proof ? proofPlace(p.name) : placeOf(stage, p.name, open, loose, upright(size) ? TALL_REACH : 1, picked)
      const mine = pieceOf(p.name) === family
      p.away.set(damp(p.away.x, to.x, quick, dt), damp(p.away.y, to.y, quick, dt), damp(p.away.z, to.z, quick, dt)); p.body.position.copy(p.home).add(p.away)
      const fade = rush && p.name === 'secondHand' ? .7 : to.fade; p.fade = damp(p.fade, fade, fade > p.fade ? 5.5 : 4, dt); p.dim = damp(p.dim, family && !mine ? .3 : to.dim, 5, dt); p.glow = damp(p.glow, family && mine ? .55 : to.glow * .5, 5, dt)
      show(p)
    }
    batches.current?.update(stage, kit.parts.get('caseBody')!.body.visible || view.current.traveling)
    if (swing !== previousSwing.current && kit.parts.get('hairspring')!.body.visible) { kit.hair.set(swing); previousSwing.current = swing }
    kit.pins.lift(stage === 'balance' ? T.MathUtils.clamp(kit.parts.get('regulator')!.away.z, 0, 1.2) : 0)
    const lift = kit.parts.get('ratchet')!.away.z - kit.parts.get('arbor')!.away.z
    kit.drive.visible = stage === 'spring' && lift > .01
    if (kit.drive.visible) {
      kit.drive.scale.z = lift
      kit.drive.position.z = 3.18 + lift / 2
    }
    const click = kit.parts.get('click')!
    // One rise and release at the tip of the click for each ratchet tooth.
    const tooth = T.MathUtils.euclideanModulo((128 / 360 - arbor / TAU) * 80 + .5, 1)
    const rise = .058 * Math.max(0, 1 - Math.abs(tooth - .5) * 3.6)
    const x = wheel('barrel').x + 5.35 * Math.cos(150 / 360 * TAU)
    const y = wheel('barrel').y + 5.35 * Math.sin(150 / 360 * TAU)
    click.body.rotation.z = rise
    click.body.position.x += x * (1 - Math.cos(rise)) + y * Math.sin(rise)
    click.body.position.y += y * (1 - Math.cos(rise)) - x * Math.sin(rise)
    worn.current = damp(worn.current, stage === 'worn' ? 0 : 1, 2.6, dt)
    for (const strap of kit.straps) strap.bend(worn.current < .003 ? 0 : worn.current > .997 ? 1 : worn.current)
    for (const p of kit.wrist) { p.fade = damp(p.fade, stage === 'worn' ? 0 : 1, stage === 'worn' ? 2.2 : 4.5, dt); p.body.position.z = p.home.z + worn.current * 46; show(p) }
  })
  /** The first part under the pointer that is really there. Invisible meshes
   * can still be raycast, including a retracted blade and fading bridges. */
  const partAt = (e: ThreeEvent<PointerEvent | MouseEvent>): string | undefined => {
    for (const hit of e.intersections) {
      let o: T.Object3D | null = hit.object
      if (o.userData.grip) continue
      while (o && o.visible) {
        if (o === kit.stop.pin && state.current.jammed && kit.stop.root.visible) return 'stop'
        const part = kit.parts.get(o.name)
        if (part && part.body === o && part.fade < .5) return part.name
        o = o.parent
      }
    }
  }
  const under = (e: ThreeEvent<PointerEvent | MouseEvent>) => pieceOf(partAt(e) ?? '')
  const probe = (e: ThreeEvent<PointerEvent>) => {
    const { repair, stage } = view.current
    if (repair && stage === 'train' && repair.open >= .8) return probeFor(partAt(e) ?? '', repair.selected, !!view.current.stopReady)
  }
  const releaseTap = (e: ThreeEvent<PointerEvent>) => {
    const part = probe(e)
    if (!tap.finish(e.nativeEvent, part) || !part) return
    e.stopPropagation()
    overProbe.current = null
    const { clientX, clientY, timeStamp } = e.nativeEvent
    view.current.repair?.pick(part, { clientX, clientY, timeStamp })
  }
  const gripAt = (stage: Stage, part: PieceId | undefined) =>
    gripFor(view.current.repair && stage === 'held' ? 'spring' : stage, part)
  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (view.current.stage !== 'apart' || e.delta > 6) return
    const piece = under(e); if (piece) { e.stopPropagation(); onPick(piece) }
  }
  const hovering = useRef<PieceId | null>(null)
  const point = (piece: PieceId | null) => { if (hovering.current !== piece) { hovering.current = piece; onHover(piece) } }
  const move = (e: ThreeEvent<PointerEvent>) => {
    const { stage } = view.current, grip = (stage === 'hours' || stage === 'hands') && e.intersections.some(h => h.object.userData.grip)
    if (stage === 'train' && view.current.repair) {
      const over = !e.buttons && e.pointerType === 'mouse' ? probe(e) ?? null : null
      if (overProbe.current !== over) get().invalidate()
      overProbe.current = over
      gl.domElement.style.cursor = overProbe.current ? 'pointer' : ''
      return
    }
    gl.domElement.style.cursor = grip || gripAt(stage, under(e)) ? 'grab' : ''
    if (stage !== 'apart' || e.pointerType !== 'mouse' || e.buttons) return point(null)
    const piece = under(e) ?? null; if (piece) gl.domElement.style.cursor = 'pointer'
    point(piece)
  }
  const leave = () => { gl.domElement.style.cursor = ''; if (overProbe.current) get().invalidate(); overProbe.current = null; point(null) }
  const grab = (e: ThreeEvent<PointerEvent>) => {
    const { stage } = view.current, grip = e.intersections.find(h => h.object.userData.grip)?.object
    if (!e.nativeEvent.isPrimary || e.button !== 0) return
    if (stage === 'train' && view.current.repair) {
      const part = probe(e)
      if (part) tap.start(e.nativeEvent, part)
      return
    }
    const which = gripAt(stage, under(e))
    if (!which && ((stage !== 'hours' && stage !== 'hands') || !grip)) return
    if (!watch.current) return
    const orbit = get().controls as unknown as { enabled: boolean } | null
    e.stopPropagation()
    if (orbit) orbit.enabled = false
    const release = () => { if (orbit) orbit.enabled = true; gl.domElement.style.cursor = '' }
    if (which) return drag.adjust(e.nativeEvent, which, onAdjust, release)
    if (!grip) return release()
    const ray = new T.Raycaster(), at = new T.Vector3(), plane = new T.Plane(), hour = grip.userData.grip === 'hourHand', frame = watch.current
    const angle = (x: number, y: number) => {
      const box = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new T.Vector2((x - box.left) / box.width * 2 - 1, 1 - (y - box.top) / box.height * 2), get().camera)
      // Read the angle on the grabbed hand's own plane. The hour and
      // minute hands sit at different depths, especially in the open view.
      plane.set(new T.Vector3(0, 0, 1), -grip.userData.z).applyMatrix4(grip.matrixWorld)
      return ray.ray.intersectPlane(plane, at) ? (frame.worldToLocal(at), Math.atan2(at.x, -at.y)) : null
    }
    let last = angle(e.nativeEvent.clientX, e.nativeEvent.clientY)
    drag.start(e.nativeEvent, m => {
      const now = angle(m.clientX, m.clientY); gl.domElement.style.cursor = 'grabbing'
      if (now !== null && last !== null) onTurn(Math.atan2(Math.sin(now - last), Math.cos(now - last)) / TAU * 3600 * (hour ? 12 : 1), true)
      last = now
    }, () => {
      release()
      // A new explanation can change the projection on a small phone.
      // Leave the dial under the finger until it has lifted.
      if (drag.moved.current && view.current.stage === stage) onTurn(0)
    })
  }
  return <group ref={watch}><primitive object={kit.root} onClick={pick} onPointerMove={move} onPointerOut={leave} onPointerDown={grab} onPointerUp={releaseTap} />{children}</group>
}
function show(p: Part) {
  p.body.visible = p.fade < .985
  for (const m of p.skins) { const tone = toneOf(m); tone.fade.value = p.fade < .004 ? 0 : p.fade; tone.dim.value = p.dim; tone.glow.value = p.glow }
  const solid = p.fade < .4
  if (p.body.userData.solid !== solid) { p.body.userData.solid = solid; p.body.traverse(o => { if (o instanceof T.Mesh) { o.userData.cast ??= o.castShadow; o.castShadow = solid && (o.userData.cast as boolean) } }) }
}
/** Where a point fixed to a part is now, in the watch's own frame. `turns` measures it from the part's own axis. */
export function follow(parts: Parts, part: string, at: readonly number[], turns: boolean, out: T.Vector3) {
  const p = parts.get(part)
  if (!p) return out.set(at[0], at[1], at[2])
  out.set(at[0], at[1], at[2])
  if (turns) { out.applyAxisAngle(AXIS, p.body.rotation.z); out.x += p.home.x; out.y += p.home.y }
  return out.add(p.away)
}
const AXIS = new T.Vector3(0, 0, 1)
/** The space a piece takes up on its own, in the watch's frame. */
export function extent(parts: Parts, names: string[], place: (name: string) => { x: number; y: number; z: number }, round = false) {
  const all = new T.Box3(), one = new T.Box3(), by = new T.Vector3(), turn = new T.Matrix4()
  for (const name of names) {
    const p = parts.get(name); if (!p) continue
    const to = place(name); by.copy(p.home).add(to as T.Vector3)
    p.body.traverse(o => { if (o instanceof T.Mesh && !o.userData.grip) {
      // Hands sweep a whole circle; everything else is measured the way it stands now.
      const at = o.geometry.getAttribute('position') as T.BufferAttribute
      for (let k = 0; k < (round ? 4 : 1); k++) { turn.makeRotationFromEuler(p.body.rotation); if (round) turn.makeRotationZ(k * Math.PI / 2); all.union(one.setFromBufferAttribute(at.clone().applyMatrix4(turn)).translate(by)) }
    } })
  }
  return all
}
