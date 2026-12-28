import { Letterpress } from './print'
import { rgb, type Assembly, type Frame, type V } from './space'
import { haloFragment, haloVertex, orbFragment, orbVertex, pathFragment, pathVertex, solidFragment, solidVertex } from './shaders'

export interface Painter {
  update: (assembly: Assembly, picture: HTMLCanvasElement | null) => void
  paint: (frame: Frame, seconds: number) => void
  dispose: () => void
}

/** One chamfered prism shared by all plates, tokens, cells and contacts. */
function unitPrism() {
  const mesh: number[] = []
  function tri(a: V, b: V, c: V, n: V) { mesh.push(...a, ...n, ...b, ...n, ...c, ...n) }
  function quad(a: V, b: V, c: V, d: V, n: V) {
    tri(a, b, c, n)
    tri(a, c, d, n)
  }
  const k = .85
  const octagon = [[-k, -1], [k, -1], [1, -k], [1, k], [k, 1], [-k, 1], [-1, k], [-1, -k]]
  const point = (j: number, z: number, s = 1): V => [octagon[j % 8][0] * s, octagon[j % 8][1] * s, z]
  for (let i = 0; i < 8; i++) {
    const j = i + 1
    const a = (i - 2) * Math.PI / 4
    const nx = Math.cos(a), ny = Math.sin(a)
    quad(point(i, -.66), point(j, -.66), point(j, .66), point(i, .66), [nx, ny, 0])
    for (const side of [-1, 1]) {
      quad(point(i, .66 * side), point(j, .66 * side), point(j, side, .958), point(i, side, .958), [nx, ny, .96 * side])
      if (i >= 1 && i < 7) tri(point(0, side, .958), point(i, side, .958), point(j, side, .958), [0, 0, side])
    }
  }
  return mesh
}

const square = [0, -1, 1, -1, 1, 1, 0, -1, 1, 1, 0, 1]
const surfaces = { metal: 0, board: 1, foil: 2, enamel: 3, screen: 4 }

