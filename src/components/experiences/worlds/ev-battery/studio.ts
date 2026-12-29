/**
 * A white room for looking at things: soft boxes overhead, dark flags beside them so that metal has something to
 * mirror, and a pale floor. The picture is collected in high range, given a shallow depth of field like a macro
 * photograph, and only then turned into screen colours.
 */
import * as T from 'three'

/** A shader that fills its target. */
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

/** Sky, floor and the light around the subject, as linear light. */
export type Air = { top: T.Color; low: T.Color; glow: T.Color }
export const air = (top: string, low: string, glow: string): Air => ({ top: new T.Color(top), low: new T.Color(low), glow: new T.Color(glow) })
export const mixAir = (out: Air, a: Air, b: Air, t: number) => { out.top.lerpColors(a.top, b.top, t); out.low.lerpColors(a.low, b.low, t); out.glow.lerpColors(a.glow, b.glow, t); return out }

/** The backdrop goes into every scene, so that it is behind the subject in the same light. */
export class Backdrop {
  readonly uniforms = { uTop: { value: new T.Color(1, 1, 1) }, uLow: { value: new T.Color(.8, .8, .8) }, uGlow: { value: new T.Color(1, 1, 1) }, uFocus: { value: new T.Vector2() }, uAspect: { value: 1 } }
  private made: T.Mesh[] = []
  private material = new T.ShaderMaterial({
    uniforms: this.uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: /* glsl */`uniform vec3 uTop, uLow, uGlow; uniform vec2 uFocus; uniform float uAspect; varying vec2 vAt;
void main() {
  float y = vAt.y * .5 + .5;
  vec3 c = mix(uLow, uTop, smoothstep(.04, .86, y));
  vec2 d = (vAt - uFocus - vec2(0., .16)) * vec2(uAspect, 1.);
  c = mix(c, uGlow, .78 * exp(-dot(d, d) * .85));
  gl_FragColor = vec4(c * 1.32, 1.);
}`,
  })
  into(scene: T.Scene) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const mesh = new T.Mesh(g, this.material); mesh.frustumCulled = false; mesh.renderOrder = -100; scene.add(mesh); this.made.push(mesh)
  }
  set({ top, low, glow }: Air, x: number, y: number, aspect: number) { const u = this.uniforms; u.uTop.value.copy(top); u.uLow.value.copy(low); u.uGlow.value.copy(glow); u.uFocus.value.set(x, y); u.uAspect.value = aspect }
  dispose() { this.made.forEach(m => m.geometry.dispose()); this.material.dispose() }
}

const target = (extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, ...extra })

export class Studio {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** The picture being left, while one view melts into the next. */
  readonly old: T.WebGLRenderTarget
  readonly room: T.Texture
  readonly backdrop = new Backdrop()
  /** Off on slow computers. */
  soft = true
  private widest = 8
  private rooms: T.WebGLRenderTarget
  private copy = new Fill('uniform sampler2D uFrom; uniform float uPart; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uFrom, vUv).rgb, uPart); }', { uFrom: { value: null }, uPart: { value: 1 } }, { transparent: true, blending: T.NormalBlending })
  private finish: Fill

