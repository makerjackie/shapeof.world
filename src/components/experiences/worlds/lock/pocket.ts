import * as T from 'three'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { keyBody, type Rig } from './fixtures'
import { clamp, CUTS, ease } from './model'

/** One more pass on the bench's existing canvas. No controls, hit areas
 * or route changes. The physical cylinder can keep moving underneath. */
export function pocket(gl: T.WebGLRenderer, rig: Rig, present: () => void) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 210)
  camera.position.z = 100
  const metal = new T.ShaderMaterial({
    vertexShader: rig.metal.vertexShader,
    fragmentShader: rig.metal.fragmentShader,
    uniforms: {
      ...rig.metal.uniforms,
      uStudy: { value: 1 },
      uStage: { value: 0 },
      // This key is in front of both the lock and the shadow of its pins.
      uLamp: { value: new T.Matrix4().makeTranslation(0, 100, 0) },
    },
  })
  const { body } = keyBody({ ...rig, metal }, scene, CUTS, true)
  const start = performance.now(),
    quiet = worldPrefersReducedMotion()
  const lift = (t: number) => ease(clamp(t))
  const canvas = gl.domElement
  const bench = canvas.closest<HTMLElement>('.lock-bench')
  let frame = 0,
    finished = false
  function dispose() {
    if (finished) return
    finished = true
    cancelAnimationFrame(frame)
    body.traverse(o => {
      if (o instanceof T.Mesh) o.geometry.dispose()
    })
    metal.dispose()
  }
  function fly(now: number) {
    const t = now - start
    present()
    if (t >= (quiet ? 720 : 1740) || bench?.dataset.view !== 'line') {
      dispose()
      return
    }
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) {
      dispose()
      return
    }
    const title = bench.parentElement?.querySelector('.wk-title')?.getBoundingClientRect()
    const edge = canvas.getBoundingClientRect()
    // Find room below the caption on a narrow screen and beside it on
    // a wide one. The key clears the text before curving up to the corner.
    const tall = title ? title.right - edge.left > w * 0.67 : h > w
    const a = quiet ? 1 : lift(t / 558),
      b = quiet ? 0 : lift((t - 1060) / 680)
    const length = Math.min(tall ? w * 0.36 : w * 0.185, h * 0.304)
    const span = length * (0.06 + 0.94 * a) * (1 - 0.995 * b) ** (tall ? 1.23 : 1)
    const right = (title?.right ?? 0) - edge.left
    const bottom = (title?.bottom ?? 0) - edge.top
    const restX = tall ? w * 0.568 : Math.max(w * 0.392, right + length * 0.54 + 9)
    const restY = tall ? Math.max(h * 0.286, bottom + length * 0.3 + 8) : h * 0.435
    let x = T.MathUtils.lerp(w * (tall ? 0.526 : 0.343), restX, a)
    let y = T.MathUtils.lerp(h * (tall ? 0.418 : 0.642), restY, a)
    x = T.MathUtils.lerp(x, w * 0.998, tall ? 1 - (1 - b) ** 2.55 : b)
    y = T.MathUtils.lerp(y, h * (tall ? 0.09 : 0.107), tall ? b ** 4 : b * b)
    const mm = 52.55 / span
    camera.left = -x * mm
    camera.right = (w - x) * mm
    camera.top = y * mm + 10
    camera.bottom = (y - h) * mm + 10
    camera.updateProjectionMatrix()
    body.position.y = 10
    body.rotation.set(-0.71 + 0.52 * a + 0.124 * b, -0.61 + 0.72 * a + 0.29 * b, 0.047 + 0.142 * a + 0.53 * b)
    gl.autoClear = false
    gl.clearDepth()
    gl.render(scene, camera)
    gl.autoClear = true
    frame = requestAnimationFrame(fly)
  }
  frame = requestAnimationFrame(fly)
  return dispose
}
