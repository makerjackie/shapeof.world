import * as T from 'three'
import { describe, expect, it } from 'vitest'

import { buildReferenceMission, sampleMission } from './mission'
import { BODY_RADIUS, CENTER_HEIGHT, footDrop } from './rocket-geometry'
import {
  axisAngle,
  keepOutDistance,
  nozzleHeight,
  ROCKET_YAW,
  rocketCenter,
  SCENE_SUN,
  shipPlacement,
  skyHeightOfShipPoint,
  skySeaLift,
  sunDirectionAtShip,
} from './scene-frame'
import {
  applyLensShift,
  coverVfov,
  cutList,
  newCameraFrame,
  OPENING,
  OPERATORS,
  POSTER_ASPECT,
  publicShot,
  shotAt,
  shotFrame,
  SHOT_IDS,
  UI_BAND,
  type FilmShot,
  type FrameContext,
} from './shots'
import { DRONESHIP, MISSION } from './vehicle-spec'

const mission = buildReferenceMission()
const touchdown = mission.events.touchdown
const ASPECTS = [16 / 9, 1440 / 900, 390 / 844]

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
  const sun = new T.Vector3(...sunDirectionAtShip(SCENE_SUN.azimuthDeg, SCENE_SUN.elevationDeg, placement.tilt)).normalize()
  return {
    aspect,
    nozzle: new T.Vector3().applyMatrix4(rocket),
    axis: new T.Vector3(0, 1, 0).transformDirection(rocket),
    height: nozzleHeight(s),
    footDrop: footDrop(s.legs),
    descent: Math.max(0, -s.verticalSpeed),
    ship,
    rocket,
    sun,
  }
}

