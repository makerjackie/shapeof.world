/**
 * The eye cut in half, seen from the side. Light comes from the left. Distances along the axis are measured from the front of
 * the cornea and are the ones the calculation uses (`optics.ts`): the surfaces, the crossing point and the retina all stand to scale.
 * World: x = distance − 12, y up, z towards the viewer; the half in front of z = 0 is taken away.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, Group, HalfFloatType, LinearFilter, LineSegments, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { disc, fundusGlsl, drawVessels } from './fundus'
import { film, noise, street as streetGlsl } from './glsl'
import { irisGlsl, type createIris } from './iris'
import { clamp, damp, mix, smooth } from './math'
import { arrive, blurAt, laser, look, rest, vertex } from './optics'
import { layout, type Control, type Place } from './places'
import type { Street } from './street'

/** Width of the pupil in the street at dusk. */
export const duskPupil = 5
const bowl = 11.3, middle = rest.length - bowl, half = Math.PI
const warp = /* glsl */ `uniform float uLong; vec3 grow(vec3 p) { float s = p.x + 12.; if (s > ${middle.toFixed(3)}) s = ${middle.toFixed(3)} + (s - ${middle.toFixed(3)}) * (1. + uLong / ${bowl}); return vec3(s - 12., p.yz); }`
const pass = 'varying vec2 vUv; varying vec3 vP, vN;'

/** The picture in the round window, page of a book included. */
function drawBook(lines: string[], heading: string) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d')!
  g.beginPath(); g.moveTo(18, 640); g.lineTo(70, 34); g.quadraticCurveTo(300, 2, 508, 40); g.quadraticCurveTo(720, 2, 954, 34); g.lineTo(1006, 640); g.closePath()
  const page = g.createLinearGradient(0, 0, 1024, 0); page.addColorStop(0, '#d9ccb2'); page.addColorStop(0.42, '#f3e9d3'); page.addColorStop(0.495, '#8f8068'); page.addColorStop(0.505, '#8f8068'); page.addColorStop(0.58, '#f3e9d3'); page.addColorStop(1, '#d5c7ab'); g.fillStyle = page; g.fill()
  g.fillStyle = '#2a211a'; g.textAlign = 'center'; const serif = '"Songti SC", "Noto Serif SC", "Source Han Serif SC", STSong, Georgia, serif'
  g.font = `700 44px ${serif}`; g.fillText(heading, 290, 118); g.font = `500 40px ${serif}`; lines.forEach((line, i) => g.fillText(line, i < 4 ? 290 : 736, 196 + (i % 4) * 76 - (i < 4 ? 0 : 60)))
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; return t
}

