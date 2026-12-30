import studio from './studio.glsl?raw'
import print from './paper.glsl?raw'
import optics from './optics.glsl?raw'
import atlas from './atlas.glsl?raw'
import drawFragment from './draw.glsl?raw'
import street from './art/street.webp?url'
import alcove from './art/alcove.webp?url'
import table from './art/table.webp?url'
import portrait from './art/portrait.webp?url'
import tools from './art/tools.webp?url'
import world from './art/world.webp?url'
import greenland from './art/greenland.bin?url'
import { AXLE, bladeAt, CENTRAL, COMPARE, GLOBE_RADIUS, globeView } from './atlas-model'
import { clamp, ease, GLASS, join, LENGTH, mix, outline, PERIOD, registerPhase, sheetShape, zoomPhase } from './complex-mapping-model'
import { coast, signature } from './marks'
import { parked, type Frame } from './motion'
import { SLIT_END } from './print-state'

const vert = `#version 300 es
void main() {
  vec2 p=vec2(gl_VertexID==1 ? 3. : -1., gl_VertexID==2 ? 3. : -1.);
  gl_Position=vec4(p,0.,1.);
}`

export function layout(width: number, height: number, flat: number) {
  const tall = width / height < .9, low = height <= 510
  const radius = tall
    ? Math.min(width * .428, height * (height <= 705 ? .218 : .231), Math.max(height * .18, (height * .435 - 104) / 1.33))
    : Math.min(width * .233, height * (low ? .316 : .346))
  const x = tall ? width * .5 : width * .654 - radius * .038 * flat
  const y = height * (tall ? (height <= 705 ? .565 : .556) : low ? .477 : .472)
  const angle = (tall ? .025 : .048) * (1 - flat * .61)
  return { x, y, radius, angle, tall }
}

/** A parked lens rests on the desk as the sheet moves. Once lifted it is
 * held in page coordinates. Hit-testing uses this same centre and shaft. */
export function lensPose(paper: Frame, { tall, angle }: ReturnType<typeof layout>) {
  const position = paper.lens ?? parked(tall)
  const lift = paper.lift ?? Number(!!paper.lens)
  const tilt = angle * lift, c = Math.cos(tilt), s = Math.sin(tilt)
  const x = position.re*c - position.im*s + (tall ? 0 : .038*paper.flat*(1 - lift))
  const y = position.re*s + position.im*c
  const shaft = mix(tall ? -2.764 : -2.63, tall ? -2.204 - position.re * .548 : -2.449, lift)
  const visibility = (1-paper.register) * (1-paper.scissors) * (tall ? lift : 1) * (1-paper.globe)
  return { x, y, lift, shaft, visibility }
}

function programFor(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!
  const code = [studio, optics, print, atlas, drawFragment].join('\n')
  for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, code]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  // Submit the entire program (including the fold and globe) before decoding
  // any images. Querying LINK_STATUS or uniforms here would wait for the GPU.
  gl.linkProgram(program)
  return program
}

