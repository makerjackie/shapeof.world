import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import type { FlightSample } from './mission'
import {
  BODY_RADIUS,
  BOOSTER_LENGTH,
  ENGINE_BAY,
  ENGINE_POSITIONS,
  firingEngines,
  GRID_FIN,
  INTERSTAGE_BOTTOM,
  LEG,
  NOZZLE_EXIT_RADIUS,
  NOZZLE_LENGTH,
  STATIONS,
  UPPER,
} from './rocket-geometry'

function disposeAll(resources: Record<string, { dispose: () => void }>) {
  for (const resource of Object.values(resources)) resource.dispose()
}

/**
 * Placeholder first stage built from public dimensions (teaching model, no markings).
 * Origin at the nozzle exit plane, +Y along the body. Materials are deliberately plain;
 * the look is the C1 pass's job.
 */

export type RocketPose = {
  sample: FlightSample | null
  /** Ambient pressure ratio p / p0, for the illustrative plume width. */
  pressureRatio: number
}

function gridFinGeometry() {
  const { span, width, depth } = GRID_FIN
  const parts: Array<T.BufferGeometry> = []
  const bar = 0.06
  // Frame.
  for (const y of [0, span]) parts.push(new T.BoxGeometry(width, bar, depth).translate(0, y, 0))
  for (const x of [-width / 2, width / 2]) parts.push(new T.BoxGeometry(bar, span, depth).translate(x, span / 2, 0))
  // Lattice (示意: square cells rather than the real diagonal lattice).
  const cells = 6
  for (let i = 1; i < cells; i++) {
    parts.push(new T.BoxGeometry(width, bar * 0.45, depth * 0.9).translate(0, (span * i) / cells, 0))
    parts.push(new T.BoxGeometry(bar * 0.45, span, depth * 0.9).translate(-width / 2 + (width * i) / cells, span / 2, 0))
  }
  const merged = mergeGeometries(parts)
  parts.forEach((part) => part.dispose())
  return merged
}

function legGeometry() {
  const parts = [
    new T.BoxGeometry(0.55, LEG.length, 0.32).translate(0, LEG.length / 2, 0),
    // Foot pad at the far end.
    new T.CylinderGeometry(0.55, 0.62, 0.18, 20).translate(0, LEG.length, 0),
  ]
  const merged = mergeGeometries(parts)
  parts.forEach((part) => part.dispose())
  return merged
}

export function RocketModel({ poseRef }: { poseRef: RefObject<RocketPose> }) {
  const resources = useMemo(() => {
    const white = new T.MeshStandardMaterial({ color: '#e9e7e2', roughness: 0.55, metalness: 0.05 })
    const black = new T.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.6, metalness: 0.1 })
    const metal = new T.MeshStandardMaterial({ color: '#3b3d40', roughness: 0.4, metalness: 0.85, side: T.DoubleSide })
    const titanium = new T.MeshStandardMaterial({ color: '#5d5f62', roughness: 0.45, metalness: 0.7 })
    // Placeholder exhaust (示意): the scene runs at exposure 10, so keep the colour low.
    const plume = new T.MeshBasicMaterial({
      color: new T.Color(1.0, 0.52, 0.2).multiplyScalar(0.05),
      transparent: true,
      opacity: 0.55,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    })
    const tank = new T.CylinderGeometry(BODY_RADIUS, BODY_RADIUS, INTERSTAGE_BOTTOM - ENGINE_BAY, 64, 1)
    const interstage = new T.CylinderGeometry(BODY_RADIUS, BODY_RADIUS, BOOSTER_LENGTH - INTERSTAGE_BOTTOM, 64, 1, true)
    const heatShield = new T.CircleGeometry(BODY_RADIUS, 64)
    const nozzle = new T.CylinderGeometry(0.24, NOZZLE_EXIT_RADIUS, NOZZLE_LENGTH, 32, 1, true)
    const fin = gridFinGeometry()
    const leg = legGeometry()
    // Plume: unit length, widening away from the nozzle (示意 shape).
    const plumeGeometry = new T.CylinderGeometry(1, 1.8, 1, 24, 1, true).translate(0, -0.5, 0)
    return { white, black, metal, titanium, plume, tank, interstage, heatShield, nozzle, fin, leg, plumeGeometry }
  }, [])
  useEffect(() => () => disposeAll(resources), [resources])

  const fins = useRef<Array<T.Group | null>>([])
  const legs = useRef<Array<T.Group | null>>([])
  const plumes = useRef<Array<T.Mesh | null>>([])

  useFrame(() => {
    const pose = poseRef.current
    const sample = pose?.sample
    if (!sample) return
    const finAngle = (Math.PI / 2) * sample.gridFins
    for (const fin of fins.current) if (fin) fin.rotation.x = finAngle
    const legAngle = LEG.deployAngle * sample.legs
    for (const leg of legs.current) if (leg) leg.rotation.x = legAngle
    const firing = new Set(firingEngines(sample.engines))
    // Illustrative plume: longer with throttle, wider as the air thins (under-expanded exhaust).
    const length = 6 + 14 * sample.throttle
    const width = NOZZLE_EXIT_RADIUS * (1 + 2.5 * (1 - Math.min(1, pose.pressureRatio)))
    plumes.current.forEach((plume, index) => {
      if (!plume) return
      plume.visible = firing.has(index)
      plume.scale.set(width, length, width)
    })
  })

  const r = resources
  return (
    <group name="rocket-booster">
      <mesh geometry={r.tank} material={r.white} position-y={(ENGINE_BAY + INTERSTAGE_BOTTOM) / 2} castShadow receiveShadow />
      <mesh geometry={r.interstage} material={r.black} position-y={(INTERSTAGE_BOTTOM + BOOSTER_LENGTH) / 2} castShadow receiveShadow />
      <mesh geometry={r.heatShield} material={r.metal} position-y={ENGINE_BAY} rotation-x={Math.PI / 2} receiveShadow />
      {ENGINE_POSITIONS.map(([x, z], index) => (
        <group key={index} position={[x, NOZZLE_LENGTH / 2, z]}>
          <mesh geometry={r.nozzle} material={r.metal} castShadow receiveShadow />
          <mesh
            ref={(mesh) => {
              plumes.current[index] = mesh
            }}
            geometry={r.plumeGeometry}
            material={r.plume}
            position-y={-NOZZLE_LENGTH / 2}
            visible={false}
            renderOrder={2}
          />
        </group>
      ))}
      {STATIONS.map((angle, index) => (
        <group key={`fin-${index}`} rotation-y={Math.PI / 2 - angle}>
          <group
            ref={(group) => {
              fins.current[index] = group
            }}
            position={[0, GRID_FIN.hingeHeight, GRID_FIN.hingeRadius]}
          >
            <mesh geometry={r.fin} material={r.titanium} castShadow receiveShadow />
          </group>
        </group>
      ))}
      {STATIONS.map((angle, index) => (
        <group key={`leg-${index}`} rotation-y={Math.PI / 2 - angle}>
          <group
            ref={(group) => {
              legs.current[index] = group
            }}
            position={[0, LEG.hingeHeight, LEG.hingeRadius]}
          >
            <mesh geometry={r.leg} material={r.black} castShadow receiveShadow />
          </group>
        </group>
      ))}
    </group>
  )
}

/** Second stage and fairing, drawn in their own frame with the origin at the stage base. */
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
