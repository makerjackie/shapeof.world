/**
 * One raindrop as through a macro lens, on the graphics chip. The meadow behind it is this world's own weather, far out
 * of focus, and the drop turns it upside down the way a ball of water does. The light comes as strands from `light.ts`.
 * They are added up in a picture of their own with room for very bright values, and that picture glows into the water.
 */
import { STRAND } from './light'
import { lightWay, type Place } from './place'
import { strain } from '~/lib/frame-pace'

const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`

const STRAND_VERTEX = `#version 300 es
precision highp float;
in vec4 aLine;
in vec4 aSpan;
in vec4 aInk;
in float aWide;
uniform vec2 uRes, uCentre, uWay;
uniform float uRadius;
out vec3 vInk;
out vec3 vAt;
void main() {
  float t = float(gl_VertexID & 1), side = float(gl_VertexID >> 1) * 2. - 1.;
  vec2 along = normalize(aLine.zw - aLine.xy), across = vec2(-along.y, along.x);
  float wide = mix(aInk.w, aWide, t), least = .75 / uRadius, drawn = max(wide, least);
  vec2 p = mix(aLine.xy, aLine.zw, t) + across * side * drawn * 2.6;
  vec2 q = uCentre + uRadius * (p.x * uWay + p.y * vec2(uWay.y, -uWay.x));
  vInk = aInk.rgb * (wide / drawn);
  vAt = vec3(side * 2.6, mix(aSpan.x, aSpan.y, t), mix(aSpan.z, aSpan.w, t));
  gl_Position = vec4(q / uRes * 2. - 1., 0., 1.);
}`

const STRAND_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vInk;
in vec3 vAt;
uniform float uFront, uGain;
out vec4 frag;
void main() {
  float behind = uFront - vAt.y;
  float there = smoothstep(0., .22, behind) * (1. + 1.6 * exp(-pow((behind - .2) / .13, 2.)));
  frag = vec4(vInk * vAt.z * exp(-.5 * vAt.x * vAt.x) * there * uGain, 0.);
}`

