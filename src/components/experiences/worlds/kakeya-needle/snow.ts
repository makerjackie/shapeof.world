/**
 * Fresh snow seen from above, with the sun low on the left. What the pole or a shape has cleared is kept as
 * a mask; from it come the height of the snow, the banks along the edges, and with the height the light and
 * the shadows. Everything is measured in pole lengths.
 */
import groundUrl from './art/ground.webp?url'
import type { Pose, Vec } from './needle'

export type Camera = { /** px per pole length */ scale: number; /** the point in the middle of the page */ x: number; y: number }

const quad = `#version 300 es
in vec2 at; out vec2 uv; void main () { uv = at * .5 + .5; gl_Position = vec4(at, 0., 1.); }`

const paint = `#version 300 es
in vec2 at; uniform vec4 frame; void main () { gl_Position = vec4((at - frame.xy) / frame.zw, 0., 1.); }`
const paintInk = `#version 300 es
precision mediump float; uniform vec4 ink; out vec4 colour; void main () { colour = ink; }`

const blur = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D from; uniform vec2 hop; out vec4 colour;
void main () {
  vec4 sum = texture(from, uv) * .1964;
  sum += (texture(from, uv + hop * 1.41) + texture(from, uv - hop * 1.41)) * .2969;
  sum += (texture(from, uv + hop * 3.29) + texture(from, uv - hop * 3.29)) * .0945;
  sum += (texture(from, uv + hop * 5.18) + texture(from, uv - hop * 5.18)) * .0104;
  colour = sum;
}`

const noise = `
float hash (vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bumps (vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float drift (vec2 p) {
  mat2 turn = mat2(.8, .6, -.6, .8);
  return bumps(p) * .56 + bumps(turn * p * 2.1 + 3.7) * .28 + bumps(p * 4.3 + 8.1) * .16;
}`

/** Red: height above the ground. Green: how much snow lies here. */
const relief = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; uniform sampler2D mask; uniform sampler2D wide; uniform vec4 frame; uniform vec2 texel; uniform float fresh; uniform float crumble; out vec4 colour;
${noise}
void main () {
  vec2 p = frame.xy + (uv * 2. - 1.) * frame.zw;
  // Snow does not break along a ruler: look for the edge a little to one side, here this way, there that way.
  vec2 stray = (vec2(drift(p * 17.), drift(p * 17. + 40.)) - .5) * .034 + (vec2(bumps(p * 90.), bumps(p * 90. + 17.)) - .5) * .009;
  vec2 at = uv + stray * crumble / (2. * frame.zw);
  float sharp = texture(mask, at).r * .4 + (texture(mask, at + vec2(texel.x, 0.)).r + texture(mask, at - vec2(texel.x, 0.)).r
    + texture(mask, at + vec2(0., texel.y)).r + texture(mask, at - vec2(0., texel.y)).r) * .15;
  // A line drawn in the snow is steadier.
  float line = texture(mask, uv + stray * .22 * crumble / (2. * frame.zw)).g;
  float around = texture(wide, uv).r;
  // Strips thinner than a pixel stay as pale as they are thin.
  float bare = mix(sharp, smoothstep(.18, .72, sharp), smoothstep(.1, .5, crumble)) * (1. - fresh);
  // The surface: long soft drifts, ripples from the wind, a very little grain.
  float top = .046 + .060 * (drift(p * 1.15 + 11.) - .5) + .007 * (drift(p * 3.4) - .5)
    + .0016 * sin(p.x * 21. + p.y * 8. + 8. * drift(p * 1.9)) * smoothstep(.4, .7, drift(p * 1.1 + 4.)) + .00045 * (bumps(p * 70.) - .5);
  // Snow pushed aside lies in a bank along the edge, in clods.
  float clods = drift(p * 15. + 2.), near = smoothstep(0., .5, around) * (1. - fresh);
  top += near * (.012 + .040 * smoothstep(.3, .75, clods) + .008 * bumps(p * 48.)) * mix(.3, 1., crumble);
  top -= .016 * smoothstep(.1, .7, line) * (1. - fresh);
  // Between fine strips the snow lies lower, or their floor would never see the light.
  top *= mix(.42, 1., crumble);
  float ground = .004 * drift(p * 26.);
  // A dusting stays behind, more of it near the edge.
  float dust = smoothstep(.62, .88, drift(p * 27. + 5.) + .26 * (1. - smoothstep(.45, 1., around)) * crumble);
  float lies = mix(1., dust * .8, bare);
  colour = vec4(mix(top, ground + dust * .003, bare), lies, bare, 1.);
}`

const light = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; uniform sampler2D relief; uniform sampler2D ground; uniform sampler2D trees;
uniform vec4 frame; uniform vec2 texel; uniform vec4 pole; uniform vec2 thick; uniform float time; uniform float px; uniform float crumble; out vec4 colour;
${noise}
const vec3 SUN = vec3(-.745, .515, .424);
const float LENGTH = .5;
float reach (vec2 p, vec2 c, vec2 along) { vec2 q = p - c; float s = clamp(dot(q, along), -LENGTH, LENGTH); return length(q - along * s); }
void main () {
  vec2 p = frame.xy + (uv * 2. - 1.) * frame.zw;
  vec4 here = texture(relief, uv);
  float h = here.r, snow = here.g;
  float hx = texture(relief, uv + vec2(texel.x, 0.)).r - texture(relief, uv - vec2(texel.x, 0.)).r;
  float hy = texture(relief, uv + vec2(0., texel.y)).r - texture(relief, uv - vec2(0., texel.y)).r;
  vec2 cell = texel * 4. * frame.zw;
  vec2 slope = vec2(hx, hy) / cell;
  slope += (vec2(bumps(p * 260.), bumps(p * 260. + 31.)) - .5) * .07 * snow;
  vec3 n = normalize(vec3(-slope * 1.25, 1.));

  // Walk towards the sun: anything higher on the way throws its shadow here.
  vec2 way = SUN.xy / frame.zw * .5;
  float open = 1., jitter = hash(gl_FragCoord.xy) * .6;
  for (int i = 0; i < 24; i++) {
    float t = .004 + (float(i) + jitter) * .0095;
    float over = h + t * SUN.z / length(SUN.xy) - texture(relief, uv + way / length(SUN.xy) * t).r;
    open = min(open, 1. + over * 95. / (1. + t * 26.));
  }
  open = clamp(open, 0., 1.);
  // The trees are far off, so their shadows have soft edges.
  vec2 soft = .0022 / frame.zw * frame.w;
  float branches = (texture(trees, uv).r * 2. + texture(trees, uv + soft).r + texture(trees, uv - soft).r + texture(trees, uv + soft * vec2(1., -1.)).r + texture(trees, uv - soft * vec2(1., -1.)).r) / 6.;
  float sun = open * (1. - .86 * branches);

  vec2 along = vec2(cos(pole.z), sin(pole.z));
  float r = thick.x, high = thick.y;
  vec2 thrown = SUN.xy / SUN.z * max(0., high - h);
  float under = 1. - smoothstep(r * .55, r * 1.7, reach(p + thrown, pole.xy, along));
  sun *= 1. - under * pole.w * .92;

  float facing = max(0., dot(n, SUN));
  vec3 warm = vec3(1.0, .885, .73), sky = vec3(.50, .615, .845);
  vec3 white = vec3(.965, .975, 1.) * (sky * (.74 + .26 * n.z) * .70 + warm * (facing * 1.48 * sun + .03));
  // Grains that catch the sun.
  vec2 grain = floor(p / (px * 1.6)); float spark = hash(grain * .73);
  white += warm * step(.9965, spark) * sun * (.35 + .35 * sin(time * 1.3 + spark * 9e3)) * snow;

  vec3 earth = pow(texture(ground, p * 1.25 + .31).rgb, vec3(1.15));
  earth = mix(vec3(dot(earth, vec3(.3, .5, .2))), earth, .74) * vec3(.95, .93, .92);
  earth *= sky * .98 + warm * (facing * 1.85 * sun + .08);
  vec3 col = mix(earth, white, mix(snow, smoothstep(.1, .8, snow), smoothstep(.1, .5, crumble)));

  // The pole: a peeled trunk, with a red head.
  vec2 q = p - pole.xy; float s = dot(q, along), side = dot(q, vec2(-along.y, along.x));
  float wide = r * (1. - .16 * (s + LENGTH));
  float t = side / wide;
  float inside = (1. - smoothstep(wide - px, wide + px * .6, abs(side))) * (1. - smoothstep(LENGTH - px, LENGTH + px * .5, abs(s)));
  if (inside > 0.) {
    float z = sqrt(max(0., 1. - t * t));
    vec3 m = normalize(vec3(vec2(-along.y, along.x) * t, z));
    float grainy = bumps(vec2(s * 9., side * 900.)) * .6 + bumps(vec2(s * 34., side * 420.)) * .4;
    vec3 wood = mix(vec3(.50, .315, .17), vec3(.80, .60, .385), smoothstep(.18, .85, grainy));
    float knot = smoothstep(.965, .995, bumps(vec2(s * 15. + 3., side * 60.)));
    wood = mix(wood, vec3(.27, .15, .08), knot * .8);
    float red = smoothstep(LENGTH - .1, LENGTH - .1 + px, s), ring = smoothstep(LENGTH - .125, LENGTH - .125 + px, s) - red;
    wood = mix(wood, vec3(.70, .13, .08) * (.86 + .2 * grainy), red);
    wood = mix(wood, vec3(.93, .91, .87), ring);
    float shade = 1. - .86 * branches;
    vec3 lit = wood * (sky * (.45 + .4 * z) + warm * max(0., dot(m, SUN)) * 1.75 * shade);
    lit += warm * pow(max(0., dot(m, normalize(SUN + vec3(0., 0., 1.)))), 24.) * .16 * shade;
    col = mix(col, lit, inside * pole.w);
  }
  col = col / (1. + max(vec3(0.), col - .9) * .6);
  colour = vec4(col, 1.);
}`

/** Shadows of bare trees that stand outside the picture, on the side of the sun. Small and stretched, so their edges are soft. */
function treeShadows(aspect: number) {
  const canvas = document.createElement('canvas'), h = 300, w = Math.round(h * aspect)
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  if (!c) return canvas
  c.fillStyle = '#000'
  c.fillRect(0, 0, w, h)
  c.lineCap = 'round'
  // Where two strokes meet they must not add up.
  c.globalCompositeOperation = 'lighten'
  let seed = 11
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const limb = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    const parts = 8
    let side = random() < 0.5 ? -1 : 1
    for (let i = 0; i < parts; i++) {
      const thick = width * (1 - (i / parts) * 0.72), tone = Math.round(Math.min(245, 85 + thick * 32))
      angle += (random() - 0.5) * 0.3
      const ex = x + Math.cos(angle) * (length / parts), ey = y + Math.sin(angle) * (length / parts)
      c.strokeStyle = `rgb(${tone},${tone},${tone})`
      c.lineWidth = Math.max(0.8, thick)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(ex, ey)
      c.stroke()
      if (depth > 0 && i > 0 && random() < 0.82) {
        limb(ex, ey, angle + side * (0.4 + random() * 0.5), length * (0.28 + random() * 0.26) * (1 - (i / parts) * 0.4), thick * 0.5, depth - 1)
        side = -side
      }
      x = ex
      y = ey
    }
  }
  // The shadows run away from the sun, to the lower right.
  const away = Math.atan2(0.515, 0.745)
  limb(-0.03 * w, 0.61 * h, away - 0.08, h * 0.66, 6.5, 3)
  limb(0.61 * w, -0.05 * h, away, h * 0.36, 4.6, 3)
  limb(0.92 * w, -0.05 * h, away + 0.1, h * 0.34, 4, 3)
  return canvas
}

type Target = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }

export function fallSnow(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) return null
  const float = gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float')
  if (!float) return null

  const make = (vertex: string, fragment: string) => {
    const program = gl.createProgram()!
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.error('[kakeya-needle]', gl.getShaderInfoLog(shader)); return null }
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'at')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error('[kakeya-needle]', gl.getProgramInfoLog(program)); return null }
    const places = new Map<string, WebGLUniformLocation | null>()
    return { program, at: (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name)! } }
  }
  const inks = make(paint, paintInk), blurs = make(quad, blur), reliefs = make(quad, relief), lights = make(quad, light)
  if (!inks || !blurs || !reliefs || !lights) return null

  const page = gl.createBuffer(), shapes = gl.createBuffer()
  gl.enableVertexAttribArray(0)
  gl.bindBuffer(gl.ARRAY_BUFFER, page)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)

  const target = (width: number, height: number, deep: boolean): Target => {
    const texture = gl.createTexture()!, buffer = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    return { texture, buffer, width, height }
  }
  const drop = (it: Target | null) => { if (it) { gl.deleteTexture(it.texture); gl.deleteFramebuffer(it.buffer) } }

  /** The cleared shapes are drawn with smooth edges, so that strips thinner than a pixel still show, only paler. */
  const layers = (width: number, height: number) => {
    const store = gl.createRenderbuffer()!, buffer = gl.createFramebuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, store)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store)
    return { store, buffer }
  }
  let drawn: ReturnType<typeof layers> | null = null, crumble = 1
  let mask: Target | null = null, soft: [Target, Target] | null = null, height: Target | null = null
  let frame = [0, 0, 1, 1], perPixel = 0.002, stale = true, last = -1
  const trees = gl.createTexture()!, earth = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, earth)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([84, 66, 48, 255]))
  const image = new Image()
  image.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, earth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }
  image.src = groundUrl

  const bind = (unit: number, texture: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); return unit }
  const cover = (to: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.buffer ?? null)
    gl.viewport(0, 0, to?.width ?? canvas.width, to?.height ?? canvas.height)
    gl.bindBuffer(gl.ARRAY_BUFFER, page)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return {
    /** Sets the size and the piece of ground on the page. Whatever was cleared has to be drawn again. */
    look(width: number, heightPx: number, ratio: number, camera: Camera) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(heightPx * ratio)
      frame = [camera.x, camera.y, width / 2 / camera.scale, heightPx / 2 / camera.scale]
      perPixel = 1 / camera.scale / ratio
      const share = Math.min(1, 1800 / Math.max(canvas.width, canvas.height)), w = Math.round(canvas.width * share), h = Math.round(canvas.height * share)
      drop(mask); drop(height); soft?.forEach(drop)
      if (drawn) { gl.deleteRenderbuffer(drawn.store); gl.deleteFramebuffer(drawn.buffer) }
      drawn = layers(w, h)
      mask = target(w, h, false)
      height = target(w, h, true)
      soft = [target(w >> 2, h >> 2, false), target(w >> 2, h >> 2, false)]
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.bindTexture(gl.TEXTURE_2D, trees)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, treeShadows(width / heightPx))
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      stale = true
    },
    /** All white again. `rough` 0..1 is how much the edges that follow crumble: little for strips thinner than a clod. */
    smooth(rough = 1) {
      crumble = rough
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawn!.buffer)
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      stale = true
    },
    /** Clears these triangles down to the ground, or only scratches the surface. */
    clear(corners: Float32Array, scratch = false) {
      if (!corners.length || !mask || !drawn) return
      gl.useProgram(inks.program)
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawn.buffer)
      gl.viewport(0, 0, mask.width, mask.height)
      gl.uniform4f(inks.at('frame'), frame[0], frame[1], frame[2], frame[3])
      gl.uniform4f(inks.at('ink'), 1, 1, 0, 1)
      gl.colorMask(!scratch, scratch, false, false)
      gl.bindBuffer(gl.ARRAY_BUFFER, shapes)
      gl.bufferData(gl.ARRAY_BUFFER, corners, gl.DYNAMIC_DRAW)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.TRIANGLES, 0, corners.length / 2)
      gl.colorMask(true, true, true, true)
      stale = true
    },
    /** `fresh` 0..1 is how far new snow has filled everything in; `there` 0..1 is how much of the pole shows. */
    draw(pose: Pose, there: number, fresh: number, seconds: number) {
      if (!mask || !drawn || !soft || !height) return
      if (stale || fresh !== last) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn.buffer)
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, mask.buffer)
        gl.blitFramebuffer(0, 0, mask.width, mask.height, 0, 0, mask.width, mask.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
        gl.useProgram(blurs.program)
        gl.uniform1i(blurs.at('from'), 0)
        const spread = 0.0075
        for (let pass = 0; pass < 2; pass++) {
          bind(0, pass ? soft[1].texture : mask.texture)
          gl.uniform2f(blurs.at('hop'), spread / (2 * frame[2]), 0)
          cover(soft[0])
          bind(0, soft[0].texture)
          gl.uniform2f(blurs.at('hop'), 0, spread / (2 * frame[3]))
          cover(soft[1])
        }
        gl.useProgram(reliefs.program)
        gl.uniform1i(reliefs.at('mask'), bind(0, mask.texture))
        gl.uniform1i(reliefs.at('wide'), bind(1, soft[1].texture))
        gl.uniform4f(reliefs.at('frame'), frame[0], frame[1], frame[2], frame[3])
        gl.uniform2f(reliefs.at('texel'), 1 / mask.width, 1 / mask.height)
        gl.uniform1f(reliefs.at('fresh'), fresh)
        gl.uniform1f(reliefs.at('crumble'), crumble)
        cover(height)
        stale = false
        last = fresh
      }
      gl.useProgram(lights.program)
      gl.uniform1i(lights.at('relief'), bind(0, height.texture))
      gl.uniform1i(lights.at('ground'), bind(1, earth))
      gl.uniform1i(lights.at('trees'), bind(2, trees))
      gl.uniform4f(lights.at('frame'), frame[0], frame[1], frame[2], frame[3])
      gl.uniform2f(lights.at('texel'), 1 / height.width, 1 / height.height)
      gl.uniform4f(lights.at('pole'), pose.x, pose.y, pose.a, there)
      gl.uniform2f(lights.at('thick'), 0.0165, 0.05)
      gl.uniform1f(lights.at('time'), seconds)
      gl.uniform1f(lights.at('px'), perPixel)
      gl.uniform1f(lights.at('crumble'), crumble)
      cover(null)
    },
  }
}

/** Two triangles between two poses of the pole, a little wider than the line so that the wood fits. */
export function sweptCorners(from: Pose, to: Pose, half: number): number[] {
  const side = (pose: Pose, along: number, across: number): Vec => ({
    x: pose.x + Math.cos(pose.a) * along - Math.sin(pose.a) * across,
    y: pose.y + Math.sin(pose.a) * along + Math.cos(pose.a) * across,
  })
  const L = 0.5 + half * 0.6, out: number[] = []
  const face = (a: Vec, b: Vec, c: Vec, d: Vec) => out.push(a.x, a.y, b.x, b.y, c.x, c.y, a.x, a.y, c.x, c.y, d.x, d.y)
  face(side(to, -L, -half), side(to, L, -half), side(to, L, half), side(to, -L, half))
  const a = side(from, -L, 0), b = side(from, L, 0), c = side(to, L, 0), d = side(to, -L, 0)
  face(a, b, c, d)
  return out
}