/** The desk, paper, tools and globe share one orthographic camera and lamp. */
export function makeRenderer(canvas: HTMLCanvasElement, repaint: () => void, fail: (error: unknown) => void) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!context) throw new Error('WebGL 2 unavailable')
  const gl = context
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const program = programFor(gl)
  const uniforms: Record<string, WebGLUniformLocation | null> = {}
  const u = (key: string) => uniforms[key] ??= gl.getUniformLocation(program, key)
  const one = (key: string, x: number) => gl.uniform1f(u(key), x)
  const two = (key: string, x: number, y: number) => gl.uniform2f(u(key), x, y)
  const names = ['tableTop','street','alcove','fittings','relief','islandMask','autograph'] as const
  type Name = (typeof names)[number]
  type TextureSource = { image: ImageBitmap | HTMLImageElement | HTMLCanvasElement; tall?: boolean }
  const ready = new Set<Name>(), abort = new AbortController()
  const loading = new Set<string>()
  const pending = new Map<Name, TextureSource>()
  const textures = names.map((name, unit) => {
    const texture = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, name === 'relief' ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    // The desk is sampled only at level zero, even through the glass.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === 'tableTop' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR)
    return texture
  })
  let disposed = false, linked = false, desk: boolean | undefined, wantTall: boolean | undefined
  let cssW = 0, cssH = 0, dpr = 0, boardAspect = 1, maps = false
  const size = [2048,1740]

  function linkReady() {
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      repaint()
      return false
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(program)?.map(shader => gl.getShaderInfoLog(shader))
      fail(new Error(`Print shader: ${gl.getProgramInfoLog(program)} ${logs?.join(' ')}`))
      return false
    }
    gl.useProgram(program)
    one('period', PERIOD)
    one('stripLength', LENGTH)
    one('longitude0', CENTRAL)
    two('mounting', GLOBE_RADIUS, AXLE)
    gl.uniform3f(u('crop'), COMPARE.x, COMPARE.y, COMPARE.scale)
    gl.uniform4f(u('glass'), GLASS.radius, GLASS.halfThickness, GLASS.index, GLASS.height)
    one('magnifierSize', GLASS.size)
    linked = true
    return true
  }

  function discard(name: Name) {
    const image = pending.get(name)?.image
    if (image && 'close' in image) image.close()
    pending.delete(name)
  }
  function upload(name: Name, { image, tall }: TextureSource) {
    const index = names.indexOf(name)
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    // Until a sampler is needed it shares unit zero with the desk.
    gl.uniform1i(u(name), index)
    if (name === 'tableTop') {
      desk = tall
      boardAspect = image.width / image.height
    } else gl.generateMipmap(gl.TEXTURE_2D)
    if (name === 'street' || name === 'alcove') {
      size[index - 1] = image.width
      two('imageLod', Math.log2(size[0]) - .28, Math.log2(size[1] / .4) - .28)
    }
    ready.add(name)
  }
  async function decode(url: string) {
    // An HTMLImageElement can force a second, synchronous WebP decode in
    // texImage2D. Pass the decoded pixels through unchanged, including alpha.
    if (typeof createImageBitmap === 'function') {
      const response = await fetch(url, { signal: abort.signal })
      if (!response.ok) throw new Error('The print texture could not be loaded')
      return createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' })
    }
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return image
  }
  async function load(name: Name, url: string, tall?: boolean) {
    if (loading.has(url)) return
    loading.add(url)
    try {
      const image = await decode(url)
      if (disposed || (name === 'tableTop' && wantTall !== tall)) {
        if ('close' in image) image.close()
        return
      }
      pending.set(name, { image, tall })
      repaint()
    } catch (error) { if (!disposed) fail(error) }
    finally { loading.delete(url) }
  }
  function loadMaps() {
    if (maps) return
    maps = true
    void load('relief', world)
    void fetch(greenland, { signal: abort.signal }).then(response => {
      if (!response.ok) throw new Error('The coastline could not be loaded')
      return response.arrayBuffer()
    }).then(bytes => {
      if (!disposed) { pending.set('islandMask', { image: coast(bytes) }); repaint() }
    }).catch(error => { if (!disposed) fail(error) })
  }

  function canDraw(paper: Frame) {
    return linked && desk === wantTall && ready.has('tableTop') && ready.has('street') &&
      ready.has('alcove') && ready.has('fittings') && (!paper.signature || ready.has('autograph')) &&
      (!paper.globe || (ready.has('relief') && ready.has('islandMask')))
  }
  // Consume at most one decoded image per animation frame. Start the motion
  // clock only after its destination is available, including on direct links.
  function prepare(target: Frame) {
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (disposed || !width || !height || gl.isContextLost()) return false
    const tall = width / height < .9
    if (wantTall !== tall) {
      wantTall = tall
      discard('tableTop')
      if (desk !== tall) void load('tableTop', tall ? portrait : table, tall)
    }
    if (target.globe) loadMaps()
    if (target.signature && !ready.has('autograph') && !pending.has('autograph')) {
      pending.set('autograph', { image: signature() })
    }
    if (!linked && !linkReady()) return false
    if (pending.size) {
      const [name, source] = pending.entries().next().value!
      upload(name, source)
      discard(name)
      if (pending.size) repaint()
    }
    return canDraw(target)
  }

  function draw(paper: Frame, pressing = false, forCard = false) {
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (disposed || !width || !height || gl.isContextLost() || !canDraw(paper)) return false
    const screen = layout(width, height, paper.flat)
    const { angle, tall } = screen
    // MomentCard reserves the bottom of the 1080 × 918 picture for a fade.
    // Reframe in the shader so the whole sheet fits, even from a wide monitor.
    const w = forCard ? 1080 : width, h = forCard ? 918 : height
    const x = forCard ? (tall ? 540 : 581) : screen.x
    const y = forCard ? 403 : screen.y
    const radius = forCard ? 317 : screen.radius
    const pixelRatio = forCard ? 1 : Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2600000 / (w * h)))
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
    const { slope, contraction } = join(paper.turns)
    const phase = zoomPhase(paper.zoom, paper.rotate, slope), stop = registerPhase(slope)
    const reg = paper.register
    gl.uniform3f(u('view'), x * dpr, (h - y) * dpr, radius * dpr)
    two('travel', (w - x)/radius + 1.28, (h - y)/radius + 1.29)
    const offset = (width * .654 - screen.x) / screen.radius
    if (desk) {
      two('boardSize', 5.6 * boardAspect, 5.6)
      two('boardCentre', 0, .151)
      two('lightFrom', .673, .74)
    } else {
      two('boardSize', 5.6, 5.6 / boardAspect)
      two('boardCentre', -.744 + offset, 0)
      two('lightFrom', -.731, .682)
    }

    // Take the nearest copy of the lantern to the centre of the six repeats.
    two('phase', mix(phase.re, stop.re - LENGTH/2, reg), mix(phase.im, stop.im, reg))
    two('stamp', paper.stamp?.re ?? 2, paper.stamp?.im ?? 2)
    one('angle', angle)
    one('axis', tall ? Math.PI / 2 - .638 * paper.scissors : 0)
    one('slope', slope)
    one('scale', fit)
    one('mid', box.center)
    one('bend', curve)
    const halfAngle = curve * Math.PI
    gl.uniform4f(u('foldArc'), Math.exp(-curve * LENGTH), Math.cos(halfAngle), Math.sin(halfAngle), 1 / (fit * contraction))
    one('square', square)
    one('touch', pressing ? 1 : 0)
    one('plate', reg)
    one('locked', 1 - ease(Math.abs(paper.turns - 1) * 7))
    one('incision', paper.cut)
    one('snipping', paper.scissors)
    one('finishInk', paper.signature)
    one('globe', paper.globe)
    if (paper.globe) {
      two('island', paper.island.re, paper.island.im)
      one('focus', paper.focus)
      const cut = clamp(paper.peel / SLIT_END)
      const opening = clamp((paper.peel - SLIT_END) / (1 - SLIT_END))
      const view = globeView(cut, opening)
      const tool = bladeAt(cut, view)
      one('meridian', cut)
      one('opening', opening)
      one('viewLongitude', view.longitude)
      gl.uniform4f(u('bearing'), view.sinGap, view.cosGap, view.sinTilt, view.cosTilt)
      gl.uniform4f(u('blade'), tool.x, tool.y, tool.dx, tool.dy)
    }

    const { x: hx, y: hy, lift, visibility, shaft } = lensPose(paper, screen)
    gl.uniform4f(u('lens'), hx, hy, lift, visibility)
    two('handle', Math.cos(shaft), Math.sin(shaft))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }

  void load('street', street)
  void load('alcove', alcove)
  void load('fittings', tools)
  return {
    draw, prepare,
    capture(saved: Frame, visible: Frame) {
      if (!draw(saved, false, true)) return null
      try { return canvas.toDataURL('image/jpeg', .96) }
      finally { draw(visible) }
    },
    dispose() {
      if (disposed) return
      disposed = true
      abort.abort()
      for (const name of pending.keys()) discard(name)
      if (gl.isContextLost()) return
      for (const texture of textures) gl.deleteTexture(texture)
      gl.deleteProgram(program)
    },
  }
}
