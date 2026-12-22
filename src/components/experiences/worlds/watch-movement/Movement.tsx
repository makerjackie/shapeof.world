import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { makeFinishes, makeStudio } from './finish'
import { Hairspring } from './hairspring'
import { BALANCE, balanceAngle, DEFAULT_SETTINGS, ESCAPEMENT_TURN, forkAngle, wheelAngle, WHEELS, type WatchState } from './model'

export const MODEL_URL = '/assets/watch-movement/v1/movement.glb'
/** Lifted away in the close-up so nothing covers the pallets. */
const COVERS = ['escapeCock', 'palletCock', 'balanceCock', 'trainBridge', 'center', 'third', 'fourth']

/** Overall light, a little lower in the close-up where steel fills the picture. */
const POWER = { whole: 1.42, close: .92 }

export function Movement({ state, close }: { state: MutableRefObject<WatchState>; close: boolean }) {
  const gltf = useLoader(GLTFLoader, MODEL_URL, loader => { loader.setMeshoptDecoder(MeshoptDecoder) })
  const { gl, scene } = useThree()
  const finishes = useMemo(makeFinishes, [])
  const lift = useRef(close ? 1 : 0), dawn = useRef(0)

  const parts = useMemo(() => {
    const found = new Map<string, T.Object3D>()
    const root = gltf.scene.clone(true)
    for (const part of root.children) found.set(part.name, part)
    root.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      const name = (o.material as T.Material).name
      o.material = finishes.get(name) ?? finishes.get('satin')!
      o.castShadow = true; o.receiveShadow = true
    })
    return { root, found }
  }, [gltf, finishes])
  const spring = useMemo(() => new Hairspring(finishes.get('spring')!), [finishes])

  useEffect(() => {
    const target = makeStudio(gl)
    scene.environment = target.texture
    return () => { scene.environment = null; target.dispose() }
  }, [gl, scene])
  useEffect(() => () => { finishes.forEach(m => m.dispose()) }, [finishes])
  useEffect(() => {
    const balance = parts.found.get('balance')
    spring.mesh.position.set(BALANCE[0], BALANCE[1], 0)
    parts.root.add(spring.mesh)
    return () => { balance?.parent?.remove(spring.mesh); spring.dispose() }
  }, [parts, spring])

  useFrame((_, delta) => {
    // The lamps come up once the parts are there.
    dawn.current = T.MathUtils.damp(dawn.current, 1, 1.7, Math.min(delta, .05))
    scene.environmentIntensity = T.MathUtils.lerp(POWER.whole, POWER.close, lift.current) * dawn.current
    const s = state.current, turn = (name: string, angle: number) => { const part = parts.found.get(name); if (part) part.rotation.z = angle }
    for (const wheel of WHEELS) turn(wheel.id, wheelAngle(wheel, s))
    turn('fork', ESCAPEMENT_TURN + forkAngle(s, DEFAULT_SETTINGS))
    const swing = balanceAngle(s, DEFAULT_SETTINGS)
    turn('balance', swing); turn('collet', swing)
    spring.set(swing)
    lift.current = T.MathUtils.damp(lift.current, close ? 1 : 0, 4.2, delta)
    const up = lift.current ** 2 * 14, collet = parts.found.get('collet')
    spring.mesh.visible = lift.current < .93; spring.mesh.position.z = up
    if (collet) { collet.visible = spring.mesh.visible; collet.position.z = up }
    COVERS.forEach((name, i) => {
      const part = parts.found.get(name); if (!part) return
      const t = T.MathUtils.clamp(lift.current * 1.3 - i * .06, 0, 1)
      part.position.z = t * t * 14
      part.visible = t < .93
    })
  })
  return <primitive object={parts.root} />
}
