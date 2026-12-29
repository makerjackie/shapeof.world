/**
 * The liquid in one cup, seen from above.
 * WebGL fluid: Navier-Stokes "Stable Fluids" (Jos Stam) with vorticity confinement, masked to a round
 * cup. Milk is a passive dye; the spoon only pushes the liquid. Every cup has a square field of its own.
 */
type GL = WebGL2RenderingContext
type Uniforms = Record<string, WebGLUniformLocation | null>
type Program = { program: WebGLProgram; uniforms: Uniforms }

type FBO = {
  texture: WebGLTexture
  fbo: WebGLFramebuffer
  width: number
  height: number
  texelSizeX: number
  texelSizeY: number
  attach: (id: number) => number
}

type DoubleFBO = {
  width: number
  height: number
  texelSizeX: number
  texelSizeY: number
  read: FBO
  write: FBO
  swap: () => void
}

const SIM_RESOLUTION = 128
const DYE_RESOLUTION = 768
const PRESSURE_ITERATIONS = 20
const CURL = 20
/** milk fades very slowly: it is mixed, not removed */
const DYE_DISSIPATION = 0.05
/** Radius of the cup in its square field, 0..1 across. */
export const FIELD = 0.42
/** How hard a spoon that moves by one cup radius pushes, in texels per second. */
const PUSH = 1150
const MILK = [1.0, 0.9, 0.76] as const
const CREAM = [0.96, 0.74, 0.5] as const

export function openCanvas(canvas: HTMLCanvasElement) {
  const params = {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: false,
  }
  let gl = canvas.getContext('webgl2', params) as GL | null
  const isWebGL2 = !!gl
  if (!gl) {
    gl = (canvas.getContext('webgl', params) ||
      canvas.getContext('experimental-webgl', params)) as unknown as GL
  }
  if (!gl) return null

  let halfFloat: unknown = null
  let supportLinearFiltering = false

  if (isWebGL2) {
    gl.getExtension('EXT_color_buffer_float')
    supportLinearFiltering = !!gl.getExtension('OES_texture_float_linear')
  } else {
    halfFloat = gl.getExtension('OES_texture_half_float')
    supportLinearFiltering = !!gl.getExtension('OES_texture_half_float_linear')
  }

  gl.clearColor(0.0, 0.0, 0.0, 1.0)

  const halfFloatTexType = isWebGL2
    ? (gl as WebGL2RenderingContext).HALF_FLOAT
    : (halfFloat as { HALF_FLOAT_OES: number })?.HALF_FLOAT_OES ?? gl.UNSIGNED_BYTE

  let formatRGBA: { internalFormat: number; format: number }
  let formatRG: { internalFormat: number; format: number }
  let formatR: { internalFormat: number; format: number }

  if (isWebGL2) {
    const gl2 = gl as WebGL2RenderingContext
    formatRGBA = { internalFormat: gl2.RGBA16F, format: gl2.RGBA }
    formatRG = { internalFormat: gl2.RG16F, format: gl2.RG }
    formatR = { internalFormat: gl2.R16F, format: gl2.RED }
  } else {
    formatRGBA = { internalFormat: gl.RGBA, format: gl.RGBA }
    formatRG = { internalFormat: gl.RGBA, format: gl.RGBA }
    formatR = { internalFormat: gl.RGBA, format: gl.RGBA }
  }

  return {
    gl,
    ext: {
      formatRGBA,
      formatRG,
      formatR,
      halfFloatTexType,
      supportLinearFiltering,
    },
  }
}

export function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export function createProgram(gl: WebGL2RenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader): WebGLProgram | null {
  const program = gl.createProgram()
  if (!program) return null
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(program))
    return null
  }
  return program
}

export function getUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  const uniforms: Record<string, WebGLUniformLocation | null> = {}
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i)
    if (info) {
      uniforms[info.name] = gl.getUniformLocation(program, info.name)
    }
  }
  return uniforms
}

export const baseVertexShader = `
  precision highp float;
  attribute vec2 aPosition;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform vec2 texelSize;
  void main () {
    vUv = aPosition * 0.5 + 0.5;
    vL = vUv - vec2(texelSize.x, 0.0);
    vR = vUv + vec2(texelSize.x, 0.0);
    vT = vUv + vec2(0.0, texelSize.y);
    vB = vUv - vec2(0.0, texelSize.y);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`

