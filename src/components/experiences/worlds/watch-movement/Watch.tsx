import { useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import * as T from 'three'
import type { PieceId } from './content'
import { upright } from './layout'
import { gripFor, useDrag, type Adjust, type Turn } from './drag'
import { makeFinish, makeStudio, toneOf } from './finish'
import { Hairspring, indexPins } from './hairspring'
import { PackedLoader } from './load'
import { Mainspring } from './mainspring'
import { arborAngle, BALANCE, balanceAngle, ESCAPEMENT_TURN, forkAngle, handSeconds, smallSeconds, TAU, wheel, wheelAngle, WHEELS, type Settings, type WatchState } from './model'
import { pieceOf, placeOf, TALL_REACH, type Stage } from './stages'
import { Strap } from './strap'

export const MODEL_URL = '/assets/watch-movement/v1/movement.bin'
/** What the scene is showing. The UI writes it, every frame reads it. */
export type View = { stage: Stage; traveling: boolean; open: number; loose: boolean; settings: Settings; picked: PieceId | null; hover: PieceId | null
  /** The hands are being run forward: too fast for the small seconds to be read. */
  rush: boolean }
type Part = { name: string; body: T.Object3D; home: T.Vector3; away: T.Vector3; fade: number; dim: number; glow: number; skins: T.Material[] }
export type Parts = Map<string, Part>

/** Overall light for each picture. */
const POWER: Record<Stage, number> = { worn: 1.3, held: 1.45, apart: 1.15, spring: 1.45, train: 1.4, escape: 1.05, balance: 1.22, seconds: 1.05, minutes: 1.1, hours: 1.35, hands: 1.4, part: 1.35 }

function collect(root: T.Object3D): Parts {
  const parts: Parts = new Map()
  for (const body of [...root.children]) {
    const skins: T.Material[] = []
    body.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      const name = (o.material as T.Material).name, material = makeFinish(name)
      o.material = material; skins.push(material)
      o.castShadow = name !== 'glass' && name !== 'print'; o.receiveShadow = name !== 'glass'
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
  const dawn = useRef(0), worn = useRef(view.current.stage === 'worn' ? 0 : 1), power = useRef(POWER[view.current.stage]), pointer = useRef(0)

  const kit = useMemo(() => {
    const root = gltf.scene.clone(true), parts = collect(root)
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
    return { root, parts, hair, main, straps, wrist, drive, pins, grips }
  }, [gltf])

  useEffect(() => { shared.current = kit.parts }, [kit, shared])
  useEffect(() => {
    const group = arm.current; if (!group) return
    for (const p of kit.wrist) group.add(p.body)
    return () => { for (const p of kit.wrist) group.remove(p.body) }
  }, [arm, kit])
  useEffect(() => {
    const target = makeStudio(gl); scene.environment = target.texture
    return () => { scene.environment = null; target.dispose() }
  }, [gl, scene])
  useEffect(() => () => {
    for (const grip of kit.grips) { grip.geometry.dispose(); grip.material.dispose() }
    kit.pins.dispose(); kit.drive.geometry.dispose(); kit.hair.dispose(); kit.main.dispose(); kit.straps.forEach(s => s.dispose())
    for (const p of [...kit.parts.values(), ...kit.wrist]) p.skins.forEach(m => m.dispose())
  }, [kit])

  useFrame((_, delta) => {
    const dt = Math.min(delta, .05), { stage, open, loose, settings, picked, hover, rush } = view.current, s = state.current
    const damp = T.MathUtils.damp
    // The lamps come up once the parts are there.
    dawn.current = damp(dawn.current, 1, 1.7, dt); power.current = damp(power.current, POWER[stage], 2.5, dt)
    scene.environmentIntensity = power.current * dawn.current
    const turn = (name: string, angle: number) => { const p = kit.parts.get(name); if (p) p.body.rotation.z = angle }
    for (const w of WHEELS) turn(w.id, wheelAngle(w, s, settings))
    turn('fork', ESCAPEMENT_TURN + forkAngle(s, settings))
    const swing = balanceAngle(s, settings); turn('balance', swing); turn('collet', swing); kit.hair.set(swing)
    // Moving the pins away from the fixed stud shortens the working coil.
    pointer.current = damp(pointer.current, (settings.length - 1) * 1.15, 8, dt); turn('regulator', pointer.current)
    const arbor = arborAngle(s, settings), barrel = wheelAngle(wheel('barrel'), s, settings)
    turn('arbor', arbor); turn('ratchet', arbor); turn('crownWheel', -arbor * 80 / 62); turn('mainspring', barrel); turn('barrelLid', barrel); kit.main.set(s.reserve)
    const crown = kit.parts.get('crown'); if (crown) crown.body.rotation.x = arbor * 4
    const minutes = handSeconds(s, settings) / 3600 * TAU
    turn('cannon', minutes); turn('minuteHand', minutes); turn('minuteWheel', -minutes / 3); turn('hourWheel', minutes / 12); turn('hourHand', minutes / 12); turn('secondHand', smallSeconds(s, settings) / 60 * TAU)

    const quick = stage === 'apart' ? 11 : stage === 'part' ? 6 : 3.6, family = stage === 'apart' ? hover : null
    for (const p of kit.parts.values()) {
      const to = placeOf(stage, p.name, open, loose, upright(size) ? TALL_REACH : 1, picked), mine = pieceOf(p.name) === family
      p.away.set(damp(p.away.x, to.x, quick, dt), damp(p.away.y, to.y, quick, dt), damp(p.away.z, to.z, quick, dt)); p.body.position.copy(p.home).add(p.away)
      const fade = rush && p.name === 'secondHand' ? .7 : to.fade; p.fade = damp(p.fade, fade, fade > p.fade ? 5.5 : 4, dt); p.dim = damp(p.dim, family && !mine ? .3 : to.dim, 5, dt); p.glow = damp(p.glow, family && mine ? .55 : to.glow * .5, 5, dt)
      show(p)
    }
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
  /** The first part under the pointer that is really there. */
  const under = (e: ThreeEvent<PointerEvent | MouseEvent>): PieceId | undefined => {
    for (const hit of e.intersections) {
      let o: T.Object3D | null = hit.object
      if (o.userData.grip) continue
      while (o && !kit.parts.has(o.name)) o = o.parent
      if (o && kit.parts.get(o.name)!.fade < .5) return pieceOf(o.name)
    }
  }
  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (view.current.stage !== 'apart' || e.delta > 6) return
    const piece = under(e); if (piece) { e.stopPropagation(); onPick(piece) }
  }
  const hovering = useRef<PieceId | null>(null)
  const point = (piece: PieceId | null) => { if (hovering.current !== piece) { hovering.current = piece; onHover(piece) } }
  const move = (e: ThreeEvent<PointerEvent>) => {
    const { stage } = view.current, grip = (stage === 'hours' || stage === 'hands') && e.intersections.some(h => h.object.userData.grip)
    gl.domElement.style.cursor = grip || gripFor(stage, under(e)) ? 'grab' : ''
    if (stage !== 'apart' || e.pointerType !== 'mouse' || e.buttons) return point(null)
    const piece = under(e) ?? null; if (piece) gl.domElement.style.cursor = 'pointer'
    point(piece)
  }
  const leave = () => { gl.domElement.style.cursor = ''; point(null) }
  const grab = (e: ThreeEvent<PointerEvent>) => {
    const { stage } = view.current, grip = e.intersections.find(h => h.object.userData.grip)?.object
    if (!e.nativeEvent.isPrimary || e.button !== 0) return
    const which = gripFor(stage, under(e))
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
  return <group ref={watch}><primitive object={kit.root} onClick={pick} onPointerMove={move} onPointerOut={leave} onPointerDown={grab} />{children}</group>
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
