import { buildCamp } from './camp'
import { buildHearth, FLOATS_PER_VERTEX, randomFrom } from './hearth'
import { NEW_LOG } from './layout'
import { screenVert, surfaceFrag, surfaceVert } from './materials'
import { finishFrag, particleFrag, particleVert, volumeFrag } from './plume'
import { forest } from './forest'
import { textureData } from './measurement'
import { CrossSection } from './section'
import type { SurfaceConstructor } from './render'

/** Room for this many drops beside the sparks. */
export const WATER_DROPS = 900
type GL = WebGL2RenderingContext
type Uniforms = Record<string, WebGLUniformLocation | null>

function createPass(gl: GL, vs: string, fs: string) {
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader)
      gl.deleteShader(shader)
      gl.deleteProgram(program)
      throw new Error(info ?? 'Cannot compile the fire material')
    }
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(info ?? 'Cannot link the fire material')
  }
  gl.useProgram(program)
  const uniform: Uniforms = {}
  const samplers = ['noiseTex', 'smokeTex', 'depthTex', 'surfaceTex', 'volumeTex', 'mapTex', 'grove']
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i)!
    uniform[name] = gl.getUniformLocation(program, name)
    if (samplers.includes(name)) gl.uniform1i(uniform[name], samplers.indexOf(name))
  }
  return { program, uniform }
}

/** RGBA8 throughout. No floating-point colour, debug or vendor-specific
 * extensions required. Render the opaque hearth before accumulating the gas,
 * so a log hides the portion of the flame that lies behind it. */