const SCENE = `#version 300 es
precision highp float;
uniform vec2 uRes, uCentre, uWay;
uniform float uRadius, uVeil, uTime, uGain;
uniform sampler2D uField, uLight;
out vec4 frag;

float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 field(vec2 uv, float lod) { uv = 1. - abs(1. - mod(uv, 2.)); vec3 c = textureLod(uField, uv, lod).rgb; return c * c; }
vec3 soft(vec2 uv, float lod) {
  vec2 o = exp2(lod) / vec2(textureSize(uField, 0)) * .8;
  return (field(uv, lod) * 2. + field(uv + o, lod) + field(uv - o, lod) + field(uv + vec2(o.x, -o.y), lod) + field(uv + vec2(-o.x, o.y), lod)) / 6.;
}
vec3 light(vec2 uv, float lod) { return max(textureLod(uLight, uv, lod).rgb, 0.) / uGain; }
vec3 glow(vec2 uv, float lod) {
  vec2 o = exp2(lod) / vec2(textureSize(uLight, 0)) * .75;
  return (light(uv, lod) * 2. + light(uv + vec2(o.x, 0.), lod) + light(uv - vec2(o.x, 0.), lod) + light(uv + vec2(0., o.y), lod) + light(uv - vec2(0., o.y), lod)) / 6.;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes, tall = vec2(uRes.x / uRes.y, 1.), q = (gl_FragCoord.xy - uCentre) / uRadius;
  vec3 warm = vec3(1., .8, .52);

  /* the wet meadow, far behind the lens */
  vec3 c = soft(vec2(.5) + (uv - .5) * .92, 5.2);
  float low = dot(c, vec3(.3, .5, .2));
  c = mix(vec3(low), c, 1.08) * vec3(.84, .90, .84);
  c *= .47 - .22 * smoothstep(.2, 1.1, length((uv - vec2(.56, .55)) * vec2(1.1, 1.)));
  c += warm * .15 * exp(-dot((uv - vec2(1.05, .86)) * vec2(1.3, 1.6), (uv - vec2(1.05, .86)) * vec2(1.3, 1.6)) * 2.2);
  /* other drops on their way down, out of focus */
  /* none of them behind the words */
  float words = uRes.x > uRes.y ? smoothstep(.32, .40, uv.x) : 1. - smoothstep(.66, .74, uv.y);
  words = uRes.x > uRes.y ? max(words, 1. - smoothstep(.58, .68, uv.y)) : words;
  for (int i = 0; i < 13; i++) {
    float f = float(i) + 3., near = hash(f * 1.7);
    vec2 at = vec2(hash(f) * 1.08 - .04, fract(hash(f * 2.3) - uTime * (.006 + .016 * near)) * 1.36 - .18);
    float size = .012 + .058 * near * near, d = length((uv - at) * tall) / size;
    if (d > 1.) continue;
    float disc = 1. - smoothstep(.93, 1., d), ring = smoothstep(.6, .96, d) * disc;
    vec3 tint = soft(vec2(at.x, 1. - at.y), 4.6) * 1.25 + warm * .035;
    c += tint * (disc * .22 + ring * .42) * (.4 + .6 * hash(f * 5.1)) * words;
  }

  vec3 beam = light(uv, 0.);
  vec3 halo = glow(uv, 2.6) * .3 + glow(uv, 4.2) * .24 + glow(uv, 5.6) * .18;
  float r = length(q), inside = 1. - smoothstep(1. - 1.3 / uRadius, 1. + .5 / uRadius, r);
  /* fine rain in the open air catches the beam */
  vec2 cell = gl_FragCoord.xy / (uRadius * .052) + vec2(uTime * .05, uTime * .22), id = floor(cell);
  vec2 spot = vec2(hash2(id), hash2(id + 7.7)) * .7 + .15;
  float mote = (1. - smoothstep(.02, .13, length(fract(cell) - spot))) * step(.62, hash2(id + 3.1)) * (.45 + .55 * sin(uTime * 1.7 + 40. * hash2(id + 1.3)));
  vec3 air = c + beam * (1. + 1.7 * mote) + halo;

  vec3 water = vec3(0.);
  if (inside > 0.) {
    float rr = min(r, .998);
    vec2 flat2 = q * rr / max(r, 1e-4);
    vec3 n = vec3(flat2, sqrt(1. - rr * rr)), eye = vec3(0., 0., -1.);
    vec3 seen = vec3(0.);
    float open = 1.;
    for (int k = 0; k < 3; k++) {
      float index = 1.331 + .0042 * float(k);
      vec3 a = refract(eye, n, 1. / index), p = n - 2. * dot(n, a) * a, b = refract(a, -p, index);
      vec2 look = b.xy / max(-b.z, .1) * .5;
      open = exp(-dot(look, look) * .62);
      vec3 there = field(uCentre / uRes + look / tall,   .4 + 1.8 * rr * rr * rr * rr);
      seen[k] = there[k];
    }
    seen = mix(seen, seen * seen * 2.4, .6);
    water = seen * (1.02 * open + .05) + vec3(.006, .009, .010);
    /* what the skin of the water mirrors */
    float face = .02 + .98 * pow(1. - n.z, 5.);
    vec3 back = 2. * n.z * n - vec3(0., 0., 1.);
    vec3 sky = mix(vec3(.05, .055, .035), vec3(.5, .56, .62), smoothstep(-.35, .75, back.y)) * .72;
    vec3 sun = normalize(vec3(-uWay * vec2(1., 1.) + vec2(0., .55), .62));
    float near = max(dot(back, sun), 0.);
    sky += warm * 1.3 * pow(near, 5.);
    water = mix(water, sky, min(face * 1.1, 1.) * .8);
    water += vec3(1., .95, .86) * (pow(near, 420.) * 7. + pow(near, 60.) * .22);
    /* sunlight that goes straight through gathers on the far side */
    float far = max(dot(q / max(r, 1e-4), uWay), 0.);
    water += warm * pow(far, 7.) * smoothstep(.72, .985, r) * .5;
    water += vec3(.85, .93, 1.) * smoothstep(.93, 1., r) * .05;
    /* and the beam lights the water around it */
    water += beam * 1.4 + halo * 1.5 + glow(uv, 6.4) * .32;
  }
  c = mix(air, water, inside);
  c = 1. - exp(-c * 1.55);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c += (hash2(gl_FragCoord.xy) - .5) / 200.;
  float shown = max(uVeil, inside);
  frag = vec4(c * shown, shown);
}`

export type GlassFrame = Place & {
  width: number
  height: number
  /** How far the meadow behind the drop has come up, 0..1. */
  veil: number
  strands: Float32Array
  /** How far the light has come, in drop radii along its path. */
  front: number
  time: number
  still: boolean
}

type Slots = Record<string, WebGLUniformLocation | null>
const NAMES = ['uRes', 'uCentre', 'uWay', 'uRadius', 'uFront', 'uGain', 'uVeil', 'uTime', 'uField', 'uLight']

