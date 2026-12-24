/** Sheep Meadow in Central Park, New York, and what lies around it: aerial pictures one inside the other, houses drawn from their outlines, and trees. Metres; east is +x, north is -z. The whole may be turned; everything here is worked out before that. */
import * as T from 'three'
import type { Pictures } from './stage'

export type CityFiles = { a: string; b: string; c: string; d: string; e: string; shapes: string }
/** Widths of the pictures in metres. */
export const WIDE = { a: 560, b: 1800, c: 7200, d: 24000, e: 150000 }
export const AERIAL = /* glsl */`uniform sampler2D uA, uB, uC, uD, uE; uniform vec4 uHave; uniform float uHaveE;
float within(vec2 uv) { vec2 q = abs(uv - .5); return 1. - smoothstep(.44, .495, max(q.x, q.y)); }
vec3 aerial(vec2 p) {
  vec2 q = vec2(p.x, p.y); vec3 c = mix(vec3(.02, .05, .06), texture2D(uE, clamp(q / ${WIDE.e.toFixed(1)} + .5, 0., 1.)).rgb, uHaveE);
  vec2 d = q / ${WIDE.d.toFixed(1)} + .5, e = q / ${WIDE.c.toFixed(1)} + .5, f = q / ${WIDE.b.toFixed(1)} + .5, g = q / ${WIDE.a.toFixed(1)} + .5;
  c = mix(c, texture2D(uD, d).rgb, within(d) * uHave.w); c = mix(c, texture2D(uC, e).rgb, within(e) * uHave.z); c = mix(c, texture2D(uB, f).rgb, within(f) * uHave.y); return mix(c, texture2D(uA, g).rgb, within(g) * uHave.x);
}`
export const aerialUniforms = () => ({ uA: { value: null as T.Texture | null }, uB: { value: null as T.Texture | null }, uC: { value: null as T.Texture | null }, uD: { value: null as T.Texture | null }, uE: { value: null as T.Texture | null }, uHave: { value: new T.Vector4() }, uHaveE: { value: 0 } })
/** Orbits, at the scale of the ball. */
const ORBITS = /* glsl */`float orbits(float r) {
  float w = fwidth(r) * 1.05, line = 0.; float o[9]; o[0] = 9.99; o[1] = 18.67; o[2] = 25.80; o[3] = 39.32; o[4] = 134.3; o[5] = 246.1; o[6] = 495.2; o[7] = 775.9; o[8] = 4454.;
  for (int i = 0; i < 9; i++) { float d = abs(r - o[i]); line += (1. - smoothstep(w * .5, w * 1.5, d)) + .30 * exp(-d / (w * 6.)); } return min(line, 1.2);
}`
export const HAZE = /* glsl */`uniform float uDusk; uniform vec3 uEye;
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.), west = pow(clamp(dot(normalize(vec3(d.x, 0., d.z) + 1e-4), vec3(-.86, 0., -.5)) * .5 + .5, 0., 1.), 3.);
  vec3 c = mix(mix(vec3(.085, .10, .16), vec3(.52, .22, .11), west), vec3(.030, .055, .13), 1. - exp(-up * 5.)); return mix(c, vec3(.005, .010, .028), 1. - exp(-up * 1.9)) * uDusk;
}
vec3 hazed(vec3 c, vec3 at) { vec3 v = at - uEye; float d = length(v); vec3 air = skyAt(normalize(vec3(v.x, .02 * d, v.z))); return mix(c, air, (1. - exp(-d / 7000.)) * exp(-uEye.y / 900.)); }`

