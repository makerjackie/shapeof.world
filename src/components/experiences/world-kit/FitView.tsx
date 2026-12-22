import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'

type Point = readonly [number, number, number]
/** The part of the picture left free by the controls, as shares of its width and height. */
type Room = { x: number; y: number; width: number; height: number }

export function freeRoom(width: number, height: number, beside: boolean): Room {
  if (width <= 720 || width / height < 0.9) return { x: 0.5, y: 0.55, width: 0.92, height: 0.44 }
  if (height <= 510) return beside ? { x: 0.68, y: 0.5, width: 0.56, height: 0.66 } : { x: 0.5, y: 0.47, width: 0.56, height: 0.6 }
  return beside ? { x: 0.66, y: 0.48, width: 0.6, height: 0.7 } : { x: 0.5, y: 0.47, width: 0.62, height: 0.66 }
}

/**
 * Puts a subject of the given radius in the free part of the picture: beside the
 * opening title on a wide screen, below it on a phone. Sets the distance once and
 * then leaves the camera to the visitor. Remount it (change `key`) to reset.
 */
export function FitView({ radius, from = [0.55, 0.32, 0.77], target = [0, 0, 0], beside = false }: {
  radius: number
  /** Direction from the subject to the camera. */
  from?: Point
  target?: Point
  /** True while the large opening title is on screen. */
  beside?: boolean
}) {
  const { camera, size } = useThree()
  const room = freeRoom(size.width, size.height, beside)
  const shift = useRef({ x: (room.x - 0.5) * size.width, y: (room.y - 0.5) * size.height })
  const upright = size.width <= 720 || size.width / size.height < 0.9

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(radius / (half * room.height), radius / (half * (size.width / size.height) * room.width))
    camera.position.copy(new Vector3(...from).normalize().multiplyScalar(distance).add(new Vector3(...target)))
    camera.lookAt(...target)
    // A turned phone gets a new distance; zooming and mode changes do not.
  }, [camera, radius, upright])

  useFrame((_, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const x = (room.x - 0.5) * size.width, y = (room.y - 0.5) * size.height
    const now = shift.current
    now.x = Math.abs(x - now.x) < 0.5 ? x : MathUtils.damp(now.x, x, 6, delta)
    now.y = Math.abs(y - now.y) < 0.5 ? y : MathUtils.damp(now.y, y, 6, delta)
    const view = camera.view
    if (view?.enabled && view.fullWidth === size.width && view.fullHeight === size.height && view.offsetX === -now.x && view.offsetY === -now.y) return
    camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
  })
  return null
}
