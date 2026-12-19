import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'

import { BODY_RADIUS, UPPER } from './rocket-geometry'

function disposeAll(resources: Record<string, { dispose: () => void }>) {
  for (const resource of Object.values(resources)) resource.dispose()
}

/**
 * Second stage and fairing for the ascent, drawn in their own frame with the origin at the stage
 * base. Plain placeholder shapes (the first stage is the detailed model, see booster.ts).
 */
export function UpperStackModel({ firing }: { firing: RefObject<boolean> }) {
  const resources = useMemo(() => {
    const white = new T.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.5, metalness: 0.05 })
    const metal = new T.MeshStandardMaterial({ color: '#2f3134', roughness: 0.35, metalness: 0.9, side: T.DoubleSide })
    const plume = new T.MeshBasicMaterial({
      color: new T.Color(0.9, 0.6, 0.35).multiplyScalar(0.12),
      transparent: true,
      opacity: 0.5,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    })
    return {
      white,
      metal,
      plume,
      stage: new T.CylinderGeometry(BODY_RADIUS, BODY_RADIUS, UPPER.stageLength, 64),
      fairing: new T.LatheGeometry(
        [
          new T.Vector2(BODY_RADIUS, 0),
          new T.Vector2(UPPER.fairingRadius, 1.2),
          new T.Vector2(UPPER.fairingRadius, UPPER.fairingLength * 0.55),
          new T.Vector2(UPPER.fairingRadius * 0.72, UPPER.fairingLength * 0.82),
          new T.Vector2(UPPER.fairingRadius * 0.3, UPPER.fairingLength * 0.97),
          new T.Vector2(0, UPPER.fairingLength),
        ],
        64,
      ),
      nozzle: new T.CylinderGeometry(0.45, UPPER.nozzleRadius, UPPER.nozzleLength, 40, 1, true),
      plumeGeometry: new T.CylinderGeometry(UPPER.nozzleRadius, UPPER.nozzleRadius * 6, 60, 24, 1, true).translate(0, -30, 0),
    }
  }, [])
  useEffect(() => () => disposeAll(resources), [resources])
  const plumeRef = useRef<T.Mesh>(null)
  useFrame(() => {
    if (plumeRef.current) plumeRef.current.visible = Boolean(firing.current)
  })
  const r = resources
  return (
    <group name="rocket-upper-stack">
      <mesh geometry={r.stage} material={r.white} position-y={UPPER.stageLength / 2} castShadow receiveShadow />
      <mesh geometry={r.fairing} material={r.white} position-y={UPPER.stageLength} castShadow receiveShadow />
      <mesh geometry={r.nozzle} material={r.metal} position-y={-UPPER.nozzleLength / 2} castShadow />
      <mesh ref={plumeRef} geometry={r.plumeGeometry} material={r.plume} position-y={-UPPER.nozzleLength} visible={false} renderOrder={2} />
    </group>
  )
}