  constructor(canvas: HTMLCanvasElement, samples: number) {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    if (!context || !(context.getExtension('EXT_color_buffer_float') || context.getExtension('EXT_color_buffer_half_float'))) throw new Error('Half-float rendering unavailable')
    const supported: Int32Array | null = context.getInternalformatParameter(context.RENDERBUFFER, context.RGBA16F, context.SAMPLES)
    this.gl = new T.WebGLRenderer({ canvas, context, antialias: false, stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFShadowMap
    this.light = target({ samples: supported?.find(n => n <= samples) ?? 0, depthTexture: new T.DepthTexture(2, 2) })
    this.old = target({ depthBuffer: false })
    this.rooms = this.build(); this.room = this.rooms.texture
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uDepth; uniform vec2 uPixel, uClip; uniform float uSeed, uFocus, uOpen, uMost, uGrow; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float weave(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
/** One stray bright point must not become a coloured star when it is out of focus. */
vec3 seen(vec2 p) { vec3 c = texture2D(uLight, p).rgb; return any(isnan(c)) ? vec3(0.) : clamp(c, 0., 5.); }
float away(vec2 p) { float d = texture2D(uDepth, p).r; return uClip.x * uClip.y / max(uClip.y - d * (uClip.y - uClip.x), 1e-9); }
/** How far a point spreads, in pixels. Less than one is nothing: a few samples cannot draw it and only fray the edges. */
float blur(float z) { float s = min(abs(z - uFocus) / z * uOpen, uMost); return s * smoothstep(.8, 2., s); }
/** Khronos PBR Neutral: keeps the colour of a material on white. */
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o;
  float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
  float n = 1. - .0576 / (p + .24 - .76); c *= n / p; return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.));
}
void main() {
  vec3 c = any(isnan(texture2D(uLight, vUv).rgb)) ? max(seen(vUv + vec2(uPixel.x, 0.)), seen(vUv - vec2(uPixel.x, 0.))) : seen(vUv);
  if (uOpen > 0.) {
    float z = away(vUv), near = z; vec2 to = vec2(0.);
    for (int k = 0; k < 4; k++) { vec2 d = (k == 0 ? vec2(1., 0.) : k == 1 ? vec2(-1., 0.) : k == 2 ? vec2(0., 1.) : vec2(0., -1.)) * uPixel; float n = away(vUv + d); if (n < near) { near = n; to = d; } }
    float own = blur(z), total = 1., r = sqrt(uGrow), a = weave(gl_FragCoord.xy) * 6.28; vec3 was = c;
    for (int i = 0; i < 56; i++) {
      if (r > uMost) break;
      a += 2.39996; vec2 at = vUv + vec2(cos(a), sin(a)) * uPixel * r; float far = away(at), s = blur(far);
      if (far > z) s = min(s, own * 2.);
      c += mix(c / total, seen(at), smoothstep(r - .7, r + .7, s)); total += 1.; r += uGrow / r;
    }
    c /= total;
    // A pixel on the rim of a sharp thing holds a part of that thing. Blurring it all with what lies behind would undo the antialiasing.
    if (own - blur(near) > 1.) { vec3 thing = seen(vUv + to), back = seen(vUv - to), d = thing - back; c = mix(c, thing, clamp(dot(was - back, d) / max(dot(d, d), 1e-3), 0., 1.)); }
  }
  c = neutral(max(c, 0.));
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 170., 1.);
}`, { uLight: { value: this.light.texture }, uDepth: { value: this.light.depthTexture }, uPixel: { value: new T.Vector2() }, uClip: { value: new T.Vector2(.1, 10) }, uSeed: { value: 0 }, uFocus: { value: 1 }, uOpen: { value: 0 }, uMost: { value: 8 }, uGrow: { value: .5 } })
  }

  /** What metal sees when it looks round the room. */
  private build() {
    const scene = new T.Scene(), shine = (v: number, tint = 0xffffff) => new T.MeshBasicMaterial({ color: new T.Color(tint).multiplyScalar(v), side: T.DoubleSide }), made: T.Mesh[] = []
    const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, rx = 0, ry = 0) => { const mesh = new T.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, 0); scene.add(mesh); made.push(mesh) }
    add(new T.BoxGeometry(20, 12, 20), shine(.62, 0xf1f5f8), 0, 3, 0)
    add(new T.PlaneGeometry(20, 20), shine(.42, 0xe8ecef), 0, -2.9, 0, Math.PI / 2)
    // The polished floor throws the lamps back. Foil seen from above mirrors nothing else.
    for (const [z, w, v] of [[-5.6, 1.5, 1.7], [-3.4, 1.6, .06], [-1.2, 1, 1.25], [2.2, 2, .08], [4.6, 1.5, 1.8], [7.2, 1.6, .1]]) add(new T.PlaneGeometry(20, w), shine(v, 0xf4f7fa), 0, -2.88, z, Math.PI / 2); for (const [x, w, v] of [[-6.4, 1.3, 1.6], [6, 1.5, .07], [2.4, .8, 1.3]]) add(new T.PlaneGeometry(w, 20), shine(v, 0xfff8ee), x, -2.86, 0, Math.PI / 2)
    // Two long boxes overhead, one tall window to the left, a warm card low on the right.
    add(new T.PlaneGeometry(15, 2.6), shine(9), 0, 8.4, -2.6, Math.PI / 2); add(new T.PlaneGeometry(15, 1.5), shine(7), 0, 8.4, 3.4, Math.PI / 2)
    add(new T.PlaneGeometry(6, 7), shine(4.6, 0xf3f9ff), -9.4, 3, 1.5, 0, Math.PI / 2); add(new T.PlaneGeometry(3, 5), shine(3.2, 0xfff4e6), 9.4, 1.6, -4, 0, Math.PI / 2)
    add(new T.PlaneGeometry(3, 6), shine(3.4), 3, 2.4, 9.6)
    // Black flags: without them silver on white has no edges.
    add(new T.PlaneGeometry(2.4, 9), shine(.012), 9.3, 3, 1.8, 0, Math.PI / 2); add(new T.PlaneGeometry(1.5, 9), shine(.015), -9.2, 3, -4.4, 0, Math.PI / 2)
    add(new T.PlaneGeometry(2.2, 9), shine(.02), -2.6, 3, 9.5); add(new T.PlaneGeometry(1.3, 9), shine(.02), 6.6, 3, 9.5); add(new T.PlaneGeometry(4, 8), shine(.03), 0, 2, -9.5); add(new T.PlaneGeometry(18, .7), shine(.02), 0, 8.3, .6, Math.PI / 2)
    const maker = new T.PMREMGenerator(this.gl), out = maker.fromScene(scene, .012, .1, 60); maker.dispose()
    made.forEach(m => { m.geometry.dispose(); (m.material as T.Material).dispose() }); return out
  }

  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.old.setSize(w, h); this.finish.material.uniforms.uPixel.value.set(1 / w, 1 / h); this.widest = Math.min(13, Math.max(5, h / 130))
  }
  /** Lays the old picture over the new one. */
  melt(part: number) { const u = this.copy.material.uniforms; u.uFrom.value = this.old.texture; u.uPart.value = part; this.gl.setRenderTarget(this.light); this.copy.draw(this.gl) }
  /** Holds on to the picture on show, so that the next view can melt in over it. */
  keep() { const u = this.copy.material.uniforms; u.uFrom.value = this.light.texture; u.uPart.value = 1; this.gl.setRenderTarget(this.old); this.copy.draw(this.gl) }
  begin() { this.gl.setRenderTarget(this.light); this.gl.clear() }
  /** `open` is how strongly things blur away from `focus`, in pixels of a 900 pixel high picture. */
  show(camera: T.PerspectiveCamera, focus: number, open: number) {
    const { gl } = this, u = this.finish.material.uniforms
    u.uClip.value.set(camera.near, camera.far); u.uFocus.value = focus; const wide = this.soft ? open * gl.domElement.height / 900 : 0, most = Math.min(this.widest, wide); u.uOpen.value = wide; u.uMost.value = most; u.uGrow.value = most * most / 2 / clamp(most * 6, 10, 50); u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.depthTexture?.dispose(); this.light.dispose(); this.old.dispose(); this.rooms.dispose(); this.copy.dispose(); this.finish.dispose(); this.backdrop.dispose(); this.gl.dispose() }
}

/* ---------- Stuff ---------- */
/** Repeatable random numbers. */
export const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Noise that repeats, `across` times wider than high, for foil that was rolled and paper that was pressed. */
export function grainMap(size: number, columns: number, rows: number, octaves: number, seed: number, darkest = 0) {
  const roll = dice(seed), data = new Uint8Array(size * size * 4), sum = new Float32Array(size * size)
  for (let o = 0, w = 1; o < octaves; o++, w *= .5) {
    const nx = columns << o, ny = rows << o, grid = Float32Array.from({ length: nx * ny }, roll)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * nx, fy = y / size * ny, i = Math.floor(fx), j = Math.floor(fy), s = fx - i, t = fy - j, u = s * s * (3 - 2 * s), v = t * t * (3 - 2 * t), at = (a: number, b: number) => grid[(b % ny) * nx + a % nx]
      sum[y * size + x] += w * mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v)
    }
  }
  const top = 2 - 2 ** (1 - octaves)
  sum.forEach((v, k) => { const c = mix(darkest, 1, clamp(v / top)) * 255; data.set([c, c, c, 255], k * 4) })
  const map = new T.DataTexture(data, size, size); map.wrapS = map.wrapT = T.RepeatWrapping; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true; return map
}

/** The materials of a battery, the same in every room. The one saturated colour is lithium; it is the red a lithium salt gives a flame. */
export const LITHIUM = new T.Color(.86, .008, .07)
export type Stuff = ReturnType<typeof stuff>
export function stuff(room: T.Texture) {
  const rolled = grainMap(256, 3, 40, 4, 5), pressed = grainMap(256, 14, 14, 4, 9), pores = grainMap(256, 22, 22, 3, 12, .62), maps = [rolled, pressed, pores]
  const make = (p: T.MeshPhysicalMaterialParameters) => new T.MeshPhysicalMaterial({ envMap: room, envMapIntensity: 1, ...p })
  const all = {
    copper: make({ color: new T.Color(1, .47, .22), metalness: 1, roughness: .24, envMapIntensity: 1.25, bumpMap: rolled, bumpScale: .35 }),
    aluminium: make({ color: new T.Color(.86, .88, .9), metalness: 1, roughness: .24, bumpMap: rolled, bumpScale: .35 }),
    frame: make({ color: new T.Color(.74, .77, .8), metalness: 1, roughness: .42 }),
    steel: make({ color: new T.Color(.68, .7, .72), metalness: 1, roughness: .2 }),
    paint: make({ color: new T.Color(.4, .44, .48), metalness: .82, roughness: .36, clearcoat: .5, clearcoatRoughness: .22 }),
    graphite: make({ color: new T.Color(.036, .037, .042), metalness: .35, roughness: .5, bumpMap: pressed, bumpScale: .9 }),
    cathode: make({ color: new T.Color(.028, .03, .046), metalness: 0, roughness: .86, bumpMap: pressed, bumpScale: 1.1 }),
    separator: make({ color: new T.Color(.93, .94, .95), roughness: .52, sheen: .5, sheenRoughness: .4, bumpMap: pressed, bumpScale: .2 }),
    plastic: make({ color: new T.Color(.05, .055, .062), roughness: .46 }),
    white: make({ color: new T.Color(.88, .9, .92), roughness: .4 }),
    blue: make({ color: new T.Color(.09, .24, .42), roughness: .4 }),
    cable: make({ color: new T.Color(.92, .25, .02), roughness: .38, clearcoat: .4 }),
    lithium: make({ color: LITHIUM, roughness: .24, clearcoat: .7, clearcoatRoughness: .1, envMapIntensity: .85 }),
  }
  return { ...all, rolled, pressed, pores, dispose() { Object.values(all).forEach(m => m.dispose()); maps.forEach(m => m.dispose()) } }
}
/** The same metal as rolled foil: never quite flat, so the room bends in it and one sees that it is metal. `size` is the length of a wave. */
export function rolledMetal(from: T.MeshPhysicalMaterial, size: number, amount: number) {
  const m = from.clone(), u = { uLie: { value: 1 / size }, uLieBy: { value: amount } }; m.bumpMap = null
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLie; uniform float uLie;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLie = position * uLie;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLie; uniform float uLieBy;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec3 lie = vLie; normal = normalize(normal + uLieBy * vec3(sin(lie.y * 1.1 + 1.7 * sin(lie.x * .37 + lie.z * .31)), sin(lie.x * .8 + lie.z * .9 + 1.3 * sin(lie.y * .6)), sin(lie.z * 1.3 - lie.x * .7 + lie.y * .4)));`)
  }
  return m
}
/** The dark line where a box stands on the floor. */
export function contact(w: number, d: number, soft: number, strength: number) {
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uHalf: { value: new T.Vector2(w / 2, d / 2) }, uSoft: { value: soft }, uBy: { value: strength } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec2 uHalf; uniform float uSoft, uBy; varying vec2 vAt; void main() { float d = length(max(abs(vAt) - uHalf, 0.)); gl_FragColor = vec4(.1, .14, .18, uBy * exp(-d / uSoft) * smoothstep(8., 3., d / uSoft)); }',
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(w + soft * 16, d + soft * 16).rotateX(-Math.PI / 2), m); mesh.userData.own = m; return mesh
}
/** The joints of a clean floor laid in square tiles, fading out with distance. */
export function tiles(size: number, reach: number) {
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uSize: { value: size }, uReach: { value: reach } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uSize, uReach; varying vec2 vAt; void main() { vec2 p = vAt / uSize + .5, w = fwidth(p), d = abs(fract(p) - .5), l = 1. - smoothstep(vec2(.003), vec2(.003) + w * 1.4, .5 - d); l *= min(vec2(1.), .009 / w); gl_FragColor = vec4(.2, .28, .35, max(l.x, l.y) * .5 * exp(-dot(vAt, vAt) / uReach / uReach)); }',
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(reach * 5, reach * 5).rotateX(-Math.PI / 2).translate(0, .0006, 0), m); mesh.userData.own = m; return mesh
}
export const release = (root: T.Object3D) => root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); if (o instanceof T.InstancedMesh) o.dispose(); const m = o.userData.own as T.Material | undefined; m?.dispose() } })