const clearShader = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  uniform sampler2D uTexture;
  uniform float value;
  void main () {
    gl_FragColor = value * texture2D(uTexture, vUv);
  }
`

const splatShader = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uTarget;
  uniform float aspectRatio;
  uniform vec3 color;
  uniform vec2 point;
  uniform float radius;
  void main () {
    vec2 p = vUv - point.xy;
    p.x *= aspectRatio;
    vec3 splat = exp(-dot(p, p) / radius) * color;
    vec3 base = texture2D(uTarget, vUv).xyz;
    gl_FragColor = vec4(base + splat, 1.0);
  }
`

const advectionShader = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 texelSize;
  uniform vec2 dyeTexelSize;
  uniform float dt;
  uniform float dissipation;
  uniform vec3 cup;
  uniform float aspect;
  vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
    vec2 st = uv / tsize - 0.5;
    vec2 iuv = floor(st);
    vec2 fuv = fract(st);
    vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
    vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
    vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
    vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
    return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
  }
  void main () {
    vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
    vec4 result = bilerp(uSource, coord, dyeTexelSize);
    float decay = 1.0 + dissipation * dt;
    // Nothing flows outside the cup: the wall holds the water back.
    vec2 p = vUv - cup.xy;
    p.x *= aspect;
    float inside = 1.0 - smoothstep(cup.z * 0.975, cup.z, length(p));
    gl_FragColor = inside * result / decay;
  }
`

const swirlShader = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec3 cup;
  uniform float aspect;
  uniform float strength;
  uniform float scale;
  void main () {
    // The spoon drags the whole cup round with it (clockwise, seen from above).
    vec2 p = vUv - cup.xy;
    p.x *= aspect;
    // Spins fastest near the middle, slowest at the wall: that shear is what draws the spiral.
    float d = length(p) / cup.z;
    float profile = clamp(1.0 - d, 0.0, 1.0) * 1.7;
    vec2 v = texture2D(uVelocity, vUv).xy;
    v += strength * scale * profile * vec2(p.y, -p.x);
    gl_FragColor = vec4(v, 0.0, 1.0);
  }
`

