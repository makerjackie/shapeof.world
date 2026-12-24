/** For devices without WebGL 2: the same network and the same lesson, painted without the graphics card. */
import { Engine, kernel, type Files } from './engine'
import { Learner } from './learner'
import { WIDTH } from './net'
import { read, whole } from './pictures'

const WIDE = 118, HIGH = 140
export function flat(canvas: HTMLCanvasElement, files: Files, onDead: () => void) {
  const bytes = kernel(files), learner = new Learner(bytes), g = canvas.getContext('2d'); let engine: Engine | null = null, fresh = -1, closed = false
  canvas.width = WIDE; canvas.height = HIGH
  const again = () => { void whole('girl').then(c => { if (!closed) learner.begin({ width: WIDTH, picture: read(c), seed: 3, finest: 12 }) }).catch(onDead) }
  bytes.then(b => Engine.open(b)).then(e => { engine = e; e.begin(WIDTH, 1); again() }).catch(onDead)
  const timer = window.setInterval(() => {
    if (document.hidden) return; if (learner.failed) { window.clearInterval(timer); onDead(); return }
    learner.tick(0.2, 1, 120); const m = learner.moment; if (!engine || !m || !g || learner.fresh === fresh) return
    fresh = learner.fresh; engine.numbers.set(m.numbers); g.putImageData(new ImageData(new Uint8ClampedArray(engine.paint(WIDE, HIGH, WIDE / HIGH)), WIDE, HIGH), 0, 0)
  }, 200)
  return { again, dispose() { closed = true; window.clearInterval(timer); learner.dispose() } }
}
