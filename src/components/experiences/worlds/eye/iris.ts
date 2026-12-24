/**
 * The iris is a muscle under a net of fibres, a tenth of a millimetre and less across. The net is drawn once, strand by strand,
 * into a map of heights: around the eye from left to right, from the edge of the pupil (bottom) out to the white (top).
 * Holes open where strands part (the crypts), and a zigzag ridge, the collarette, runs around a third of the way out.
 */
import { BufferAttribute, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoColorSpace, OrthographicCamera, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three'
import { noise } from './glsl'
import { dice } from './math'

const holes = 44
export function createIris(gl: WebGLRenderer, detail: number) {
  const width = detail < 1 ? 2048 : 4096, height = detail < 1 ? 384 : 640, d = dice(11)
  const target = new WebGLRenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, colorSpace: NoColorSpace, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, anisotropy: 4 })
  // angle, start, end, width in mm | height, tone, how far it runs sideways, seed | kind
  const rows: number[][] = []
  const add = (angle: number, from: number, to: number, wide: number, tall: number, side = 0, kind = 0, seed = d.from(0, 60)) => rows.push([angle, from, to, wide, tall, d(), side, seed, kind])
  for (let i = 0; i < 4600; i++) add(d.from(0, 6.2832), d.from(0.16, 0.5), d.from(0.7, 1.05), d.from(0.012, 0.03), d.from(0.18, 0.5), d.bell() * 0.02)
  // Strands come in loose ropes.
  for (let i = 0; i < 330; i++) { const at = d.from(0, 6.2832), seed = d.from(0, 60), from = d.from(0.25, 0.36), tall = d.from(0.5, 0.86), side = d.bell() * 0.05; for (let k = 0, n = 2 + d() * 6; k < n; k++) add(at + d.bell() * 0.017, from + d.from(-0.03, 0.05), d.from(0.72, 1.06), d.from(0.02, 0.055), tall + d.from(-0.12, 0.08), side + d.bell() * 0.02, 1, seed + d.from(-0.5, 0.5)) }
  for (let i = 0; i < 560; i++) add(d.from(0, 6.2832), d.from(0.3, 0.55), d.from(0.65, 1), d.from(0.012, 0.035), d.from(0.5, 0.84), d.bell() * 0.11, 1)
  for (let i = 0; i < 1500; i++) add(d.from(0, 6.2832), -0.02, d.from(0.2, 0.36), d.from(0.012, 0.034), d.from(0.3, 0.58), d.bell() * 0.012, 2)
  for (let i = 0; i < 330; i++) { const t = 0.3 + d.bell() * 0.018; add(d.from(0, 6.2832), t, t + d.from(-0.05, 0.05), d.from(0.02, 0.06), d.from(0.6, 0.86), (d() < 0.5 ? -1 : 1) * d.from(0.05, 0.17), 3) }
  for (let i = 0; i < 128; i++) add(i / 128 * 6.2832 + d.bell() * 0.008, -0.03, d.from(0.018, 0.04), d.from(0.07, 0.11), d.from(0.5, 0.72), 0, 4)

  const steps = 30, ribbon = new InstancedBufferGeometry(), at = new Float32Array((steps + 1) * 6), index: number[] = []
  for (let i = 0; i <= steps; i++) for (let k = 0; k < 2; k++) at.set([i / steps, k * 2 - 1, 0], (i * 2 + k) * 3)
  for (let i = 0; i < steps; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  ribbon.setAttribute('position', new BufferAttribute(at, 3)); ribbon.setIndex(index); ribbon.instanceCount = rows.length
  const pack = (name: string, from: number, size: number) => ribbon.setAttribute(name, new InstancedBufferAttribute(new Float32Array(rows.flatMap(row => row.slice(from, from + size))), size))
  pack('aPath', 0, 4); pack('aLook', 4, 4); pack('aKind', 8, 1)

  const crypts = Array.from({ length: holes }, (_, i) => i < 27 ? new Vector3(d.from(0, 6.2832), d.from(0.36, 0.5), d.from(0.07, 0.21)) : new Vector3(d.from(0, 6.2832), d.from(0.6, 0.88), d.from(0.05, 0.13)))
  const strands = new ShaderMaterial({
    uniforms: { uShift: { value: 0 }, uHole: { value: crypts } }, blending: NoBlending, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aPath, aLook; attribute float aKind; uniform float uShift; uniform vec3 uHole[${holes}];
      varying float vSide, vAlong, vTall, vTone, vKind;
      vec2 path(float s) {
        float t = mix(aPath.y, aPath.z, s), a = aPath.x + aLook.z * (s + (aKind > .5 ? .22 * sin(s * 6.2 + aLook.w) : 0.));
        a += (.016 * sin(t * 11. + aLook.w) + .009 * sin(t * 27. + aLook.w * 1.7)) * smoothstep(0., .3, t);
        if (aKind > 2.5 && aKind < 3.5) t += .022 * sin(a * 23.) + .016 * sin(a * 9. + 1.) + .05 * sin(s * 3.14159) * sin(aLook.w * 9.);
        float mid = 2.1 + 3.8 * t;
        // Strands bend around the holes instead of crossing them.
        for (int i = 0; i < ${holes}; i++) {
          float off = mod(a - uHole[i].x + 3.14159, 6.28318) - 3.14159; vec2 q = vec2(off * mid, (t - uHole[i].y) * 3.9); float r = uHole[i].z;
          a += sign(off + 1e-5) * r * .95 * exp(-q.y * q.y / (r * r * 5.5)) * exp(-q.x * q.x / (r * r * 5.)) / mid;
        }
        return vec2(a, t);
      }
      vec2 flat_(vec2 p) { return vec2(p.x * (2.1 + 3.8 * p.y), p.y * 3.9); }
      void main() {
        float s = position.x; vec2 p = path(s), a = flat_(path(s - .02)), b = flat_(path(s + .02)), run = normalize(b - a + 1e-6), side = vec2(-run.y, run.x) * position.y * aPath.w * (aKind > 3.5 ? 1. : (.55 + .45 * sin(s * 3.14159)));
        p += side / vec2(2.1 + 3.8 * p.y, 3.9);
        vSide = position.y; vAlong = s; vTall = aLook.x; vTone = aLook.y; vKind = aKind;
        gl_Position = vec4((p.x / 6.28318 + uShift) * 2. - 1., p.y * 2. - 1., 0., 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float vSide, vAlong, vTall, vTone, vKind;
      void main() {
        float round = sqrt(max(0., 1. - vSide * vSide)), ends = smoothstep(0., .16, vAlong) * smoothstep(1., .8, vAlong);
        if (vKind > 3.5) ends = smoothstep(1., .5, vAlong);
        float h = vTall * mix(.45, 1., ends) * (.70 + .30 * round);
        gl_FragColor = vec4(h, vTone, vKind * .25, 1.); gl_FragDepth = clamp(1. - h * .9, 0., 1.);
      }`,
  })
  const floorPaint = new ShaderMaterial({
    depthWrite: true, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${noise} varying vec2 vUv; void main() { float a = vUv.x * 6.28318; vec3 p = vec3(cos(a), sin(a), 0.) * (2.1 + 3.8 * vUv.y); float h = .10 + .16 * clouds(p * 3.) + .05 * cloud(vec3(p.xy * 14., vUv.y * 3.)); gl_FragColor = vec4(h, cloud(p * 5.), 0., 1.); gl_FragDepth = 1. - h * .9; }`,
  })
  const sheet = new PlaneGeometry(2, 2), ground = new Mesh(sheet, floorPaint), net = new Mesh(ribbon, strands), stage = new Scene(), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  ground.frustumCulled = net.frustumCulled = false; ground.renderOrder = -1; stage.add(ground, net)
  const before = gl.getRenderTarget(), auto = gl.autoClear
  gl.setRenderTarget(target); gl.autoClear = false; gl.clear()
  const minted = target.texture.generateMipmaps; target.texture.generateMipmaps = false
  for (const shift of [0, 1, -1]) { strands.uniforms.uShift!.value = shift; ground.visible = shift === 0; if (shift === -1) target.texture.generateMipmaps = minted; gl.render(stage, eye) }
  gl.autoClear = auto; gl.setRenderTarget(before)
  ribbon.dispose(); sheet.dispose(); strands.dispose(); floorPaint.dispose()
  return { map: target.texture, size: [width, height] as const, dispose() { target.dispose() } }
}

/** Reading the map: `relief` gives the height of the iris at a point of its plane, in millimetres from its middle. */
export const irisGlsl = /* glsl */ `
  uniform sampler2D uIris; uniform vec2 uIrisSize; uniform float uPupil, uFine;
  const float RIM = 5.95;
  vec4 strandAt(vec2 q) { float r = length(q), t = (r - uPupil) / (RIM - uPupil); float lod = log2(max(uIrisSize.x / (6.28318 * max(r, .8)), uIrisSize.y / (RIM - uPupil)) / uFine); return textureLod(uIris, vec2(atan(q.y, q.x) / 6.28318 + .5, clamp(t, .002, .998)), max(0., lod)); }
  float lowAt(vec2 q, float lod) { float r = length(q); return textureLod(uIris, vec2(atan(q.y, q.x) / 6.28318 + .5, clamp((r - uPupil) / (RIM - uPupil), .01, .99)), lod).r; }
  float bow(float r) { float t = clamp((r - uPupil) / (RIM - uPupil), 0., 1.); return .42 * (1. - t) * (1. - t * .3) - .16 * smoothstep(.09, 0., t); }
  float relief(vec2 q) { return bow(length(q)) + TALL * strandAt(q).r; }
  vec3 pigment(vec4 s, float t, vec2 q) {
    float spot = clouds(vec3(q * .9, 3.)), fleck = smoothstep(.62, .72, cloud(vec3(q * 2.6, 9.)));
    vec3 deep = vec3(.050, .015, .0055), honey = vec3(.40, .145, .022), gold = vec3(.66, .335, .080), moss = vec3(.115, .098, .038), earth = vec3(.165, .056, .016);
    vec3 outer = mix(mix(earth, moss, smoothstep(.35, .7, spot + .22 * t)), honey * .8, smoothstep(.5, 1., s.g) * .55);
    vec3 inner = mix(honey, gold, s.g * .8);
    vec3 c = mix(inner, outer, smoothstep(.30, .72, t + (spot - .5) * .42));
    c = mix(c, vec3(.36, .10, .018), smoothstep(.27, .12, t) * .7);
    c = mix(c, gold, smoothstep(.62, .85, s.b) * smoothstep(.9, .74, s.b) * .55);
    c = mix(c, deep, fleck * .5 * smoothstep(.35, .6, t));
    c = mix(deep, c, smoothstep(.02, .55, s.r));
    c = mix(c, deep * .7, smoothstep(.045, .015, t));
    return mix(c, vec3(.018, .012, .012), smoothstep(.86, 1.02, t + (spot - .5) * .1));
  }
`