export function createSection(control: Control, gl: WebGLRenderer, scene: Scene, street: Street, iris: ReturnType<typeof createIris>, detail: number, book: { heading: string; lines: string[] }): Place & { now: ReturnType<typeof look> } {
  const group = new Group(), vessels = drawVessels(1024), uLong = { value: 0 }, shared = { uLong, uSeconds: { value: 0 }, uWide: { value: street.wide }, uVessels: { value: vessels }, uSmear: { value: 0 } }
  const disposables: { dispose(): void }[] = [vessels]
  const paint = (fragmentShader: string, more: ConstructorParameters<typeof ShaderMaterial>[0] = {}, bend = true) => { const m = new ShaderMaterial({ side: DoubleSide, ...more, uniforms: { ...shared, ...more?.uniforms }, vertexShader: more?.vertexShader ?? `${warp} ${pass} void main() { vUv = uv; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(${bend ? 'grow(position)' : 'position'}, 1.); }`, fragmentShader: `${noise} ${pass} ${fragmentShader}` }); disposables.push(m); return m }
  const grid = (cols: number, rows: number, at: (u: number, v: number) => [number, number, number]) => { const p = new Float32Array((cols + 1) * (rows + 1) * 3), uv = new Float32Array((cols + 1) * (rows + 1) * 2), index: number[] = []; for (let i = 0; i <= cols; i++) for (let k = 0; k <= rows; k++) { const j = i * (rows + 1) + k; p.set(at(i / cols, k / rows), j * 3); uv.set([i / cols, k / rows], j * 2); if (i < cols && k < rows) index.push(j, j + 1, j + rows + 1, j + rows + 1, j + 1, j + rows + 2) } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); disposables.push(g); return g }
  const add = (geometry: BufferGeometry, material: ShaderMaterial, order = 0) => { const m = new Mesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; group.add(m); return m }
  const light = /* glsl */ `const vec3 KEY = vec3(-.46, .62, .64); vec3 facing(vec3 n, vec3 v) { return dot(n, v) < 0. ? -n : n; }`

  // ---------- the wall of the eye; `a` runs from the back (0) round to the edge of the cornea
  const last = 2.62, muscle = (a: number) => 1.75 * Math.exp(-(((a - 2.44) / 0.155) ** 2)), inner = (a: number) => bowl - muscle(a), outer = (a: number) => bowl + mix(1.35, 0.78, smooth(0.2, 1.7, a)) - 0.55 * smooth(2.3, last, a)
  const wallAt = (r: number, a: number, turn: number): [number, number, number] => [middle + Math.cos(a) * r - 12, Math.sin(a) * r * Math.cos(turn), -Math.sin(a) * r * Math.sin(turn)]
  add(grid(110, 90, (u, v) => wallAt(inner(u * last), u * last, v * half)), paint(/* glsl */ `
    ${light} ${streetGlsl} ${fundusGlsl} uniform sampler2D uWide; uniform float uSmear;
    void main() {
      float a = vUv.x * ${last}, turn = vUv.y * 3.14159; vec3 v = normalize(cameraPosition - vP), n = facing(normalize(vN), v);
      vec2 m = vec2(sin(turn), cos(turn)) * a * ${bowl}; vec3 c = fundus(m);
      vec3 d = vec3(7.3 - 12., 0., 0.) - vP; vec2 at = onWide(vec2(-d.z, -vP.y * -1.) * vec2(-1., -1.) / max(-d.x, .01)); vec3 hit = min(textureLod(uWide, at, uSmear).rgb, vec3(5.)) * inside(at, .1) * step(a, 1.5);
      float l = clamp(dot(n, KEY) * .5 + .5, 0., 1.); c = c * (.34 + .62 * l) * vec3(1.05, .95, .92) + hit * (vec3(.10) + c * vec3(.8, 1.3, 1.6)) * .55;
      float teeth = 1.93 + .03 * abs(sin(turn * 11.)); vec3 band = mix(vec3(.10, .036, .018), vec3(.20, .078, .040), cloud(vec3(turn * 40., a * 8., 2.))) * (.5 + .9 * l); band *= 1. + 1.2 * smoothstep(2.25, 2.42, a) * pow(max(0., cos(turn * 72.)), 1.5);
      c = mix(c, band, smoothstep(teeth, teeth + .02, a)); c += vec3(1., .7, .45) * pow(clamp(dot(n, normalize(KEY + v)), 0., 1.), 40.) * .16;
      gl_FragColor = vec4(c, 1.);
    }`))
  add(grid(90, 60, (u, v) => wallAt(outer(u * last) - 0.07 * (1 - smooth(0, 0.06, Math.min(v, 1 - v))), u * last, v * half)), paint(/* glsl */ `${light} void main() { vec3 v = normalize(cameraPosition - vP), n = facing(normalize(vN), v); float l = clamp(dot(n, KEY) * .55 + .45, 0., 1.); gl_FragColor = vec4(vec3(.62, .55, .49) * (.06 + l * l) * (.85 + .3 * clouds(vP)), 1.); }`))
  // Its cut edge: retina, the dark vessel layer, and the white coat, and the ciliary muscle in front.
  const edge = paint(/* glsl */ `
    ${light} void main() {
      float a = vUv.x * ${last}, thick = mix(1.35, .78, smoothstep(.2, 1.7, a)) - .55 * smoothstep(2.3, ${last}, a), m = 1.75 * exp(-pow((a - 2.44) / .155, 2.)), w = vUv.y * (thick + m) - m, along = a * 11., f = fwidth(w), thin = f * 15.;
      float grain = cloud(vec3(along * 1.4, w * 26., 2.)) * .6 + cloud(vec3(along * 4., w * 60., 5.)) * .4;
      vec3 white = vec3(.70, .62, .54) * (.72 + .5 * grain), dark = vec3(.21, .030, .022) * (.6 + .9 * cloud(vec3(along * 3., w * 18., 1.))), rose = mix(vec3(.90, .47, .33), vec3(.74, .30, .20), mix(smoothstep(-min(thin, .5), min(thin, .5), .25 - abs(fract(w * 15.) - .75)), .5, smoothstep(.3, .7, thin))) * (.8 + .4 * grain);
      vec3 c = mix(dark, white, smoothstep(.50 - f, .56 + f, w)); c = mix(rose, c, smoothstep(.25 - f, .29 + f, w)); float front = smoothstep(1.93, 1.96, a); c = mix(c, mix(vec3(.36, .10, .065) * (.55 + .8 * cloud(vec3(along * 5., w * 5. + along, 3.))), white, smoothstep(.30, .40, w)), front);
      float pit = exp(-a * a / .004); c = mix(c, dark, pit * smoothstep(.12, .0, w)); c *= .92; c += vec3(1., .85, .7) * .05 * smoothstep(.06, 0., min(vUv.y, 1. - vUv.y));
      gl_FragColor = vec4(c, 1.);
    }`)
  for (const s of [0, half]) add(grid(150, 14, (u, v) => { const a = u * last, p = wallAt(mix(inner(a), outer(a), v), a, s); return [p[0], p[1], 0] }), edge)

  // ---------- the nerve leaves through the disc
  const root = new Vector3(...wallAt(bowl + 0.2, Math.hypot(disc.x, disc.y) / bowl, Math.atan2(disc.x, disc.y))), run = new Vector3(0.86, 0.02, -0.5)
  add(grid(60, 40, (u, v) => { const a = v * Math.PI * 2, r = mix(0.95, 1.95, smooth(0, 0.18, u)) + 0.05 * Math.sin(v * 40), bow = u * u * 2.2; return [root.x + run.x * u * 17, root.y + Math.cos(a) * r - bow * 0.4, root.z + run.z * u * 17 + bow + Math.sin(a) * r * 0.9] }), paint(/* glsl */ `${light} void main() { vec3 v = normalize(cameraPosition - vP), n = facing(normalize(vN), v); float side = smoothstep(.02, .28, dot(n, v)); n = normalize(n + bumps(vec3(vUv.y * 60., vUv.x * 6., 2.)) * .22); float l = clamp(dot(n, KEY) * .55 + .45, 0., 1.); vec3 c = mix(vec3(.66, .50, .36), vec3(.82, .68, .50), cloud(vec3(vUv.y * 46., vUv.x * 5., 1.))) * (.05 + l * l); gl_FragColor = vec4(c * smoothstep(1., .45, vUv.x), smoothstep(1., .55, vUv.x) * side); }`, { transparent: true }))

  // ---------- cornea, iris, lens
  const cut = { value: 7.8 }, arc = (R: number, r: number) => R - Math.sqrt(R * R - r * r)
  const glassy = /* glsl */ `${light} vec4 glass(vec3 n, vec3 v, vec3 tint, float body) { n = facing(n, v); float e = 1. - clamp(dot(n, v), 0., 1.), rim = e * e * e, spot = pow(clamp(dot(n, normalize(KEY + v)), 0., 1.), 220.), bar = smoothstep(.93, .97, dot(reflect(-v, n), normalize(vec3(-.35, .8, .55)))); vec3 c = tint * (.20 + 1.3 * rim) + vec3(1., .96, .9) * (spot * 3. + bar * .30); return vec4(c, clamp(body + rim * .75 + spot + bar * .3, 0., 1.)); }`
  const cornea = paint(`${glassy} uniform float uCut; void main() { gl_FragColor = glass(normalize(vN), normalize(cameraPosition - vP), vec3(.55, .74, .92), .10); }`, { transparent: true, depthWrite: false, uniforms: { uCut: cut } }, false)
  add(grid(30, 60, (u, v) => { const r = u * 5.95; return [arc(7.8, r) - 12, r * Math.cos(v * half), -r * Math.sin(v * half)] }), cornea, 5)
  const slice = paint(/* glsl */ `
    ${light} uniform float uCut, uShown;
    void main() {
      float r = (vUv.x * 2. - 1.) * 5.95, w = vUv.y * (.55 + .16 * vUv.x * 0. + .012 * r * r), gone = max(0., (${rest.cornea.toFixed(1)} - sqrt(60.84 - r * r)) * 0. + uCut * (1. - r * r / 9.));
      float fibres = cloud(vec3(r * 2., w * 46., 1.)); vec3 c = mix(vec3(.30, .44, .56), vec3(.62, .78, .90), fibres) * .55; c = mix(c, vec3(.80, .62, .50), smoothstep(.055, .045, w) * .55); c += vec3(.6, .8, 1.) * .18 * smoothstep(.02, 0., .55 - w);
      if (w < gone) { float k = step(.5, fract((r * 9. + w * 26.) * .5)); c = mix(vec3(1., .55, .12), vec3(.55, .22, .03), k) * uShown; }
      gl_FragColor = vec4(c, w < gone ? uShown : mix(.62, 1., smoothstep(4.2, 5.95, abs(r))));
    }`, { transparent: true, uniforms: { uCut: { value: 0 }, uShown: { value: 0 } } }, false)
  add(grid(90, 24, (u, v) => { const r = (u * 2 - 1) * 5.95; return [arc(7.8, r) - 12 + v * (0.55 + 0.012 * r * r), r, 0.005] }), slice, 6)
  const pupilNow = duskPupil / 1.13 / 2, plane = 3.35
  const irisFace = paint(/* glsl */ `${light} ${irisGlsl} void main() { float t, l = clamp(dot(facing(normalize(vN), normalize(cameraPosition - vP)), KEY) * .55 + .45, 0., 1.); gl_FragColor = vec4(irisAt(vec2(-vP.z, vP.y), vec2(0.), t) * (.22 + 1.05 * l), 1.); }`, { uniforms: { uIris: { value: iris.map }, uPupil: { value: pupilNow } } }, false)
  add(grid(24, 90, (u, v) => { const r = mix(pupilNow, 5.95, u); return [plane - 0.28 * (1 - u) - 12, r * Math.cos(v * half), -r * Math.sin(v * half)] }), irisFace)
  const irisCut = paint(/* glsl */ `void main() { gl_FragColor = vec4(mix(vec3(.10, .03, .015), vec3(.34, .13, .05), cloud(vec3(vUv * vec2(30., 5.), 1.))) * (1. - .7 * smoothstep(.7, 1., vUv.y)), 1.); }`, {}, false)
  for (const s of [1, -1]) add(grid(30, 6, (u, v) => { const r = mix(pupilNow, 6.35, u), w = 0.2 + 0.28 * Math.sin(Math.min(1, u * 1.25) * Math.PI) ** 0.6; return [plane - 0.28 * (1 - u) - 12 + v * w, s * r, 0.004] }), irisCut)

  // The lens keeps its whole body, so that you see it swell. Its outline is recomputed whenever the eye refocuses.
  const steps = 72, spin = 72, lensAt3 = new Float32Array((steps + 1) * (spin + 1) * 3), lensUv = new Float32Array((steps + 1) * (spin + 1) * 2), lensFaces: number[] = [], lensShape = new BufferGeometry()
  for (let i = 0; i <= steps; i++) for (let k = 0; k <= spin; k++) { const p = i * (spin + 1) + k; lensUv.set([i / steps, k / spin], p * 2); if (i < steps && k < spin) lensFaces.push(p, p + 1, p + spin + 1, p + spin + 1, p + 1, p + spin + 2) }
  const lensPlace = new BufferAttribute(lensAt3, 3); lensPlace.setUsage(DynamicDrawUsage); lensShape.setAttribute('position', lensPlace); lensShape.setAttribute('uv', new BufferAttribute(lensUv, 2)); lensShape.setIndex(lensFaces); disposables.push(lensShape)
  const rimOf = (effort: number) => 4.55 - 0.05 * effort
  const moulded = { effort: -1 }
  /** Its change of shape is drawn twice as large as it is; the rays use the true one. */
  const mould = (now: ReturnType<typeof look>) => {
    if (Math.abs(now.effort - moulded.effort) < 0.004) return; moulded.effort = now.effort
    const t = now.lens, big = (x: number, y: number) => Math.max(4.75, 1 / (1 / y + 2 * (1 / x - 1 / y))), front = big(t.front, rest.front), back = Math.max(4.6, 1 / (1 / rest.back + 2 * (1 / t.back - 1 / rest.back))), chamber = rest.chamber + 2 * (t.chamber - rest.chamber), lens = rest.lens + 2 * (t.lens - rest.lens), a = rimOf(Math.min(5, now.effort)), f = arc(front, a), b = arc(back, a), gap = Math.max(0.12, lens - f - b)
    for (let i = 0; i <= steps; i++) { const t = i / steps; let r: number, s: number; if (t < 0.42) { r = a * Math.sin(t / 0.42 * Math.PI / 2); s = chamber + arc(front, r) } else if (t > 0.58) { r = a * Math.sin((1 - t) / 0.42 * Math.PI / 2); s = chamber + lens - arc(back, r) } else { const w = (t - 0.42) / 0.16 * Math.PI; r = a + Math.sin(w) * 0.34; s = chamber + f + gap * (0.5 - 0.5 * Math.cos(w)) } for (let k = 0; k <= spin; k++) { const q = k / spin * Math.PI * 2; lensAt3.set([s - 12, Math.cos(q) * r, Math.sin(q) * r], (i * (spin + 1) + k) * 3) } }
    lensPlace.needsUpdate = true; lensShape.computeVertexNormals()
    // The threads that hold it: tight while the eye rests, slack while it works.
    const at = threadsShape.getAttribute('position') as BufferAttribute; let j = 0
    for (let i = 0; i < 46; i++) { const q = i / 45 * half, slack = now.effort * 0.045, s0 = chamber + f + gap * (0.25 + 0.5 * ((i * 7) % 5) / 4), r0 = a + 0.3, s1 = 5.05 + 0.5 * ((i * 3) % 4) / 3, r1 = 6.75 - now.effort * 0.035; for (let k = 0; k < 12; k++) for (const t of [k / 12, (k + 1) / 12]) { const r = mix(r0, r1, t), sag = Math.sin(t * Math.PI) * slack; at.setXYZ(j++, mix(s0, s1, t) + sag - 12, r * Math.cos(q), -r * Math.sin(q) + 0.01) } }
    at.needsUpdate = true
  }
  const threadsShape = new BufferGeometry(); threadsShape.setAttribute('position', new BufferAttribute(new Float32Array(46 * 12 * 2 * 3), 3)); disposables.push(threadsShape)
  const lens = add(lensShape, paint(`${glassy} uniform float uWork; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP); vec4 g = glass(n, v, vec3(1., .74, .40), .10); g.rgb += vec3(1., .5, .14) * uWork * .10; gl_FragColor = g; }`, { transparent: true, depthWrite: false, uniforms: { uWork: { value: 0 } } }, false), 7)
  /** Thin lines that always face the viewer, as pairs of points turned into ribbons. */
  const beamMax = 1400, beamAt = new Float32Array(beamMax * 3), beamLook = new Float32Array(beamMax * 4), beamShape = new BufferGeometry(); for (const [name, data, size] of [['position', beamAt, 3], ['aLook', beamLook, 4]] as const) { const b = new BufferAttribute(data, size); b.setUsage(DynamicDrawUsage); beamShape.setAttribute(name, b) } disposables.push(beamShape)
  const beam = add(beamShape, paint('varying vec4 vLook; void main() { float a = vLook.x > 1.5 ? 1. : pow(clamp(1. - abs(vLook.x), 0., 1.), 1.4); gl_FragColor = vec4(mix(vec3(1., .46, .08), vec3(1., .74, .34), a) * a * vLook.y, 1.); }', { transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, vertexShader: 'attribute vec4 aLook; varying vec4 vLook; varying vec2 vUv; varying vec3 vP, vN; void main() { vUv = vec2(0.); vP = vN = position; vLook = aLook; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }' }), 8)
  const strings = new LineSegments(threadsShape, paint('void main() { gl_FragColor = vec4(.62, .50, .38, .55); }', { transparent: true }, false)); strings.frustumCulled = false; strings.renderOrder = 4; group.add(strings)

  // ---------- the clear jelly shows only as a sheen on the cut
  add(grid(80, 40, (u, v) => { const a = u * 2.2, r = inner(a) * (v * 2 - 1); return [middle + Math.cos(a) * bowl - 12, Math.sin(a) * r, -0.01] }), paint(`void main() { float s = smoothstep(.0, 1., vUv.y) * .5 + .3 * cloud(vec3(vP.xy * .3, 1.)); gl_FragColor = vec4(vec3(.55, .62, .78) * (.020 + .035 * s * s), 1.); }`, { transparent: true, depthWrite: false, blending: AdditiveBlending }), 3)

  // ---------- the glasses
  const specs = new Group(), specsShape = new BufferGeometry(), specsAt = new BufferAttribute(new Float32Array((40 + 1) * (spin + 1) * 3), 3), specsFaces: number[] = []; for (let i = 0; i < 40; i++) for (let k = 0; k < spin; k++) { const p = i * (spin + 1) + k; specsFaces.push(p, p + 1, p + spin + 1, p + spin + 1, p + 1, p + spin + 2) } specsAt.setUsage(DynamicDrawUsage); specsShape.setAttribute('position', specsAt); specsShape.setAttribute('uv', new BufferAttribute(new Float32Array((40 + 1) * (spin + 1) * 2), 2)); specsShape.setIndex(specsFaces); disposables.push(specsShape)
  const pane = paint(`${glassy} uniform float uShown; void main() { vec4 g = glass(normalize(vN), normalize(cameraPosition - vP), vec3(.62, .84, 1.), .07); gl_FragColor = vec4(g.rgb, g.a * uShown); }`, { transparent: true, depthWrite: false, uniforms: { uShown: { value: 0 } } }, false), wire = paint(`${light} uniform float uShown; void main() { vec3 v = normalize(cameraPosition - vP), n = facing(normalize(vN), v); float l = clamp(dot(n, KEY), 0., 1.); gl_FragColor = vec4(vec3(.95, .66, .30) * (.08 + .5 * l) + vec3(1., .9, .7) * pow(clamp(dot(n, normalize(KEY + v)), 0., 1.), 50.), uShown); }`, { transparent: true, uniforms: { uShown: (pane.uniforms.uShown!) } }, false), broad = 10.6
  const paneMesh = new Mesh(specsShape, pane), wireMesh = new Mesh(grid(90, 12, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2, r = broad + 0.32 * Math.cos(b); return [-vertex - 12 + 0.42 * Math.sin(b), Math.cos(a) * r, Math.sin(a) * r] }), wire); for (const m of [paneMesh, wireMesh]) { m.frustumCulled = false; m.renderOrder = 9; specs.add(m) } group.add(specs)
  const grind = { power: 99 }
  const shapeGlasses = (power: number) => { if (Math.abs(power - grind.power) < 0.01) return; grind.power = power; const curve = clamp(-power * 0.0021, -0.02, 0.02), n = 40; for (let i = 0; i <= n; i++) { const t = i / n, front = t < 0.5, r = broad * (front ? t * 2 : (1 - t) * 2), s = front ? -0.42 - 0.0065 * (broad * broad - r * r) * 0.35 : 0.42 - 0.0065 * (broad * broad - r * r) * 0.35, add_ = curve * r * r * (front ? -0.35 : 1) + (front ? 0 : 0.1); for (let k = 0; k <= spin; k++) { const a = k / spin * Math.PI * 2; specsAt.setXYZ(i * (spin + 1) + k, -vertex - 12 + s + add_, Math.cos(a) * r, Math.sin(a) * r) } } specsAt.needsUpdate = true; specsShape.computeVertexNormals() }

  // ---------- behind it all, the street far out of focus
  const back = add(new PlaneGeometry(2, 2), paint(/* glsl */ `${streetGlsl} uniform sampler2D uWide; void main() { vec2 at = vUv; vec3 c = vec3(0.); for (int i = 0; i < 32; i++) { float k = sqrt((float(i) + .5) / 32.) * .10, a = float(i) * 2.399963; c += min(textureLod(uWide, vec2(at.x * .7 + .15, at.y * .8 + .12) + vec2(cos(a) * .667, sin(a)) * k, 6.2).rgb, vec3(2.)); } c /= 32.; float d = length((at - vec2(.42, .46)) * vec2(1.2, 1.)); c = min(c, vec3(1.2)) * vec3(.13, .14, .20) * smoothstep(1.1, .1, d) + vec3(.010, .011, .018); gl_FragColor = vec4(c, 1.); }`, { depthTest: false, depthWrite: false, vertexShader: `${pass} void main() { vUv = uv; vP = vN = position; gl_Position = vec4(position.xy, 1., 1.); }` }), -10)

  // ---------- the light: a few rays and the glow between them, bent where the calculation bends them
  let count = 0
  const corner = (x: number, y: number, side: number, bright: number) => { beamAt.set([x - 12, y, 0.03], count * 3); beamLook.set([side, bright, 0, 0], count * 4); count++ }
  const line = (x0: number, y0: number, x1: number, y1: number, wide: number, bright0: number, bright1: number) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * wide, ny = (x1 - x0) / l * wide; corner(x0 + nx, y0 + ny, 1, bright0); corner(x0 - nx, y0 - ny, -1, bright0); corner(x1 + nx, y1 + ny, 1, bright1); corner(x1 + nx, y1 + ny, 1, bright1); corner(x0 - nx, y0 - ny, -1, bright0); corner(x1 - nx, y1 - ny, -1, bright1) }
  const sheet = (x0: number, a0: number, x1: number, a1: number, b0: number, b1: number) => { for (const s of [1, -1]) { corner(x0, 0, 2, b0); corner(x0, a0 * s, 2, b0 * 0.55); corner(x1, a1 * s, 2, b1 * 0.55); corner(x0, 0, 2, b0); corner(x1, a1 * s, 2, b1 * 0.55); corner(x1, 0, 2, b1) } }
  const blot = (x: number, y: number, rx: number, ry: number, bright: number) => { for (let k = 0; k < 20; k++) { const a = k / 20 * 6.28318, b = (k + 1) / 20 * 6.28318; corner(x, y, 0, bright); corner(x + Math.cos(a) * rx, y + Math.sin(a) * ry, 1, 0); corner(x + Math.cos(b) * rx, y + Math.sin(b) * ry, 1, 0) } }
  /** Heights of a ray that meets the cornea at height h, along the axis. */
  const way = (now: ReturnType<typeof look>, near: number, glasses: number, worn: boolean, cornea: number, length: number, h: number) => {
    const { chamber, lens: thick, front, back: behind } = now.lens, n = rest.media, v1 = now.into + (n - 1) / cornea * 1000, h1 = h * (1 - chamber / 1000 * v1 / n), v2 = v1 / (1 - chamber / 1000 / n * v1) + (rest.core - n) / front * 1000, h2 = h1 * (1 - thick / 1000 * v2 / rest.core)
    const start = -46, points: [number, number][] = [], from = arrive(near, 0)
    if (worn) { const hg = h * (1 + vertex / 1000 * now.into), before = -near / (1 - vertex / 1000 * near); points.push([start, hg * (1 + (-vertex - start) / 1000 * before)], [-vertex, hg]) } else points.push([start, h * (1 - start / 1000 * from)])
    points.push([arc(cornea, h), h], [chamber + arc(front, h1), h1], [chamber + thick - arc(behind, h2), h2])
    const last_ = points[points.length - 1]!, slope = -h2 / (now.meets - last_[0]); if (now.meets < length) points.push([now.meets, 0]); points.push([length, h2 + slope * (length - last_[0])]); return points
  }

  // ---------- the round window and the loupe
  const overlay = new Scene(), flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), page = drawBook(book.lines, book.heading); disposables.push(page)
  const loupe = new WebGLRenderTarget(420, 420, { type: HalfFloatType, samples: detail < 1 ? 2 : 4, minFilter: LinearFilter }), close = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60); disposables.push(loupe)
  const windowPaint = new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, defines: { TAPS: detail < 1 ? 64 : 120 },
    uniforms: { uFar: { value: street.far }, uBook: { value: page }, uCircle: { value: new Vector3() }, uSmall: { value: new Vector3() }, uSpot: { value: new Vector2() }, uSmallSpot: { value: new Vector2() }, uSize: { value: new Vector2(1, 1) }, uBlurFar: { value: 0 }, uBlurNear: { value: 0 }, uHeld: { value: 0 }, uLoupe: { value: loupe.texture }, uShow: { value: 1 }, uShift: { value: new Vector2() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      ${streetGlsl} ${film} uniform sampler2D uFar, uBook, uLoupe; uniform vec3 uCircle, uSmall; uniform vec2 uSpot, uSmallSpot, uSize, uShift; uniform float uBlurFar, uBlurNear, uHeld, uShow; varying vec2 vUv;
      const float REACH = .186;                                     // tangent of 10.5 degrees: half the width of the window
      vec4 bookAt(vec2 t, float lod) { vec2 uv = vec2(t.x / .34 + .5, (t.y + .205 + (1. - uHeld) * .2) / .2125); vec2 d = min(uv, 1. - uv); return d.x < 0. || d.y < 0. ? vec4(0.) : textureLod(uBook, uv, lod); }
      /* Every point of light becomes an even disc as wide as pupil × defocus. */
      vec3 seen(vec2 t) {
        vec3 sum = vec3(0.); vec4 near = vec4(0.); float r = uBlurFar * .5, rn = uBlurNear * .5, px = 1200. / .5359, lod = log2(max(1., r * px * 2.2 / sqrt(float(TAPS)))), lodN = log2(max(1., rn * 1024. / .34 * 2.2 / sqrt(float(TAPS))));
        for (int i = 0; i < TAPS; i++) { float k = sqrt((float(i) + .5) / float(TAPS)), a = float(i) * 2.399963; vec2 o = vec2(cos(a), sin(a)) * k; sum += textureLod(uFar, onFar(t + o * r), lod).rgb; if (uHeld > .01) near += bookAt(t + o * rn, lodN); }
        sum /= float(TAPS); near /= float(TAPS); return sum * 1.35 * (1. - near.a) + near.rgb * .62;
      }
      float cone(vec2 p, vec2 from, vec3 c) { vec2 d = c.xy - from; float l = length(d); d /= l; vec2 q = p - from; float s = dot(q, d), w = abs(dot(q, vec2(-d.y, d.x))), edge = s / l * c.z; return step(0., s) * smoothstep(1.4, .0, abs(w - edge)) * smoothstep(l, l * .4, s) + step(0., s) * step(s, l) * step(w, edge) * .10; }
      void main() {
        vec2 p = vUv * uSize; vec4 o = vec4(0.);
        float c1 = cone(p, uSpot, uCircle) * .30 * uShow; o = vec4(vec3(1., .78, .5) * c1, c1 * .0);
        float c2 = cone(p, uSmallSpot, uSmall) * .22 * uShow; o.rgb += vec3(.8, .85, 1.) * c2;
        vec2 q = (p - uSmall.xy) / uSmall.z; float d = length(q);
        if (d < 1.05) { vec3 c = screen(develop(textureLod(uLoupe, q * .5 + .5, 0.).rgb * 1.15)); c *= 1. - .35 * smoothstep(.7, 1., d); float rim = smoothstep(.035, .0, abs(d - 1.)); c = mix(c, vec3(.86, .82, .76), rim); float a = smoothstep(1.03, 1.0, d); o = mix(o, vec4(c, 1.), a); }
        q = (p - uCircle.xy) / uCircle.z; d = length(q);
        float shade = smoothstep(1.18, .98, d) * .55; o = vec4(o.rgb * (1. - shade), max(o.a, shade));
        if (d < 1.03) { float bulge = 1. + .05 * d * d; vec3 c = screen(develop(seen(q * REACH * bulge + vec2(.002, .038) + uShift))); c *= 1. - .30 * smoothstep(.72, 1., d); float rim = smoothstep(.014, .0, abs(d - 1.)); c = mix(c, vec3(1., .80, .52), rim * .9); float a = smoothstep(1.012, 1.0, d); o = mix(o, vec4(c, 1.), a); }
        gl_FragColor = o;
      }`, premultipliedAlpha: true,
  })
  const windowMesh = new Mesh(new PlaneGeometry(2, 2), windowPaint); windowMesh.frustumCulled = false; overlay.add(windowMesh); disposables.push(windowPaint, windowMesh.geometry, back.geometry)

  const at = new Vector3(0.9, 0, 0), spot = new Vector3(), state = { length: control.set.length, near: control.set.near, glasses: 0, cut: 0, worn: 0, held: 0, clock: 0, clear: 0, loupeX: 24, loupeTall: 3 }, seenAs = { value: look({ length: rest.length, near: 0, glasses: 0, pupil: duskPupil }) }
  const place = {
    group, get now() { return seenAs.value },
    shot(size: Parameters<Place['shot']>[0]) { const { eye } = layout(size), fov = 22, tall = size.height / eye.mm; return { at, distance: tall / 2 / Math.tan(fov * Math.PI / 360), yaw: size.upright ? -0.30 : -0.36, pitch: 0.13, x: eye.x / size.width, y: eye.y / size.height, fov, open: 0, pace: 3, turn: [0.42, 0.5, 0.6] as const, near: [-0.1, 0.7] as const } },
    update(delta: number, _camera: PerspectiveCamera, size: Parameters<Place['shot']>[0]) {
      const s = control.set, quick = delta === 0 ? 0 : 1; state.clock += delta
      for (const key of ['length', 'near', 'glasses', 'cut'] as const) state[key] = quick ? damp(state[key], s[key], 11, delta) : state[key]
      state.worn = damp(state.worn, s.step === 'glasses' ? 1 : 0, 6, delta); state.held = damp(state.held, s.step === 'near' ? 1 : 0, 6, delta)
      const flat_ = laser(state.cut), now = look({ length: state.length, near: state.near, glasses: state.glasses, cornea: flat_.cornea, pupil: duskPupil }); seenAs.value = now
      uLong.value = state.length - rest.length; shared.uSmear.value = Math.log2(1 + now.blur * 820) * 1.1; shared.uSeconds.value = state.clock; mould(now); shapeGlasses(state.glasses); specs.visible = state.worn > 0.01; pane.uniforms.uShown!.value = state.worn; (lens.material as ShaderMaterial).uniforms.uWork!.value = now.effort / 5
      slice.uniforms.uCut!.value = flat_.depth / 1000; slice.uniforms.uShown!.value = s.step === 'laser' ? 1 : 0.0
      count = 0; const rays = 4, h0 = duskPupil / 2 * 0.98, worn = state.worn > 0.5
      const outer_ = way(now, state.near, state.glasses, worn, flat_.cornea, state.length, h0); for (let i = 1; i < outer_.length; i++) { const p = outer_[i - 1]!, q = outer_[i]!; sheet(p[0], p[1], q[0], q[1], i === 1 ? 0 : 0.10, i >= outer_.length - 2 ? 0.26 : 0.12) }
      for (let k = -rays; k <= rays; k++) { const points = way(now, state.near, state.glasses, worn, flat_.cornea, state.length, h0 * k / rays); for (let i = 1; i < points.length; i++) line(...points[i - 1]!, ...points[i]!, 0.075, i === 1 ? 0 : 0.42, 0.42) }
      const wide = Math.abs(outer_[outer_.length - 1]![1]); if (now.meets < state.length + 0.4) blot(Math.min(now.meets, state.length), 0, 0.75, 0.75, 1.1); blot(state.length - 0.04, 0, 0.16, wide + 0.16, 0.9)
      for (const name of ['position', 'aLook']) (beamShape.getAttribute(name) as BufferAttribute).needsUpdate = true; beamShape.setDrawRange(0, count); void beam; void size
      const cornea_ = s.step === 'laser', gap = Math.abs(state.length - Math.min(now.meets, state.length + 1)); state.loupeX = damp(state.loupeX, cornea_ ? 0.24 : state.length - gap * 0.42 + 0.1, 8, delta); state.loupeTall = damp(state.loupeTall, cornea_ ? 0.78 : Math.max(2, gap * 1.25 + 1.5), 6, delta)
    },
    over(size: Parameters<Place['shot']>[0], dpr: number, camera: PerspectiveCamera) {
      const { view, loupe: small } = layout(size, control.set.step === 'glasses'), u = windowPaint.uniforms, s = control.set, now = seenAs.value
      // The loupe looks at the same model straight from the side.
      close.position.set(state.loupeX - 12, 0, 40); close.top = state.loupeTall / 2; close.bottom = -close.top; close.right = close.top; close.left = -close.top; close.updateProjectionMatrix(); close.lookAt(state.loupeX - 12, 0, 0); close.updateMatrixWorld()
      const auto = gl.autoClear; back.visible = false; lens.visible = false; gl.setRenderTarget(loupe); gl.autoClear = true; gl.render(scene, close); gl.setRenderTarget(null); back.visible = lens.visible = true
      const project = (x: number, out: Vector2) => { spot.set(x - 12, 0, 0).project(camera); return out.set((spot.x + 1) / 2 * size.width, (spot.y + 1) / 2 * size.height) }
      project(state.length, u.uSpot!.value as Vector2); project(s.step === 'laser' ? 0.2 : state.loupeX, u.uSmallSpot!.value as Vector2)
      ;(u.uCircle!.value as Vector3).set(view.x, size.height - view.y, view.r); (u.uSmall!.value as Vector3).set(small.x, size.height - small.y, small.r); (u.uSize!.value as Vector2).set(size.width, size.height)
      u.uBlurFar!.value = blurAt(now, 0, state.glasses, duskPupil); u.uBlurNear!.value = blurAt(now, 3, state.glasses, duskPupil); u.uHeld!.value = smooth(0, 1, state.held); (u.uShift!.value as Vector2).set(Math.sin(state.clock * 0.31) * 0.0016, Math.sin(state.clock * 0.43 + 1) * 0.0012); void dpr
      gl.autoClear = false; gl.render(overlay, flat); gl.autoClear = auto
    },
    pins(camera: PerspectiveCamera, size: Parameters<Place['shot']>[0]) {
      if (size.low || (size.upright && size.height < 720)) return [] // no room beside the readings
      // The names stand in the dark beside the eye, each with a line to its part.
      const long = control.set.length - rest.length, flat_ = (x: number, y: number, z: number) => { spot.set(x, y, z).project(camera); return { x: (spot.x + 1) / 2 * size.width, y: (1 - spot.y) / 2 * size.height } }
      const names: readonly (readonly [id: string, side: 'left' | 'right' | 'before', name: readonly [number, number, number], part: readonly [number, number, number]])[] = size.upright
        ? [['cornea', 'before', [-13.6, -6.2, 0], [-10.7, -4.4, 0]], ['lens', 'before', [-10.7, -9.7, 0], [-6.7, -3.9, 0]]]
        : [['cornea', 'left', [-13.6, -8.6, 0], [-10.6, -4.5, 0]], ['lens', 'left', [-9.8, -12.4, 0], [-6.7, -3.9, 0]], ['retina', 'right', [11.6 + long, -11, 0], [8.7 + long, -7.6, 0]], ['nerve', 'right', [18.2 + long, -5.4, -4], [17.4 + long, .5, -3]]]
      return names.map(([id, side, name, part]) => ({ id, side, ...flat_(...name), to: flat_(...part) }))
    },
    mood: () => ({ gain: 1.15, glow: 0.5 }),
    dispose() { for (const d of disposables) d.dispose() },
  }
  return place
}
