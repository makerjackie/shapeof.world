import { _roots } from '@react-three/fiber'
import type { Fog, PerspectiveCamera } from 'three'
import { poseFor, SCAN_DISTANCE, POSES, type Shot } from './shots'
import type { BuildLayer } from './sky130'

/** The live camera of the scene on screen (the opening's canvas is the only one mounted while
 * it is shown). Read-only: taps use it to skip what the fog hides; links and the way back from
 * the journey use it to keep the view. */
export function liveView(): { camera: PerspectiveCamera; fogFar: number | null; width: number; height: number } | null {
  for (const [canvas, root] of _roots) {
    if (!('isConnected' in canvas) || !canvas.isConnected) continue
    const state = root.store.getState()
    const fog = state.scene.fog as Fog | null
    return { camera: state.camera as PerspectiveCamera, fogFar: fog && 'far' in fog ? fog.far : null, width: state.size.width, height: state.size.height }
  }
  return null
}

/** How far the user has turned, tilted and zoomed away from the shot's own camera: degrees,
 * degrees, and the log of the distance ratio. What a shared link and the way back restore. */
export type ViewOffset = { azimuth: number; elevation: number; zoom: number }

/** Read the offset from the camera on screen: the look-at point lies on the camera's axis at the
 * shot's target height, which gives the distance, azimuth and elevation of the live camera. */
export function readViewOffset(shot: Shot, exag: number, layer: BuildLayer | null): ViewOffset | null {
  const view = liveView()
  if (!view) return null
  const { camera, width, height } = view
  const pose = poseFor(shot, width / Math.max(1, height))
  const p = camera.position
  const e = camera.matrixWorld.elements
  // The camera looks down its −z axis.
  const fx = -e[8], fy = -e[9], fz = -e[10]
  const targetY = pose.target[2] * exag
  if (fy > -1e-4) return null
  const t = (targetY - p.y) / fy
  if (!(t > 0)) return null
  const tx = p.x + fx * t, tz = p.z + fz * t
  const dx = p.x - tx, dy = p.y - targetY, dz = p.z - tz
  const distance = Math.hypot(dx, dy, dz)
  const elevation = (Math.asin(Math.min(1, dy / distance)) * 180) / Math.PI
  // Camera = target − (sin a, ·, −cos a)·horizontal: see the scene's rig.
  const azimuth = (Math.atan2(-dx, dz) * 180) / Math.PI
  const base = shot === 'scan' && layer ? SCAN_DISTANCE[layer] * (pose.distance / POSES.scan.distance) : pose.distance
  const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180
  return {
    azimuth: Math.round(wrap(azimuth - pose.azimuth) * 10) / 10,
    elevation: Math.round((elevation - pose.elevation) * 10) / 10,
    zoom: Math.round(Math.log(distance / base) * 100) / 100,
  }
}

/** A view offset is worth keeping (a link, the way back) once it is more than drift. */
export function meaningfulOffset(o: ViewOffset | null): o is ViewOffset {
  return !!o && (Math.abs(o.azimuth) > 9 || Math.abs(o.elevation) > 3 || Math.abs(o.zoom) > 0.08)
}