const divergenceShader = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uVelocity;
  void main () {
    float L = texture2D(uVelocity, vL).x;
    float R = texture2D(uVelocity, vR).x;
    float T = texture2D(uVelocity, vT).y;
    float B = texture2D(uVelocity, vB).y;
    vec2 C = texture2D(uVelocity, vUv).xy;
    if (vL.x < 0.0) { L = -C.x; }
    if (vR.x > 1.0) { R = -C.x; }
    if (vT.y > 1.0) { T = -C.y; }
    if (vB.y < 0.0) { B = -C.y; }
    float div = 0.5 * (R - L + T - B);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`

const curlShader = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uVelocity;
  void main () {
    float L = texture2D(uVelocity, vL).y;
    float R = texture2D(uVelocity, vR).y;
    float T = texture2D(uVelocity, vT).x;
    float B = texture2D(uVelocity, vB).x;
    float vorticity = R - L - T + B;
    gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
  }
`

const vorticityShader = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform float curl;
  uniform float dt;
  void main () {
    float L = texture2D(uCurl, vL).x;
    float R = texture2D(uCurl, vR).x;
    float T = texture2D(uCurl, vT).x;
    float B = texture2D(uCurl, vB).x;
    float C = texture2D(uCurl, vUv).x;
    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= curl * C;
    force.y *= -1.0;
    vec2 velocity = texture2D(uVelocity, vUv).xy;
    velocity += force * dt;
    velocity = min(max(velocity, -1000.0), 1000.0);
    gl_FragColor = vec4(velocity, 0.0, 1.0);
  }
`

const pressureShader = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  void main () {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    float divergence = texture2D(uDivergence, vUv).x;
    float pressure = (L + R + B + T - divergence) * 0.25;
    gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
  }
`

const gradientSubtractShader = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;
  void main () {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    vec2 velocity = texture2D(uVelocity, vUv).xy;
    velocity.xy -= vec2(R - L, T - B);
    gl_FragColor = vec4(velocity, 0.0, 1.0);
  }
`

export type Kit = ReturnType<typeof makeKit> & object

/** Programs and the one rectangle that every cup draws with. Null when a shader does not compile. */
export function makeKit({ gl, ext }: NonNullable<ReturnType<typeof openCanvas>>) {
  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW)
  const order = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.enableVertexAttribArray(0)

  const vs = compileShader(gl, gl.VERTEX_SHADER, baseVertexShader)
  if (!vs) return null
  const make = (source: string): Program | null => {
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, source), program = fs && createProgram(gl, vs, fs)
    return program ? { program, uniforms: getUniforms(gl, program) } : null
  }
  const programs = {
    clear: make(clearShader), splat: make(splatShader), advection: make(advectionShader), swirl: make(swirlShader),
    divergence: make(divergenceShader), curl: make(curlShader), vorticity: make(vorticityShader),
    pressure: make(pressureShader), gradientSubtract: make(gradientSubtractShader),
  }
  if (Object.values(programs).some(program => !program)) return null

  function blit(target: FBO | null) {
    if (target) {
      gl.viewport(0, 0, target.width, target.height)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
    } else {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
  }

  function createFBO(w: number, h: number, internalFormat: number, format: number, type: number, param: number): FBO {
    gl.activeTexture(gl.TEXTURE0)
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null)

    const fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.viewport(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT)

    return {
      texture,
      fbo,
      width: w,
      height: h,
      texelSizeX: 1.0 / w,
      texelSizeY: 1.0 / h,
      attach(id: number) {
        gl.activeTexture(gl.TEXTURE0 + id)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        return id
      },
    }
  }

  function createDoubleFBO(w: number, h: number, internalFormat: number, format: number, type: number, param: number): DoubleFBO {
    let fbo1 = createFBO(w, h, internalFormat, format, type, param)
    let fbo2 = createFBO(w, h, internalFormat, format, type, param)
    return {
      width: w,
      height: h,
      texelSizeX: 1.0 / w,
      texelSizeY: 1.0 / h,
      get read() { return fbo1 },
      set read(v) { fbo1 = v },
      get write() { return fbo2 },
      set write(v) { fbo2 = v },
      swap() { const t = fbo1; fbo1 = fbo2; fbo2 = t },
    } as DoubleFBO
  }
  return { gl, ext, programs: programs as Record<keyof typeof programs, Program>, make, blit, createFBO, createDoubleFBO }
}

/** One cup. Positions are in cup radii from its middle, y pointing up. */
export function fillCup(kit: Kit, viscosity: number) {
  const { gl, ext, programs, blit, createFBO, createDoubleFBO } = kit
  const type = ext.halfFloatTexType, filtering = ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST
  const { formatRGBA: rgba, formatRG: rg, formatR: r } = ext
  const velocity = createDoubleFBO(SIM_RESOLUTION, SIM_RESOLUTION, rg.internalFormat, rg.format, type, filtering)
  const dye = createDoubleFBO(DYE_RESOLUTION, DYE_RESOLUTION, rgba.internalFormat, rgba.format, type, filtering)
  const divergence = createFBO(SIM_RESOLUTION, SIM_RESOLUTION, r.internalFormat, r.format, type, gl.NEAREST)
  const curl = createFBO(SIM_RESOLUTION, SIM_RESOLUTION, r.internalFormat, r.format, type, gl.NEAREST)
  const pressure = createDoubleFBO(SIM_RESOLUTION, SIM_RESOLUTION, r.internalFormat, r.format, type, gl.NEAREST)

  const use = ({ program, uniforms }: Program) => { gl.useProgram(program); return uniforms }

  /** add a gaussian blob to a field; the radius is in cup radii */
  function splat(target: DoubleFBO, x: number, y: number, value: readonly number[], radius: number) {
    const u = use(programs.splat), wide = radius * FIELD
    gl.uniform1i(u.uTarget, target.read.attach(0))
    gl.uniform1f(u.aspectRatio, 1)
    gl.uniform2f(u.point, 0.5 + x * FIELD, 0.5 + y * FIELD)
    gl.uniform3f(u.color, value[0], value[1], value[2])
    gl.uniform1f(u.radius, wide * wide)
    blit(target.write)
    target.swap()
  }

  function scale(target: DoubleFBO, value: number) {
    const u = use(programs.clear)
    gl.uniform1i(u.uTexture, target.read.attach(0))
    gl.uniform1f(u.value, value)
    blit(target.write)
    target.swap()
  }

  return {
    dye: (unit: number) => dye.read.attach(unit),
    flow: (unit: number) => velocity.read.attach(unit),
    /** A clean cup. */
    empty() { scale(dye, 0); scale(velocity, 0); scale(pressure, 0) },
    calm(rest: number) { scale(velocity, rest) },

    /** The spoon at (x, y) has moved by (dx, dy); it pushes the liquid and may leave a whisper of milk. */
    push(x: number, y: number, dx: number, dy: number, gain = 1, trail = 0) {
      splat(velocity, x, y, [dx * PUSH * gain, dy * PUSH * gain, 0], 0.085)
      if (trail > 0) splat(dye, x, y, MILK.map(c => c * trail), 0.068)
    },

    /** Pour a spoonful of milk. The same `seed` gives the same shape, so that two cups start alike. */
    pour(x: number, y: number, size = 1, seed = 1) {
      const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
      const base = 0.2 * size
      splat(dye, x, y, MILK.map(c => c * 0.9), base)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + random() * 0.8, off = base * (0.55 + random() * 0.5), k = 0.35 + random() * 0.25
        splat(dye, x + Math.cos(a) * off, y + Math.sin(a) * off, (i % 2 === 0 ? CREAM : MILK).map(c => c * k), base * (0.45 + random() * 0.25))
      }
    },

    /** Spin the whole cup a little faster (rad/s added this frame). */
    swirl(amount: number) {
      const u = use(programs.swirl)
      gl.uniform1i(u.uVelocity, velocity.read.attach(0))
      gl.uniform3f(u.cup, 0.5, 0.5, FIELD)
      gl.uniform1f(u.aspect, 1)
      gl.uniform1f(u.strength, amount)
      gl.uniform1f(u.scale, SIM_RESOLUTION)
      blit(velocity.write)
      velocity.swap()
    },

    step(dt: number) {
      const texel = velocity.texelSizeX
      let u = use(programs.curl)
      gl.uniform2f(u.texelSize, texel, texel)
      gl.uniform1i(u.uVelocity, velocity.read.attach(0))
      blit(curl)

      u = use(programs.vorticity)
      gl.uniform2f(u.texelSize, texel, texel)
      gl.uniform1i(u.uVelocity, velocity.read.attach(0))
      gl.uniform1i(u.uCurl, curl.attach(1))
      // Thick liquids smear out the finest swirls, so fewer get topped up.
      gl.uniform1f(u.curl, CURL * Math.max(0.12, 1 - viscosity * 0.45))
      gl.uniform1f(u.dt, dt)
      blit(velocity.write)
      velocity.swap()

      u = use(programs.divergence)
      gl.uniform2f(u.texelSize, texel, texel)
      gl.uniform1i(u.uVelocity, velocity.read.attach(0))
      blit(divergence)

      scale(pressure, 0.8)
      u = use(programs.pressure)
      gl.uniform2f(u.texelSize, texel, texel)
      gl.uniform1i(u.uDivergence, divergence.attach(0))
      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        gl.uniform1i(u.uPressure, pressure.read.attach(1))
        blit(pressure.write)
        pressure.swap()
      }

      u = use(programs.gradientSubtract)
      gl.uniform2f(u.texelSize, texel, texel)
      gl.uniform1i(u.uPressure, pressure.read.attach(0))
      gl.uniform1i(u.uVelocity, velocity.read.attach(1))
      blit(velocity.write)
      velocity.swap()

      u = use(programs.advection)
      gl.uniform3f(u.cup, 0.5, 0.5, FIELD)
      gl.uniform1f(u.aspect, 1)
      gl.uniform2f(u.texelSize, texel, texel)
      gl.uniform2f(u.dyeTexelSize, texel, texel)
      gl.uniform1i(u.uVelocity, velocity.read.attach(0))
      gl.uniform1i(u.uSource, velocity.read.attach(0))
      gl.uniform1f(u.dt, dt)
      gl.uniform1f(u.dissipation, viscosity)
      blit(velocity.write)
      velocity.swap()

      gl.uniform2f(u.dyeTexelSize, dye.texelSizeX, dye.texelSizeY)
      gl.uniform1i(u.uVelocity, velocity.read.attach(0))
      gl.uniform1i(u.uSource, dye.read.attach(1))
      gl.uniform1f(u.dissipation, DYE_DISSIPATION)
      blit(dye.write)
      dye.swap()
    },
  }
}
