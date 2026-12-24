/** The room itself: light worked out beforehand in Blender, laid over the walls, plus shine that follows the eye. */
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { lightGlsl, type Light } from './light'
import ranges from './art/ranges.json'

export type RoomFiles = Record<'shape' | 'duckShape' | 'colour' | 'shellRest' | 'shellSun' | 'shellCandle' | 'propsRest' | 'propsSun' | 'propsCandle' | 'floor', string>
const vertexShader = /* glsl */`attribute vec4 aStuff; attribute vec4 aNormal; attribute vec2 aUv; varying vec3 vP, vN; varying vec2 vUv; varying vec4 vStuff;
void main() { vec3 p = position * 8. - 4.; vP = p; vN = aNormal.xyz; vUv = aUv; vStuff = aStuff; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
#ifdef SHELL
  if (aStuff.y * 255. > 2.5) gl_Position = vec4(2., 2., 2., 1.); // the sheet is drawn by itself
#endif
}`
const fragmentShader = /* glsl */`uniform sampler2D uColour, uRest, uSun, uGlim, uFloor; uniform vec2 uRange; varying vec3 vP, vN; varying vec2 vUv; varying vec4 vStuff;
${lightGlsl}
float dot2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float cloud(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(dot2(i), dot2(i + vec2(1., 0.)), f.x), mix(dot2(i + vec2(0., 1.)), dot2(i + 1.), f.x), f.y); }
void main() {
  vec3 n = normalize(vN), v = normalize(vP - cameraPosition), base; float rough, metal = 0.;
#ifdef SHELL
  float kind = floor(vStuff.y * 255. + .5);
  if (kind < .5) { vec2 w = abs(n.x) > .5 ? vP.zy : vP.xy; float g = cloud(w * 1.7) * .5 + cloud(w * 7.) * .3 + cloud(w * 34.) * .2; base = vec3(.47, .425, .365) * (.93 + .14 * g); rough = .8; }
  else if (kind < 1.5) { vec3 t = texture2D(uFloor, vec2(vP.x, -vP.z) / 2.6).rgb; base = t * t * vec3(1.05, .92, .80); rough = .26 + .25 * (1. - t.g); }
  else { base = vec3(.62, .61, .58); rough = .9; }
#else
  base = texture2D(uColour, vUv).rgb; base *= base * (base * .305306011 + .682171111) + .012522878; rough = vStuff.x; metal = vStuff.y;
#endif
  float matt = 1. - smoothstep(.5, .78, rough); vec3 rest = texture2D(uRest, vUv).rgb; rest *= rest * uRange.x;
  float sun = texture2D(uSun, vUv).r, glim = texture2D(uGlim, vUv).r; sun *= sun * .32; glim *= glim * uRange.y;
  vec3 pass = throughGlass(vP), light = rest * 1.55 * uDay + uSunColour * sun * pass * uDay + uCandleColour * glim * uCandle;
  vec3 f0 = mix(vec3(.04), base, metal), f = f0 + (max(vec3(1. - rough), f0) - f0) * grazing(n, v);
  // A corner that gets little light has little to mirror either.
  float open = clamp(dot(rest * uDay, vec3(9.)) + sun * 8. + glim * uCandle * 2., 0., 1.);
  vec3 c = base * (1. - metal) * light + around(vP, reflect(v, n), rough * 6.) * f * mix(.35, 1., open) * matt;
  c += uSunColour * pass * uDay * step(.004, sun) * min(shiny(n, v, -uSunWay, max(rough, .2)), 6.) * f * max(dot(n, -uSunWay), 0.);
  gl_FragColor = vec4(min(c, vec3(4.)), 1.);
}`

