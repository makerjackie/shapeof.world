/**
 * Map the 2D flight onto the 3D scene.
 *
 * Launch frame: origin on the surface at the launch site; X north, Y up, Z downrange (east).
 * The scene is re-based every frame on the middle of the booster (the orbit target), so the
 * camera works near the origin while the rocket flies 100 km away. The atmosphere receives
 * the same shift through its world-to-ECEF matrix.
 */

import { Ellipsoid, Geodetic, radians } from '@takram/three-geospatial'
import * as T from 'three'

import { altitudeOf, gravityAt } from './flight-model'
import type { FlightSample, Mission } from './mission'
import { BOOSTER_LENGTH, CENTER_HEIGHT, footDrop } from './rocket-geometry'
import { EARTH, MISSION } from './vehicle-spec'

export type Vec3 = [number, number, number]

/** Turn of the stage about its own axis, to set the markings against the sun. 示意 */
export const ROCKET_YAW = -0.96

/**
 * The sun at the droneship for the landing scene: low in the west-southwest, 5.5° up, about 25
 * minutes before sunset (the golden hour: warmer light, longer shadows than the 7° of the first
 * passes). An art choice for the picture, 示意; the flight model does not use it.
 */
export const SCENE_SUN = { azimuthDeg: 242, elevationDeg: 5.5 } as const

/** A point of the 2D Earth-centred model in the launch frame. */
export function launchFramePoint(x: number, y: number): Vec3 {
  return [0, y - EARTH.radius, x]
}

/** A point on (or above) the surface at a downrange distance, in the launch frame. */
export function surfacePoint(downrange: number, height = 0): Vec3 {
  const angle = downrange / EARTH.radius
  const radius = EARTH.radius + height
  return [0, radius * Math.cos(angle) - EARTH.radius, radius * Math.sin(angle)]
}

/** Tilt of the body axis about the north axis: the curvature of the Earth plus the attitude. */
export function axisAngle(sample: Pick<FlightSample, 'surfaceAngle' | 'attitude'>): number {
  return sample.surfaceAngle + sample.attitude
}

export function axisVector(angle: number): Vec3 {
  return [0, Math.cos(angle), Math.sin(angle)]
}

/** Middle of the booster in the launch frame. The flight point is the ground-contact point. */
export function rocketCenter(sample: Pick<FlightSample, 'x' | 'y' | 'surfaceAngle' | 'attitude' | 'legs'>): Vec3 {
  const contact = launchFramePoint(sample.x, sample.y)
  const axis = axisVector(axisAngle(sample))
  const lift = footDrop(sample.legs) + CENTER_HEIGHT
  return [contact[0] + axis[0] * lift, contact[1] + axis[1] * lift, contact[2] + axis[2] * lift]
}

/** Second engine start after separation, s. [UG] Tables 10-3/10-4: 7-8 s. */
export const SECOND_ENGINE_START = 7.5

/**
 * Where the second stage and fairing are after separation (示意): the same ballistic arc as
 * the booster at separation, plus a gentle push-off and then the second-stage burn along the
 * separation attitude. Only for the first 40 s; after that it is out of sight.
 */
export function upperStackPose(mission: Mission, time: number): { base: Vec3; angle: number; firing: boolean } | null {
  const tau = time - mission.separation.time
  if (tau > 40) return null
  const s = mission.separation.state
  const angleNow = Math.atan2(s.x, s.y) + mission.separation.attitude
  const axisAt = (x: number, y: number, angle: number): Vec3 => {
    const point = launchFramePoint(x, y)
    const axis = axisVector(angle)
    return [point[0] + axis[0] * BOOSTER_LENGTH, point[1] + axis[1] * BOOSTER_LENGTH, point[2] + axis[2] * BOOSTER_LENGTH]
  }
  if (tau <= 0) return null
  const r = Math.hypot(s.x, s.y)
  const g = gravityAt(altitudeOf(s))
  const push = 0.4 // m/s², pusher separation (示意)
  const burn = 9 // m/s², second stage relative to the coasting booster (示意)
  const coastEnd = Math.min(tau, SECOND_ENGINE_START)
  let distance = 0.5 * push * coastEnd * coastEnd
  if (tau > SECOND_ENGINE_START) {
    const after = tau - SECOND_ENGINE_START
    distance += push * SECOND_ENGINE_START * after + 0.5 * burn * after * after
  }
  const dx = Math.sin(angleNow) * distance
  const dy = Math.cos(angleNow) * distance
  const x = s.x + s.vx * tau - 0.5 * g * (s.x / r) * tau * tau + dx
  const y = s.y + s.vy * tau - 0.5 * g * (s.y / r) * tau * tau + dy
  return { base: axisAt(x, y, angleNow), angle: angleNow, firing: tau > SECOND_ENGINE_START }
}

