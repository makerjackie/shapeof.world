import * as T from 'three'
import { describe, expect, it } from 'vitest'

import { buildReferenceMission, sampleMission } from './mission'
import { CENTER_HEIGHT, footDrop } from './rocket-geometry'
import { axisAngle, nozzleHeight, ROCKET_YAW, rocketCenter, shipPlacement, skyHeightOfShipPoint, skySeaLift } from './scene-frame'
import { cutList, newCameraFrame, OPERATORS, shotAt, shotFrame, SHOT_IDS, type FrameContext, type ShotId } from './shots'
import { DRONESHIP, MISSION } from './vehicle-spec'

const mission = buildReferenceMission()
const touchdown = mission.events.touchdown

/** The same frames Scene.tsx builds: the world is re-based on the stage middle every frame. */
function contextAt(t: number, aspect: number): FrameContext {
  const s = sampleMission(mission, t)
  const center = rocketCenter(s)
  const rocket = new T.Matrix4()
    .makeRotationX(axisAngle(s))
    .multiply(new T.Matrix4().makeTranslation(0, -CENTER_HEIGHT, 0))
    .multiply(new T.Matrix4().makeRotationY(ROCKET_YAW))
  const placement = shipPlacement(mission.landing.downrange)
  const ship = new T.Matrix4()
    .makeTranslation(placement.point[0] - center[0], placement.point[1] - center[1], placement.point[2] - center[2])
    .multiply(new T.Matrix4().makeRotationX(placement.tilt))
  return {
    aspect,
    nozzle: new T.Vector3().applyMatrix4(rocket),
    axis: new T.Vector3(0, 1, 0).transformDirection(rocket),
    height: nozzleHeight(s),
    footDrop: footDrop(s.legs),
    ship,
    rocket,
  }
}

/** Share of the stage (nozzle and middle) on screen for a shot at time t. */
function stageOnScreen(shot: ShotId, t: number, aspect: number) {
  const ctx = contextAt(t, aspect)
  const frame = shotFrame(shot, ctx, newCameraFrame())
  const camera = new T.PerspectiveCamera(frame.vfov, aspect, frame.near, 1e7)
  camera.position.copy(frame.position)
  camera.up.copy(frame.up)
  camera.lookAt(frame.target)
  camera.updateMatrixWorld()
  const points = [ctx.nozzle.clone(), ctx.nozzle.clone().addScaledVector(ctx.axis, 23)]
  return points.filter((p) => {
    const v = p.project(camera)
    return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1
  }).length / points.length
}

describe('landing shots', () => {
  it('keeps the stage in the picture through the landing loop on every camera', () => {
    for (const aspect of [16 / 9, 390 / 844]) {
      for (const shot of SHOT_IDS) {
        let seen = 0
        let total = 0
        for (let t = touchdown - 20; t <= touchdown - 0.05; t += 0.25) {
          seen += stageOnScreen(shot, t, aspect) === 1 ? 1 : 0
          total++
        }
        expect(seen / total, `${shot} at aspect ${aspect.toFixed(2)}`).toBeGreaterThan(0.95)
      }
    }
  })

  it('cuts the opening loop on the legs mark and keeps each cut short', () => {
    const cuts = cutList(MISSION.legsLead)
    expect(shotAt(cuts, -MISSION.legsLead + 0.01)).toBe('legs')
    expect(shotAt(cuts, -0.01)).toBe('deck')
    expect(shotAt(cuts, 0.01)).toBe('deck')
    const starts = cuts.map((c) => c.from).filter(Number.isFinite)
    const edges = [-20, ...starts, 4]
    for (let i = 1; i < edges.length; i++) expect(edges[i] - edges[i - 1]).toBeLessThanOrEqual(8)
  })

  it('keeps every camera above the sky model’s sea level (the C1 black screen)', () => {
    const lift = skySeaLift(mission.landing.downrange, DRONESHIP.freeboard)
    for (const op of Object.values(OPERATORS)) {
      expect(skyHeightOfShipPoint(mission.landing.downrange, op.position, lift)).toBeGreaterThan(3)
    }
    // The sea itself sits above the sky's ground, with a margin for float32 rounding near 6,400 km.
    expect(skyHeightOfShipPoint(mission.landing.downrange, new T.Vector3(0, -DRONESHIP.freeboard, 0), lift)).toBeGreaterThan(2)
  })
})
