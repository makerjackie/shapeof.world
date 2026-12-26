import fragment from './earth.glsl?raw'
import { DEG } from './sphere'
import { EYE, type Frame } from './view'
import { softwareSurface } from './software'

export type Pictures = (HTMLImageElement | null)[]
export type Surface = {
  draw(frame: Frame, scale: number): void
  load(pictures: Pictures): void
  dispose(): void
}

const vertex = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2. * corner - 1., 0., 1.);
}`

function globe(gl: WebGL2RenderingContext): Surface {
  const program = gl.createProgram()
  if (!program) throw Error('Missing graphics context')
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)
      if (!shader) throw Error('Shader unavailable')
      try {
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) || 'Shader')
        gl.attachShader(program, shader)
      } finally {
        gl.deleteShader(shader)
      }
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || 'Link')
  } catch (e) {
    gl.deleteProgram(program)
    throw e
  }
  gl.useProgram(program)
  const loc = (key: string) => gl.getUniformLocation(program, key)
  const size = loc('size'), centre = loc('centre'), radius = loc('radius'), east = loc('east')
  const north = loc('north'), front = loc('front'), origin = loc('origin'), flatMap = loc('flatMap')
  const active = new Float32Array(3)
  gl.uniform1f(loc('eye'), EYE)
  const maps = ['blueMarble', 'blackMarble', 'weather'].map((name, i) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    gl.uniform1i(loc(name), i)
    return texture
  })
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  return {
    load(pictures) {
      for (const [index, picture] of pictures.entries()) {
        if (!picture || active[index] || !maps[index]) continue
        gl.activeTexture(gl.TEXTURE0 + index)
        gl.bindTexture(gl.TEXTURE_2D, maps[index])
        let image: HTMLImageElement | HTMLCanvasElement = picture
        if (picture.width > max) {
          image = document.createElement('canvas')
          image.width = max; image.height = max / 2
          image.getContext('2d')?.drawImage(picture, 0, 0, image.width, image.height)
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
        if (gl.getError() === gl.NO_ERROR) active[index] = 1
      }
      gl.uniform3fv(loc('available'), active)
    },
    draw(view, scale) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.uniform2f(size, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.uniform2f(centre, view.cx * scale, view.cy * scale)
      gl.uniform1f(radius, view.radius * scale)
      gl.uniform3f(east, ...view.east)
      gl.uniform3f(north, ...view.up)
      gl.uniform3f(front, ...view.front)
      gl.uniform2f(origin, view.lon * DEG, view.lat * DEG)
      gl.uniform1i(flatMap, view.flat ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      for (const m of maps) gl.deleteTexture(m)
      gl.deleteProgram(program)
    },
  }
}

const urls = [
  '/assets/solar-system/earth-bmng-4k.webp',
  '/assets/solar-system/earth-night.webp',
  '/assets/earth-spin-orbit/clouds-nasa-2k.webp',
]

/** Keep the network and its controls alive when a globe texture fails, the
 * browser has no GPU, or the context is evicted while viewing another tab. */
export function earth(host: HTMLElement, invalidate: () => void) {
  const canvas = document.createElement('canvas')
  const fallback = document.createElement('canvas')
  const pictures: Pictures = [null, null, null]
  let painter: Surface, current: HTMLCanvasElement, done = false
  let gl: WebGL2RenderingContext | null = null
  let loaded = 0
  const attach = (surface: Surface, element: HTMLCanvasElement) => {
    painter?.dispose()
    current = element
    host.replaceChildren(element)
    painter = surface
    painter.load(pictures)
    host.dataset.surface = element === canvas ? 'globe' : 'software'
    invalidate()
  }
  const tryGl = () => {
    try {
      if (!gl) gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false })
      if (gl && !gl.isContextLost()) {
        attach(globe(gl), canvas)
        return
      }
    } catch { /* continue with the CPU projection */ }
    attach(softwareSurface(fallback), fallback)
  }
  const lost = (event: Event) => {
    event.preventDefault()
    attach(softwareSurface(fallback), fallback)
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', tryGl)
  tryGl()
  const requests = urls.map((url, index) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    const finish = () => {
      if (done) return
      if (image.naturalWidth) pictures[index] = image
      try { painter.load(pictures) } catch { attach(softwareSurface(fallback), fallback) }
      host.dataset.ready = String(++loaded)
      host.dataset.maps = String(pictures.filter(Boolean).length)
      invalidate()
    }
    image.onload = image.onerror = finish
    image.src = url
    return image
  })
  return {
    get canvas() { return current },
    get software() { return current === fallback },
    draw(view: Frame, scale: number) {
      const w = Math.round(view.width * scale), h = Math.round(view.height * scale)
      if (current.width !== w) current.width = w
      if (current.height !== h) current.height = h
      painter.draw(view, scale)
    },
    dispose() {
      done = true
      for (const request of requests) request.onload = request.onerror = null
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', tryGl)
      painter.dispose()
      current.remove()
    },
  }
}