export const createGL: SurfaceConstructor = (canvas, grid) => {
  const gl = canvas.getContext('webgl2', {
    alpha: false, depth: false, stencil: false, antialias: false,
    powerPreference: 'default', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: true,
  })
  if (!gl) throw new Error('WebGL2 unavailable')
  const passes = [] as ReturnType<typeof createPass>[]
  const textures: WebGLTexture[] = [], arrays: WebGLVertexArrayObject[] = []
  const buffers: WebGLBuffer[] = [], targets: WebGLFramebuffer[] = []
  function dispose() {
    if (!gl || gl.isContextLost()) return
    gl.useProgram(null)
    gl.bindVertexArray(null)
    for (const p of passes) gl.deleteProgram(p.program)
    for (const t of textures) gl.deleteTexture(t)
    for (const a of arrays) gl.deleteVertexArray(a)
    for (const b of buffers) gl.deleteBuffer(b)
    for (const f of targets) gl.deleteFramebuffer(f)
  }
  try {
    const pass = (a: string, b: string) => {
      const p = createPass(gl, a, b)
      passes.push(p)
      return p
    }
    const terrain = pass(surfaceVert, surfaceFrag)
    const flame = pass(screenVert, volumeFrag)
    const present = pass(screenVert, finishFrag)
    const flecks = pass(particleVert, particleFrag)
    const T2 = gl.TEXTURE_2D, T3 = gl.TEXTURE_3D
    const texture = (unit: number, target: number, repeat = false, filter: number = gl.LINEAR) => {
      const t = gl.createTexture()!
      textures.push(t)
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(target,t)
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      if (target === T3) gl.texParameteri(target, gl.TEXTURE_WRAP_R, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR)
      return t
    }
    const noise = new Uint8Array(48 ** 3 * 4)
    const random = randomFrom(1234)
    for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(random() * 256)
    texture(0,T3,true,gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage3D(T3,0,gl.RGBA8,48,48,48,0,gl.RGBA,gl.UNSIGNED_BYTE,noise)
    gl.generateMipmap(T3)
    texture(1,T3)
    gl.texImage3D(T3,0,gl.RGBA8,grid.n,grid.h,grid.n,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    const pixels = new Uint8Array(grid.length * 4)
    const depth = texture(2,T2,false,gl.NEAREST)
    const ground = texture(3,T2)
    const cloud = texture(4,T2,false,gl.LINEAR_MIPMAP_LINEAR)
    texture(5,T2)
    gl.texImage2D(T2,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    texture(6,T2,false,gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(T2,gl.TEXTURE_WRAP_S,gl.REPEAT)
    gl.texImage2D(T2,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,forest())
    gl.generateMipmap(T2)
    const target = (color: WebGLTexture, d?: WebGLTexture) => {
      const f = gl.createFramebuffer()!
      targets.push(f)
      gl.bindFramebuffer(gl.FRAMEBUFFER,f)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T2,color,0)
      if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,T2,d,0)
      return f
    }
    const surface = target(ground,depth)
    const volume = target(cloud)
    const geometry = (sizes: number[], stride: number, data: Float32Array<ArrayBufferLike>, dynamic = false) => {
      const vao = gl.createVertexArray()!
      arrays.push(vao)
      gl.bindVertexArray(vao)
      const vbo = gl.createBuffer()!
      buffers.push(vbo)
      gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
      gl.bufferData(gl.ARRAY_BUFFER,data,dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
      let offset = 0
      sizes.forEach((size, i) => {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset*4)
        offset += size
      })
      return { vao, vbo }
    }
    const solids = [buildHearth(grid.hearth), buildCamp()].map(({ vertices, indices }) => {
      const { vao } = geometry([3,3,3,3],FLOATS_PER_VERTEX,vertices)
      const ebo = gl.createBuffer()!
      buffers.push(ebo)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
      return { vao, count: indices.length }
    })
    const hub = NEW_LOG.a.map((v, i) => (v + NEW_LOG.b[i]) / 2)
    const along = NEW_LOG.b.map((v, i) => v - NEW_LOG.a[i]), flat = Math.hypot(along[0], along[2])
    const axis = [along[2] / flat, 0, -along[0] / flat]
    const sparkBuffer = new Float32Array((160 + WATER_DROPS)*8)
    const sparks = geometry([3,3,2],8,sparkBuffer,true)
    gl.bindVertexArray(null)
    let width = 0, height = 0, w = 0, h = 0
    const activate = (unit: number) => gl.activeTexture(gl.TEXTURE0 + unit)
    const resize = () => {
      if (width === canvas.width && height === canvas.height) return
      width = canvas.width
      height = canvas.height
      const scale = Math.min(.82,Math.sqrt((grid.n > 30 ? 840000 : 465000)/(width*height)))
      w = Math.max(16,Math.round(width*scale))
      h = Math.max(16,Math.round(height*scale))
      activate(2)
      gl.texImage2D(T2,0,gl.DEPTH_COMPONENT24,width,height,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
      activate(3)
      gl.texImage2D(T2,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      activate(4)
      gl.texImage2D(T2,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      for (const f of targets) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,f)
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Unsupported fire attachment')
      }
    }
    const section = new CrossSection()
    let timestamp = -1
    let key = '', lastGround = -1, lastLook = ''
    return {
      draw(frame, { camera, slice, blue, light, embers, drift, look }) {
        resize()
        if (frame.time !== timestamp) {
          activate(1)
          gl.texSubImage3D(T3,0,0,0,0,grid.n,grid.h,grid.n,gl.RGBA,gl.UNSIGNED_BYTE,textureData(grid,frame.field,pixels))
          timestamp = frame.time
        }
        if (slice.enabled && section.paint(grid,frame.field,frame.time,slice)) {
          activate(5)
          gl.texImage2D(T2,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,section.map)
        }
        const basis = [...camera.right, ...camera.up, ...camera.fwd]
        const use = ({ program, uniform: u }: ReturnType<typeof createPass>) => {
          gl.useProgram(program)
          gl.uniform3fv(u.eye ?? null,camera.pos)
          gl.uniformMatrix3fv(u.basis ?? null,false,basis)
          gl.uniform1f(u.aspect ?? null,width/height)
          gl.uniform1f(u.halfFov ?? null,Math.tan(camera.fovY/2))
          if (u.screen) gl.uniform2f(u.screen,width,height)
          if (u.clock) gl.uniform1f(u.clock,frame.time)
          if (u.fire) gl.uniform1f(u.fire,light)
          if (u.afterglow) gl.uniform1f(u.afterglow,embers)
          if (u.section) gl.uniform4f(u.section,+slice.enabled,+slice.horizontal,slice.offset,slice.opacity)
          if (u.cut) gl.uniform1f(u.cut,+(slice.enabled && slice.cut))
          if (u.night) gl.uniform1f(u.night,look.night)
          if (u.gust) gl.uniform1f(u.gust,look.gust)
          if (u.wet) gl.uniform1f(u.wet,look.wet)
          return u
        }
        const viewKey = [width,height,...camera.pos,...camera.fwd,camera.fovY,slice.enabled,slice.cut,slice.horizontal,slice.offset].join('/')
        const lookKey = [...look.log,look.lid,look.night].join('/')
        if (viewKey !== key || lookKey !== lastLook || frame.time - lastGround >= .045) {
          key = viewKey
          lastLook = lookKey
          lastGround = frame.time
          gl.bindFramebuffer(gl.FRAMEBUFFER,surface)
          gl.viewport(0,0,width,height)
          gl.enable(gl.DEPTH_TEST)
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
          const s = use(terrain)
          gl.uniform4fv(s.logPose,look.log)
          gl.uniform3fv(s.logHub,hub)
          gl.uniform3fv(s.logAxis,axis)
          gl.uniform1f(s.lidY,look.lid)
          gl.uniform1f(s.charred,look.charred)
          for (const { vao, count } of solids) {
            gl.bindVertexArray(vao)
            gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0)
          }
          gl.bindVertexArray(null)
          gl.disable(gl.DEPTH_TEST)
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,volume)
        gl.viewport(0,0,w,h)
        const u = use(flame)
        gl.uniform1f(u.stepLength,grid.n > 30 ? .013 : .018)
        gl.uniform1f(u.blue,blue ? 2 : .05+(1-look.soot)*1.15)
        gl.uniform1f(u.shine,look.soot)
        gl.uniform1f(u.steam,look.steam)
        gl.uniform3fv(u.advection,drift)
        gl.drawArrays(gl.TRIANGLES,0,3)
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        activate(4)
        gl.generateMipmap(T2)
        gl.viewport(0,0,width,height)
        gl.uniform2f(use(present).volumeTexel,1/w,1/h)
        gl.drawArrays(gl.TRIANGLES,0,3)
        const drops = Math.min(WATER_DROPS,look.water.length/6)
        if (frame.sparks.length || drops) {
          let i = 0
          for (const s of frame.sparks) {
            sparkBuffer[i++] = s.x; sparkBuffer[i++] = s.y; sparkBuffer[i++] = s.z
            sparkBuffer[i++] = s.u; sparkBuffer[i++] = s.v; sparkBuffer[i++] = s.w
            sparkBuffer[i++] = s.temperature; sparkBuffer[i++] = s.diameter
          }
          for (let j = 0; j < drops*6; j += 6) {
            sparkBuffer.set(look.water.subarray(j,j+6),i)
            sparkBuffer[i+6] = -1; sparkBuffer[i+7] = 3.2 + j%5
            i += 8
          }
          gl.bindBuffer(gl.ARRAY_BUFFER,sparks.vbo)
          gl.bufferSubData(gl.ARRAY_BUFFER,0,sparkBuffer,0,i)
          gl.bindVertexArray(sparks.vao)
          use(flecks)
          gl.enable(gl.BLEND)
          gl.blendFunc(gl.ONE,gl.ONE)
          gl.drawArrays(gl.POINTS,0,frame.sparks.length + drops)
          gl.disable(gl.BLEND)
          gl.bindVertexArray(null)
        }
      },
      dispose,
    }
  } catch(error) {
    dispose()
    throw error
  }
}
