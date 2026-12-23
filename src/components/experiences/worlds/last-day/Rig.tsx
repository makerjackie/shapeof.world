import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { film } from '~/components/experiences/world-kit/film'

export type Pose = { eye: Vector3; target: Vector3; fov: number; /** where the subject sits, as a share of the picture from the middle */ x: number; y: number }
export const newPose = (): Pose => ({ eye: new Vector3(0, 0, 5), target: new Vector3(), fov: 36, x: 0, y: 0 })
export const isUpright = ({ width, height }: { width: number; height: number }) => width <= 720 || width / height < .9
type Limits = { yaw?: number; up: number; down: number; near: number; far: number }

/**
 * Every scene says where the camera should be; the visitor's own turning and zooming is added on top.
 * `look` turns the head in place instead of walking round the subject.
 */
export function Rig({ pose, limits, look = false, resetKey, drift = 0 }: { pose: (out: Pose, upright: boolean, delta: number) => void; limits: Limits; look?: boolean; resetKey: string | number; drift?: number }) {
  const { camera, gl, size } = useThree(), upright = isUpright(size)
  const hand = useRef({ yaw: 0, pitch: 0, zoom: 1, toYaw: 0, toPitch: 0, toZoom: 1 }), base = useMemo(newPose, []), kit = useMemo(() => ({ off: new Vector3(), side: new Vector3(), up: new Vector3(0, 1, 0), at: new Vector3() }), [])
  const limit = useRef(limits); limit.current = limits
  useEffect(() => { Object.assign(hand.current, { toYaw: 0, toPitch: 0, toZoom: 1 }) }, [resetKey])
  useEffect(() => {
    const el = gl.domElement, touches = new Map<number, { x: number; y: number }>(); let gap = 0
    const zoom = (k: number) => { const h = hand.current; h.toZoom = MathUtils.clamp(h.toZoom * k, limit.current.near, limit.current.far) }
    const down = (e: PointerEvent) => { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture?.(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => {
      const last = touches.get(e.pointerId); if (!last) return
      const dx = e.clientX - last.x, dy = e.clientY - last.y; last.x = e.clientX; last.y = e.clientY
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) zoom(gap / d); gap = d; return }
      const h = hand.current, l = limit.current, k = (look ? -.0032 : .0058) * (look ? 1 : 1)
      h.toYaw -= dx * k; if (l.yaw !== undefined) h.toYaw = MathUtils.clamp(h.toYaw, -l.yaw, l.yaw)
      h.toPitch = MathUtils.clamp(h.toPitch + dy * (look ? .0032 : .005), -l.down, l.up)
    }
    const up = (e: PointerEvent) => { touches.delete(e.pointerId); gap = 0 }
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0011)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }, [gl, look])
  useFrame((_, raw) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const delta = Math.min(raw, .05), h = hand.current
    if (drift && !isWorldPaused()) h.toYaw += drift * delta
    h.yaw = MathUtils.damp(h.yaw, h.toYaw, 7, delta); h.pitch = MathUtils.damp(h.pitch, h.toPitch, 7, delta); h.zoom = MathUtils.damp(h.zoom, h.toZoom, 7, delta)
    pose(base, upright, delta)
    const { off, side, up, at } = kit
    if (look) {
      off.copy(base.target).sub(base.eye).normalize(); off.applyAxisAngle(up, h.yaw); side.crossVectors(off, up).normalize(); off.applyAxisAngle(side, h.pitch)
      camera.position.copy(base.eye); camera.up.copy(up); camera.lookAt(at.copy(base.eye).add(off))
    } else {
      off.copy(base.eye).sub(base.target); off.applyAxisAngle(up, h.yaw); side.crossVectors(up, off).normalize()
      const tilt = Math.asin(MathUtils.clamp(off.y / off.length(), -1, 1)), to = MathUtils.clamp(tilt + h.pitch, -1.5, 1.5); off.applyAxisAngle(side, -(to - tilt)).multiplyScalar(h.zoom)
      camera.position.copy(base.target).add(off); camera.up.copy(up); camera.lookAt(base.target)
    }
    const fov = look ? MathUtils.clamp(base.fov * h.zoom, 14, 90) : base.fov
    camera.fov = fov
    camera.setViewOffset(size.width, size.height, -base.x * size.width, -base.y * size.height, size.width, size.height)
    film({ camera, base, hand: h, delta })
    camera.updateMatrixWorld()
  }, -2)
  return null
}