export function gpu(gl: WebGL2RenderingContext): Painter {
  const cleanups: Array<() => void> = []
  const press = new Letterpress()
  cleanups.push(() => press.dispose())
  function program(vertex: string, fragment: string) {
    const id = gl.createProgram()!
    cleanups.push(() => gl.deleteProgram(id))
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader)
        gl.deleteShader(shader)
        throw new Error('Scene material compilation failed. ' + log)
      }
      gl.attachShader(id, shader)
      gl.deleteShader(shader)
    }
    compile(gl.VERTEX_SHADER, vertex)
    compile(gl.FRAGMENT_SHADER, fragment)
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error('Scene program. ' + gl.getProgramInfoLog(id))
    return id
  }
  function batch(vs: string, fs: string, vertices: number[], unit: number[], record: number[]) {
    const id = program(vs, fs)
    const vao = gl.createVertexArray()!
    cleanups.push(() => gl.deleteVertexArray(vao))
    gl.bindVertexArray(vao)
    const alloc = (fields: number[], offset: number, divisor: number) => {
      const data = gl.createBuffer()!
      cleanups.push(() => gl.deleteBuffer(data))
      gl.bindBuffer(gl.ARRAY_BUFFER, data)
      let cursor = 0
      const stride = fields.reduce((x, y) => x + y)
      fields.forEach((size, i) => {
        const attr = offset + i
        gl.enableVertexAttribArray(attr)
        gl.vertexAttribPointer(attr, size, gl.FLOAT, false, stride * 4, cursor * 4)
        gl.vertexAttribDivisor(attr, divisor)
        cursor += size
      })
      return { data, stride }
    }
    const base = alloc(unit, 0, 0)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
    const count = vertices.length / base.stride
    const instances = alloc(record, unit.length, 1)
    gl.bindVertexArray(null)
    const loc = (key: string) => gl.getUniformLocation(id, key)
    const u = {
      right: loc('rightAxis'), up: loc('upAxis'), near: loc('nearAxis'), center: loc('center'),
      inv: loc('invViewport'), scale: loc('scale'), time: loc('time'),
      pivot: loc('pivot'), shift: loc('shift'), magnify: loc('magnify'), reveal: loc('reveal'),
    }
    let n = 0
    return {
      id,
      write: (values: number[]) => {
        n = values.length / instances.stride
        if (!n) return
        gl.bindBuffer(gl.ARRAY_BUFFER, instances.data)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.DYNAMIC_DRAW)
      },
      render: (frame: Frame, t: number) => {
        if (!n) return
        gl.useProgram(id)
        gl.bindVertexArray(vao)
        gl.uniform3fv(u.right, frame.right)
        gl.uniform3fv(u.up, frame.up)
        gl.uniform3fv(u.near, frame.near)
        gl.uniform2f(u.center, frame.x, frame.y)
        gl.uniform2f(u.inv, 1 / frame.width, 1 / frame.height)
        gl.uniform1f(u.scale, frame.scale)
        gl.uniform1f(u.time, t)
        gl.uniform3fv(u.pivot, frame.carry?.pivot ?? [0, 0, 0])
        gl.uniform3fv(u.shift, frame.carry?.shift ?? [0, 0, 0])
        gl.uniform1f(u.magnify, frame.carry?.magnification ?? 1)
        gl.uniform1f(u.reveal, frame.carry?.amount ?? 1)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, count, n)
      },
    }
  }
  function texture(index: number) {
    const tex = gl.createTexture()!
    cleanups.push(() => gl.deleteTexture(tex))
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    // A long engraved label is minified much more along the short axis.
    // Anisotropic filtering avoids smearing digits across neighbouring ones.
    if (index === 0) {
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
      if (aniso) {
        const limit = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1,Math.min(8,limit)))
      }
    }
    return (image?: HTMLCanvasElement | null) => {
      gl.activeTexture(gl.TEXTURE0 + index)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([48, 120, 140, 255]))
      gl.generateMipmap(gl.TEXTURE_2D)
    }
  }
  let remembered: HTMLCanvasElement | null = null
  const dispose = () => {
    remembered = null
    for (const free of cleanups.splice(0)) free()
  }
  try {
    const bodies = batch(solidVertex, solidFragment, unitPrism(), [3, 3], [3, 3, 3, 4, 4, 2])
    const fibers = batch(pathVertex, pathFragment, square, [2], [3, 3, 3, 4, 2])
    const spheres = batch(orbVertex, orbFragment, square, [2], [3, 3, 3, 4])
    const halos = batch(haloVertex, haloFragment, square, [2], [3, 3, 2])
    const lettering = texture(0), photo = texture(1)
    gl.useProgram(bodies.id)
    gl.uniform1i(gl.getUniformLocation(bodies.id, 'lettering'), 0)
    gl.uniform1i(gl.getUniformLocation(bodies.id, 'picture'), 1)
    photo()
    lettering()
    gl.clearColor(0, 0, 0, 0)
    gl.depthFunc(gl.LEQUAL)
    gl.enable(gl.DEPTH_TEST)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    return {
      update: ({ blocks, paths, lights }, picture) => {
        if (press.update(blocks)) lettering(press.canvas)
        if (remembered !== picture) { photo(picture); remembered = picture }
        const data: number[] = []
        const orbs: number[] = []
        for (const b of blocks) {
          if (b.surface === 'orb') {
            orbs.push(...b.at, ...rgb(b.color), ...rgb(b.ring ?? (b.hot ? 0xffce74 : 0)),
              .5 * b.size[0], b.energy ?? .6, b.phase ?? -1, b.hot ? 1 : 0)
            continue
          }
          const grid = b.photo?.grid
          const side = b.photo?.step === 0 ? 14 : 42
          const rect = b.photo?.uv ?? (b.mark ? press.rect(b) : [0, 0, 0, 0])
          data.push(...b.at, ...b.size, ...rgb(b.color), surfaces[b.surface ?? 'metal'], (b.hot ? 1 : 0) + (b.carry ? 2 : 0),
            b.phase ?? -1, b.photo ? 2 : b.mark ? 1 : 0, ...rect, grid ? grid.width / side : 0, grid ? grid.height / side : 0)
        }
        bodies.write(data)
        spheres.write(orbs)
        const segments: number[] = []
        for (const line of paths) {
          const n = line.points.length - 1
          const [start, end] = line.interval ?? [0, 1]
          for (let i = 0; i < n; i++) {
            segments.push(...line.points[i], ...line.points[i + 1], ...rgb(line.color),
              start + (end - start) * i / n, start + (end - start) * (i + 1) / n,
              line.width, line.moving ? line.phase ?? 0 : -1, line.opacity ?? 1, line.pick?.[0] === 'edge' || line.pick?.[0] === 'module' ? 1 : 0)
          }
        }
        fibers.write(segments)
        const soft: number[] = []
        for (const spot of lights) soft.push(...spot.at, ...rgb(spot.color), spot.size, spot.strength)
        halos.write(soft)
      },
      paint: (frame, seconds) => {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        gl.enable(gl.BLEND)
        gl.depthMask(false)
        halos.render(frame, seconds)
        gl.depthMask(true)
        gl.disable(gl.BLEND)
        bodies.render(frame, seconds)
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        spheres.render(frame, seconds)
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
        fibers.render(frame, seconds)
        gl.depthMask(true)
        gl.bindVertexArray(null)
      },
      dispose,
    }
  } catch (e) {
    dispose()
    throw e
  }
}