function cameraFor(shot: FilmShot, t: number, aspect: number) {
  const ctx = contextAt(t, aspect)
  const frame = shotFrame(shot, ctx, newCameraFrame())
  const camera = new T.PerspectiveCamera(frame.vfov, aspect, frame.near, 1e7)
  camera.position.copy(frame.position)
  camera.up.copy(frame.up)
  camera.lookAt(frame.target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  applyLensShift(camera, frame.shift)
  return { ctx, frame, camera }
}

function project(shot: FilmShot, t: number, aspect: number) {
  const { ctx, camera } = cameraFor(shot, t, aspect)
  const nozzle = ctx.nozzle.clone().project(camera)
  const middle = ctx.nozzle.clone().addScaledVector(ctx.axis, 23).project(camera)
  const nose = ctx.nozzle.clone().addScaledVector(ctx.axis, 47).project(camera)
  const deck = new T.Vector3().applyMatrix4(ctx.ship).project(camera)
  // A point far toward the sun, and whether it is in front of the camera.
  const toward = ctx.sun.clone().multiplyScalar(1e5).add(camera.position)
  const sunFront = ctx.sun.dot(camera.getWorldDirection(new T.Vector3())) > 0
  const sun = toward.project(camera)
  return { nozzle, middle, nose, deck, sun, sunFront }
}

const onScreen = (v: T.Vector3) => Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1
/** Bottom of the composition band in NDC: everything that matters stays above it. */
const BAND_BOTTOM = -1 + 2 * UI_BAND

/** Is the stage's base (its nozzle) on screen, and its middle, for a shot at time t. */
function stageOnScreen(shot: FilmShot, t: number, aspect: number) {
  const { nozzle, middle } = project(shot, t, aspect)
  return { base: onScreen(nozzle), middle: onScreen(middle) }
}

describe('landing shots', () => {
  it('keeps the stage in the picture through the landing loop on every camera', () => {
    for (const aspect of ASPECTS) {
      for (const shot of SHOT_IDS) {
        let base = 0
        let middle = 0
        let total = 0
        for (let t = touchdown - 20; t <= touchdown - 0.05; t += 0.25) {
          const seen = stageOnScreen(shot, t, aspect)
          base += seen.base ? 1 : 0
          middle += seen.middle ? 1 : 0
          total++
        }
        // The base always; the middle nearly always (the deck cameras crop the upper half once
        // the stage stands over the deck, to keep the deck above the controls).
        expect(base / total, `${shot} base at aspect ${aspect.toFixed(2)}`).toBeGreaterThan(0.97)
        expect(middle / total, `${shot} middle at aspect ${aspect.toFixed(2)}`).toBeGreaterThan(0.88)
      }
    }
  })

  it('keeps the touchdown above the timeline and readouts on every camera (the pass-2 bottom-edge touchdown)', () => {
    for (const aspect of ASPECTS) {
      for (const shot of SHOT_IDS) {
        for (const dt of [-1.1, -0.05, 0.5, 2]) {
          const { nozzle, deck } = project(shot, touchdown + dt, aspect)
          // The nozzle (the jet meeting the deck) and the deck centre under it, both above the band.
          expect(onScreen(nozzle), `${shot} nozzle on screen, aspect ${aspect.toFixed(2)}, ${dt} s`).toBe(true)
          expect(nozzle.y, `${shot} nozzle above the controls, aspect ${aspect.toFixed(2)}, ${dt} s`).toBeGreaterThan(BAND_BOTTOM + 0.02)
          if (shot !== 'top') expect(deck.y, `${shot} deck above the controls, aspect ${aspect.toFixed(2)}, ${dt} s`).toBeGreaterThan(BAND_BOTTOM)
        }
      }
    }
  })

  it('opens with the posters framing on 16:10 and 16:9 (no zoom when the live picture replaces them)', () => {
    // The posters are shown with object-fit: cover; on 16:9 that keeps the 16:10 poster's width.
    const hfov = (vfov: number, aspect: number) => (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) * aspect) * 180) / Math.PI
    expect(coverVfov(36, POSTER_ASPECT.landscape, 1440 / 900, 16 / 9)).toBeCloseTo(36, 6)
    expect(hfov(coverVfov(36, POSTER_ASPECT.landscape, 16 / 9, 16 / 9), 16 / 9)).toBeCloseTo(hfov(36, 1.6), 6)
    // Narrower than the poster, cover keeps its height: the vertical field.
    expect(coverVfov(36, POSTER_ASPECT.landscape, 4 / 3, 16 / 9)).toBeCloseTo(36, 6)
    // The phone poster on a 390 x 844 screen is the same frame.
    expect(coverVfov(60, POSTER_ASPECT.portrait, 390 / 844, 0.62)).toBeCloseTo(60, 1)
  })

  it('opens on the chase drone: the whole stage above the controls, the low sun in the frame beside it', () => {
    for (const aspect of ASPECTS) {
      const t = touchdown + OPENING.beforeTouchdown
      const { nozzle, nose, sun, sunFront } = project(OPENING.shot, t, aspect)
      expect(onScreen(nozzle) && onScreen(nose), `stage, aspect ${aspect.toFixed(2)}`).toBe(true)
      // Nose clear of the top edge, nozzle above the controls.
      expect(nose.y, `nose, aspect ${aspect.toFixed(2)}`).toBeLessThan(0.9)
      expect(nozzle.y, `nozzle, aspect ${aspect.toFixed(2)}`).toBeGreaterThan(BAND_BOTTOM - 0.05)
      expect(sunFront && onScreen(sun), `sun, aspect ${aspect.toFixed(2)}`).toBe(true)
      // Beside the stage, not behind it.
      expect(Math.abs(sun.x - nozzle.x) * aspect, `sun offset, aspect ${aspect.toFixed(2)}`).toBeGreaterThan(0.1)
    }
  })

  it('keeps the stage in the picture through every second of the opening film (no empty sky)', () => {
    const cuts = cutList(MISSION.legsLead)
    for (const aspect of ASPECTS) {
      for (let dt = OPENING.beforeTouchdown; dt <= 4; dt += 0.25) {
        const shot = shotAt(cuts, dt)
        const { nozzle, middle, nose } = project(shot, touchdown + dt, aspect)
        expect(onScreen(nozzle), `${shot} nozzle ${dt.toFixed(2)} s, aspect ${aspect.toFixed(2)}`).toBe(true)
        if (shot === 'top') continue
        // The cameras on the deck close to the stage (stern, low deck, beside a foot) may crop its
        // upper half as it comes down; the jet, the base and the deck stay in the picture.
        const crops = shot === 'deck' || shot === 'hero' || shot === 'foot'
        if (!crops) expect(onScreen(middle), `${shot} middle ${dt.toFixed(2)} s, aspect ${aspect.toFixed(2)}`).toBe(true)
        // Big enough to read: the stage spans at least a sixth of the frame height (the far boat's
        // long lens included); the deck cameras may run its top out of a wide frame.
        const span = Math.hypot((nose.x - nozzle.x) * aspect, nose.y - nozzle.y) / 2
        expect(span, `${shot} size ${dt.toFixed(2)} s, aspect ${aspect.toFixed(2)}`).toBeGreaterThan(aspect < 1 ? 0.07 : 0.16)
      }
    }
  })

  it('never zooms the low tracking shot into a crop of the stage (the pass-2 black frames)', () => {
    for (const aspect of ASPECTS) {
      for (let t = touchdown - 20; t <= touchdown - 4; t += 0.1) {
        const { nozzle, nose } = project('legs', t, aspect)
        // Nose and nozzle both on screen (seen end-on from below the stage can be small; it must
        // never be a magnified crop of the dark engine bay).
        expect(onScreen(nose), `nose t=${t.toFixed(1)}`).toBe(true)
        expect(onScreen(nozzle), `nozzle t=${t.toFixed(1)}`).toBe(true)
      }
    }
  })

  it('holds the stage large on the far boat’s long lens while it is high (no empty sky)', () => {
    for (const aspect of ASPECTS) {
      for (let t = touchdown - 20; t <= touchdown - 13; t += 0.5) {
        const { nozzle, nose } = project('phone', t, aspect)
        expect(onScreen(nozzle) && onScreen(nose), `t=${t.toFixed(1)}`).toBe(true)
        const tall = Math.hypot((nose.x - nozzle.x) * aspect, nose.y - nozzle.y) / 2
        expect(tall, `stage size t=${(t - touchdown).toFixed(1)} aspect=${aspect.toFixed(2)}`).toBeGreaterThan(0.12)
      }
    }
  })

  it('cuts the opening film on the legs mark, lands in the held deck shot, ends on the aerial and keeps each cut short', () => {
    const cuts = cutList(MISSION.legsLead)
    expect(shotAt(cuts, OPENING.beforeTouchdown)).toBe(OPENING.shot)
    // The legs start to open in the low shot looking up at them.
    expect(shotAt(cuts, -MISSION.legsLead + 0.01)).toBe('legs')
    // The jet meets the deck on the stern camera, before the touchdown cut.
    expect(shotAt(cuts, -2)).toBe('deck')
    // Touchdown in the held low deck shot, which the controls show as the low camera.
    expect(shotAt(cuts, -0.01)).toBe('hero')
    expect(shotAt(cuts, 0.01)).toBe('hero')
    // Then the foot close-up and the closing aerial.
    expect(shotAt(cuts, 1.5)).toBe('foot')
    expect(shotAt(cuts, 3.9)).toBe('wide')
    expect(publicShot('hero')).toBe('legs')
    expect(publicShot('foot')).toBe('legs')
    expect(publicShot('chase')).toBe('phone')
    expect(publicShot('wide')).toBe('phone')
    // Inside the film (opening to the end of the loop) no cut is longer than 6 s (the held
    // touchdown, aftermath included) or shorter than 1.5 s.
    const starts = cuts.map((c) => c.from).filter((from) => Number.isFinite(from) && from > OPENING.beforeTouchdown)
    const edges = [OPENING.beforeTouchdown, ...starts, 4]
    for (let i = 1; i < edges.length; i++) {
      expect(edges[i] - edges[i - 1]).toBeLessThanOrEqual(6)
      expect(edges[i] - edges[i - 1]).toBeGreaterThanOrEqual(1.5)
    }
  })

  it('keeps every camera above the sky model’s sea level (the C1 black screen)', () => {
    const lift = skySeaLift(mission.landing.downrange, DRONESHIP.freeboard)
    for (const op of Object.values(OPERATORS)) {
      expect(skyHeightOfShipPoint(mission.landing.downrange, op.position, lift)).toBeGreaterThan(3)
    }
    // The sea itself sits above the sky's ground, with a margin for float32 rounding near 6,400 km.
    expect(skyHeightOfShipPoint(mission.landing.downrange, new T.Vector3(0, -DRONESHIP.freeboard, 0), lift)).toBeGreaterThan(2)
  })

  it('keeps the free camera at least 3 m off the stage body in every direction', () => {
    const half = CENTER_HEIGHT + 1.5
    const radius = BODY_RADIUS + 3
    for (let k = 0; k <= 180; k++) {
      const angle = (k * Math.PI) / 180
      const d = keepOutDistance(Math.cos(angle), half, radius)
      const p = new T.Vector3(Math.sin(angle) * d, Math.cos(angle) * d, 0)
      // Distance from the axis segment.
      const y = Math.min(half, Math.max(-half, p.y))
      const off = Math.hypot(p.x, p.y - y)
      expect(off, `angle ${k}°`).toBeGreaterThan(radius - 1e-6)
      expect(off, `angle ${k}°`).toBeLessThan(radius + 0.01)
    }
  })
})
