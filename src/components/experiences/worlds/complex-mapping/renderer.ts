import stock from './paper.glsl?raw'
import street from './art/street.webp?url'
import alcove from './art/alcove.webp?url'
import table from './art/table.webp?url'
import portrait from './art/portrait.webp?url'
import { join, LENGTH, outline, PERIOD, sheetShape, zoomPhase, type Complex } from './complex-mapping-model'

export type Paper = {
  flat: number
  turns: number
  zoom: number
  rotate: number
  mount: number
  stamp?: Complex
  pressing: boolean
}

const vert = `#version 300 es
void main() {
  vec2 p=vec2(gl_VertexID==1 ? 3. : -1., gl_VertexID==2 ? 3. : -1.);
  gl_Position=vec4(p,0.,1.);
}`

export function layout(width: number, height: number, flat: number) {
  const tall = width / height < .9, low = height <= 510
  const radius = tall
    ? Math.min(width * .428, height * (height <= 705 ? .218 : .231))
    : Math.min(width * .233, height * (low ? .316 : .346))
  const x = tall ? width * .5 : width * .654 - radius * .038 * flat
  const y = height * (tall ? (height <= 705 ? .565 : .556) : low ? .477 : .472)
  const angle = (tall ? .025 : .048) * (1 - flat * .61)
  return { x, y, radius, angle, tall }
}

function programFor(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!
  for (const [type, code] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, stock]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program)?.map(shader => gl.getShaderInfoLog(shader))
    throw new Error(`Print shader: ${gl.getProgramInfoLog(program)} ${logs?.join(' ')}`)
  }
  gl.useProgram(program)
  return program
}

/** One fullscreen triangle, three static photographs of the sets (only one desk crop). */
export function makeRenderer(canvas: HTMLCanvasElement, repaint: () => void, fail: (error: unknown) => void) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!context) throw new Error('WebGL 2 unavailable')
  const gl = context
  const program = programFor(gl)
  const uniforms: Record<string, WebGLUniformLocation | null> = {}
  const u = (key: string) => uniforms[key] ??= gl.getUniformLocation(program, key)
  const one = (key: string, x: number) => gl.uniform1f(u(key), x)
  const two = (key: string, x: number, y: number) => gl.uniform2f(u(key), x, y)
  const textures: WebGLTexture[] = []
  const ready = new Set<number>()
  let disposed = false, desk: boolean | undefined, wantTall: boolean | undefined
  let cssW = 0, cssH = 0, dpr = 0, boardAspect = 1

  function load(index: number, name: string, url: string, tall?: boolean) {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    image.decode().then(() => {
      if (disposed || (index === 0 && wantTall !== tall)) return
      const texture = textures[index] ??= gl.createTexture()!
      gl.activeTexture(gl.TEXTURE0 + index)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.uniform1i(u(name), index)
      ready.add(index)
      if (index === 0) {
        desk = tall
        boardAspect = image.naturalWidth / image.naturalHeight
      }
      repaint()
    }).catch(error => { if (!disposed) fail(error) })
  }

  function draw(paper: Paper) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (disposed || !w || !h) return false
    const { x, y, radius, angle, tall } = layout(w, h, paper.flat)
    if (wantTall !== tall) {
      wantTall = tall
      if (desk !== tall) load(0, 'tableTop', tall ? portrait : table, tall)
    }
    if (ready.size < 3 || gl.isContextLost()) return false
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2600000 / (w * h)))
    if (w !== cssW || h !== cssH || pixelRatio !== dpr) {
      cssW = w
      cssH = h
      dpr = pixelRatio
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    const { curve, square } = sheetShape(paper.flat, paper.mount)
    const box = outline(curve)
    const fit = Math.min((tall ? 2.082 : 2.102) / box.width, 2 / box.height)
    const { slope } = join(paper.turns)
    const phase = zoomPhase(paper.zoom, paper.rotate, slope)
    gl.uniform3f(u('view'), x * dpr, (h - y) * dpr, radius * dpr)
    if (desk) {
      two('boardSize', 5.6 * boardAspect, 5.6)
      two('boardCentre', 0, .151)
      two('lightFrom', .673, .74)
    } else {
      two('boardSize', 5.6, 5.6 / boardAspect)
      two('boardCentre', -.744 + (w * .654 - x) / radius, 0)
      two('lightFrom', -.731, .682)
    }
    two('phase', phase.re, phase.im)
    two('stamp', paper.stamp?.re ?? 2, paper.stamp?.im ?? 2)
    one('angle', angle)
    one('axis', tall ? Math.PI / 2 : 0)
    one('period', PERIOD)
    one('stripLength', LENGTH)
    one('slope', slope)
    one('scale', fit)
    one('mid', box.center)
    one('bend', curve)
    one('square', square)
    one('touch', paper.pressing ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }

  load(1, 'street', street)
  load(2, 'alcove', alcove)
  return {
    draw,
    dispose() {
      disposed = true
      for (const texture of textures) gl.deleteTexture(texture)
      gl.deleteProgram(program)
    },
  }
}