export class City {
  readonly group = new T.Group()
  readonly uniforms = { ...aerialUniforms(), uDusk: { value: 1 }, uEye: { value: new T.Vector3() }, uRings: { value: 0 }, uClose: { value: 1 }, uTime: { value: 0 } }
  private things: { dispose(): void }[] = []
  private closed = false
  constructor(private pictures: Pictures, private files: CityFiles, private thin: boolean) {
    const sky = new T.Mesh(new T.SphereGeometry(1, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: this.uniforms, vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vAt; ${HAZE} void main() { gl_FragColor = vec4(skyAt(normalize(vAt)), 1.); }` }))
    sky.renderOrder = -10; sky.frustumCulled = false; sky.name = 'sky'; this.group.add(sky); this.things.push(sky.geometry, sky.material)
    fetch(files.shapes).then(r => { if (!r.ok) throw new Error('shapes'); return r.arrayBuffer() }).then(b => { if (!this.closed) this.build(b) }).catch(() => {})
  }
  private build(buffer: ArrayBuffer) {
    const view = new DataView(buffer), count = view.getUint16(0, true), trees = view.getUint16(2, true); let at = 4
    const ground = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform float uRings, uClose; varying vec3 vAt; ${ORBITS} ${AERIAL} ${HAZE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1)), f.x), f.y); }
void main() {
  vec2 p = vec2(vAt.x, vAt.z); vec3 c = aerial(p);
  // Seen from the grass the pictures are far too coarse: the pitch is drawn.
  float near = uClose * (1. - smoothstep(70., 130., length(p)));
  float turf = noise(p * 2.) * .35 + noise(p * 9.) * .35 + noise(p * 70.) * .3, mown = smoothstep(-.1, .1, sin(p.x * .57)) * .16 + .92;
  vec3 grass = vec3(.018, .052, .020) * (.55 + .9 * turf) * mown; float r = length(p); grass += vec3(1., .46, .12) * (.020 / (r * r + .05)) * vec3(.32, .42, .20) * (.5 + turf);
  c = mix(c, grass, near);
  c = hazed(c, vAt) + vec3(1., .66, .28) * orbits(r) * uRings * .62;
  gl_FragColor = vec4(c, 1.);
}` })
    const land = new T.Mesh(new T.PlaneGeometry(400000, 400000, 60, 60).rotateX(-Math.PI / 2), ground); land.renderOrder = -1; this.group.add(land); this.things.push(land.geometry, ground)
    // The same lines once more, faintly, over whatever stands in their way.
    const rings = new T.Mesh(new T.PlaneGeometry(9600, 9600, 24, 24).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, uniforms: this.uniforms, vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float uRings; varying vec3 vAt; ${ORBITS} void main() { gl_FragColor = vec4(vec3(1., .66, .28) * orbits(length(vAt.xz)) * uRings * .42, 1.); }` }))
    rings.renderOrder = 20; rings.name = 'rings'; this.group.add(rings); this.things.push(rings.geometry, rings.material)

    const pos: number[] = [], nor: number[] = [], wall: number[] = [], middle: number[] = [], index: number[] = [], roof: number[] = [], top: number[] = [], ri: number[] = []
    for (let n = 0; n < count; n++) {
      const low = view.getUint16(at, true) / 10, high = view.getUint16(at + 2, true) / 10, points = view.getUint16(at + 4, true); at += 6
      const q: T.Vector2[] = []; let cx = 0, cy = 0; for (let i = 0; i < points; i++, at += 4) { const x = view.getInt16(at, true) / 10, y = view.getInt16(at + 2, true) / 10; q.push(new T.Vector2(x, y)); cx += x / points; cy += y / points }
      let run = 0; const seed = (n * 7.13) % 97
      for (let i = 0; i < points; i++) {
        const a = q[i], b = q[(i + 1) % points], l = a.distanceTo(b); if (l < .3) continue
        const k = pos.length / 3, nx = (b.y - a.y) / l, ny = -(b.x - a.x) / l
        for (const [v, y, u] of [[a, low, run], [b, low, run + l], [b, low + high, run + l], [a, low + high, run]] as const) { pos.push(v.x, y, -v.y); nor.push(nx, 0, -ny); wall.push(u, y, seed, low + high); middle.push(cx, -cy) }
        index.push(k, k + 1, k + 2, k, k + 2, k + 3); run += l
      }
      const k = roof.length / 3; for (const v of q) { roof.push(v.x, low + high, -v.y); top.push(cx, -cy) }
      for (const [a, b, c] of T.ShapeUtils.triangulateShape(q, [])) ri.push(k + a, k + b, k + c)
    }
    const walls = new T.BufferGeometry(); walls.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); walls.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); walls.setAttribute('wall', new T.Float32BufferAttribute(wall, 4)); walls.setAttribute('middle', new T.Float32BufferAttribute(middle, 2)); walls.setIndex(index)
    const facade = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: this.uniforms, vertexShader: 'attribute vec4 wall; attribute vec2 middle; varying vec4 vWall; varying vec2 vMiddle; varying vec3 vAt, vN; void main() { vWall = wall; vMiddle = middle; vN = normal; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform float uClose; varying vec4 vWall; varying vec2 vMiddle; varying vec3 vAt, vN; ${AERIAL} ${HAZE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 stone = mix(vec3(.17, .165, .16), vec3(.24, .19, .15), hash(vec2(vWall.z, 3.))) * (.55 + .8 * hash(vec2(vWall.z, 9.)));
  float light = .30 + .30 * clamp(dot(vN, vec3(-.8, 0., -.5)), 0., 1.) + .10 * clamp(vWall.y / 90., 0., 1.); vec3 c = stone * light * vec3(.62, .74, 1.);
  // Windows; far away they melt into an even glow.
  vec2 size = vec2(2.9 + 1.6 * hash(vec2(vWall.z, 5.)), 3.1), g = vWall.xy / size, id = floor(g), f = fract(g), w = fwidth(g); float lit = step(.66 - .20 * hash(vec2(vWall.z, 1.)), hash(id + vWall.z)), many = clamp(max(w.x, w.y) * 1.3 - .25, 0., 1.);
  float pane = smoothstep(.16, .22, f.x) * smoothstep(.84, .78, f.x) * smoothstep(.22, .30, f.y) * smoothstep(.82, .74, f.y);
  vec3 warm = mix(vec3(1., .62, .28), vec3(.92, .95, 1.), step(.72, hash(id * 1.7 + vWall.z + 4.))) * (.35 + .9 * hash(id + vWall.z * 2.));
  float floors = step(vWall.y, vWall.w - 1.5) * step(2.5, vWall.y);
  c = mix(c, c * .5, pane * (1. - many) * floors) + mix(warm * lit * pane, vec3(.95, .68, .40) * .085, many) * floors * (.95 + 1.9 * uClose);
  c += vec3(1., .72, .42) * .16 * exp(-vWall.y / 5.);
  gl_FragColor = vec4(hazed(c, vAt), 1.);
}` })
    const roofs = new T.BufferGeometry(); roofs.setAttribute('position', new T.Float32BufferAttribute(roof, 3)); roofs.setAttribute('middle', new T.Float32BufferAttribute(top, 2)); roofs.setIndex(ri)
    const lid = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: this.uniforms, vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vAt; ${AERIAL} ${HAZE} void main() { gl_FragColor = vec4(hazed(aerial(vAt.xz) * 1.08 + .006, vAt), 1.); }` })
    const houses = new T.Mesh(walls, facade), lids = new T.Mesh(roofs, lid); houses.name = 'houses'; lids.name = 'houses'; this.group.add(houses, lids); this.things.push(walls, facade, roofs, lid)

    // Trees: one lumpy crown, drawn thousands of times.
    const crown = new T.IcosahedronGeometry(1, this.thin ? 1 : 2), cp = crown.attributes.position, round = new Float32Array(cp.count * 3)
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), k = 1 + .15 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y * 2.9) + .06 * Math.sin(x * 8 - z * 7 + y * 6); cp.setXYZ(i, x * k, y * k, z * k); round.set([x, y, z], i * 3) }
    const wood = new T.InstancedBufferGeometry(); wood.setAttribute('position', cp); wood.setAttribute('normal', new T.BufferAttribute(round, 3)); wood.instanceCount = this.thin ? Math.floor(trees * .7) : trees
    const spot = new Float32Array(trees * 4), tint = new Uint8Array(trees * 4)
    for (let i = 0; i < trees; i++, at += 9) { spot.set([view.getInt16(at, true) / 10, view.getInt16(at + 2, true) / 10, view.getUint8(at + 4) / 10, view.getUint8(at + 5) / 5], i * 4); tint.set([view.getUint8(at + 6), view.getUint8(at + 7), view.getUint8(at + 8), (i * 61) % 255], i * 4) }
    wood.setAttribute('spot', new T.InstancedBufferAttribute(spot, 4)); wood.setAttribute('tint', new T.InstancedBufferAttribute(tint, 4, true))
    const leaves = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: 'attribute vec4 spot, tint; varying vec3 vAt, vN, vP; varying vec4 vTint; void main() { float a = tint.a * 6.28, c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); vec3 p = position; p.xz = m * p.xz; vN = normal; vN.xz = m * vN.xz; vP = p; vTint = tint; vAt = vec3(spot.x + p.x * spot.z, spot.w * (.56 + .46 * p.y), -spot.y + p.z * spot.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`uniform float uClose; varying vec3 vAt, vN, vP; varying vec4 vTint; ${HAZE}
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1)), f.x), f.y), f.z); }
void main() {
  // The colour of the tree in the picture, drawn a little towards the common green.
  vec3 leaf = mix(pow(vTint.rgb, vec3(2.2)), vec3(.024, .058, .016), .5), n = normalize(vN); float d = length(vAt - uEye), far = smoothstep(500., 1800., d), lump = noise(vAt * .55) * .55 + noise(vAt * 1.9) * .45;
  n = normalize(n + (vec3(noise(vAt * .8), noise(vAt * .8 + 31.), noise(vAt * .8 + 67.)) - .5) * 1.5 * (1. - far));
  leaf *= (.20 + 1.15 * clamp(dot(n, normalize(vec3(-.45, .85, -.25))) * .62 + .42, 0., 1.)) * mix(.45 + 1.1 * lump, 1., far) * mix(.50, 1., smoothstep(-.9, .5, vP.y)) * mix(1.12, .30, uClose);
  gl_FragColor = vec4(hazed(leaf * vec3(.94, 1., 1.02) + vec3(.040, .020, .007) * clamp(-vP.y, 0., 1.) * (1. - .6 * uClose), vAt), 1.);
}` })
    const forest = new T.Mesh(wood, leaves); forest.frustumCulled = false; forest.name = 'trees'; this.group.add(forest); this.things.push(crown, wood, leaves)
  }
  update(camera: T.PerspectiveCamera, time: number, high: boolean) {
    const u = this.uniforms, { pictures, files } = this; u.uEye.value.copy(camera.position); this.group.worldToLocal(u.uEye.value); u.uTime.value = time
    const list = [['uA', files.a, 'x', !high], ['uB', files.b, 'y', true], ['uC', files.c, 'z', true], ['uD', files.d, 'w', high], ['uE', files.e, '', high]] as const
    for (const [name, file, have, want] of list) { const t = want ? pictures.get(file) : u[name].value; if (t && !u[name].value) { t.wrapS = T.ClampToEdgeWrapping; u[name].value = t } if (u[name].value) { if (have) u.uHave.value[have] = Math.min(1, u.uHave.value[have] + .04); else u.uHaveE.value = Math.min(1, u.uHaveE.value + .04) } }
    const sky = this.group.getObjectByName('sky')!; sky.position.copy(camera.position); sky.scale.setScalar(camera.far * .5)
    for (const o of this.group.children) { if (o.name === 'houses') o.visible = camera.position.y < 9000; if (o.name === 'trees') o.visible = camera.position.y < 3600; if (o.name === 'rings') o.visible = u.uRings.value > 0 }
  }
  dispose() { this.closed = true; this.things.forEach(t => t.dispose()) }
}