export async function openRoom(files: RoomFiles, light: Light) {
  const bytes = (url: string) => fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))), [both, own] = await Promise.all([bytes(files.shape), bytes(files.duckShape), MeshoptDecoder.ready])
  const loader = new T.TextureLoader(), textures: T.Texture[] = []
  const map = async (url: string, fine = 4, tile = false) => { const t = await loader.loadAsync(url); t.colorSpace = T.NoColorSpace; t.anisotropy = fine; if (tile) t.wrapS = t.wrapT = T.RepeatWrapping; textures.push(t); return t }
  const [colour, shellRest, shellSun, shellCandle, propsRest, propsSun, propsCandle, floor] = await Promise.all([map(files.colour, 8), map(files.shellRest), map(files.shellSun), map(files.shellCandle), map(files.propsRest), map(files.propsSun), map(files.propsCandle), map(files.floor, 8, true)])
  const room = new T.Group(), done: (() => void)[] = []
  let at = 0, data = both, duck = new T.BufferGeometry()
  for (const kind of ['shell', 'props', 'duck'] as const) {
    if (kind === 'duck') { data = own; at = 0 }
    const [corners, count, vb, ib] = new Uint32Array(data.slice(at, at + 16)); at += 16
    const vertices = new Uint8Array(corners * 16), index = new Uint8Array(count * 4)
    MeshoptDecoder.decodeVertexBuffer(vertices, corners, 16, new Uint8Array(data, at, vb)); at += vb; MeshoptDecoder.decodeIndexBuffer(index, count, 4, new Uint8Array(data, at, ib)); at += ib
    const g = new T.BufferGeometry(), wide = new T.InterleavedBuffer(new Uint16Array(vertices.buffer), 8), bytes = new T.InterleavedBuffer(vertices, 16), signed = new T.InterleavedBuffer(new Int8Array(vertices.buffer), 16)
    g.setAttribute('position', new T.InterleavedBufferAttribute(wide, 3, 0, true)); g.setAttribute('aUv', new T.InterleavedBufferAttribute(wide, 2, 6, true)); g.setAttribute('aStuff', new T.InterleavedBufferAttribute(bytes, 2, 6, true)); g.setAttribute('aNormal', new T.InterleavedBufferAttribute(signed, 3, 8, true))
    g.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer), 1))
    if (kind === 'duck') { duck = g; done.push(() => g.dispose()); continue }
    const shell = kind === 'shell', r = ranges[kind]
    const material = new T.ShaderMaterial({ vertexShader, fragmentShader, defines: shell ? { SHELL: 1 } : {}, side: T.FrontSide, uniforms: { ...light.uniforms, uColour: { value: colour }, uFloor: { value: floor }, uRest: { value: shell ? shellRest : propsRest }, uSun: { value: shell ? shellSun : propsSun }, uGlim: { value: shell ? shellCandle : propsCandle }, uRange: { value: new T.Vector2(r.rest, r.candle) } } })
    const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.name = kind; room.add(mesh); done.push(() => { g.dispose(); material.dispose() })
  }
  return { room, duck, maps: { rest: shellRest, sun: shellSun, candle: shellCandle, range: ranges.shell }, dispose: () => { done.forEach(d => d()); textures.forEach(t => t.dispose()) } }
}
export type Room = Awaited<ReturnType<typeof openRoom>>

/** The evening outside the windows, seen only in reflections. */
export function outside() {
  const g = new T.PlaneGeometry(16, 9), m = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', uniforms: { uDay: { value: 1 } }, fragmentShader: `uniform float uDay; varying vec3 vP; void main() { float h = smoothstep(0., 4.5, vP.y); vec3 c = mix(vec3(3.4, 1.7, .72), vec3(.62, .95, 1.5), h); c += vec3(16., 8., 3.) * exp(-dot(vP.xy - vec2(-3.4, 2.), vP.xy - vec2(-3.4, 2.)) * .9); c *= mix(.32, 1., smoothstep(.55, .75, vP.y)); gl_FragColor = vec4(c * uDay + vec3(.006, .010, .022) * (1. - uDay), 1.); }` })
  const mesh = new T.Mesh(g, m); mesh.position.set(0.2, 2.5, 4.6); return mesh
}