export function openGlass(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' })
  if (!gl) return null
  const phone = matchMedia('(pointer: coarse)').matches
  let budget = phone ? 1_450_000 : 2_600_000, slow = 0, seen = 0, last = 0
  let programs: Array<{ program: WebGLProgram; slots: Slots }> = []
  let shape: WebGLVertexArrayObject | null = null, plain: WebGLVertexArrayObject | null = null, buffer: WebGLBuffer | null = null
  let field: WebGLTexture | null = null, light: WebGLTexture | null = null, target: WebGLFramebuffer | null = null
  let deep = false, lightSize = [0, 0], lightKey = '', stillKey = '', shown: Float32Array | null = null, hasField = false

  const build = (vertex: string, fragment: string, inputs: string[] = []) => {
    const program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`rainbow drop: ${gl.getShaderInfoLog(shader)}`)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    inputs.forEach((name, i) => gl.bindAttribLocation(program, i, name))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('rainbow drop: shader link failed')
    gl.useProgram(program)
    const slots: Slots = {}
    for (const name of NAMES) slots[name] = gl.getUniformLocation(program, name)
    gl.uniform1i(slots.uField, 0)
    gl.uniform1i(slots.uLight, 1)
    return { program, slots }
  }
  const smooth = (wrap: number) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  }

  const start = () => {
    // Room for light far brighter than white. Without it the strands are added up in ordinary bytes, a little coarser.
    deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
    programs = [build(STRAND_VERTEX, STRAND_FRAGMENT, ['aLine', 'aSpan', 'aInk', 'aWide']), build(FULL, SCENE)]
    plain = gl.createVertexArray()
    shape = gl.createVertexArray()
    buffer = gl.createBuffer()
    gl.bindVertexArray(shape)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    let offset = 0
    for (const [i, size] of [4, 4, 4, 1].entries()) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRAND * 4, offset)
      gl.vertexAttribDivisor(i, 1)
      offset += size * 4
    }
    gl.bindVertexArray(null)
    field = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, field)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([78, 86, 84, 255]))
    gl.generateMipmap(gl.TEXTURE_2D)
    smooth(gl.CLAMP_TO_EDGE)
    light = gl.createTexture()
    target = gl.createFramebuffer()
    lightSize = [0, 0]
    lightKey = stillKey = ''
    shown = null
    hasField = false
  }
  const lost = (event: Event) => event.preventDefault()
  const restored = () => { try { start() } catch { programs = [] } }
  try { start() } catch (error) { console.error(error); return null }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)

  const paintLight = (w: number, h: number, scale: number, frame: GlassFrame, gain: number) => {
    if (lightSize[0] !== w || lightSize[1] !== h) {
      lightSize = [w, h]
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, light)
      if (deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      smooth(gl.CLAMP_TO_EDGE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, light, 0)
      if (deep && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        deep = false
        lightSize = [0, 0]
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        paintLight(w, h, scale, frame, gain)
        return
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const { program, slots } = programs[0], count = frame.strands.length / STRAND
    if (count) {
      gl.useProgram(program)
      gl.bindVertexArray(shape)
      if (shown !== frame.strands) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, frame.strands, gl.DYNAMIC_DRAW)
        shown = frame.strands
      }
      gl.uniform2f(slots.uRes, w, h)
      gl.uniform2f(slots.uCentre, frame.cx * scale, (frame.height - frame.cy) * scale)
      gl.uniform2fv(slots.uWay, lightWay(frame.sun))
      gl.uniform1f(slots.uRadius, frame.radius * scale)
      gl.uniform1f(slots.uFront, frame.front)
      gl.uniform1f(slots.uGain, gain)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
      gl.disable(gl.BLEND)
      gl.bindVertexArray(null)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, light)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  return {
    get wantsField() { return !hasField && !gl.isContextLost() },
    /** A picture of the world outside, for the meadow behind the drop and inside it. */
    behind(source: TexImageSource) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, field)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.generateMipmap(gl.TEXTURE_2D)
      hasField = true
      stillKey = ''
    },
    draw(frame: GlassFrame) {
      if (gl.isContextLost() || !programs.length) return false
      const { width, height } = frame, now = performance.now(), gap = now - last
      last = now
      if (gap < 200) { slow += strain(gap); seen++ }
      if (seen === 45) {
        if (slow / seen > 21 && budget > 420_000) budget *= .72
        slow = seen = 0
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (width * height)))
      const w = Math.round(width * ratio), h = Math.round(height * ratio)
      const place = [w, h, frame.cx, frame.cy, frame.radius, frame.sun].map(v => v.toFixed(2)).join('/')
      const gain = deep ? 1 : .3
      const nextLight = `${place}/${Math.min(frame.front, 99).toFixed(2)}`
      const nextStill = frame.still ? `${nextLight}/${frame.veil}` : ''
      if (nextStill && nextStill === stillKey && shown === frame.strands) return true
      stillKey = nextStill
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
      if (nextLight !== lightKey || shown !== frame.strands) {
        const small = Math.min(1, Math.sqrt((phone ? 420_000 : 1_300_000) / (w * h)))
        paintLight(Math.max(1, Math.round(w * small)), Math.max(1, Math.round(h * small)), ratio * small, frame, gain)
        lightKey = nextLight
      }
      const { program, slots } = programs[1]
      gl.viewport(0, 0, w, h)
      gl.useProgram(program)
      gl.bindVertexArray(plain)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, field)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, light)
      gl.uniform2f(slots.uRes, w, h)
      gl.uniform2f(slots.uCentre, frame.cx * ratio, (height - frame.cy) * ratio)
      gl.uniform2fv(slots.uWay, lightWay(frame.sun))
      gl.uniform1f(slots.uRadius, frame.radius * ratio)
      gl.uniform1f(slots.uVeil, frame.veil)
      gl.uniform1f(slots.uTime, frame.time)
      gl.uniform1f(slots.uGain, gain)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindVertexArray(null)
      return true
    },
    close() {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      for (const { program } of programs) gl.deleteProgram(program)
      for (const texture of [field, light]) gl.deleteTexture(texture)
      for (const item of [plain, shape]) gl.deleteVertexArray(item)
      gl.deleteBuffer(buffer)
      gl.deleteFramebuffer(target)
    },
  }
}