/** Sun direction in the launch frame from azimuth (from north toward east) and elevation. */
export function sunDirectionLocal(azimuthDeg: number, elevationDeg: number): Vec3 {
  const az = (azimuthDeg * Math.PI) / 180
  const el = (elevationDeg * Math.PI) / 180
  return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]
}

/** The droneship in the launch frame: deck-centre point and its tilt about the north axis. */
export function shipPlacement(downrange: number): { point: Vec3; tilt: number } {
  return { point: surfacePoint(downrange), tilt: downrange / EARTH.radius }
}

/**
 * Sun direction in the launch frame from an azimuth and elevation measured at the droneship
 * (its local frame is the launch frame turned by `tilt` about X).
 */
export function sunDirectionAtShip(azimuthDeg: number, elevationDeg: number, tilt: number): Vec3 {
  const [x, y, z] = sunDirectionLocal(azimuthDeg, elevationDeg)
  return [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)]
}

/** The sky's frame at the launch site: WGS84 north-up-east, the launch frame of this scene. */
export function launchFrameMatrix(target = new T.Matrix4()): T.Matrix4 {
  const site = new Geodetic(radians(MISSION.site.longitude), radians(MISSION.site.latitude), 0)
  return Ellipsoid.WGS84.getNorthUpEastFrame(site.toECEF(), target)
}

/**
 * How far our sea sits above the sky model's sea level, m. The sky ends at the WGS84 ellipsoid;
 * the flight model's Earth is a 6,371 km sphere that curves about 1 m more over the 82 km to the
 * droneship, so without a correction the deck sat under the sky's ground.
 */
export const SKY_SEA_MARGIN = 2.5

/**
 * Lift to add (along the droneship's up) to every scene point handed to the sky, so our sea
 * surface (`freeboard` below the deck) sits SKY_SEA_MARGIN above the sky's sea level.
 */
export function skySeaLift(downrange: number, freeboard: number, margin = SKY_SEA_MARGIN): number {
  const { point, tilt } = shipPlacement(downrange)
  const up = new T.Vector3(0, Math.cos(tilt), Math.sin(tilt))
  const sea = new T.Vector3(...point).addScaledVector(up, -freeboard).applyMatrix4(launchFrameMatrix())
  return margin - new Geodetic().setFromECEF(sea).height
}

/** Height above the sky model's sea level of a point in the droneship frame, with a lift, m. */
export function skyHeightOfShipPoint(downrange: number, local: T.Vector3, lift: number): number {
  const { point, tilt } = shipPlacement(downrange)
  const up = new T.Vector3(0, Math.cos(tilt), Math.sin(tilt))
  const ship = new T.Matrix4().makeRotationX(tilt).setPosition(...point)
  const p = local.clone().applyMatrix4(ship).addScaledVector(up, lift).applyMatrix4(launchFrameMatrix())
  return new Geodetic().setFromECEF(p).height
}

/** Height of the nozzle exit plane above the ground for a sample (the feet hang below it). */
export function nozzleHeight(sample: Pick<FlightSample, 'altitude' | 'legs'>): number {
  return sample.altitude + footDrop(sample.legs)
}

/**
 * How far from the middle of the stage a camera must stay, along a direction at `cosAxis` to the
 * stage axis, to stay out of a capsule of radius `radius` round the axis segment of half-length
 * `halfLength` (the free camera keeps 3 m off the body this way).
 */
export function keepOutDistance(cosAxis: number, halfLength: number, radius: number): number {
  const c = Math.min(1, Math.abs(cosAxis))
  const s = Math.sqrt(Math.max(0, 1 - c * c))
  if (radius * c <= halfLength * s) return radius / Math.max(s, 1e-6)
  return halfLength * c + Math.sqrt(Math.max(0, radius * radius - halfLength * halfLength * s * s))
}

/** Highest polar angle (from straight up) that keeps the camera above `floor` metres. */
export function maxPolarAngleAbove(targetHeight: number, distance: number, floor = 3): number {
  if (distance <= 0) return Math.PI
  const c = (floor - targetHeight) / distance
  if (c <= -1) return Math.PI
  if (c >= 1) return 0
  return Math.acos(c)
}
