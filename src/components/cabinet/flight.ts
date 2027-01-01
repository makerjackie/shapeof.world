import * as T from 'three'
import type { Keepsake } from '~/lib/cabinet'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import type { Ice } from './frost'
import { surfaceNoise } from './material'
import { assemble } from './objects'
import { poses } from './placement'
import { smooth } from './model'
import { arc, route } from './clearance'

/** An independent, short-lived transparent drawing over the original
 * world. Neither the world's camera nor its timing is touched. */
export async function flight(item: Keepsake, signal: AbortSignal, began: number, liveIce?: Ice) {
  if (item.id === 'lock') return
  const noise = surfaceNoise()
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(22, 1, 1, 1800)
  const source = new T.Vector3(-0.71, 0.71, 0.9).normalize()
  const lighting = {
    uHand: { value: 1 },
    uClose: { value: 0 },
    uNight: { value: 0 },
    uWarm: { value: 0.16 },
    uNoise: { value: noise },
    uFront: { value: source },
    uLamp: { value: source.clone().multiplyScalar(880) },
    uShadow: { value: null },
    uDetail: { value: null },
  }
  let renderer: T.WebGLRenderer | undefined
  let exhibit: Awaited<ReturnType<typeof assemble>> | undefined
  try {
    exhibit = await assemble(item, lighting, signal, liveIce, true)
    if (signal.aborted) return
    const { object, turn } = exhibit
    camera.position.z = 300
    object.scale.setScalar(100 / poses[item.id][0])
    scene.add(object)
    const gl = (renderer = new T.WebGLRenderer({ alpha: true, antialias: true }))
    gl.outputColorSpace = T.LinearSRGBColorSpace
    const canvas = gl.domElement
    canvas.className = 'cabinet-flight'
    canvas.setAttribute('aria-hidden', 'true')
    const slide = item.id === 'snowflake',
      sonde = item.id === 'typhoon-eye'
    const quiet = worldPrefersReducedMotion()
    const w = innerWidth,
      h = innerHeight
    const { x: restX, y: restY, length, cornerX, cornerY, startX, startY, side } = route(item.id, w, h)
    const edge = Math.ceil(length * 1.17)
    gl.setPixelRatio(Math.min(2.4, Math.max(devicePixelRatio, 1.65)))
    gl.setSize(edge, edge)
    document.body.appendChild(canvas)
    await new Promise<void>((resolve) => {
      let frame = 0
      const finish = () => {
        cancelAnimationFrame(frame)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      signal.addEventListener('abort', finish, { once: true })
      const start = performance.now()
      const budget = Math.min(1690, 1900 - (start - began))
      if (budget < 580) {
        finish()
        return
      }
      function draw(now: number) {
        const t = (now - start) * (quiet ? 1 : 1690 / budget)
        if (t >= (quiet ? 720 : 1690) || document.hidden) {
          finish()
          return
        }
        const up = quiet ? 1 : smooth(t / 458),
          away = quiet ? 0 : smooth((t - 1020) / 670)
        const {
          cx: x,
          cy: y,
          scale: shrink,
        } = arc(
          T.MathUtils.lerp(startX, restX, up),
          T.MathUtils.lerp(startY, restY, up),
          cornerX,
          cornerY,
          h,
          away,
          side,
        )
        const scale = (0.39 + 0.61 * up) * shrink
        canvas.style.transform = 'translate3d(' + (x - edge / 2) + 'px,' + (y - edge / 2) + 'px,0) scale(' + scale + ')'
        canvas.style.opacity = String(
          quiet
            ? smooth(t / 130) * (1 - smooth((t - 520) / 200))
            : smooth(t / 185) * (1 - smooth((away - 0.88) / 0.12)),
        )
        const sweep = quiet ? 0 : smooth(t / 1420) - 0.45
        object.rotation.set(
          -0.13 - 0.19 * (1 - up),
          0.18 + sweep * 0.61,
          slide ? 0.105 : sonde ? -0.13 + sweep * 0.26 : -0.115 + sweep * 0.38,
          'YXZ',
        )
        if (!quiet) turn(0.71 * Math.sin(t * 0.019))
        gl.render(scene, camera)
        frame = requestAnimationFrame(draw)
      }
      draw(start)
    })
  } finally {
    exhibit?.dispose()
    noise.dispose()
    renderer?.domElement.remove()
    renderer?.dispose()
    renderer?.forceContextLoss()
  }
}
