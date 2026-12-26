import type { Grid } from './grid'
import type { Surface } from './render'
import { createCanvas } from './canvas'
import { createGL } from './gl'

/** Loss of the presentation context must not lose the experiment. Keep
 * the pointer target in place and draw exactly the same frame in software
 * until the driver restores WebGL. */
export function presentOn(canvas: HTMLCanvasElement, grid: Grid, forceCanvas: boolean,
  signal: AbortSignal, redraw: () => void) {
  let sheet: HTMLCanvasElement | null = null
  let surface: Surface | undefined
  let canvasOnly = false
  const switchToCanvas = () => {
    surface?.dispose()
    surface = undefined
    if (!sheet && !canvas.getContext('2d')) {
      sheet = document.createElement('canvas')
      sheet.className = 'cf-canvas cf-software-surface'
      sheet.style.pointerEvents = 'none'
      sheet.setAttribute('aria-hidden', 'true')
      canvas.insertAdjacentElement('afterend', sheet)
      canvas.style.opacity = '0'
    }
    surface = createCanvas(sheet ?? canvas,grid)
    canvas.dataset.renderer = 'canvas'
    canvasOnly = true
    redraw()
  }
  const switchToGL = () => {
    try {
      const restored = createGL(canvas,grid)
      surface?.dispose()
      surface = restored
      sheet?.remove()
      sheet = null
      canvas.style.removeProperty('opacity')
      canvas.dataset.renderer = 'webgl2'
      canvasOnly = false
      redraw()
    } catch {
      if (!canvasOnly) switchToCanvas()
    }
  }
  if (forceCanvas) switchToCanvas()
  else {
    switchToGL()
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      if (!canvasOnly) switchToCanvas()
    }, { signal })
    canvas.addEventListener('webglcontextrestored', switchToGL, { signal })
  }
  return {
    draw: ((frame, view) => {
      if (sheet) {
        if (sheet.width !== canvas.width) sheet.width = canvas.width
        if (sheet.height !== canvas.height) sheet.height = canvas.height
      }
      surface?.draw(frame,view)
    }) satisfies Surface['draw'],
    dispose() {
      surface?.dispose()
      sheet?.remove()
      canvas.style.removeProperty('opacity')
      delete canvas.dataset.renderer
    },
  }
}
