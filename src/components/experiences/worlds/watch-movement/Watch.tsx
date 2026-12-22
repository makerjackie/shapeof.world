import { useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { PieceId } from './content'
import { makeFinish, makeStudio, toneOf } from './finish'
import { Hairspring } from './hairspring'
import { Mainspring } from './mainspring'
import { arborAngle, BALANCE, balanceAngle, ESCAPEMENT_TURN, forkAngle, handSeconds, TAU, wheel, wheelAngle, WHEELS, type Settings, type WatchState } from './model'
import { pieceOf, placeOf, TALL_REACH, type Stage } from './stages'
import { Strap } from './strap'

export const MODEL_URL = '/assets/watch-movement/v1/movement.glb'
/** What the scene is showing. The UI writes it, every frame reads it. */
export type View = { stage: Stage; open: number; loose: boolean; settings: Settings; picked: PieceId | null
  /** The hands are being run forward: too fast for the small seconds to be read. */
  rush: boolean }
type Part = { name: string; body: T.Object3D; home: T.Vector3; away: T.Vector3; fade: number; dim: number; glow: number; skins: T.Material[] }
export type Parts = Map<string, Part>

/** Overall light for each picture. */
const POWER: Record<Stage, number> = { worn: 1.12, held: 1.25, apart: .98, spring: 1.25, train: 1.2, escape: .92, balance: 1.05, hands: 1.2 }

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

export function Watch({ state, view, parts: shared, watch, arm, onPick, children }: {
  state: MutableRefObject<WatchState>; view: MutableRefObject<View>; parts: MutableRefObject<Parts>
  /** The group that turns with the watch, and the one that stays with the wrist. */
  watch: RefObject<T.Group | null>; arm: RefObject<T.Group | null>
  onPick: (piece: PieceId) => void; children?: ReactNode
}) {
  const gltf = useLoader(GLTFLoader, MODEL_URL, loader => { loader.setMeshoptDecoder(MeshoptDecoder) })
  const { gl, scene, size } = useThree()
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
    // A strap half is many meshes, one per material; each bends the same way.
    const straps = (['six', 'twelve'] as const).flatMap(half => {
      const out: Strap[] = []; parts.get(half === 'six' ? 'strapSix' : 'strapTwelve')?.body.traverse(o => { if (o instanceof T.Mesh) out.push(new Strap(o, half)) }); return out
    })
    const wrist = ['arm', 'sleeve'].map(name => parts.get(name)!).filter(Boolean)
    for (const p of wrist) { p.body.removeFromParent(); parts.delete(p.name) }
    return { root, parts, hair, main, straps, wrist }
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
    kit.hair.dispose(); kit.main.dispose(); kit.straps.forEach(s => s.dispose())
    for (const p of [...kit.parts.values(), ...kit.wrist]) p.skins.forEach(m => m.dispose())
  }, [kit])

  useFrame((_, delta) => {
    const dt = Math.min(delta, .05), { stage, open, loose, settings, picked, rush } = view.current, s = state.current
    const damp = T.MathUtils.damp
    // The lamps come up once the parts are there.
    dawn.current = damp(dawn.current, 1, 1.7, dt); power.current = damp(power.current, POWER[stage], 2.5, dt)
    scene.environmentIntensity = power.current * dawn.current
    const turn = (name: string, angle: number) => { const p = kit.parts.get(name); if (p) p.body.rotation.z = angle }
    for (const w of WHEELS) turn(w.id, wheelAngle(w, s, settings))
    turn('fork', ESCAPEMENT_TURN + forkAngle(s, settings))
    const swing = balanceAngle(s, settings); turn('balance', swing); turn('collet', swing); kit.hair.set(swing)
    // The pointer moves the way the spring shortens: towards the stud for a faster watch.
    pointer.current = damp(pointer.current, (settings.length - 1) * 1.15, 8, dt); turn('regulator', pointer.current)
    const arbor = arborAngle(s, settings), barrel = wheelAngle(wheel('barrel'), s, settings)
    turn('arbor', arbor); turn('ratchet', arbor); turn('crownWheel', -arbor * 80 / 62); turn('mainspring', barrel); turn('barrelLid', barrel); kit.main.set(s.reserve)
    const crown = kit.parts.get('crown'); if (crown) crown.body.rotation.x = arbor * 4
    const minutes = handSeconds(s, settings) / 3600 * TAU
    turn('cannon', minutes); turn('minuteHand', minutes); turn('minuteWheel', -minutes / 3); turn('hourWheel', minutes / 12); turn('hourHand', minutes / 12); turn('secondHand', minutes * 60)

    const quick = stage === 'apart' ? 11 : 3.6, family = stage === 'apart' ? picked : null
    for (const p of kit.parts.values()) {
      const to = placeOf(stage, p.name, open, loose, size.width / size.height < .9 || size.width <= 720 ? TALL_REACH : 1), mine = pieceOf(p.name) === family
      p.away.set(damp(p.away.x, to.x, quick, dt), damp(p.away.y, to.y, quick, dt), damp(p.away.z, to.z, quick, dt)); p.body.position.copy(p.home).add(p.away)
      const fade = rush && p.name === 'secondHand' ? .7 : to.fade; p.fade = damp(p.fade, fade, fade > p.fade ? 5.5 : 4, dt); p.dim = damp(p.dim, family && !mine ? .72 : to.dim, 5, dt); p.glow = damp(p.glow, family && mine ? .55 : to.glow * .5, 5, dt)
      show(p)
    }
    worn.current = damp(worn.current, stage === 'worn' ? 0 : 1, 2.6, dt)
    for (const strap of kit.straps) strap.bend(worn.current < .003 ? 0 : worn.current > .997 ? 1 : worn.current)
    for (const p of kit.wrist) { p.fade = damp(p.fade, stage === 'worn' ? 0 : 1, stage === 'worn' ? 2.2 : 4.5, dt); p.body.position.z = p.home.z + worn.current * 46; show(p) }
  })
  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (view.current.stage !== 'apart' || e.delta > 6) return
    let o: T.Object3D | null = e.object
    while (o && !kit.parts.has(o.name)) o = o.parent
    const piece = o && pieceOf(o.name); if (piece) { e.stopPropagation(); onPick(piece) }
  }
  return <group ref={watch}><primitive object={kit.root} onClick={pick} />{children}</group>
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
